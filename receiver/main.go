// superGeometry - receiver ("odbiornik"): a small program for a computer that takes print files sent from the
// superGeometry app on a phone in the same home network (Wi-Fi) - or from the app on this computer - and opens them
// in the slicer. Nothing goes over the internet; a file opens only if it was sealed with the key paired once by
// scanning this computer's QR code.
//
//	odbiornik                 start (the first time: copy itself to its place, start with the system) and show its page
//	odbiornik --background    start without showing the page (as the system starts it)
//
// Its page: http://127.0.0.1:47800/ (only from this computer).
package main

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	qrcode "github.com/skip2/go-qrcode"
)

const version = "1.0.1"

type config struct {
	ID        string `json:"id"`
	Key       string `json:"key"`
	Name      string `json:"name"`
	Port      int    `json:"port"`
	Folder    string `json:"folder"`
	Program   string `json:"program"`
	Open      bool   `json:"open"`
	Autostart bool   `json:"autostart"`
	path      string
}

func (c *config) key() []byte {
	k, _ := base64.RawURLEncoding.DecodeString(c.Key)
	return k
}

func random(n int) []byte {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return b
}

func loadConfig(dir string, port int) (*config, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	c := &config{path: filepath.Join(dir, "config.json")}
	if data, err := os.ReadFile(c.path); err == nil {
		_ = json.Unmarshal(data, c)
	}
	fresh := c.ID == ""
	if c.ID == "" {
		c.ID = fmt.Sprintf("%x", random(6))
	}
	if len(c.key()) != 32 {
		c.Key = base64.RawURLEncoding.EncodeToString(random(32))
	}
	if c.Name == "" {
		c.Name, _ = os.Hostname()
	}
	if port > 0 {
		c.Port = port
	} else if c.Port == 0 {
		c.Port = 47800
	}
	if c.Folder == "" {
		h, _ := os.UserHomeDir()
		dl := filepath.Join(h, "Downloads")
		if st, err := os.Stat(dl); err != nil || !st.IsDir() {
			dl = h
		}
		c.Folder = filepath.Join(dl, "superGeometry")
	}
	if fresh {
		c.Open = true
		c.Autostart = true
	}
	return c, c.save()
}

func (c *config) save() error {
	data, _ := json.MarshalIndent(c, "", "  ")
	return os.WriteFile(c.path, data, 0o600)
}

type received struct {
	At   string `json:"at"`
	Name string `json:"name"`
	From string `json:"from"`
	OK   bool   `json:"ok"`
	Note string `json:"note"`
}

type server struct {
	mu      sync.Mutex
	c       *config
	op      *opener
	recent  []received
	origins []string
	quit    chan struct{}
}

// Origins the app runs from: they may use this computer's own page's functions (pairing, settings).
var defaultOrigins = []string{"https://exquisite-eclair-ef47bf.netlify.app", "https://*--exquisite-eclair-ef47bf.netlify.app", "http://localhost:*", "http://127.0.0.1:*", "https://localhost:*"}

