package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"mint-refined/internal/installer"
	"os"
	"path/filepath"
	"strings"
	"time"

	"mint-refined/internal/kernel"
	"mint-refined/internal/modio"
	"mint-refined/internal/mods"
	"mint-refined/internal/profiles"
)

// ---------- profiles ----------

func (a *App) GetProfiles() profiles.Data { return a.profiles.Get() }

func (a *App) SetActiveProfile(name string) (profiles.Data, error) { return a.profiles.SetActive(name) }

func (a *App) CreateProfile(name, copyFrom string) (profiles.Data, error) {
	return a.profiles.Create(name, copyFrom)
}

func (a *App) RenameProfile(from, to string) (profiles.Data, error) {
	return a.profiles.Rename(from, to)
}

func (a *App) DeleteProfile(name string) (profiles.Data, error) { return a.profiles.Delete(name) }

// SetMods replaces a profile's list (reorder, toggles, mode changes, removal).
func (a *App) SetMods(profile string, list []profiles.ModEntry) (profiles.Data, error) {
	return a.profiles.SetMods(profile, list)
}

type AddResult struct {
	Data      profiles.Data `json:"data"`
	Added     []string      `json:"added"`
	DepsAdded []string      `json:"depsAdded"`
	Skipped   []string      `json:"skipped"` // already in profile
	Errors    []AddError    `json:"errors"`
}

type AddError struct {
	Input     string `json:"input"`
	Message   string `json:"message"`
	AuthError bool   `json:"authError"`
}

// AddMods adds mod.io links, http links or local files (one per entry; text with
// several lines is split). mod.io mods are resolved so the stored url carries the
// mod id, and their dependencies are added too.
func (a *App) AddMods(profile string, inputs []string) (AddResult, error) {
	ctx, cancel := context.WithTimeout(a.ctx, 2*time.Minute)
	defer cancel()
	var items []string
	for _, in := range inputs {
		for _, line := range strings.FieldsFunc(in, func(r rune) bool { return r == '\n' || r == '\r' }) {
			if s := strings.Trim(strings.TrimSpace(line), `"`); s != "" {
				items = append(items, s)
			}
		}
	}
	res := AddResult{Added: []string{}, DepsAdded: []string{}, Skipped: []string{}, Errors: []AddError{}}
	var entries []profiles.ModEntry
	queued := map[string]bool{}
	var queue func(url string, isDep bool)
	queue = func(raw string, isDep bool) {
		switch mods.ProviderOf(raw) {
		case mods.ProviderModio:
			r := a.mods.Resolve(ctx, raw, true)
			if r.Error != "" && r.ModioID == 0 {
				res.Errors = append(res.Errors, AddError{Input: raw, Message: r.Error, AuthError: r.AuthError})
				return
			}
			u := r.CanonicalURL()
			if queued[u] {
				return
			}
			queued[u] = true
			entries = append(entries, profiles.ModEntry{URL: u, Enabled: true, Required: r.RequiredByAll, Mode: profiles.ModeIntegrate})
			if isDep {
				res.DepsAdded = append(res.DepsAdded, u)
			} else {
				res.Added = append(res.Added, u)
			}
			for _, d := range r.Deps {
				queue(d, true)
			}
		case mods.ProviderHTTP:
			if !queued[raw] {
				queued[raw] = true
				entries = append(entries, profiles.ModEntry{URL: raw, Enabled: true, Mode: profiles.ModeIntegrate})
				res.Added = append(res.Added, raw)
			}
		default:
			p, err := filepath.Abs(raw)
			if err != nil {
				p = raw
			}
			st, err := os.Stat(p)
			if err != nil || st.IsDir() {
				res.Errors = append(res.Errors, AddError{Input: raw, Message: "not a mod.io link, http link or existing file"})
				return
			}
			if ext := strings.ToLower(filepath.Ext(p)); ext != ".pak" && ext != ".zip" {
				res.Errors = append(res.Errors, AddError{Input: raw, Message: "only .pak and .zip files are supported"})
				return
			}
			if !queued[p] {
				queued[p] = true
				entries = append(entries, profiles.ModEntry{URL: p, Enabled: true, Mode: profiles.ModeIntegrate})
				res.Added = append(res.Added, p)
			}
		}
	}
	for _, it := range items {
		queue(it, false)
	}
	before := map[string]bool{}
	for _, p := range a.profiles.Get().Profiles {
		if p.Name == profile {
			for _, m := range p.Mods {
				before[m.URL] = true
			}
		}
	}
	data, _, err := a.profiles.AddMods(profile, entries)
	res.Data = data
	// Report what was actually new.
	after := map[string]bool{}
	for _, p := range data.Profiles {
		if p.Name == profile {
			for _, m := range p.Mods {
				after[m.URL] = true
			}
		}
	}
	filter := func(list []string) []string {
		out := []string{}
		for _, u := range list {
			if after[u] && !before[u] {
				out = append(out, u)
			} else {
				res.Skipped = append(res.Skipped, u)
			}
		}
		return out
	}
	res.Added, res.DepsAdded = filter(res.Added), filter(res.DepsAdded)
	return res, err
}

