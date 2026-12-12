package translate

import (
	"context"
	"os"
	"strings"
	"testing"
)

func join(cs []chunk) string {
	var b strings.Builder
	for _, c := range cs {
		b.WriteString(c.text + c.sep)
	}
	return b.String()
}

func TestSplitChunksRoundTrip(t *testing.T) {
	long := strings.Repeat("This is a sentence. ", 120)
	text := "Line one\n\nLine two\n" + long + "\nlast"
	cs := splitChunks(text, 100)
	for _, c := range cs {
		if n := len([]rune(c.text)); n > 100 {
			t.Fatalf("chunk too long: %d", n)
		}
	}
	got := strings.ReplaceAll(join(cs), " ", "")
	want := strings.ReplaceAll(text, " ", "")
	if got != want {
		t.Fatalf("round trip mismatch:\n%q\n%q", got, want)
	}
}

func TestSplitChunksKeepsLines(t *testing.T) {
	cs := splitChunks("a\nb\r\nc", 900)
	if len(cs) != 1 || cs[0].text != "a\nb\nc" || cs[0].sep != "" {
		t.Fatalf("got %+v", cs)
	}
}

func TestParseBingPage(t *testing.T) {
	page := `foo IG:"6F2B1A8E0EAA4714" bar <div data-iid="translator.5023"> var params_AbusePreventionHelper = [1797088622258,"qkfBZ3xy",3600000];`
	s, err := parseBingPage(page)
	if err != nil || s.ig != "6F2B1A8E0EAA4714" || s.iid != "translator.5023" || s.key != "1797088622258" || s.token != "qkfBZ3xy" {
		t.Fatalf("got %+v %v", s, err)
	}
}

func TestParseBing(t *testing.T) {
	out, det, err := parseBing([]byte(`[{"translations":[{"text":"添加武器","to":"zh-Hans"}],"detectedLanguage":{"language":"en"}}]`))
	if err != nil || out != "添加武器" || det != "en" {
		t.Fatalf("got %q %q %v", out, det, err)
	}
	if _, _, err := parseBing([]byte(`{"statusCode":205}`)); err == nil {
		t.Fatal("expected error")
	}
}

func TestParseGoogle(t *testing.T) {
	out, det, err := parseGoogle([]byte(`[[["添加新武器。\n","Adds a new weapon.\n",null],["适用于多人游戏。","Works in multiplayer.",null]],null,"en"]`))
	if err != nil || out != "添加新武器。\n适用于多人游戏。" || det != "en" {
		t.Fatalf("got %q %q %v", out, det, err)
	}
}

// Live check against the real services: MINT_LIVE=1 go test ./internal/translate
func TestLive(t *testing.T) {
	if os.Getenv("MINT_LIVE") == "" {
		t.Skip("set MINT_LIVE=1")
	}
	tr := New()
	for name, fn := range map[string]chunkFunc{"bing": tr.bingChunk, "google": tr.googleChunk} {
		out, det, err := fn(context.Background(), "Adds a new weapon.\nWorks in multiplayer.", "zh-CN")
		if err != nil || out == "" {
			t.Errorf("%s: %q %q %v", name, out, det, err)
		}
		t.Logf("%s: %q (%s)", name, out, det)
	}
}
