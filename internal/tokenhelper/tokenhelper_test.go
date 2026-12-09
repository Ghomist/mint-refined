package tokenhelper

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

func fakeToken(seed string) string {
	return "eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9." + strings.Repeat(seed, 120) + "." + strings.Repeat("x", 80)
}

func TestFindToken(t *testing.T) {
	tok := fakeToken("a")
	if got := FindToken("Your token:\n" + tok + "\nKeep it safe"); got != tok {
		t.Fatalf("got %q", got)
	}
	// wrapped across lines
	if got := FindToken(tok[:100] + "\n  " + tok[100:]); got != tok {
		t.Fatalf("wrapped: got %q", got)
	}
	if FindToken("eyJshort.a.b") != "" || FindToken("hello") != "" {
		t.Fatal("false positive")
	}
}

func TestWatchClipboard(t *testing.T) {
	old, bad, good := fakeToken("o"), fakeToken("b"), fakeToken("g")
	seq := []string{"nothing", old, bad, good}
	i := 0
	read := func() (string, error) {
		s := seq[min(i, len(seq)-1)]
		i++
		return s, nil
	}
	validate := func(s string) error {
		if s == bad {
			return errors.New("expired")
		}
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	got, err := WatchClipboard(ctx, read, old, validate)
	if err != nil || got != good {
		t.Fatalf("got %q err %v", got, err)
	}
}