// ---------- resolution ----------

// ResolveMods returns metadata for urls. online=false only uses the cache (fast).
func (a *App) ResolveMods(urls []string, online bool) []*mods.Resolved {
	ctx, cancel := context.WithTimeout(a.ctx, 3*time.Minute)
	defer cancel()
	if online && a.settings.Get().ModioToken == "" {
		online = false
	}
	list := a.mods.ResolveAll(ctx, urls, online)
	installer.MarkLocalUpdates(a.inst.LoadState(), list)
	return list
}

// CheckModUpdates refreshes mod.io metadata for the active profile.
func (a *App) CheckModUpdates() (int, error) {
	ctx, cancel := context.WithTimeout(a.ctx, 3*time.Minute)
	defer cancel()
	p := a.profiles.ActiveProfile()
	urls := make([]string, 0, len(p.Mods))
	for _, m := range p.Mods {
		urls = append(urls, m.URL)
	}
	n, err := a.mods.CheckUpdates(ctx, urls)
	a.recordError("check updates", err)
	return n, err
}

func (a *App) ModVersions(modioID int) ([]mods.ModioFile, error) {
	ctx, cancel := context.WithTimeout(a.ctx, time.Minute)
	defer cancel()
	return a.mods.Versions(ctx, modioID)
}

// PinVersion pins (fileID>0) or unpins (fileID==0) a mod.io mod in a profile.
func (a *App) PinVersion(profile, url string, fileID int) (profiles.Data, error) {
	p, err := modio.ParseModURL(url)
	if err != nil {
		return profiles.Data{}, err
	}
	if p.ModID == 0 {
		return profiles.Data{}, errors.New("mod is not resolved yet")
	}
	p.FileID = fileID
	return a.profiles.ReplaceURL(profile, url, p.String())
}

type SearchHit struct {
	URL       string   `json:"url"`
	Name      string   `json:"name"`
	Author    string   `json:"author"`
	Summary   string   `json:"summary"`
	Logo      string   `json:"logo"`
	Downloads int      `json:"downloads"`
	Approval  string   `json:"approval"`
	Tags      []string `json:"tags"`
	Updated   int64    `json:"updated"`
}

type SearchResult struct {
	Hits  []SearchHit `json:"hits"`
	Total int         `json:"total"`
}

func hitOf(m *modio.Mod) SearchHit {
	return SearchHit{
		URL:  modio.ModURL{NameID: m.NameID, ModID: m.ID}.String(),
		Name: m.Name, Author: m.SubmittedBy.Username, Summary: m.Summary, Logo: m.Logo.Thumb320,
		Downloads: m.Stats.DownloadsTotal, Approval: modio.ApprovalOf(m.TagNames()), Tags: m.TagNames(), Updated: m.DateUpdated,
	}
}

