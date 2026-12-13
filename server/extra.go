package main

// Prices, locations, planned events, the sticker queue, the tablet PIN,
// and the numbers worked out from the change log (sales, order more, event results).

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"
)

type Attr struct {
	Price     *float64 `json:"price,omitempty"`
	Loc       string   `json:"loc,omitempty"`
	Deal      *Deal    `json:"deal,omitempty"`      // "buy 2 for $15"
	Retired   bool     `json:"retired,omitempty"`   // an old design: hidden from volunteers while none are in stock
	NeedCount bool     `json:"needcount,omitempty"` // nobody knows how many; cleared when it's counted
	Note      string   `json:"note,omitempty"`
	Reorder   *int     `json:"reorder,omitempty"` // order more when the center has this many or fewer
	Vendor    string   `json:"vendor,omitempty"`  // who it's ordered from (name from the vendors list)
}

type Deal struct {
	N     int     `json:"n"`
	Price float64 `json:"price"`
}

func (a *Attr) empty() bool {
	return a.Price == nil && a.Loc == "" && a.Deal == nil && !a.Retired && !a.NeedCount && a.Note == "" && a.Reorder == nil && a.Vendor == ""
}

// counted clears "needs a count" on an item and the folders above it once someone counts or adds stock.
func (s *Store) counted(id string) {
	it := s.items[id]
	if it == nil {
		return
	}
	for i := len(it.Path); i > 0; i-- {
		k := key(it.Path[:i])
		if a := s.attrs[k]; a != nil && a.NeedCount {
			a.NeedCount = false
			if a.empty() {
				delete(s.attrs, k)
			}
		}
	}
}

type EventDef struct {
	ID      string  `json:"id"`
	Name    string  `json:"name"`
	Date    string  `json:"date"` // YYYY-MM-DD
	Notes   string  `json:"notes,omitempty"`
	Deleted bool    `json:"deleted,omitempty"`
	Created float64 `json:"created,omitempty"` // when it was made, to keep the sheet in order
	Start   float64 `json:"start,omitempty"`   // ms; set to "now" by quick setup, or planned on the laptop
	End     float64 `json:"end,omitempty"`     // ms; recorded when the event is finished
}

// One line of movement history used for reports.
type AnRec struct {
	T     float64
	ID    string
	Kind  byte // o = went out (sold / taken out), u = sale undone, p = packed for event, r = returned from event
	N     int
	Price float64
	Has   bool
	Pay   string
	EID   string
	Dev   string
	AtEv  bool
}

func (s *Store) initExtra() {
	if s.attrs == nil {
		s.attrs = map[string]*Attr{}
	}
	if s.events == nil {
		s.events = map[string]*EventDef{}
	}
	if s.tags == nil {
		s.tags = map[string]int{}
	}
	if s.settings == nil {
		s.settings = map[string]string{}
	}
}

func (s *Store) moveKey(from, to string) {
	if from == to {
		return
	}
	if a, ok := s.attrs[from]; ok {
		if b, has := s.attrs[to]; !has {
			s.attrs[to] = a
		} else {
			if b.Price == nil {
				b.Price = a.Price
			}
			if b.Loc == "" {
				b.Loc = a.Loc
			}
		}
		delete(s.attrs, from)
	}
}

func (s *Store) mergeExtra(srcKey, dstKey, srcID, dstID string) {
	s.moveKey(srcKey, dstKey)
	if n := s.tags[srcID]; n > 0 {
		s.tags[dstID] += n
		delete(s.tags, srcID)
	}
}

func (s *Store) removeExtra(k, id string) {
	delete(s.attrs, k)
	delete(s.tags, id)
}

func (s *Store) renameExtra(fk, tk string) {
	for pk := range s.attrs {
		if underKey(pk, fk) {
			s.moveKey(pk, tk+pk[len(fk):])
		}
	}
}

