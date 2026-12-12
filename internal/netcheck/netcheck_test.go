package netcheck

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestProbeReachable(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "nope", http.StatusUnauthorized)
	}))
	defer srv.Close()
	r := Probe(context.Background(), Target{ID: "x", Group: "modio", URL: srv.URL}, "test")
	if !r.OK || r.Status != http.StatusUnauthorized || r.Stage != "" {
		t.Fatalf("got %+v", r)
	}
}

func TestProbeConnectFailure(t *testing.T) {
	srv := httptest.NewServer(http.NotFoundHandler())
	url := srv.URL
	srv.Close()
	r := Probe(context.Background(), Target{ID: "x", Group: "github", URL: url}, "test")
	if r.OK || r.Stage != "connect" {
		t.Fatalf("got %+v", r)
	}
}
