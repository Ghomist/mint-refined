package modio

import (
	"context"
	"crypto/md5"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Progress is called with bytes written so far and the total (0 if unknown).
type Progress func(done, total int64)

// Download fetches a mod file to dest atomically. It always asks the API for a
// fresh file object first, because binary_url contains an expiring hash.
func (c *Client) Download(ctx context.Context, modID, fileID int, dest string, progress Progress) (*File, error) {
	f, err := c.File(ctx, modID, fileID)
	if err != nil {
		return nil, err
	}
	if f.Download.BinaryURL == "" {
		return f, fmt.Errorf("mod.io file %d has no download url", fileID)
	}
	if err := c.pace(ctx); err != nil {
		return f, err
	}
	req, err := c.newRequest(ctx, f.Download.BinaryURL)
	if err != nil {
		return f, err
	}
	req.Header.Set("Accept", "*/*")
	// Large mods can take a while; rely on ctx for cancellation instead of the client timeout.
	hc := *c.HTTP
	hc.Timeout = 0
	resp, err := hc.Do(req)
	if err != nil {
		return f, fmt.Errorf("download %s: %w", f.Filename, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		return f, parseAPIError("download", resp.StatusCode, body)
	}

	if err := os.MkdirAll(filepath.Dir(dest), 0o755); err != nil {
		return f, err
	}
	tmp, err := os.CreateTemp(filepath.Dir(dest), ".dl-*")
	if err != nil {
		return f, err
	}
	defer os.Remove(tmp.Name())

	total := resp.ContentLength
	if total <= 0 {
		total = f.Filesize
	}
	h := md5.New()
	pw := &progressWriter{total: total, cb: progress}
	if _, err := io.Copy(io.MultiWriter(tmp, h, pw), resp.Body); err != nil {
		tmp.Close()
		return f, fmt.Errorf("download %s: %w", f.Filename, err)
	}
	pw.flush()
	if err := tmp.Close(); err != nil {
		return f, err
	}
	if want := strings.ToLower(f.Filehash.MD5); want != "" {
		if got := hex.EncodeToString(h.Sum(nil)); got != want {
			return f, fmt.Errorf("download %s: md5 mismatch (got %s, want %s)", f.Filename, got, want)
		}
	}
	if err := os.Rename(tmp.Name(), dest); err != nil {
		return f, err
	}
	return f, nil
}

type progressWriter struct {
	done, total int64
	cb          Progress
	last        time.Time
}

func (p *progressWriter) Write(b []byte) (int, error) {
	p.done += int64(len(b))
	if p.cb != nil && time.Since(p.last) > 100*time.Millisecond {
		p.last = time.Now()
		p.cb(p.done, p.total)
	}
	return len(b), nil
}

func (p *progressWriter) flush() {
	if p.cb != nil {
		p.cb(p.done, p.total)
	}
}
