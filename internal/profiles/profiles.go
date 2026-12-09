// Package profiles stores ordered mod lists ("profiles").
package profiles

import (
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"

	"mint-refined/internal/paths"
)

// Mode decides how an enabled mod is installed.
type Mode string

const (
	// ModeIntegrate merges the mod into mods_P.pak via the Rust kernel (mint behaviour).
	ModeIntegrate Mode = "integrate"
	// ModeDirect copies the mod's pak into Paks/ as its own *_P.pak (pure asset replacement mods).
	ModeDirect Mode = "direct"
)

type ModEntry struct {
	// URL identifies the mod: a mod.io url, an http(s) url or a local file path.
	URL      string `json:"url"`
	Enabled  bool   `json:"enabled"`
	Required bool   `json:"required"`
	Mode     Mode   `json:"mode"`
}

type Profile struct {
	Name string     `json:"name"`
	Mods []ModEntry `json:"mods"`
}

type Data struct {
	Version  int       `json:"version"`
	Active   string    `json:"active"`
	Profiles []Profile `json:"profiles"`
}

const currentVersion = 1

func defaultData() Data {
	return Data{Version: currentVersion, Active: "default", Profiles: []Profile{{Name: "default", Mods: []ModEntry{}}}}
}

type Store struct {
	mu   sync.RWMutex
	file string
	d    Data
}

func Load(file string) (*Store, error) {
	st := &Store{file: file, d: defaultData()}
	if _, err := paths.ReadJSON(file, &st.d); err != nil {
		return st, err
	}
	st.d.normalize()
	return st, nil
}

func (d *Data) normalize() {
	if len(d.Profiles) == 0 {
		d.Profiles = defaultData().Profiles
	}
	for i := range d.Profiles {
		if d.Profiles[i].Mods == nil {
			d.Profiles[i].Mods = []ModEntry{}
		}
		for j := range d.Profiles[i].Mods {
			if d.Profiles[i].Mods[j].Mode == "" {
				d.Profiles[i].Mods[j].Mode = ModeIntegrate
			}
		}
	}
	if d.find(d.Active) < 0 {
		d.Active = d.Profiles[0].Name
	}
	d.Version = currentVersion
}

func (d *Data) find(name string) int {
	return slices.IndexFunc(d.Profiles, func(p Profile) bool { return p.Name == name })
}

// Get returns a deep copy.
func (st *Store) Get() Data {
	st.mu.RLock()
	defer st.mu.RUnlock()
	return st.d.clone()
}

func (d Data) clone() Data {
	out := d
	out.Profiles = make([]Profile, len(d.Profiles))
	for i, p := range d.Profiles {
		out.Profiles[i] = Profile{Name: p.Name, Mods: slices.Clone(p.Mods)}
	}
	return out
}

// ActiveProfile returns a copy of the active profile.
func (st *Store) ActiveProfile() Profile {
	d := st.Get()
	return d.Profiles[d.find(d.Active)]
}

func (st *Store) mutate(fn func(d *Data) error) (Data, error) {
	st.mu.Lock()
	defer st.mu.Unlock()
	next := st.d.clone()
	if err := fn(&next); err != nil {
		return st.d.clone(), err
	}
	next.normalize()
	if err := paths.WriteJSON(st.file, next); err != nil {
		return st.d.clone(), err
	}
	st.d = next
	return next.clone(), nil
}

var ErrExists = errors.New("a profile with that name already exists")

func validName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return "", errors.New("profile name is empty")
	}
	return name, nil
}

func (st *Store) SetActive(name string) (Data, error) {
	return st.mutate(func(d *Data) error {
		if d.find(name) < 0 {
			return fmt.Errorf("no profile %q", name)
		}
		d.Active = name
		return nil
	})
}

// Create adds a profile; if copyFrom is non-empty its mods are duplicated.
func (st *Store) Create(name, copyFrom string) (Data, error) {
	return st.mutate(func(d *Data) error {
		name, err := validName(name)
		if err != nil {
			return err
		}
		if d.find(name) >= 0 {
			return ErrExists
		}
		p := Profile{Name: name, Mods: []ModEntry{}}
		if i := d.find(copyFrom); copyFrom != "" && i >= 0 {
			p.Mods = slices.Clone(d.Profiles[i].Mods)
		}
		d.Profiles = append(d.Profiles, p)
		d.Active = name
		return nil
	})
}

