package mods

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"

	"mint-refined/internal/modio"
)

type Provider string

const (
	ProviderModio Provider = "modio"
	ProviderHTTP  Provider = "http"
	ProviderFile  Provider = "file"
)

// ProviderOf classifies a mod url.
func ProviderOf(u string) Provider {
	if modio.IsModURL(u) {
		return ProviderModio
	}
	if lu := strings.ToLower(u); strings.HasPrefix(lu, "http://") || strings.HasPrefix(lu, "https://") {
		return ProviderHTTP
	}
	return ProviderFile
}

// Resolved is what the UI shows for a mod and what installation needs.
var errNotResolved = errors.New("not resolved yet")

type Resolved struct {
	URL           string   `json:"url"`
	Provider      Provider `json:"provider"`
	Name          string   `json:"name"`
	Author        string   `json:"author"`
	Summary       string   `json:"summary"`
	Version       string   `json:"version"`
	Approval      string   `json:"approval"` // verified | approved | sandbox
	RequiredByAll bool     `json:"requiredByAll"`
	Tags          []string `json:"tags"`
	Logo          string   `json:"logo"`
	ProfileURL    string   `json:"profileUrl"`
	ModioID       int      `json:"modioId"`
	FileID        int      `json:"fileId"`
	LatestFileID  int      `json:"latestFileId"`
	Pinned        bool     `json:"pinned"`
	Size          int64    `json:"size"`
	DateUpdated   int64    `json:"dateUpdated"`
	Deps          []string `json:"deps"` // canonical urls of dependencies
	LocalPath     string   `json:"localPath"`
	Cached        bool     `json:"cached"`
	Gone          bool     `json:"gone"`
	Error         string   `json:"error,omitempty"`
	AuthError     bool     `json:"authError,omitempty"`
	// Pending: no metadata cached yet and we are offline / have no token.
	Pending bool `json:"pending,omitempty"`
	// LocalStamp identifies the current content of a local file mod (size +
	// mtime); LocalUpdated is set when it differs from what was last applied.
	LocalStamp   string `json:"localStamp,omitempty"`
	LocalUpdated bool   `json:"localUpdated,omitempty"`
}

// CanonicalURL is the url a newly added mod should be stored under.
func (r *Resolved) CanonicalURL() string {
	if r.Provider == ProviderModio && r.ModioID != 0 {
		u := modio.ModURL{NameID: modioNameID(r.URL), ModID: r.ModioID}
		if r.Pinned {
			u.FileID = r.FileID
		}
		return u.String()
	}
	return r.URL
}

func modioNameID(u string) string {
	p, _ := modio.ParseModURL(u)
	return p.NameID
}

type Manager struct {
	blobs string
	md    *metadata

	mu     sync.RWMutex
	client *modio.Client
	ua     string

	// per-file locks so concurrent fetches of the same mod don't race
	fileLocks sync.Map
}

func NewManager(metadataFile, blobDir, userAgent string) *Manager {
	return &Manager{blobs: blobDir, md: loadMetadata(metadataFile), ua: userAgent, client: modio.New("", userAgent)}
}

func (m *Manager) SetToken(token string) {
	m.mu.Lock()
	m.client = modio.New(token, m.ua)
	m.mu.Unlock()
}

func (m *Manager) Client() *modio.Client {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.client
}

// ---------- resolution ----------

// Resolve resolves a single url. With online=false only cached data is used.
func (m *Manager) Resolve(ctx context.Context, u string, online bool) *Resolved {
	switch ProviderOf(u) {
	case ProviderModio:
		return m.resolveModio(ctx, u, online)
	case ProviderHTTP:
		return m.resolveHTTP(u)
	default:
		return m.resolveFile(u)
	}
}

