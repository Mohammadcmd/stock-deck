'use strict';
/* Stock Deck core: data, changes, sync and photos. Shared by the laptop and the tablets.
   Every change is saved on the device first, then sent to the center laptop when it can be reached. */

// ---------- small helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Tablet storage is full — connect to the center WiFi to sync.'); } };
const SEP = '\u001f';
const key = p => p.join(SEP);
const last = p => p[p.length - 1];
const startsWith = (p, pre) => pre.length <= p.length && pre.every((s, i) => p[i] === s);
const cleanPath = p => (Array.isArray(p) ? p : []).map(s => String(s).trim().slice(0, 120)).filter(Boolean).slice(0, 8);
const vibrate = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch { } };
const plural = (n, w, many) => `${n} ${n === 1 ? w : (many || w + 's')}`;
const encP = p => encodeURIComponent(JSON.stringify(p));
const decP = s => JSON.parse(decodeURIComponent(s));
const byName = (a, b) => a.path.join(' ').localeCompare(b.path.join(' '), undefined, { numeric: true, sensitivity: 'base' });

// ---------- where is the server? ----------
const params = new URLSearchParams(location.search);
const IN_APP = location.hostname === 'appassets.androidplatform.net' || params.has('app');
let settings = Object.assign({ low: 2, server: '' }, load('inv.settings', {}));
function apiUrl(p) {
  if (!IN_APP) return p;
  return settings.server ? settings.server.replace(/\/+$/, '') + '/' + p : null;
}
function normalizeServer(s) {
  s = s.trim().replace(/\s+/g, '');
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  try { const u = new URL(s); if (!u.port) u.port = '8080'; return u.origin; } catch { return ''; }
}

// ---------- network: the tablet app does requests itself (no browser security limits) ----------
const NATIVE = window.StockDeckNative || null;
const netCbs = {};
window.__sdNet = (id, code, text, err) => { const cb = netCbs[id]; if (cb) { delete netCbs[id]; cb(code, text, err); } };
function net(url, opts = {}) {
  const timeout = opts.timeout || 10000;
  if (NATIVE) return new Promise((res, rej) => {
    const id = uid();
    const timer = setTimeout(() => { delete netCbs[id]; rej(new Error('timeout')); }, timeout + 3000);
    netCbs[id] = (code, text, err) => {
      clearTimeout(timer);
      if (!code) return rej(new Error(err || 'network error'));
      res({ ok: code >= 200 && code < 300, status: code, json: async () => JSON.parse(text), text: async () => text });
    };
    NATIVE.request(id, opts.method || 'GET', url, opts.body == null ? null : opts.body, timeout);
  });
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout);
  return fetch(url, { method: opts.method || 'GET', body: opts.body, headers: opts.body ? { 'Content-Type': 'application/json' } : undefined, signal: ctrl.signal })
    .then(r => { clearTimeout(t); return r; }, e => { clearTimeout(t); throw e; });
}
window.sdResume = () => sync();

// ---------- state ----------
let deviceId = load('inv.deviceId', null);
if (!deviceId) { deviceId = 'd' + uid().slice(-10); save('inv.deviceId', deviceId); }
let deviceName = load('inv.device', null) || (IN_APP ? 'Tablet ' + deviceId.slice(-4).toUpperCase() : 'Center laptop');
const MY_KIT = 'kit:' + deviceId;
let base = load('inv.base', {});              // last copy from the laptop: id -> item
let baseKits = load('inv.kits', {});          // loc -> kit {name, event, active, stock{id:n}}
let serverAliases = load('inv.aliases', {});
let serverVersion = load('inv.version', -1);
let pending = load('inv.pending', []);       // changes not yet confirmed by the laptop
let sess = load('inv.sess', null);           // { kind: 'count'|'pack', counts: {id: n} }
let event = load('inv.event', null);         // { name, start, log: {id: {sold, added}} } while at an event
let drafts = new Set(load('inv.drafts', [])); // empty folders made on this device
let lastSync = load('inv.lastSync', 0);
let basePhotos = load('inv.photos', {});
let baseFolders = load('inv.folders', {});      // path key -> items in here have sizes (true/false)
let folders = {};       // path key -> photo id (from the laptop)
let photoUploads = load('inv.photoUploads', []); // photo ids taken here, not yet sent
let photoCache = {};                           // photo id -> image (data URL), kept in IndexedDB
const photoFail = {};
let photos = {};
const DESK = !IN_APP && (params.has('desk') || settings.layout === 'desk' ||
  (settings.layout !== 'deck' && innerWidth >= 1100 && !matchMedia('(pointer: coarse)').matches));
