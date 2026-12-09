// Package importer reads upstream mint's (and the mintfixed / notag forks') config.
package importer

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"

	"mint-refined/internal/paths"
	"mint-refined/internal/profiles"
)

type Result struct {
	Found     bool               `json:"found"`
	ConfigDir string             `json:"configDir"`
	GamePak   string             `json:"gamePak"`
	HasToken  bool               `json:"hasToken"`
	Token     string             `json:"-"`
	Active    string             `json:"active"`
	Profiles  []profiles.Profile `json:"profiles"`
	ModCount  int                `json:"modCount"`
}

type legacyConfig struct {
	ProviderParameters map[string]map[string]string `json:"provider_parameters"`
	DRGPakPath         string                       `json:"drg_pak_path"`
}

type legacyMod struct {
	Spec struct {
		URL string `json:"url"`
	} `json:"spec"`
	Required bool  `json:"required"`
	Enabled  *bool `json:"enabled"`
}

type legacyData struct {
	Version       string `json:"version"`
	ActiveProfile string `json:"active_profile"`
	Profiles      map[string]struct {
		Mods []json.RawMessage `json:"mods"`
	} `json:"profiles"`
	Groups map[string]struct {
		Mods []legacyMod `json:"mods"`
	} `json:"groups"`
}

// Read loads the legacy config from dir (defaults to %APPDATA%\drg-mod-integration\config).
func Read(dir string) (*Result, error) {
	if dir == "" {
		dir, _ = paths.LegacyMint()
	}
	res := &Result{ConfigDir: dir}
	var cfg legacyConfig
	okCfg, err := paths.ReadJSON(filepath.Join(dir, "config.json"), &cfg)
	if err != nil {
		return res, err
	}
	var data legacyData
	okData, err := paths.ReadJSON(filepath.Join(dir, "mod_data.json"), &data)
	if err != nil {
		return res, err
	}
	if !okCfg && !okData {
		return res, nil
	}
	res.Found = true
	res.GamePak = cfg.DRGPakPath
	if p := cfg.ProviderParameters["modio"]; p != nil {
		res.Token = p["oauth"]
		res.HasToken = res.Token != ""
	}
	res.Active = data.ActiveProfile

	names := make([]string, 0, len(data.Profiles))
	for name := range data.Profiles {
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		p := profiles.Profile{Name: name, Mods: []profiles.ModEntry{}}
		for _, raw := range data.Profiles[name].Mods {
			// A group: {"group_name": "...", "enabled": bool}
			var g struct {
				GroupName *string `json:"group_name"`
				Enabled   *bool   `json:"enabled"`
			}
			if json.Unmarshal(raw, &g) == nil && g.GroupName != nil {
				groupOn := g.Enabled == nil || *g.Enabled
				for _, m := range data.Groups[*g.GroupName].Mods {
					if e, ok := convert(m, groupOn); ok {
						p.Mods = append(p.Mods, e)
					}
				}
				continue
			}
			var m legacyMod
			if err := json.Unmarshal(raw, &m); err != nil {
				continue
			}
			if e, ok := convert(m, true); ok {
				p.Mods = append(p.Mods, e)
			}
		}
		res.ModCount += len(p.Mods)
		res.Profiles = append(res.Profiles, p)
	}
	return res, nil
}

func convert(m legacyMod, parentOn bool) (profiles.ModEntry, bool) {
	if m.Spec.URL == "" {
		return profiles.ModEntry{}, false
	}
	on := m.Enabled == nil || *m.Enabled
	return profiles.ModEntry{URL: m.Spec.URL, Enabled: on && parentOn, Required: m.Required, Mode: profiles.ModeIntegrate}, true
}

// Exists reports whether a legacy config directory is present.
func Exists() bool {
	dir, _ := paths.LegacyMint()
	_, err := os.Stat(filepath.Join(dir, "mod_data.json"))
	return !errors.Is(err, os.ErrNotExist)
}
