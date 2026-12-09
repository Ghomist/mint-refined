// Package kernel drives mint-core, the Rust mod-integration kernel inherited
// from upstream mint (pak merging, AssetRegistry, Blueprint patching, hook DLL,
// lints). Protocol:
//
//	stdin  : one JSON request  {"cmd": "...", ...}
//	stdout : one JSON response {"ok": true, "result": …} | {"ok": false, "error": "…", "modUrl": "…"}
//	stderr : JSON lines        {"type":"progress",…} | {"type":"log",…}
package kernel

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
)

//go:embed all:bin
var bundled embed.FS

func exeName() string {
	if runtime.GOOS == "windows" {
		return "mint-core.exe"
	}
	return "mint-core"
}

type Kernel struct {
	dataDir string

	once sync.Once
	path string
	err  error
}

func New(dataDir string) *Kernel { return &Kernel{dataDir: dataDir} }

// Path returns the kernel executable, extracting the bundled copy if needed.
func (k *Kernel) Path() (string, error) {
	k.once.Do(func() { k.path, k.err = k.locate() })
	return k.path, k.err
}

func (k *Kernel) locate() (string, error) {
	if p := os.Getenv("MINT_CORE_PATH"); p != "" {
		return p, nil
	}
	data, err := fs.ReadFile(bundled, "bin/"+exeName())
	if err != nil {
		// Dev fallback: next to the running executable.
		if exe, e := os.Executable(); e == nil {
			if p := filepath.Join(filepath.Dir(exe), exeName()); fileExists(p) {
				return p, nil
			}
		}
		return "", errors.New("mint-core kernel is not bundled in this build (set MINT_CORE_PATH)")
	}
	sum := sha256.Sum256(data)
	dir := filepath.Join(k.dataDir, "kernel", hex.EncodeToString(sum[:6]))
	p := filepath.Join(dir, exeName())
	if st, err := os.Stat(p); err == nil && st.Size() == int64(len(data)) {
		return p, nil
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	tmp := p + ".tmp"
	if err := os.WriteFile(tmp, data, 0o755); err != nil {
		return "", err
	}
	if err := os.Rename(tmp, p); err != nil {
		return "", err
	}
	// Remove older extracted kernels.
	if entries, err := os.ReadDir(filepath.Join(k.dataDir, "kernel")); err == nil {
		for _, e := range entries {
			if e.IsDir() && e.Name() != filepath.Base(dir) {
				_ = os.RemoveAll(filepath.Join(k.dataDir, "kernel", e.Name()))
			}
		}
	}
	return p, nil
}

// Event is a progress or log line from stderr.
type Event struct {
	Type    string `json:"type"` // progress | log
	Stage   string `json:"stage,omitempty"`
	Current int    `json:"current,omitempty"`
	Total   int    `json:"total,omitempty"`
	ModURL  string `json:"modUrl,omitempty"`
	Level   string `json:"level,omitempty"`
	Msg     string `json:"msg,omitempty"`
}

// Error is a structured kernel failure.
type Error struct {
	Message string
	ModURL  string
}

func (e *Error) Error() string { return e.Message }

type response struct {
	OK     bool            `json:"ok"`
	Result json.RawMessage `json:"result"`
	Error  string          `json:"error"`
	ModURL string          `json:"modUrl"`
}

// Call runs one kernel command.
func (k *Kernel) Call(ctx context.Context, req any, out any, onEvent func(Event)) error {
	exe, err := k.Path()
	if err != nil {
		return err
	}
	in, err := json.Marshal(req)
	if err != nil {
		return err
	}
	cmd := exec.CommandContext(ctx, exe)
	hideWindow(cmd)
	cmd.Stdin = bytes.NewReader(in)
	var stdout bytes.Buffer
	cmd.Stdout = &stdout
	stderr, err := cmd.StderrPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("start kernel: %w", err)
	}
	var tail []string
	sc := bufio.NewScanner(stderr)
	sc.Buffer(make([]byte, 64*1024), 4*1024*1024)
	for sc.Scan() {
		line := sc.Text()
		var ev Event
		if json.Unmarshal([]byte(line), &ev) == nil && ev.Type != "" {
			if onEvent != nil {
				onEvent(ev)
			}
			continue
		}
		// Panics and non-JSON output: keep the last few lines for the error message.
		tail = append(tail, line)
		if len(tail) > 20 {
			tail = tail[1:]
		}
	}
	waitErr := cmd.Wait()

	var resp response
	if err := json.Unmarshal(stdout.Bytes(), &resp); err != nil {
		msg := strings.TrimSpace(strings.Join(tail, "\n"))
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if msg == "" && waitErr != nil {
			msg = waitErr.Error()
		}
		return &Error{Message: "kernel crashed: " + msg}
	}
	if !resp.OK {
		return &Error{Message: resp.Error, ModURL: resp.ModURL}
	}
	if out != nil && len(resp.Result) > 0 {
		return json.Unmarshal(resp.Result, out)
	}
	return nil
}

func fileExists(p string) bool {
	st, err := os.Stat(p)
	return err == nil && !st.IsDir()
}