// ResolveAll resolves many urls; mod.io lookups for unknown mods are batched.
func (m *Manager) ResolveAll(ctx context.Context, urls []string, online bool) []*Resolved {
	if online {
		m.prefetchModio(ctx, urls)
	}
	out := make([]*Resolved, len(urls))
	for i, u := range urls {
		out[i] = m.Resolve(ctx, u, online)
	}
	return out
}

// prefetchModio fetches metadata for mod.io mods that have an id but aren't cached yet.
func (m *Manager) prefetchModio(ctx context.Context, urls []string) {
	var ids []int
	m.md.with(func(md *metadataFile) bool {
		for _, u := range urls {
			p, err := modio.ParseModURL(u)
			if err != nil || p.ModID == 0 {
				continue
			}
			if c := md.Modio[p.ModID]; c == nil || md.Files[c.LatestFileID] == nil {
				ids = append(ids, p.ModID)
			}
		}
		return false
	})
	if len(ids) == 0 {
		return
	}
	mods, err := m.Client().ModsByIDs(ctx, ids)
	if err != nil {
		return // individual resolution will surface the error
	}
	m.storeMods(mods)
}

func (m *Manager) storeMods(mods []modio.Mod) {
	m.md.with(func(md *metadataFile) bool {
		for i := range mods {
			storeMod(md, &mods[i])
		}
		return true
	})
}

func storeMod(md *metadataFile, mod *modio.Mod) *ModioMod {
	prev := md.Modio[mod.ID]
	c := &ModioMod{
		ID:          mod.ID,
		NameID:      mod.NameID,
		Name:        mod.Name,
		Author:      mod.SubmittedBy.Username,
		Summary:     mod.Summary,
		Logo:        mod.Logo.Thumb320,
		ProfileURL:  mod.ProfileURL,
		Tags:        mod.TagNames(),
		HasDeps:     mod.Dependencies,
		DateUpdated: mod.DateUpdated,
		Downloads:   mod.Stats.DownloadsTotal,
		FetchedAt:   now(),
	}
	if prev != nil && prev.DepsFetched && prev.DateUpdated == mod.DateUpdated {
		c.Deps, c.DepsFetched = prev.Deps, true
	}
	if mod.Modfile != nil {
		c.LatestFileID = mod.Modfile.ID
		storeFile(md, mod.Modfile)
	}
	md.Modio[mod.ID] = c
	md.NameIDs[mod.NameID] = mod.ID
	return c
}

func storeFile(md *metadataFile, f *modio.File) {
	md.Files[f.ID] = &ModioFile{
		ID: f.ID, ModID: f.ModID, Version: f.Version, Filename: f.Filename,
		Size: f.Filesize, MD5: f.Filehash.MD5, DateAdded: f.DateAdded, Changelog: f.Changelog,
	}
}

