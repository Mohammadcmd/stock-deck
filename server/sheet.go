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
	"math"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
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
	run      sync.Mutex          // only one push or pull talks to the sheet at a time
	last     map[string]SheetRow // what the Inventory tab showed after the last good push
	lastPull time.Time
	pulled   int // edits brought in from the sheet, for the status line
	pulledAt time.Time
}

// SheetRow is one Inventory row as it was last written, so edits made in the sheet
// can be told apart from changes Stock Deck made itself.
type SheetRow struct {
	Qty   int    `json:"q"`
	Price string `json:"p"`
	Loc   string `json:"l"`
}

func newSheet(dir string) *Sheet {
	sh := &Sheet{dir: dir, pushedV: -1, kick: make(chan bool, 1)}
	if b, err := os.ReadFile(filepath.Join(dir, "sheet.json")); err == nil {
		json.Unmarshal(b, &sh.cfg)
	}
	if b, err := os.ReadFile(filepath.Join(dir, "sheet-last.json")); err == nil {
		json.Unmarshal(b, &sh.last)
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
	return map[string]any{"url": sh.cfg.URL, "last_ok": ts(sh.lastOK), "last_try": ts(sh.lastTry), "error": sh.lastErr,
		"pulled": sh.pulled, "pulled_at": ts(sh.pulledAt)}
}

func cellRow(cols ...any) []any { return cols }

// payload builds the rows for the sheet tabs (called with the store locked).
func (s *Store) sheetPayload() map[string]any {
	list := make([]*Item, 0, len(s.items))
	for _, it := range s.items {
		list = append(list, it)
	}
	sort.Slice(list, func(i, j int) bool {
		return strings.ToLower(label(list[i].Path)) < strings.ToLower(label(list[j].Path))
	})
	folders := folderCols(list)
	head := []any{}
	for _, h := range pathHeader(folders) {
		head = append(head, h)
	}
	head = append(head, "qty", "at_events", "barcode", "price", "location", "id")
	rows := [][]any{}
	for _, it := range list {
		row := make([]any, 0, folders+12)
		for _, v := range pathCells(it.Path, folders) {
			row = append(row, v)
		}
		away := 0
		for _, k := range s.kits {
			away += k.Stock[it.ID]
		}
		price := any("")
		if p, ok := s.priceOf(it.Path); ok {
			price = p
		}
		rows = append(rows, append(row, it.Qty, away, it.Barcode, price, s.locOf(it.Path), it.ID))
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
	evList := s.eventReports()
	// In the sheet, in date order with the latest last, so a new event lands at the bottom of the
	// Events tab (events on the same day stay in the order they were made).
	made := func(id string) float64 {
		if d := s.events[id]; d != nil {
			return d.Created
		}
		return 0
	}
	sort.SliceStable(evList, func(i, j int) bool {
		if evList[i].Date != evList[j].Date {
			return evList[i].Date < evList[j].Date
		}
		if made(evList[i].ID) != made(evList[j].ID) {
			return made(evList[i].ID) < made(evList[j].ID)
		}
		return evList[i].Name < evList[j].Name
	})
	for _, e := range evList {
		evRowsSum = append(evRowsSum, cellRow(e.Date, e.Name, strings.Join(e.Tablets, ", "), e.Packed, e.Sold, e.Returned, e.Cash, e.Card, e.Donations, e.Total, e.Best, ""))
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
				{"Cash", e.Cash}, {"Card", e.Card}, {"Donations (included above)", e.Donations}, {"Total", e.Total}, {"Best seller", e.Best}, {"Busiest hour", e.BusyHour}, {"Notes", e.Notes}},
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
		back := []string{}
		for _, l := range tx.Returns {
			back = append(back, fmt.Sprintf("%d × %s ($%.2f)", l.N, l.Name, l.Price))
			left = append(left, fmt.Sprintf("%s: %d left", l.Name, l.Left))
		}
		disc := ""
		if tx.Discount != "" {
			disc = fmt.Sprintf("%s (%g%% off)", tx.Discount, tx.DiscountPct)
		}
		don := any("")
		if tx.Donation > 0 {
			don = tx.Donation
		}
		given, change := any(""), any("")
		if tx.Pay == "cash" {
			given, change = tx.Given, tx.Change
		}
		proof := ""
		if tx.Photo != "" {
			proof = "Photo " + tx.Photo + " (saved on the laptop)"
		}
		txRows = append(txRows, cellRow(time.Unix(int64(tx.T), 0).Format("2006-01-02 15:04:05"), tx.Event, tx.Dev, strings.Join(items, "; "), pieces, strings.Join(back, "; "), disc, don, tx.Total, tx.Pay, given, change, proof, strings.Join(left, "; "), tx.ID))
	}
	return map[string]any{
		"transactions": map[string]any{"header": []any{"time", "where", "tablet", "bought", "pieces", "swapped or returned", "discount", "donation", "total", "paid by", "cash given", "change given back", "card proof", "left afterwards", "sale id"}, "rows": txRows},
		"order":        map[string]any{"header": []any{"item", "location", "have now", "gone in last 30 days", "per week", "runs out in about (days)"}, "rows": orderRows},
		"sales":        map[string]any{"header": []any{"item", "last 7 days", "last 30 days", "all time", "money all time", "in stock", "last sold"}, "rows": salesRows},
		"slow":         map[string]any{"header": []any{"item", "in stock", "sold all time", "last sold"}, "rows": slowRows},
		"months":       map[string]any{"header": []any{"month", "pieces", "money"}, "rows": monthRows},
		"eventlist":    map[string]any{"header": []any{"date", "event", "tablets", "packed", "sold", "brought back", "cash", "card", "donations", "total", "best seller", "details"}, "rows": evRowsSum},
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
	shown := map[string]SheetRow{}
	if inv, ok := payload["inventory"].(map[string]any); ok {
		head, _ := inv["header"].([]any)
		rows, _ := inv["rows"].([][]any)
		n := len(head)
		for _, r := range rows {
			if len(r) == n {
				shown[fmt.Sprint(r[n-1])] = SheetRow{Qty: r[n-6].(int), Price: cellStr(r[n-3]), Loc: cellStr(r[n-2])}
			}
		}
	}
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
			Dirty bool   `json:"dirty"`
			Error string `json:"error"`
		}
		if json.Unmarshal(b, &res) != nil {
			perr = errors.New("Google answered with a page instead of the backup script. Check the web app address, and that it's deployed with access set to \"Anyone\"")
		} else if res.Dirty {
			// Someone edited the sheet since we last looked: bring those edits in first,
			// so this push doesn't write over them.
			return errSheetDirty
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
		sh.last = shown
		b, _ := json.Marshal(shown)
		os.WriteFile(filepath.Join(sh.dir, "sheet-last.json"), b, 0o600)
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
		url := sh.cfg.URL
		sh.mu.Unlock()
		if url == "" {
			continue
		}
		sh.run.Lock()
		sh.tick(st)
		sh.run.Unlock()
	}
}

// tick is one round of the loop: bring in sheet edits every 30 seconds, and push when due.
// Called with sh.run held.
func (sh *Sheet) tick(st *Store) {
	sh.mu.Lock()
	pushed, lastOK, lastTry := sh.pushedV, sh.lastOK, sh.lastTry
	sh.mu.Unlock()
	st.mu.Lock()
	v := st.version
	st.mu.Unlock()
	if v != sh.changedV {
		sh.changedV, sh.changeAt = v, time.Now()
	}
	pulledNow := false
	if time.Since(sh.lastPull) > pullEvery {
		sh.lastPull = time.Now()
		if n, err := sh.pull(st); err == nil && n > 0 {
			pulledNow = true
		}
	}
	due := (v != pushed && time.Since(sh.changeAt) > 10*time.Second) || time.Since(lastOK) > 10*time.Minute || pulledNow
	if due && time.Since(lastTry) > 30*time.Second || (due && v != pushed && time.Since(lastTry) > 10*time.Second) || pulledNow {
		sh.pushOrPullLocked(st)
	}
}

var errSheetDirty = errors.New("sheet has new edits")

// How often the laptop asks the sheet whether anyone edited it. The script answers in a
// fraction of a second when nothing changed, so this stays well inside Google's daily limits.
var pullEvery = 30 * time.Second

func cellStr(v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	default:
		return strings.TrimSpace(fmt.Sprint(x))
	}
}