func (s *Store) deletePrefixExtra(k string) {
	for pk := range s.attrs {
		if underKey(pk, k) {
			delete(s.attrs, pk)
		}
	}
}

func (s *Store) applyExtra(o Op, t float64) (string, error) {
	switch o.str("type") {
	case "attr":
		p := o.path("path")
		if len(p) == 0 {
			return "", fmt.Errorf("empty path")
		}
		k := key(p)
		a := s.attrs[k]
		if a == nil {
			a = &Attr{}
		}
		lbl := label(p)
		if v, ok := o["price"]; ok {
			if f, isNum := v.(float64); isNum && f >= 0 {
				f = math.Round(f*100) / 100
				a.Price = &f
				lbl += fmt.Sprintf(": price $%.2f", f)
			} else {
				a.Price = nil
				lbl += ": price removed"
			}
		}
		if v, ok := o["loc"]; ok {
			loc, _ := v.(string)
			a.Loc = strings.ToUpper(strings.TrimSpace(loc))
			if len(a.Loc) > 20 {
				a.Loc = a.Loc[:20]
			}
			lbl += ": location " + a.Loc
		}
		if v, ok := o["deal"]; ok {
			m, _ := v.(map[string]any)
			n, _ := m["n"].(float64)
			pr, _ := m["price"].(float64)
			if n >= 2 && pr > 0 {
				a.Deal = &Deal{N: int(n), Price: math.Round(pr*100) / 100}
				lbl += fmt.Sprintf(": deal %d for $%.2f", a.Deal.N, a.Deal.Price)
			} else {
				a.Deal = nil
				lbl += ": deal removed"
			}
		}
		if v, ok := o["retired"].(bool); ok {
			a.Retired = v
			lbl += map[bool]string{true: ": old design", false: ": back in the shop"}[v]
		}
		if v, ok := o["needcount"].(bool); ok {
			a.NeedCount = v
			if v {
				lbl += ": needs a count"
			}
		}
		if v, ok := o["reorder"]; ok {
			if f, isNum := v.(float64); isNum && f >= 0 {
				n := int(f)
				a.Reorder = &n
				lbl += fmt.Sprintf(": reorder at %d", n)
			} else {
				a.Reorder = nil
				lbl += ": reorder point removed"
			}
		}
		if v, ok := o["vendor"].(string); ok {
			a.Vendor = strings.TrimSpace(v)
			if len(a.Vendor) > 80 {
				a.Vendor = a.Vendor[:80]
			}
			lbl += ": vendor " + a.Vendor
		}
		if v, ok := o["note"].(string); ok {
			a.Note = strings.TrimSpace(v)
			if len(a.Note) > 500 {
				a.Note = a.Note[:500]
			}
			lbl += ": note"
		}
		if a.empty() {
			delete(s.attrs, k)
		} else {
			s.attrs[k] = a
		}
		return lbl, nil
	case "past":
		// An event from before Stock Deck: what was packed and sold, so the app can learn from it.
		// Stock isn't changed; the reports read it through record().
		eid := o.str("eid")
		sold := 0
		if ls, ok := o["lines"].([]any); ok {
			for _, l := range ls {
				if m, ok := l.(map[string]any); ok {
					n, _ := m["sold"].(float64)
					sold += int(n)
				}
			}
		}
		name := eid
		if d := s.events[eid]; d != nil {
			name = d.Name
		}
		return fmt.Sprintf("History added: %s (%d sold)", name, sold), nil
	case "event_def":
		id := o.str("eid")
		if id == "" {
			return "", fmt.Errorf("no event id")
		}
		e := s.events[id]
		if e == nil {
			made := t // when it was made: the device's own clock, so a batch synced later keeps its order
			if ts, ok := o["ts"].(float64); ok && ts > 0 {
				made = ts / 1000
			}
			e = &EventDef{ID: id, Created: made}
			s.events[id] = e
		}
		if o.has("name") {
			e.Name = strings.TrimSpace(o.str("name"))
		}
		if o.has("date") {
			e.Date = o.str("date")
		}
		if o.has("notes") {
			e.Notes = o.str("notes")
		}
		if v, ok := o["start"].(float64); ok {
			e.Start = v
		}
		if v, ok := o["end"].(float64); ok {
			e.End = v
		}
		if v, ok := o["deleted"].(bool); ok {
			e.Deleted = v
		}
		return "Event " + e.Name + " (" + e.Date + ")", nil
	case "tags":
		id := s.resolve(o.str("id"))
		if s.items[id] == nil {
			return "(deleted item)", nil
		}
		v := s.tags[id] + o.num("n")
		if v <= 0 {
			delete(s.tags, id)
		} else {
			s.tags[id] = v
		}
		return "Stickers for " + s.itemLabel(id), nil
	case "setting":
		k := o.str("key")
		labels := map[string]string{"pin_hash": "Tablet PIN changed", "card_link": "Card payment link changed", "discounts": "Discounts changed",
			"vendors": "Vendors changed", "last_count": "Full count done", "purchase_orders": "Purchase orders changed", "sell_screen": "Tablet sell screen changed", "receipt_note": "Receipt message changed"}
		if labels[k] == "" {
			return "", fmt.Errorf("unknown setting")
		}
		if v := o.str("value"); v == "" {
			delete(s.settings, k)
		} else {
			s.settings[k] = v
		}
		return labels[k], nil
	case "sale":
		loc := o.str("loc")
		lines, _ := o["lines"].([]any)
		names := []string{}
		for _, l := range lines {
			m, ok := l.(map[string]any)
			if !ok {
				continue
			}
			lo := Op(m)
			id := s.resolve(lo.str("id"))
			n := lo.num("n")
			if n <= 0 {
				continue
			}
			if s.items[id] == nil { // a custom amount typed on the register: money only, no stock
				nm := lo.str("name")
				if nm == "" {
					nm = "Custom amount"
				}
				names = append(names, fmt.Sprintf("%d × %s", n, nm))
				continue
			}
			s.add(loc, id, -n, false, t)
			names = append(names, fmt.Sprintf("%d × %s", n, s.itemLabel(id)))
		}
		rets, _ := o["returns"].([]any)
		for _, l := range rets {
			m, ok := l.(map[string]any)
			if !ok {
				continue
			}
			lo := Op(m)
			id := s.resolve(lo.str("id"))
			n := lo.num("n")
			if n <= 0 || s.items[id] == nil {
				continue
			}
			s.add(loc, id, n, false, t)
			names = append(names, fmt.Sprintf("%d × %s brought back", n, s.itemLabel(id)))
		}
		lbl := fmt.Sprintf("Sale, %s $%.2f: %s", o.str("pay"), o.f("total"), strings.Join(names, ", "))
		if d := o.f("donation"); d > 0 {
			lbl += fmt.Sprintf(" (includes $%.2f donation)", d)
		}
		return lbl, nil
	case "void_sale":
		// A deleted checkout: its pieces go back where they were sold from (or to the center
		// if that tablet's event is over). The op carries the lines so replay needs nothing else.
		txid := o.str("txid")
		if txid == "" {
			return "", errors.New("no sale id")
		}
		if s.voided[txid] {
			return "(sale was already deleted)", nil
		}
		to := o.str("to")
		if to == "" {
			to = "center"
		}
		lines, _ := o["lines"].([]any)
		names := []string{}
		for _, l := range lines {
			m, ok := l.(map[string]any)
			if !ok {
				continue
			}
			lo := Op(m)
			id := s.resolve(lo.str("id"))
			n := lo.num("n")
			if n <= 0 || s.items[id] == nil {
				continue
			}
			s.add(to, id, n, false, t)
			names = append(names, fmt.Sprintf("%d × %s", n, s.itemLabel(id)))
		}
		rets, _ := o["returns"].([]any)
		for _, l := range rets {
			m, ok := l.(map[string]any)
			if !ok {
				continue
			}
			lo := Op(m)
			id := s.resolve(lo.str("id"))
			if n := lo.num("n"); n > 0 && s.items[id] != nil {
				s.add(to, id, -n, false, t)
			}
		}
		return fmt.Sprintf("Sale deleted, %s put back: %s", s.locName(to), strings.Join(names, ", ")), nil
	}
	return "", fmt.Errorf("unknown change type %q", o.str("type"))
}

