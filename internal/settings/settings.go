// Package settings persists user settings (game path, mod.io token, …).
package settings

import (
	"sync"

	"mint-refined/internal/paths"
)

type Settings struct {
	// GamePak is the main game pak: …/FSD/Content/Paks/FSD-WindowsNoEditor.pak
	GamePak string `json:"gamePak"`
	// ModioToken is a mod.io OAuth access token (read scope is enough).
	ModioToken string `json:"modioToken"`
	// ModioUser is the username the token belongs to (display only).
	ModioUser string `json:"modioUser"`
	// Language: "auto", "zh-CN" or "en".
	Language string `json:"language"`
	// CheckAppUpdates: look for new mint-refined releases on start.
	CheckAppUpdates bool `json:"checkAppUpdates"`
	// AutoUpdateMods: refresh mod.io metadata before installing.
	AutoUpdateMods bool `json:"autoUpdateMods"`
	// ModdedTag: prepend "[MODDED] " to hosted lobby names (default true).
	ModdedTag bool `json:"moddedTag"`
	// DisabledLints lists lint ids the user turned off.
	DisabledLints []string `json:"disabledLints"`
	// ImportedLegacy is set after a successful import from upstream mint.
	ImportedLegacy bool `json:"importedLegacy"`
}

func defaults() Settings {
	return Settings{Language: "auto", CheckAppUpdates: true, AutoUpdateMods: true, ModdedTag: true}
}

// Store guards a Settings value and its file.
type Store struct {
	mu   sync.RWMutex
	file string
	s    Settings
}

func Load(file string) (*Store, error) {
	st := &Store{file: file, s: defaults()}
	if _, err := paths.ReadJSON(file, &st.s); err != nil {
		return st, err
	}
	return st, nil
}

func (st *Store) Get() Settings {
	st.mu.RLock()
	defer st.mu.RUnlock()
	s := st.s
	s.DisabledLints = append([]string(nil), s.DisabledLints...)
	return s
}

// Update applies fn and persists the result.
func (st *Store) Update(fn func(*Settings)) (Settings, error) {
	st.mu.Lock()
	defer st.mu.Unlock()
	next := st.s
	fn(&next)
	if err := paths.WriteJSON(st.file, next); err != nil {
		return st.s, err
	}
	st.s = next
	return next, nil
}