let view = DESK ? 'browse' : 'browse';           // 'browse' or 'grid' (typing numbers)
let online = false, syncing = false;
let items = {}, byPath = new Map(), kits = {};
let nav = [];
let query = '';
let sheetRefresh = null;

const atEvent = () => !!event;
const here = () => atEvent() ? MY_KIT : 'center';
const kitQty = (loc, id) => (kits[loc] && kits[loc].stock[id]) || 0;
const hereQty = it => atEvent() ? kitQty(MY_KIT, it.id) : it.qty;
const awayQty = id => Object.values(kits).reduce((s, k) => s + (k.stock[id] || 0), 0);
const awayList = id => Object.values(kits).filter(k => k.stock[id]).map(k => `${k.event || k.name} (${k.stock[id]})`);

// ---------- applying changes (must match apply in server/main.go) ----------
function applyOp(S, op) {
  const { st, pm, al, ks, ph, fo } = S;
  const movePh = (from, to) => { if (ph[from] && from !== to) { if (!ph[to]) ph[to] = ph[from]; delete ph[from]; } };
  const under = (k, pre) => k === pre || k.startsWith(pre + SEP);
  const R = id => { const seen = new Set(); while (al[id] && !seen.has(id)) { seen.add(id); id = al[id]; } return id; };
  const kit = loc => ks[loc] || (ks[loc] = { loc, name: '', event: '', active: false, stock: {} });
  const add = (loc, id, n, set) => {
    if (!st[id]) return;
    if (!loc || loc === 'center') { st[id].qty = set ? n : st[id].qty + n; return; }
    const k = kit(loc); const v = set ? n : (k.stock[id] || 0) + n;
    if (v) k.stock[id] = v; else delete k.stock[id];
  };
  const merge = (src, dst) => {
    st[dst].qty += src.qty;
    if (src.barcode && !st[dst].barcode) st[dst].barcode = src.barcode;
    for (const k of Object.values(ks)) if (k.stock[src.id] != null) {
      const v = (k.stock[dst] || 0) + k.stock[src.id]; delete k.stock[src.id];
      if (v) k.stock[dst] = v; else delete k.stock[dst];
    }
    movePh(key(src.path), key(st[dst].path));
    pm.delete(key(src.path)); delete st[src.id]; al[src.id] = dst;
  };
  const remove = id => { const it = st[id]; if (!it) return; pm.delete(key(it.path)); delete ph[key(it.path)]; delete st[id]; for (const k of Object.values(ks)) delete k.stock[id]; };
  switch (op.type) {
    case 'upsert': {
      const path = cleanPath(op.path); if (!path.length) return;
      const k = key(path), id = R(op.id), other = pm.get(k), cur = st[id];
      const bc = op.barcode == null ? '' : String(op.barcode);
      if (cur) {
        if (other && other !== id) { merge(cur, other); if (bc) st[other].barcode = bc; }
        else { pm.delete(key(cur.path)); movePh(key(cur.path), k); cur.path = path; pm.set(k, id); if (op.barcode != null) cur.barcode = bc; }
      } else if (other) { al[id] = other; if (bc) st[other].barcode = bc; }
      else { st[id] = { id, path, qty: 0, barcode: bc }; pm.set(k, id); }
      break;
    }
    case 'delta': add(op.loc, R(op.id), op.n, false); break;
    case 'set': add(op.loc, R(op.id), op.n, true); break;
    case 'move': { const id = R(op.id); if (!st[id]) return; add(op.from, id, -op.n, false); add(op.to, id, op.n, false); break; }
    case 'kit_info': {
      if (!op.loc || op.loc === 'center') return;
      const k = kit(op.loc);
      for (const f of ['name', 'event', 'active']) if (op[f] !== undefined) k[f] = op[f];
      if (op.started !== undefined) k.started = op.started / 1000;
      break;
    }
    case 'delete': remove(R(op.id)); break;
    case 'rename_prefix': {
      const from = cleanPath(op.from), to = cleanPath(op.to); if (!from.length || !to.length) return;
      for (const it of Object.values(st).sort((a, b) => a.id < b.id ? -1 : 1)) {
        if (!st[it.id] || !startsWith(it.path, from)) continue;
        const np = to.concat(it.path.slice(from.length)), nk = key(np), other = pm.get(nk);
        if (other && other !== it.id) merge(it, other);
        else { pm.delete(key(it.path)); it.path = np; pm.set(nk, it.id); }
      }
      const fk = key(from), tk = key(to);
      for (const pk of Object.keys(ph)) if (under(pk, fk)) { const nk = tk + pk.slice(fk.length); if (!ph[nk]) ph[nk] = ph[pk]; delete ph[pk]; }
      for (const pk of Object.keys(fo)) if (under(pk, fk)) { const nk = tk + pk.slice(fk.length); if (!(nk in fo)) fo[nk] = fo[pk]; delete fo[pk]; }
      break;
    }
    case 'delete_prefix': {
      const pre = cleanPath(op.path); if (!pre.length) return;
      for (const it of Object.values(st)) if (startsWith(it.path, pre)) remove(it.id);
      for (const pk of Object.keys(ph)) if (under(pk, key(pre))) delete ph[pk];
      for (const pk of Object.keys(fo)) if (under(pk, key(pre))) delete fo[pk];
      break;
    }
    case 'folder': {
      const p = cleanPath(op.path); if (!p.length) return;
      if (typeof op.sizes === 'boolean') fo[key(p)] = op.sizes; else delete fo[key(p)];
      break;
    }
    case 'photo': {
      const p = cleanPath(op.path); if (!p.length) return;
      if (op.photo) ph[key(p)] = op.photo; else delete ph[key(p)];
      break;
    }
  }
}