// record keeps the movement history needed for reports. It only reads the change itself,
// so it works the same when replaying the log at startup.
func (s *Store) record(raw []byte, t float64, dev string) {
	var o Op
	if json.Unmarshal(raw, &o) != nil {
		return
	}
	if ts, ok := o["ts"].(float64); ok && ts > 0 {
		t = ts / 1000
	}
	r := AnRec{T: t, ID: o.str("id"), EID: o.str("eid"), Dev: dev, Pay: o.str("pay")}
	if p, ok := o["price"].(float64); ok {
		r.Price, r.Has = p, true
	}
	switch o.str("type") {
	case "past":
		ls, _ := o["lines"].([]any)
		for _, l := range ls {
			m, ok := l.(map[string]any)
			if !ok {
				continue
			}
			id, _ := m["id"].(string)
			x := AnRec{T: t, ID: id, EID: r.EID, Dev: dev, AtEv: true}
			if n, _ := m["packed"].(float64); n > 0 {
				x.Kind, x.N = 'p', int(n)
				s.an = append(s.an, x)
			}
			if n, _ := m["sold"].(float64); n > 0 {
				x.Kind, x.N = 'o', int(n)
				if p, ok := m["price"].(float64); ok {
					x.Price, x.Has = p, true
				}
				s.an = append(s.an, x)
			}
		}
		return
	case "delta":
		n := o.num("n")
		loc := o.str("loc")
		r.AtEv = loc != "" && loc != "center"
		if n < 0 {
			if o["fix"] == true {
				return // a count correction at an event, not a sale
			}
			r.Kind, r.N = 'o', -n
		} else if n > 0 && o["undo"] == true {
			r.Kind, r.N = 'u', n
		} else {
			return
		}
	case "move":
		n := o.num("n")
		if n <= 0 {
			return
		}
		r.N = n
		if o.str("from") == "center" {
			r.Kind = 'p'
		} else if o.str("to") == "center" {
			r.Kind = 'r'
		} else {
			return
		}
	case "sale":
		lines, _ := o["lines"].([]any)
		tx := Tx{ID: o.str("txid"), T: t, Dev: dev, EID: o.str("eid"), Loc: o.str("loc"), Pay: o.str("pay"), Total: o.f("total"), Given: o.f("given"), Change: o.f("change"), Photo: o.str("photo"), Lines: []TxLine{}}
		for _, l := range lines {
			m, ok := l.(map[string]any)
			if !ok {
				continue
			}
			lo := Op(m)
			n := lo.num("n")
			if n <= 0 {
				continue
			}
			rr := AnRec{T: t, ID: lo.str("id"), Kind: 'o', N: n, Pay: tx.Pay, EID: tx.EID, Dev: dev, AtEv: tx.Loc != "" && tx.Loc != "center"}
			if p, ok := m["price"].(float64); ok {
				rr.Price, rr.Has = p, true
			}
			s.an = append(s.an, rr)
			tx.Lines = append(tx.Lines, TxLine{ID: lo.str("id"), Name: lo.str("name"), N: n, Price: lo.f("price"), List: lo.f("list"), Left: lo.num("left")})
		}
		rets, _ := o["returns"].([]any)
		for _, l := range rets {
			m, ok := l.(map[string]any)
			if !ok {
				continue
			}
			lo := Op(m)
			n := lo.num("n")
			if n <= 0 {
				continue
			}
			rr := AnRec{T: t, ID: lo.str("id"), Kind: 'u', N: n, Pay: tx.Pay, EID: tx.EID, Dev: dev, AtEv: tx.Loc != "" && tx.Loc != "center"}
			if p, ok := m["price"].(float64); ok {
				rr.Price, rr.Has = p, true
			}
			s.an = append(s.an, rr)
			tx.Returns = append(tx.Returns, TxLine{ID: lo.str("id"), Name: lo.str("name"), N: n, Price: lo.f("price"), Left: lo.num("left")})
		}
		if d, ok := o["discount"].(map[string]any); ok {
			tx.Discount, tx.DiscountPct = Op(d).str("name"), Op(d).f("pct")
		}
		tx.Donation = o.f("donation")
		s.txs = append(s.txs, tx)
		return
	case "void_sale":
		txid := o.str("txid")
		if s.voided[txid] {
			return
		}
		s.voided[txid] = true
		for i := range s.txs {
			if s.txs[i].ID != txid {
				continue
			}
			s.txs[i].Voided = true
			tx := s.txs[i]
			for _, l := range tx.Lines {
				s.an = append(s.an, AnRec{T: t, ID: l.ID, Kind: 'u', N: l.N, Price: l.Price, Has: true, Pay: tx.Pay, EID: tx.EID, Dev: dev, AtEv: tx.Loc != "" && tx.Loc != "center"})
			}
			for _, l := range tx.Returns {
				s.an = append(s.an, AnRec{T: t, ID: l.ID, Kind: 'o', N: l.N, Price: l.Price, Has: true, Pay: tx.Pay, EID: tx.EID, Dev: dev, AtEv: tx.Loc != "" && tx.Loc != "center"})
			}
		}
		return
	default:
		return
	}
	s.an = append(s.an, r)
}

