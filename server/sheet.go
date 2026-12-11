package main

// Google Sheet backup: the laptop sends the whole inventory to a Google Sheet
// (through a small Apps Script the user pastes into the sheet) a few seconds after
// every change, and at least every 10 minutes.

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

type SheetCfg struct {
	URL string `json:"url"`
	Key string `json:"key"`
}

type Sheet struct {
	mu       sync.Mutex
	dir      string
	cfg      SheetCfg
	lastOK   time.Time
	lastTry  time.Time
	lastErr  string
	pushedV  int
	changedV int
	changeAt time.Time
	kick     chan bool
}

func newSheet(dir string) *Sheet {
	sh := &Sheet{dir: dir, pushedV: -1, kick: make(chan bool, 1)}
	if b, err := os.ReadFile(filepath.Join(dir, "sheet.json")); err == nil {
		json.Unmarshal(b, &sh.cfg)
	}
	return sh
}

func (sh *Sheet) save() {
	b, _ := json.MarshalIndent(sh.cfg, "", "  ")
	os.WriteFile(filepath.Join(sh.dir, "sheet.json"), b, 0o600)
}

func (sh *Sheet) setURL(u string) error {
	u = strings.TrimSpace(u)
	if u != "" && !strings.HasPrefix(u, "https://script.google.com/") && os.Getenv("STOCKDECK_TEST_SHEET") == "" {
		return errors.New("that doesn't look like a Google Apps Script web app address (it should start with https://script.google.com/)")
	}
	sh.mu.Lock()
	sh.cfg.URL = u
	if sh.cfg.Key == "" {
		b := make([]byte, 16)
		rand.Read(b)
		sh.cfg.Key = hex.EncodeToString(b)
	}
	sh.pushedV = -1
	sh.lastErr = ""
	sh.save()
	sh.mu.Unlock()
	return nil
}

func (sh *Sheet) status() map[string]any {
	sh.mu.Lock()
	defer sh.mu.Unlock()
	ts := func(t time.Time) any {
		if t.IsZero() {
			return nil
		}
		return float64(t.Unix())
	}
	return map[string]any{"url": sh.cfg.URL, "last_ok": ts(sh.lastOK), "last_try": ts(sh.lastTry), "error": sh.lastErr}
}

func cellRow(cols ...any) []any { return cols }

// payload builds the rows for the sheet tabs (called with the store locked).
func (s *Store) sheetPayload() map[string]any {
	list := make([]*Item, 0, len(s.items))
	depth := 4
	for _, it := range s.items {
		list = append(list, it)
		if len(it.Path) > depth {
			depth = len(it.Path)
		}
	}
	sort.Slice(list, func(i, j int) bool {
		return strings.ToLower(label(list[i].Path)) < strings.ToLower(label(list[j].Path))
	})
	head := []any{"category", "subcategory", "item", "size"}
	for i := 5; i <= depth; i++ {
		head = append(head, fmt.Sprintf("level%d", i))
	}
	head = append(head, "qty", "at_events", "barcode")
	rows := [][]any{}
	for _, it := range list {
		row := make([]any, 0, depth+3)
		for _, v := range it.Path {
			row = append(row, v)
		}
		for len(row) < depth {
			row = append(row, "")
		}
		away := 0
		for _, k := range s.kits {
			away += k.Stock[it.ID]
		}
		rows = append(rows, append(row, it.Qty, away, it.Barcode))
	}
	evRows := [][]any{}
	for _, k := range s.kits {
		if !k.Active && len(k.Stock) == 0 {
			continue
		}
		tablet := k.Name
		if d := s.devices[strings.TrimPrefix(k.Loc, "kit:")]; d != nil && d.Name != "" {
			tablet = d.Name
		}
		for id, n := range k.Stock {
			evRows = append(evRows, cellRow(k.Event, tablet, s.itemLabel(id), n, time.Unix(int64(k.Updated), 0).Format("2006-01-02 15:04")))
		}
	}
	sort.Slice(evRows, func(i, j int) bool {
		return fmt.Sprint(evRows[i][0], evRows[i][2]) < fmt.Sprint(evRows[j][0], evRows[j][2])
	})
	hist := [][]any{}
	for i := len(s.history) - 1; i >= 0 && len(hist) < 300; i-- {
		h := s.history[i]
		var o Op
		json.Unmarshal(h.Op, &o)
		change := h.Type
		switch h.Type {
		case "delta":
			change = fmt.Sprintf("%+d", o.num("n"))
		case "set":
			change = fmt.Sprintf("set to %d", o.num("n"))
		case "move":
			change = fmt.Sprintf("moved %d", o.num("n"))
		}
		t := h.Ts
		if t == 0 {
			t = h.Received
		}
		hist = append(hist, cellRow(time.Unix(int64(t), 0).Format("2006-01-02 15:04"), h.Device, h.Label, change))
	}
	return map[string]any{
		"updated":   time.Now().Format("Mon Jan 2 2006, 3:04 PM"),
		"inventory": map[string]any{"header": head, "rows": rows},
		"events":    map[string]any{"header": []any{"event", "tablet", "item", "with them", "last synced"}, "rows": evRows},
		"history":   map[string]any{"header": []any{"when", "device", "item", "change"}, "rows": hist},
	}
}

