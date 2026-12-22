// One-time browser return for a self-hosted Study Buddy installation.
// Only the browser talks to the site. No files, account tokens or saved settings.
package main

import (
	"bufio"
	"context"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

var sitePattern = regexp.MustCompile(`^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?$`)
var statePattern = regexp.MustCompile(`^[a-zA-Z0-9_-]{43}$`)

// Only accept an address entered on this computer. Never take a destination
// from a file name, callback, command-line argument or incoming Host header.
func siteOrigin(input string) string {
	s := strings.TrimSuffix(strings.TrimSpace(input), "/")
	if !sitePattern.MatchString(s) {
		return ""
	}
	u, err := url.Parse(s)
	if err != nil || strings.Trim(u.Hostname(), ".-") == "" {
		return ""
	}
	if u.Port() != "" {
		port, err := strconv.ParseUint(u.Port(), 10, 16)
		if err != nil || port == 0 {
			return ""
		}
	}
	return s
}

func callback(host, origin string, done chan struct{}) http.Handler {
	var used atomic.Bool
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Connection", "close")
		q, err := url.ParseQuery(r.URL.RawQuery)
		if err != nil || r.Method != http.MethodGet || r.Host != host || r.URL.IsAbs() ||
			r.URL.EscapedPath() != "/auth/callback" || !statePattern.MatchString(q.Get("state")) ||
			q.Has("code") == q.Has("error") || (q.Get("code") == "" && q.Get("error") == "") {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		out := url.Values{}
		for _, k := range []string{"state", "code", "client_id", "error"} {
			if len(q[k]) > 1 {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			if q.Has(k) {
				out.Set(k, q.Get(k))
			}
		}
		if !used.CompareAndSwap(false, true) {
			w.WriteHeader(http.StatusGone)
			return
		}
		// Study Buddy validates state against the initiating session, then
		// performs the PKCE exchange. Keep the code out of proxy query logs.
		w.Header().Set("Location", origin+"/settings?tab=ai#chatgpt="+out.Encode())
		w.WriteHeader(http.StatusFound)
		close(done)
	})
}

func main() {
	fmt.Println("Study Buddy KJV | Connect ChatGPT")
	fmt.Println("Paste your own Study Buddy address (https://...) and press Enter.")
	fmt.Println("Sign in only in the browser. Never enter a password or code here.")
	in := bufio.NewScanner(os.Stdin)
	var origin string
	for in.Scan() {
		origin = siteOrigin(in.Text())
		if origin != "" {
			break
		}
		fmt.Println("Use Copy server address in Study Buddy and paste the HTTPS address here.")
	}
	if origin == "" {
		return
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		fmt.Println("Could not start the local return. Press Enter to close.")
		in.Scan()
		return
	}
	done := make(chan struct{})
	host := listener.Addr().String()
	server := &http.Server{Handler: callback(host, origin, done), ReadTimeout: 5 * time.Second,
		WriteTimeout: 5 * time.Second, MaxHeaderBytes: 16384}
	stopped := make(chan struct{})
	go func() {
		defer close(stopped)
		server.Serve(listener)
	}()
	start := origin + "/settings?tab=ai&chatgpt_port=" + strconv.Itoa(listener.Addr().(*net.TCPAddr).Port)
	fmt.Println("Choose Continue with ChatGPT in the browser. Keep this window open for up to ten minutes.")
	fmt.Println("If the browser does not open, visit", start)
	// Pass one validated HTTPS URL directly to Explorer, without a command shell.
	if cmd := exec.Command("explorer.exe", start); cmd.Start() == nil {
		go cmd.Wait()
	}
	select {
	case <-done:
	case <-time.After(10 * time.Minute):
	case <-stopped:
	}
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
	defer cancel()
	server.Shutdown(ctx)
}
