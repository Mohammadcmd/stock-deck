package main

// Auto update: the laptop checks the GitHub repo for a newer Stock Deck every few hours.
// When there is one it downloads the new StockDeck.exe, checks it against the fingerprint
// published next to it, swaps it in (keeping the old one as StockDeck.old.exe) and restarts.
// The tablet app comes along: it's built into the EXE, and tablets offer to install it.

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Set at build time: -ldflags "-X main.appBuild=5 -X main.appVersion=3.5"
var appBuild = "0"
var appVersion = "dev"

const defaultUpdateBase = "https://raw.githubusercontent.com/Mohammadcmd/stock-deck/main/download/"

type RemoteVersion struct {
	Build     int    `json:"build"`
	Version   string `json:"version"`
	ExeSHA256 string `json:"exe_sha256"`
	Notes     string `json:"notes"`
}

type Updater struct {
	mu         sync.Mutex
	dir        string
	base       string
	Off        bool `json:"off"`
	checked    time.Time
	latest     *RemoteVersion
	lastErr    string
	busy       bool
	listener   net.Listener
	restart    []string // arguments for the new copy
	restarting bool
}

// Restarting reports whether the server stopped because an update is taking over.
func (u *Updater) Restarting() bool { u.mu.Lock(); defer u.mu.Unlock(); return u.restarting }

func buildNum() int { n, _ := strconv.Atoi(appBuild); return n }

func newUpdater(dir string, args []string) *Updater {
	u := &Updater{dir: dir, base: defaultUpdateBase}
	if b := os.Getenv("STOCKDECK_UPDATE_URL"); b != "" {
		u.base = strings.TrimRight(b, "/") + "/"
	}
	if b, err := os.ReadFile(filepath.Join(dir, "update.json")); err == nil {
		json.Unmarshal(b, u)
	}
	for _, a := range args {
		if a != "--background" && a != "-background" && a != "--after-update" && a != "-after-update" {
			u.restart = append(u.restart, a)
		}
	}
	u.restart = append(u.restart, "--background", "--after-update")
	return u
}

// Only the real Windows program replaces itself (and the test build when pointed at a test server).
func (u *Updater) canInstall() bool {
	return isWindows || os.Getenv("STOCKDECK_UPDATE_URL") != ""
}

func (u *Updater) status() map[string]any {
	u.mu.Lock()
	defer u.mu.Unlock()
	out := map[string]any{"build": buildNum(), "version": appVersion, "auto": !u.Off, "busy": u.busy, "error": u.lastErr, "can_install": u.canInstall()}
	if !u.checked.IsZero() {
		out["checked"] = float64(u.checked.Unix())
	}
	if u.latest != nil {
		out["latest"] = u.latest.Build
		out["latest_version"] = u.latest.Version
		out["notes"] = u.latest.Notes
	}
	return out
}

func (u *Updater) setAuto(on bool) {
	u.mu.Lock()
	u.Off = !on
	b, _ := json.Marshal(u)
	u.mu.Unlock()
	os.WriteFile(filepath.Join(u.dir, "update.json"), b, 0o644)
}

func (u *Updater) check() (*RemoteVersion, error) {
	c := http.Client{Timeout: 30 * time.Second}
	r, err := c.Get(u.base + "version.json?t=" + strconv.FormatInt(time.Now().Unix(), 10))
	var rv RemoteVersion
	if err == nil {
		defer r.Body.Close()
		if r.StatusCode != 200 {
			err = fmt.Errorf("GitHub answered %s", r.Status)
		} else if json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&rv) != nil || rv.Build == 0 {
			err = errors.New("the version file on GitHub couldn't be read")
		}
	}
	u.mu.Lock()
	u.checked = time.Now()
	if err != nil {
		u.lastErr = "Couldn't check for updates: " + err.Error()
	} else {
		u.lastErr = ""
		u.latest = &rv
	}
	u.mu.Unlock()
	if err != nil {
		return nil, err
	}
	return &rv, nil
}

// install downloads the new program, checks it, swaps it in and restarts.
func (u *Updater) install(rv *RemoteVersion) error {
	u.mu.Lock()
	if u.busy {
		u.mu.Unlock()
		return errors.New("already updating")
	}
	u.busy = true
	u.mu.Unlock()
	err := u.doInstall(rv)
	u.mu.Lock()
	u.busy = false
	if err != nil {
		u.lastErr = "Update failed: " + err.Error()
	}
	u.mu.Unlock()
	if err != nil {
		log.Println("Update:", err)
	}
	return err
}

