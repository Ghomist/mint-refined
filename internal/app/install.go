package app

import (
	"context"
	"errors"
	"time"

	"mint-refined/internal/drg"
	"mint-refined/internal/installer"
	"mint-refined/internal/kernel"
	"mint-refined/internal/modio"
	"mint-refined/internal/mods"
	"mint-refined/internal/profiles"
	"mint-refined/internal/update"
)

type GameState struct {
	Installation *drg.Installation    `json:"installation"`
	Status       installer.GameStatus `json:"status"`
	Last         *installer.State     `json:"last"`
	// Dirty: the active profile differs from what was last installed.
	Dirty bool   `json:"dirty"`
	Busy  string `json:"busy"`
}

func (a *App) GetGameState() GameState {
	inst := a.installation()
	gs := GameState{Status: installer.Status(inst), Last: a.inst.LoadState()}
	if inst != nil {
		gs.Installation = inst
	}
	a.mu.Lock()
	gs.Busy = a.opName
	a.mu.Unlock()
	p := a.profiles.ActiveProfile()
	var entries []profiles.ModEntry
	var urls []string
	for _, m := range p.Mods {
		if m.Enabled {
			entries = append(entries, m)
			urls = append(urls, m.URL)
		}
	}
	ctx, cancel := context.WithTimeout(a.ctx, 10*time.Second)
	defer cancel()
	fp := installer.Fingerprint(entries, a.mods.ResolveAll(ctx, urls, false), a.settings.Get().ModdedTag)
	if len(entries) == 0 && gs.Last == nil {
		// Nothing enabled and never installed: only dirty if leftovers of ours are in the game.
		gs.Dirty = gs.Status.ModsPak || gs.Status.Hook || len(gs.Status.DirectPaks) > 0
		return gs
	}
	gs.Dirty = gs.Last == nil || gs.Last.Fingerprint != fp || gs.Last.Profile != p.Name || (inst != nil && gs.Last.GameRoot != inst.Root) || (inst != nil && !gs.Status.ModsPak)
	return gs
}

// Install applies the active profile. Async: emits "install:progress", then
// "install:done" (installer.State) or "install:error" (installer.Failure).
func (a *App) Install() error {
	ctx, done, err := a.beginOp("install")
	if err != nil {
		return err
	}
	inst := a.installation()
	p := a.profiles.ActiveProfile()
	s := a.settings.Get()
	check := s.AutoUpdateMods && s.ModioToken != ""
	moddedTag := s.ModdedTag
	go func() {
		defer done()
		start := time.Now()
		st, err := a.inst.Install(ctx, inst, p, check, moddedTag, func(pr installer.Progress) { a.emit("install:progress", pr) })
		if err != nil {
			a.recordError("install", err)
			a.emit("install:error", toFailure(err))
			return
		}
		a.log.Info("installed", "profile", p.Name, "integrated", st.Integrated, "direct", len(st.DirectPaks), "took", elapsed(start))
		a.emit("install:done", st)
	}()
	return nil
}

func toFailure(err error) installer.Failure {
	var f *installer.Failure
	if errors.As(err, &f) {
		return *f
	}
	if errors.Is(err, context.Canceled) {
		return installer.Failure{Message: "cancelled"}
	}
	return installer.Failure{Message: err.Error(), AuthError: modio.IsAuthError(err)}
}

// Uninstall removes mods_P.pak, the hook and direct paks.
func (a *App) Uninstall() error {
	ctx, done, err := a.beginOp("uninstall")
	if err != nil {
		return err
	}
	defer done()
	var ids []int
	for _, m := range a.profiles.ActiveProfile().Mods {
		if !m.Enabled {
			continue
		}
		if p, err := modio.ParseModURL(m.URL); err == nil && p.ModID != 0 {
			ids = append(ids, p.ModID)
		}
	}
	err = a.inst.Uninstall(ctx, a.installation(), ids)
	a.recordError("uninstall", err)
	return err
}

// RunLints lints the active profile's enabled, downloaded mods. Async: emits
// "lint:done" (map lint id -> result) or "lint:error" ({message}).
func (a *App) RunLints(lints []string) error {
	ctx, done, err := a.beginOp("lint")
	if err != nil {
		return err
	}
	var urls []string
	for _, m := range a.profiles.ActiveProfile().Mods {
		if m.Enabled {
			urls = append(urls, m.URL)
		}
	}
	gamePak := ""
	if inst := a.installation(); inst != nil {
		gamePak = inst.MainPak()
	}
	go func() {
		defer done()
		resolved := a.mods.ResolveAll(ctx, urls, a.settings.Get().ModioToken != "")
		var list []kernel.LintMod
		var missing []string
		for _, r := range resolved {
			path, err := a.mods.Fetch(ctx, r, func(done, total int64) {
				a.emit("lint:progress", map[string]any{"modUrl": r.URL, "bytes": done, "size": total})
			})
			if err != nil {
				missing = append(missing, r.URL)
				continue
			}
			list = append(list, kernel.LintMod{URL: r.URL, Path: path})
		}
		report, err := a.kernel.Lint(ctx, gamePak, list, lints, nil)
		if err != nil {
			a.recordError("lint", err)
			a.emit("lint:error", map[string]string{"message": err.Error()})
			return
		}
		a.emit("lint:done", map[string]any{"report": report, "missing": missing})
	}()
	return nil
}

// ---------- cache ----------

type CacheInfo struct {
	Bytes int64  `json:"bytes"`
	Dir   string `json:"dir"`
}

func (a *App) GetCacheInfo() CacheInfo {
	return CacheInfo{Bytes: a.mods.CacheSize(), Dir: a.dirs.Cache}
}

// PruneCache deletes downloaded files no profile references (current versions only).
func (a *App) PruneCache() (int64, error) {
	var urls []string
	for _, p := range a.profiles.Get().Profiles {
		for _, m := range p.Mods {
			urls = append(urls, m.URL)
		}
	}
	keep := map[string]bool{}
	for _, r := range a.mods.ResolveAll(a.ctx, urls, false) {
		if r.Provider != mods.ProviderFile && r.LocalPath != "" {
			keep[r.LocalPath] = true
		}
	}
	return a.mods.PruneBlobs(keep)
}

// ---------- app updates ----------

func (a *App) CheckAppUpdate() (*update.Release, error) {
	ctx, cancel := context.WithTimeout(a.ctx, 30*time.Second)
	defer cancel()
	return update.Check(ctx, a.version)
}

// ApplyAppUpdate downloads the new version, restarts into it and quits. Emits "update:progress".
func (a *App) ApplyAppUpdate() error {
	ctx, cancel := context.WithTimeout(a.ctx, 15*time.Minute)
	defer cancel()
	r, err := update.Check(ctx, a.version)
	if err != nil {
		return err
	}
	if !r.Newer {
		return errors.New("already up to date")
	}
	if err := update.Apply(ctx, r, func(done, total int64) {
		a.emit("update:progress", map[string]int64{"bytes": done, "size": total})
	}); err != nil {
		return err
	}
	a.WindowClose()
	return nil
}