// One checkout: everything bought together, how it was paid.
type TxLine struct {
	ID    string  `json:"id"`
	Name  string  `json:"name"`
	N     int     `json:"n"`
	Price float64 `json:"price"`          // what they paid each (after any discount)
	List  float64 `json:"list,omitempty"` // the price before the discount
	Left  int     `json:"left"`
}
type Tx struct {
	ID          string   `json:"id"`
	T           float64  `json:"t"`
	Dev         string   `json:"device"`
	EID         string   `json:"eid"`
	Event       string   `json:"event"`
	Loc         string   `json:"loc"`
	Pay         string   `json:"pay"`
	Total       float64  `json:"total"`
	Given       float64  `json:"given"`
	Change      float64  `json:"change"`
	Photo       string   `json:"photo"`
	Lines       []TxLine `json:"lines"`
	Returns     []TxLine `json:"returns,omitempty"` // brought back (a swap or return)
	Discount    string   `json:"discount,omitempty"`
	DiscountPct float64  `json:"discount_pct,omitempty"`
	Donation    float64  `json:"donation,omitempty"`
	Voided      bool     `json:"voided,omitempty"`
}

func (o Op) f(k string) float64 {
	switch v := o[k].(type) {
	case float64:
		return v
	case string:
		var f float64
		fmt.Sscanf(v, "%g", &f)
		return f
	}
	return 0
}