// pushOrPull pushes; if the sheet has edits we haven't seen, it brings them in and pushes again.
// It waits for any push or pull already running, so two never overlap.
func (sh *Sheet) pushOrPull(st *Store) error {
	sh.run.Lock()
	defer sh.run.Unlock()
	return sh.pushOrPullLocked(st)
}

func (sh *Sheet) pushOrPullLocked(st *Store) error {
	err := sh.push(st)
	if err == errSheetDirty {
		sh.lastPull = time.Now()
		if _, perr := sh.pull(st); perr != nil {
			return perr
		}
		err = sh.push(st)
		if err == errSheetDirty {
			err = nil // edited again in the meantime; the next round picks it up
		}
	}
	return err
}

func parseQty(s string) (int, bool) {
	s = strings.ReplaceAll(strings.TrimSpace(s), ",", "")
	if s == "" {
		return 0, false
	}
	f, err := strconv.ParseFloat(s, 64)
	if err != nil || f < 0 || f > 1e6 {
		return 0, false
	}
	return int(math.Round(f)), true
}

func parsePrice(s string) (float64, bool) {
	s = strings.NewReplacer("$", "", ",", "", " ", "").Replace(s)
	if s == "" {
		return 0, false
	}
	f, err := strconv.ParseFloat(s, 64)
	if err != nil || f < 0 || f > 1e6 {
		return 0, false
	}
	return math.Round(f*100) / 100, true
}

