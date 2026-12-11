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
	head = append(head, "qty", "at_events", "barcode", "price", "location")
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
		price := any("")
		if p, ok := s.priceOf(it.Path); ok {
			price = p
		}
		rows = append(rows, append(row, it.Qty, away, it.Barcode, price, s.locOf(it.Path)))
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
	now := float64(time.Now().Unix())
	day := func(t float64) any {
		if t == 0 {
			return ""
		}
		return time.Unix(int64(t), 0).Format("2006-01-02")
	}
	orderRows := [][]any{}
	for _, r := range s.orderMore(now) {
		orderRows = append(orderRows, cellRow(r.Item, r.Loc, r.Have, r.Out30, r.PerWeek, r.DaysLeft))
	}
	top, slow, months := s.sales(now)
	salesRows, slowRows, monthRows := [][]any{}, [][]any{}, [][]any{}
	for _, r := range top {
		salesRows = append(salesRows, cellRow(r.Item, r.Out7, r.Out30, r.OutAll, r.Money, r.Have, day(r.Last)))
	}
	for _, r := range slow {
		slowRows = append(slowRows, cellRow(r.Item, r.Have, r.OutAll, day(r.Last)))
	}
	for _, m := range months {
		monthRows = append(monthRows, cellRow(m.Month, m.Pieces, m.Money))
	}
	evRowsSum := [][]any{}
	evTabs := []map[string]any{}
	for _, e := range s.eventReports() {
		evRowsSum = append(evRowsSum, cellRow(e.Date, e.Name, strings.Join(e.Tablets, ", "), e.Packed, e.Sold, e.Returned, e.Cash, e.Card, e.Total, e.Best, ""))
		items := [][]any{}
		for _, it := range e.Items {
			price := any("no price")
			if it.HasPrice {
				price = it.Price
			}
			items = append(items, cellRow(it.Item, price, it.Packed, it.Sold, it.Returned, it.Cash, it.Card, it.Money))
		}
		evTabs = append(evTabs, map[string]any{
			"id": e.ID, "date": e.Date, "title": "Event " + e.Date + " " + e.Name,
			"summary": [][]any{{"Event", e.Name}, {"Date", e.Date}, {"Tablets", strings.Join(e.Tablets, ", ")}, {"Pieces packed", e.Packed}, {"Pieces sold", e.Sold}, {"Pieces brought back", e.Returned},
				{"Cash", e.Cash}, {"Card", e.Card}, {"Total", e.Total}, {"Best seller", e.Best}, {"Busiest hour", e.BusyHour}, {"Notes", e.Notes}},
			"header": []any{"item", "price", "packed", "sold", "brought back", "sold for cash", "sold by card", "money"},
			"rows":   items,
		})
	}
	txRows := [][]any{}
	for _, tx := range s.transactions(2000) {
		items, left, pieces := []string{}, []string{}, 0
		for _, l := range tx.Lines {
			items = append(items, fmt.Sprintf("%d × %s ($%.2f)", l.N, l.Name, l.Price))
			left = append(left, fmt.Sprintf("%s: %d left", l.Name, l.Left))
			pieces += l.N
		}
		given, change := any(""), any("")
		if tx.Pay == "cash" {
			given, change = tx.Given, tx.Change
		}
		proof := ""
		if tx.Photo != "" {
			proof = "Photo " + tx.Photo + " (saved on the laptop)"
		}
		txRows = append(txRows, cellRow(time.Unix(int64(tx.T), 0).Format("2006-01-02 15:04:05"), tx.Event, tx.Dev, strings.Join(items, "; "), pieces, tx.Total, tx.Pay, given, change, proof, strings.Join(left, "; "), tx.ID))
	}
	return map[string]any{
		"transactions": map[string]any{"header": []any{"time", "where", "tablet", "bought", "pieces", "total", "paid by", "cash given", "change given back", "card proof", "left afterwards", "sale id"}, "rows": txRows},
		"order":        map[string]any{"header": []any{"item", "location", "have now", "gone in last 30 days", "per week", "runs out in about (days)"}, "rows": orderRows},
		"sales":        map[string]any{"header": []any{"item", "last 7 days", "last 30 days", "all time", "money all time", "in stock", "last sold"}, "rows": salesRows},
		"slow":         map[string]any{"header": []any{"item", "in stock", "sold all time", "last sold"}, "rows": slowRows},
		"months":       map[string]any{"header": []any{"month", "pieces", "money"}, "rows": monthRows},
		"eventlist":    map[string]any{"header": []any{"date", "event", "tablets", "packed", "sold", "brought back", "cash", "card", "total", "best seller", "details"}, "rows": evRowsSum},
		"eventTabs":    evTabs,
		"updated":      time.Now().Format("Mon Jan 2 2006, 3:04 PM"),
		"inventory":    map[string]any{"header": head, "rows": rows},
		"events":       map[string]any{"header": []any{"event", "tablet", "item", "with them", "last synced"}, "rows": evRows},
		"history":      map[string]any{"header": []any{"when", "device", "item", "change"}, "rows": hist},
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