func (s *Store) transactions(limit int) []Tx {
	out := []Tx{}
	for i := len(s.txs) - 1; i >= 0 && len(out) < limit; i-- {
		tx := s.txs[i]
		if e := s.events[tx.EID]; e != nil {
			tx.Event = e.Name
		} else if tx.Loc == "center" || tx.Loc == "" {
			tx.Event = "At the center"
		}
		out = append(out, tx)
	}
	return out
}

func (s *Store) qtyAll(id string) int {
	it := s.items[id]
	if it == nil {
		return 0
	}
	n := it.Qty
	for _, k := range s.kits {
		n += k.Stock[id]
	}
	return n
}

// priceOf walks up from the item to the nearest folder with a price (sizes share their design's price).
func (s *Store) priceOf(p []string) (float64, bool) {
	for i := len(p); i > 0; i-- {
		if a := s.attrs[key(p[:i])]; a != nil && a.Price != nil {
			return *a.Price, true
		}
	}
	return 0, false
}
func (s *Store) locOf(p []string) string {
	for i := len(p); i > 0; i-- {
		if a := s.attrs[key(p[:i])]; a != nil && a.Loc != "" {
			return a.Loc
		}
	}
	return ""
}

type ItemStat struct {
	Out7, Out30, Out60, OutAll int
	Money                      float64
	Last                       float64
}