func samePrice(a, b string) bool {
	x, okx := parsePrice(a)
	y, oky := parsePrice(b)
	return okx == oky && (!okx || math.Abs(x-y) < 0.005)
}

func randID() string {
	b := make([]byte, 9)
	rand.Read(b)
	return "s" + hex.EncodeToString(b)
}

// pull asks the sheet for edits people made in the Inventory tab and applies them:
// a changed qty adds or takes away the difference (so sales made in the meantime aren't lost),
// a changed price or location is saved on the item (on the design, for a size), and a new row
// with no id becomes a new item. Afterwards it tells the sheet which edits it has, so the sheet
// only forgets them once they're safely in Stock Deck. Call with sh.run held.
// Returns how many changes it made.
func (sh *Sheet) pull(st *Store) (int, error) {
	sh.mu.Lock()
	cfg, last := sh.cfg, sh.last
	sh.mu.Unlock()
	if cfg.URL == "" {
		return 0, nil
	}
	body, _ := json.Marshal(map[string]any{"key": cfg.Key, "action": "pull"})
	c := http.Client{Timeout: 60 * time.Second}
	r, err := c.Post(cfg.URL, "application/json", bytes.NewReader(body))
	if err != nil {
		return 0, err
	}
	b, _ := io.ReadAll(io.LimitReader(r.Body, 64<<20))
	r.Body.Close()
	var res struct {
		OK     bool       `json:"ok"`
		Dirty  bool       `json:"dirty"`
		Mark   string     `json:"mark"` // which edits these rows include (newer scripts)
		Header []string   `json:"header"`
		Rows   [][]string `json:"rows"`
		Error  string     `json:"error"`
	}
	if json.Unmarshal(b, &res) != nil {
		return 0, errors.New("the sheet's script didn't answer (is the newest script deployed?)")
	}
	if !res.OK && res.Error != "" {
		return 0, errors.New(res.Error)
	}
	if !res.Dirty || len(res.Header) == 0 {
		return 0, nil
	}
	col := map[string]int{}
	for i, h := range res.Header {
		col[strings.ToLower(strings.TrimSpace(h))] = i
	}
	qi, ok := col["qty"]
	if !ok {
		return 0, errors.New("the Inventory tab has no qty column")
	}
	get := func(row []string, name string) (string, bool) {
		i, ok := col[name]
		if !ok || i >= len(row) {
			return "", false
		}
		return strings.TrimSpace(row[i]), true
	}
	rowPath := func(row []string) []string {
		path := []string{}
		for i := 0; i < qi && i < len(row); i++ {
			if v := strings.TrimSpace(row[i]); v != "" {
				path = append(path, v)
			}
		}
		return path
	}
	ts := float64(time.Now().UnixMilli())
	ops := []json.RawMessage{}
	add := func(o map[string]any) {
		o["op_id"] = randID()
		o["ts"] = ts
		raw, _ := json.Marshal(o)
		ops = append(ops, raw)
	}
	seenNow := map[string]SheetRow{}
	st.mu.Lock()
	// A copied row carries the hidden id too. For each id, the row whose name still matches the
	// item is the original; every other row with that id is treated as a new row.
	orig := map[string]int{}
	for i, row := range res.Rows {
		id, _ := get(row, "id")
		if id == "" {
			continue
		}
		it := st.items[st.resolve(id)]
		j, have := orig[id]
		if !have {
			orig[id] = i
		} else if it != nil && key(rowPath(row)) == key(it.Path) && key(rowPath(res.Rows[j])) != key(it.Path) {
			orig[id] = i
		}
	}
	codes := map[string]bool{}
	for _, it := range st.items {
		if it.Barcode != "" {
			codes[it.Barcode] = true
		}
	}
	newPaths := map[string]bool{}
	for i, row := range res.Rows {
		id, _ := get(row, "id")
		if id != "" && orig[id] != i {
			id = "" // a copy of another row
		}
		if id != "" {
			rid := st.resolve(id)
			it := st.items[rid]
			prev, seen := last[id]
			if it == nil || !seen {
				continue // deleted in Stock Deck, or not something we wrote
			}
			qs, _ := get(row, "qty")
			pNow, _ := get(row, "price")
			lNow, _ := get(row, "location")
			now := SheetRow{Qty: prev.Qty, Price: pNow, Loc: lNow}
			if q, ok := parseQty(qs); ok {
				now.Qty = q
			}
			seenNow[id] = now
			if q, ok := parseQty(qs); ok && q != prev.Qty {
				add(map[string]any{"type": "delta", "id": rid, "n": q - prev.Qty, "loc": "center", "fix": true, "sheet": true})
			}
			target := attrTarget(it.Path)
			own := st.attrs[key(it.Path)] // a size's own price or spot, left over from 3.5
			sized := key(target) != key(it.Path)
			if p, ok := get(row, "price"); ok && !samePrice(p, prev.Price) {
				if v, ok := parsePrice(p); ok {
					add(map[string]any{"type": "attr", "path": target, "price": v})
				} else if p == "" {
					add(map[string]any{"type": "attr", "path": target, "price": nil})
				}
				if sized && own != nil && own.Price != nil {
					add(map[string]any{"type": "attr", "path": it.Path, "price": nil})
				}
			}
			if l, ok := get(row, "location"); ok && !strings.EqualFold(l, prev.Loc) {
				add(map[string]any{"type": "attr", "path": target, "loc": l})
				if sized && own != nil && own.Loc != "" {
					add(map[string]any{"type": "attr", "path": it.Path, "loc": ""})
				}
			}
			continue
		}
		// A row someone typed in: everything left of qty is the item's path. It's only
		// brought in once qty is filled, so a half-typed row isn't made into an item.
		if qs, _ := get(row, "qty"); qs == "" {
			continue
		}
		path := rowPath(row)
		if len(path) < 2 {
			continue
		}
		if _, exists := st.byPath[key(path)]; exists || newPaths[key(path)] {
			continue // already in Stock Deck; change its own row instead
		}
		newPaths[key(path)] = true
		nid := randID()
		bc, _ := get(row, "barcode")
		if codes[bc] {
			bc = "" // that barcode belongs to another item (the row was copied); this one gets its own
		}
		if bc != "" {
			codes[bc] = true
		}
		add(map[string]any{"type": "upsert", "id": nid, "path": path, "barcode": bc})
		qs, _ := get(row, "qty")
		if q, ok := parseQty(qs); ok && q > 0 {
			add(map[string]any{"type": "set", "id": nid, "n": q, "loc": "center"})
		}
		if p, ok := get(row, "price"); ok {
			if v, ok := parsePrice(p); ok {
				add(map[string]any{"type": "attr", "path": attrTarget(path), "price": v})
			}
		}
		if l, ok := get(row, "location"); ok && l != "" {
			add(map[string]any{"type": "attr", "path": attrTarget(path), "loc": l})
		}
	}
	st.mu.Unlock()
	if len(ops) > 0 {
		if _, err := st.sync(SyncReq{Device: "Google Sheet", Ops: ops}); err != nil {
			return 0, err
		}
	}
	// The sheet now shows these values and Stock Deck has them too. Remember that, so if the
	// push that follows is held back (someone edited again), the next pull only brings in new edits.
	sh.mu.Lock()
	merged := make(map[string]SheetRow, len(sh.last)+len(seenNow))
	for id, r := range sh.last {
		merged[id] = r
	}
	for id, r := range seenNow {
		merged[id] = r
	}
	sh.last = merged // a new map: never change one that something else may be reading
	lb, _ := json.Marshal(sh.last)
	os.WriteFile(filepath.Join(sh.dir, "sheet-last.json"), lb, 0o600)
	if len(ops) > 0 {
		sh.pulled += len(ops)
		sh.pulledAt = time.Now()
	}
	sh.mu.Unlock()
	// Now the sheet may forget these edits. If this message is lost, the edits stay marked,
	// the next push is held back, and the next pull finds nothing new to apply.
	if res.Mark != "" {
		ab, _ := json.Marshal(map[string]any{"key": cfg.Key, "action": "ack", "mark": res.Mark})
		if ar, err := c.Post(cfg.URL, "application/json", bytes.NewReader(ab)); err == nil {
			io.Copy(io.Discard, io.LimitReader(ar.Body, 1<<16))
			ar.Body.Close()
		}
	}
	if len(ops) > 0 {
		log.Printf("Google Sheet: brought in %d edits", len(ops))
	}
	return len(ops), nil
}

