// Package translate machine-translates public mod texts (descriptions,
// changelogs) into the UI language.
//
// It uses the free web endpoints of Bing Translator (reachable from mainland
// China) and falls back to Google Translate. Neither needs an API key. Only the
// text being translated is sent; never the mod.io token.
package translate

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// Result of translating a batch of texts.
type Result struct {
	Texts    []string `json:"texts"`    // same order and length as the input
	Provider string   `json:"provider"` // "bing" | "google"
	Detected string   `json:"detected"` // source language of the first non-empty text, if known
}

// chunkLimit keeps every request under Bing's per-request limit for the web endpoint.
const chunkLimit = 900

const browserUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

type Translator struct {
	client *http.Client

	mu   sync.Mutex
	bing *bingSession
}

func New() *Translator {
	jar, _ := cookiejar.New(nil)
	return &Translator{client: &http.Client{Timeout: 20 * time.Second, Jar: jar}}
}

// Translate translates texts into lang ("zh-CN", "en", ...). Empty texts stay empty.
func (t *Translator) Translate(ctx context.Context, texts []string, lang string) (*Result, error) {
	if lang == "" {
		return nil, errors.New("no target language")
	}
	res, bingErr := t.run(ctx, texts, lang, "bing", t.bingChunk)
	if bingErr == nil {
		return res, nil
	}
	res, googleErr := t.run(ctx, texts, lang, "google", t.googleChunk)
	if googleErr == nil {
		return res, nil
	}
	return nil, fmt.Errorf("translation failed (bing: %v; google: %v)", bingErr, googleErr)
}

type chunkFunc func(ctx context.Context, text, lang string) (out, detected string, err error)

func (t *Translator) run(ctx context.Context, texts []string, lang, provider string, fn chunkFunc) (*Result, error) {
	res := &Result{Texts: make([]string, len(texts)), Provider: provider}
	for i, text := range texts {
		if strings.TrimSpace(text) == "" {
			continue
		}
		var out []string
		for _, c := range splitChunks(text, chunkLimit) {
			if strings.TrimSpace(c.text) == "" {
				out = append(out, c.text+c.sep)
				continue
			}
			tr, det, err := fn(ctx, c.text, lang)
			if err != nil {
				return nil, err
			}
			if res.Detected == "" {
				res.Detected = det
			}
			out = append(out, tr+c.sep)
		}
		res.Texts[i] = strings.Join(out, "")
	}
	return res, nil
}

// ---------- chunking ----------

type chunk struct {
	text string
	sep  string // what followed this chunk in the source ("\n", " " or "")
}

// splitChunks cuts text into pieces of at most limit runes, preferring line
// breaks, then sentence ends, then spaces.
func splitChunks(text string, limit int) []chunk {
	text = strings.ReplaceAll(text, "\r\n", "\n")
	var out []chunk
	var cur []string
	curLen := 0
	flush := func() {
		if len(cur) > 0 {
			out = append(out, chunk{text: strings.Join(cur, "\n"), sep: "\n"})
			cur, curLen = nil, 0
		}
	}
	for _, line := range strings.Split(text, "\n") {
		n := utf8.RuneCountInString(line)
		if n > limit {
			flush()
			out = append(out, splitLong(line, limit)...)
			out[len(out)-1].sep = "\n"
			continue
		}
		if curLen > 0 && curLen+1+n > limit {
			flush()
		}
		cur = append(cur, line)
		curLen += n + 1
	}
	flush()
	if len(out) > 0 {
		out[len(out)-1].sep = ""
	}
	return out
}

func splitLong(line string, limit int) []chunk {
	var out []chunk
	r := []rune(line)
	for len(r) > limit {
		cut := -1
		for i := limit; i > limit/2; i-- {
			if c := r[i-1]; c == '.' || c == '!' || c == '?' || c == '。' || c == '！' || c == '？' {
				cut = i
				break
			}
		}
		if cut < 0 {
			for i := limit; i > limit/2; i-- {
				if r[i-1] == ' ' {
					cut = i
					break
				}
			}
		}
		if cut < 0 {
			cut = limit
		}
		out = append(out, chunk{text: strings.TrimRight(string(r[:cut]), " "), sep: " "})
		r = []rune(strings.TrimLeft(string(r[cut:]), " "))
	}
	return append(out, chunk{text: string(r)})
}

// ---------- Bing ----------

type bingSession struct {
	host, ig, iid, key, token string
	expires                   time.Time
	seq                       int
}

var (
	reIG    = regexp.MustCompile(`IG:"([0-9A-Fa-f]+)"`)
	reIID   = regexp.MustCompile(`data-iid="(translator\.\d+)"`)
	reAbuse = regexp.MustCompile(`params_AbusePreventionHelper\s*=\s*\[(\d+),"([^"]+)",(\d+)`)
)

var bingHosts = []string{"www.bing.com", "cn.bing.com"}