func (s *Store) itemStats(now float64) map[string]*ItemStat {
	st := map[string]*ItemStat{}
	for _, r := range s.an {
		if r.Kind != 'o' && r.Kind != 'u' {
			continue
		}
		id := s.resolve(r.ID)
		x := st[id]
		if x == nil {
			x = &ItemStat{}
			st[id] = x
		}
		n := r.N
		if r.Kind == 'u' {
			n = -n
		}
		age := now - r.T
		if age <= 7*86400 {
			x.Out7 += n
		}
		if age <= 30*86400 {
			x.Out30 += n
		}
		if age <= 60*86400 {
			x.Out60 += n
		}
		x.OutAll += n
		if r.Has {
			x.Money += float64(n) * r.Price
		}
		if r.Kind == 'o' && r.T > x.Last {
			x.Last = r.T
		}
	}
	return st
}

type OrderRow struct {
	Item     string  `json:"item"`
	ID       string  `json:"id"`
	Loc      string  `json:"loc"`
	Have     int     `json:"have"`
	Out30    int     `json:"out30"`
	PerWeek  float64 `json:"per_week"`
	DaysLeft float64 `json:"days_left"`
}

// orderMore: selling fast (3+ gone in 30 days) and will run out within about 2 weeks at that pace.
func (s *Store) orderMore(now float64) []OrderRow {
	stats := s.itemStats(now)
	rows := []OrderRow{}
	for id, it := range s.items {
		x := stats[id]
		if x == nil || x.Out30 < 3 {
			continue
		}
		have := s.qtyAll(id)
		rate := float64(x.Out30) / 30
		days := float64(have) / rate
		if days > 14 {
			continue
		}
		rows = append(rows, OrderRow{Item: label(it.Path), ID: id, Loc: s.locOf(it.Path), Have: have, Out30: x.Out30,
			PerWeek: math.Round(rate*7*10) / 10, DaysLeft: math.Round(days*10) / 10})
	}
	sort.Slice(rows, func(i, j int) bool { return rows[i].DaysLeft < rows[j].DaysLeft })
	return rows
}

type SalesRow struct {
	Item   string  `json:"item"`
	ID     string  `json:"id"`
	Have   int     `json:"have"`
	Out7   int     `json:"out7"`
	Out30  int     `json:"out30"`
	OutAll int     `json:"out_all"`
	Money  float64 `json:"money"`
	Last   float64 `json:"last"`
}

type MonthRow struct {
	Month  string  `json:"month"`
	Pieces int     `json:"pieces"`
	Money  float64 `json:"money"`
}