// ---------- path columns, laid out like the import template ----------
// category, subcategory, folder (folder 2, …), item, size. A path's last part goes in "size"
// when it looks like a size; the part before it is the item; everything above that fills
// category, subcategory and the folder columns from the left.

var sizeNames = func() map[string]bool {
	m := map[string]bool{}
	for _, n := range []string{"NB", "PREEMIE", "0-3M", "3M", "3-6M", "6M", "6-9M", "6-12M", "9M", "12M", "12-18M", "18M", "18-24M", "24M",
		"2T", "3T", "4T", "5T", "YXS", "YS", "YM", "YL", "YXL", "XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "XXXL", "4XL", "5XL", "OS", "ONE SIZE"} {
		m[n] = true
	}
	return m
}()
var (
	reSizeNum   = regexp.MustCompile(`^\d{1,2}(\.5)?$`)
	reSizeRange = regexp.MustCompile(`(?i)^\d{1,2}-\d{1,2}m?$`)
	reSizeT     = regexp.MustCompile(`(?i)^\d{1,2}T$`)
)

// isSizeName matches the tablet app's isSize (web/core.js).
func isSizeName(n string) bool {
	return sizeNames[strings.ToUpper(n)] || reSizeNum.MatchString(n) || reSizeRange.MatchString(n) || reSizeT.MatchString(n)
}

