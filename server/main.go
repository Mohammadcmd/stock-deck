// Stock Deck - center laptop server.
// Build:  GOOS=windows GOARCH=amd64 go build -o StockDeck.exe
// Double-click StockDeck.exe: it serves the inventory app on port 8080 and opens the laptop screen.
// Data lives in a "StockDeck-data" folder next to the EXE. Nothing is installed on the computer.
package main

import (
	"bufio"
	"bytes"
	"compress/gzip"
	"embed"
	"encoding/base64"
	"encoding/csv"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed web
var webFS embed.FS

//go:embed apk
var apkFS embed.FS

//go:embed assets/StockDeck.ico
var iconICO []byte

const SEP = "\x1f"

type Item struct {
	ID      string   `json:"id"`
	Path    []string `json:"path"`
	Qty     int      `json:"qty"`
	Barcode string   `json:"barcode"`
}

type Kit struct {
	Loc     string         `json:"loc"`
	Name    string         `json:"name"`
	Event   string         `json:"event"`
	Active  bool           `json:"active"`
	Started float64        `json:"started"`
	Updated float64        `json:"updated"`
	EID     string         `json:"eid,omitempty"`
	Stock   map[string]int `json:"stock"`
}

type Device struct {
	Name     string  `json:"name"`
	LastSeen float64 `json:"last_seen"`
}

type Snapshot struct {
	Items    []*Item              `json:"items"`
	Aliases  map[string]string    `json:"aliases"`
	Kits     map[string]*Kit      `json:"kits"`
	Devices  map[string]*Device   `json:"devices"`
	Photos   map[string]string    `json:"photos"`
	Folders  map[string]bool      `json:"folders"`
	Attrs    map[string]*Attr     `json:"attrs"`
	Events   map[string]*EventDef `json:"events"`
	Tags     map[string]int       `json:"tags"`
	Settings map[string]string    `json:"settings"`
	Version  int                  `json:"version"`
	Applied  int                  `json:"applied"` // number of log lines included
}

type LogLine struct {
	OpID     string          `json:"op_id"`
	Device   string          `json:"device"`
	DeviceID string          `json:"device_id"`
	Ts       float64         `json:"ts"`
	Received float64         `json:"received"`
	Type     string          `json:"type"`
	Label    string          `json:"label"`
	Op       json.RawMessage `json:"op"`
}

type Store struct {
	mu       sync.Mutex
	dir      string
	items    map[string]*Item
	byPath   map[string]string
	aliases  map[string]string
	kits     map[string]*Kit
	devices  map[string]*Device
	photos   map[string]string // path key -> photo id
	folders  map[string]bool   // path key -> "items in here come in sizes"
	attrs    map[string]*Attr
	events   map[string]*EventDef
	tags     map[string]int
	settings map[string]string
	an       []AnRec
	txs      []Tx
	version  int
	applied  int
	seen     map[string]bool
	voided   map[string]bool
	history  []LogLine
	boot     string // changes each time the server starts
	cache    []byte // the last full reply, reused until something changes
	cacheVer int
}

func newStore(dir string) *Store {
	return &Store{dir: dir, items: map[string]*Item{}, byPath: map[string]string{}, aliases: map[string]string{},
		kits: map[string]*Kit{}, devices: map[string]*Device{}, photos: map[string]string{}, folders: map[string]bool{}, attrs: map[string]*Attr{}, events: map[string]*EventDef{}, tags: map[string]int{}, settings: map[string]string{}, seen: map[string]bool{}, voided: map[string]bool{}, boot: strconv.FormatInt(time.Now().UnixNano(), 36), cacheVer: -1}
}

func key(p []string) string   { return strings.Join(p, SEP) }
func label(p []string) string { return strings.Join(p, " › ") }
func now() float64            { return float64(time.Now().UnixNano()) / 1e9 }

// ---------- reading op fields ----------
type Op map[string]any

func (o Op) str(k string) string {
	if v, ok := o[k]; ok && v != nil {
		switch t := v.(type) {
		case string:
			return t
		case float64:
			return strconv.FormatFloat(t, 'f', -1, 64)
		case bool:
			return strconv.FormatBool(t)
		}
	}
	return ""
}
func (o Op) has(k string) bool { v, ok := o[k]; return ok && v != nil }
func (o Op) num(k string) int {
	switch t := o[k].(type) {
	case float64:
		return int(t)
	case string:
		n, _ := strconv.Atoi(strings.TrimSpace(t))
		return n
	}
	return 0
}
func (o Op) path(k string) []string {
	arr, _ := o[k].([]any)
	out := []string{}
	for _, v := range arr {
		s := strings.TrimSpace(fmt.Sprint(v))
		if s == "" {
			continue
		}
		if len([]rune(s)) > 120 {
			s = string([]rune(s)[:120])
		}
		out = append(out, s)
		if len(out) == 8 {
			break
		}
	}
	return out
}

func startsWith(p, pre []string) bool {
	if len(pre) > len(p) {
		return false
	}
	for i := range pre {
		if p[i] != pre[i] {
			return false
		}
	}
	return true
}

// ---------- applying changes (must match applyOp in web/app.js) ----------
func (s *Store) resolve(id string) string {
	seen := map[string]bool{}
	for !seen[id] {
		seen[id] = true
		t, ok := s.aliases[id]
		if !ok {
			return id
		}
		id = t
	}
	return id
}

func (s *Store) kit(loc string) *Kit {
	k := s.kits[loc]
	if k == nil {
		k = &Kit{Loc: loc, Stock: map[string]int{}}
		s.kits[loc] = k
	}
	if k.Stock == nil {
		k.Stock = map[string]int{}
	}
	return k
}

func (s *Store) add(loc, id string, n int, set bool, t float64) {
	it := s.items[id]
	if it == nil {
		return
	}
	if loc == "" || loc == "center" {
		if set {
			it.Qty = n
		} else {
			it.Qty += n
		}
		return
	}
	k := s.kit(loc)
	v := n
	if !set {
		v = k.Stock[id] + n
	}
	if v == 0 {
		delete(k.Stock, id)
	} else {
		k.Stock[id] = v
	}
	k.Updated = t
}

func (s *Store) merge(src *Item, dst string) {
	d := s.items[dst]
	d.Qty += src.Qty
	if src.Barcode != "" && d.Barcode == "" {
		d.Barcode = src.Barcode
	}
	for _, k := range s.kits {
		if n, ok := k.Stock[src.ID]; ok {
			delete(k.Stock, src.ID)
			if v := k.Stock[dst] + n; v != 0 {
				k.Stock[dst] = v
			} else {
				delete(k.Stock, dst)
			}
		}
	}
	sk, dk := key(src.Path), key(d.Path)
	s.mergeExtra(sk, dk, src.ID, dst)
	if p, ok := s.photos[sk]; ok {
		if _, has := s.photos[dk]; !has {
			s.photos[dk] = p
		}
		delete(s.photos, sk)
	}
	delete(s.byPath, sk)
	delete(s.items, src.ID)
	s.aliases[src.ID] = dst
}

func (s *Store) remove(id string) {
	it := s.items[id]
	if it == nil {
		return
	}
	delete(s.byPath, key(it.Path))
	delete(s.photos, key(it.Path))
	s.removeExtra(key(it.Path), id)
	delete(s.items, id)
	for _, k := range s.kits {
		delete(k.Stock, id)
	}
}

func underKey(k, pre string) bool { return k == pre || strings.HasPrefix(k, pre+SEP) }

// movePhoto moves a photo when an item is renamed (keeps any photo already at the new name).
func (s *Store) movePhoto(from, to string) {
	if p, ok := s.photos[from]; ok && from != to {
		if _, has := s.photos[to]; !has {
			s.photos[to] = p
		}
		delete(s.photos, from)
	}
}

func (s *Store) itemLabel(id string) string {
	if it := s.items[id]; it != nil {
		return label(it.Path)
	}
	return "(deleted item)"
}

func (s *Store) locName(loc string) string {
	if loc == "" || loc == "center" {
		return "center"
	}
	if k := s.kits[loc]; k != nil && (k.Event != "" || k.Name != "") {
		if k.Event != "" {
			return k.Event
		}
		return k.Name
	}
	return loc
}

func (s *Store) apply(o Op, t float64) (string, error) {
	switch o.str("type") {
	case "upsert":
		p := o.path("path")
		if len(p) == 0 {
			return "", errors.New("empty path")
		}
		k := key(p)
		id := s.resolve(o.str("id"))
		if id == "" {
			return "", errors.New("no id")
		}
		cur := s.items[id]
		other, hasOther := s.byPath[k]
		bc := o.str("barcode")
		if cur != nil {
			if hasOther && other != id {
				s.merge(cur, other)
				if bc != "" {
					s.items[other].Barcode = bc
				}
			} else {
				delete(s.byPath, key(cur.Path))
				s.movePhoto(key(cur.Path), k)
				s.moveKey(key(cur.Path), k)
				cur.Path = p
				s.byPath[k] = id
				if o.has("barcode") {
					cur.Barcode = bc
				}
			}
		} else if hasOther {
			s.aliases[id] = other
			if bc != "" {
				s.items[other].Barcode = bc
			}
		} else {
			s.items[id] = &Item{ID: id, Path: p, Barcode: bc}
			s.byPath[k] = id
		}
		return label(p), nil
	case "delta", "set":
		id := s.resolve(o.str("id"))
		s.add(o.str("loc"), id, o.num("n"), o.str("type") == "set", t)
		if loc := o.str("loc"); (loc == "" || loc == "center") && (o.str("type") == "set" || o.num("n") > 0) && !strings.HasPrefix(o.str("op_id"), "pacc-") {
			s.counted(id)
		}
		l := s.itemLabel(id)
		if loc := o.str("loc"); loc != "" && loc != "center" {
			l += "  @ " + s.locName(loc)
		}
		return l, nil
	case "move":
		id := s.resolve(o.str("id"))
		if s.items[id] == nil {
			return "(deleted item)", nil
		}
		n := o.num("n")
		s.add(o.str("from"), id, -n, false, t)
		s.add(o.str("to"), id, n, false, t)
		return fmt.Sprintf("%s  (%s → %s)", s.itemLabel(id), s.locName(o.str("from")), s.locName(o.str("to"))), nil
	case "kit_info":
		loc := o.str("loc")
		if loc == "" || loc == "center" {
			return "", errors.New("bad loc")
		}
		k := s.kit(loc)
		if o.has("name") {
			k.Name = o.str("name")
		}
		if o.has("event") {
			k.Event = o.str("event")
		}
		if v, ok := o["active"].(bool); ok {
			k.Active = v
		}
		if o.has("eid") {
			k.EID = o.str("eid")
		}
		if o.has("started") {
			k.Started = float64(o.num("started")) / 1000
		}
		k.Updated = t
		if k.Active {
			return "Event started: " + k.Event, nil
		}
		return "Event ended: " + k.Event, nil
	case "delete":
		id := s.resolve(o.str("id"))
		l := s.itemLabel(id)
		s.remove(id)
		return l, nil
	case "rename_prefix":
		from, to := o.path("from"), o.path("to")
		if len(from) == 0 || len(to) == 0 {
			return "", errors.New("empty path")
		}
		ids := make([]string, 0)
		for id, it := range s.items {
			if startsWith(it.Path, from) {
				ids = append(ids, id)
			}
		}
		sort.Strings(ids)
		for _, id := range ids {
			it := s.items[id]
			if it == nil {
				continue
			}
			np := append(append([]string{}, to...), it.Path[len(from):]...)
			nk := key(np)
			if other, ok := s.byPath[nk]; ok && other != id {
				s.merge(it, other)
			} else {
				delete(s.byPath, key(it.Path))
				it.Path = np
				s.byPath[nk] = id
			}
		}
		fk, tk := key(from), key(to)
		s.renameExtra(fk, tk)
		for pk, ph := range s.photos {
			if underKey(pk, fk) {
				nk := tk + pk[len(fk):]
				if _, has := s.photos[nk]; !has {
					s.photos[nk] = ph
				}
				delete(s.photos, pk)
			}
		}
		for pk, v := range s.folders {
			if underKey(pk, fk) {
				nk := tk + pk[len(fk):]
				if _, has := s.folders[nk]; !has {
					s.folders[nk] = v
				}
				delete(s.folders, pk)
			}
		}
		return label(from) + " → " + label(to), nil
	case "delete_prefix":
		p := o.path("path")
		if len(p) == 0 {
			return "", errors.New("empty path")
		}
		for id, it := range s.items {
			if startsWith(it.Path, p) {
				s.remove(id)
			}
		}
		for pk := range s.photos {
			if underKey(pk, key(p)) {
				delete(s.photos, pk)
			}
		}
		for pk := range s.folders {
			if underKey(pk, key(p)) {
				delete(s.folders, pk)
			}
		}
		s.deletePrefixExtra(key(p))
		return label(p), nil
	case "folder":
		p := o.path("path")
		if len(p) == 0 {
			return "", errors.New("empty path")
		}
		if v, ok := o["sizes"].(bool); ok {
			s.folders[key(p)] = v
			if v {
				return label(p) + ": items have sizes", nil
			}
			return label(p) + ": items have no sizes", nil
		}
		delete(s.folders, key(p))
		return label(p), nil
	case "photo":
		p := o.path("path")
		if len(p) == 0 {
			return "", errors.New("empty path")
		}
		if ph := o.str("photo"); ph != "" {
			s.photos[key(p)] = ph
			return "Photo for " + label(p), nil
		}
		delete(s.photos, key(p))
		return "Removed photo of " + label(p), nil
	}
	return s.applyExtra(o, t)
}

// ---------- persistence ----------
// ops.jsonl is the full record of every change (the source of truth).
// state.json is a quick-start copy; on startup any log lines after it are replayed.
func (s *Store) logPath() string   { return filepath.Join(s.dir, "ops.jsonl") }
func (s *Store) statePath() string { return filepath.Join(s.dir, "state.json") }

func (s *Store) snapshot() Snapshot {
	items := make([]*Item, 0, len(s.items))
	for _, it := range s.items {
		items = append(items, it)
	}
	return Snapshot{Items: items, Aliases: s.aliases, Kits: s.kits, Devices: s.devices, Photos: s.photos, Folders: s.folders, Attrs: s.attrs, Events: s.events, Tags: s.tags, Settings: s.settings, Version: s.version, Applied: s.applied}
}

func (s *Store) load() error {
	if err := os.MkdirAll(s.dir, 0o755); err != nil {
		return err
	}
	if b, err := os.ReadFile(s.statePath()); err == nil {
		var sn Snapshot
		if json.Unmarshal(b, &sn) == nil {
			for _, it := range sn.Items {
				s.items[it.ID] = it
				s.byPath[key(it.Path)] = it.ID
			}
			if sn.Aliases != nil {
				s.aliases = sn.Aliases
			}
			if sn.Kits != nil {
				s.kits = sn.Kits
			}
			if sn.Devices != nil {
				s.devices = sn.Devices
			}
			if sn.Photos != nil {
				s.photos = sn.Photos
			}
			if sn.Folders != nil {
				s.folders = sn.Folders
			}
			s.attrs, s.events, s.tags, s.settings = sn.Attrs, sn.Events, sn.Tags, sn.Settings
			s.initExtra()
			s.version, s.applied = sn.Version, sn.Applied
		}
	}
	f, err := os.Open(s.logPath())
	if errors.Is(err, os.ErrNotExist) {
		return nil
	} else if err != nil {
		return err
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 1<<20), 16<<20)
	n, replayed := 0, 0
	for sc.Scan() {
		var l LogLine
		if json.Unmarshal(sc.Bytes(), &l) != nil {
			continue
		}
		n++
		s.seen[l.OpID] = true
		s.record(l.Op, l.Received, l.Device)
		s.history = append(s.history, l)
		if n > s.applied { // not in the snapshot yet: apply it now
			var o Op
			if json.Unmarshal(l.Op, &o) == nil {
				s.apply(o, l.Received)
			}
			replayed++
		}
	}
	if len(s.history) > 3000 {
		s.history = append([]LogLine{}, s.history[len(s.history)-3000:]...)
	}
	if replayed > 0 {
		s.applied = n
		s.version++
		s.saveState()
	}
	return sc.Err()
}