func (sh *Sheet) push(st *Store) error {
	sh.mu.Lock()
	cfg := sh.cfg
	sh.lastTry = time.Now()
	sh.mu.Unlock()
	if cfg.URL == "" {
		return errors.New("no Google Sheet connected")
	}
	st.mu.Lock()
	payload := st.sheetPayload()
	v := st.version
	st.mu.Unlock()
	payload["key"] = cfg.Key
	body, _ := json.Marshal(payload)
	c := http.Client{Timeout: 60 * time.Second}
	r, err := c.Post(cfg.URL, "application/json", bytes.NewReader(body))
	var perr error
	if err != nil {
		perr = fmt.Errorf("couldn't reach Google: %v", err)
	} else {
		b, _ := io.ReadAll(io.LimitReader(r.Body, 1<<16))
		r.Body.Close()
		var res struct {
			OK    bool   `json:"ok"`
			Error string `json:"error"`
		}
		if json.Unmarshal(b, &res) != nil {
			perr = errors.New("Google answered with a page instead of the backup script. Check the web app address, and that it's deployed with access set to \"Anyone\"")
		} else if !res.OK {
			perr = errors.New("the sheet's script said: " + res.Error)
		}
	}
	sh.mu.Lock()
	if perr != nil {
		sh.lastErr = perr.Error()
	} else {
		sh.lastErr = ""
		sh.lastOK = time.Now()
		sh.pushedV = v
	}
	sh.mu.Unlock()
	if perr != nil {
		log.Println("Google Sheet backup:", perr)
	}
	return perr
}

// loop pushes 10 seconds after changes stop, and every 10 minutes regardless.
func (sh *Sheet) loop(st *Store) {
	t := time.NewTicker(5 * time.Second)
	for {
		select {
		case <-t.C:
		case <-sh.kick:
		}
		sh.mu.Lock()
		url, pushed, lastOK, lastTry := sh.cfg.URL, sh.pushedV, sh.lastOK, sh.lastTry
		sh.mu.Unlock()
		if url == "" {
			continue
		}
		st.mu.Lock()
		v := st.version
		st.mu.Unlock()
		if v != sh.changedV {
			sh.changedV, sh.changeAt = v, time.Now()
		}
		due := (v != pushed && time.Since(sh.changeAt) > 10*time.Second) || time.Since(lastOK) > 10*time.Minute
		if due && time.Since(lastTry) > 30*time.Second || (due && v != pushed && time.Since(lastTry) > 10*time.Second) {
			sh.push(st)
		}
	}
}
