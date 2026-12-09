package importer

import (
	"os"
	"path/filepath"
	"testing"
)

func TestReadV010WithGroups(t *testing.T) {
	dir := t.TempDir()
	os.WriteFile(filepath.Join(dir, "config.json"), []byte(`{"version":"0.0.0","provider_parameters":{"modio":{"oauth":"eyJabc"}},"drg_pak_path":"X:/FSD-WindowsNoEditor.pak"}`), 0o644)
	os.WriteFile(filepath.Join(dir, "mod_data.json"), []byte(`{"version":"0.1.0","active_profile":"b",
	 "profiles":{"b":{"mods":[{"spec":{"url":"https://mod.io/g/drg/m/a#1"},"required":true,"enabled":false},
	                          {"group_name":"g","enabled":false},
	                          {"spec":{"url":"C:/m.pak"},"required":false}]},
	             "a":{"mods":[]}},
	 "groups":{"g":{"mods":[{"spec":{"url":"https://mod.io/g/drg/m/c#3"},"required":false,"enabled":true}]}}}`), 0o644)
	r, err := Read(dir)
	if err != nil || !r.Found || !r.HasToken || r.GamePak == "" || r.Active != "b" {
		t.Fatalf("bad result %+v %v", r, err)
	}
	if len(r.Profiles) != 2 || r.Profiles[1].Name != "b" {
		t.Fatalf("profiles %+v", r.Profiles)
	}
	m := r.Profiles[1].Mods
	if len(m) != 3 || m[0].Enabled || !m[0].Required || m[1].URL != "https://mod.io/g/drg/m/c#3" || m[1].Enabled || !m[2].Enabled {
		t.Fatalf("mods %+v", m)
	}
}

func TestReadLegacyV000(t *testing.T) {
	dir := t.TempDir()
	os.WriteFile(filepath.Join(dir, "mod_data.json"), []byte(`{"active_profile":"default","profiles":{"default":{"mods":[{"spec":{"url":"https://mod.io/g/drg/m/x"},"required":false}]}}}`), 0o644)
	r, err := Read(dir)
	if err != nil || len(r.Profiles) != 1 || len(r.Profiles[0].Mods) != 1 || !r.Profiles[0].Mods[0].Enabled {
		t.Fatalf("%+v %v", r, err)
	}
}

func TestMissing(t *testing.T) {
	r, err := Read(t.TempDir())
	if err != nil || r.Found {
		t.Fatal("expected not found")
	}
}