func (s *Store) saveState() error {
	b, err := json.Marshal(s.snapshot())
	if err != nil {
		return err
	}
	return writeFileSafely(s.statePath(), b)
}

func (s *Store) appendLog(lines []LogLine) error {
	f, err := os.OpenFile(s.logPath(), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	w := bufio.NewWriter(f)
	for _, l := range lines {
		b, _ := json.Marshal(l)
		w.Write(b)
		w.WriteByte('\n')
	}
	if err := w.Flush(); err != nil {
		f.Close()
		return err
	}
	f.Sync()
	return f.Close()
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}

func (s *Store) backupLoop() {
	for {
		s.mu.Lock()
		day := time.Now().Format("2006-01-02")
		bdir := filepath.Join(s.dir, "backups", day)
		if _, err := os.Stat(bdir); errors.Is(err, os.ErrNotExist) {
			os.MkdirAll(bdir, 0o755)
			copyFile(s.statePath(), filepath.Join(bdir, "state.json"))
			copyFile(s.logPath(), filepath.Join(bdir, "ops.jsonl"))
			entries, _ := os.ReadDir(filepath.Join(s.dir, "backups"))
			if len(entries) > 30 {
				for _, e := range entries[:len(entries)-30] {
					os.RemoveAll(filepath.Join(s.dir, "backups", e.Name()))
				}
			}
		}
		s.mu.Unlock()
		time.Sleep(time.Hour)
	}
}

// ---------- API ----------
type SyncReq struct {
	Device   string            `json:"device"`
	DeviceID string            `json:"device_id"`
	Ops      []json.RawMessage `json:"ops"`
	Have     string            `json:"have"` // "boot:version" the tablet already has
}

// stateBody is everything a tablet needs, as JSON. It is built once per version and
// reused, so tablets checking in every few seconds cost almost nothing. Call with s.mu held.
func (s *Store) stateBody() []byte {
	if s.cache == nil || s.cacheVer != s.version {
		sn := s.snapshot()
		b, _ := json.Marshal(map[string]any{"items": sn.Items, "aliases": sn.Aliases, "kits": sn.Kits, "photos": sn.Photos, "folders": sn.Folders, "attrs": sn.Attrs, "events": sn.Events, "tags": sn.Tags, "settings": sn.Settings,
			"version": sn.Version, "boot": s.boot, "build": buildNum(), "apk_build": buildNum()})
		s.cache, s.cacheVer = b, s.version
	}
	return s.cache
}

// reply joins the per-request fields (acked, server_time, devices) to the cached state.
// It returns finished bytes, so nothing is read from the store after the lock is let go.
func (s *Store) reply(extra map[string]any) []byte {
	extra["server_time"] = now()
	extra["devices"] = s.devices
	head, _ := json.Marshal(extra)
	body := s.stateBody()
	out := make([]byte, 0, len(head)+len(body)+1)
	out = append(out, head[:len(head)-1]...)
	out = append(out, ',')
	return append(out, body[1:]...)
}

func (s *Store) have() string { return s.boot + ":" + strconv.Itoa(s.version) }

func (s *Store) sync(req SyncReq) ([]byte, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	t := now()
	acked := []string{}
	lines := []LogLine{}
	if req.DeviceID != "" {
		d := s.devices[req.DeviceID]
		if d == nil {
			d = &Device{}
			s.devices[req.DeviceID] = d
		}
		if req.Device != "" {
			d.Name = req.Device
		}
		d.LastSeen = t
	}
	for i, raw := range req.Ops {
		if i >= 2000 {
			break
		}
		var o Op
		if json.Unmarshal(raw, &o) != nil {
			continue
		}
		id := o.str("op_id")
		if id == "" {
			continue
		}
		if s.seen[id] {
			acked = append(acked, id) // a retry of something already saved
			continue
		}
		lbl, err := s.apply(o, t)
		if err != nil {
			lbl = "(skipped: " + err.Error() + ")"
		}
		ts, _ := o["ts"].(float64)
		lines = append(lines, LogLine{OpID: id, Device: req.Device, DeviceID: req.DeviceID, Ts: ts / 1000, Received: t,
			Type: o.str("type"), Label: lbl, Op: raw})
		s.seen[id] = true
		s.record(raw, t, req.Device)
		acked = append(acked, id)
	}
	if len(lines) > 0 {
		if err := s.appendLog(lines); err != nil {
			return nil, fmt.Errorf("could not save changes: %w", err)
		}
		s.applied += len(lines)
		s.version++
		s.history = append(s.history, lines...)
		if len(s.history) > 4000 {
			s.history = append([]LogLine{}, s.history[len(s.history)-3000:]...)
		}
	}
	if len(lines) > 0 {
		if err := s.saveState(); err != nil {
			return nil, err
		}
	}
	if len(lines) == 0 && len(acked) == 0 && req.Have != "" && req.Have == s.have() {
		// The tablet already has everything: a short "nothing new" instead of the whole inventory.
		b, _ := json.Marshal(map[string]any{"same": true, "acked": acked, "version": s.version, "boot": s.boot,
			"server_time": now(), "build": buildNum(), "apk_build": buildNum()})
		return b, nil
	}
	return s.reply(map[string]any{"acked": acked}), nil
}

func (s *Store) exportCSV(w io.Writer) {
	s.mu.Lock()
	defer s.mu.Unlock()
	list := make([]*Item, 0, len(s.items))
	for _, it := range s.items {
		list = append(list, it)
	}
	sort.Slice(list, func(i, j int) bool {
		return strings.ToLower(label(list[i].Path)) < strings.ToLower(label(list[j].Path))
	})
	cw := csv.NewWriter(w)
	folders := folderCols(list)
	cw.Write(append(pathHeader(folders), "qty", "price", "location", "at_events", "barcode"))
	for _, it := range list {
		row := pathCells(it.Path, folders)
		away := 0
		for _, k := range s.kits {
			away += k.Stock[it.ID]
		}
		price := ""
		if p, ok := s.priceOf(it.Path); ok {
			price = strconv.FormatFloat(p, 'f', -1, 64)
		}
		cw.Write(append(row, strconv.Itoa(it.Qty), price, s.locOf(it.Path), strconv.Itoa(away), it.Barcode))
	}
	cw.Flush()
}

func lanIPs() []string {
	var out []string
	ifs, _ := net.Interfaces()
	for _, in := range ifs {
		if in.Flags&net.FlagUp == 0 || in.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, _ := in.Addrs()
		for _, a := range addrs {
			ipn, ok := a.(*net.IPNet)
			if !ok || ipn.IP.To4() == nil {
				continue
			}
			ip := ipn.IP.To4()
			if ip[0] == 169 && ip[1] == 254 {
				continue
			}
			out = append(out, ip.String())
		}
	}
	sort.Slice(out, func(i, j int) bool { // home/office networks first
		pi, pj := strings.HasPrefix(out[i], "192.168."), strings.HasPrefix(out[j], "192.168.")
		if pi != pj {
			return pi
		}
		return out[i] < out[j]
	})
	return out
}

// writeBytes sends JSON, squeezed with gzip when it is big and the tablet can take it.
func writeBytes(w http.ResponseWriter, r *http.Request, code int, b []byte) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if len(b) > 2048 && strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		var buf bytes.Buffer
		zw, _ := gzip.NewWriterLevel(&buf, gzip.BestSpeed)
		zw.Write(b)
		zw.Close()
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Set("Vary", "Accept-Encoding")
		w.WriteHeader(code)
		w.Write(buf.Bytes())
		return
	}
	w.WriteHeader(code)
	w.Write(b)
}

