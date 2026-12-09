// Package steam edits per-user Steam settings (DRG launch options).
//
// localconfig.vdf is patched in place (splicing byte ranges) instead of being
// re-serialized, so everything we don't touch stays byte-for-byte identical.
package steam

import (
	"errors"
	"strings"
)

type tokKind int

const (
	tokStr tokKind = iota
	tokOpen
	tokClose
)

type token struct {
	kind       tokKind
	raw        string // string content without quotes, escapes untouched
	start, end int    // byte span in the source (including quotes)
}

func tokenize(s string) ([]token, error) {
	var out []token
	i := 0
	for i < len(s) {
		c := s[i]
		switch {
		case c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == 0xEF || c == 0xBB || c == 0xBF:
			i++
		case c == '/' && i+1 < len(s) && s[i+1] == '/':
			for i < len(s) && s[i] != '\n' {
				i++
			}
		case c == '{':
			out = append(out, token{kind: tokOpen, start: i, end: i + 1})
			i++
		case c == '}':
			out = append(out, token{kind: tokClose, start: i, end: i + 1})
			i++
		case c == '"':
			j := i + 1
			for j < len(s) && s[j] != '"' {
				if s[j] == '\\' && j+1 < len(s) {
					j++
				}
				j++
			}
			if j >= len(s) {
				return nil, errors.New("vdf: unterminated string")
			}
			out = append(out, token{kind: tokStr, raw: s[i+1 : j], start: i, end: j + 1})
			i = j + 1
		case c == '[': // conditional like [$WIN32]; ignored
			for i < len(s) && s[i] != ']' {
				i++
			}
			i++
		default:
			j := i
			for j < len(s) && !strings.ContainsRune(" \t\r\n{}\"", rune(s[j])) {
				j++
			}
			out = append(out, token{kind: tokStr, raw: s[i:j], start: i, end: j})
			i = j
		}
	}
	return out, nil
}

// node is either a key/value pair (value != nil) or a key with children.
type node struct {
	key      token
	value    *token
	open     token
	close    token
	children []*node
}

func (n *node) child(key string) *node {
	if n == nil {
		return nil
	}
	for _, c := range n.children {
		if strings.EqualFold(c.key.raw, key) {
			return c
		}
	}
	return nil
}

func (n *node) path(keys ...string) *node {
	for _, k := range keys {
		n = n.child(k)
	}
	return n
}

func parse(s string) (*node, error) {
	toks, err := tokenize(s)
	if err != nil {
		return nil, err
	}
	root := &node{}
	pos := 0
	var list func(parent *node, nested bool) error
	list = func(parent *node, nested bool) error {
		for pos < len(toks) {
			t := toks[pos]
			if t.kind == tokClose {
				if !nested {
					return errors.New("vdf: unexpected }")
				}
				parent.close = t
				pos++
				return nil
			}
			if t.kind != tokStr {
				return errors.New("vdf: expected key")
			}
			pos++
			if pos >= len(toks) {
				return errors.New("vdf: missing value")
			}
			n := &node{key: t}
			switch v := toks[pos]; v.kind {
			case tokStr:
				vv := v
				n.value = &vv
				pos++
			case tokOpen:
				n.open = v
				pos++
				if err := list(n, true); err != nil {
					return err
				}
			default:
				return errors.New("vdf: unexpected }")
			}
			parent.children = append(parent.children, n)
		}
		if nested {
			return errors.New("vdf: missing }")
		}
		return nil
	}
	if err := list(root, false); err != nil {
		return nil, err
	}
	return root, nil
}

// indentAt returns the leading whitespace of the line containing byte offset i.
func indentAt(s string, i int) string {
	ls := strings.LastIndexByte(s[:i], '\n') + 1
	j := ls
	for j < len(s) && (s[j] == '\t' || s[j] == ' ') {
		j++
	}
	return s[ls:j]
}

func quote(raw string) string { return `"` + raw + `"` }

func escape(v string) string {
	return strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(v)
}
