package main

import (
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestSiteOrigin(t *testing.T) {
	for _, bad := range []string{"", "https://", "http://example.org", "https://a:0", "https://a:65536",
		"https://user@host", "https://example.org/other", "https://example.org?x", "https://example.org#x",
		"https://example.org & exit", "https://a\nhttps://b"} {
		if siteOrigin(bad) != "" {
			t.Errorf("accepted %q", bad)
		}
	}
	if siteOrigin(" https://study.example.org:9443/ ") != "https://study.example.org:9443" {
		t.Fatal("valid site rejected")
	}
}

func TestBrowserReturn(t *testing.T) {
	const host, origin = "127.0.0.1:1455", "https://study.example.org"
	path := "/auth/callback?state=" + strings.Repeat("x", 43)
	for _, result := range []string{"code=one%26two&client_id=demo", "error=access_denied"} {
		done := make(chan struct{})
		handler := callback(host, origin, done)
		send := func(method, address, target string) *httptest.ResponseRecorder {
			req := httptest.NewRequest(method, target, nil)
			req.Host = address
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, req)
			return w
		}
		for _, w := range []*httptest.ResponseRecorder{
			send("POST", host, path+"&"+result), send("GET", "example.org", path+"&"+result),
			send("GET", host, "/bogus?code=z"), send("GET", host, path),
			send("GET", host, path+"&state=duplicate&"+result), send("GET", host, path+"&code=x&error=y"),
			send("GET", host, path+"&code=&error=y"), send("GET", host, path+"&code="),
		} {
			if w.Code < 400 || w.Header().Get("Location") != "" {
				t.Fatal("invalid callback redirected")
			}
		}
		w := send("GET", host, path+"&"+result+"&redirect=https://other.example&access_token=excluded")
		p, _ := url.ParseQuery(strings.Split(path, "?")[1] + "&" + result)
		if w.Code != 302 || w.Header().Get("Location") != origin+"/settings?tab=ai#chatgpt="+p.Encode() ||
			w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Referrer-Policy") != "no-referrer" {
			t.Fatal("incorrect browser return")
		}
		select {
		case <-done:
		default:
			t.Fatal("listener still waiting")
		}
		if send("GET", host, path+"&"+result).Code != 410 {
			t.Fatal("accepted a second return")
		}
	}
}