// writeFileSafely never leaves a half-written file behind, even if the power goes out.
func writeFileSafely(path string, b []byte) error {
	tmp := path + ".tmp"
	f, err := os.Create(tmp)
	if err != nil {
		return err
	}
	if _, err := f.Write(b); err != nil {
		f.Close()
		os.Remove(tmp)
		return err
	}
	f.Sync()
	if err := f.Close(); err != nil {
		os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, path)
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

func cors(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		w.Header().Set("Access-Control-Allow-Private-Network", "true")
		w.Header().Set("Cache-Control", "no-cache")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		h.ServeHTTP(w, r)
	})
}

func exeDir() string {
	if p, err := os.Executable(); err == nil {
		if rp, err := filepath.EvalSymlinks(p); err == nil {
			p = rp
		}
		d := filepath.Dir(p)
		if !strings.Contains(d, "go-build") { // not `go run`
			return d
		}
	}
	d, _ := os.Getwd()
	return d
}

func fail(msg string) {
	log.Println("ERROR:", msg)
	showMessage("Stock Deck", msg, true)
	os.Exit(1)
}

// Laptop settings kept next to the data (start with Windows, first-run setup done).
type LaptopSettings struct {
	Autostart bool `json:"autostart"`
	SetupDone bool `json:"setup_done"`
}

