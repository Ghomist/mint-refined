// Package paths holds the application's on-disk locations.
package paths

import (
	"os"
	"path/filepath"
)

const AppDirName = "mint-refined"

type Dirs struct {
	Config string `json:"config"` // settings + profiles
	Cache  string `json:"cache"`  // mod metadata + downloaded blobs
	Data   string `json:"data"`   // logs, extracted kernel
}

// Default returns %APPDATA%\mint-refined and %LOCALAPPDATA%\mint-refined (or XDG equivalents).
// MINT_REFINED_HOME overrides everything (portable mode / tests).
func Default() (Dirs, error) {
	if home := os.Getenv("MINT_REFINED_HOME"); home != "" {
		return FromRoot(home), nil
	}
	cfg, err := os.UserConfigDir()
	if err != nil {
		return Dirs{}, err
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		return Dirs{}, err
	}
	d := Dirs{
		Config: filepath.Join(cfg, AppDirName),
		Cache:  filepath.Join(cache, AppDirName, "cache"),
		Data:   filepath.Join(cache, AppDirName, "data"),
	}
	return d, d.ensure()
}

func FromRoot(root string) Dirs {
	d := Dirs{
		Config: filepath.Join(root, "config"),
		Cache:  filepath.Join(root, "cache"),
		Data:   filepath.Join(root, "data"),
	}
	_ = d.ensure()
	return d
}

func (d Dirs) ensure() error {
	for _, p := range []string{d.Config, d.Cache, d.Data, d.Blobs()} {
		if err := os.MkdirAll(p, 0o755); err != nil {
			return err
		}
	}
	return nil
}

func (d Dirs) Blobs() string    { return filepath.Join(d.Cache, "blobs") }
func (d Dirs) Settings() string { return filepath.Join(d.Config, "settings.json") }
func (d Dirs) Profiles() string { return filepath.Join(d.Config, "profiles.json") }
func (d Dirs) Metadata() string { return filepath.Join(d.Cache, "metadata.json") }
func (d Dirs) Log() string      { return filepath.Join(d.Data, "mint-refined.log") }

// LegacyMint returns upstream mint's config and cache directories.
func LegacyMint() (config, cache string) {
	cfg, _ := os.UserConfigDir()
	c, _ := os.UserCacheDir()
	return filepath.Join(cfg, "drg-mod-integration", "config"), filepath.Join(c, "drg-mod-integration", "cache")
}