function recompute() {
  const S = { st: {}, pm: new Map(), al: Object.assign({}, serverAliases), ks: {}, ph: Object.assign({}, basePhotos), fo: Object.assign({}, baseFolders) };
  for (const it of Object.values(base)) { S.st[it.id] = { ...it, path: [...it.path] }; S.pm.set(key(it.path), it.id); }
  for (const [loc, k] of Object.entries(baseKits)) S.ks[loc] = { ...k, stock: { ...(k.stock || {}) } };
  for (const op of pending) applyOp(S, op);
  items = S.st; byPath = S.pm; kits = S.ks; photos = S.ph; folders = S.fo;
}

function push(op) { op.op_id = uid(); op.ts = Date.now(); pending.push(op); }
function persist() { save('inv.pending', pending); }
function commit() { persist(); recompute(); render(); if (sheetRefresh) sheetRefresh(); kickSync(); }

function logEvent(id, n) {
  if (!atEvent()) return;
  const e = event.log[id] || (event.log[id] = { sold: 0, added: 0 });
  if (n < 0) e.sold += -n; else e.added += n;
  save('inv.event', event);
}
function addDelta(id, n) {
  const loc = here();
  const lastOp = pending[pending.length - 1];
  if (lastOp && !lastOp.locked && lastOp.type === 'delta' && lastOp.id === id && lastOp.loc === loc) lastOp.n += n; // combine fast taps
  else push({ type: 'delta', id, n, loc });
  logEvent(id, n);
  commit();
}
function setQty(id, n) {
  const it = items[id]; if (!it) return;
  logEvent(id, n - hereQty(it));
  push({ type: 'set', id, n, loc: here() }); commit();
}
function packFromCenter(id, n) { push({ type: 'move', id, n, from: 'center', to: MY_KIT }); commit(); }