func bingLang(lang string) string {
	switch strings.ToLower(lang) {
	case "zh-cn", "zh", "zh-hans":
		return "zh-Hans"
	case "zh-tw", "zh-hk", "zh-hant":
		return "zh-Hant"
	}
	return lang
}

func (t *Translator) bingSession(ctx context.Context, fresh bool) (*bingSession, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if !fresh && t.bing != nil && time.Now().Before(t.bing.expires) {
		return t.bing, nil
	}
	var lastErr error
	for _, host := range bingHosts {
		s, err := t.newBingSession(ctx, host)
		if err == nil {
			t.bing = s
			return s, nil
		}
		lastErr = err
	}
	return nil, lastErr
}

func (t *Translator) newBingSession(ctx context.Context, host string) (*bingSession, error) {
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://"+host+"/translator", nil)
	req.Header.Set("User-Agent", browserUA)
	resp, err := t.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("bing: HTTP %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return nil, err
	}
	s, err := parseBingPage(string(body))
	if err != nil {
		return nil, err
	}
	// Bing may redirect www -> cn; keep talking to wherever we landed.
	s.host = resp.Request.URL.Host
	return s, nil
}

func parseBingPage(page string) (*bingSession, error) {
	ig := reIG.FindStringSubmatch(page)
	iid := reIID.FindStringSubmatch(page)
	ab := reAbuse.FindStringSubmatch(page)
	if ig == nil || iid == nil || ab == nil {
		return nil, errors.New("bing: unexpected translator page")
	}
	ttl, _ := strconv.ParseInt(ab[3], 10, 64)
	if ttl <= 0 {
		ttl = 600000
	}
	// Refresh a minute early.
	exp := time.Now().Add(time.Duration(ttl)*time.Millisecond - time.Minute)
	return &bingSession{ig: ig[1], iid: iid[1], key: ab[1], token: ab[2], expires: exp}, nil
}

type bingResponse []struct {
	DetectedLanguage struct {
		Language string `json:"language"`
	} `json:"detectedLanguage"`
	Translations []struct {
		Text string `json:"text"`
	} `json:"translations"`
}

func (t *Translator) bingChunk(ctx context.Context, text, lang string) (string, string, error) {
	for attempt := 0; attempt < 2; attempt++ {
		s, err := t.bingSession(ctx, attempt > 0)
		if err != nil {
			return "", "", err
		}
		t.mu.Lock()
		s.seq++
		seq := s.seq
		t.mu.Unlock()

		form := url.Values{
			"fromLang": {"auto-detect"},
			"to":       {bingLang(lang)},
			"text":     {text},
			"token":    {s.token},
			"key":      {s.key},
		}
		u := fmt.Sprintf("https://%s/ttranslatev3?isVertical=1&IG=%s&IID=%s.%d", s.host, s.ig, s.iid, seq)
		req, _ := http.NewRequestWithContext(ctx, http.MethodPost, u, strings.NewReader(form.Encode()))
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		req.Header.Set("User-Agent", browserUA)
		req.Header.Set("Referer", "https://"+s.host+"/translator")
		resp, err := t.client.Do(req)
		if err != nil {
			return "", "", err
		}
		body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		resp.Body.Close()
		if err != nil {
			return "", "", err
		}
		out, det, err := parseBing(body)
		if err == nil {
			return out, det, nil
		}
		// Expired / rejected token: get a new session once.
		if attempt == 0 {
			continue
		}
		return "", "", err
	}
	return "", "", errors.New("bing: unreachable")
}

func parseBing(body []byte) (string, string, error) {
	var r bingResponse
	if err := json.Unmarshal(body, &r); err != nil || len(r) == 0 || len(r[0].Translations) == 0 {
		snippet := string(body)
		if len(snippet) > 120 {
			snippet = snippet[:120]
		}
		return "", "", fmt.Errorf("bing: unexpected response %q", snippet)
	}
	return r[0].Translations[0].Text, r[0].DetectedLanguage.Language, nil
}

// ---------- Google ----------

func (t *Translator) googleChunk(ctx context.Context, text, lang string) (string, string, error) {
	u := "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl=" + url.QueryEscape(lang)
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, u, strings.NewReader(url.Values{"q": {text}}.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("User-Agent", browserUA)
	resp, err := t.client.Do(req)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", "", fmt.Errorf("google: HTTP %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return "", "", err
	}
	return parseGoogle(body)
}

func parseGoogle(body []byte) (string, string, error) {
	var top []json.RawMessage
	if err := json.Unmarshal(body, &top); err != nil || len(top) == 0 {
		return "", "", errors.New("google: unexpected response")
	}
	var segs [][]json.RawMessage
	if err := json.Unmarshal(top[0], &segs); err != nil {
		return "", "", errors.New("google: unexpected response")
	}
	var b strings.Builder
	for _, s := range segs {
		if len(s) == 0 {
			continue
		}
		var part string
		if json.Unmarshal(s[0], &part) == nil {
			b.WriteString(part)
		}
	}
	var det string
	if len(top) > 2 {
		_ = json.Unmarshal(top[2], &det)
	}
	return b.String(), det, nil
}
