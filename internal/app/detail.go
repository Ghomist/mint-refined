package app

import (
	"context"
	"errors"
	"time"

	"mint-refined/internal/modio"
	"mint-refined/internal/mods"
	"mint-refined/internal/translate"
)

type DepRef struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

// ModDetail is everything the preview panel shows. For local / http mods only
// the basic fields are filled in.
type ModDetail struct {
	URL         string   `json:"url"`
	Provider    string   `json:"provider"`
	Name        string   `json:"name"`
	Author      string   `json:"author"`
	Summary     string   `json:"summary"`
	Description string   `json:"description"` // plain text
	Logo        string   `json:"logo"`
	Images      []string `json:"images"`
	ProfileURL  string   `json:"profileUrl"`
	Homepage    string   `json:"homepage"`
	Downloads   int      `json:"downloads"`
	Subscribers int      `json:"subscribers"`
	Rating      string   `json:"rating"`
	RatingPct   int      `json:"ratingPct"`
	Tags        []string `json:"tags"`
	Approval    string   `json:"approval"`
	Added       int64    `json:"added"`
	Updated     int64    `json:"updated"`
	Version     string   `json:"version"`
	FileSize    int64    `json:"fileSize"`
	FileDate    int64    `json:"fileDate"`
	Changelog   string   `json:"changelog"`
	Deps        []DepRef `json:"deps"`
	LocalPath   string   `json:"localPath"`
}

// GetModDetail loads the full mod.io page data for a mod (read-only).
func (a *App) GetModDetail(url string) (ModDetail, error) {
	ctx, cancel := context.WithTimeout(a.ctx, 30*time.Second)
	defer cancel()
	r := a.mods.Resolve(ctx, url, true)
	d := ModDetail{
		URL: url, Provider: string(r.Provider), Name: r.Name, Author: r.Author, Summary: r.Summary,
		Logo: r.Logo, ProfileURL: r.ProfileURL, Tags: r.Tags, Approval: r.Approval, Version: r.Version,
		FileSize: r.Size, Updated: r.DateUpdated, LocalPath: r.LocalPath,
	}
	if r.Provider != mods.ProviderModio {
		return d, nil
	}
	if r.ModioID == 0 {
		if r.Error != "" {
			return d, errors.New(r.Error)
		}
		return d, errors.New("mod not found")
	}
	m, err := a.mods.Client().Mod(ctx, r.ModioID)
	if err != nil {
		return d, err
	}
	a.mods.Remember([]modio.Mod{*m})
	fillDetail(&d, m)
	if r.FileID != 0 && (m.Modfile == nil || m.Modfile.ID != r.FileID) {
		// Pinned to an older file: show that one.
		if f, err := a.mods.Client().File(ctx, r.ModioID, r.FileID); err == nil {
			d.Version, d.FileSize, d.FileDate, d.Changelog = f.Version, f.Filesize, f.DateAdded, f.Changelog
		}
	}
	if m.Dependencies {
		if deps, err := a.mods.Client().Dependencies(ctx, m.ID); err == nil {
			for _, dep := range deps {
				d.Deps = append(d.Deps, DepRef{Name: dep.Name, URL: modio.ModURL{NameID: dep.NameID, ModID: dep.ModID}.String()})
			}
		}
	}
	return d, nil
}

func fillDetail(d *ModDetail, m *modio.Mod) {
	d.Name, d.Author, d.Summary, d.Description = m.Name, m.SubmittedBy.Username, m.Summary, m.DescriptionPlaintext
	d.Logo = m.Logo.Thumb640
	if d.Logo == "" {
		d.Logo = m.Logo.Original
	}
	d.ProfileURL, d.Homepage = m.ProfileURL, m.HomepageURL
	d.Downloads, d.Subscribers = m.Stats.DownloadsTotal, m.Stats.SubscribersTotal
	d.Rating, d.RatingPct = m.Stats.RatingsDisplayText, m.Stats.RatingsPercentage
	d.Tags, d.Approval = m.TagNames(), modio.ApprovalOf(m.TagNames())
	d.Added, d.Updated = m.DateAdded, m.DateUpdated
	for _, img := range m.Media.Images {
		u := img.Thumb1280
		if u == "" {
			u = img.Original
		}
		if u != "" {
			d.Images = append(d.Images, u)
		}
	}
	if f := m.Modfile; f != nil {
		d.Version, d.FileSize, d.FileDate, d.Changelog = f.Version, f.Filesize, f.DateAdded, f.Changelog
	}
}

// TranslateTexts machine-translates public mod texts into lang (the UI language).
func (a *App) TranslateTexts(texts []string, lang string) (*translate.Result, error) {
	ctx, cancel := context.WithTimeout(a.ctx, 60*time.Second)
	defer cancel()
	res, err := a.translator().Translate(ctx, texts, lang)
	if err != nil {
		a.log.Warn("translate failed", "err", err)
	}
	return res, err
}

func (a *App) translator() *translate.Translator {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.tr == nil {
		a.tr = translate.New()
	}
	return a.tr
}
