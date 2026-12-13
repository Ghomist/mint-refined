// Package app is the Wails-bound backend. Every exported method on *App is
// callable from the frontend (see src/backend).
package app

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"mint-refined/internal/drg"
	"mint-refined/internal/installer"
	"mint-refined/internal/kernel"
	"mint-refined/internal/mods"
	"mint-refined/internal/paths"
	"mint-refined/internal/profiles"
	"mint-refined/internal/settings"
	"mint-refined/internal/translate"
)

type App struct {
	ctx     context.Context
	version string
	dirs    paths.Dirs
	log     *slog.Logger

	settings *settings.Store
	profiles *profiles.Store
	mods     *mods.Manager
	kernel   *kernel.Kernel
	inst     *installer.Installer

	mu          sync.Mutex
	cancelOp    context.CancelFunc // install / uninstall / lint in progress
	opName      string
	cancelWatch context.CancelFunc // clipboard watcher
	cancelLogin context.CancelFunc // login window
	tr          *translate.Translator
	startupErrs []string
}

func New(version string) *App {
	a := &App{version: version}
	dirs, err := paths.Default()
	if err != nil {
		a.startupErrs = append(a.startupErrs, "data folders: "+err.Error())
		dirs = paths.FromRoot(filepath.Join(os.TempDir(), "mint-refined"))
	}
	a.dirs = dirs

	var w io.Writer = io.Discard
	if f, err := os.OpenFile(dirs.Log(), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644); err == nil {
		w = f
	}
	a.log = slog.New(slog.NewTextHandler(w, &slog.HandlerOptions{Level: slog.LevelInfo}))
	a.log.Info("starting", "version", version)

	if a.settings, err = settings.Load(dirs.Settings()); err != nil {
		a.startupErrs = append(a.startupErrs, "settings: "+err.Error())
	}
	if a.profiles, err = profiles.Load(dirs.Profiles()); err != nil {
		a.startupErrs = append(a.startupErrs, "profiles: "+err.Error())
	}
	a.mods = mods.NewManager(dirs.Metadata(), dirs.Blobs(), "mint-refined/"+version)
	a.mods.SetToken(a.settings.Get().ModioToken)
	a.kernel = kernel.New(dirs.Data)
	a.inst = &installer.Installer{Mods: a.mods, Kernel: a.kernel, Dirs: dirs}
	return a
}

func (a *App) Startup(ctx context.Context) {
	a.ctx = ctx
	// First run: try to find the game automatically.
	if a.settings.Get().GamePak == "" {
		if inst, err := drg.Find(); err == nil {
			_, _ = a.settings.Update(func(s *settings.Settings) { s.GamePak = inst.MainPak() })
			a.log.Info("detected game", "root", inst.Root)
		}
	}
}

func (a *App) emit(name string, data any) {
	if a.ctx != nil {
		wruntime.EventsEmit(a.ctx, name, data)
	}
}

// ---------- bootstrap ----------

type SettingsView struct {
	GamePak         string   `json:"gamePak"`
	HasToken        bool     `json:"hasToken"`
	ModioUser       string   `json:"modioUser"`
	Language        string   `json:"language"`
	CheckAppUpdates bool     `json:"checkAppUpdates"`
	AutoUpdateMods  bool     `json:"autoUpdateMods"`
	ModdedTag       bool     `json:"moddedTag"`
	DisabledLints   []string `json:"disabledLints"`
	ImportedLegacy  bool     `json:"importedLegacy"`
}

func view(s settings.Settings) SettingsView {
	return SettingsView{
		GamePak: s.GamePak, HasToken: s.ModioToken != "", ModioUser: s.ModioUser, Language: s.Language,
		CheckAppUpdates: s.CheckAppUpdates, AutoUpdateMods: s.AutoUpdateMods, ModdedTag: s.ModdedTag,
		DisabledLints: s.DisabledLints, ImportedLegacy: s.ImportedLegacy,
	}
}

type Bootstrap struct {
	Version         string            `json:"version"`
	Settings        SettingsView      `json:"settings"`
	Installation    *drg.Installation `json:"installation"`
	Profiles        profiles.Data     `json:"profiles"`
	LegacyAvailable bool              `json:"legacyAvailable"`
	Lints           []string          `json:"lints"`
	Dirs            paths.Dirs        `json:"dirs"`
	StartupErrors   []string          `json:"startupErrors"`
	Platform        string            `json:"platform"`
}

func (a *App) GetBootstrap() Bootstrap {
	s := a.settings.Get()
	return Bootstrap{
		Version:         a.version,
		Settings:        view(s),
		Installation:    a.installation(),
		Profiles:        a.profiles.Get(),
		LegacyAvailable: legacyAvailable(),
		Lints:           kernel.AllLints,
		Dirs:            a.dirs,
		StartupErrors:   a.startupErrs,
		Platform:        runtime.GOOS,
	}
}

func (a *App) installation() *drg.Installation {
	pak := a.settings.Get().GamePak
	if pak == "" {
		return nil
	}
	inst, err := drg.FromPakPath(pak)
	if err != nil || !inst.Valid() {
		return nil
	}
	return inst
}

// ---------- settings ----------

// SetGamePath accepts the game folder, FSD folder, Paks folder, exe or pak.
func (a *App) SetGamePath(p string) (*drg.Installation, error) {
	inst, err := drg.FromAnyPath(p)
	if err != nil {
		return nil, err
	}
	_, err = a.settings.Update(func(s *settings.Settings) { s.GamePak = inst.MainPak() })
	return inst, err
}