// splitPath returns the folders above the item, the item's name and its size ("" if none).
func splitPath(p []string) (pre []string, item, size string) {
	if len(p) >= 3 && isSizeName(p[len(p)-1]) {
		return p[:len(p)-2], p[len(p)-2], p[len(p)-1]
	}
	if len(p) == 0 {
		return nil, "", ""
	}
	return p[:len(p)-1], p[len(p)-1], ""
}

// attrTarget is where a price or spot is kept: on the design for a size (sizes share one price),
// on the item itself otherwise. The app and the import do the same.
func attrTarget(p []string) []string {
	if len(p) >= 3 && isSizeName(p[len(p)-1]) {
		return p[:len(p)-1]
	}
	return p
}

// folderCols is how many folder columns are needed (at least one, like the template).
func folderCols(list []*Item) int {
	n := 1
	for _, it := range list {
		pre, _, _ := splitPath(it.Path)
		if len(pre)-2 > n {
			n = len(pre) - 2
		}
	}
	return n
}

func pathHeader(folders int) []string {
	h := []string{"category", "subcategory", "folder"}
	for i := 2; i <= folders; i++ {
		h = append(h, fmt.Sprintf("folder %d", i))
	}
	return append(h, "item", "size")
}

func pathCells(p []string, folders int) []string {
	pre, item, size := splitPath(p)
	cells := make([]string, 2+folders)
	for i, v := range pre {
		if i < len(cells) {
			cells[i] = v
		} else { // deeper than the columns allow (can't happen: folderCols counts every item)
			cells[len(cells)-1] += " / " + v
		}
	}
	return append(cells, item, size)
}
