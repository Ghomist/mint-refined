// Package installer applies a profile to the game: download, integrate, place direct paks.
package installer

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"mint-refined/internal/drg"
	"mint-refined/internal/kernel"
	"mint-refined/internal/modio"
	"mint-refined/internal/mods"
	"mint-refined/internal/paths"
	"mint-refined/internal/profiles"
)

// DirectPrefix marks paks placed by "direct" mode. "zz" keeps them after mods_P.pak.
const DirectPrefix = "zzmr_"

type Installer struct {
	Mods   *mods.Manager
	Kernel *kernel.Kernel
	Dirs   paths.Dirs
}

// Progress is reported to the UI.
type Progress struct {
	Stage   string  `json:"stage"` // resolve | download | inspect | integrate | direct | done
	ModURL  string  `json:"modUrl,omitempty"`
	ModName string  `json:"modName,omitempty"`
	Current int     `json:"current"`
	Total   int     `json:"total"`
	Bytes   int64   `json:"bytes,omitempty"`
	Size    int64   `json:"size,omitempty"`
	Ratio   float64 `json:"ratio"` // overall 0..1
	Message string  `json:"message,omitempty"`
}

// Failure carries the mod that failed, if any.
type Failure struct {
	ModURL    string `json:"modUrl"`
	Message   string `json:"message"`
	AuthError bool   `json:"authError"`
}

func (f *Failure) Error() string { return f.Message }

// State is what was last installed (stored in the data dir).
type State struct {
	Profile     string   `json:"profile"`
	Fingerprint string   `json:"fingerprint"`
	InstalledAt int64    `json:"installedAt"`
	GameRoot    string   `json:"gameRoot"`
	Integrated  int      `json:"integrated"`
	DirectPaks  []string `json:"directPaks"`
	// LocalStamps: url -> LocalStamp of each local file mod at install time.
	LocalStamps map[string]string `json:"localStamps,omitempty"`
}

// MarkLocalUpdates flags local file mods whose source changed since they were
// last applied (shown like an online update).
func MarkLocalUpdates(st *State, list []*mods.Resolved) {
	if st == nil || len(st.LocalStamps) == 0 {
		return
	}
	for _, r := range list {
		if r == nil || r.LocalStamp == "" {
			continue
		}
		if old, ok := st.LocalStamps[r.URL]; ok && old != r.LocalStamp {
			r.LocalUpdated = true
		}
	}
}

func (in *Installer) stateFile() string { return filepath.Join(in.Dirs.Data, "install-state.json") }

func (in *Installer) LoadState() *State {
	var s State
	if ok, err := paths.ReadJSON(in.stateFile(), &s); !ok || err != nil {
		return nil
	}
	return &s
}

// Fingerprint identifies an installed configuration (order, modes, versions and
// integration options matter).
func Fingerprint(entries []profiles.ModEntry, resolved []*mods.Resolved, moddedTag bool) string {
	h := sha1.New()
	for i, e := range entries {
		fmt.Fprintf(h, "%s|%s|%v|", e.URL, e.Mode, e.Required)
		if i < len(resolved) && resolved[i] != nil {
			fmt.Fprintf(h, "%d|%s|%s", resolved[i].FileID, resolved[i].LocalPath, resolved[i].LocalStamp)
		}
		h.Write([]byte{'\n'})
	}
	if !moddedTag {
		h.Write([]byte("notag\n"))
	}
	return hex.EncodeToString(h.Sum(nil))
}

