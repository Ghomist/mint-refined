package steam

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const (
	AppID = "548430"
	// Flag keeps DRG's built-in mod.io integration from interfering with
	// integrated mods (same requirement as the original mint).
	Flag = "-disablemodding"
)

var appsPath = []string{"UserLocalConfigStore", "Software", "Valve", "Steam", "apps"}

var ErrNoApps = errors.New("steam: apps section not found in localconfig.vdf")

// HasFlag reports whether a launch options string already contains Flag.
func HasFlag(opts string) bool {
	for _, f := range strings.Fields(opts) {
		if strings.EqualFold(f, Flag) {
			return true
		}
	}
	return false
}

func unescape(raw string) string {
	return strings.NewReplacer(`\\`, `\`, `\"`, `"`).Replace(raw)
}

type parsedUser struct {
	name     string
	hasGame  bool
	options  string
	hasFlag  bool
}

func inspectConfig(src string) (parsedUser, error) {
	var u parsedUser
	root, err := parse(src)
	if err != nil {
		return u, err
	}
	if n := root.path("UserLocalConfigStore", "friends", "PersonaName"); n != nil && n.value != nil {
		u.name = unescape(n.value.raw)
	}
	app := root.path(appsPath...).child(AppID)
	if app != nil && app.value == nil {
		u.hasGame = true
		if lo := app.child("LaunchOptions"); lo != nil && lo.value != nil {
			u.options = unescape(lo.value.raw)
			u.hasFlag = HasFlag(u.options)
		}
	}
	return u, nil
}

// insertBeforeClose inserts lines (already relative-indented with leading
// tabs) right before the closing brace token, matching the file's indentation.
func insertBeforeClose(src string, close token, lines []string) string {
	lineStart := strings.LastIndexByte(src[:close.start], '\n') + 1
	var b strings.Builder
	if strings.TrimSpace(src[lineStart:close.start]) == "" {
		base := src[lineStart:close.start]
		for _, l := range lines {
			b.WriteString(base + "\t" + l + "\n")
		}
		return src[:lineStart] + b.String() + src[lineStart:]
	}
	base := indentAt(src, close.start)
	for _, l := range lines {
		b.WriteString("\n" + base + "\t" + l)
	}
	b.WriteString("\n" + base)
	return src[:close.start] + b.String() + src[close.start:]
}

// patchConfig adds Flag to DRG's launch options. changed is false when it was
// already present.
func patchConfig(src string) (out string, changed bool, err error) {
	root, err := parse(src)
	if err != nil {
		return src, false, err
	}
	apps := root.path(appsPath...)
	if apps == nil || apps.value != nil {
		return src, false, ErrNoApps
	}
	kv := quote("LaunchOptions") + "\t\t" + quote(Flag)
	app := apps.child(AppID)
	switch {
	case app == nil:
		return insertBeforeClose(src, apps.close, []string{quote(AppID), "{", "\t" + kv, "}"}), true, nil
	case app.value != nil:
		return src, false, fmt.Errorf("steam: unexpected value for app %s", AppID)
	}
	lo := app.child("LaunchOptions")
	if lo == nil || lo.value == nil {
		return insertBeforeClose(src, app.close, []string{kv}), true, nil
	}
	if HasFlag(unescape(lo.value.raw)) {
		return src, false, nil
	}
	raw := strings.TrimSpace(lo.value.raw)
	if raw != "" {
		raw += " "
	}
	raw += Flag
	return src[:lo.value.start] + quote(raw) + src[lo.value.end:], true, nil
}

// User is one Steam account found under <steam>/userdata.
type User struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	HasGame       bool   `json:"hasGame"`
	HasFlag       bool   `json:"hasFlag"`
	LaunchOptions string `json:"launchOptions"`
	Error         string `json:"error,omitempty"`
	config        string
}

type Status struct {
	Supported    bool   `json:"supported"`
	SteamRunning bool   `json:"steamRunning"`
	Users        []User `json:"users"`
	// Configured: every account that has DRG already launches it with Flag.
	Configured bool `json:"configured"`
}

func usersOf(steamRoot string) []User {
	dirs, _ := filepath.Glob(filepath.Join(steamRoot, "userdata", "*", "config", "localconfig.vdf"))
	var users []User
	for _, cfg := range dirs {
		id := filepath.Base(filepath.Dir(filepath.Dir(cfg)))
		if id == "0" || id == "ac" || id == "anonymous" {
			continue
		}
		u := User{ID: id, config: cfg}
		data, err := os.ReadFile(cfg)
		if err == nil {
			var p parsedUser
			p, err = inspectConfig(string(data))
			u.Name, u.HasGame, u.HasFlag, u.LaunchOptions = p.name, p.hasGame, p.hasFlag, p.options
		}
		if err != nil {
			u.Error = err.Error()
		}
		users = append(users, u)
	}
	sort.SliceStable(users, func(i, j int) bool { return users[i].HasGame && !users[j].HasGame })
	return users
}

// targets are the accounts we should configure: those that have played DRG,
// or (if none has) the currently/last active account.
func targets(users []User) []User {
	var out []User
	for _, u := range users {
		if u.HasGame && u.Error == "" {
			out = append(out, u)
		}
	}
	if len(out) > 0 {
		return out
	}
	active := activeUser()
	for _, u := range users {
		if u.Error == "" && (u.ID == active || len(users) == 1) {
			out = append(out, u)
		}
	}
	return out
}

func GetStatus(steamRoot string) Status {
	st := Status{Supported: steamRoot != ""}
	if !st.Supported {
		return st
	}
	st.SteamRunning = steamRunning()
	st.Users = usersOf(steamRoot)
	t := targets(st.Users)
	st.Configured = len(t) > 0
	for _, u := range t {
		if !u.HasFlag {
			st.Configured = false
		}
	}
	return st
}

// Apply adds Flag for every target account. Steam rewrites localconfig.vdf
// when it exits, so a running Steam is shut down first (gracefully, via
// `steam.exe -shutdown`) and started again afterwards.
func Apply(ctx context.Context, steamRoot string) (Status, error) {
	exe := filepath.Join(steamRoot, "steam.exe")
	wasRunning := steamRunning()
	if wasRunning {
		if err := exec.Command(exe, "-shutdown").Start(); err != nil {
			return GetStatus(steamRoot), fmt.Errorf("shutdown steam: %w", err)
		}
		deadline := time.Now().Add(60 * time.Second)
		for steamRunning() {
			if time.Now().After(deadline) {
				return GetStatus(steamRoot), errors.New("steam did not exit in time")
			}
			select {
			case <-ctx.Done():
				return GetStatus(steamRoot), ctx.Err()
			case <-time.After(500 * time.Millisecond):
			}
		}
		// Steam flushes config right before the process ends; give the FS a beat.
		time.Sleep(time.Second)
	}
	var errs []error
	t := targets(usersOf(steamRoot))
	if len(t) == 0 {
		errs = append(errs, errors.New("no steam account found"))
	}
	for _, u := range t {
		if err := patchFile(u.config); err != nil {
			errs = append(errs, fmt.Errorf("%s: %w", u.ID, err))
		}
	}
	if wasRunning {
		if cmd := exec.Command(exe); cmd.Start() == nil {
			_ = cmd.Process.Release()
		}
	}
	return GetStatus(steamRoot), errors.Join(errs...)
}

func patchFile(path string) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	out, changed, err := patchConfig(string(data))
	if err != nil || !changed {
		return err
	}
	if err := os.WriteFile(path+".mint-refined.bak", data, 0o644); err != nil {
		return err
	}
	tmp := path + ".mint-refined.tmp"
	if err := os.WriteFile(tmp, []byte(out), 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}