func (s *Store) sales(now float64) (top []SalesRow, slow []SalesRow, months []MonthRow) {
	stats := s.itemStats(now)
	for id, it := range s.items {
		x := stats[id]
		if x == nil {
			x = &ItemStat{}
		}
		r := SalesRow{Item: label(it.Path), ID: id, Have: s.qtyAll(id), Out7: x.Out7, Out30: x.Out30, OutAll: x.OutAll, Money: math.Round(x.Money*100) / 100, Last: x.Last}
		if x.OutAll > 0 {
			top = append(top, r)
		}
		if r.Have > 0 && x.Out60 <= 0 {
			slow = append(slow, r)
		}
	}
	sort.Slice(top, func(i, j int) bool {
		if top[i].Out30 != top[j].Out30 {
			return top[i].Out30 > top[j].Out30
		}
		return top[i].OutAll > top[j].OutAll
	})
	sort.Slice(slow, func(i, j int) bool { return slow[i].Have > slow[j].Have })
	mm := map[string]*MonthRow{}
	for _, r := range s.an {
		if r.Kind != 'o' && r.Kind != 'u' {
			continue
		}
		m := time.Unix(int64(r.T), 0).Format("2006-01")
		x := mm[m]
		if x == nil {
			x = &MonthRow{Month: m}
			mm[m] = x
		}
		n := r.N
		if r.Kind == 'u' {
			n = -n
		}
		x.Pieces += n
		if r.Has {
			x.Money += float64(n) * r.Price
		}
	}
	for _, x := range mm {
		x.Money = math.Round(x.Money*100) / 100
		months = append(months, *x)
	}
	sort.Slice(months, func(i, j int) bool { return months[i].Month > months[j].Month })
	return
}

type EvItem struct {
	ID       string  `json:"id"`
	Item     string  `json:"item"`
	Price    float64 `json:"price"`
	HasPrice bool    `json:"has_price"`
	Packed   int     `json:"packed"`
	Sold     int     `json:"sold"`
	Returned int     `json:"returned"`
	Cash     int     `json:"cash"`
	Card     int     `json:"card"`
	Money    float64 `json:"money"`
}

type EvReport struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Date      string    `json:"date"`
	Notes     string    `json:"notes"`
	Tablets   []string  `json:"tablets"`
	Packed    int       `json:"packed"`
	Sold      int       `json:"sold"`
	Returned  int       `json:"returned"`
	Cash      float64   `json:"cash"`
	Card      float64   `json:"card"`
	Other     float64   `json:"other"`
	Total     float64   `json:"total"`
	Donations float64   `json:"donations"` // included in cash, card and total
	Best      string    `json:"best"`
	BusyHour  string    `json:"busy_hour"`
	Items     []*EvItem `json:"items"`
	Active    bool      `json:"active"`
}

