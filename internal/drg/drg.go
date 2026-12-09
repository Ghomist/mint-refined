// Package drg locates a Deep Rock Galactic installation and knows its layout.
package drg

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

const SteamAppID = "548430"

type Kind string

const (
	Steam Kind = "steam"
	Xbox  Kind = "xbox"
)

// Installation is rooted at the FSD directory (…/Deep Rock Galactic/FSD).
type Installation struct {
	Root string `json:"root"`
	Kind Kind   `json:"kind"`
}

func pakName(k Kind) string {
	if k == Xbox {
		return "FSD-WinGDK.pak"
	}
	return "FSD-WindowsNoEditor.pak"
}

// FromPakPath accepts the main game pak path (…/FSD/Content/Paks/FSD-*.pak).
func FromPakPath(pak string) (*Installation, error) {
	var k Kind
	switch strings.ToLower(filepath.Base(pak)) {
	case "fsd-windowsnoeditor.pak":
		k = Steam
	case "fsd-wingdk.pak":
		k = Xbox
	default:
		return nil, fmt.Errorf("unrecognized game pak: %s", filepath.Base(pak))
	}
	root := filepath.Dir(filepath.Dir(filepath.Dir(pak)))
	return &Installation{Root: root, Kind: k}, nil
}

// FromAnyPath accepts the game folder, the FSD folder, the Paks folder, the exe or the pak.
func FromAnyPath(p string) (*Installation, error) {
	p = filepath.Clean(strings.Trim(strings.TrimSpace(p), `"`))
	candidates := []string{p}
	for _, k := range []Kind{Steam, Xbox} {
		candidates = append(candidates,
			filepath.Join(p, pakName(k)),
			filepath.Join(p, "Content", "Paks", pakName(k)),
			filepath.Join(p, "FSD", "Content", "Paks", pakName(k)),
		)
		// exe sits at <game>/FSD.exe or <game>/FSD/Binaries/Win64/FSD-Win64-Shipping.exe
		dir := filepath.Dir(p)
		candidates = append(candidates,
			filepath.Join(dir, "FSD", "Content", "Paks", pakName(k)),
			filepath.Join(dir, "..", "..", "Content", "Paks", pakName(k)),
		)
	}
	for _, c := range candidates {
		if st, err := os.Stat(c); err == nil && !st.IsDir() {
			if inst, err := FromPakPath(c); err == nil {
				return inst, nil
			}
		}
	}
	return nil, fmt.Errorf("no Deep Rock Galactic installation found at %s", p)
}

func (i *Installation) PaksDir() string { return filepath.Join(i.Root, "Content", "Paks") }
func (i *Installation) MainPak() string { return filepath.Join(i.PaksDir(), pakName(i.Kind)) }
func (i *Installation) ModsPak() string { return filepath.Join(i.PaksDir(), "mods_P.pak") }
func (i *Installation) GameDir() string { return filepath.Dir(i.Root) }
func (i *Installation) BinariesDir() string {
	if i.Kind == Xbox {
		return filepath.Join(i.Root, "Binaries", "WinGDK")
	}
	return filepath.Join(i.Root, "Binaries", "Win64")
}
func (i *Installation) HookDLL() string {
	if i.Kind == Xbox {
		return filepath.Join(i.BinariesDir(), "d3d9.dll")
	}
	return filepath.Join(i.BinariesDir(), "x3daudio1_7.dll")
}

// Valid reports whether the main pak still exists.
func (i *Installation) Valid() bool {
	st, err := os.Stat(i.MainPak())
	return err == nil && !st.IsDir()
}

// Find looks for a Steam install of DRG.
func Find() (*Installation, error) {
	var errs []error
	for _, steam := range steamRoots() {
		libs, err := steamLibraries(steam)
		if err != nil {
			errs = append(errs, err)
			continue
		}
		for _, lib := range libs {
			manifest := filepath.Join(lib, "steamapps", "appmanifest_"+SteamAppID+".acf")
			if _, err := os.Stat(manifest); err != nil {
				continue
			}
			installDir := "Deep Rock Galactic"
			if v := vdfValue(manifest, "installdir"); v != "" {
				installDir = v
			}
			pak := filepath.Join(lib, "steamapps", "common", installDir, "FSD", "Content", "Paks", pakName(Steam))
			if inst, err := FromPakPath(pak); err == nil && inst.Valid() {
				return inst, nil
			}
		}
	}
	if len(errs) > 0 {
		return nil, errors.Join(append([]error{errors.New("Deep Rock Galactic not found in Steam libraries")}, errs...)...)
	}
	return nil, errors.New("Deep Rock Galactic not found in Steam libraries")
}

var reVDFPath = regexp.MustCompile(`"path"\s+"([^"]+)"`)

func steamLibraries(steamRoot string) ([]string, error) {
	data, err := os.ReadFile(filepath.Join(steamRoot, "steamapps", "libraryfolders.vdf"))
	if err != nil {
		return []string{steamRoot}, nil
	}
	libs := []string{steamRoot}
	for _, m := range reVDFPath.FindAllStringSubmatch(string(data), -1) {
		libs = append(libs, strings.ReplaceAll(m[1], `\\`, `\`))
	}
	return libs, nil
}

func vdfValue(file, key string) string {
	f, err := os.Open(file)
	if err != nil {
		return ""
	}
	defer f.Close()
	re := regexp.MustCompile(`^\s*"` + regexp.QuoteMeta(key) + `"\s+"([^"]*)"`)
	s := bufio.NewScanner(f)
	for s.Scan() {
		if m := re.FindStringSubmatch(s.Text()); m != nil {
			return m[1]
		}
	}
	return ""
}

// SteamRoot is the Steam client folder (where steam.exe and userdata live), or "".
func SteamRoot() string {
	if r := steamRoots(); len(r) > 0 {
		return r[0]
	}
	return ""
}
