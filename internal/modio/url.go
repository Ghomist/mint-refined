package modio

import (
	"fmt"
	"net/url"
	"regexp"
	"strconv"
	"strings"
)

// ModURL is a parsed mod.io mod link.
//
// Accepted forms (fragment and query are optional):
//
//	https://mod.io/g/drg/m/<name_id>
//	https://mod.io/g/drg/m/<name_id>#<mod_id>
//	https://mod.io/g/drg/m/<name_id>#<mod_id>/<file_id>   (pinned version)
//	https://mod.io/g/drg/m/<name_id>#description           (fragment from the website tabs)
//	https://www.mod.io/g/drg/m/<name_id>/?foo=bar
type ModURL struct {
	NameID string
	ModID  int // 0 if unknown
	FileID int // 0 if not pinned
}

var reModPath = regexp.MustCompile(`^/g/drg/m/([^/#?]+)/?$`)
var reFragment = regexp.MustCompile(`^(\d+)(?:/(\d+))?$`)

func ParseModURL(raw string) (ModURL, error) {
	raw = strings.TrimSpace(raw)
	u, err := url.Parse(raw)
	if err != nil {
		return ModURL{}, err
	}
	host := strings.TrimPrefix(strings.ToLower(u.Host), "www.")
	if host != "mod.io" {
		return ModURL{}, fmt.Errorf("not a mod.io url: %s", raw)
	}
	m := reModPath.FindStringSubmatch(u.Path)
	if m == nil {
		return ModURL{}, fmt.Errorf("not a Deep Rock Galactic mod url: %s", raw)
	}
	out := ModURL{NameID: m[1]}
	if f := reFragment.FindStringSubmatch(u.Fragment); f != nil {
		out.ModID, _ = strconv.Atoi(f[1])
		if f[2] != "" {
			out.FileID, _ = strconv.Atoi(f[2])
		}
	}
	return out, nil
}

func IsModURL(raw string) bool {
	_, err := ParseModURL(raw)
	return err == nil
}

// String renders the canonical spec url used as the mod's identity.
func (m ModURL) String() string {
	s := "https://mod.io/g/drg/m/" + m.NameID
	if m.ModID != 0 {
		s += "#" + strconv.Itoa(m.ModID)
		if m.FileID != 0 {
			s += "/" + strconv.Itoa(m.FileID)
		}
	}
	return s
}

// Unpinned drops the file id.
func (m ModURL) Unpinned() ModURL {
	m.FileID = 0
	return m
}

// ApprovalOf maps mod.io tags to DRG's approval categories.
func ApprovalOf(tags []string) string {
	has := func(s string) bool {
		for _, t := range tags {
			if strings.EqualFold(t, s) {
				return true
			}
		}
		return false
	}
	switch {
	case has("Verified") || has("Auto-Verified"):
		return "verified"
	case has("Approved"):
		return "approved"
	default:
		return "sandbox"
	}
}

// RequiredByAll reports the "RequiredByAll" tag.
func RequiredByAll(tags []string) bool {
	for _, t := range tags {
		if strings.EqualFold(t, "RequiredByAll") {
			return true
		}
	}
	return false
}