// ---------- sync with the center laptop ----------
async function sync() {
  const url = apiUrl('api/sync');
  if (!url) { online = false; renderSync(); return; }
  if (syncing) return; syncing = true; renderSync();
  try { await uploadPhotos(); } catch { }
  const batch = pending.slice(0, 1000);
  batch.forEach(o => { o.locked = true; }); // never merge into a change that may already have reached the laptop
  persist();
  try {
    const r = await net(url, { method: 'POST', timeout: 15000,
      body: JSON.stringify({ device: deviceName, device_id: deviceId, ops: batch.map(({ locked, ...o }) => o) }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const acked = new Set(j.acked || []);
    const changed = acked.size > 0 || j.version !== serverVersion;
    pending = pending.filter(o => !acked.has(o.op_id));
    if (changed) {
      base = {}; for (const it of j.items || []) base[it.id] = it;
      baseKits = j.kits || {}; serverAliases = j.aliases || {}; serverVersion = j.version; basePhotos = j.photos || {}; save('inv.photos', basePhotos); baseFolders = j.folders || {}; save('inv.folders', baseFolders);
      save('inv.base', base); save('inv.kits', baseKits); save('inv.aliases', serverAliases); save('inv.version', serverVersion);
    }
    persist();
    online = true; lastSync = Date.now(); save('inv.lastSync', lastSync);
    syncing = false;
    if (changed) { recompute(); render(); if (sheetRefresh) sheetRefresh(); } else renderSync();
    if (pending.length && batch.length === 1000) setTimeout(sync, 50);
    downloadPhotos();
    return true;
  } catch (e) {
    online = false; syncing = false; renderSync();
    return false;
  }
}
let kickTimer = null;
function kickSync() { clearTimeout(kickTimer); kickTimer = setTimeout(sync, 400); }
setInterval(sync, 5000);
window.addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

// ---------- photos: saved on each device so they show with no WiFi ----------
const idb = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('stockdeck', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('photos', mode); const out = fn(t.objectStore('photos')); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); };
  return {
    get: k => tx('readonly', s => s.get(k)),
    set: (k, v) => tx('readwrite', s => { s.put(v, k); }),
    all: async () => { const db = await open(); return new Promise((res) => { const out = {}; const r = db.transaction('photos').objectStore('photos').openCursor(); r.onsuccess = () => { const c = r.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); }; r.onerror = () => res(out); }); },
  };
})();
async function loadPhotoCache() { try { photoCache = await idb.all(); } catch { photoCache = {}; } }
async function savePhoto(path, dataUrl) {
  const id = 'p' + uid();
  photoCache[id] = dataUrl;
  try { await idb.set(id, dataUrl); } catch { }
  photoUploads.push(id); save('inv.photoUploads', photoUploads);
  push({ type: 'photo', path, photo: id }); commit();
}
function removePhoto(path) { push({ type: 'photo', path, photo: null }); commit(); }
async function uploadPhotos() {
  if (!photoUploads.length) return;
  for (const id of [...photoUploads]) {
    const data = photoCache[id] || await idb.get(id).catch(() => null);
    if (data) {
      const r = await net(apiUrl('api/photo'), { method: 'POST', body: JSON.stringify({ id, data }), timeout: 30000 });
      if (!r.ok) throw new Error('upload failed');
    }
    photoUploads = photoUploads.filter(x => x !== id); save('inv.photoUploads', photoUploads);
  }
}
let downloading = false;
async function downloadPhotos() {
  if (downloading) return; downloading = true;
  let got = 0;
  try {
    const need = [...new Set(Object.values(photos))].filter(id => !photoCache[id] && !(photoFail[id] > Date.now() - 60000));
    for (const id of need.slice(0, 25)) {
      try {
        const r = await net(apiUrl('api/photo/' + id), { timeout: 20000 });
        if (!r.ok) { photoFail[id] = Date.now(); continue; }
        const j = await r.json(); photoCache[id] = j.data; got++;
        idb.set(id, j.data).catch(() => { });
      } catch { photoFail[id] = Date.now(); break; }
    }
  } finally { downloading = false; }
  if (got) { render(); if (sheetRefresh) sheetRefresh(); }
}
// Which photo to show: the item's own, else its design/folder's (sizes share the shirt photo).
function photoOf(path) { for (let i = path.length; i > 0; i--) { const id = photos[key(path.slice(0, i))]; if (id) return id; } return null; }
function artFor(path, folder) {
  let id = photos[key(path)];
  if (!id && folder) { const pre = key(path) + SEP; for (const k in photos) if (k.startsWith(pre)) { id = photos[k]; break; } }
  return id || photoOf(path);
}
function photoSrc(id) {
  if (!id) return null;
  if (photoCache[id]) return photoCache[id];
  const u = apiUrl('api/photo/' + id + '.jpg');
  return IN_APP ? null : u;
}
// The photo for a shirt goes on the design, so every size shows it.
const photoTarget = it => (it.path.length > 1 && isSize(last(it.path))) ? it.path.slice(0, -1) : it.path;

