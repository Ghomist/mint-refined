package app

import (
	"mint-refined/internal/drg"
	"mint-refined/internal/importer"
	"mint-refined/internal/settings"
)

func legacyAvailable() bool { return importer.Exists() }

// PreviewLegacyImport reads upstream mint's config without changing anything.
func (a *App) PreviewLegacyImport() (*importer.Result, error) { return importer.Read("") }

type LegacyImportOptions struct {
	Profiles bool `json:"profiles"`
	Token    bool `json:"token"`
	GamePath bool `json:"gamePath"`
}

type LegacyImportResult struct {
	Profiles   int         `json:"profiles"`
	Mods       int         `json:"mods"`
	Token      TokenStatus `json:"token"`
	TokenTried bool        `json:"tokenTried"`
	GamePath   bool        `json:"gamePath"`
	Bootstrap  Bootstrap   `json:"bootstrap"`
}

// ImportLegacy copies profiles, token and game path from upstream mint.
// An imported token is validated; an expired one is not saved.
func (a *App) ImportLegacy(o LegacyImportOptions) (LegacyImportResult, error) {
	var out LegacyImportResult
	r, err := importer.Read("")
	if err != nil || !r.Found {
		return out, err
	}
	if o.Profiles && len(r.Profiles) > 0 {
		if _, err := a.profiles.ImportProfiles(r.Profiles, r.Active); err != nil {
			return out, err
		}
		out.Profiles, out.Mods = len(r.Profiles), r.ModCount
	}
	if o.GamePath && r.GamePak != "" {
		if inst, err := drg.FromPakPath(r.GamePak); err == nil && inst.Valid() {
			_, _ = a.settings.Update(func(s *settings.Settings) { s.GamePak = inst.MainPak() })
			out.GamePath = true
		}
	}
	if o.Token && r.Token != "" {
		out.TokenTried = true
		if u, err := a.validate(a.ctx, r.Token); err == nil {
			out.Token, _ = a.saveToken(r.Token, u.Username)
		} else {
			out.Token = statusFromErr(err)
		}
	}
	_, _ = a.settings.Update(func(s *settings.Settings) { s.ImportedLegacy = true })
	out.Bootstrap = a.GetBootstrap()
	return out, nil
}
