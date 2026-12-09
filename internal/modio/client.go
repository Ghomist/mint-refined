// Package modio is a small, read-only client for the mod.io REST API v1,
// scoped to Deep Rock Galactic (game id 2475).
//
// Differences from upstream mint (which broke in 2025/2026):
//   - uses the per-game host g-2475.modapi.io instead of the restricted api.mod.io
//   - never sends the admin-only `visible` / `status` filters (403 / 15025)
//   - classifies auth errors (11005 = token expired/revoked) so the UI can ask for a new token
//   - honours `retry-after` on 429 and paces requests below the per-user limit
//
// The client only issues GET requests. Write endpoints are intentionally absent.
package modio

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	GameID      = 2475
	DefaultBase = "https://g-2475.modapi.io/v1"
	// AccessPage is where users create OAuth access tokens.
	AccessPage = "https://mod.io/me/access#tokens"
)

// Client is safe for concurrent use.
type Client struct {
	Base      string
	Token     string
	UserAgent string
	HTTP      *http.Client

	mu   sync.Mutex
	next time.Time // earliest time the next request may start
	gap  time.Duration
}

func New(token, userAgent string) *Client {
	return &Client{
		Base:      DefaultBase,
		Token:     strings.TrimSpace(token),
		UserAgent: userAgent,
		HTTP:      &http.Client{Timeout: 60 * time.Second},
		// User tokens are limited to 120 req/min; stay comfortably under it.
		gap: 600 * time.Millisecond,
	}
}

// ErrorKind groups API errors into the cases the UI handles differently.
type ErrorKind int

const (
	KindOther ErrorKind = iota
	KindNoToken
	KindTokenExpired // 11005: expired, revoked or malformed
	KindTokenInvalid // other 401s
	KindForbidden    // 403
	KindNotFound     // 404 (mod/file deleted or hidden)
	KindRateLimited  // 429 after retries
	KindNetwork
)

// APIError is returned for any non-2xx response.
type APIError struct {
	Status   int    `json:"status"`
	Ref      int    `json:"errorRef"`
	Message  string `json:"message"`
	Endpoint string `json:"endpoint"`
}

func (e *APIError) Error() string {
	return fmt.Sprintf("mod.io %s: HTTP %d (ref %d): %s", e.Endpoint, e.Status, e.Ref, e.Message)
}

// Kind classifies an error returned from this package.
func Kind(err error) ErrorKind {
	if err == nil {
		return KindOther
	}
	if errors.Is(err, ErrNoToken) {
		return KindNoToken
	}
	var ae *APIError
	if errors.As(err, &ae) {
		switch {
		case ae.Ref == 11005:
			return KindTokenExpired
		case ae.Status == 401:
			return KindTokenInvalid
		case ae.Status == 403:
			return KindForbidden
		case ae.Status == 404:
			return KindNotFound
		case ae.Status == 429:
			return KindRateLimited
		}
		return KindOther
	}
	var ne interface{ Timeout() bool }
	if errors.As(err, &ne) {
		return KindNetwork
	}
	return KindNetwork
}

// IsAuthError reports whether the user must supply a new token.
func IsAuthError(err error) bool {
	k := Kind(err)
	return k == KindNoToken || k == KindTokenExpired || k == KindTokenInvalid
}

var ErrNoToken = errors.New("mod.io access token is not set")

func (c *Client) pace(ctx context.Context) error {
	c.mu.Lock()
	now := time.Now()
	start := c.next
	if start.Before(now) {
		start = now
	}
	c.next = start.Add(c.gap)
	c.mu.Unlock()
	if d := time.Until(start); d > 0 {
		select {
		case <-time.After(d):
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	return nil
}

// backoff pushes back every queued request (shared across goroutines).
func (c *Client) backoff(d time.Duration) {
	c.mu.Lock()
	if t := time.Now().Add(d); t.After(c.next) {
		c.next = t
	}
	c.mu.Unlock()
}

func (c *Client) newRequest(ctx context.Context, rawURL string) (*http.Request, error) {
	if c.Token == "" {
		return nil, ErrNoToken
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.Token)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("X-Modio-Platform", "windows")
	if c.UserAgent != "" {
		req.Header.Set("User-Agent", c.UserAgent)
	}
	return req, nil
}

// get performs a GET against path (relative to Base) and decodes into out.
func (c *Client) get(ctx context.Context, path string, q url.Values, out any) error {
	u := c.Base + path
	if len(q) > 0 {
		u += "?" + q.Encode()
	}
	const maxAttempts = 4
	for attempt := 1; ; attempt++ {
		if err := c.pace(ctx); err != nil {
			return err
		}
		req, err := c.newRequest(ctx, u)
		if err != nil {
			return err
		}
		resp, err := c.HTTP.Do(req)
		if err != nil {
			if attempt < maxAttempts && ctx.Err() == nil {
				c.backoff(time.Duration(attempt) * time.Second)
				continue
			}
			return fmt.Errorf("mod.io %s: %w", path, err)
		}
		body, err := io.ReadAll(resp.Body)
		resp.Body.Close()
		if err != nil {
			return fmt.Errorf("mod.io %s: %w", path, err)
		}
		if resp.StatusCode == http.StatusTooManyRequests && attempt < maxAttempts {
			c.backoff(retryAfter(resp.Header.Get("retry-after")))
			continue
		}
		if resp.StatusCode >= 500 && attempt < maxAttempts {
			c.backoff(time.Duration(attempt) * 2 * time.Second)
			continue
		}
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return parseAPIError(path, resp.StatusCode, body)
		}
		if out == nil {
			return nil
		}
		if err := json.Unmarshal(body, out); err != nil {
			return fmt.Errorf("mod.io %s: decode: %w", path, err)
		}
		return nil
	}
}

func retryAfter(v string) time.Duration {
	// 0 means a rolling limit; the docs recommend waiting 60s.
	if n, err := strconv.Atoi(strings.TrimSpace(v)); err == nil && n > 0 {
		return time.Duration(n) * time.Second
	}
	return 60 * time.Second
}

func parseAPIError(endpoint string, status int, body []byte) error {
	var wrap struct {
		Error struct {
			Code     int    `json:"code"`
			ErrorRef int    `json:"error_ref"`
			Message  string `json:"message"`
		} `json:"error"`
	}
	_ = json.Unmarshal(body, &wrap)
	msg := wrap.Error.Message
	if msg == "" {
		msg = strings.TrimSpace(string(body))
		if len(msg) > 200 {
			msg = msg[:200]
		}
	}
	return &APIError{Status: status, Ref: wrap.Error.ErrorRef, Message: msg, Endpoint: endpoint}
}
