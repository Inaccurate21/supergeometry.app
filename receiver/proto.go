// The receiver's protocol: what a paired phone (or the app on this computer) sends, and how it is checked.
//
// Pairing: a 32-byte key made here, shown once as a QR code (with this computer's addresses) and kept by the phone.
// A file: POST /v1/file, the body = nonce (12 bytes) + AES-256-GCM(key, nonce, plain), the additional data "sgr1".
// plain = time (8 bytes, ms since 1970, big-endian) + name length (2 bytes) + name (UTF-8) + the file's bytes.
// Anything that does not open with the key is refused; so is a time more than 5 minutes off, or a nonce seen before.
package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode"
)

const proto = "sgr1"

// Seal makes a body to send (the phone's side; here for tests and for the app's own copy of the protocol).
func seal(key []byte, name string, data []byte, at time.Time) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, 12)
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	nb := []byte(name)
	plain := make([]byte, 10+len(nb)+len(data))
	binary.BigEndian.PutUint64(plain[0:8], uint64(at.UnixMilli()))
	binary.BigEndian.PutUint16(plain[8:10], uint16(len(nb)))
	copy(plain[10:], nb)
	copy(plain[10+len(nb):], data)
	return append(nonce, gcm.Seal(nil, nonce, plain, []byte(proto))...), nil
}

type opener struct {
	key  []byte
	mu   sync.Mutex
	seen map[string]time.Time
}

func newOpener(key []byte) *opener { return &opener{key: key, seen: map[string]time.Time{}} }

var errBadKey = errors.New("not sealed with this computer's key (pair the phone again)")

// Open checks a body and gives the file's name (made safe) and bytes.
func (o *opener) open(body []byte, now time.Time) (string, []byte, error) {
	if len(body) < 12+16+10 {
		return "", nil, errors.New("too short")
	}
	block, err := aes.NewCipher(o.key)
	if err != nil {
		return "", nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", nil, err
	}
	nonce := body[:12]
	plain, err := gcm.Open(nil, nonce, body[12:], []byte(proto))
	if err != nil {
		return "", nil, errBadKey
	}
	at := time.UnixMilli(int64(binary.BigEndian.Uint64(plain[0:8])))
	if d := now.Sub(at); d > 5*time.Minute || d < -5*time.Minute {
		return "", nil, errors.New("the phone's clock and this computer's differ by more than 5 minutes")
	}
	o.mu.Lock()
	defer o.mu.Unlock()
	for k, t := range o.seen {
		if now.Sub(t) > 11*time.Minute {
			delete(o.seen, k)
		}
	}
	nk := string(nonce)
	if _, dup := o.seen[nk]; dup {
		return "", nil, errors.New("sent before")
	}
	o.seen[nk] = now
	n := int(binary.BigEndian.Uint16(plain[8:10]))
	if 10+n > len(plain) {
		return "", nil, errors.New("broken")
	}
	name, err := safeName(string(plain[10 : 10+n]))
	if err != nil {
		return "", nil, err
	}
	return name, plain[10+n:], nil
}

// SafeName keeps a file name to letters, digits and a few marks, without folders, and only for files a slicer opens.
func safeName(s string) (string, error) {
	s = filepath.Base(strings.ReplaceAll(s, "\\", "/"))
	ext := strings.ToLower(filepath.Ext(s))
	if ext != ".step" && ext != ".stp" && ext != ".3mf" {
		return "", fmt.Errorf("only .step, .stp and .3mf files are taken (not %q)", ext)
	}
	stem := strings.TrimSuffix(s, filepath.Ext(s))
	var b strings.Builder
	for _, r := range stem {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
		case r == ' ' || r == '-' || r == '_' || r == '.' || r == '(' || r == ')':
			b.WriteRune(r)
		default:
			b.WriteRune('_')
		}
	}
	out := strings.Trim(b.String(), ". ")
	if out == "" {
		out = "model"
	}
	if len(out) > 120 {
		out = out[:120]
	}
	return out + ext, nil
}

// PairText is what the QR code holds: SGR1|id|name|port|address,address|key.
func pairText(c *config, addrs []string) string {
	return strings.Join([]string{"SGR1", c.ID, strings.ReplaceAll(c.Name, "|", "-"), fmt.Sprint(c.Port), strings.Join(addrs, ","), base64.RawURLEncoding.EncodeToString(c.key())}, "|")
}