func loadLaptop(dir string) LaptopSettings {
	ls := LaptopSettings{Autostart: true}
	if b, err := os.ReadFile(filepath.Join(dir, "laptop.json")); err == nil {
		json.Unmarshal(b, &ls)
	}
	return ls
}
func saveLaptop(dir string, ls LaptopSettings) {
	b, _ := json.MarshalIndent(ls, "", "  ")
	os.WriteFile(filepath.Join(dir, "laptop.json"), b, 0o644)
}

func alreadyRunning(port int) bool {
	c := http.Client{Timeout: 1500 * time.Millisecond}
	r, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/api/ping", port))
	if err != nil {
		return false
	}
	defer r.Body.Close()
	var j map[string]any
	json.NewDecoder(r.Body).Decode(&j)
	return j["app"] == "stockdeck"
}

func fromThisComputer(r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return false
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

func main() {
	port := flag.Int("port", 8080, "port to listen on")
	dataDir := flag.String("data", "", "folder for the inventory data (default: StockDeck-data next to the program)")
	noBrowser := flag.Bool("no-browser", false, "don't open the laptop screen automatically")
	background := flag.Bool("background", false, "run without opening a window (used when Windows starts)")
	afterUpdate := flag.Bool("after-update", false, "started by the updater; wait for the old copy to stop")
	makeLinks := flag.String("make-shortcuts", "", "make the Desktop and Start menu shortcuts (with this icon file), then exit")
	flag.Parse()
	if *makeLinks != "" {
		// Run as its own short-lived copy (see shortcutsSafely), so a problem here can't stop Stock Deck.
		exe, _ := os.Executable()
		if err := makeShortcuts(exe, *makeLinks); err != nil {
			os.Exit(1)
		}
		os.Exit(0)
	}
	if *dataDir == "" {
		*dataDir = filepath.Join(exeDir(), "StockDeck-data")
	}
	appURL := fmt.Sprintf("http://localhost:%d/?desk=1", *port)
	openWindow := !*noBrowser && !*background

	if *afterUpdate {
		waitForPortFree(*port)
	}
	// Already running (e.g. started with Windows)? Just open the window.
	if alreadyRunning(*port) {
		if openWindow {
			openAppWindow(appURL)
		}
		return
	}
	if err := os.MkdirAll(*dataDir, 0o755); err != nil {
		fail("Stock Deck can't create its data folder:\n" + *dataDir + "\n\n" + err.Error() + "\n\nMove StockDeck.exe into a folder you can write to, like Documents\\StockDeck.")
	}
	if lf, err := os.OpenFile(filepath.Join(*dataDir, "stockdeck.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644); err == nil {
		if isWindows {
			log.SetOutput(lf)
		} else {
			log.SetOutput(io.MultiWriter(os.Stdout, lf))
		}
	}
	log.SetFlags(log.LstdFlags)

	st := newStore(*dataDir)
	if err := st.load(); err != nil {
		fail("could not read the inventory data in " + *dataDir + ": " + err.Error())
	}
	go st.backupLoop()
	upd := newUpdater(*dataDir, os.Args[1:])
	go upd.loop(st)

	mux := http.NewServeMux()
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]any{"ok": true, "app": "stockdeck"})
	})
	mux.HandleFunc("/api/info", func(w http.ResponseWriter, r *http.Request) {
		_, err := fs.Stat(apkFS, "apk/StockDeck.apk")
		writeJSON(w, 200, map[string]any{"ips": lanIPs(), "port": *port, "apk": err == nil})
	})
	mux.HandleFunc("/api/state", func(w http.ResponseWriter, r *http.Request) {
		st.mu.Lock()
		b := st.reply(map[string]any{})
		st.mu.Unlock()
		writeBytes(w, r, 200, b)
	})
	mux.HandleFunc("/api/sync", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeJSON(w, 405, map[string]string{"error": "POST only"})
			return
		}
		var req SyncReq
		if err := json.NewDecoder(io.LimitReader(r.Body, 50<<20)).Decode(&req); err != nil {
			writeJSON(w, 400, map[string]string{"error": err.Error()})
			return
		}
		out, err := st.sync(req)
		if err != nil {
			writeJSON(w, 500, map[string]string{"error": err.Error()})
			return
		}
		writeBytes(w, r, 200, out)
	})
	mux.HandleFunc("/api/report", func(w http.ResponseWriter, r *http.Request) {
		st.mu.Lock()
		out, _ := json.Marshal(st.report()) // turned into bytes while nothing can change it
		st.mu.Unlock()
		writeBytes(w, r, 200, out)
	})
	mux.HandleFunc("/api/history", func(w http.ResponseWriter, r *http.Request) {
		limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
		if limit <= 0 || limit > 3000 {
			limit = 300
		}
		st.mu.Lock()
		h := st.history
		out := make([]LogLine, 0, limit)
		for i := len(h) - 1; i >= 0 && len(out) < limit; i-- {
			out = append(out, h[i])
		}
		st.mu.Unlock()
		writeJSON(w, 200, out)
	})
	mux.HandleFunc("/api/export.csv", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/csv; charset=utf-8")
		w.Header().Set("Content-Disposition", `attachment; filename="inventory-`+time.Now().Format("2006-01-02")+`.csv"`)
		st.exportCSV(w)
	})
	photoDir := filepath.Join(*dataDir, "photos")
	os.MkdirAll(photoDir, 0o755)
	validID := regexp.MustCompile(`^[A-Za-z0-9_-]{4,64}$`)
	mux.HandleFunc("/api/photo", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeJSON(w, 405, map[string]string{"error": "POST only"})
			return
		}
		var req struct{ ID, Data string }
		if err := json.NewDecoder(io.LimitReader(r.Body, 8<<20)).Decode(&req); err != nil || !validID.MatchString(req.ID) {
			writeJSON(w, 400, map[string]string{"error": "bad photo"})
			return
		}
		i := strings.Index(req.Data, ";base64,")
		if !strings.HasPrefix(req.Data, "data:image/") || i < 0 {
			writeJSON(w, 400, map[string]string{"error": "not an image"})
			return
		}
		b, err := base64.StdEncoding.DecodeString(req.Data[i+8:])
		if err != nil || len(b) < 100 {
			writeJSON(w, 400, map[string]string{"error": "bad image data"})
			return
		}
		if err := writeFileSafely(filepath.Join(photoDir, req.ID+".jpg"), b); err != nil {
			writeJSON(w, 500, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true})
	})
	mux.HandleFunc("/api/photo/", func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(r.URL.Path, "/api/photo/")
		raw := strings.HasSuffix(name, ".jpg")
		id := strings.TrimSuffix(name, ".jpg")
		if !validID.MatchString(id) {
			http.NotFound(w, r)
			return
		}
		b, err := os.ReadFile(filepath.Join(photoDir, id+".jpg"))
		if err != nil {
			writeJSON(w, 404, map[string]string{"error": "no such photo"})
			return
		}
		if raw {
			w.Header().Set("Content-Type", "image/jpeg")
			w.Header().Set("Cache-Control", "max-age=31536000, immutable")
			w.Write(b)
			return
		}
		writeJSON(w, 200, map[string]string{"data": "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(b)})
	})
	serveApk := func(w http.ResponseWriter, r *http.Request) {
		b, err := apkFS.ReadFile("apk/StockDeck.apk")
		if err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/vnd.android.package-archive")
		w.Header().Set("Content-Disposition", `attachment; filename="StockDeck.apk"`)
		w.Write(b)
	}
	mux.HandleFunc("/apk", serveApk)
	mux.HandleFunc("/StockDeck.apk", serveApk)
	sub, _ := fs.Sub(webFS, "web")
	mux.Handle("/", http.FileServer(http.FS(sub)))

	// This laptop's own settings (only from this computer, not from tablets)
	exe, _ := os.Executable()
	icoPath := filepath.Join(*dataDir, "StockDeck.ico")
	os.WriteFile(icoPath, iconICO, 0o644)
	laptop := loadLaptop(*dataDir)
	if isWindows {
		setAutostart(laptop.Autostart, exe) // also fixes the path if the EXE was moved
		if !laptop.SetupDone {
			if err := shortcutsSafely(exe, icoPath); err != nil {
				log.Println("shortcuts:", err)
			}
			laptop.SetupDone = true
			saveLaptop(*dataDir, laptop)
		}
	}
	mux.HandleFunc("/api/laptop", func(w http.ResponseWriter, r *http.Request) {
		if !fromThisComputer(r) {
			writeJSON(w, 403, map[string]string{"error": "only on the center laptop"})
			return
		}
		if r.Method == http.MethodPost {
			var req struct {
				Autostart *bool `json:"autostart"`
				Shortcuts bool  `json:"shortcuts"`
			}
			json.NewDecoder(r.Body).Decode(&req)
			if req.Autostart != nil {
				laptop.Autostart = *req.Autostart
				if err := setAutostart(laptop.Autostart, exe); err != nil {
					writeJSON(w, 500, map[string]string{"error": err.Error()})
					return
				}
				saveLaptop(*dataDir, laptop)
			}
			if req.Shortcuts {
				if err := shortcutsSafely(exe, icoPath); err != nil {
					writeJSON(w, 500, map[string]string{"error": err.Error()})
					return
				}
			}
		}
		writeJSON(w, 200, map[string]any{"windows": isWindows, "autostart": laptop.Autostart, "data": *dataDir, "exe": exe})
	})
	sheet := newSheet(*dataDir)
	go sheet.loop(st)
	mux.HandleFunc("/api/sheet", func(w http.ResponseWriter, r *http.Request) {
		if !fromThisComputer(r) {
			writeJSON(w, 403, map[string]string{"error": "only on the center laptop"})
			return
		}
		if r.Method == http.MethodPost {
			var req struct {
				URL  *string `json:"url"`
				Test bool    `json:"test"`
			}
			json.NewDecoder(r.Body).Decode(&req)
			if req.URL != nil {
				if err := sheet.setURL(*req.URL); err != nil {
					writeJSON(w, 400, map[string]string{"error": err.Error()})
					return
				}
			}
			if req.Test || (req.URL != nil && *req.URL != "") {
				if err := sheet.pushOrPull(st); err != nil {
					out := sheet.status()
					out["error"] = err.Error()
					writeJSON(w, 200, out)
					return
				}
			}
		}
		writeJSON(w, 200, sheet.status())
	})
	mux.HandleFunc("/api/update", func(w http.ResponseWriter, r *http.Request) {
		if !fromThisComputer(r) {
			writeJSON(w, 403, map[string]string{"error": "only on the center laptop"})
			return
		}
		if r.Method == http.MethodPost {
			var req struct {
				Auto    *bool `json:"auto"`
				Check   bool  `json:"check"`
				Install bool  `json:"install"`
			}
			json.NewDecoder(r.Body).Decode(&req)
			if req.Auto != nil {
				upd.setAuto(*req.Auto)
			}
			if req.Check || req.Install {
				rv, err := upd.check()
				if err == nil && req.Install && rv.Build > buildNum() {
					go upd.install(rv)
				}
			}
		}
		writeJSON(w, 200, upd.status())
	})
	mux.HandleFunc("/api/quit", func(w http.ResponseWriter, r *http.Request) {
		if !fromThisComputer(r) || r.Method != http.MethodPost {
			writeJSON(w, 403, map[string]string{"error": "only on the center laptop"})
			return
		}
		writeJSON(w, 200, map[string]bool{"ok": true})
		log.Println("Stopped from Settings")
		go func() { time.Sleep(400 * time.Millisecond); os.Exit(0) }()
	})

	ln, err := net.Listen("tcp", fmt.Sprintf(":%d", *port))
	if err != nil {
		fail(fmt.Sprintf("Stock Deck can't start because port %d is being used by another program.", *port))
	}
	upd.listener = ln
	ips := lanIPs()
	log.Printf("Stock Deck build %s running on port %d. Tablets connect to: %v. Data: %s", appBuild, *port, ips, *dataDir)
	if !isWindows {
		fmt.Printf("\n  Stock Deck is running.\n  Tablets connect to: %s\n  Laptop screen: %s\n\n", strings.Join(ips, ", "), appURL)
	}
	if openWindow {
		go func() { time.Sleep(500 * time.Millisecond); openAppWindow(appURL) }()
	}
	srv := &http.Server{Handler: cors(mux), ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 2 * time.Minute, WriteTimeout: 5 * time.Minute, IdleTimeout: 90 * time.Second}
	if err := srv.Serve(ln); err != nil {
		if upd.Restarting() {
			select {} // the updater exits this copy once the new one is starting
		}
		fail(err.Error())
	}
}

// shortcutsSafely makes the Desktop and Start menu shortcuts in a separate, short-lived copy of
// Stock Deck. If anything goes wrong there, Stock Deck itself keeps running.
func shortcutsSafely(exe, icon string) error {
	if !isWindows {
		return makeShortcuts(exe, icon)
	}
	cmd := exec.Command(exe, "--make-shortcuts", icon)
	hideWindow(cmd)
	if err := cmd.Start(); err != nil {
		return err
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	select {
	case err := <-done:
		if err != nil {
			return errors.New("couldn't make the Desktop and Start menu shortcuts")
		}
		return nil
	case <-time.After(30 * time.Second):
		cmd.Process.Kill()
		return errors.New("making the shortcuts took too long")
	}
}
