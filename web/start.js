'use strict';
// The start screen (3.17): four big tiles — Event, Inventory, Store, Returns — and the simple flows behind them.
// Works the same on the laptop (Home → Start screen) and the tablets (always).
//
//   Event      → today's event opens by itself (or pick one, or quick setup) → "What did you bring?" (can skip) → sell
//   Store      → sell from the center's shelves
//   Sell       → huge category buttons → item → size → added, back to the buttons; cart on the right
//                Checkout → review list → Process transaction → the cash/card steps (pos.js openCheckout)
//   Inventory  → Check stock, Add new items, Count, Full count (nightly)
//   Returns    → what's coming back + what they take → plain difference → process

let ks = { mode: 'start', step: null, group: null, design: null, flash: '', q: '', back: [], out: [], cnt: null };
try { const m = sessionStorage.getItem('sd.ks'); if (m) Object.assign(ks, JSON.parse(m), { flash: '' }); } catch (e) { }
const ksSave = () => { try { sessionStorage.setItem('sd.ks', JSON.stringify({ mode: ks.mode, step: ks.step, back: ks.back, out: ks.out })); } catch (e) { } };
function ksGo(mode, step) { ks.mode = mode; ks.step = step || null; ks.group = null; ks.design = null; ks.q = ''; ks.flash = ''; ksSave(); render(); const m = $('#main'); if (m) m.scrollTop = 0; }

// On the laptop it's a page you open; on a tablet it is the app (a leader can still browse folders, receive, etc.).
function kioskOn() {
  if (DESK) return view === 'kiosk';
  return sellScreen() === 'simple' && view === 'browse' && !nav.length && !query.trim() && !(sess && sess.kind !== 'pack');
}
// Being at an event always means the Event flow.
function ksMode() { if (!DESK && atEvent() && (ks.mode === 'start' || ks.mode === 'store')) return 'event'; return ks.mode; }

// ---------- what can be sold here ----------
const ksHave = it => it && !shelved(it) && stockHere(it.id) > 0;
// Category buttons are the main categories only (Shirts, Toys, Books...). Tapping one lists every design in it.
function ksGroups(all) {
  return children([]).map(x => x.name).filter(n => !isRetired([n])).sort(cmpName).map(n => [n]).filter(p => all || itemsUnder(p).some(ksHave));
}
function ksDesigns(p, all) {
  const m = new Map();
  for (const it of itemsUnder(p)) {
    if (!all && !ksHave(it)) continue;
    if (all && shelved(it)) continue;
    const d = photoTarget(it), k = key(d);
    if (!m.has(k)) m.set(k, { path: d, sizes: [] });
    m.get(k).sizes.push(it);
  }
  return [...m.values()].sort((a, b) => cmpName(last(a.path), last(b.path)));
}
const ksName = p => (p.length >= 3 && last(p).split(/\s+/).length === 1 && !isSize(last(p))) ? `${p[p.length - 2]}: ${last(p)}` : last(p);
const ksSizeOf = it => isSize(last(it.path)) ? last(it.path) : '';
const ksLabel = it => ksName(photoTarget(it)) + (ksSizeOf(it) ? ', ' + ksSizeOf(it) : '');
const ksPic = p => `<span class="kpic">${artInner(p, true)}</span>`;
function ksTop(title, back) {
  return `<div class="ktop">${back ? `<button class="kback" data-k="${back}">${ic('arrowLeft')}<span>Back</span></button>` : ''}<h1>${esc(title)}</h1></div>`;
}

// ---------- start ----------
function ksStart() {
  const ev = atEvent() ? event.name : '';
  return `<div class="kstart">
    <button class="ktile" data-k="go:event">${picSvg('flag', 'kic')}<b>Event</b>${ev ? `<small>${esc(ev)}</small>` : ''}</button>
    <button class="ktile" data-k="go:inv">${picSvg('shelf', 'kic')}<b>Inventory</b></button>
    <button class="ktile" data-k="go:store">${picSvg('bag', 'kic')}<b>Store</b></button>
    <button class="ktile" data-k="go:ret">${picSvg('box', 'kic')}<b>Returns</b></button>
  </div>`;
}