// Install applies the enabled mods of profile p to the game.
func (in *Installer) Install(ctx context.Context, inst *drg.Installation, p profiles.Profile, checkUpdates, moddedTag bool, emit func(Progress)) (*State, error) {
	if inst == nil || !inst.Valid() {
		return nil, errors.New("game installation not found; set the game path in Settings")
	}
	var entries []profiles.ModEntry
	for _, m := range p.Mods {
		if m.Enabled {
			entries = append(entries, m)
		}
	}
	n := len(entries)
	urls := make([]string, n)
	for i, e := range entries {
		urls[i] = e.URL
	}

	// 1. resolve (+ refresh mod.io metadata)
	emit(Progress{Stage: "resolve", Total: n, Ratio: 0.02})
	if checkUpdates && hasModio(urls) {
		if _, err := in.Mods.CheckUpdates(ctx, urls); err != nil {
			if modio.IsAuthError(err) {
				return nil, &Failure{Message: err.Error(), AuthError: true}
			}
			// Offline / transient: continue with cached metadata.
			emit(Progress{Stage: "resolve", Total: n, Ratio: 0.03, Message: "update check failed: " + err.Error()})
		}
	}
	resolved := in.Mods.ResolveAll(ctx, urls, true)
	for _, r := range resolved {
		if r.Error != "" && !r.Cached {
			return nil, &Failure{ModURL: r.URL, Message: fmt.Sprintf("%s: %s", r.Name, r.Error), AuthError: r.AuthError}
		}
	}

	// 2. download (3 at a time)
	files := make([]string, n)
	if err := in.downloadAll(ctx, resolved, files, emit); err != nil {
		return nil, err
	}

	// 3. direct-mode paks
	var direct []string
	var integrate []kernel.IntegrateMod
	for i, e := range entries {
		r := resolved[i]
		if e.Mode == profiles.ModeDirect {
			emit(Progress{Stage: "direct", ModURL: r.URL, ModName: r.Name, Current: i + 1, Total: n, Ratio: 0.75})
			name := fmt.Sprintf("%s%03d_%s_P.pak", DirectPrefix, i, slug(r.Name))
			dest := filepath.Join(inst.PaksDir(), name)
			if err := in.Kernel.ExtractPak(ctx, files[i], dest); err != nil {
				return nil, &Failure{ModURL: r.URL, Message: fmt.Sprintf("%s: %v", r.Name, err)}
			}
			direct = append(direct, name)
			continue
		}
		integrate = append(integrate, kernel.IntegrateMod{
			Name: r.Name, URL: r.CanonicalURL(), Path: files[i], Required: e.Required || r.RequiredByAll,
			Approval: r.Approval, Version: r.Version, Author: r.Author,
		})
	}
	if err := removeStaleDirect(inst.PaksDir(), direct); err != nil {
		return nil, err
	}

	// 4. integrate
	total := len(integrate)
	emit(Progress{Stage: "integrate", Total: total, Ratio: 0.8})
	_, err := in.Kernel.Integrate(ctx, inst.MainPak(), integrate, moddedTag, func(ev kernel.Event) {
		if ev.Type != "progress" {
			return
		}
		ratio := 0.8
		if ev.Stage == "mod" && ev.Total > 0 {
			ratio = 0.8 + 0.15*float64(ev.Current)/float64(ev.Total)
		} else if ev.Stage == "finalize" {
			ratio = 0.97
		}
		emit(Progress{Stage: "integrate", ModURL: ev.ModURL, Current: ev.Current, Total: ev.Total, Ratio: ratio, Message: ev.Stage})
	})
	if err != nil {
		var ke *kernel.Error
		if errors.As(err, &ke) {
			return nil, &Failure{ModURL: ke.ModURL, Message: ke.Message}
		}
		return nil, err
	}

	st := &State{
		Profile:     p.Name,
		Fingerprint: Fingerprint(entries, resolved, moddedTag),
		InstalledAt: time.Now().Unix(),
		GameRoot:    inst.Root,
		Integrated:  total,
		DirectPaks:  direct,
		LocalStamps: map[string]string{},
	}
	for _, r := range resolved {
		if r != nil && r.LocalStamp != "" {
			st.LocalStamps[r.URL] = r.LocalStamp
		}
	}
	_ = paths.WriteJSON(in.stateFile(), st)
	emit(Progress{Stage: "done", Current: n, Total: n, Ratio: 1})
	return st, nil
}

