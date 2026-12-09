// Package tokenhelper helps users obtain a mod.io access token without
// knowing what one is: token detection in text, a clipboard watcher and an
// embedded login window (Windows, WebView2).
package tokenhelper

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"time"
)

// LoginFlag is the argument that runs the executable as the login window.
const LoginFlag = "--modio-login"

var reToken = regexp.MustCompile(`eyJ[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]*){2,4}`)

// FindToken extracts a mod.io-looking token from arbitrary text.
func FindToken(text string) string {
	for _, m := range reToken.FindAllString(text, -1) {
		if len(m) >= 200 {
			return m
		}
	}
	// Some users paste the bare token with whitespace / newlines inside it.
	compact := strings.Join(strings.Fields(text), "")
	if compact != text {
		for _, m := range reToken.FindAllString(compact, -1) {
			if len(m) >= 200 {
				return m
			}
		}
	}
	return ""
}

// WatchClipboard polls read() until it returns a token different from `ignore`
// that validate accepts, or ctx ends.
func WatchClipboard(ctx context.Context, read func() (string, error), ignore string, validate func(string) error) (string, error) {
	tick := time.NewTicker(800 * time.Millisecond)
	defer tick.Stop()
	rejected := map[string]bool{ignore: true}
	for {
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-tick.C:
		}
		text, err := read()
		if err != nil {
			continue
		}
		tok := FindToken(text)
		if tok == "" || rejected[tok] {
			continue
		}
		if err := validate(tok); err != nil {
			rejected[tok] = true
			continue
		}
		return tok, nil
	}
}

// RunLoginProcess starts `exe --modio-login` and waits for it to print a token.
func RunLoginProcess(ctx context.Context, exe, dataDir, lang string) (string, error) {
	cmd := exec.CommandContext(ctx, exe, LoginFlag, "--data", dataDir, "--lang", lang)
	out, err := cmd.StdoutPipe()
	if err != nil {
		return "", err
	}
	if err := cmd.Start(); err != nil {
		return "", err
	}
	var token string
	sc := bufio.NewScanner(out)
	sc.Buffer(make([]byte, 64*1024), 1024*1024)
	for sc.Scan() {
		var msg struct {
			Token string `json:"token"`
		}
		if json.Unmarshal(sc.Bytes(), &msg) == nil && msg.Token != "" {
			token = msg.Token
		}
	}
	_ = cmd.Wait()
	if token == "" {
		if ctx.Err() != nil {
			return "", ctx.Err()
		}
		return "", errors.New("login window closed without a token")
	}
	return token, nil
}

// MaybeRunLogin runs the login window if args request it; returns true if it did.
func MaybeRunLogin(args []string) bool {
	if len(args) == 0 || args[0] != LoginFlag {
		return false
	}
	dataDir, lang := "", "en"
	for i := 1; i+1 < len(args); i += 2 {
		switch args[i] {
		case "--data":
			dataDir = args[i+1]
		case "--lang":
			lang = args[i+1]
		}
	}
	if err := runLoginWindow(dataDir, lang, func(tok string) {
		b, _ := json.Marshal(map[string]string{"token": tok})
		os.Stdout.Write(append(b, '\n'))
	}); err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		os.Stdout.Write(append(b, '\n'))
	}
	return true
}