func (m *Manager) resolveModio(ctx context.Context, raw string, online bool) *Resolved {
	r := &Resolved{URL: raw, Provider: ProviderModio}
	p, err := modio.ParseModURL(raw)
	if err != nil {
		r.Error = err.Error()
		return r
	}
	r.Name = p.NameID
	r.Pinned = p.FileID != 0
	fail := func(err error) *Resolved {
		r.Error = err.Error()
		r.AuthError = modio.IsAuthError(err)
		r.Pending = errors.Is(err, errNotResolved)
		if modio.Kind(err) == modio.KindNotFound {
			r.Gone = true
		}
		return r
	}

	// 1. mod id
	modID := p.ModID
	if modID == 0 {
		m.md.with(func(md *metadataFile) bool { modID = md.NameIDs[p.NameID]; return false })
	}
	if modID == 0 {
		if !online {
			return fail(errNotResolved)
		}
		mod, err := m.Client().ModByNameID(ctx, p.NameID)
		if err != nil {
			return fail(err)
		}
		m.md.with(func(md *metadataFile) bool { storeMod(md, mod); return true })
		modID = mod.ID
	}

	// 2. mod metadata
	var cm *ModioMod
	m.md.with(func(md *metadataFile) bool { cm = md.Modio[modID]; return false })
	if cm == nil {
		if !online {
			return fail(errNotResolved)
		}
		mod, err := m.Client().Mod(ctx, modID)
		if err != nil {
			return fail(err)
		}
		m.md.with(func(md *metadataFile) bool { cm = storeMod(md, mod); return true })
	}

	// 3. dependencies (only fetched when mod.io says there are some)
	if cm.HasDeps && !cm.DepsFetched && online {
		if deps, err := m.Client().Dependencies(ctx, modID); err == nil {
			m.md.with(func(md *metadataFile) bool {
				c := md.Modio[modID]
				c.Deps = c.Deps[:0]
				for _, d := range deps {
					c.Deps = append(c.Deps, d.ModID)
					if d.NameID != "" {
						md.NameIDs[d.NameID] = d.ModID
					}
				}
				c.DepsFetched = true
				cm = c
				return true
			})
		}
	}

	// 4. file
	fileID := p.FileID
	if fileID == 0 {
		fileID = cm.LatestFileID
	}
	var cf *ModioFile
	m.md.with(func(md *metadataFile) bool { cf = md.Files[fileID]; return false })
	if cf == nil && fileID != 0 && online {
		f, err := m.Client().File(ctx, modID, fileID)
		if err != nil {
			return fail(err)
		}
		m.md.with(func(md *metadataFile) bool { storeFile(md, f); cf = md.Files[fileID]; return true })
	}

	r.Name = cm.Name
	r.Author = cm.Author
	r.Summary = cm.Summary
	r.Tags = cm.Tags
	r.Approval = modio.ApprovalOf(cm.Tags)
	r.RequiredByAll = modio.RequiredByAll(cm.Tags)
	r.Logo = cm.Logo
	r.ProfileURL = cm.ProfileURL
	r.ModioID = modID
	r.LatestFileID = cm.LatestFileID
	r.DateUpdated = cm.DateUpdated
	r.Gone = cm.Gone
	m.md.with(func(md *metadataFile) bool {
		for _, d := range cm.Deps {
			if dm := md.Modio[d]; dm != nil {
				r.Deps = append(r.Deps, modio.ModURL{NameID: dm.NameID, ModID: d}.String())
				continue
			}
			for nameID, id := range md.NameIDs {
				if id == d {
					r.Deps = append(r.Deps, modio.ModURL{NameID: nameID, ModID: d}.String())
					break
				}
			}
		}
		return false
	})
	if cf == nil {
		if fileID == 0 {
			return fail(errors.New("this mod has no downloadable file"))
		}
		return fail(errors.New("file metadata not cached"))
	}
	r.FileID = cf.ID
	r.Version = cf.Version
	if r.Version == "" {
		r.Version = strconv.Itoa(cf.ID)
	}
	r.Size = cf.Size
	r.LocalPath = m.modioBlob(cf)
	r.Cached = fileExists(r.LocalPath)
	return r
}

func (m *Manager) modioBlob(f *ModioFile) string {
	name := sanitize(f.Filename)
	if name == "" {
		name = "mod.zip"
	}
	return filepath.Join(m.blobs, "modio", strconv.Itoa(f.ID), name)
}

func (m *Manager) resolveFile(u string) *Resolved {
	r := &Resolved{URL: u, Provider: ProviderFile, LocalPath: u, Name: strings.TrimSuffix(filepath.Base(u), filepath.Ext(u)), Approval: "sandbox"}
	st, err := os.Stat(u)
	if err != nil {
		r.Error = "file not found"
		return r
	}
	r.Size = st.Size()
	r.DateUpdated = st.ModTime().Unix()
	r.LocalStamp = fmt.Sprintf("%d-%d", st.Size(), st.ModTime().UnixNano())
	r.Cached = true
	r.Version = st.ModTime().Format("2006-01-02 15:04")
	return r
}