func (u *Updater) doInstall(rv *RemoteVersion) error {
	if !u.canInstall() {
		return errors.New("updates install only on the Windows laptop")
	}
	if len(rv.ExeSHA256) != 64 {
		return errors.New("the version file has no fingerprint for the new program")
	}
	cur, err := os.Executable()
	if err != nil {
		return err
	}
	if rp, err := filepath.EvalSymlinks(cur); err == nil {
		cur = rp
	}
	dir := filepath.Dir(cur)
	ext := filepath.Ext(cur)
	newPath := filepath.Join(dir, "StockDeck.new"+ext)
	oldPath := filepath.Join(dir, "StockDeck.old"+ext)

	c := http.Client{Timeout: 15 * time.Minute}
	r, err := c.Get(u.base + "StockDeck.exe?b=" + strconv.Itoa(rv.Build))
	if err != nil {
		return fmt.Errorf("download failed: %v", err)
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return fmt.Errorf("download failed: %s", r.Status)
	}
	f, err := os.OpenFile(newPath, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o755)
	if err != nil {
		return fmt.Errorf("can't save the new program next to the old one: %v", err)
	}
	h := sha256.New()
	_, err = io.Copy(io.MultiWriter(f, h), io.LimitReader(r.Body, 300<<20))
	f.Close()
	if err != nil {
		os.Remove(newPath)
		return fmt.Errorf("download failed: %v", err)
	}
	if got := hex.EncodeToString(h.Sum(nil)); !strings.EqualFold(got, rv.ExeSHA256) {
		os.Remove(newPath)
		return errors.New("the downloaded program didn't match its fingerprint, so it wasn't installed")
	}
	// Windows lets a running program be renamed, not overwritten.
	os.Remove(oldPath)
	if err := os.Rename(cur, oldPath); err != nil {
		os.Remove(newPath)
		return fmt.Errorf("can't replace the program: %v", err)
	}
	if err := os.Rename(newPath, cur); err != nil {
		os.Rename(oldPath, cur)
		return fmt.Errorf("can't replace the program: %v", err)
	}
	log.Printf("Update: installed build %d (%s), restarting", rv.Build, rv.Version)
	// Start the new copy first (it waits until this one lets go of the port), then stop.
	u.mu.Lock()
	u.restarting = true
	u.mu.Unlock()
	cmd := exec.Command(cur, u.restart...)
	hideWindow(cmd)
	if err := cmd.Start(); err != nil {
		os.Rename(cur, newPath)
		os.Rename(oldPath, cur)
		u.mu.Lock()
		u.restarting = false
		u.mu.Unlock()
		return fmt.Errorf("couldn't start the new version: %v", err)
	}
	if u.listener != nil {
		u.listener.Close()
	}
	time.Sleep(300 * time.Millisecond)
	os.Exit(0)
	return nil
}

// loop checks a few minutes after starting, then every 6 hours. With auto update on it
// installs right away, unless something changed in the last 2 minutes (someone is mid-sale);
// then it waits for a quiet moment.
func (u *Updater) loop(st *Store) {
	time.Sleep(3 * time.Minute)
	for {
		rv, err := u.check()
		if err == nil && rv.Build > buildNum() && u.canInstall() {
			u.mu.Lock()
			off := u.Off
			u.mu.Unlock()
			if !off {
				for i := 0; i < 60 && st.recentlyBusy(2*time.Minute); i++ {
					time.Sleep(time.Minute)
				}
				u.install(rv)
			}
		}
		time.Sleep(6 * time.Hour)
	}
}

func (s *Store) recentlyBusy(d time.Duration) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	// Busy = something was changed (a sale, a count) in the last few minutes.
	return len(s.history) > 0 && s.history[len(s.history)-1].Received > now()-d.Seconds()
}

// After an update, the new copy waits until the old one has let go of the port.
func waitForPortFree(port int) {
	for i := 0; i < 40; i++ {
		ln, err := net.Listen("tcp", fmt.Sprintf(":%d", port))
		if err == nil {
			ln.Close()
			return
		}
		time.Sleep(500 * time.Millisecond)
	}
}