// ---------- event: find it, or set it up quickly ----------
function ksNowEvents() {
  const now = Date.now(), today = todayStr();
  return eventList().filter(e => e.date === today && !e.end && (!e.start || e.start - 3600e3 <= now));
}
function ksEventEnter() {
  if (atEvent()) { ksGo('event', sess && sess.kind === 'pack' ? 'bring' : 'sell'); return; }
  const now = ksNowEvents();
  if (now.length === 1) { ksStartEvent(now[0].id, now[0].name); return; }
  ksGo('event', now.length > 1 ? 'pick' : 'setup');
}
function ksStartEvent(eid, name) {
  if (!events[eid] || !events[eid].start) push({ type: 'event_def', eid, start: Date.now() });
  event = { name, eid, start: Date.now(), log: {} }; save('inv.event', event);
  push({ type: 'kit_info', loc: MY_KIT, name: deviceName, event: name, eid, active: true, started: event.start });
  invChosen = true; try { sessionStorage.setItem('sd.inv', '1'); } catch (e) { }
  sess = { kind: 'pack', counts: {}, started: Date.now() }; saveSess();
  commit(); ksGo('event', 'bring');
}
function ksPick() {
  return ksTop('Which event?', 'go:start') + `<div class="klist">${ksNowEvents().map(e => `<button class="krow big" data-k="ev:${e.id}">${picSvg('flag', 'kic')}<b>${esc(e.name)}</b>${ic('chev')}</button>`).join('')}
    <button class="krow big ghost" data-k="setup">${ic('plus')}<b>Something else: start a new event</b></button></div>`;
}
function ksSetup() {
  const t = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return ksTop('New event', 'go:start') + `<div class="kform">
    <label for="ksEvName">Event name</label>
    <input id="ksEvName" class="kinput" placeholder="e.g. Clifton Street Fair" autocomplete="off">
    <p class="kmuted">Starts now (${esc(t)}). It ends when you finish selling.</p>
    <button class="kbtn primary" data-k="evcreate">Start event</button></div>`;
}

// ---------- event: what did you bring? ----------
function ksBring() {
  const q = ks.q.trim().toLowerCase();
  const its = Object.values(items).filter(it => !shelved(it) && it.qty > 0 && (!q || ksLabel(it).toLowerCase().includes(q) || it.path.join(' ').toLowerCase().includes(q)))
    .sort((a, b) => cmpName(ksLabel(a), ksLabel(b)));
  const pcs = Object.values(sess.counts).reduce((a, b) => a + b, 0);
  const row = it => { const c = sess.counts[it.id] || 0; return `<div class="kline ${c ? 'on' : ''}">${ksPic(photoTarget(it))}<span class="kname"><b>${esc(ksLabel(it))}</b><small>${it.qty} at the center</small></span>
    <span class="kstep"><button data-k="bm:${it.id}" ${c ? '' : 'disabled'} aria-label="One less">−</button><b>${c}</b><button data-k="bp:${it.id}" aria-label="One more">+</button></span></div>`; };
  return `<div class="ktop"><h1>What did you bring to ${esc(event.name)}?</h1><button class="kskip" data-k="bringskip">Skip</button></div>
    <div class="ksearch">${ic('scan')}<input id="ksQ" type="search" placeholder="Search, e.g. olive or tote" value="${esc(ks.q)}" autocomplete="off"></div>
    <div class="klines">${its.slice(0, 120).map(row).join('') || '<p class="kmuted">Nothing matches.</p>'}</div>
    <div class="kfoot"><span><b>${plural(pcs, 'piece')}</b> brought</span><button class="kbtn primary" data-k="bringdone">Done, start selling</button></div>`;
}
function ksFinishBring(skip) {
  if (!skip) for (const [id, c] of Object.entries(sess.counts)) if (items[id] && c > 0) push({ type: 'move', id, n: c, from: 'center', to: MY_KIT, eid: event.eid });
  sess = null; saveSess(); recompute(); commit(); ksGo('event', 'sell');
}

