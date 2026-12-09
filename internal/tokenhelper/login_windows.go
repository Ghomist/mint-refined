//go:build windows

package tokenhelper

import (
	_ "embed"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	webview2 "github.com/jchv/go-webview2"
)

//go:embed capture.js
var captureJS string

// runLoginWindow opens mod.io in a WebView2 window. The browser profile lives in
// dataDir/modio-login so the user stays logged in for next time.
func runLoginWindow(dataDir, lang string, onToken func(string)) error {
	runtime.LockOSThread()
	title := "mint-refined · mod.io"
	if strings.HasPrefix(lang, "zh") {
		title = "mint-refined · 登录 mod.io 获取令牌"
	}
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		DataPath:  filepath.Join(dataDir, "modio-login"),
		AutoFocus: true,
		WindowOptions: webview2.WindowOptions{
			Title:  title,
			Width:  1100,
			Height: 800,
			Center: true,
		},
	})
	if w == nil {
		return errWebView
	}
	defer w.Destroy()

	var once sync.Once
	_ = w.Bind("mintCaptureToken", func(tok string) {
		tok = FindToken(tok)
		if tok == "" {
			return
		}
		once.Do(func() {
			onToken(tok)
			// Give the banner a moment to show "captured" before closing.
			go func() {
				time.Sleep(1200 * time.Millisecond)
				w.Dispatch(func() { w.Terminate() })
			}()
		})
	})
	w.Init(strings.Replace(captureJS, "__LANG__", lang, 1))
	w.Navigate("https://mod.io/me/access#tokens")
	w.Run()
	return nil
}

type loginErr string

func (e loginErr) Error() string { return string(e) }

const errWebView = loginErr("WebView2 runtime is not available")
