// Package netcheck probes whether the hosts mint-refined depends on are
// reachable from this machine, and at which step a failure happens.
//
// A probe is a single HEAD request without redirects or keep-alive. Any HTTP
// response (401 / 404 included) counts as reachable: we only care that DNS,
// TCP and TLS all work. It never sends the mod.io token.
package netcheck

import (
	"context"
	"crypto/tls"
	"errors"
	"net"
	"net/http"
	"net/http/httptrace"
	"sync"
	"time"
)

// Target is one host to probe.
type Target struct {
	ID    string // stable id used by the UI for labels
	Group string // "modio" | "github"
	URL   string
}

// Targets are the hosts the app talks to.
var Targets = []Target{
	{"modioApi", "modio", "https://g-2475.modapi.io/v1/games/2475"},
	{"modioCdn", "modio", "https://binary.modcdn.io/"},
	{"modioImages", "modio", "https://thumb.modcdn.io/"},
	{"githubApi", "github", "https://api.github.com/"},
	{"githubRelease", "github", "https://github.com/"},
	{"githubAssets", "github", "https://release-assets.githubusercontent.com/"},
}

// Result of probing one target.
type Result struct {
	ID        string `json:"id"`
	Group     string `json:"group"`
	Host      string `json:"host"`
	OK        bool   `json:"ok"`
	Status    int    `json:"status"`
	LatencyMs int64  `json:"latencyMs"`
	// Stage is where it failed: dns | connect | tls | timeout | other. Empty when OK.
	Stage string `json:"stage"`
	Error string `json:"error"`
}

const Timeout = 8 * time.Second

// Run probes all targets concurrently.
func Run(ctx context.Context, userAgent string) []Result {
	out := make([]Result, len(Targets))
	var wg sync.WaitGroup
	for i, t := range Targets {
		wg.Add(1)
		go func() {
			defer wg.Done()
			out[i] = Probe(ctx, t, userAgent)
		}()
	}
	wg.Wait()
	return out
}

// Probe checks a single target.
func Probe(ctx context.Context, t Target, userAgent string) Result {
	r := Result{ID: t.ID, Group: t.Group}
	req, err := http.NewRequest(http.MethodHead, t.URL, nil)
	if err != nil {
		r.Stage, r.Error = "other", err.Error()
		return r
	}
	r.Host = req.URL.Host

	ctx, cancel := context.WithTimeout(ctx, Timeout)
	defer cancel()

	// The furthest step that started; a failure is attributed to it.
	var mu sync.Mutex
	stage := "dns"
	set := func(s string) { mu.Lock(); stage = s; mu.Unlock() }
	trace := &httptrace.ClientTrace{
		DNSStart:          func(httptrace.DNSStartInfo) { set("dns") },
		ConnectStart:      func(string, string) { set("connect") },
		TLSHandshakeStart: func() { set("tls") },
		WroteRequest:      func(httptrace.WroteRequestInfo) { set("other") },
	}
	req = req.WithContext(httptrace.WithClientTrace(ctx, trace))
	if userAgent != "" {
		req.Header.Set("User-Agent", userAgent)
	}

	client := &http.Client{
		Transport: &http.Transport{
			Proxy:               http.ProxyFromEnvironment,
			DisableKeepAlives:   true,
			TLSHandshakeTimeout: Timeout,
			TLSClientConfig:     &tls.Config{MinVersion: tls.VersionTLS12},
		},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}

	start := time.Now()
	resp, err := client.Do(req)
	r.LatencyMs = time.Since(start).Milliseconds()
	if err != nil {
		mu.Lock()
		r.Stage = stage
		mu.Unlock()
		if errors.Is(err, context.DeadlineExceeded) || isTimeout(err) {
			// Keep the step so the UI can say "TLS handshake timed out" vs "no answer".
			if r.Stage == "other" {
				r.Stage = "timeout"
			}
		}
		var dnsErr *net.DNSError
		if errors.As(err, &dnsErr) {
			r.Stage = "dns"
		}
		r.Error = err.Error()
		return r
	}
	resp.Body.Close()
	r.OK, r.Status = true, resp.StatusCode
	return r
}

func isTimeout(err error) bool {
	var ne net.Error
	return errors.As(err, &ne) && ne.Timeout()
}