func (m *Manager) resolveHTTP(u string) *Resolved {
	name := u
	if pu, err := url.Parse(u); err == nil {
		if b := path.Base(pu.Path); b != "" && b != "/" && b != "." {
			name = b
		}
	}
	r := &Resolved{URL: u, Provider: ProviderHTTP, Name: strings.TrimSuffix(name, path.Ext(name)), Approval: "sandbox"}
	r.LocalPath = m.httpBlob(u)
	if st, err := os.Stat(r.LocalPath); err == nil {
		r.Cached = true
		r.Size = st.Size()
		r.DateUpdated = st.ModTime().Unix()
	}
	return r
}

func (m *Manager) httpBlob(u string) string {
	h := sha1.Sum([]byte(u))
	name := "mod"
	if pu, err := url.Parse(u); err == nil {
		if b := sanitize(path.Base(pu.Path)); b != "" && b != "." {
			name = b
		}
	}
	return filepath.Join(m.blobs, "http", hex.EncodeToString(h[:8]), name)
}

// ---------- update checks ----------

// CheckUpdates refreshes metadata of every mod.io mod referenced by urls whose
// mod changed since the previous check. Returns the number of refreshed mods.
func (m *Manager) CheckUpdates(ctx context.Context, urls []string) (int, error) {
	idSet := map[int]bool{}
	var since int64
	m.md.with(func(md *metadataFile) bool {
		since = md.LastUpdateCheck
		for _, u := range urls {
			p, err := modio.ParseModURL(u)
			if err != nil {
				continue
			}
			id := p.ModID
			if id == 0 {
				id = md.NameIDs[p.NameID]
			}
			if id != 0 {
				idSet[id] = true
			}
		}
		return false
	})
	if len(idSet) == 0 {
		return 0, nil
	}
	ids := make([]int, 0, len(idSet))
	for id := range idSet {
		ids = append(ids, id)
	}
	started := now()
	stale := ids
	if since > 0 {
		changed, err := m.Client().ModsUpdatedSince(ctx, ids, since)
		if err != nil {
			return 0, err
		}
		stale = stale[:0:0]
		for id := range changed {
			stale = append(stale, id)
		}
		// Also refresh mods we've never seen properly.
		m.md.with(func(md *metadataFile) bool {
			for _, id := range ids {
				if md.Modio[id] == nil && !changed[id] {
					stale = append(stale, id)
				}
			}
			return false
		})
	}
	if len(stale) > 0 {
		mods, err := m.Client().ModsByIDs(ctx, stale)
		if err != nil {
			return 0, err
		}
		found := map[int]bool{}
		for _, mod := range mods {
			found[mod.ID] = true
		}
		m.md.with(func(md *metadataFile) bool {
			for i := range mods {
				storeMod(md, &mods[i])
			}
			for _, id := range stale {
				if !found[id] && md.Modio[id] != nil {
					md.Modio[id].Gone = true
				}
			}
			return true
		})
	}
	m.md.with(func(md *metadataFile) bool { md.LastUpdateCheck = started; return true })
	return len(stale), nil
}

// Versions lists all files of a mod.io mod (newest first) for pinning.
func (m *Manager) Versions(ctx context.Context, modID int) ([]ModioFile, error) {
	files, err := m.Client().Files(ctx, modID)
	if err != nil {
		return nil, err
	}
	out := make([]ModioFile, 0, len(files))
	m.md.with(func(md *metadataFile) bool {
		for i := range files {
			storeFile(md, &files[i])
			out = append(out, *md.Files[files[i].ID])
		}
		return true
	})
	return out, nil
}

// ---------- fetching ----------