func (st *Store) Rename(from, to string) (Data, error) {
	return st.mutate(func(d *Data) error {
		to, err := validName(to)
		if err != nil {
			return err
		}
		i := d.find(from)
		if i < 0 {
			return fmt.Errorf("no profile %q", from)
		}
		if from != to && d.find(to) >= 0 {
			return ErrExists
		}
		d.Profiles[i].Name = to
		if d.Active == from {
			d.Active = to
		}
		return nil
	})
}

func (st *Store) Delete(name string) (Data, error) {
	return st.mutate(func(d *Data) error {
		i := d.find(name)
		if i < 0 {
			return fmt.Errorf("no profile %q", name)
		}
		if len(d.Profiles) == 1 {
			return errors.New("cannot delete the last profile")
		}
		d.Profiles = slices.Delete(d.Profiles, i, i+1)
		return nil
	})
}

// SetMods replaces the active profile's mod list (used for reorder / toggles / mode changes).
func (st *Store) SetMods(profile string, mods []ModEntry) (Data, error) {
	return st.mutate(func(d *Data) error {
		i := d.find(profile)
		if i < 0 {
			return fmt.Errorf("no profile %q", profile)
		}
		seen := map[string]bool{}
		out := make([]ModEntry, 0, len(mods))
		for _, m := range mods {
			if m.URL == "" || seen[m.URL] {
				continue
			}
			seen[m.URL] = true
			out = append(out, m)
		}
		d.Profiles[i].Mods = out
		return nil
	})
}

// AddMods appends mods not already present (by URL) to a profile; returns how many were added.
func (st *Store) AddMods(profile string, mods []ModEntry) (Data, int, error) {
	added := 0
	d, err := st.mutate(func(d *Data) error {
		i := d.find(profile)
		if i < 0 {
			return fmt.Errorf("no profile %q", profile)
		}
		for _, m := range mods {
			if slices.ContainsFunc(d.Profiles[i].Mods, func(e ModEntry) bool { return sameMod(e.URL, m.URL) }) {
				continue
			}
			d.Profiles[i].Mods = append(d.Profiles[i].Mods, m)
			added++
		}
		return nil
	})
	return d, added, err
}

// ReplaceURL swaps a mod's url everywhere (e.g. pin/unpin a version).
func (st *Store) ReplaceURL(profile, from, to string) (Data, error) {
	return st.mutate(func(d *Data) error {
		i := d.find(profile)
		if i < 0 {
			return fmt.Errorf("no profile %q", profile)
		}
		for j := range d.Profiles[i].Mods {
			if d.Profiles[i].Mods[j].URL == from {
				d.Profiles[i].Mods[j].URL = to
			}
		}
		return nil
	})
}

// ImportProfiles merges profiles (renaming on conflict) and returns the new data.
func (st *Store) ImportProfiles(ps []Profile, active string) (Data, error) {
	return st.mutate(func(d *Data) error {
		// Replace the untouched default profile instead of keeping an empty one around.
		if len(d.Profiles) == 1 && len(d.Profiles[0].Mods) == 0 && len(ps) > 0 {
			d.Profiles = nil
		}
		for _, p := range ps {
			name := p.Name
			for n := 2; d.find(name) >= 0; n++ {
				name = fmt.Sprintf("%s (%d)", p.Name, n)
			}
			if p.Name == active {
				active = name
			}
			d.Profiles = append(d.Profiles, Profile{Name: name, Mods: slices.Clone(p.Mods)})
		}
		if active != "" && d.find(active) >= 0 {
			d.Active = active
		}
		return nil
	})
}

// sameMod compares mod identities, treating mod.io urls with/without ids or pins as equal by slug.
func sameMod(a, b string) bool {
	if a == b {
		return true
	}
	sa, sb := modioSlug(a), modioSlug(b)
	return sa != "" && sa == sb
}

func modioSlug(u string) string {
	const prefix = "https://mod.io/g/drg/m/"
	if !strings.HasPrefix(u, prefix) {
		return ""
	}
	s := strings.TrimPrefix(u, prefix)
	if i := strings.IndexAny(s, "#/?"); i >= 0 {
		s = s[:i]
	}
	return s
}
