package app

import (
	"context"
	"errors"
	"os"
	"strings"
	"time"

	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"mint-refined/internal/modio"
	"mint-refined/internal/settings"
	"mint-refined/internal/tokenhelper"
)

type TokenStatus struct {
	HasToken bool   `json:"hasToken"`
	Valid    bool   `json:"valid"`
	Username string `json:"username"`
	// Problem: "" | "missing" | "expired" | "invalid" | "network"
	Problem string `json:"problem"`
	Message string `json:"message"`
}

func statusFromErr(err error) TokenStatus {
	st := TokenStatus{HasToken: true, Message: err.Error()}
	switch modio.Kind(err) {
	case modio.KindNoToken:
		st.HasToken, st.Problem = false, "missing"
	case modio.KindTokenExpired:
		st.Problem = "expired"
	case modio.KindTokenInvalid, modio.KindForbidden:
		st.Problem = "invalid"
	default:
		st.Problem = "network"
	}
	return st
}

func (a *App) validate(ctx context.Context, token string) (*modio.User, error) {
	c := modio.New(token, "mint-refined/"+a.version)
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	return c.Me(ctx)
}

// CheckToken validates the stored token against /me.
func (a *App) CheckToken() TokenStatus {
	tok := a.settings.Get().ModioToken
	if tok == "" {
		return TokenStatus{Problem: "missing"}
	}
	u, err := a.validate(a.ctx, tok)
	if err != nil {
		return statusFromErr(err)
	}
	if u.Username != a.settings.Get().ModioUser {
		_, _ = a.settings.Update(func(s *settings.Settings) { s.ModioUser = u.Username })
	}
	return TokenStatus{HasToken: true, Valid: true, Username: u.Username}
}

// SetToken validates and saves a token. `text` may contain surrounding text.
func (a *App) SetToken(text string) (TokenStatus, error) {
	tok := tokenhelper.FindToken(text)
	if tok == "" {
		tok = strings.TrimSpace(text)
	}
	if tok == "" {
		return TokenStatus{Problem: "missing"}, errors.New("empty token")
	}
	u, err := a.validate(a.ctx, tok)
	if err != nil {
		return statusFromErr(err), err
	}
	return a.saveToken(tok, u.Username)
}

func (a *App) saveToken(tok, user string) (TokenStatus, error) {
	if _, err := a.settings.Update(func(s *settings.Settings) { s.ModioToken, s.ModioUser = tok, user }); err != nil {
		return TokenStatus{}, err
	}
	a.mods.SetToken(tok)
	a.log.Info("token saved", "user", user)
	return TokenStatus{HasToken: true, Valid: true, Username: user}, nil
}

func (a *App) ClearToken() error {
	_, err := a.settings.Update(func(s *settings.Settings) { s.ModioToken, s.ModioUser = "", "" })
	a.mods.SetToken("")
	return err
}

// StartTokenWatch watches the clipboard (up to 10 minutes) for a valid token and
// saves it. Emits "token:captured" (TokenStatus) or "token:watch-ended".
func (a *App) StartTokenWatch() {
	a.StopTokenWatch()
	ctx, cancel := context.WithTimeout(a.ctx, 10*time.Minute)
	a.mu.Lock()
	a.cancelWatch = cancel
	a.mu.Unlock()
	current := a.settings.Get().ModioToken
	go func() {
		defer cancel()
		read := func() (string, error) { return wruntime.ClipboardGetText(a.ctx) }
		var user string
		tok, err := tokenhelper.WatchClipboard(ctx, read, current, func(t string) error {
			u, err := a.validate(ctx, t)
			if err == nil {
				user = u.Username
			}
			return err
		})
		if err != nil {
			a.emit("token:watch-ended", nil)
			return
		}
		st, err := a.saveToken(tok, user)
		if err == nil {
			a.emit("token:captured", st)
		}
	}()
}

func (a *App) StopTokenWatch() {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cancelWatch != nil {
		a.cancelWatch()
		a.cancelWatch = nil
	}
}

// OpenTokenPage opens mod.io's access page in the browser and starts the clipboard watcher.
func (a *App) OpenTokenPage() {
	wruntime.BrowserOpenURL(a.ctx, modio.AccessPage)
	a.StartTokenWatch()
}

// StartLoginWindow opens the embedded mod.io window; the token is captured automatically.
// Emits "token:captured" or "token:login-ended" ({error}).
func (a *App) StartLoginWindow(lang string) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	a.mu.Lock()
	if a.cancelLogin != nil {
		a.mu.Unlock()
		return errors.New("the login window is already open")
	}
	ctx, cancel := context.WithTimeout(a.ctx, 30*time.Minute)
	a.cancelLogin = cancel
	a.mu.Unlock()
	go func() {
		defer func() {
			a.mu.Lock()
			a.cancelLogin = nil
			a.mu.Unlock()
			cancel()
		}()
		tok, err := tokenhelper.RunLoginProcess(ctx, exe, a.dirs.Data, lang)
		if err == nil {
			var u *modio.User
			if u, err = a.validate(a.ctx, tok); err == nil {
				var st TokenStatus
				if st, err = a.saveToken(tok, u.Username); err == nil {
					a.emit("token:captured", st)
					return
				}
			}
		}
		a.emit("token:login-ended", map[string]string{"error": err.Error()})
	}()
	return nil
}

func (a *App) CloseLoginWindow() {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cancelLogin != nil {
		a.cancelLogin()
	}
}
