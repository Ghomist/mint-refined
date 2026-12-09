// Package update checks GitHub releases and replaces the running executable.
package update

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const Repo = "Ghomist/mint-refined"

type Release struct {
	Tag       string `json:"tag"`
	Version   string `json:"version"`
	Notes     string `json:"notes"`
	URL       string `json:"url"`
	AssetURL  string `json:"assetUrl"`
	AssetSize int64  `json:"assetSize"`
	Newer     bool   `json:"newer"`
}

type ghRelease struct {
	TagName    string `json:"tag_name"`
	Body       string `json:"body"`
	HTMLURL    string `json:"html_url"`
	Draft      bool   `json:"draft"`
	Prerelease bool   `json:"prerelease"`
	Assets     []struct {
		Name               string `json:"name"`
		Size               int64  `json:"size"`
		BrowserDownloadURL string `json:"browser_download_url"`
	} `json:"assets"`
}

func assetName() string {
	if runtime.GOOS == "windows" {
		return "mint-refined.exe"
	}
	return "mint-refined-" + runtime.GOOS
}

// Check returns the latest release and whether it is newer than current.
func Check(ctx context.Context, current string) (*Release, error) {
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/repos/"+Repo+"/releases/latest", nil)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "mint-refined")
	c := &http.Client{Timeout: 20 * time.Second}
	resp, err := c.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotFound {
		return nil, errors.New("no releases published yet")
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("GitHub: HTTP %d", resp.StatusCode)
	}
	var gr ghRelease
	if err := json.NewDecoder(resp.Body).Decode(&gr); err != nil {
		return nil, err
	}
	r := &Release{Tag: gr.TagName, Version: strings.TrimPrefix(gr.TagName, "v"), Notes: gr.Body, URL: gr.HTMLURL}
	for _, a := range gr.Assets {
		if strings.EqualFold(a.Name, assetName()) {
			r.AssetURL, r.AssetSize = a.BrowserDownloadURL, a.Size
		}
	}
	r.Newer = Compare(r.Version, current) > 0
	return r, nil
}

// Compare compares dotted versions ("1.2.3", "1.2.3-beta.1"); pre-releases sort before releases.
func Compare(a, b string) int {
	a, b = strings.TrimPrefix(a, "v"), strings.TrimPrefix(b, "v")
	ac, apre, _ := strings.Cut(a, "-")
	bc, bpre, _ := strings.Cut(b, "-")
	as, bs := strings.Split(ac, "."), strings.Split(bc, ".")
	for i := 0; i < max(len(as), len(bs)); i++ {
		var x, y int
		if i < len(as) {
			x, _ = strconv.Atoi(as[i])
		}
		if i < len(bs) {
			y, _ = strconv.Atoi(bs[i])
		}
		if x != y {
			if x < y {
				return -1
			}
			return 1
		}
	}
	switch {
	case apre == bpre:
		return 0
	case apre == "":
		return 1
	case bpre == "":
		return -1
	case apre < bpre:
		return -1
	default:
		return 1
	}
}

// Apply downloads the release asset, swaps it with the running executable and restarts.
func Apply(ctx context.Context, r *Release, progress func(done, total int64)) error {
	if r.AssetURL == "" {
		return errors.New("release has no " + assetName() + " asset")
	}
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	exe, _ = filepath.EvalSymlinks(exe)
	dir := filepath.Dir(exe)

	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, r.AssetURL, nil)
	req.Header.Set("User-Agent", "mint-refined")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("download: HTTP %d", resp.StatusCode)
	}
	tmp, err := os.CreateTemp(dir, ".update-*")
	if err != nil {
		return fmt.Errorf("cannot write next to the executable (%s): %w", dir, err)
	}
	defer os.Remove(tmp.Name())
	var done int64
	buf := make([]byte, 256*1024)
	for {
		n, rerr := resp.Body.Read(buf)
		if n > 0 {
			if _, err := tmp.Write(buf[:n]); err != nil {
				tmp.Close()
				return err
			}
			done += int64(n)
			if progress != nil {
				progress(done, resp.ContentLength)
			}
		}
		if rerr == io.EOF {
			break
		}
		if rerr != nil {
			tmp.Close()
			return rerr
		}
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	if r.AssetSize > 0 && done != r.AssetSize {
		return fmt.Errorf("download incomplete (%d of %d bytes)", done, r.AssetSize)
	}
	old := exe + ".old"
	_ = os.Remove(old)
	if err := os.Rename(exe, old); err != nil {
		return err
	}
	if err := os.Rename(tmp.Name(), exe); err != nil {
		_ = os.Rename(old, exe)
		return err
	}
	_ = os.Chmod(exe, 0o755)
	cmd := exec.Command(exe)
	cmd.Dir = dir
	return cmd.Start()
}

// CleanupOld removes the previous executable left by Apply.
func CleanupOld() {
	if exe, err := os.Executable(); err == nil {
		_ = os.Remove(exe + ".old")
	}
}