func (s *Store) eventReports() []*EvReport {
	out := map[string]*EvReport{}
	get := func(eid string) *EvReport {
		r := out[eid]
		if r == nil {
			r = &EvReport{ID: eid}
			if d := s.events[eid]; d != nil {
				r.Name, r.Date, r.Notes = d.Name, d.Date, d.Notes
			}
			out[eid] = r
		}
		return r
	}
	for id, e := range s.events {
		if !e.Deleted {
			get(id)
		}
	}
	itemsBy := map[string]map[string]*EvItem{}
	hours := map[string]map[int]int{}
	tabs := map[string]map[string]bool{}
	for _, a := range s.an {
		if a.EID == "" || (s.events[a.EID] != nil && s.events[a.EID].Deleted) {
			continue
		}
		r := get(a.EID)
		id := s.resolve(a.ID)
		if itemsBy[a.EID] == nil {
			itemsBy[a.EID], hours[a.EID], tabs[a.EID] = map[string]*EvItem{}, map[int]int{}, map[string]bool{}
		}
		it := itemsBy[a.EID][id]
		if it == nil {
			it = &EvItem{ID: id, Item: s.itemLabel(id)}
			if itm := s.items[id]; itm != nil {
				it.Price, it.HasPrice = s.priceOf(itm.Path)
			}
			itemsBy[a.EID][id] = it
		}
		if a.Dev != "" {
			tabs[a.EID][a.Dev] = true
		}
		n := a.N
		switch a.Kind {
		case 'p':
			it.Packed += n
			r.Packed += n
		case 'r':
			it.Returned += n
			r.Returned += n
		case 'o', 'u':
			if a.Kind == 'u' {
				n = -n
			}
			if !a.AtEv {
				continue
			}
			it.Sold += n
			r.Sold += n
			money := 0.0
			if a.Has {
				money = float64(n) * a.Price
				it.Price, it.HasPrice = a.Price, true
			}
			it.Money += money
			switch a.Pay {
			case "cash":
				it.Cash += n
				r.Cash += money
			case "card":
				it.Card += n
				r.Card += money
			default:
				r.Other += money
			}
			hours[a.EID][time.Unix(int64(a.T), 0).Hour()] += n
		}
	}
	for _, tx := range s.txs {
		if tx.Voided || tx.EID == "" || tx.Donation <= 0 || (s.events[tx.EID] != nil && s.events[tx.EID].Deleted) {
			continue
		}
		r := get(tx.EID)
		r.Donations += tx.Donation
		switch tx.Pay {
		case "cash":
			r.Cash += tx.Donation
		case "card":
			r.Card += tx.Donation
		default:
			r.Other += tx.Donation
		}
	}
	list := []*EvReport{}
	for eid, r := range out {
		for _, it := range itemsBy[eid] {
			it.Money = math.Round(it.Money*100) / 100
			r.Items = append(r.Items, it)
		}
		sort.Slice(r.Items, func(i, j int) bool {
			if r.Items[i].Sold != r.Items[j].Sold {
				return r.Items[i].Sold > r.Items[j].Sold
			}
			return r.Items[i].Item < r.Items[j].Item
		})
		if len(r.Items) > 0 && r.Items[0].Sold > 0 {
			r.Best = r.Items[0].Item
		}
		bh, bn := -1, 0
		for h, n := range hours[eid] {
			if n > bn {
				bh, bn = h, n
			}
		}
		if bh >= 0 {
			r.BusyHour = time.Date(2000, 1, 1, bh, 0, 0, 0, time.Local).Format("3 PM") + " to " + time.Date(2000, 1, 1, bh+1, 0, 0, 0, time.Local).Format("3 PM")
		}
		for d := range tabs[eid] {
			r.Tablets = append(r.Tablets, d)
		}
		sort.Strings(r.Tablets)
		r.Cash, r.Card, r.Other = math.Round(r.Cash*100)/100, math.Round(r.Card*100)/100, math.Round(r.Other*100)/100
		r.Donations = math.Round(r.Donations*100) / 100
		r.Total = math.Round((r.Cash+r.Card+r.Other)*100) / 100
		for _, k := range s.kits {
			if k.Active && k.EID == eid {
				r.Active = true
			}
		}
		if r.Name == "" {
			r.Name = "Event"
		}
		list = append(list, r)
	}
	sort.Slice(list, func(i, j int) bool { return list[i].Date > list[j].Date })
	return list
}

func (s *Store) report() map[string]any {
	now := float64(time.Now().Unix())
	top, slow, months := s.sales(now)
	if top == nil {
		top = []SalesRow{}
	}
	if slow == nil {
		slow = []SalesRow{}
	}
	if months == nil {
		months = []MonthRow{}
	}
	return map[string]any{"order": s.orderMore(now), "top": top, "slow": slow, "months": months, "events": s.eventReports(), "transactions": s.transactions(500), "log": s.salesLog()}
}

// salesLog is every sale as [time, item id, pieces (minus for returns), price or null, "cash"/"card"/"", event id],
// so the laptop's Sales page can filter and chart it any way it likes.
func (s *Store) salesLog() [][]any {
	out := [][]any{}
	for _, a := range s.an {
		if a.Kind != 'o' && a.Kind != 'u' {
			continue
		}
		if !a.Has && a.Pay == "" {
			continue // taken out (given away, damaged), not sold
		}
		n := a.N
		if a.Kind == 'u' {
			n = -n
		}
		var price any
		if a.Has {
			price = a.Price
		}
		out = append(out, []any{math.Round(a.T), s.resolve(a.ID), n, price, a.Pay, a.EID})
	}
	return out
}