// ---------- selling: big buttons, cart on the right ----------
function ksSell(title, back) {
  let body;
  if (ks.step === 'review') return ksReview(title);
  if (ks.design) {
    const d = ksDesigns(ks.group).find(x => key(x.path) === ks.design);
    if (!d) { ks.design = null; return ksSell(title, back); }
    body = ksTop(ksName(d.path), 'grp') + `<div class="ksizes">${d.sizes.sort((a, b) => cmpName(ksSizeOf(a), ksSizeOf(b))).map(it =>
      `<button class="ksize" data-k="add:${it.id}"><b>${esc(ksSizeOf(it) || 'Add')}</b><small>${stockHere(it.id)} left</small></button>`).join('')}</div>`;
  } else if (ks.group) {
    const ds = ksDesigns(ks.group);
    // folders inside the category (Adult, Youth, Sweaters) become small headings, all on one screen
    const sec = new Map();
    for (const d of ds) { const h = d.path.slice(ks.group.length, -1).join(' / '); if (!sec.has(h)) sec.set(h, []); sec.get(h).push(d); }
    const tile = d => {
      // things without sizes (books, toys) go straight into the cart; no size question
      const pr = priceOf(d.sizes[0].path), one = d.sizes.length === 1 && !ksSizeOf(d.sizes[0]);
      return `<button class="kitem" data-k="${one ? 'add:' + d.sizes[0].id : 'des:' + key(d.path)}">${ksPic(d.path)}<b>${esc(sec.size > 1 || d.path.length - ks.group.length > 1 && last(d.path).split(/\s+/).length > 1 ? last(d.path) : ksName(d.path))}</b><span>${pr != null ? money(pr) : ''}</span></button>`;
    };
    body = ksTop(last(ks.group), 'cats') + ([...sec.entries()].sort((a, b) => cmpName(a[0], b[0])).map(([h, list]) => `${h && sec.size > 1 ? `<h2 class="ksec">${esc(h)}</h2>` : ''}<div class="kitems">${list.map(tile).join('')}</div>`).join('') || '<p class="kmuted">Nothing left here.</p>');
  } else {
    const gs = ksGroups(false);
    body = ksTop(title, back) + (ks.flash ? `<div class="kflash" role="status">${ic('check')}${esc(ks.flash)}</div>` : '') +
      `<div class="kcats">${gs.map(p => `<button class="kcat" data-k="grp:${encP(p)}">${picSvg(picFor(p), 'kic')}<b>${esc(last(p))}</b></button>`).join('') || '<p class="kmuted">Nothing to sell here yet.</p>'}</div>`;
  }
  return `<div class="ksell"><div class="kleft">${body}</div>${ksCart()}</div>`;
}
function ksCart() {
  const lines = cartLines(null), total = sumOf(lines);
  return `<aside class="kcart"><h2>Cart</h2>
    <div class="kclines">${lines.map(l => `<div class="kcl"><span>${l.n} × ${esc(l.name)}${l.ret ? ' <small>coming back</small>' : ''}</span><b>${l.price == null ? '?' : (l.ret ? '−' : '') + money(Math.abs(l.sum))}</b><button data-k="rm:${l.i}" aria-label="Remove ${esc(l.name)}">×</button></div>`).join('') || '<p class="kmuted">Tap a button on the left to add something.</p>'}</div>
    <div class="kctotal"><span>Total</span><b>${money(total) || '$0'}</b></div>
    <button class="kbtn primary" data-k="checkout" ${lines.length ? '' : 'disabled'}>Checkout</button>
    <button class="kbtn ghost" data-k="cancel" ${lines.length ? '' : 'disabled'}>Cancel transaction</button></aside>`;
}
function ksReview(title) {
  const lines = cartLines(null), total = sumOf(lines);
  return ksTop('Check the cart', 'cats') + `<div class="kreview">
    ${lines.map(l => `<div class="krline">${l.it ? ksPic(photoTarget(l.it)) : ''}<span class="kname"><b>${esc(l.name)}</b><small>${l.price == null ? 'No price' : money(l.price) + ' each'}${l.deal ? ', ' + esc(l.deal) : ''}</small></span>
      <span class="kstep"><button data-k="q-:${l.i}" aria-label="One less">−</button><b>${l.n}</b><button data-k="q+:${l.i}" aria-label="One more">+</button></span><b class="ksum">${money(l.sum) || '$0'}</b></div>`).join('')}
    <div class="krtotal"><span>${plural(lines.reduce((s, l) => s + l.n, 0), 'item')}</span><b>Total ${money(total) || '$0'}</b></div>
    <div class="kfoot"><button class="kbtn ghost" data-k="cats">Add more</button><button class="kbtn primary" data-k="process" ${lines.length ? '' : 'disabled'}>Process transaction</button></div></div>`;
}
function ksAdd(id) {
  const it = items[id]; if (!it) return;
  const inCart = cart.filter(l => l.id === id && !l.ret).reduce((s, l) => s + l.n, 0);
  if (inCart >= stockHere(id)) { toast('No more of those here'); return; }
  const l = cart.find(x => x.id === id && !x.ret); if (l) l.n++; else cart.push({ id, n: 1 });
  saveCart(); vibrate(15);
  ks.group = null; ks.design = null; ks.flash = `Added ${ksLabel(it)}`; // straight back to the start of the sale
  render();
  clearTimeout(ksAdd.t); ksAdd.t = setTimeout(() => { ks.flash = ''; if (kioskOn()) render(); }, 2600);
}

