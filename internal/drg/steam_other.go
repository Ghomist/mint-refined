//go:build !windows

package drg

import (
	"os"
	"path/filepath"
)

func steamRoots() []string {
	home, _ := os.UserHomeDir()
	var roots []string
	for _, p := range []string{
		filepath.Join(home, ".steam", "steam"),
		filepath.Join(home, ".local", "share", "Steam"),
		filepath.Join(home, ".var", "app", "com.valvesoftware.Steam", ".local", "share", "Steam"),
	} {
		if _, err := os.Stat(filepath.Join(p, "steamapps")); err == nil {
			roots = append(roots, p)
		}
	}
	return roots
}