// ---------- sizes: clothes have sizes, books / toys / games don't ----------
const SIZED_WORDS = /cloth|shirt|tee|polo|sweat|hood|jacket|coat|pant|jean|short|sock|hat|cap|dress|skirt|jersey|uniform|apparel|wear|shoe|sneaker/i;
const UNSIZED_WORDS = /book|novel|fiction|toy|game|puzzle|lego|doll|plush|stuffed|card|craft|art|supplies|music|movie|dvd/i;
function usesSizes(path) {
  for (let i = path.length; i > 0; i--) { const v = folders[key(path.slice(0, i))]; if (typeof v === 'boolean') return v; }
  for (let i = path.length - 1; i >= 0; i--) { if (UNSIZED_WORDS.test(path[i])) return false; if (SIZED_WORDS.test(path[i])) return true; }
  if (path.length) {
    const under = Object.values(items).filter(it => it.path[0] === path[0] && it.path.length > 1);
    if (under.length) return under.filter(it => isSize(last(it.path))).length / under.length >= 0.5;
  }
  return false;
}
// Is this folder a shirt design whose children are its sizes?
function isDesignPath(path) {
  const u = Object.values(items).filter(i => i.path.length > path.length && startsWith(i.path, path));
  if (!u.length) return usesSizes(path) && drafts.has(key(path)) && path.length >= 2 && !UNSIZED_WORDS.test(last(path)) && isLeafLevel(path);
  return u.every(i => i.path.length === path.length + 1) && u.filter(i => isSize(last(i.path))).length / u.length >= 0.6;
}
// A newly made empty folder inside a category whose other folders are designs counts as a design too.
function isLeafLevel(path) {
  const sib = Object.values(items).filter(i => i.path.length === path.length + 1 && startsWith(i.path, path.slice(0, -1)) && !startsWith(i.path, path));
  return sib.length > 0 && sib.filter(i => isSize(last(i.path))).length / sib.length >= 0.6;
}

// ---------- tree helpers ----------
const SIZE_ORDER = ['NB', 'PREEMIE', '0-3M', '3M', '3-6M', '6M', '6-9M', '6-12M', '9M', '12M', '12-18M', '18M', '18-24M', '24M',
  '2T', '3T', '4T', '5T', 'YXS', 'YS', 'YM', 'YL', 'YXL', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', 'XXXL', '4XL', '5XL', 'OS', 'ONE SIZE'];
const isSize = n => SIZE_ORDER.includes(n.toUpperCase()) || /^\d{1,2}(\.5)?$/.test(n) || /^\d{1,2}-\d{1,2}m?$/i.test(n) || /^\d{1,2}T$/i.test(n);
function cmpName(a, b) {
  const ia = SIZE_ORDER.indexOf(a.toUpperCase()), ib = SIZE_ORDER.indexOf(b.toUpperCase());
  if (ia >= 0 && ib >= 0) return ia - ib;
  if (ia >= 0) return 1; if (ib >= 0) return -1; // numeric kids sizes before adult letters
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}
function children(path) {
  const n = path.length, map = new Map();
  for (const it of Object.values(items)) {
    if (it.path.length <= n || !startsWith(it.path, path)) continue;
    const name = it.path[n];
    let c = map.get(name);
    if (!c) { c = { name, total: 0, mine: 0, leaf: null, sub: 0, tallied: 0 }; map.set(name, c); }
    c.total += it.qty; c.mine += kitQty(MY_KIT, it.id);
    if (it.path.length === n + 1) c.leaf = it; else c.sub++;
    if (sess && sess.counts[it.id] != null) c.tallied++;
  }
  for (const d of drafts) {
    const p = d.split(SEP);
    if (p.length === n + 1 && startsWith(p, path) && !map.has(p[n])) map.set(p[n], { name: p[n], total: 0, mine: 0, leaf: null, sub: 0, tallied: 0, draft: true });
  }
  return [...map.values()].sort((a, b) => cmpName(a.name, b.name));
}
const itemsUnder = path => Object.values(items).filter(it => startsWith(it.path, path));
const findBarcode = code => Object.values(items).find(it => it.barcode && it.barcode === code);
function pruneDrafts() {
  let ch = false;
  for (const d of [...drafts]) { const p = d.split(SEP); if (Object.values(items).some(it => startsWith(it.path, p) && it.path.length > p.length)) { drafts.delete(d); ch = true; } }
  if (ch) save('inv.drafts', [...drafts]);
}

const ICONS = { clothes: '👕', clothing: '👕', shirts: '👕', 't-shirts': '👕', 't-shirt': '👕', tees: '👕', sweaters: '🧶', sweater: '🧶', hoodies: '🧥', hoodie: '🧥', jackets: '🧥', coats: '🧥', pants: '👖', jeans: '👖', shoes: '👟', hats: '🧢', socks: '🧦', dresses: '👗', toys: '🧸', books: '📚', games: '🎲', puzzles: '🧩', 'board games': '🎲', fiction: '📖', 'non-fiction': '📘', kids: '🧒', 'stuffed animals': '🧸', cars: '🚗', dolls: '🪆', 'kids toys': '🧸' };
const iconFor = name => ICONS[name.toLowerCase()] || '📁';
const stockClass = q => q <= 0 ? 'out' : q <= settings.low ? 'low' : 'ok';

