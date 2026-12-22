package main

// go test ./...  (in receiver/)
// - a sealed file opens with its key, not with another; sent twice: refused; 10 minutes old: refused;
// - names: folders and odd marks taken out, the extension in small letters, only .step / .stp / .3mf;
// - origins: the app's site and this computer's pages may use the settings, another site may not;
// - over HTTP: hello; a sealed file saved in the folder (a second with the same name kept apart); a wrong key 401;
//   the pairing refused to another computer and to another site's page.

import (
	"bytes"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestSealOpen(t *testing.T) {
	key := random(32)
	now := time.Now()
	body, err := seal(key, "Uchwyt półki.step", []byte("ISO-10303-21;"), now)
	if err != nil {
		t.Fatal(err)
	}
	o := newOpener(key)
	name, data, err := o.open(body, now)
	if err != nil || name != "Uchwyt półki.step" || string(data) != "ISO-10303-21;" {
		t.Fatalf("opened %q %q %v", name, data, err)
	}
	if _, _, err := o.open(body, now); err == nil {
		t.Fatal("the same body twice was taken")
	}
	if _, _, err := newOpener(random(32)).open(body, now); err != errBadKey {
		t.Fatalf("another key: %v", err)
	}
	old, _ := seal(key, "a.step", []byte("x"), now.Add(-10*time.Minute))
	if _, _, err := newOpener(key).open(old, now); err == nil {
		t.Fatal("a 10 minutes old body was taken")
	}
	bad := append([]byte{}, body...)
	bad[len(bad)-1] ^= 1
	if _, _, err := newOpener(key).open(bad, now); err == nil {
		t.Fatal("a changed body was taken")
	}
}

func TestSafeName(t *testing.T) {
	for in, want := range map[string]string{
		"../../etc/x.step":    "x.step",
		`C:\Users\a\b.STP`:    "b.stp",
		"Część: 1/2 *.3mf":    "2 _.3mf",
		"kółko <zębate>.step": "kółko _zębate_.step",
		".step":               "model.step",
	} {
		got, err := safeName(in)
		if err != nil || got != want {
			t.Errorf("%q → %q %v, want %q", in, got, err, want)
		}
	}
	for _, in := range []string{"a.exe", "a.step.bat", "a"} {
		if _, err := safeName(in); err == nil {
			t.Errorf("%q was taken", in)
		}
	}
}

func TestOrigins(t *testing.T) {
	ok := []string{"", "https://exquisite-eclair-ef47bf.netlify.app", "https://deploy-preview-3--exquisite-eclair-ef47bf.netlify.app", "http://localhost:5179", "http://127.0.0.1:8080"}
	no := []string{"https://evil.example", "https://exquisite-eclair-ef47bf.netlify.app.evil.example", "http://exquisite-eclair-ef47bf.netlify.app", "https://exquisite-eclair-ef47bf.netlify.app:444", "null"}
	for _, o := range ok {
		if !originAllowed(o, defaultOrigins) {
			t.Errorf("%q refused", o)
		}
	}
	for _, o := range no {
		if originAllowed(o, defaultOrigins) {
			t.Errorf("%q allowed", o)
		}
	}
}

func testServer(t *testing.T) (*server, string) {
	dir := t.TempDir()
	c, err := loadConfig(dir, 47999)
	if err != nil {
		t.Fatal(err)
	}
	c.Folder = filepath.Join(dir, "files")
	c.Open = false
	return &server{c: c, op: newOpener(c.key()), origins: defaultOrigins, quit: make(chan struct{})}, dir
}

func call(s *server, method, path string, body []byte, remote, origin string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, bytes.NewReader(body))
	r.RemoteAddr = remote
	if origin != "" {
		r.Header.Set("Origin", origin)
	}
	w := httptest.NewRecorder()
	s.routes().ServeHTTP(w, r)
	return w
}

func TestHTTP(t *testing.T) {
	s, _ := testServer(t)
	phone := "192.168.1.23:50000"
	h := call(s, "GET", "/v1/hello", nil, phone, "")
	var hello map[string]any
	_ = json.Unmarshal(h.Body.Bytes(), &hello)
	if hello["app"] != "supergeometry-receiver" || hello["id"] != s.c.ID {
		t.Fatalf("hello: %s", h.Body)
	}
	for i := 0; i < 2; i++ {
		body, _ := seal(s.c.key(), "płytka.step", []byte("STEP DATA"), time.Now())
		w := call(s, "POST", "/v1/file", body, phone, "")
		if w.Code != 200 {
			t.Fatalf("file %d: %d %s", i, w.Code, w.Body)
		}
	}
	files, _ := os.ReadDir(s.c.Folder)
	var names []string
	for _, f := range files {
		names = append(names, f.Name())
	}
	if strings.Join(names, ",") != "płytka (2).step,płytka.step" {
		t.Fatalf("saved: %v", names)
	}
	wrong, _ := seal(random(32), "x.step", []byte("x"), time.Now())
	if w := call(s, "POST", "/v1/file", wrong, phone, ""); w.Code != 401 {
		t.Fatalf("wrong key: %d", w.Code)
	}
	if w := call(s, "GET", "/v1/pair", nil, phone, ""); w.Code != 403 {
		t.Fatalf("pairing from another computer: %d", w.Code)
	}
	if w := call(s, "GET", "/v1/pair", nil, "127.0.0.1:5000", "https://evil.example"); w.Code != 403 || strings.Contains(w.Body.String(), "SGR1") {
		t.Fatalf("pairing from another site's page: %d %s", w.Code, w.Body)
	}
	w := call(s, "GET", "/v1/pair", nil, "127.0.0.1:5000", "https://exquisite-eclair-ef47bf.netlify.app")
	if w.Code != 200 || !strings.Contains(w.Body.String(), "SGR1|"+s.c.ID) || w.Header().Get("Access-Control-Allow-Origin") != "https://exquisite-eclair-ef47bf.netlify.app" {
		t.Fatalf("pairing from the app: %d %s", w.Code, w.Body)
	}
	if w := call(s, "OPTIONS", "/v1/file", nil, phone, "https://exquisite-eclair-ef47bf.netlify.app"); w.Header().Get("Access-Control-Allow-Private-Network") != "true" {
		t.Fatalf("preflight: %v", w.Header())
	}
}
