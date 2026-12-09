package modio

import (
	"context"
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

type User struct {
	ID         int    `json:"id"`
	NameID     string `json:"name_id"`
	Username   string `json:"username"`
	ProfileURL string `json:"profile_url"`
	Avatar     struct {
		Thumb50 string `json:"thumb_50x50"`
	} `json:"avatar"`
}

type Logo struct {
	Thumb320 string `json:"thumb_320x180"`
	Thumb640 string `json:"thumb_640x360"`
	Original string `json:"original"`
}

type Tag struct {
	Name string `json:"name"`
}

type Download struct {
	BinaryURL   string `json:"binary_url"`
	DateExpires int64  `json:"date_expires"`
}

type Filehash struct {
	MD5 string `json:"md5"`
}

type File struct {
	ID            int      `json:"id"`
	ModID         int      `json:"mod_id"`
	DateAdded     int64    `json:"date_added"`
	Filesize      int64    `json:"filesize"`
	Filename      string   `json:"filename"`
	Version       string   `json:"version"`
	Changelog     string   `json:"changelog"`
	Filehash      Filehash `json:"filehash"`
	Download      Download `json:"download"`
	VirusStatus   int      `json:"virus_status"`
	VirusPositive int      `json:"virus_positive"`
}

type Stats struct {
	DownloadsTotal     int    `json:"downloads_total"`
	SubscribersTotal   int    `json:"subscribers_total"`
	RatingsPositive    int    `json:"ratings_positive"`
	RatingsNegative    int    `json:"ratings_negative"`
	RatingsPercentage  int    `json:"ratings_percentage_positive"`
	RatingsDisplayText string `json:"ratings_display_text"`
}

type Image struct {
	Original  string `json:"original"`
	Thumb320  string `json:"thumb_320x180"`
	Thumb1280 string `json:"thumb_1280x720"`
}

type Media struct {
	Images  []Image  `json:"images"`
	Youtube []string `json:"youtube"`
}

type Mod struct {
	ID           int    `json:"id"`
	GameID       int    `json:"game_id"`
	Status       int    `json:"status"`
	Visible      int    `json:"visible"`
	SubmittedBy  User   `json:"submitted_by"`
	DateAdded    int64  `json:"date_added"`
	DateUpdated  int64  `json:"date_updated"`
	DateLive     int64  `json:"date_live"`
	Logo         Logo   `json:"logo"`
	Name         string `json:"name"`
	NameID       string `json:"name_id"`
	Summary      string `json:"summary"`
	ProfileURL   string `json:"profile_url"`
	Modfile      *File  `json:"modfile"`
	Tags         []Tag  `json:"tags"`
	Stats        Stats  `json:"stats"`
	Dependencies bool   `json:"dependencies"`
	// Plain-text description; the HTML one is never rendered (XSS in a WebView
	// that can call Go bindings).
	DescriptionPlaintext string `json:"description_plaintext"`
	HomepageURL          string `json:"homepage_url"`
	Media                Media  `json:"media"`
}

// TagNames returns the plain tag names.
func (m *Mod) TagNames() []string {
	out := make([]string, 0, len(m.Tags))
	for _, t := range m.Tags {
		out = append(out, t.Name)
	}
	return out
}

type Dependency struct {
	ModID  int    `json:"mod_id"`
	Name   string `json:"name"`
	NameID string `json:"name_id"`
}

type Event struct {
	ID        int    `json:"id"`
	ModID     int    `json:"mod_id"`
	UserID    int    `json:"user_id"`
	DateAdded int64  `json:"date_added"`
	EventType string `json:"event_type"`
}

type page[T any] struct {
	Data         []T `json:"data"`
	ResultCount  int `json:"result_count"`
	ResultOffset int `json:"result_offset"`
	ResultLimit  int `json:"result_limit"`
	ResultTotal  int `json:"result_total"`
}

// collect pages through an endpoint until exhausted or max items reached (max<=0: no limit).
func collect[T any](ctx context.Context, c *Client, path string, q url.Values, max int) ([]T, error) {
	if q == nil {
		q = url.Values{}
	}
	const limit = 100
	var out []T
	for offset := 0; ; offset += limit {
		q.Set("_limit", strconv.Itoa(limit))
		q.Set("_offset", strconv.Itoa(offset))
		var p page[T]
		if err := c.get(ctx, path, q, &p); err != nil {
			return out, err
		}
		out = append(out, p.Data...)
		if len(p.Data) < limit || (p.ResultTotal > 0 && len(out) >= p.ResultTotal) || (max > 0 && len(out) >= max) {
			return out, nil
		}
	}
}

func gamePath(format string, args ...any) string {
	return fmt.Sprintf("/games/%d", GameID) + fmt.Sprintf(format, args...)
}

// Me validates the token and returns the authenticated user.
func (c *Client) Me(ctx context.Context) (*User, error) {
	var u User
	if err := c.get(ctx, "/me", nil, &u); err != nil {
		return nil, err
	}
	return &u, nil
}

func (c *Client) Mod(ctx context.Context, id int) (*Mod, error) {
	var m Mod
	if err := c.get(ctx, gamePath("/mods/%d", id), nil, &m); err != nil {
		return nil, err
	}
	return &m, nil
}

// ModByNameID looks a mod up by its URL slug. No visibility filter is sent:
// mod.io now rejects `visible-in` from non-admins.
func (c *Client) ModByNameID(ctx context.Context, nameID string) (*Mod, error) {
	q := url.Values{"name_id": {nameID}}
	mods, err := collect[Mod](ctx, c, gamePath("/mods"), q, 1)
	if err != nil {
		return nil, err
	}
	if len(mods) == 0 {
		return nil, &APIError{Status: 404, Message: "no mod with name_id " + nameID, Endpoint: "/mods"}
	}
	return &mods[0], nil
}

// ModsByIDs fetches many mods in batches.
func (c *Client) ModsByIDs(ctx context.Context, ids []int) ([]Mod, error) {
	var out []Mod
	for i := 0; i < len(ids); i += 100 {
		end := min(i+100, len(ids))
		q := url.Values{"id-in": {joinInts(ids[i:end])}}
		mods, err := collect[Mod](ctx, c, gamePath("/mods"), q, 0)
		if err != nil {
			return out, err
		}
		out = append(out, mods...)
	}
	return out, nil
}

// SearchSorts are the accepted `_sort` values (prefix "-" = descending).
var SearchSorts = map[string]bool{"-popular": true, "-downloads_total": true, "-date_updated": true, "-rating": true, "-subscribers_total": true, "name": true}

// SearchPage does one page of a full-text search over mod names.
func (c *Client) SearchPage(ctx context.Context, query, sort string, offset, limit int) ([]Mod, int, error) {
	if !SearchSorts[sort] {
		sort = "-popular"
	}
	q := url.Values{"_sort": {sort}, "_offset": {strconv.Itoa(offset)}, "_limit": {strconv.Itoa(limit)}}
	if query = strings.TrimSpace(query); query != "" {
		q.Set("_q", query)
	}
	var p page[Mod]
	if err := c.get(ctx, gamePath("/mods"), q, &p); err != nil {
		return nil, 0, err
	}
	return p.Data, p.ResultTotal, nil
}

// Search does a full-text search over mod names.
func (c *Client) Search(ctx context.Context, query string, limit int) ([]Mod, error) {
	mods, _, err := c.SearchPage(ctx, query, "-downloads_total", 0, limit)
	return mods, err
}

func (c *Client) Files(ctx context.Context, modID int) ([]File, error) {
	q := url.Values{"_sort": {"-date_added"}}
	return collect[File](ctx, c, gamePath("/mods/%d/files", modID), q, 0)
}

// File returns a fresh file object (its binary_url carries a short-lived hash).
func (c *Client) File(ctx context.Context, modID, fileID int) (*File, error) {
	var f File
	if err := c.get(ctx, gamePath("/mods/%d/files/%d", modID, fileID), nil, &f); err != nil {
		return nil, err
	}
	return &f, nil
}

func (c *Client) Dependencies(ctx context.Context, modID int) ([]Dependency, error) {
	return collect[Dependency](ctx, c, gamePath("/mods/%d/dependencies", modID), nil, 0)
}

// ModsUpdatedSince returns the ids of mods (among ids) with events after unix time `since`.
func (c *Client) ModsUpdatedSince(ctx context.Context, ids []int, since int64) (map[int]bool, error) {
	out := map[int]bool{}
	for i := 0; i < len(ids); i += 100 {
		end := min(i+100, len(ids))
		q := url.Values{
			"mod_id-in":         {joinInts(ids[i:end])},
			"date_added-gt":     {strconv.FormatInt(since, 10)},
			"event_type-not-in": {"MOD_COMMENT_ADDED,MOD_COMMENT_DELETED"},
		}
		evs, err := collect[Event](ctx, c, gamePath("/mods/events"), q, 0)
		if err != nil {
			return out, err
		}
		for _, e := range evs {
			out[e.ModID] = true
		}
	}
	return out, nil
}

func joinInts(v []int) string {
	s := make([]string, len(v))
	for i, n := range v {
		s[i] = strconv.Itoa(n)
	}
	return strings.Join(s, ",")
}

// Subscriptions lists the DRG mods the token's user is subscribed to on mod.io.
func (c *Client) Subscriptions(ctx context.Context) ([]Mod, error) {
	q := url.Values{"game_id": {strconv.Itoa(GameID)}}
	return collect[Mod](ctx, c, "/me/subscribed", q, 0)
}