func (in *Installer) downloadAll(ctx context.Context, resolved []*mods.Resolved, files []string, emit func(Progress)) error {
	n := len(resolved)
	var (
		mu       sync.Mutex
		done     int
		firstErr error
		wg       sync.WaitGroup
	)
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	sem := make(chan struct{}, 3)
	for i, r := range resolved {
		if r.Cached {
			files[i] = r.LocalPath
			mu.Lock()
			done++
			mu.Unlock()
			continue
		}
		wg.Add(1)
		go func(i int, r *mods.Resolved) {
			defer wg.Done()
			select {
			case sem <- struct{}{}:
			case <-ctx.Done():
				return
			}
			defer func() { <-sem }()
			p, err := in.Mods.Fetch(ctx, r, func(b, size int64) {
				mu.Lock()
				d := done
				mu.Unlock()
				emit(Progress{Stage: "download", ModURL: r.URL, ModName: r.Name, Current: d, Total: n, Bytes: b, Size: size,
					Ratio: 0.05 + 0.65*float64(d)/float64(max(n, 1))})
			})
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				if firstErr == nil {
					firstErr = &Failure{ModURL: r.URL, Message: fmt.Sprintf("%s: %v", r.Name, err), AuthError: modio.IsAuthError(err)}
					cancel()
				}
				return
			}
			files[i] = p
			done++
		}(i, r)
	}
	wg.Wait()
	return firstErr
}

// Uninstall removes everything mint-refined placed in the game.
func (in *Installer) Uninstall(ctx context.Context, inst *drg.Installation, enabledModioIDs []int) error {
	if inst == nil {
		return errors.New("game installation not found")
	}
	if err := in.Kernel.Uninstall(ctx, inst.MainPak(), enabledModioIDs); err != nil {
		return err
	}
	if err := removeStaleDirect(inst.PaksDir(), nil); err != nil {
		return err
	}
	_ = os.Remove(in.stateFile())
	return nil
}

func removeStaleDirect(dir string, keep []string) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return err
	}
	keepSet := map[string]bool{}
	for _, k := range keep {
		keepSet[strings.ToLower(k)] = true
	}
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || !strings.HasPrefix(name, DirectPrefix) || keepSet[strings.ToLower(name)] {
			continue
		}
		if err := os.Remove(filepath.Join(dir, name)); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}
	return nil
}

// GameStatus describes what is currently in the game folder.
type GameStatus struct {
	ModsPak     bool     `json:"modsPak"`
	ModsPakSize int64    `json:"modsPakSize"`
	Hook        bool     `json:"hook"`
	DirectPaks  []string `json:"directPaks"`
	OtherPaks   []string `json:"otherPaks"` // *_P.pak not managed by us (e.g. manually dropped voice packs)
}

func Status(inst *drg.Installation) GameStatus {
	var gs GameStatus
	if inst == nil {
		return gs
	}
	if st, err := os.Stat(inst.ModsPak()); err == nil {
		gs.ModsPak, gs.ModsPakSize = true, st.Size()
	}
	if _, err := os.Stat(inst.HookDLL()); err == nil {
		gs.Hook = true
	}
	main := strings.ToLower(filepath.Base(inst.MainPak()))
	entries, _ := os.ReadDir(inst.PaksDir())
	for _, e := range entries {
		name := e.Name()
		lower := strings.ToLower(name)
		switch {
		case e.IsDir() || !strings.HasSuffix(lower, ".pak") || lower == main || lower == "mods_p.pak":
		case strings.HasPrefix(name, DirectPrefix):
			gs.DirectPaks = append(gs.DirectPaks, name)
		default:
			gs.OtherPaks = append(gs.OtherPaks, name)
		}
	}
	return gs
}

func hasModio(urls []string) bool {
	for _, u := range urls {
		if mods.ProviderOf(u) == mods.ProviderModio {
			return true
		}
	}
	return false
}

var reSlug = regexp.MustCompile(`[^A-Za-z0-9]+`)

func slug(s string) string {
	s = strings.Trim(reSlug.ReplaceAllString(s, "-"), "-")
	if len(s) > 40 {
		s = s[:40]
	}
	if s == "" {
		s = "mod"
	}
	return s
}