func (a *App) DetectGame() (*drg.Installation, error) {
	inst, err := drg.Find()
	if err != nil {
		return nil, err
	}
	_, err = a.settings.Update(func(s *settings.Settings) { s.GamePak = inst.MainPak() })
	return inst, err
}

type SettingsPatch struct {
	Language        *string   `json:"language,omitempty"`
	CheckAppUpdates *bool     `json:"checkAppUpdates,omitempty"`
	AutoUpdateMods  *bool     `json:"autoUpdateMods,omitempty"`
	ModdedTag       *bool     `json:"moddedTag,omitempty"`
	DisabledLints   *[]string `json:"disabledLints,omitempty"`
}

func (a *App) UpdateSettings(p SettingsPatch) (SettingsView, error) {
	s, err := a.settings.Update(func(s *settings.Settings) {
		if p.Language != nil {
			s.Language = *p.Language
		}
		if p.CheckAppUpdates != nil {
			s.CheckAppUpdates = *p.CheckAppUpdates
		}
		if p.AutoUpdateMods != nil {
			s.AutoUpdateMods = *p.AutoUpdateMods
		}
		if p.ModdedTag != nil {
			s.ModdedTag = *p.ModdedTag
		}
		if p.DisabledLints != nil {
			s.DisabledLints = *p.DisabledLints
		}
	})
	return view(s), err
}

// ---------- shell helpers ----------

func (a *App) OpenExternal(url string) {
	// steam:// is used for "launch game".
	if strings.HasPrefix(url, "https://") || strings.HasPrefix(url, "http://") || strings.HasPrefix(url, "steam://") {
		wruntime.BrowserOpenURL(a.ctx, url)
	}
}

// RevealPath opens a folder (or the folder containing a file) in the file manager.
func (a *App) RevealPath(p string) error {
	if p == "" {
		return errors.New("empty path")
	}
	st, err := os.Stat(p)
	if err != nil {
		return err
	}
	switch runtime.GOOS {
	case "windows":
		if st.IsDir() {
			return exec.Command("explorer", p).Start()
		}
		return exec.Command("explorer", "/select,", p).Start()
	case "darwin":
		return exec.Command("open", "-R", p).Start()
	default:
		if !st.IsDir() {
			p = filepath.Dir(p)
		}
		return exec.Command("xdg-open", p).Start()
	}
}

type DialogFilter struct {
	Name       string   `json:"name"`
	Extensions []string `json:"extensions"`
}

type OpenDialogOptions struct {
	Title       string         `json:"title"`
	Directory   bool           `json:"directory"`
	Multiple    bool           `json:"multiple"`
	DefaultPath string         `json:"defaultPath"`
	Filters     []DialogFilter `json:"filters"`
}

// DialogOpen returns selected paths (empty when cancelled).
func (a *App) DialogOpen(o OpenDialogOptions) ([]string, error) {
	opts := wruntime.OpenDialogOptions{Title: o.Title, DefaultDirectory: o.DefaultPath}
	for _, f := range o.Filters {
		pats := make([]string, len(f.Extensions))
		for i, e := range f.Extensions {
			pats[i] = "*." + e
		}
		opts.Filters = append(opts.Filters, wruntime.FileFilter{DisplayName: f.Name, Pattern: strings.Join(pats, ";")})
	}
	if o.Directory {
		p, err := wruntime.OpenDirectoryDialog(a.ctx, opts)
		if p == "" {
			return nil, err
		}
		return []string{p}, err
	}
	if o.Multiple {
		return wruntime.OpenMultipleFilesDialog(a.ctx, opts)
	}
	p, err := wruntime.OpenFileDialog(a.ctx, opts)
	if p == "" {
		return nil, err
	}
	return []string{p}, err
}

// ---------- window ----------

func (a *App) WindowMinimize()           { wruntime.WindowMinimise(a.ctx) }
func (a *App) WindowToggleMaximize()     { wruntime.WindowToggleMaximise(a.ctx) }
func (a *App) WindowIsMaximized() bool   { return wruntime.WindowIsMaximised(a.ctx) }
func (a *App) WindowClose()              { wruntime.Quit(a.ctx) }
func (a *App) ClipboardSetText(s string) { _ = wruntime.ClipboardSetText(a.ctx, s) }
func (a *App) LogPath() string           { return a.dirs.Log() }
func (a *App) GetVersion() string        { return a.version }

// ---------- long operations ----------

// beginOp registers a cancellable operation; only one may run at a time.
func (a *App) beginOp(name string) (context.Context, func(), error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cancelOp != nil {
		return nil, nil, fmt.Errorf("busy: %s is still running", a.opName)
	}
	ctx, cancel := context.WithCancel(a.ctx)
	a.cancelOp, a.opName = cancel, name
	return ctx, func() {
		a.mu.Lock()
		a.cancelOp, a.opName = nil, ""
		a.mu.Unlock()
		cancel()
	}, nil
}

// CancelOperation cancels the running install / uninstall / lint.
func (a *App) CancelOperation() {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cancelOp != nil {
		a.cancelOp()
	}
}

func (a *App) recordError(op string, err error) {
	if err != nil && !errors.Is(err, context.Canceled) {
		a.log.Error(op, "err", err)
	}
}

func elapsed(t time.Time) string { return time.Since(t).Round(100 * time.Millisecond).String() }
