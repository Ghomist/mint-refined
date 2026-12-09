package modio

import (
	"errors"
	"testing"
)

func TestParseModURL(t *testing.T) {
	cases := []struct {
		in   string
		want ModURL
		ok   bool
	}{
		{"https://mod.io/g/drg/m/beer-vip#5311493", ModURL{"beer-vip", 5311493, 0}, true},
		{"https://mod.io/g/drg/m/beer-vip#5311493/7000001", ModURL{"beer-vip", 5311493, 7000001}, true},
		{"https://mod.io/g/drg/m/beer-vip", ModURL{"beer-vip", 0, 0}, true},
		{"https://mod.io/g/drg/m/beer-vip/", ModURL{"beer-vip", 0, 0}, true},
		{"https://mod.io/g/drg/m/beer-vip#description", ModURL{"beer-vip", 0, 0}, true},
		{"https://www.mod.io/g/drg/m/beer-vip?ref=x#comments", ModURL{"beer-vip", 0, 0}, true},
		{" https://mod.io/g/drg/m/a-b_c#12 ", ModURL{"a-b_c", 12, 0}, true},
		{"https://mod.io/g/other/m/beer-vip", ModURL{}, false},
		{"https://example.com/g/drg/m/beer-vip", ModURL{}, false},
		{"C:/mods/foo.pak", ModURL{}, false},
	}
	for _, c := range cases {
		got, err := ParseModURL(c.in)
		if (err == nil) != c.ok {
			t.Errorf("%q: err=%v, want ok=%v", c.in, err, c.ok)
			continue
		}
		if c.ok && got != c.want {
			t.Errorf("%q: got %+v want %+v", c.in, got, c.want)
		}
	}
}

func TestStringRoundTrip(t *testing.T) {
	for _, s := range []string{
		"https://mod.io/g/drg/m/x",
		"https://mod.io/g/drg/m/x#1",
		"https://mod.io/g/drg/m/x#1/2",
	} {
		u, err := ParseModURL(s)
		if err != nil || u.String() != s {
			t.Errorf("roundtrip %q -> %q (%v)", s, u.String(), err)
		}
	}
}

func TestKind(t *testing.T) {
	if Kind(&APIError{Status: 401, Ref: 11005}) != KindTokenExpired {
		t.Fatal("11005 should be expired")
	}
	if Kind(&APIError{Status: 401, Ref: 11002}) != KindTokenInvalid {
		t.Fatal("other 401 should be invalid")
	}
	if !IsAuthError(ErrNoToken) || !IsAuthError(errors.Join(&APIError{Status: 401, Ref: 11005})) {
		t.Fatal("auth errors not detected")
	}
	if Kind(&APIError{Status: 404}) != KindNotFound {
		t.Fatal("404")
	}
}

func TestApproval(t *testing.T) {
	if ApprovalOf([]string{"QoL", "Auto-Verified"}) != "verified" ||
		ApprovalOf([]string{"Approved"}) != "approved" ||
		ApprovalOf(nil) != "sandbox" {
		t.Fatal("approval mapping")
	}
}
