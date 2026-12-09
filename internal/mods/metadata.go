// Package mods resolves mod specifications (mod.io links, http links, local files)
// into metadata + a local file, with an on-disk cache.
package mods

import (
	"sync"
	"time"

	"mint-refined/internal/paths"
)

type ModioMod struct {
	ID           int      `json:"id"`
	NameID       string   `json:"nameId"`
	Name         string   `json:"name"`
	Author       string   `json:"author"`
	Summary      string   `json:"summary"`
	Logo         string   `json:"logo"`
	ProfileURL   string   `json:"profileUrl"`
	Tags         []string `json:"tags"`
	LatestFileID int      `json:"latestFileId"`
	HasDeps      bool     `json:"hasDeps"`
	Deps         []int    `json:"deps"`
	DepsFetched  bool     `json:"depsFetched"`
	DateUpdated  int64    `json:"dateUpdated"`
	Downloads    int      `json:"downloads"`
	FetchedAt    int64    `json:"fetchedAt"`
	Gone         bool     `json:"gone"` // 404 on last refresh (deleted / hidden)
}

type ModioFile struct {
	ID        int    `json:"id"`
	ModID     int    `json:"modId"`
	Version   string `json:"version"`
	Filename  string `json:"filename"`
	Size      int64  `json:"size"`
	MD5       string `json:"md5"`
	DateAdded int64  `json:"dateAdded"`
	Changelog string `json:"changelog"`
}

type HTTPEntry struct {
	URL       string `json:"url"`
	Blob      string `json:"blob"`
	Size      int64  `json:"size"`
	FetchedAt int64  `json:"fetchedAt"`
}

// Inspection is the kernel's verdict on a mod archive (cached by blob path + size + mtime).
type Inspection struct {
	Key              string   `json:"key"`
	HasInitSpacerig  bool     `json:"hasInitSpacerig"`
	HasInitCave      bool     `json:"hasInitCave"`
	HasAssetRegistry bool     `json:"hasAssetRegistry"`
	PakCount         int      `json:"pakCount"`
	FileCount        int      `json:"fileCount"`
	MountPoint       string   `json:"mountPoint"`
	PakVersion       string   `json:"pakVersion"`
	Error            string   `json:"error,omitempty"`
	SamplePaths      []string `json:"samplePaths,omitempty"`
}

// NeedsIntegration: init actors only run when mint patches the player controller,
// and AssetRegistry.bin must be merged. Anything else is a plain asset override.
func (i *Inspection) NeedsIntegration() bool {
	return i.HasInitSpacerig || i.HasInitCave || i.HasAssetRegistry || i.PakCount != 1
}

type metadataFile struct {
	Version         int                    `json:"version"`
	Modio           map[int]*ModioMod      `json:"modio"`
	Files           map[int]*ModioFile     `json:"files"`
	NameIDs         map[string]int         `json:"nameIds"`
	HTTP            map[string]*HTTPEntry  `json:"http"`
	Inspections     map[string]*Inspection `json:"inspections"`
	LastUpdateCheck int64                  `json:"lastUpdateCheck"`
}

type metadata struct {
	mu   sync.Mutex
	file string
	m    metadataFile
}

func loadMetadata(file string) *metadata {
	md := &metadata{file: file}
	_, _ = paths.ReadJSON(file, &md.m) // a corrupt cache is simply rebuilt
	if md.m.Modio == nil {
		md.m.Modio = map[int]*ModioMod{}
	}
	if md.m.Files == nil {
		md.m.Files = map[int]*ModioFile{}
	}
	if md.m.NameIDs == nil {
		md.m.NameIDs = map[string]int{}
	}
	if md.m.HTTP == nil {
		md.m.HTTP = map[string]*HTTPEntry{}
	}
	if md.m.Inspections == nil {
		md.m.Inspections = map[string]*Inspection{}
	}
	md.m.Version = 1
	return md
}

// with runs fn under the lock; if fn returns true the file is saved.
func (md *metadata) with(fn func(m *metadataFile) bool) {
	md.mu.Lock()
	defer md.mu.Unlock()
	if fn(&md.m) {
		_ = paths.WriteJSON(md.file, md.m)
	}
}

func now() int64 { return time.Now().Unix() }