func originAllowed(origin string, allowed []string) bool {
	if origin == "" {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil || u.Host == "" {
		return false
	}
	for _, a := range allowed {
		scheme, rest, ok := strings.Cut(a, "://")
		if !ok || scheme != u.Scheme {
			continue
		}
		portAny := strings.HasSuffix(rest, ":*")
		hostPat := strings.TrimSuffix(rest, ":*")
		if !portAny && u.Port() != "" {
			continue
		}
		host := u.Hostname()
		if strings.HasPrefix(hostPat, "*") {
			if strings.HasSuffix(host, hostPat[1:]) {
				return true
			}
		} else if host == hostPat {
			return true
		}
	}
	return false
}

func loopback(r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return false
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

// Cors: the headers for a request from a page; `open` for what any page may call (the file is sealed anyway).
func (s *server) cors(w http.ResponseWriter, r *http.Request, open bool) bool {
	origin := r.Header.Get("Origin")
	h := w.Header()
	if origin != "" {
		if open || originAllowed(origin, s.origins) {
			h.Set("Access-Control-Allow-Origin", origin)
			h.Set("Vary", "Origin")
		} else {
			return false
		}
	}
	h.Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
	h.Set("Access-Control-Allow-Headers", "Content-Type")
	h.Set("Access-Control-Allow-Private-Network", "true")
	return true
}

func (s *server) local(w http.ResponseWriter, r *http.Request) bool {
	if !loopback(r) {
		http.Error(w, "only from this computer", http.StatusForbidden)
		return false
	}
	if !s.cors(w, r, false) {
		http.Error(w, "not from this page", http.StatusForbidden)
		return false
	}
	// (A page of another site must not read the key: its Origin is refused above; a plain link has none, but then
	// the browser does not show the answer to that site.)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return false
	}
	return true
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(v)
}

func (s *server) routes() *http.ServeMux {
	m := http.NewServeMux()
	m.HandleFunc("/v1/hello", func(w http.ResponseWriter, r *http.Request) {
		s.cors(w, r, true)
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		writeJSON(w, map[string]any{"app": "supergeometry-receiver", "version": version, "id": s.c.ID, "name": s.c.Name})
	})
	m.HandleFunc("/v1/file", func(w http.ResponseWriter, r *http.Request) {
		s.cors(w, r, true)
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if r.Method != http.MethodPost {
			http.Error(w, "POST", http.StatusMethodNotAllowed)
			return
		}
		body, err := io.ReadAll(io.LimitReader(r.Body, 256<<20+1))
		if err != nil || len(body) > 256<<20 {
			http.Error(w, "too big", http.StatusRequestEntityTooLarge)
			return
		}
		from, _, _ := net.SplitHostPort(r.RemoteAddr)
		name, data, err := s.op.open(body, time.Now())
		if err != nil {
			s.note(received{Name: "?", From: from, Note: err.Error()})
			code := http.StatusBadRequest
			if errors.Is(err, errBadKey) {
				code = http.StatusUnauthorized
			}
			w.WriteHeader(code)
			writeJSON(w, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		path, opened, err := s.keep(name, data)
		if err != nil {
			s.note(received{Name: name, From: from, Note: err.Error()})
			w.WriteHeader(http.StatusInternalServerError)
			writeJSON(w, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		note := "saved"
		if opened {
			note = "opened"
		}
		s.note(received{Name: filepath.Base(path), From: from, OK: true, Note: note})
		writeJSON(w, map[string]any{"ok": true, "saved": filepath.Base(path), "opened": opened, "computer": s.c.Name})
	})
	m.HandleFunc("/v1/pair", func(w http.ResponseWriter, r *http.Request) {
		if !s.local(w, r) {
			return
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		addrs := addresses()
		writeJSON(w, map[string]any{"text": pairText(s.c, addrs), "addresses": addrs, "port": s.c.Port, "name": s.c.Name, "id": s.c.ID})
	})
	m.HandleFunc("/v1/pair.png", func(w http.ResponseWriter, r *http.Request) {
		if !s.local(w, r) {
			return
		}
		s.mu.Lock()
		text := pairText(s.c, addresses())
		s.mu.Unlock()
		png, err := qrcode.Encode(text, qrcode.Medium, 320)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write(png)
	})
	m.HandleFunc("/v1/settings", func(w http.ResponseWriter, r *http.Request) {
		if !s.local(w, r) {
			return
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if r.Method == http.MethodPost {
			var in struct {
				Folder    *string `json:"folder"`
				Program   *string `json:"program"`
				Open      *bool   `json:"open"`
				Autostart *bool   `json:"autostart"`
				Name      *string `json:"name"`
			}
			if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&in); err != nil {
				http.Error(w, err.Error(), 400)
				return
			}
			if in.Folder != nil && strings.TrimSpace(*in.Folder) != "" {
				s.c.Folder = strings.TrimSpace(*in.Folder)
			}
			if in.Program != nil {
				s.c.Program = strings.TrimSpace(*in.Program)
			}
			if in.Open != nil {
				s.c.Open = *in.Open
			}
			if in.Name != nil && strings.TrimSpace(*in.Name) != "" {
				s.c.Name = strings.TrimSpace(*in.Name)
			}
			if in.Autostart != nil && *in.Autostart != s.c.Autostart {
				if err := setAutostart(*in.Autostart, installedPath()); err != nil {
					http.Error(w, err.Error(), 500)
					return
				}
				s.c.Autostart = *in.Autostart
			}
			_ = s.c.save()
		}
		writeJSON(w, map[string]any{"folder": s.c.Folder, "program": s.c.Program, "open": s.c.Open, "autostart": s.c.Autostart, "name": s.c.Name, "recent": s.recent, "version": version})
	})
	m.HandleFunc("/v1/pick", func(w http.ResponseWriter, r *http.Request) {
		if !s.local(w, r) || r.Method != http.MethodPost {
			return
		}
		p, err := pickProgram()
		if err != nil {
			writeJSON(w, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, map[string]any{"program": p})
	})
	m.HandleFunc("/v1/newkey", func(w http.ResponseWriter, r *http.Request) {
		if !s.local(w, r) || r.Method != http.MethodPost {
			return
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		s.c.Key = base64.RawURLEncoding.EncodeToString(random(32))
		_ = s.c.save()
		s.op = newOpener(s.c.key())
		writeJSON(w, map[string]any{"ok": true})
	})
	m.HandleFunc("/v1/quit", func(w http.ResponseWriter, r *http.Request) {
		if !s.local(w, r) || r.Method != http.MethodPost {
			return
		}
		writeJSON(w, map[string]any{"ok": true})
		go func() { time.Sleep(200 * time.Millisecond); close(s.quit) }()
	})
	m.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" || !loopback(r) {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self'")
		w.Header().Set("X-Frame-Options", "DENY")
		_, _ = io.WriteString(w, page)
	})
	return m
}

func (s *server) note(e received) {
	s.mu.Lock()
	defer s.mu.Unlock()
	e.At = time.Now().Format("15:04:05")
	s.recent = append([]received{e}, s.recent...)
	if len(s.recent) > 12 {
		s.recent = s.recent[:12]
	}
	log.Printf("%s from %s: %s", e.Name, e.From, e.Note)
}

// Keep saves a file in the folder (a new name if one is there) and opens it if set to.
func (s *server) keep(name string, data []byte) (string, bool, error) {
	s.mu.Lock()
	folder, program, open := s.c.Folder, s.c.Program, s.c.Open
	s.mu.Unlock()
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return "", false, err
	}
	ext := filepath.Ext(name)
	stem := strings.TrimSuffix(name, ext)
	path := filepath.Join(folder, name)
	for i := 2; ; i++ {
		if _, err := os.Stat(path); errors.Is(err, os.ErrNotExist) {
			break
		}
		path = filepath.Join(folder, fmt.Sprintf("%s (%d)%s", stem, i, ext))
	}
	if err := os.WriteFile(path, data, 0o644); err != nil {
		return "", false, err
	}
	if !open {
		return path, false, nil
	}
	if err := openFile(path, program); err != nil {
		return path, false, fmt.Errorf("zapisano jako %s, ale program się nie uruchomił: %v", path, err)
	}
	return path, true, nil
}

// Discover answers phones looking for this computer (its address changed since pairing): UDP "SGR?id" → "SGR!id|port".
func (s *server) discover(port int) {
	pc, err := net.ListenPacket("udp4", fmt.Sprintf(":%d", port))
	if err != nil {
		log.Printf("no discovery: %v", err)
		return
	}
	buf := make([]byte, 256)
	for {
		n, addr, err := pc.ReadFrom(buf)
		if err != nil {
			return
		}
		msg := string(buf[:n])
		s.mu.Lock()
		id, p := s.c.ID, s.c.Port
		s.mu.Unlock()
		if msg == "SGR?"+id {
			_, _ = pc.WriteTo([]byte(fmt.Sprintf("SGR!%s|%d", id, p)), addr)
		}
	}
}

func main() {
	background := flag.Bool("background", false, "start without showing the page")
	dir := flag.String("config", "", "the folder its settings are kept in")
	port := flag.Int("port", 0, "the port (47800)")
	noInstall := flag.Bool("no-install", false, "run from here: no copy, no start with the system")
	extra := flag.String("origin", "", "one more page address allowed to use its settings")
	flag.Parse()

	cdir := *dir
	if cdir == "" {
		base, _ := os.UserConfigDir()
		cdir = filepath.Join(base, "superGeometry-odbiornik")
	}
	c, err := loadConfig(cdir, *port)
	if err != nil {
		log.Fatal(err)
	}
	if f, err := os.OpenFile(filepath.Join(cdir, "log.txt"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600); err == nil {
		log.SetOutput(io.MultiWriter(os.Stderr, f))
	}
	pageURL := fmt.Sprintf("http://127.0.0.1:%d/", c.Port)

	ln, err := net.Listen("tcp", fmt.Sprintf(":%d", c.Port))
	if err != nil {
		// Already running? Then just show its page.
		cl := http.Client{Timeout: 2 * time.Second}
		if resp, e := cl.Get(pageURL + "v1/hello"); e == nil {
			resp.Body.Close()
			if !*background {
				openBrowser(pageURL)
			}
			return
		}
		log.Fatalf("port %d is taken: %v", c.Port, err)
	}
	if !*noInstall && !*background {
		if exe, err := install(); err != nil {
			log.Printf("not copied: %v", err)
		} else if c.Autostart {
			if err := setAutostart(true, exe); err != nil {
				log.Printf("no start with the system: %v", err)
			}
		}
	}
	origins := append([]string{}, defaultOrigins...)
	if *extra != "" {
		origins = append(origins, *extra)
	}
	s := &server{c: c, op: newOpener(c.key()), origins: origins, quit: make(chan struct{})}
	go s.discover(c.Port + 1)
	srv := &http.Server{Handler: s.routes(), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	log.Printf("superGeometry receiver %s on port %d (%s)", version, c.Port, strings.Join(addresses(), ", "))
	if !*background {
		openBrowser(pageURL)
	}
	<-s.quit
	_ = srv.Close()
}
