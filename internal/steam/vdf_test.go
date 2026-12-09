package steam

import (
	"strings"
	"testing"
)

const sample = "\"UserLocalConfigStore\"\n{\n\t\"friends\"\n\t{\n\t\t\"PersonaName\"\t\t\"Kara \\\"K\\\"\"\n\t}\n\t\"Software\"\n\t{\n\t\t\"Valve\"\n\t\t{\n\t\t\t\"Steam\"\n\t\t\t{\n\t\t\t\t\"apps\"\n\t\t\t\t{\n%s\t\t\t\t}\n\t\t\t\t\"x\"\t\t\"{\\\"v\\\":2} C:\\p\"\n\t\t\t}\n\t\t}\n\t}\n\t\"apps\"\n\t{\n\t\t\"548430\"\n\t\t{\n\t\t}\n\t}\n}\n"

func cfg(apps string) string { return strings.Replace(sample, "%s", apps, 1) }

func TestPatchVariants(t *testing.T) {
	game := "\t\t\t\t\t\"548430\"\n\t\t\t\t\t{\n\t\t\t\t\t\t\"Playtime\"\t\t\"5\"\n%s\t\t\t\t\t}\n"
	cases := []struct {
		name, in, wantOpts string
		changed            bool
	}{
		{"no app", cfg(""), Flag, true},
		{"app no opts", cfg(strings.Replace(game, "%s", "", 1)), Flag, true},
		{"app other opts", cfg(strings.Replace(game, "%s", "\t\t\t\t\t\t\"LaunchOptions\"\t\t\"-dx12 \\\"a b\\\"\"\n", 1)), `-dx12 "a b" ` + Flag, true},
		{"already", cfg(strings.Replace(game, "%s", "\t\t\t\t\t\t\"LaunchOptions\"\t\t\"-DisableModding\"\n", 1)), "-DisableModding", false},
	}
	for _, c := range cases {
		out, changed, err := patchConfig(c.in)
		if err != nil || changed != c.changed {
			t.Fatalf("%s: changed=%v err=%v", c.name, changed, err)
		}
		u, err := inspectConfig(out)
		if err != nil || !u.hasGame || u.options != c.wantOpts || !u.hasFlag {
			t.Fatalf("%s: %+v err=%v\n%s", c.name, u, err, out)
		}
		if u.name != `Kara "K"` {
			t.Fatalf("name %q", u.name)
		}
		// Untouched content stays byte-identical.
		if !strings.Contains(out, "\"x\"\t\t\"{\\\"v\\\":2} C:\\p\"") || !strings.HasSuffix(out, "\t\"apps\"\n\t{\n\t\t\"548430\"\n\t\t{\n\t\t}\n\t}\n}\n") {
			t.Fatalf("%s: collateral change\n%s", c.name, out)
		}
		// Idempotent.
		if _, again, _ := patchConfig(out); again {
			t.Fatalf("%s: second patch changed again", c.name)
		}
	}
}

func TestNoApps(t *testing.T) {
	if _, _, err := patchConfig("\"UserLocalConfigStore\"\n{\n}\n"); err != ErrNoApps {
		t.Fatal(err)
	}
}
