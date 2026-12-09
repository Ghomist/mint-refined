//go:build windows

package drg

import (
	"os"
	"path/filepath"

	"golang.org/x/sys/windows/registry"
)

func steamRoots() []string {
	var roots []string
	add := func(p string) {
		if p == "" {
			return
		}
		p = filepath.Clean(p)
		for _, r := range roots {
			if r == p {
				return
			}
		}
		if _, err := os.Stat(filepath.Join(p, "steamapps")); err == nil {
			roots = append(roots, p)
		}
	}
	for _, k := range []struct {
		root registry.Key
		path string
		name string
	}{
		{registry.CURRENT_USER, `Software\Valve\Steam`, "SteamPath"},
		{registry.LOCAL_MACHINE, `SOFTWARE\WOW6432Node\Valve\Steam`, "InstallPath"},
		{registry.LOCAL_MACHINE, `SOFTWARE\Valve\Steam`, "InstallPath"},
	} {
		key, err := registry.OpenKey(k.root, k.path, registry.QUERY_VALUE)
		if err != nil {
			continue
		}
		v, _, err := key.GetStringValue(k.name)
		key.Close()
		if err == nil {
			add(v)
		}
	}
	add(`C:\Program Files (x86)\Steam`)
	return roots
}