// Fetch makes sure the mod's file is on disk and returns its path.
func (m *Manager) Fetch(ctx context.Context, r *Resolved, progress modio.Progress) (string, error) {
	if r.Error != "" && r.LocalPath == "" {
		return "", errors.New(r.Error)
	}
	if fileExists(r.LocalPath) {
		return r.LocalPath, nil
	}
	lk, _ := m.fileLocks.LoadOrStore(r.LocalPath, &sync.Mutex{})
	lk.(*sync.Mutex).Lock()
	defer lk.(*sync.Mutex).Unlock()
	if fileExists(r.LocalPath) {
		return r.LocalPath, nil
	}
	switch r.Provider {
	case ProviderModio:
		if _, err := m.Client().Download(ctx, r.ModioID, r.FileID, r.LocalPath, progress); err != nil {
			return "", err
		}
	case ProviderHTTP:
		if err := m.downloadHTTP(ctx, r.URL, r.LocalPath, progress); err != nil {
			return "", err
		}
	default:
		return "", fmt.Errorf("file not found: %s", r.LocalPath)
	}
	return r.LocalPath, nil
}

func (m *Manager) downloadHTTP(ctx context.Context, u, dest string, progress modio.Progress) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", m.ua)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("download %s: HTTP %d", u, resp.StatusCode)
	}
	if err := os.MkdirAll(filepath.Dir(dest), 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(dest), ".dl-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	var done int64
	buf := make([]byte, 256*1024)
	for {
		n, rerr := resp.Body.Read(buf)
		if n > 0 {
			if _, werr := tmp.Write(buf[:n]); werr != nil {
				tmp.Close()
				return werr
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
	m.md.with(func(md *metadataFile) bool {
		md.HTTP[u] = &HTTPEntry{URL: u, Blob: dest, Size: done, FetchedAt: now()}
		return true
	})
	return os.Rename(tmp.Name(), dest)
}

// ---------- inspection cache ----------

func InspectionKey(path string) string {
	st, err := os.Stat(path)
	if err != nil {
		return ""
	}
	return fmt.Sprintf("%s|%d|%d", path, st.Size(), st.ModTime().Unix())
}

func (m *Manager) CachedInspection(path string) *Inspection {
	key := InspectionKey(path)
	var out *Inspection
	m.md.with(func(md *metadataFile) bool {
		if i := md.Inspections[key]; i != nil && key != "" {
			cp := *i
			out = &cp
		}
		return false
	})
	return out
}

func (m *Manager) StoreInspection(path string, in *Inspection) {
	key := InspectionKey(path)
	if key == "" {
		return
	}
	in.Key = key
	m.md.with(func(md *metadataFile) bool { md.Inspections[key] = in; return true })
}

// ---------- maintenance ----------

// CacheSize returns the total bytes used by downloaded blobs.
func (m *Manager) CacheSize() int64 {
	var total int64
	_ = filepath.WalkDir(m.blobs, func(_ string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			if info, err := d.Info(); err == nil {
				total += info.Size()
			}
		}
		return nil
	})
	return total
}

// PruneBlobs deletes downloaded files not referenced by keep (paths).
func (m *Manager) PruneBlobs(keep map[string]bool) (int64, error) {
	var freed int64
	err := filepath.WalkDir(m.blobs, func(p string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() || keep[p] {
			return nil
		}
		if info, err := d.Info(); err == nil {
			freed += info.Size()
		}
		_ = os.Remove(p)
		return nil
	})
	return freed, err
}

var reUnsafe = regexp.MustCompile(`[<>:"/\\|?*\x00-\x1f]`)

func sanitize(name string) string {
	return strings.TrimSpace(reUnsafe.ReplaceAllString(name, "_"))
}

func fileExists(p string) bool {
	if p == "" {
		return false
	}
	st, err := os.Stat(p)
	return err == nil && !st.IsDir()
}

// Remember caches mod.io metadata fetched elsewhere (e.g. subscriptions) so
// later resolves don't need extra requests.
func (m *Manager) Remember(list []modio.Mod) {
	m.md.with(func(md *metadataFile) bool {
		for i := range list {
			storeMod(md, &list[i])
		}
		return true
	})
}