// ---------- inventory ----------
function ksInv() {
  if (ks.step === 'check') return ksCheck();
  if (ks.step === 'count' || ks.step === 'full') return ksCount();
  if (ks.step === 'add') return ksTop('Add new items', 'inv') + `<p class="kmuted">Where does it go?</p><div class="kcats">${ksGroups(true).map(p => `<button class="kcat" data-k="addin:${encP(p)}">${picSvg(picFor(p), 'kic')}<b>${esc(last(p))}</b></button>`).join('')}</div>`;
  const last = appSettings.last_count ? new Date(+appSettings.last_count).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  return ksTop('Inventory', 'go:start') + `<div class="kstart small">
    <button class="ktile" data-k="check">${ic('scan')}<b>Check stock</b></button>
    <button class="ktile" data-k="add">${ic('plus')}<b>Add new items</b></button>
    <button class="ktile" data-k="count">${ic('count')}<b>Count items</b></button>
    <button class="ktile" data-k="full">${ic('list')}<b>Full count</b>${last ? `<small>Last: ${esc(last)}</small>` : ''}</button></div>`;
}
function ksCheck() {
  const q = ks.q.trim().toLowerCase();
  const ds = ksGroups(false).flatMap(g => ksDesigns(g)).filter(d => !q || d.path.join(' ').toLowerCase().includes(q));
  return ksTop('Check stock', 'inv') + `<div class="ksearch">${ic('scan')}<input id="ksQ" type="search" placeholder="Search" value="${esc(ks.q)}" autocomplete="off"></div>
    <div class="klines">${ds.map(d => `<div class="kline">${ksPic(d.path)}<span class="kname"><b>${esc(ksName(d.path))}</b><small>${esc(d.path.slice(0, -1).join(' / '))}</small></span>
      <span class="kchips">${d.sizes.sort((a, b) => cmpName(ksSizeOf(a), ksSizeOf(b))).map(it => `<span class="kchip">${ksSizeOf(it) ? `<i>${esc(ksSizeOf(it))}</i>` : ''}<b>${stockHere(it.id)}</b></span>`).join('')}</span></div>`).join('') || '<p class="kmuted">Nothing in stock matches.</p>'}</div>`;
}
// Count: one category at a time. Full count walks through every category, then records the date.
function ksCount() {
  const full = ks.step === 'full', gs = ksGroups(true);
  if (!ks.cnt) ks.cnt = { i: 0, vals: {} };
  if (!full && !ks.group) return ksTop('Count items', 'inv') + `<p class="kmuted">Pick what you're counting.</p><div class="kcats">${gs.map(p => `<button class="kcat" data-k="cgrp:${encP(p)}">${picSvg(picFor(p), 'kic')}<b>${esc(last(p))}</b></button>`).join('')}</div>`;
  const g = full ? gs[ks.cnt.i] : ks.group;
  if (!g) { return ksTop('Full count', 'inv') + '<p class="kmuted">Nothing to count.</p>'; }
  const ds = ksDesigns(g, true);
  const val = it => ks.cnt.vals[it.id] != null ? ks.cnt.vals[it.id] : it.qty;
  return ksTop(full ? `Full count: ${last(g)}` : `Count ${last(g)}`, full ? 'inv' : 'count') + (full ? `<p class="kmuted">${ks.cnt.i + 1} of ${gs.length}. Change any number that doesn't match the shelf.</p>` : '<p class="kmuted">Change any number that doesn\'t match the shelf.</p>') +
    `<div class="klines">${ds.map(d => `<div class="kline">${ksPic(d.path)}<span class="kname"><b>${esc(ksName(d.path))}</b></span><span class="kcounts">${d.sizes.sort((a, b) => cmpName(ksSizeOf(a), ksSizeOf(b))).map(it =>
      `<label class="kcnt ${val(it) !== it.qty ? 'changed' : ''}">${ksSizeOf(it) ? `<i>${esc(ksSizeOf(it))}</i>` : ''}<input inputmode="numeric" data-cnt="${it.id}" value="${val(it)}" aria-label="${esc(ksLabel(it))}"></label>`).join('')}</span></div>`).join('')}</div>
    <div class="kfoot"><span>${Object.keys(ks.cnt.vals).filter(id => items[id] && ks.cnt.vals[id] !== items[id].qty).length} changed</span>
      <button class="kbtn primary" data-k="cntsave">${full && ks.cnt.i < gs.length - 1 ? 'Save and next' : 'Save counts'}</button></div>`;
}
function ksSaveCounts() {
  let n = 0;
  for (const [id, v] of Object.entries(ks.cnt.vals)) if (items[id] && Number.isFinite(v) && v >= 0 && v !== items[id].qty) { push({ type: 'set', id, n: v, loc: 'center' }); n++; }
  if (n) commit();
  const gs = ksGroups(true);
  if (ks.step === 'full' && ks.cnt.i < gs.length - 1) { ks.cnt = { i: ks.cnt.i + 1, vals: {} }; toast(n ? `Saved ${plural(n, 'change')}` : 'Saved'); render(); $('#main').scrollTop = 0; return; }
  if (ks.step === 'full') { push({ type: 'setting', key: 'last_count', value: String(Date.now()) }); commit(); }
  ks.cnt = null; toast(ks.step === 'full' ? 'Full count done' : n ? `Saved ${plural(n, 'change')}` : 'Nothing changed');
  ksGo('inv');
}

