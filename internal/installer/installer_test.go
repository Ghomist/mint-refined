package installer

import (
	"testing"

	"mint-refined/internal/mods"
	"mint-refined/internal/profiles"
)

func TestMarkLocalUpdates(t *testing.T) {
	st := &State{LocalStamps: map[string]string{"a.pak": "10-1", "b.pak": "20-2"}}
	a := &mods.Resolved{URL: "a.pak", LocalStamp: "10-1"}
	b := &mods.Resolved{URL: "b.pak", LocalStamp: "21-3"}
	c := &mods.Resolved{URL: "c.pak", LocalStamp: "5-5"} // added after last apply
	MarkLocalUpdates(st, []*mods.Resolved{a, b, c, nil})
	if a.LocalUpdated || !b.LocalUpdated || c.LocalUpdated {
		t.Fatalf("got a=%v b=%v c=%v", a.LocalUpdated, b.LocalUpdated, c.LocalUpdated)
	}
	MarkLocalUpdates(nil, []*mods.Resolved{a})
}

func TestFingerprintModdedTag(t *testing.T) {
	entries := []profiles.ModEntry{{URL: "a.pak", Enabled: true, Mode: profiles.ModeIntegrate}}
	resolved := []*mods.Resolved{{URL: "a.pak", LocalPath: "a.pak", LocalStamp: "1-1"}}
	fpWith := Fingerprint(entries, resolved, true)
	fpWithout := Fingerprint(entries, resolved, false)
	if fpWith == fpWithout {
		t.Fatalf("expected fingerprint to differ when moddedTag toggles, got %s", fpWith)
	}
}