// SearchModio returns one page (24 mods) of mod.io results for query and sort.
func (a *App) SearchModio(query, sort string, offset int) (SearchResult, error) {
	ctx, cancel := context.WithTimeout(a.ctx, 30*time.Second)
	defer cancel()
	list, total, err := a.mods.Client().SearchPage(ctx, query, sort, offset, 24)
	var apiErr *modio.APIError
	if err != nil && sort != "-downloads_total" && errors.As(err, &apiErr) && apiErr.Status >= 400 && apiErr.Status < 500 && !modio.IsAuthError(err) {
		// mod.io rejected the sort field: fall back to the one that always works.
		list, total, err = a.mods.Client().SearchPage(ctx, query, "-downloads_total", offset, 24)
	}
	if err != nil {
		return SearchResult{}, err
	}
	a.mods.Remember(list)
	out := SearchResult{Hits: make([]SearchHit, 0, len(list)), Total: total}
	for i := range list {
		out.Hits = append(out.Hits, hitOf(&list[i]))
	}
	return out, nil
}

// ---------- inspection (integrate vs direct) ----------

// InspectMods inspects downloaded/local mods (uncached mod.io mods are skipped).
func (a *App) InspectMods(urls []string) (map[string]*mods.Inspection, error) {
	ctx, cancel := context.WithTimeout(a.ctx, 2*time.Minute)
	defer cancel()
	out := map[string]*mods.Inspection{}
	var todo []string
	byPath := map[string][]string{}
	for _, r := range a.mods.ResolveAll(ctx, urls, false) {
		if !r.Cached {
			continue
		}
		if in := a.mods.CachedInspection(r.LocalPath); in != nil {
			out[r.URL] = in
			continue
		}
		if len(byPath[r.LocalPath]) == 0 {
			todo = append(todo, r.LocalPath)
		}
		byPath[r.LocalPath] = append(byPath[r.LocalPath], r.URL)
	}
	if len(todo) > 0 {
		res, err := a.kernel.Inspect(ctx, todo)
		if err != nil {
			return out, err
		}
		for _, r := range res {
			in := &mods.Inspection{
				HasInitSpacerig: r.HasInitSpacerig, HasInitCave: r.HasInitCave, HasAssetRegistry: r.HasAssetRegistry,
				PakCount: r.PakCount, FileCount: r.FileCount, MountPoint: r.MountPoint, PakVersion: r.PakVersion,
				SamplePaths: r.SamplePaths, Error: r.Error,
			}
			a.mods.StoreInspection(r.Path, in)
			for _, u := range byPath[r.Path] {
				out[u] = in
			}
		}
	}
	return out, nil
}

// ---------- share ----------

type sharedList struct {
	App  string   `json:"app"`
	Name string   `json:"name"`
	Mods []string `json:"mods"`
}

// ExportProfile returns a shareable text: one mod.io/http url per line (local files are skipped).
func (a *App) ExportProfile(name string) (string, error) {
	for _, p := range a.profiles.Get().Profiles {
		if p.Name != name {
			continue
		}
		var b strings.Builder
		for _, m := range p.Mods {
			if m.Enabled && mods.ProviderOf(m.URL) != mods.ProviderFile {
				b.WriteString(m.URL)
				b.WriteByte('\n')
			}
		}
		return b.String(), nil
	}
	return "", fmt.Errorf("no profile %q", name)
}

// ParseShared extracts urls from pasted text or an exported JSON list.
func ParseShared(text string) []string {
	var sl sharedList
	if json.Unmarshal([]byte(text), &sl) == nil && len(sl.Mods) > 0 {
		return sl.Mods
	}
	var out []string
	for _, f := range strings.Fields(text) {
		if strings.HasPrefix(f, "http://") || strings.HasPrefix(f, "https://") {
			out = append(out, f)
		}
	}
	return out
}

// Lints available in the kernel (for the settings page).
func (a *App) AvailableLints() []string { return kernel.AllLints }