// ---------- returns and exchanges ----------
function ksRet() {
  const q = ks.q.trim().toLowerCase(), side = ks.step === 'out' ? 'out' : 'back';
  const pool = Object.values(items).filter(it => !shelved(it) || side === 'back').filter(it => side === 'back' || stockHere(it.id) > 0);
  const hits = q ? pool.filter(it => (ksLabel(it) + ' ' + it.path.join(' ')).toLowerCase().includes(q)).sort((a, b) => cmpName(ksLabel(a), ksLabel(b))).slice(0, 30) : [];
  const val = arr => arr.reduce((s, x) => s + (priceOf(items[x] ? items[x].path : []) || 0), 0);
  const backV = val(ks.back), outV = val(ks.out), diff = outV - backV;
  const list = (arr, which) => arr.map((id, i) => items[id] ? `<div class="kcl"><span>${esc(ksLabel(items[id]))}</span><b>${money(priceOf(items[id].path)) || '?'}</b><button data-k="rr:${which}:${i}" aria-label="Remove">×</button></div>` : '').join('');
  return ksTop('Returns and exchanges', 'go:start') + `<div class="kret">
    <div class="kretcol ${side === 'back' ? 'on' : ''}"><button class="kretpick" data-k="side:back"><b>Coming back</b><span>${money(backV) || '$0'}</span></button>${list(ks.back, 'back') || '<p class="kmuted">Type what they\'re returning.</p>'}</div>
    <div class="kretcol ${side === 'out' ? 'on' : ''}"><button class="kretpick" data-k="side:out"><b>Taking instead</b><span>${money(outV) || '$0'}</span></button>${list(ks.out, 'out') || '<p class="kmuted">Leave empty for a plain return.</p>'}</div></div>
    <div class="ksearch">${ic('scan')}<input id="ksQ" type="search" placeholder="${side === 'back' ? 'What are they returning? e.g. olive XL' : 'What are they taking? e.g. puzzle'}" value="${esc(ks.q)}" autocomplete="off"></div>
    ${hits.length ? `<div class="khits">${hits.map(it => `<button class="khit" data-k="rp:${it.id}">${ksPic(photoTarget(it))}<b>${esc(ksLabel(it))}</b><span>${money(priceOf(it.path)) || ''}</span></button>`).join('')}</div>` : ''}
    <div class="kdiff ${ks.back.length ? '' : 'idle'}">${!ks.back.length ? 'Add what\'s coming back first.' : diff > 0 ? `They pay <b>${money(diff)}</b>` : diff < 0 ? `Give them <b>${money(-diff)}</b>` : '<b>Even swap.</b> No money changes hands.'}</div>
    <div class="kfoot"><button class="kbtn ghost" data-k="retclear">Start over</button><button class="kbtn primary" data-k="retgo" ${ks.back.length ? '' : 'disabled'}>Process</button></div>`;
}

// ---------- drawing ----------
let ksLastSig = null, ksLastDepth = 0;

// ---------- welcome screen when nobody has touched the tablet for a while ----------
let ksIdleAt = Date.now();
['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, () => { ksIdleAt = Date.now(); }, true));
function ksIdleShow() {
  let el = $('#kidle');
  if (!el) {
    el = document.createElement('div'); el.id = 'kidle'; el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Tap to start');
    el.innerHTML = `<div class="kidlebox"><span class="logo-mark big">${ic('sell')}</span><b>PACC Store</b><span class="kidleclock"></span><em>Tap to start</em></div>`;
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); ksIdleAt = Date.now(); el.classList.add('out');
      setTimeout(() => { el.hidden = true; el.classList.remove('out'); }, 260);
      if (!cart.length && !(sess && sess.kind === 'pack') && ks.step !== 'review') { ks.group = null; ks.design = null; if (!atEvent() && ks.mode !== 'inv') ks.mode = 'start'; ksSave(); render(); }
    });
    document.body.appendChild(el);
  }
  el.querySelector('.kidleclock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  el.hidden = false;
}
setInterval(() => {
  const el = $('#kidle');
  if (el && !el.hidden) { el.querySelector('.kidleclock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return; }
  if (DESK || !kioskOn() || !$('#modal').hidden || document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (Date.now() - ksIdleAt > 3 * 60e3 && ks.mode !== 'inv') ksIdleShow(); // three minutes untouched, not while counting
}, 15e3);
function renderKiosk(g) {
  g.className = 'kiosk';
  document.body.classList.add('kiosk-on');
  const m = ksMode();
  let html;
  if (m === 'event') {
    if (!atEvent()) html = ks.step === 'pick' ? ksPick() : ksSetup();
    else if (sess && sess.kind === 'pack') html = ksBring();
    else html = ksSell(event.name, 'go:start').replace('<h1>', `<h1>`) + `<div class="kevbar"><span>${picSvg('flag', 'ic')}<span>Selling at&nbsp;<b>${esc(event.name)}</b></span></span><button class="kbtn ghost small" data-k="bringmore">Add what you brought</button><button class="kbtn ghost small" data-k="evend">Finish event</button></div>`;
  } else if (m === 'store') html = ksSell('Store', 'go:start');
  else if (m === 'inv') html = ksInv();
  else if (m === 'ret') html = ksRet();
  else html = ksStart();
  const focusQ = document.activeElement && document.activeElement.id === 'ksQ', pos = focusQ ? document.activeElement.selectionStart : 0;
  g.innerHTML = html;
  // Like an iPad app: going deeper slides in from the right, going back from the left. Syncs don't move anything.
  const depth = ks.mode === 'start' && m === 'start' ? 0 : 1 + (ks.group ? 1 : 0) + (ks.design ? 1 : 0) + (ks.step && ks.step !== 'pick' && ks.step !== 'setup' && ks.step !== 'sell' ? 1 : 0);
  const sig = m + '|' + depth + '|' + (ks.step || '') + '|' + (ks.group || []).join('/') + '|' + (ks.design || '');
  if (ksLastSig !== null && sig !== ksLastSig && !REDUCED_MOTION) { g.classList.remove('kfwd', 'kbwd'); void g.offsetWidth; g.classList.add(depth >= ksLastDepth ? 'kfwd' : 'kbwd'); }
  ksLastSig = sig; ksLastDepth = depth;
  if (focusQ && $('#ksQ')) { const q = $('#ksQ'); q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) { } }
  if ($('#ksEvName')) setTimeout(() => $('#ksEvName') && $('#ksEvName').focus(), 60);
}

// ---------- taps ----------
document.addEventListener('click', e => {
  if (!kioskOn() || e.target.closest('#sheet')) return;
  const b = e.target.closest('[data-k]'); if (!b || b.disabled) return;
  e.stopPropagation();
  const k = b.dataset.k, [a, ...rest] = k.split(':'), arg = rest.join(':');
  switch (a) {
    case 'go':
      if (arg === 'event') return ksEventEnter();
      if (arg === 'store' && atEvent()) { toast(`This tablet is at ${event.name}. Finish the event first.`); return; }
      if (arg === 'start') { ks.cnt = null; }
      return ksGo(arg, null);
    case 'ev': { const ev = events[arg]; if (ev) ksStartEvent(ev.id, ev.name); return; }
    case 'setup': return ksGo('event', 'setup');
    case 'evcreate': {
      const name = ($('#ksEvName').value || '').trim(); if (!name) { toast('Type the event name'); return; }
      const eid = 'e' + uid().slice(-10);
      push({ type: 'event_def', eid, name, date: todayStr(), start: Date.now() }); ksStartEvent(eid, name); return;
    }
    case 'bp': { const it = items[arg]; const c = sess.counts[arg] || 0; if (it && c >= it.qty) { toast(`Only ${it.qty} at the center`); return; } sess.counts[arg] = c + 1; saveSess(); render(); return; }
    case 'bm': { const c = (sess.counts[arg] || 0) - 1; if (c > 0) sess.counts[arg] = c; else delete sess.counts[arg]; saveSess(); render(); return; }
    case 'bringskip': return ksFinishBring(true);
    case 'bringdone': return ksFinishBring(false);
    case 'bringmore': sess = { kind: 'pack', counts: {}, started: Date.now() }; saveSess(); ks.q = ''; render(); return;
    case 'evend': return openEventEnd();
    case 'grp': ks.group = decP(arg); ks.design = null; ks.flash = ''; render(); $('#main').scrollTop = 0; return;
    case 'des': ks.design = arg; render(); $('#main').scrollTop = 0; return;
    case 'cats': ks.group = null; ks.design = null; ks.step = ks.step === 'review' ? null : ks.step; render(); return;
    case 'add': return ksAdd(arg);
    case 'rm': cart.splice(+arg, 1); saveCart(); render(); return;
    case 'checkout': ks.step = 'review'; render(); $('#main').scrollTop = 0; return;
    case 'q+': { const l = cart[+arg]; if (l && (l.id === 'custom' || l.ret || l.n < stockHere(l.id))) { l.n++; saveCart(); render(); } else toast('No more of those here'); return; }
    case 'q-': { const l = cart[+arg]; if (!l) return; l.n--; if (l.n <= 0) cart.splice(+arg, 1); saveCart(); if (!cart.length) ks.step = null; render(); return; }
    case 'process': ks.step = null; ksSave(); openCheckout(); return;
    case 'cancel': return askYesNo('Cancel this transaction?', 'Everything in the cart comes off. Nothing has been charged.', 'Yes, cancel it', () => { cart = []; returning = false; saveCart(); ks.step = null; render(); toast('Transaction canceled'); });
    // inventory
    case 'inv': ks.step = null; ks.group = null; ks.cnt = null; render(); return;
    case 'check': case 'add': case 'count': case 'full': ks.step = a; ks.group = null; ks.q = ''; ks.cnt = null; render(); return;
    case 'addin': {
      const p = decP(arg);
      if (typeof openAddDesign === 'function' && openAddDesign({ where: p }) !== false) return;
      nav = p; openAdd({}); nav = []; return;
    }
    case 'cgrp': ks.group = decP(arg); ks.cnt = { i: 0, vals: {} }; render(); return;
    case 'cntsave': return ksSaveCounts();
    // returns
    case 'side': ks.step = arg; ks.q = ''; render(); setTimeout(() => $('#ksQ') && $('#ksQ').focus(), 30); return;
    case 'rp': (ks.step === 'out' ? ks.out : ks.back).push(arg); ks.q = ''; ksSave(); render(); setTimeout(() => $('#ksQ') && $('#ksQ').focus(), 30); return;
    case 'rr': { const [w, i] = arg.split(':'); (w === 'out' ? ks.out : ks.back).splice(+i, 1); ksSave(); render(); return; }
    case 'retclear': ks.back = []; ks.out = []; ks.q = ''; ks.step = null; ksSave(); render(); return;
    case 'retgo': {
      cart = [];
      for (const id of ks.back) { const l = cart.find(x => x.id === id && x.ret); if (l) l.n++; else cart.push({ id, n: 1, ret: true }); }
      for (const id of ks.out) { const l = cart.find(x => x.id === id && !x.ret); if (l) l.n++; else cart.push({ id, n: 1 }); }
      saveCart(); ks.back = []; ks.out = []; ks.step = null; ksSave(); openCheckout(); return;
    }
  }
}, true);
document.addEventListener('input', e => {
  if (!kioskOn()) return;
  if (e.target.id === 'ksQ') { ks.q = e.target.value; render(); return; }
  if (e.target.dataset && e.target.dataset.cnt && ks.cnt) {
    const v = parseInt(e.target.value, 10);
    if (Number.isFinite(v) && v >= 0) ks.cnt.vals[e.target.dataset.cnt] = v; else delete ks.cnt.vals[e.target.dataset.cnt];
    e.target.closest('.kcnt').classList.toggle('changed', Number.isFinite(v) && items[e.target.dataset.cnt] && v !== items[e.target.dataset.cnt].qty);
    const f = document.querySelector('.kfoot > span'); if (f) f.textContent = `${Object.keys(ks.cnt.vals).filter(id => items[id] && ks.cnt.vals[id] !== items[id].qty).length} changed`;
  }
});
document.addEventListener('keydown', e => { if (kioskOn() && e.key === 'Enter' && e.target.id === 'ksEvName') { e.preventDefault(); const b = document.querySelector('[data-k="evcreate"]'); if (b) b.click(); } });
// After a sale or return finishes, the sale screen starts fresh at the category buttons.
Object.assign(ACT, { kiosk: () => { if (DESK) { view = 'kiosk'; ks.mode = 'start'; ksSave(); render(); } else { ksGo('start'); } } });
