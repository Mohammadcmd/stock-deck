'use strict';
/* Stock Deck screens.
   Tablets ("deck"): dark display-board, photo on a shelf, stock count on a hang tag.
   Laptop ("desk"): light, plain lists with the same tags. */

document.body.classList.add(DESK ? 'desk' : 'deck');
let gridMode = load('inv.gridMode', 'receive');
let quickSell = load('inv.quickSell', false);

// ---------- line icons ----------
const ICON = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  receive: '<path d="M12 3v11"/><path d="m7.5 9.5 4.5 4.5 4.5-4.5"/><path d="M4 16v4h16v-4"/>',
  remove: '<path d="M12 14V3"/><path d="M7.5 7.5 12 3l4.5 4.5"/><path d="M4 16v4h16v-4"/>',
  count: '<path d="M6 5v14M10 5v14M14 5v14M18 5v14"/><path d="M3.5 15.5 20.5 8.5"/>',
  type: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h1M10.5 10h1M14.5 10h1M17.5 10h.5M7 14h10"/>',
  scan: '<path d="M4 6v12M7 6v12M10.5 6v12M14 6v12M16.5 6v12M20 6v12"/>',
  event: '<path d="M2.5 20h19"/><path d="M12 5 4 20M12 5l8 15"/><path d="M12 5V3"/><path d="M10 20l2-5 2 5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sell: '<path d="M3 12.5V4h8.5L21 13.5 13.5 21z"/><circle cx="7.5" cy="8" r="1.4"/>',
  pack: '<path d="M3 7.5 12 3l9 4.5L12 12z"/><path d="M3 7.5v9L12 21l9-4.5v-9"/><path d="M12 12v9"/>',
  back: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
  camera: '<path d="M4 8h3.5l2-3h5l2 3H20v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  more: '<circle cx="5.5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18.5" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.5M4 12h.5M4 18h.5"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  sheet: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M4 9h16M4 15h16M10 3v18"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4"/><path d="M12 8v4.5l3 2"/>',
  warn: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5"/><rect x="13.5" y="4" width="6.5" height="6.5"/><rect x="4" y="13.5" width="6.5" height="6.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>',
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n] || ''}</svg>`;

const KIND = {
  receive: { verb: 'Receive', bar: 'Receiving', icon: 'receive', hint: 'Tap a size once for each piece that arrived.', done: 'Add to stock', doneMsg: n => `Added ${plural(n, 'piece')} to stock` },
  remove: { verb: 'Take out', bar: 'Taking out', icon: 'remove', hint: 'Tap a size once for each piece going out: sold, given away or damaged.', done: 'Take out of stock', doneMsg: n => `Took ${plural(n, 'piece')} out of stock` },
  count: { verb: 'Count', bar: 'Counting', icon: 'count', hint: 'Tap once per piece on the shelf, or hold a tile to type a number.', done: 'Save counts', doneMsg: n => `Saved counts, ${plural(n, 'number')} changed` },
  pack: { verb: 'Pack', bar: 'Packing', icon: 'pack', hint: 'Tap once for each piece you put in the box, or hold a tile to type a number.', done: 'Take these with me', doneMsg: n => `Packed ${plural(n, 'piece')}` },
};

// ---------- pictures: a drawn icon when there's no photo ----------
const PICS = {
  tshirt: '<path d="M8.5 3.5 3.5 6l1.8 4 2.7-1.2V20.5h8V8.8l2.7 1.2 1.8-4-5-2.5c-.6 1.4-1.9 2.2-3.5 2.2s-2.9-.8-3.5-2.2z"/>',
  longsleeve: '<path d="M8.5 3.5 5 5.2 2.5 17l3 .6L8 9.5v11h8v-11l2.5 8.1 3-.6L19 5.2l-3.5-1.7c-.6 1.4-1.9 2.2-3.5 2.2s-2.9-.8-3.5-2.2z"/>',
  sweater: '<path d="M8.5 3.5 5 5.2 2.5 17l3 .6L8 9.5v11h8v-11l2.5 8.1 3-.6L19 5.2l-3.5-1.7c-.6 1.4-1.9 2.2-3.5 2.2s-2.9-.8-3.5-2.2z"/><path d="M8 18.3h8M9.6 3.9c.7.8 1.5 1.2 2.4 1.2s1.7-.4 2.4-1.2"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9 7.5h6"/>',
  bag: '<path d="M5 8.5h14l-1.2 12H6.2z"/><path d="M9 8.5V6.5a3 3 0 0 1 6 0v2"/>',
  puzzle: '<path d="M4 8h3.5a2 2 0 1 1 4 0H15v3.5a2 2 0 1 1 0 4V19h-3.5a2 2 0 1 0-4 0H4v-3.5a2 2 0 1 0 0-4z"/>',
  flag: '<path d="M5.5 21V3.5"/><path d="M5.5 4h12l-2.5 4 2.5 4h-12"/>',
  soap: '<rect x="4" y="11" width="16" height="9.5" rx="3"/><circle cx="9" cy="6.5" r="2"/><circle cx="14.5" cy="5" r="1.3"/><circle cx="15.8" cy="8.6" r="1"/>',
  toy: '<circle cx="12" cy="12" r="8.5"/><path d="M3.8 10.2c3.2 1.6 6.8 1.9 10.2.8M8.5 4.3c2.2 2.5 3.4 5.7 3.4 9.2M20.1 13c-2.6-.2-5 .8-6.9 2.7"/>',
  pin: '<circle cx="12" cy="10" r="6.5"/><path d="M12 16.5V21"/>',
  box: '<path d="m3.5 7.5 8.5-4 8.5 4v9l-8.5 4-8.5-4z"/><path d="m3.5 7.5 8.5 4 8.5-4M12 11.5v9"/>',
  shelf: '<path d="M3.5 21V4.5h17V21M3.5 12.5h17M7 12.5V8.5h3v4M13.5 12.5V9.5h3v3M7 21v-4.5h4V21"/>',
  tag: '<path d="M3.5 12V4h8l9 9-8 8z"/><circle cx="7.6" cy="7.6" r="1.4"/>',
};
const PIC_RULES = [
  [/old design/i, 'box'], [/long ?sleeve/i, 'longsleeve'], [/sweater|crewneck|hood|sweatshirt|jacket/i, 'sweater'],
  [/shirt|tee\b|t-shirt|tank|jersey/i, 'tshirt'], [/book|journal|coloring|workbook|novel/i, 'book'],
  [/tote|bag/i, 'bag'], [/puzzle/i, 'puzzle'], [/flag|banner/i, 'flag'], [/soap|candle|oil/i, 'soap'],
  [/\bpins?\b|sticker|button|keychain/i, 'pin'], [/toy|ball|game|monopoly|doll|kite/i, 'toy'],
  [/cloth|apparel|wear/i, 'tshirt'], [/accessor/i, 'bag'],
];
function picFor(path) {
  for (let i = path.length - 1; i >= 0; i--) {
    const s = path[i]; if (!s || isSize(s)) continue;
    for (const [re, k] of PIC_RULES) if (re.test(s)) return k;
  }
  return 'tag';
}
const picSvg = (name, cls = 'pic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${PICS[name] || PICS.tag}</svg>`;

// ---------- cards: photo on a shelf, count on a hang tag ----------
function hue(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
function artInner(path, folder) {
  const src = photoSrc(artFor(path, folder));
  if (src) return `<img src="${src}" alt="" loading="lazy" draggable="false">`;
  // no photo: a drawn picture of what it is (shirt, book, bag...), tinted by its category
  return `<span class="ph" style="--h:${hue(path.slice(0, 2).join('/'))}">${typeof picSvg === 'function' ? picSvg(picFor(path)) : esc((last(path) || '?').slice(0, 1).toUpperCase())}</span>`;
}
function card({ cls = '', attrs: at = '', path, folder, title, sub, tag, tagCls = '', big }) {
  const spot = locOf(path);
  return `<button class="card ${cls}" ${at}>
    <span class="art">${artInner(path, folder)}${spot && (!folder || (attrs[key(path)] || {}).loc) ? `<span class="spot">${esc(spot)}</span>` : ''}</span>
    ${tag != null ? `<span class="tag ${tagCls}"><b>${tag}</b></span>` : ''}
    <span class="label">${big ? `<span class="t big">${esc(big)}</span>` : `<span class="t">${esc(title)}</span>`}${sub ? `<span class="s">${sub}</span>` : ''}</span>
  </button>`;
}
function folderCard(c, path) {
  let sub;
  const n = c.sub + (c.leaf ? 1 : 0);
  if (sess) sub = `${c.tallied} of ${n} done`;
  else if (atEvent()) sub = c.mine ? `${c.mine} with you` : `None with you`;
  else sub = c.draft ? 'Empty' : `${plural(n, isDesignPath(path) ? 'size' : 'item')}, ${c.total} in stock`;
  return card({ cls: `bin ${atEvent() && !sess && !c.mine ? 'none' : ''}`, attrs: `data-folder="${esc(c.name)}"`, path, folder: true, title: c.name, sub });
}
function leafCard(it, showPath) {
  const name = last(it.path), size = isSize(name) && !showPath;
  const base = { attrs: `data-item="${it.id}"`, path: it.path, folder: false, title: showPath && isSize(name) ? `${it.path[it.path.length - 2]} ${name}` : name, big: size ? name : '' };
  if (sess) {
    const c = sess.counts[it.id], k = sess.kind;
    const shown = c == null ? null : (k === 'receive' ? '+' + c : k === 'remove' ? '−' + c : c);
    const info = { receive: `${it.qty} now`, remove: `${it.qty} now`, count: `System says ${it.qty}`, pack: `${it.qty} at the center${typeof packSuggestion === 'function' && packSuggestion(it.id) ? `. Bring about ${packSuggestion(it.id)}` : ''}` }[k];
    return card({ ...base, cls: `item tally ${c == null ? '' : 'done'} ${size ? 'size' : ''}`, tag: shown, tagCls: 'tally', sub: info });
  }
  if (atEvent()) {
    const mine = kitQty(MY_KIT, it.id);
    if (!mine) return card({ ...base, cls: `item none ${size ? 'size' : ''}`, tag: '0', tagCls: 'gone', sub: `None with you today. ${it.qty} at the center` });
    const pr = priceOf(it.path);
    return card({ ...base, cls: `item ${size ? 'size' : ''}`, tag: mine, tagCls: stockClass(mine), sub: `${pr != null ? `<b>${money(pr)}</b>. ` : '<b>No price.</b> '}${it.qty} at the center` });
  }
  const away = awayQty(it.id);
  return card({ ...base, cls: `item ${size ? 'size' : ''}`, tag: it.qty, tagCls: stockClass(it.qty),
    sub: (it.qty <= 0 ? 'Out of stock' : it.qty <= settings.low ? 'Running low' : 'In stock') + (away ? `, ${away} out at events` : '') });
}
const addCard = () => `<button class="card add" data-add="1"><span class="art">${ic('plus', 'big')}</span><span class="label"><span class="t">Add</span><span class="s">${addWhat()}</span></span></button>`;
function addWhat() {
  if (!nav.length) return 'A category';
  if (isDesignPath(nav)) return 'Sizes';
  return usesSizes(nav) ? 'A design or folder' : 'Items or a folder';
}

// ---------- main render ----------
function render() {
  pruneDrafts();
  document.body.classList.toggle('kiosk-on', typeof kioskOn === 'function' && kioskOn());
  renderSide(); renderTop(); renderSync(); renderSessBar();
  if (typeof renderStage === 'function') renderStage();
  if (typeof renderCart === 'function') renderCart();
  const g = $('#grid');
  if (query.trim()) { g.className = 'searchview'; g.innerHTML = renderSearch(); return; }
  const moved = screenKey() !== lastScreen; lastScreen = screenKey();
  if (typeof PAGES !== 'undefined' && PAGES[view]) { g.className = 'pageview'; PAGES[view](g); }
  else if (view === 'grid') { g.className = 'matrixview'; renderMatrix(g); }
  else if (typeof kioskOn === 'function' && kioskOn()) { renderKiosk(g); return; } // 3.17: start screen and its simple flows (start.js)
  else if (typeof packOn === 'function' && packOn()) { renderPacking(g); return; } // step 1 of an event: packing
  else if (typeof registerOn === 'function' && registerOn()) { renderRegister(g); return; } // 3.15: Square-style register (register.js)
  else if (typeof guidedOn === 'function' && guidedOn()) { renderGuided(g); return; } // the guided screens animate themselves
  else { g.className = DESK ? 'deskview' : 'deckview'; g.innerHTML = DESK ? renderDesk() : renderDeck(); }
  if (moved && !query.trim()) enterScreen(g);
}
// A new screen slides in a touch; a refresh from a sync does not.
let lastScreen = '';
function screenKey() {
  let g = '';
  try { g = gridMode + '|' + gridLoc; } catch (e) { } // these come from a later file and may not exist yet
  return view + '|' + nav.join('/') + '|' + g;
}
function enterScreen(el) {
  if (REDUCED_MOTION) return;
  el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
}
const REDUCED_MOTION = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
// The sheet that just closed drops away instead of vanishing. A copy does the animation, so the
// real one is free at once for whatever opens next.
function sheetLeaves() {
  if (REDUCED_MOTION) return;
  const sh = $('#sheet'); if (!sh.firstChild) return;
  const ghost = document.createElement('div'); ghost.className = 'modalghost'; ghost.setAttribute('aria-hidden', 'true');
  const c = sh.cloneNode(true); c.removeAttribute('id');
  c.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); c.querySelectorAll('video').forEach(v => v.remove());
  c.scrollTop = sh.scrollTop;
  ghost.appendChild(c); document.body.appendChild(ghost);
  setTimeout(() => ghost.remove(), 200);
}
// A big green tick when a sale is saved, so the volunteer knows it worked without reading.
function celebrate(title, sub) {
  try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) { }
  if (REDUCED_MOTION) return;
  const el = document.createElement('div'); el.className = 'cele'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<span class="celeTick"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-15"/></svg></span><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}
// Numbers that count up to their value (for the event summary).
function countUp(root) {
  if (REDUCED_MOTION) return;
  root.querySelectorAll('[data-count]').forEach(el => {
    const end = +el.dataset.count, cash = el.dataset.money === '1', t0 = performance.now(), dur = 650;
    const fmt = v => (v < 0 ? '-' : '') + (cash ? '$' : '') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const show = v => { el.textContent = fmt(Math.round(v)); };
    const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); show(end * e); if (k < 1) requestAnimationFrame(step); else el.textContent = fmt(Math.round(end * 100) / 100); };
    show(0); requestAnimationFrame(step);
  });
}
function renderSearch() {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const res = Object.values(items).filter(it => { const hay = (it.path.join(' ') + ' ' + it.barcode).toLowerCase(); return terms.every(t => hay.includes(t)); }).sort(byName);
  if (!res.length) return `<p class="empty">Nothing matches “${esc(query)}”. Try fewer words, or the size on its own.</p>`;
  return `<h2 class="sec">${plural(res.length, 'match', 'matches')} for “${esc(query)}”</h2><div class="cardgrid">${res.slice(0, 200).map(it => leafCard(it, true)).join('')}</div>`;
}
function hero(path) {
  const all = itemsUnder(path);
  const center = all.reduce((s, i) => s + i.qty, 0), mine = all.reduce((s, i) => s + kitQty(MY_KIT, i.id), 0), away = all.reduce((s, i) => s + awayQty(i.id), 0);
  const design = isDesignPath(path);
  const big = atEvent() ? `<b>${mine}</b> with you` : `<b>${center}</b> at the center`;
  const small = atEvent() ? `${center} at the center` : (away ? `${away} out at events` : '');
  const tags = [isRetired(path) ? (all.some(i => i.qty > 0) ? 'Old design, some turned up' : 'Old design, none in stock') : '', needsCount(path) ? 'Needs a count' : '', (dealOf(path) ? `Deal: ${dealOf(path).d.n} for ${money(dealOf(path).d.price)}` : '')].filter(Boolean);
  const note = isLeader() && (tags.length || noteOf(path)) ? `<p class="heronote">${tags.map(t => `<b>${esc(t)}</b>`).join('')}${noteOf(path) ? `<span>${esc(noteOf(path))}</span>` : ''}</p>` : '';
  return `${note}<section class="hero">
    ${isLeader() ? `<button class="hero-photo" data-act="photoHere" title="Photo">${artInner(path, true)}${photos[key(path)] ? '' : `<span class="addph">${ic('camera')}Add photo</span>`}</button>` : `<div class="hero-photo">${artInner(path, true)}</div>`}
    <div class="hero-info"><h1>${esc(last(path))}</h1>
      <p class="hero-stats">${big}${small ? `<span>${small}</span>` : ''}</p>
      ${!isLeader() ? (priceOf(path) != null ? `<p class="hero-price">${money(priceOf(path))}${locOf(path) ? `<span>Spot ${esc(locOf(path))}</span>` : ''}</p>` : '') : `<div class="hero-btns">
        ${atEvent() || sess ? '' : `<button class="hbtn" data-act="typeHere">${ic('type')}Type numbers</button>`}
        ${photos[key(path)] ? `<button class="hbtn" data-act="photoHere">${ic('camera')}Change photo</button>` : ''}
        ${atEvent() ? '' : `<button class="hbtn" data-act="priceHere">${ic('sell')}${ownPrice(path) != null ? money(ownPrice(path)) : priceOf(path) != null ? money(priceOf(path)) : 'Set price'}</button><button class="hbtn" data-act="locHere">${ic('grid')}${locOf(path) ? 'Spot ' + esc(locOf(path)) : 'Set spot'}</button>`}
        <button class="hbtn" data-act="folderMenu">${ic('more')}${design ? 'Design settings' : 'Folder settings'}</button></div>`}</div></section>`;
}
function renderDeck() {
  const kids = children(nav);
  let html = '';
  if (nav.length) html += hero(nav);
  else if (atEvent() && !sess) {
    const mine = Object.entries(kits[MY_KIT]?.stock || {}).map(([id]) => items[id]).filter(Boolean).sort(byName);
    html += `<h2 class="sec">With you at ${esc(event.name)}</h2>` +
      (mine.length ? `<div class="shelf">${mine.map(it => leafCard(it, true)).join('')}</div>` : `<p class="empty">Nothing packed yet. Tap Pack on the left and tap each piece you put in the box.</p>`);
    html += `<h2 class="sec">Everything at the center</h2>`;
  } else {
    const low = Object.values(items).filter(i => i.qty <= settings.low && !shelved(i)).sort((a, b) => a.qty - b.qty || byName(a, b));
    if (low.length && !sess) html += `<h2 class="sec">Running low</h2><div class="shelf">${low.slice(0, 30).map(it => leafCard(it, true)).join('')}</div>`;
    html += `<h2 class="sec">Categories</h2>`;
    if (!kids.length) html += `<p class="empty">Nothing here yet. Tap Add to make your first category, like Shirts, Toys or Books. Or open Menu, then Import a list.</p>`;
  }
  html += `<div class="cardgrid">${kids.map(c => (c.leaf && !c.sub) ? leafCard(c.leaf, false) : folderCard(c, nav.concat(c.name))).join('')}${(!atEvent() || sess) && isLeader() ? addCard() : ''}</div>`;
  return html;
}

// ----- laptop layout -----
function dcard(path, leaves, isSingle) {
  const ppath = isSingle ? leaves[0].path : path;
  const src = photoSrc(artFor(ppath, !isSingle));
  const sorted = isSingle ? leaves : leaves.slice().sort((a, b) => cmpName(last(a.path), last(b.path)));
  const total = leaves.reduce((s, i) => s + i.qty, 0), away = leaves.reduce((s, i) => s + awayQty(i.id), 0);
  return `<div class="dcard">
    <button class="dimg ${src ? 'hasimg' : ''}" data-act="photoFor" data-p="${encP(ppath)}" title="Add or change the photo">${src ? `<img src="${src}" alt="">` : `${ic('camera')}<span>Add photo</span>`}</button>
    <div class="dbody">
      ${isSingle ? `<div class="dname">${esc(last(path))}</div>` : `<button class="dname link" data-nav="${encP(path)}">${esc(last(path))}</button>`}
      <div class="dmeta"><button class="metabtn ${priceOf(ppath) == null ? 'missing' : ''}" data-act="priceFor" data-p="${encP(ppath)}">${priceOf(ppath) != null ? money(priceOf(ppath)) : 'No price'}</button><button class="metabtn" data-act="locFor" data-p="${encP(ppath)}">${locOf(ppath) ? 'Spot ' + esc(locOf(ppath)) : 'No spot'}</button>${isSingle && leaves[0].barcode ? `<span class="muted small">Barcode ${esc(leaves[0].barcode)}</span>` : ''}</div>
      <div class="chips">${sorted.map(it => `<button class="sz ${stockClass(it.qty)}" data-item="${it.id}" title="${esc(it.path.join(' / '))}">${isSingle ? '' : `<b>${esc(last(it.path))}</b>`}<span>${it.qty}</span>${awayQty(it.id) ? `<i title="out at events">+${awayQty(it.id)}</i>` : ''}</button>`).join('')}</div>
    </div>
    <div class="dtotal"><b>${total}</b><small>${isSingle ? 'in stock' : 'in stock, all sizes'}${away ? `<br>${away} out at events` : ''}</small></div>
    <button class="dtrash" data-act="delFor" data-p="${encP(ppath)}" data-single="${isSingle ? 1 : ''}" title="Delete ${esc(last(path))}" aria-label="Delete ${esc(last(path))}">${ic('trash')}</button></div>`;
}
function renderDesk() {
  const kids = children(nav);
  const all = itemsUnder(nav), pieces = all.reduce((s, i) => s + i.qty, 0);
  let html = `<div class="d-head"><div><h1>${esc(last(nav) || 'Inventory')}</h1>
    <p class="d-sub">${pieces} pieces in stock${nav.length ? ` in ${esc(last(nav))}` : ''}${nav.length ? (usesSizes(nav) ? '. Items here have sizes.' : '. Items here have no sizes.') : ''}</p></div>
    <div class="d-actions"><button class="btn primary" data-add="1">${ic('plus')}Add ${esc(addWhat().toLowerCase())}</button>${nav.length ? `<button class="btn" data-act="typeHere">${ic('type')}Type numbers</button><button class="btn" data-act="folderMenu">${ic('more')}Settings</button>` : ''}</div></div>`;
  if (nav.length && isDesignPath(nav)) return html + `<div class="dlist">${dcard(nav, itemsUnder(nav), false)}</div>`;
  const folders = [], designs = [], singles = [];
  for (const c of kids) {
    const p = nav.concat(c.name);
    if (c.leaf && !c.sub) singles.push(c.leaf);
    else if (isDesignPath(p) && !c.draft) designs.push(p);
    else folders.push(c);
  }
  if (folders.length) html += `<h2 class="sec">${nav.length ? 'Folders' : 'Categories'}</h2><div class="cardgrid small">${folders.map(c => folderCard(c, nav.concat(c.name))).join('')}</div>`;
  if (designs.length) html += `<h2 class="sec">Designs</h2><div class="dlist">${designs.map(p => dcard(p, itemsUnder(p), false)).join('')}</div>`;
  if (singles.length) {
    if (nav.length && singles.filter(i => isSize(last(i.path))).length / singles.length >= 0.6) html += `<div class="dlist">${dcard(nav, singles, false)}</div>`;
    else html += `<h2 class="sec">Items</h2><div class="dlist">${singles.sort(byName).map(it => dcard(it.path, [it], true)).join('')}</div>`;
  }
  if (!kids.length) html += `<p class="empty">Nothing here yet. Use Add to create ${nav.length ? 'items' : 'your first category'}, or Receive shipment on the left to type a whole box in at once.</p>`;
  return html;
}

// ---------- side navigation ----------
let deskInfo = null;
function renderSide() {
  const s = $('#side');
  if (DESK) {
    const nb = (act, icon, label, on, extra = '') => `<button class="nav ${on ? 'on' : ''}" data-act="${act}">${ic(icon)}<span>${label}</span>${extra}</button>`;
    const top = children([]).filter(c => !c.leaf || c.sub);
    const g = view === 'grid';
    const out = Object.values(kits).filter(k => k.active || Object.keys(k.stock).length).length;
    const low = Object.values(items).filter(i => i.qty <= settings.low && !shelved(i)).length;
    const tags = Object.values(tagQ).reduce((a, b) => a + b, 0);
    const noPrice = new Set(Object.values(items).filter(i => priceOf(i.path) == null && !shelved(i)).map(i => key(photoTarget(i)))).size;
    const today = typeof eventList === 'function' ? eventList().filter(e => e.date === todayStr()).length : 0;
    const more = deskMore;
    const inInv = view === 'browse' || g;
    // Shopify-style: six sections; the open section shows its pages underneath.
    const sec = ['dhome'].includes(view) ? 'home'
      : ['browse', 'items', 'prices', 'needcount', 'locs', 'tags'].includes(view) || g ? 'items'
      : ['sales', 'tx', 'discounts'].includes(view) ? 'sales'
      : ['events'].includes(view) ? 'events'
      : ['pos', 'vendors', 'stockreport', 'order'].includes(view) ? 'buy' : '';
    const itemsAct = typeof ACT !== 'undefined' && ACT.pItems ? 'pItems' : 'inventory';
    const sub = (act, label, on, extra = '') => `<button class="nav subnav ${on ? 'on' : ''}" data-act="${act}"><span>${label}</span>${extra}</button>`;
    const badge = n => n ? `<em>${n}</em>` : '';
    s.innerHTML = `<div class="logo"><span class="logo-mark">${ic('sell')}</span><div><b>PACC Store</b><small>Stock Deck</small></div></div>
      <nav class="navlist">
      <button class="nav navstart ${view === 'kiosk' ? 'on' : ''}" data-act="kiosk">${ic('sell')}<span>Start screen</span></button>
      ${nb('dHome', 'home', 'Home', sec === 'home')}
      ${nb(itemsAct, 'grid', 'Items', sec === 'items' && !g && (view === 'items' || view === 'browse'))}
      ${sec === 'items' ? `<div class="subs">
        ${sub('gReceive', 'Add stock', g && gridMode === 'receive' && !gridLoc)}
        ${sub('gCount', 'Count shelf', g && gridMode === 'count')}
        ${sub('gRemove', 'Take out', g && gridMode === 'remove' && !gridLoc)}
        ${sub('pTags', 'Print stickers', view === 'tags', badge(tags))}
        ${sub('pLocs', 'Locations', view === 'locs')}
        ${sub('pPrices', 'Missing prices', view === 'prices', badge(noPrice))}
        ${top.length && (view === 'browse') ? `<div class="navsec">Categories</div>${top.map(c => `<button class="nav subnav cat ${nav[0] === c.name ? 'on' : ''}" data-nav="${encP([c.name])}"><span>${esc(c.name)}</span></button>`).join('')}` : ''}
      </div>` : ''}
      ${nb('pSales', 'history', 'Sales', sec === 'sales' && view === 'sales')}
      ${sec === 'sales' ? `<div class="subs">${sub('pTx', 'Transactions', view === 'tx')}${sub('pDiscounts', 'Discounts', view === 'discounts')}</div>` : ''}
      ${nb('pEvents', 'event', 'Events', sec === 'events', today ? '<em>today</em>' : '')}
      ${sec === 'events' ? `<div class="subs">${sub('events', 'Tablets at events', false, badge(out))}</div>` : ''}
      ${nb('pPOs', 'receive', 'Purchasing', sec === 'buy' && view === 'pos')}
      ${sec === 'buy' ? `<div class="subs">${sub('pVendors', 'Vendors', view === 'vendors')}${sub('pStockReport', 'Stock value', view === 'stockreport')}${sub('pOrder', 'Order more', view === 'order')}${sub('low', 'Running low', false, badge(low))}</div>` : ''}
      </nav>
      <div class="navfoot">
      <button class="nav ${more ? 'open' : ''}" data-act="deskMore" aria-expanded="${more}">${ic('file')}<span>Data and backups</span>${ic(more ? 'arrowLeft' : 'more')}</button>
      ${more ? `<div class="subs">${sub('import', 'Import a list')}${sub('export', 'Export to CSV')}${sub('sheetSetup', 'Google Sheet backup')}${sub('history', 'History')}</div>` : ''}
      ${nb('menu', 'gear', 'Settings')}
      </div>
      <div class="sidefoot">${deskInfo && deskInfo.ips && deskInfo.ips[0] ? `Tablets connect to<b>${esc(deskInfo.ips[0])}</b>` : ''}</div>`;
    return;
  }
  const rb = (act, icon, label, on, extra = '') => `<button class="rail ${on ? 'on' : ''} ${extra}" data-act="${act}">${ic(icon)}<small>${label}</small></button>`;
  const k = sess && sess.kind;
  const L = isLeader();
  const tail = L ? rb('menu', 'menu', 'Menu') + rb('leaderDone', 'lock', 'Done', false, 'lead') : rb('leader', 'unlock', 'Leader');
  let html = rb('home', 'home', 'Home', !nav.length && !k && view === 'browse');
  if (atEvent()) {
    html += (L ? rb('pack', 'pack', 'Pack', k === 'pack') : '') + rb('scan', 'scan', 'Scan') +
      `<span class="railgap"></span>` + tail; // the stage bar has Pack more and We're back
  } else {
    html += (L ? rb('sell', 'sell', 'Sell', typeof centerSell !== 'undefined' && centerSell && !k) : '') +
      (L ? rb('receive', 'receive', 'Receive', k === 'receive') + rb('remove', 'remove', 'Take out', k === 'remove') + rb('count', 'count', 'Count', k === 'count') + rb('type', 'type', 'Type', view === 'grid') : '') +
      rb('scan', 'scan', 'Scan') + `<span class="railgap"></span>` + tail; // the stage bar has Going to an event?
  }
  s.innerHTML = `<div class="rail-logo"><span class="logo-mark">${ic('sell')}</span></div>${html}`;
}
function renderTop() {
  const parts = [`<button class="crumb" data-depth="0">${!DESK && typeof kioskOn === 'function' && kioskOn() ? 'PACC Store' : DESK ? ({ dhome: 'Home', kiosk: 'Start screen', items: 'Items', sales: 'Sales', stockreport: 'Stock value', vendors: 'Vendors', pos: 'Purchase orders', events: 'Events', tx: 'Transactions', needcount: 'Needs a count', prices: 'Missing prices', discounts: 'Discounts', locs: 'Locations', tags: 'Print stickers', order: 'Order more' }[view] || 'Inventory') : 'Home'}</button>`];
  nav.forEach((s, i) => parts.push(`<span class="sep">/</span><button class="crumb" data-depth="${i + 1}">${esc(s)}</button>`));
  $('#crumbs').innerHTML = parts.join('');
  $('#backBtn').hidden = !nav.length;
  if (window.renderFab) renderFab();
  const c = $('#crumbs'); c.scrollLeft = c.scrollWidth;
  $('#evChip').innerHTML = atEvent() && DESK ? `<button class="evchip" data-act="eventEnd">At ${esc(event.name)}</button>` : ''; // tablets show the stage bar instead
  document.body.classList.toggle('at-event', atEvent());
  const b = $('#banner');
  if (DESK && atEvent() && !sess && !(typeof guidedOn === 'function' && guidedOn())) {
    const n = Object.values(kits[MY_KIT]?.stock || {}).reduce((a, x) => a + Math.max(0, x), 0);
    b.hidden = false; b.className = quickSell ? 'evbanner quick' : 'evbanner';
    b.className = 'evbanner';
    b.innerHTML = `<b>${plural(n, 'piece')} with you at ${esc(event.name)}.</b> Tap items (or scan them) to add them to the sale, then press Checkout.`;
  } else b.hidden = true;
}
function renderSync() {
  const p = $('#syncPill'); const n = pending.length + photoUploads.length;
  let cls = 'off', txt = 'Offline';
  if (IN_APP && !settings.server) { cls = 'off'; txt = 'Not connected'; }
  else if (syncing && n) { cls = 'busy'; txt = `Sending ${n}`; }
  else if (online) { cls = 'ok'; txt = n ? `${n} to send` : 'Synced'; }
  else if (n) txt = `Offline, ${n} saved here`;
  p.className = 'status ' + cls; p.innerHTML = `<i></i>${txt}`;
  document.body.classList.toggle('is-offline', !DESK && !online && !(IN_APP && !settings.server)); // the calm offline strip (start.css)
}
function renderSessBar() {
  const bar = $('#countBar');
  document.body.classList.toggle('in-sess', !!sess);
  if (!sess) { bar.hidden = true; return; }
  const K = KIND[sess.kind], n = Object.keys(sess.counts).length, pcs = Object.values(sess.counts).reduce((a, b) => a + b, 0);
  bar.hidden = false; bar.className = 'sess-' + sess.kind;
  bar.innerHTML = `<div class="sb-l">${ic(K.icon, 'big')}<div><b>${K.bar}${sess.kind === 'pack' && event ? ' for ' + esc(event.name) : ''}: ${sess.kind === 'count' ? plural(n, 'item') + ' counted' : plural(pcs, 'piece')}</b><div class="small">${K.hint}</div></div></div>
    <div class="sb-r">${sess.kind === 'receive' ? `<button class="btn" data-act="import">Import a list</button>` : ''}<button class="btn" data-act="cancelSess">Cancel</button><button class="btn primary" data-act="review">Review and finish</button></div>`;
}
function tick() { const c = $('#clock'); if (c) c.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
setInterval(tick, 20000);

// ---------- typing grid ----------
let gridLayout = null, extraRows = [], extraCols = [], gridVals = {}, gridFor = '';
function gridModel() {
  if (gridLoc) return { layout: 'list', rows: Object.values(items).filter(it => locOf(it.path) === gridLoc).map(it => it.path).sort((a, b) => a.join(' ').localeCompare(b.join(' '), undefined, { numeric: true })), cols: ['How many'] };
  const leaves = itemsUnder(nav).filter(it => it.path.length > nav.length);
  const sizeLike = leaves.filter(it => isSize(last(it.path))).length;
  const draftRows = [...drafts].map(d => d.split(SEP)).filter(p => p.length > nav.length && startsWith(p, nav));
  const layout = gridLayout || (leaves.length ? (sizeLike / leaves.length >= 0.6 ? 'matrix' : 'list') : (usesSizes(nav) ? 'matrix' : 'list'));
  if (layout === 'matrix') {
    const rows = new Map(), cols = new Set(extraCols);
    for (const it of leaves) { if (!isSize(last(it.path)) && sizeLike) continue; /* books, toys: no size columns; open their folder for a list */ const rp = it.path.slice(0, -1); if (rp.length < nav.length) continue; const k = key(rp); if (!rows.has(k)) rows.set(k, rp); cols.add(last(it.path)); }
    for (const p of draftRows.concat(extraRows)) { const k = key(p); if (!rows.has(k) && !byPath.has(k)) rows.set(k, p); }
    let colList = [...cols].sort(cmpName); if (!colList.length) colList = ['S', 'M', 'L', 'XL'];
    return { layout, rows: [...rows.values()].sort((a, b) => a.join(' ').localeCompare(b.join(' '), undefined, { numeric: true })), cols: colList };
  }
  const rowList = leaves.map(it => it.path).concat(extraRows.filter(p => !byPath.has(key(p)))).sort((a, b) => a.join(' ').localeCompare(b.join(' '), undefined, { numeric: true }));
  return { layout, rows: rowList, cols: ['How many'] };
}
const cellPath = (m, row, col) => m.layout === 'matrix' ? row.concat(col) : row;
function renderMatrix(g) {
  if (gridFor !== key(nav) + (gridLoc || '')) { extraRows = []; extraCols = []; gridVals = {}; gridLayout = null; gridFor = key(nav) + (gridLoc || ''); }
  if (gridMode === 'pack' && !atEvent()) gridMode = 'receive';
  const m = gridModel();
  const modes = [['receive', 'Receive shipment', 'Adds to what you have'], ['remove', 'Take out', 'Sold, given away, damaged'], ['count', 'Count shelf', 'Replaces the numbers']];
  if (atEvent()) modes.push(['pack', 'Pack for event', `Moves pieces to ${event.name}`]);
  const rel = p => gridLoc ? p.join(' / ') : (p.slice(nav.length).join(' / ') || last(p) || 'Home');
  const hasVals = Object.values(gridVals).some(v => v !== '');
  let html = gridLoc ? `<div class="mx-head"><h1>Spot ${esc(gridLoc)}</h1><p class="muted">Everything kept at ${esc(gridLoc)}. <button class="linkbtn" id="gLocOff">Show by category instead</button></p></div>` : `<div class="mx-head"><h1>${esc(last(nav) || 'All inventory')}</h1>${nav.length ? '' : '<p class="muted">Open a category first to see just its items.</p>'}</div>`;
  html += `
    <div class="seg mx-modes" style="grid-template-columns:repeat(${modes.length},1fr)">${modes.map(([v, l, s]) => `<button data-gmode="${v}" class="${gridMode === v ? 'on' : ''} gm-${v}">${l}<small>${s}</small></button>`).join('')}</div>
    <div class="mx-tools"><button class="btn small" data-glayout="${m.layout === 'matrix' ? 'list' : 'matrix'}">${m.layout === 'matrix' ? 'Show as a list without sizes' : 'Show sizes as columns'}</button>
      ${m.layout === 'matrix' ? `<span class="muted small">Add size columns:</span>${Object.keys(PRESETS).map(p => `<button class="chip" data-gpreset="${esc(p)}">${esc(p)}</button>`).join('')}` : ''}</div>`;
  html += `<div class="mx-wrap"><table class="mx"><thead><tr><th class="rowh">${m.layout === 'matrix' ? 'Design' : 'Item'}</th>${m.cols.map(c => `<th>${esc(c)}</th>`).join('')}${m.layout === 'matrix' ? '<th class="addcol"><input id="newCol" placeholder="Add size" maxlength="12"></th><th>Total</th>' : ''}</tr></thead><tbody>`;
  m.rows.forEach((row, ri) => {
    let total = 0;
    const src = photoSrc(artFor(row, m.layout === 'matrix'));
    html += `<tr><th class="rowh"><div class="rowname"><button class="thumb" data-act="photoFor" data-p="${encP(row)}" title="Photo">${src ? `<img src="${src}" alt="">` : ic('camera')}</button><span>${esc(rel(row))}</span></div></th>`;
    m.cols.forEach((col, ci) => {
      const p = cellPath(m, row, col), k = key(p), id = byPath.get(k), it = id && items[id];
      if (it) total += it.qty;
      const v = gridVals[k] ?? '';
      const sub = it ? (gridMode === 'pack' ? `${it.qty} here, ${kitQty(MY_KIT, id)} packed` : `has ${it.qty}`) : '<span class="new">new</span>';
      html += `<td class="${it && it.qty <= 0 ? 'zero' : ''}"><input class="cell" inputmode="numeric" enterkeyhint="next" data-r="${ri}" data-c="${ci}" data-k="${esc(k)}" value="${esc(v)}" placeholder="${gridMode === 'count' && it ? it.qty : ''}"><div class="cur">${sub}</div></td>`;
    });
    if (m.layout === 'matrix') html += `<td></td><td class="tot">${total}</td>`;
    html += '</tr>';
  });
  html += `<tr class="newrow"><th class="rowh"><input id="newRow" enterkeyhint="done" placeholder="${m.layout === 'matrix' ? 'New design, e.g. Black logo tee' : 'New item, e.g. Monopoly'}"></th><td colspan="${m.cols.length + (m.layout === 'matrix' ? 2 : 0)}" class="muted small">Type a name and press Enter to add a row.</td></tr></tbody></table></div>
    <div class="mx-save"><p class="muted">${{ receive: 'Type how many arrived. Empty boxes are skipped.', remove: 'Type how many are going out.', count: 'Type what is on the shelf. Empty boxes stay the same.', pack: 'Type how many you are taking.' }[gridMode]} Enter moves down, Tab moves right.</p>
    <button class="btn" id="gClear" ${hasVals ? '' : 'disabled'}>Clear</button>
    <button class="btn primary gsave gm-${gridMode}" id="gSave" ${hasVals ? '' : 'disabled'}>${{ receive: 'Add to stock', remove: 'Take out of stock', count: 'Save counts', pack: 'Pack these' }[gridMode]}</button></div>`;
  const focusK = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.k;
  g.innerHTML = html; g._model = m;
  if (focusK) { const el = $$('.cell', g).find(e => e.dataset.k === focusK); if (el) el.focus(); }
}
function updateSaveButtons() { const h = Object.values(gridVals).some(v => v !== ''); const s = $('#gSave'), c = $('#gClear'); if (s) s.disabled = !h; if (c) c.disabled = !h; }
function saveGrid() {
  let pieces = 0, cells = 0, neg = 0; const recvTags = [];
  for (const [k, raw] of Object.entries(gridVals)) {
    if (raw === '') continue;
    const n = parseInt(raw, 10);
    if (isNaN(n) || (gridMode !== 'count' && n <= 0)) continue;
    const path = k.split(SEP);
    let id = byPath.get(k);
    if (!id) { if (gridMode === 'pack' || gridMode === 'remove') continue; id = uid(); push({ type: 'upsert', id, path }); byPath.set(k, id); }
    if (gridMode === 'receive') { push({ type: 'delta', id, n, loc: 'center' }); recvTags.push([id, n]); }
    else if (gridMode === 'remove') { push({ type: 'delta', id, n: -n, loc: 'center' }); if (items[id] && items[id].qty - n < 0) neg++; }
    else if (gridMode === 'count') push({ type: 'set', id, n: Math.max(0, n), loc: 'center' });
    else push({ type: 'move', id, n, from: 'center', to: MY_KIT });
    pieces += n; cells++;
  }
  gridVals = {}; extraRows = []; extraCols = [];
  recompute(); recvTags.forEach(([id, n]) => queueTags(id, n));
  commit();
  toast({ receive: `Added ${plural(pieces, 'piece')} to stock`, remove: `Took ${plural(pieces, 'piece')} out of stock`, count: `Saved counts for ${plural(cells, 'item')}`, pack: `Packed ${plural(pieces, 'piece')}` }[gridMode] + (neg ? `. ${plural(neg, 'item')} went below zero, so recount ${neg === 1 ? 'it' : 'them'}` : ''));
}

// ---------- navigation ----------
function navigate(p) {
  if (view !== 'grid') view = 'browse';
  nav = p; query = ''; $('#search').value = '';
  history.pushState({ nav }, '');
  render(); $('#main').scrollTop = 0;
}
window.addEventListener('popstate', e => {
  if (!$('#modal').hidden) { if (!$('#modal')._locked) closeModal(); history.pushState({ nav }, ''); return; }
  nav = (e.state && e.state.nav) || []; render();
});

// ---------- modal & toast ----------
function openModal(draw, onClose, refresh = true) {
  stopCamera();
  const sh = $('#sheet');
  delete sh.dataset.for; sh.onclick = sh.oninput = sh.onchange = sh.onkeydown = null;
  sheetRefresh = refresh ? draw : null; $('#modal')._locked = false; $('#modal').hidden = false; $('#modal')._onClose = onClose; draw();
}
function closeModal() {
  stopCamera();
  if (!$('#modal').hidden) sheetLeaves();
  sheetRefresh = null; const m = $('#modal'); m.hidden = true; m._locked = false; $('#sheet').innerHTML = '';
  const f = m._onClose; m._onClose = null; if (f) f();
}
$('#modal').addEventListener('click', e => { if ($('#modal')._locked) return; if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
let toastTimer;
function toast(msg, action, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button class="btn small">${esc(action)}</button>` : '');
  t.hidden = false;
  if (action) $('button', t).onclick = () => { t.hidden = true; fn(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, action ? 5000 : 2600);
}
const head = (title, sub) => `<div class="sh-head"><div>${sub ? `<p class="sh-path">${esc(sub)}</p>` : ''}<h2>${esc(title)}</h2></div><button class="x" data-close aria-label="Close">✕</button></div>`;

// ---------- photos ----------
function resizeTo(source, w, h, max = 900) {
  const sc = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}
function fileToPhoto(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { try { res(resizeTo(im, im.naturalWidth, im.naturalHeight)); } catch (e) { rej(e); } URL.revokeObjectURL(url); };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("That file isn't a picture. Choose a JPG or PNG.")); };
    im.src = url;
  });
}
function openPhoto(path) {
  let shot = null;
  const sheet = $('#sheet');
  const draw = () => {
    const cur = photoSrc(photos[key(path)]);
    sheet.innerHTML = head(`Photo of ${last(path)}`, path.slice(0, -1).join(' / ')) + (shot ? `
      <img class="pv" src="${shot}" alt="">
      <div class="row gap"><button class="btn" id="phRetake">Retake</button><button class="btn primary grow" id="phUse">Use this photo</button></div>` : `
      <div class="camwrap"><video id="pcam" autoplay playsinline muted></video><p id="camMsg"></p></div>
      <button class="btn primary wide shutter" id="phShoot">${ic('camera')}Take photo</button>
      <div class="row gap"><label class="btn file grow">Choose a picture instead<input type="file" id="phFile" accept="image/*" hidden></label>${cur ? '<button class="btn danger" id="phRemove">Remove photo</button>' : ''}</div>
      ${cur ? `<p class="muted small">Current photo</p><img class="pv small" src="${cur}" alt="">` : ''}
      <p class="muted small">${isDesignPath(path) ? 'Every size of this design shows the same photo.' : 'Shown on the tile so everyone knows which one it is.'}</p>`);
    if (!shot) startPhotoCam();
  };
  openModal(draw, null, false);
  sheet.onclick = e => {
    if (e.target.closest('#phShoot')) {
      const v = $('#pcam'); if (!v || !v.videoWidth) { toast('The camera is still starting. Try again in a second.'); return; }
      shot = resizeTo(v, v.videoWidth, v.videoHeight); stopCamera(); draw();
    }
    if (e.target.id === 'phRetake') { shot = null; draw(); }
    if (e.target.id === 'phUse') { savePhoto(path, shot); closeModal(); toast('Photo saved'); }
    if (e.target.id === 'phRemove' && confirm('Remove this photo?')) { removePhoto(path); closeModal(); toast('Photo removed'); }
  };
  sheet.onchange = async e => {
    if (e.target.id !== 'phFile' || !e.target.files[0]) return;
    try { shot = await fileToPhoto(e.target.files[0]); stopCamera(); draw(); } catch (err) { toast(err.message); }
  };
}
async function startPhotoCam() {
  const v = $('#pcam'), msg = $('#camMsg');
  const noCam = t => { if (msg) msg.textContent = t; const b = $('#phShoot'); if (b) b.hidden = true; if (v) v.hidden = true; };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return noCam('No camera here. Choose a picture instead.');
  try {
    stopCamera();
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } } });
    if (!v || !document.body.contains(v)) { s.getTracks().forEach(t => t.stop()); return; } // that screen is gone
    stopCamera(); camStream = s;
    v.srcObject = s; await v.play();
  } catch (e) { noCam("The camera isn't available. Allow camera access for Stock Deck in the tablet's settings, or choose a picture instead."); }
}

// ---------- item sheet ----------
function openItem(id) {
  const sheet = $('#sheet');
  openModal(() => {
    const it = items[id];
    if (!it) { closeModal(); return; }
    const q = hereQty(it);
    const note = atEvent()
      ? (q > 0 ? `With you at ${event.name}. ${it.qty} more at the center.` : `None with you today. ${it.qty} at the center.`)
      : (q > 0 ? 'At the center.' : 'Out of stock at the center.') + (awayQty(id) ? ` Also out at events: ${awayList(id).join(', ')}.` : '');
    if (sheet.dataset.for === id && sheet.firstChild) {
      const t = $('.bigtag', sheet); t.className = 'bigtag ' + stockClass(q); $('b', t).textContent = q;
      $('.stocknote', sheet).textContent = note; return;
    }
    sheet.dataset.for = id;
    const src = photoSrc(artFor(it.path, false));
    const sized = isSize(last(it.path)) && it.path.length > 1;
    if (!isLeader()) {
      // Volunteers: what it is, how many, the price, and one button.
      const pr = priceOf(it.path), spot = locOf(it.path);
      sheet.innerHTML = head(sized ? `${it.path[it.path.length - 2]}, size ${last(it.path)}` : last(it.path), it.path.slice(0, sized ? -2 : -1).join(' / ')) + `
        <div class="itemtop"><div class="itemphoto ${src ? 'hasimg' : ''}">${src ? `<img src="${src}" alt="">` : artInner(it.path, false)}</div>
          <div class="itemnum"><span class="bigtag ${stockClass(q)}"><b>${q}</b></span><p class="stocknote muted">${esc(note)}</p></div></div>
        <p class="vinfo">${pr != null ? `<b>${money(pr)}</b>` : '<span class="muted">No price yet. Ask a leader.</span>'}${spot ? `<span>Spot ${esc(spot)}</span>` : ''}</p>
        ${q > 0 ? `<button class="btn primary wide addcart" data-addcart="1">${ic('sell')}Add to the sale</button>` : ''}`;
      return;
    }
    sheet.innerHTML = head(sized ? `${it.path[it.path.length - 2]}, size ${last(it.path)}` : last(it.path), it.path.slice(0, sized ? -2 : -1).join(' / ')) + `
      <div class="itemtop"><button class="itemphoto ${src ? 'hasimg' : ''}" id="phBtn">${src ? `<img src="${src}" alt="">` : `${ic('camera')}<span>Add photo</span>`}</button>
        <div class="itemnum"><span class="bigtag ${stockClass(q)}"><b>${q}</b></span><p class="stocknote muted">${esc(note)}</p></div></div>
      <div class="metarow"><button class="metabtn ${priceOf(it.path) == null ? 'missing' : ''}" id="prBtn">${priceOf(it.path) != null ? `Price ${money(priceOf(it.path))}` : 'No price yet. Set one'}</button><button class="metabtn" id="locBtn">${locOf(it.path) ? 'Spot ' + esc(locOf(it.path)) : 'Set a spot'}</button>${it.barcode ? `<button class="metabtn" id="tagBtn">Print a sticker</button>` : ''}</div>
      ${atEvent() ? `<button class="btn primary wide addcart" data-addcart="1">Add to the sale</button>
        <div class="adjrow"><span class="adjlbl">Fix count</span><div class="adj">${[-1, 1].map(n => `<button class="adjbtn ${n < 0 ? 'neg' : 'pos'}" data-d="${n}">${n > 0 ? '+' : '−'}${Math.abs(n)}</button>`).join('')}</div></div>`
      : `<div class="adjrow"><span class="adjlbl">Take out</span><div class="adj">${[-1, -5, -10].map(n => `<button class="adjbtn neg" data-d="${n}">−${-n}</button>`).join('')}</div></div>
         <div class="adjrow"><span class="adjlbl">Receive</span><div class="adj">${[1, 5, 10].map(n => `<button class="adjbtn pos" data-d="${n}">+${n}</button>`).join('')}</div></div>`}
      <div class="setrow"><input id="setN" type="number" inputmode="numeric" placeholder="${atEvent() ? 'How many you have right now' : 'The exact number on the shelf'}"><button class="btn" id="setBtn">Set</button></div>
      ${atEvent() ? `<div class="setrow"><input id="packN" type="number" inputmode="numeric" placeholder="Brought more from the center? How many"><button class="btn" id="packBtn">Add</button></div>` : ''}
      <details class="more"><summary>${sized ? 'Rename or barcode' : 'Rename, move or barcode'}</summary>
        <label for="renameIn">Name</label><div class="setrow"><input id="renameIn" value="${esc(last(it.path))}"><button class="btn" id="renameBtn">Rename</button></div>
        <label for="bcIn">Barcode or ISBN</label><div class="setrow"><input id="bcIn" value="${esc(it.barcode)}" placeholder="Scan or type"><button class="btn" id="bcBtn">Save barcode</button></div>
        ${sized ? '' : moveHTML(it.path)}
      </details>
      <button class="btn danger wide delitem" id="delBtn">${ic('trash')}Delete ${esc(sized ? `size ${last(it.path)}` : last(it.path))}</button>`;
  }, () => { delete sheet.dataset.for; });
  sheet.onclick = e => {
    const it = items[id]; if (!it) return;
    if (e.target.closest('#phBtn')) { openPhoto(photoTarget(it)); return; }
    if (e.target.id === 'prBtn') { openPrice(photoTarget(it), false); return; }
    if (e.target.id === 'locBtn') { openLoc(photoTarget(it)); return; }
    if (e.target.id === 'tagBtn') { queueTags(id, 1); commit(); toast('Added a sticker to Print stickers'); return; }
    if (e.target.closest('[data-addcart]')) { if (!atEvent() && typeof centerSell !== 'undefined' && !centerSell) { centerSell = true; save('inv.centerSell', true); } closeModal(); addToCart(id); render(); return; }
    const d = e.target.closest('[data-d]');
    if (d) {
      const n = +d.dataset.d;
      if (atEvent() && n < 0 && kitQty(MY_KIT, id) + n < 0) { toast(`You only have ${kitQty(MY_KIT, id)} with you`); return; }
      addDelta(id, n); vibrate(15);
      if (n > 0 && !atEvent()) { queueTags(id, n); commit(); }
      toast(atEvent() ? `Count fixed` : `${n > 0 ? 'Received' : 'Took out'} ${Math.abs(n)}`);
      return;
    }
    if (e.target.id === 'setBtn') { const v = parseInt($('#setN').value, 10); if (!isNaN(v)) { setQty(id, v); $('#setN').value = ''; toast(`Set to ${v}`); } }
    if (e.target.id === 'packBtn') { const v = parseInt($('#packN').value, 10); if (v > 0) { packFromCenter(id, v); $('#packN').value = ''; toast(`Added ${v} from the center`); } }
    if (e.target.id === 'renameBtn') {
      const nn = $('#renameIn').value.trim(); if (!nn) return;
      const np = it.path.slice(0, -1).concat(nn);
      if (byPath.has(key(np)) && byPath.get(key(np)) !== id && !confirm(`"${nn}" already exists here. Combine them into one?`)) return;
      push({ type: 'upsert', id, path: np }); delete sheet.dataset.for; commit(); toast('Renamed');
    }
    if (e.target.id === 'bcBtn') { push({ type: 'upsert', id, path: it.path, barcode: $('#bcIn').value.trim() }); commit(); toast('Barcode saved'); }
    if (e.target.id === 'mvBtn') {
      const to = moveTarget(it.path); if (!to) return;
      if (byPath.has(key(to)) && byPath.get(key(to)) !== id && !confirm(`${last(to.slice(0, -1))} already has ${last(to)}. Combine them into one? Their counts are added together, and the one already there keeps its barcode, price and photo.`)) return;
      push({ type: 'upsert', id, path: to }); delete sheet.dataset.for; commit(); closeModal(); navigate(to.slice(0, -1)); toast(`Moved into ${last(to.slice(0, -1))}`); return;
    }
    if (e.target.id === 'delBtn' && confirm(`Delete ${it.path.join(' / ')} from the inventory? This can't be undone.`)) { push({ type: 'delete', id }); commit(); closeModal(); toast('Deleted'); }
  };
  sheet.onkeydown = e => { if (e.key !== 'Enter') return; const map = { setN: 'setBtn', bcIn: 'bcBtn', renameIn: 'renameBtn', packN: 'packBtn' }; if (map[e.target.id]) $('#' + map[e.target.id]).click(); };
}
let payMode = load('inv.payMode', 'cash');
function sellOne(id, pay) {
  const it = items[id]; if (!it) return;
  pay = pay || payMode;
  const mine = kitQty(MY_KIT, id);
  if (mine <= 0) { vibrate([50, 50, 50]); toast(`None with you today. ${it.qty} at the center.`); return; }
  const price = priceOf(it.path);
  push({ type: 'delta', id, n: -1, loc: MY_KIT, eid: event.eid, pay, price: price == null ? undefined : price });
  const e = event.log[id] || (event.log[id] = { sold: 0, added: 0 });
  e.sold += 1; e[pay] = (e[pay] || 0) + 1; e.money = (e.money || 0) + (price || 0); save('inv.event', event);
  commit(); vibrate(25);
  toast(`Sold one, ${pay}${price != null ? ', ' + money(price) : ', no price set'}. ${mine - 1} left.`, 'Undo', () => {
    push({ type: 'delta', id, n: 1, loc: MY_KIT, eid: event.eid, pay, price: price == null ? undefined : price, undo: true });
    const x = event.log[id]; if (x) { x.sold = Math.max(0, x.sold - 1); x[pay] = Math.max(0, (x[pay] || 0) - 1); x.money = (x.money || 0) - (price || 0); save('inv.event', event); }
    commit();
  });
}

// ---------- adding things: sizes only where they belong ----------
const PRESETS = {
  'Adult XS–3XL': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'],
  'Adult S–XL': ['S', 'M', 'L', 'XL'],
  'Youth XS–XL': ['YXS', 'YS', 'YM', 'YL', 'YXL'],
  'Kids 2T–5T': ['2T', '3T', '4T', '5T'],
  'Kids 4–16': ['4', '5', '6', '7', '8', '10', '12', '14', '16'],
  'Baby': ['0-3M', '3-6M', '6-12M', '12-18M', '18-24M'],
};
function openAdd(opts = {}) {
  if (typeof openAddDesign === 'function' && !opts.barcode && openAddDesign(opts) !== false) return; // 3.15: Shopify-style variant picker (variants.js); returns false to fall back
  const where = nav.slice();
  const atDesign = where.length && isDesignPath(where);
  const sized = usesSizes(where);
  let kind = !where.length ? 'category' : atDesign ? 'sizes' : sized ? 'design' : 'items';
  let sizes = sized ? PRESETS['Adult S–XL'].slice() : [];
  let rows = [{ name: '', qty: '', barcode: opts.barcode || '' }];
  let catSized = null;
  const sheet = $('#sheet');
  const whereTxt = ['Inventory', ...where].join(' / ');
  const tabs = () => {
    const t = !where.length ? [] : atDesign ? [['sizes', 'Sizes'], ['folder', 'Folder']] : sized ? [['design', 'Design with sizes'], ['folder', 'Folder']] : [['items', 'Items'], ['folder', 'Folder']];
    return t.length ? `<div class="seg">${t.map(([v, l]) => `<button data-kind="${v}" class="${kind === v ? 'on' : ''}">${l}</button>`).join('')}</div>` : '';
  };
  const sizeEditor = label => `
    <label>${label}</label><div class="chips">${Object.keys(PRESETS).map(p => `<button class="chip ${PRESETS[p].join() === sizes.join() ? 'on' : ''}" data-preset="${esc(p)}">${esc(p)}</button>`).join('')}</div>
    <div class="sizerow">${sizes.map((z, i) => `<div class="sizecell"><span>${esc(z)}</span><input type="number" inputmode="numeric" class="szq" data-i="${i}" placeholder="0"><button class="szx" data-dropsize="${i}" aria-label="Remove size ${esc(z)}">✕</button></div>`).join('')}
      <div class="sizecell add"><input id="addSize" placeholder="Other size" maxlength="10"></div></div>
    <p class="muted small">Type how many of each size you have now. Leave a box empty for zero.</p>`;
  const draw = () => {
    let body = '';
    if (kind === 'category') {
      body = `<label for="nm">Category name</label><input id="nm" placeholder="e.g. Shirts, Board games, Books">
        <p class="q">Do the things in this category come in sizes?</p>
        <div class="seg"><button data-catsized="yes" class="${catSized === true ? 'on' : ''}">Yes, sizes<small>Shirts, sweaters, hoodies</small></button><button data-catsized="no" class="${catSized === false ? 'on' : ''}">No sizes<small>Board games, books, toys</small></button></div>
        <button class="btn primary wide" id="saveCat">Create category</button>`;
    } else if (kind === 'folder') {
      body = `<label for="nm">Folder name</label><input id="nm" placeholder="${sized ? 'e.g. Sweaters' : 'e.g. Board games'}">
        <p class="muted small">Things in this folder ${sized ? 'have' : "don't have"} sizes, like the rest of ${esc(last(where))}. You can change that in the folder's settings.</p>
        <button class="btn primary wide" id="saveFolder">Create folder</button>`;
    } else if (kind === 'design') {
      body = `<label for="nm">Design name</label><input id="nm" placeholder="e.g. Black logo tee">
        <label for="dprice">Price${priceOf(where) != null ? ` (leave empty to use ${money(priceOf(where))} from ${esc(last(where))})` : ''}</label><input id="dprice" inputmode="decimal" placeholder="${priceOf(where) != null ? priceOf(where) : 'e.g. 15'}">${sizeEditor('Sizes')}
        <button class="btn primary wide" id="saveDesign">Add design</button>`;
    } else if (kind === 'sizes') {
      body = sizeEditor(`Sizes for ${esc(last(where))}`) + `<button class="btn primary wide" id="saveSizes">Add sizes</button>`;
    } else {
      body = `<div class="itemrows">${rows.map((r, i) => `<div class="itemrow"><input class="rn" data-i="${i}" placeholder="${i ? 'Another item' : 'e.g. Monopoly'}" value="${esc(r.name)}"><input class="rq" data-i="${i}" type="number" inputmode="numeric" placeholder="How many" value="${esc(r.qty)}"><input class="rp" data-i="${i}" inputmode="decimal" placeholder="Price" value="${esc(r.price || '')}"><input class="rb" data-i="${i}" placeholder="Barcode (optional)" value="${esc(r.barcode)}"></div>`).join('')}</div>
        <button class="btn wide" id="moreRow">${ic('plus')}Another item</button>
        <button class="btn primary wide" id="saveItems">Add to ${esc(last(where))}</button>`;
    }
    sheet.innerHTML = head(kind === 'category' ? 'New category' : kind === 'sizes' ? `Add sizes to ${last(where)}` : `Add to ${last(where)}`, kind === 'category' ? '' : whereTxt) + tabs() + body;
    const all = $$('.rn', sheet);
    const f = $('#nm') || all[all.length - 1] || $('.szq', sheet); if (f) setTimeout(() => f.focus(), 30);
  };
  openModal(draw, null, false);
  const keepTyped = () => {
    $$('.rn', sheet).forEach(e => { rows[+e.dataset.i].name = e.value; });
    $$('.rq', sheet).forEach(e => { rows[+e.dataset.i].qty = e.value; });
    $$('.rb', sheet).forEach(e => { rows[+e.dataset.i].barcode = e.value; });
    $$('.rp', sheet).forEach(e => { rows[+e.dataset.i].price = e.value; });
  };
  const sizeQty = () => $$('.szq', sheet).map(e => parseInt(e.value, 10) || 0);
  const redrawKeeping = (q) => { const nm = $('#nm') && $('#nm').value; draw(); if (nm && $('#nm')) $('#nm').value = nm; $$('.szq', sheet).forEach((x, i) => { if (q[i]) x.value = q[i]; }); };
  const addSizes = (base, qtys) => {
    let n = 0;
    sizes.forEach((z, i) => {
      const path = base.concat(z), k = key(path), id = byPath.get(k) || uid();
      push({ type: 'upsert', id, path }); byPath.set(k, id);
      if (qtys[i]) push({ type: 'delta', id, n: qtys[i], loc: 'center' });
      n += qtys[i] || 0;
    });
    return n;
  };
  sheet.oninput = e => {
    if (e.target.id === 'nm' && kind === 'category' && catSized == null) {
      const v = e.target.value; const g = UNSIZED_WORDS.test(v) ? false : SIZED_WORDS.test(v) ? true : null;
      $$('[data-catsized]', sheet).forEach(b => b.classList.toggle('on', g != null && (b.dataset.catsized === 'yes') === g));
    }
  };
  sheet.onkeydown = e => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'addSize' && e.target.value.trim()) { e.preventDefault(); const q = sizeQty(); sizes.push(e.target.value.trim().toUpperCase()); redrawKeeping(q); $('#addSize').focus(); }
    if (e.target.classList.contains('rb') || e.target.classList.contains('rq')) { e.preventDefault(); $('#moreRow').click(); }
  };
  sheet.onclick = e => {
    const kb = e.target.closest('[data-kind]'); if (kb) { keepTyped(); kind = kb.dataset.kind; draw(); return; }
    const cs = e.target.closest('[data-catsized]'); if (cs) { catSized = cs.dataset.catsized === 'yes'; $$('[data-catsized]', sheet).forEach(b => b.classList.toggle('on', b === cs)); return; }
    const pr = e.target.closest('[data-preset]'); if (pr) { sizes = PRESETS[pr.dataset.preset].slice(); redrawKeeping([]); return; }
    const dz = e.target.closest('[data-dropsize]'); if (dz) { const q = sizeQty(); const i = +dz.dataset.dropsize; sizes.splice(i, 1); q.splice(i, 1); redrawKeeping(q); return; }
    if (e.target.closest('#moreRow')) { keepTyped(); rows.push({ name: '', qty: '', barcode: '' }); draw(); return; }
    const nm = $('#nm') ? $('#nm').value.trim() : '';
    if (e.target.id === 'saveCat') {
      if (!nm) { toast('Type a name for the category'); return; }
      let s = catSized; if (s == null) { const on = $('[data-catsized].on', sheet); s = on ? on.dataset.catsized === 'yes' : null; }
      if (s == null) { toast('Choose whether things here come in sizes'); return; }
      push({ type: 'folder', path: [nm], sizes: s }); drafts.add(key([nm])); save('inv.drafts', [...drafts]);
      closeModal(); commit(); navigate([nm]); toast(`Created ${nm}`);
    }
    if (e.target.id === 'saveFolder') {
      if (!nm) { toast('Type a name for the folder'); return; }
      drafts.add(key(where.concat(nm))); save('inv.drafts', [...drafts]); closeModal(); navigate(where.concat(nm)); toast(`Created ${nm}`);
    }
    if (e.target.id === 'saveDesign') {
      if (!nm) { toast('Type the design name, like Black logo tee'); return; }
      if (!sizes.length) { toast('Pick at least one size'); return; }
      const dp = parseFloat(($('#dprice').value || '').replace(/[^\d.]/g, '')); if (!isNaN(dp)) push({ type: 'attr', path: where.concat(nm), price: dp });
      const n = addSizes(where.concat(nm), sizeQty()); recompute(); sizes.forEach((z, i) => { const q = sizeQty()[i]; if (q) queueTags(byPath.get(key(where.concat(nm, z))), q); }); commit(); closeModal();
      toast(`Added ${nm}${n ? ` with ${plural(n, 'piece')}` : ''}`, 'Add photo', () => openPhoto(where.concat(nm)));
    }
    if (e.target.id === 'saveSizes') {
      if (!sizes.length) { toast('Pick at least one size'); return; }
      const q = sizeQty(); const n = addSizes(where, q); recompute(); sizes.forEach((z, i) => { if (q[i]) queueTags(byPath.get(key(where.concat(z))), q[i]); }); commit(); closeModal(); toast(`Added sizes${n ? `, ${plural(n, 'piece')}` : ''}`);
    }
    if (e.target.id === 'saveItems') {
      keepTyped();
      const ok = rows.filter(r => r.name.trim());
      if (!ok.length) { toast('Type at least one item name'); return; }
      for (const r of ok) {
        const path = where.concat(r.name.trim()), k = key(path), id = byPath.get(k) || uid();
        push({ type: 'upsert', id, path, barcode: r.barcode.trim() || undefined }); byPath.set(k, id);
        const q = parseInt(r.qty, 10); if (q) push({ type: 'delta', id, n: q, loc: 'center' });
        const pr = parseFloat(String(r.price || '').replace(/[^\d.]/g, '')); if (!isNaN(pr)) push({ type: 'attr', path, price: pr });
        if (q) { recompute(); queueTags(byPath.get(k), q); }
      }
      commit(); closeModal();
      if (ok.length === 1) toast(`Added ${ok[0].name.trim()}`, 'Add photo', () => openPhoto(where.concat(ok[0].name.trim())));
      else toast(`Added ${plural(ok.length, 'item')}`);
    }
  };
}

// ---------- folder / design settings ----------
function openFolderMenu() {
  const path = nav.slice(); const n = itemsUnder(path).length;
  const design = isDesignPath(path);
  openModal(() => {
    const sized = usesSizes(path);
    $('#sheet').innerHTML = head(last(path), ['Inventory', ...path.slice(0, -1)].join(' / ')) + `
      <button class="btn wide" id="fPhoto">${ic('camera')}${photos[key(path)] ? 'Change photo' : 'Add photo'}</button>
      ${design ? '' : `<p class="q">Do things in ${esc(last(path))} come in sizes?</p>
      <div class="seg"><button data-fsized="yes" class="${sized ? 'on' : ''}">Yes, sizes<small>Each design gets S, M, L and so on</small></button><button data-fsized="no" class="${sized ? '' : 'on'}">No sizes<small>One count per item</small></button></div>`}
      <div class="metarow"><button class="metabtn" id="fPrice">${ownPrice(path) != null ? 'Price ' + money(ownPrice(path)) : design ? 'Set the price' : 'Set one price for everything in here'}</button><button class="metabtn" id="fLoc">${locOf(path) ? 'Spot ' + esc(locOf(path)) : 'Set a spot, like 3A'}</button><button class="metabtn" id="fTags">Print stickers for everything here</button></div>
      <label for="fRename">Rename</label>
      <div class="setrow"><input id="fRename" value="${esc(last(path))}"><button class="btn" id="fRenameBtn">Rename</button></div>
      ${moveHTML(path)}
      <button class="btn danger wide" id="fDel">Delete ${esc(last(path))} and everything in it (${plural(n, 'item')})</button>`;
  });
  $('#sheet').onclick = e => {
    if (e.target.closest('#fPhoto')) openPhoto(path);
    if (e.target.id === 'fPrice') openPrice(path, !design);
    if (e.target.id === 'fLoc') openLoc(path);
    if (e.target.id === 'fTags') { let t = 0; for (const it of itemsUnder(path)) if (it.qty > 0) { queueTags(it.id, it.qty); t += it.qty; } commit(); closeModal(); toast(t ? `${plural(t, 'sticker')} added. Open Print stickers.` : 'Nothing in stock here'); }
    const fs = e.target.closest('[data-fsized]');
    if (fs) { push({ type: 'folder', path, sizes: fs.dataset.fsized === 'yes' }); commit(); toast(fs.dataset.fsized === 'yes' ? 'Items here now have sizes' : 'Items here now have no sizes'); }
    if (e.target.id === 'fRenameBtn') {
      const nn = $('#fRename').value.trim(); if (!nn || nn === last(path)) return;
      const to = path.slice(0, -1).concat(nn);
      push({ type: 'rename_prefix', from: path, to });
      for (const d of [...drafts]) { const p = d.split(SEP); if (startsWith(p, path)) { drafts.delete(d); drafts.add(key(to.concat(p.slice(path.length)))); } }
      save('inv.drafts', [...drafts]);
      closeModal(); nav = to; history.replaceState({ nav }, ''); commit(); toast('Renamed');
    }
    if (e.target.id === 'mvBtn') {
      const to = moveTarget(path); if (!to) return;
      if (Object.values(items).some(i => startsWith(i.path, to)) && !confirm(`${last(to.slice(0, -1))} already has ${last(to)}. Combine them into one? Their counts are added together, and the one already there keeps its barcode, price and photo.`)) return;
      push({ type: 'rename_prefix', from: path, to });
      for (const d of [...drafts]) { const p = d.split(SEP); if (startsWith(p, path)) { drafts.delete(d); drafts.add(key(to.concat(p.slice(path.length)))); } }
      save('inv.drafts', [...drafts]);
      closeModal(); commit(); navigate(to.slice(0, -1)); toast(`Moved into ${last(to.slice(0, -1))}`);
    }
    if (e.target.id === 'fDel' && confirm(`Delete ${path.join(' / ')} and all ${n} items inside? This can't be undone.`)) {
      push({ type: 'delete_prefix', path });
      for (const d of [...drafts]) if (startsWith(d.split(SEP), path)) drafts.delete(d);
      save('inv.drafts', [...drafts]);
      closeModal(); navigate(path.slice(0, -1)); commit(); toast('Deleted');
    }
  };
}

// ---------- moving a folder, design or item into another folder ----------
function folderPaths() {
  const seen = new Map();
  for (const it of Object.values(items)) for (let i = 1; i < it.path.length; i++) { const p = it.path.slice(0, i); seen.set(key(p), p); }
  return [...seen.values()].filter(p => !isDesignPath(p)).sort((a, b) => a.join(' / ').localeCompare(b.join(' / ')));
}
function moveHTML(path) {
  const opts = folderPaths().filter(p => !startsWith(p, path));
  return `<label for="mvTo">Move into another folder</label>
    <div class="setrow"><select id="mvTo"><option value="">Choose a folder…</option>${opts.map(p => `<option value="${encP(p)}">${esc(p.join(' / '))}</option>`).join('')}</select></div>
    <div class="setrow"><input id="mvNew" placeholder="Or make a new folder inside it, like PACC shirts"><button class="btn" id="mvBtn">Move</button></div>`;
}
function moveTarget(path) {
  const sel = $('#mvTo').value, nw = $('#mvNew').value.trim();
  let dest = sel ? decP(sel) : path.slice(0, -1);
  if (nw) dest = dest.concat(nw);
  if (!sel && !nw) { toast('Choose a folder, or type a new folder name'); return null; }
  const to = dest.concat(last(path));
  if (key(to) === key(path)) { toast("It's already there"); return null; }
  if (startsWith(dest, path)) { toast("Can't move a folder into itself"); return null; }
  return to;
}

// ---------- tap sessions: receive, take out, count, pack ----------
function saveSess() { save('inv.sess', sess); }
function startSess(kind) {
  if (sess && sess.kind === kind) { openReview(); return; }
  if (sess) { toast(`Finish ${KIND[sess.kind].bar.toLowerCase()} first, using Review and finish at the bottom`); return; }
  sess = { kind, counts: {}, started: Date.now() }; saveSess();
  view = 'browse'; render();
  toast(KIND[kind].hint);
}
function tally(id, n = 1) {
  const it = items[id]; if (!it) return;
  const before = sess.counts[id];
  sess.counts[id] = Math.max(0, (before || 0) + n); saveSess(); render(); vibrate(20);
  const nm = isSize(last(it.path)) ? `${it.path[it.path.length - 2]} ${last(it.path)}` : last(it.path);
  toast(`${nm}: ${sess.counts[id]}`, 'Undo', () => {
    if (!sess) return;
    if (before == null) delete sess.counts[id]; else sess.counts[id] = before; saveSess(); render();
  });
}
function openTallyEditor(id, after) {
  const it = items[id]; if (!it) return;
  const ask = { receive: 'How many arrived?', remove: 'How many are going out?', count: `The system says ${it.qty}. How many did you count? Type the number and press Enter, then scan the next item.`, pack: `${it.qty} at the center. How many are you taking?` }[sess.kind];
  openModal(() => {
    const c = sess.counts[id];
    $('#sheet').innerHTML = head(last(it.path), it.path.slice(0, -1).join(' / ')) + `
      <p class="center">${ask}</p>
      <div class="setrow big"><button class="btn" data-cd="-1">−</button><input id="cIn" type="text" inputmode="numeric" autocomplete="off" value="${c ?? ''}" placeholder="0"><button class="btn" data-cd="1">+</button></div>
      <div class="row gap"><button class="btn" id="cClear">Clear</button><button class="btn primary grow" id="cOk">Save</button></div>`;
    setTimeout(() => { const i = $('#cIn'); if (i) { i.focus(); i.select(); } }, 50);
  }, null, false);
  $('#sheet').onclick = e => {
    const cd = e.target.closest('[data-cd]');
    if (cd) { const i = $('#cIn'); i.value = Math.max(0, (parseInt(i.value, 10) || 0) + +cd.dataset.cd); }
    if (e.target.id === 'cOk') { const v = parseInt($('#cIn').value, 10); sess.counts[id] = isNaN(v) ? 0 : Math.max(0, v); saveSess(); closeModal(); render(); if (after) after(); }
    if (e.target.id === 'cClear') { delete sess.counts[id]; saveSess(); closeModal(); render(); if (after) after(); }
  };
  $('#sheet').onkeydown = e => {
    if (e.key !== 'Enter') return;
    const v = $('#cIn').value.trim();
    // The scanner typed the next item's barcode into this box (maybe right after a number you typed):
    // save the number for this item, then jump to the scanned one.
    const hit = v.length >= 6 && Object.values(items).find(x => x.barcode && x.barcode.length >= 6 && v.endsWith(x.barcode));
    if (hit) {
      e.preventDefault();
      const typed = v.slice(0, v.length - hit.barcode.length).replace(/\D/g, '');
      if (typed) { sess.counts[id] = parseInt(typed, 10); saveSess(); }
      closeModal(); render(); handleCode(hit.barcode, null); return;
    }
    $('#cOk').click();
  };
}
function openReview() {
  const scope = nav.slice(), kind = sess.kind, K = KIND[kind];
  openModal(() => {
    const t = Object.entries(sess.counts).map(([id, c]) => ({ it: items[id], c })).filter(x => x.it && (kind === 'count' || x.c > 0)).sort((a, b) => byName(a.it, b.it));
    const pcs = t.reduce((s, x) => s + x.c, 0);
    let rows, extra = '', title;
    if (kind === 'count') {
      const uncounted = itemsUnder(scope).filter(it => sess.counts[it.id] == null && it.qty !== 0);
      const diff = t.filter(x => x.c !== x.it.qty).length;
      title = `${plural(t.length, 'item')} counted, ${diff} different from the system`;
      rows = t.map(({ it, c }) => `<div class="rrow ${c === it.qty ? '' : 'diff'}" data-edit="${it.id}"><span class="rname">${esc(it.path.join(' / '))}</span><span class="rnums">${it.qty} to <b>${c}</b>${c === it.qty ? '' : ` <span class="${c > it.qty ? 'up' : 'down'}">(${c > it.qty ? '+' : ''}${c - it.qty})</span>`}</span></div>`);
      if (uncounted.length) extra = `<label class="check"><input type="checkbox" id="zeroOthers"> Also set the ${plural(uncounted.length, 'item')} I didn't count in ${esc(['Inventory', ...scope].join(' / '))} to 0</label>`;
    } else {
      title = `${plural(t.length, 'item')}, ${plural(pcs, 'piece')}`;
      rows = t.map(({ it, c }) => {
        const after = kind === 'receive' ? it.qty + c : kind === 'remove' ? it.qty - c : null;
        const right = kind === 'pack' ? `<b>${c}</b> <span class="muted">of ${it.qty}</span>` : `${kind === 'receive' ? '+' : '−'}<b>${c}</b> <span class="muted">${it.qty} to ${after}</span>`;
        return `<div class="rrow ${(after != null && after < 0) || (kind === 'pack' && c > it.qty) ? 'diff' : ''}" data-edit="${it.id}"><span class="rname">${esc(it.path.join(' / '))}</span><span class="rnums">${right}</span></div>`;
      });
    }
    $('#sheet').innerHTML = head(`${K.verb}: check before saving`, title) + `
      <div class="rlist">${rows.join('') || '<p class="muted center">Nothing yet. Tap tiles on the main screen.</p>'}</div>${extra}
      <p class="muted small">Tap a row to change its number.</p>
      <div class="row gap"><button class="btn danger" id="discard">Cancel</button><button class="btn" data-close>Keep going</button>
      <button class="btn primary grow" id="apply" ${t.length ? '' : 'disabled'}>${K.done}</button></div>`;
  });
  $('#sheet').onclick = e => {
    const ed = e.target.closest('[data-edit]'); if (ed) { openTallyEditor(ed.dataset.edit, openReview); return; }
    if (e.target.id === 'discard' && confirm('Cancel and throw away these taps?')) { sess = null; saveSess(); closeModal(); render(); }
    if (e.target.id !== 'apply') return;
    let n = 0; const recvT = [];
    for (const [id, c] of Object.entries(sess.counts)) {
      if (!items[id]) continue;
      if (kind === 'receive' && c > 0) { push({ type: 'delta', id, n: c, loc: 'center' }); n += c; recvT.push([id, c]); }
      if (kind === 'remove' && c > 0) { push({ type: 'delta', id, n: -c, loc: 'center' }); n += c; }
      if (kind === 'pack' && c > 0) { push({ type: 'move', id, n: c, from: 'center', to: MY_KIT, eid: event && event.eid }); n += c; }
      if (kind === 'count' && items[id].qty !== c) { push({ type: 'set', id, n: c, loc: 'center' }); n++; }
    }
    if (kind === 'count' && $('#zeroOthers') && $('#zeroOthers').checked)
      for (const it of itemsUnder(scope)) if (sess.counts[it.id] == null && it.qty !== 0) { push({ type: 'set', id: it.id, n: 0, loc: 'center' }); n++; }
    sess = null; saveSess(); recompute(); recvT.forEach(([id, c]) => queueTags(id, c)); closeModal(); commit(); toast(K.doneMsg(n) + (recvT.length ? '. Stickers added to Print stickers.' : ''));
  };
}

// ---------- events ----------
// Every event today (however many), then the next 8 coming up.
function pickerEvents(today) { const all = eventList(); return all.filter(e => e.date === today).concat(all.filter(e => e.date > today).slice(0, 8)); }
function openLocation(startup) {
  if (atEvent()) return openEventEnd();
  let making = false;
  const draw = () => {
    const typed = $('#evName') ? $('#evName').value : '';
    const today = todayStr();
    const soon = pickerEvents(today);
    $('#sheet').innerHTML = head('Where are you selling today?') + `
      <button class="wherebtn" id="toInv"><span class="sic">${picSvg('shelf')}</span><span><b>Here at the center</b><small>Sell from the shelves</small></span></button>
      <h3 class="whereh">At an event</h3>
      <p class="muted">Pick it below. First you'll pack the box, then you'll sell. No WiFi needed there.</p>
      <div class="evpick">${soon.map(e => `<button class="evopt ${e.date === today ? 'today' : ''}" data-eid="${e.id}"><b>${esc(e.name)}</b><span>${e.date === today ? 'Today' : esc(fmtDate(e.date))}</span></button>`).join('') || '<p class="muted">No events planned yet. Use the button below to make one.</p>'}</div>
      ${making ? `<div class="setrow mkev"><input id="evName" placeholder="Event name, e.g. Clifton fair" autocomplete="off"><button class="btn primary" id="startEvent">Start</button></div>` : ''}
      <div class="evsmall"><button class="btn small" id="mkEvent">${ic('plus')}It's not listed: make a new event</button></div>`;
    if (startup) $$('#sheet .sh-head [data-close]').forEach(x => x.remove());
    if (making && typed) $('#evName').value = typed;
    if (making) setTimeout(() => $('#evName') && $('#evName').focus(), 50);
  };
  openModal(draw, null, false);
  // New events from a sync: redraw only the list, so a name being typed (and the keyboard) stay put.
  sheetRefresh = () => {
    const box = $('#sheet .evpick'); if (!box) return;
    const today = todayStr(), soon = pickerEvents(today);
    box.innerHTML = soon.map(e => `<button class="evopt ${e.date === today ? 'today' : ''}" data-eid="${e.id}"><b>${esc(e.name)}</b><span>${e.date === today ? 'Today' : esc(fmtDate(e.date))}</span></button>`).join('') || '<p class="muted">No events planned yet. Use the button below to make one.</p>';
  };
  $('#modal')._locked = !!startup;
  const start = (eid, name) => {
    if (sess) { sess = null; saveSess(); }
    event = { name, eid, start: Date.now(), log: {} }; save('inv.event', event);
    push({ type: 'kit_info', loc: MY_KIT, name: deviceName, event: name, eid, active: true, started: event.start });
    $('#modal')._locked = false; closeModal(); commit(); navigate([]); startSess('pack');
  };
  $('#sheet').onclick = e => {
    const o = e.target.closest('[data-eid]'); if (o) { const ev = events[o.dataset.eid]; start(ev.id, ev.name); return; }
    const b = e.target.closest('button'); const id = b && b.id;
    if (id === 'mkEvent') { making = !making; draw(); return; }
    if (id === 'toInv') { invChosen = true; try { sessionStorage.setItem('sd.inv', '1'); } catch (er) { } $('#modal')._locked = false; closeModal(); view = 'browse'; navigate([]); return; }
    if (id === 'startEvent') {
      const name = $('#evName').value.trim(); if (!name) { toast('Type the event name'); return; }
      if (findBarcode(name) || /^SD[0-9A-Z]{6}$/i.test(name) || /^\d{8,}$/.test(name)) { $('#evName').value = ''; toast('That was a barcode. Type the event name, then tap Start'); return; }
      const eid = 'e' + uid().slice(-10);
      push({ type: 'event_def', eid, name, date: todayStr() }); start(eid, name);
    }
  };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'evName') $('#startEvent').click(); };
}
function openEventEnd() {
  if (!atEvent()) return openLocation();
  let step = 'sum', counted = false;
  const draw = () => {
    const stock = kits[MY_KIT]?.stock || {};
    const sold = Object.entries(event.log).map(([id, v]) => ({ it: items[id], n: v.sold })).filter(x => x.it && x.n > 0).sort((a, b) => b.n - a.n || byName(a.it, b.it));
    const left = Object.entries(stock).map(([id, n]) => ({ it: items[id], n })).filter(x => x.it && x.n !== 0);
    const soldN = sold.reduce((s, x) => s + x.n, 0), leftN = left.reduce((s, x) => s + x.n, 0);
    const row = x => `<div class="rrow ${x.n < 0 ? 'diff' : ''}" data-open="${x.it.id}"><span class="rthumb">${artInner(x.it.path, false)}</span><span class="rname">${esc(tagTitle(x.it))}</span><span class="rnums"><b>${x.n}</b></span></div>`;
    const m = event.money || {};
    const cash = m.cash || 0, card = m.card || 0, don = event.donations || 0, total = cash + card + (m.none || 0);
    if (step === 'sum') {
      $('#sheet').innerHTML = head(`How did ${event.name} go?`, `Started ${new Date(event.start).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`) + `
        <div class="esum${counted ? '' : ' fresh'}"><div class="ebig"><b data-count="${soldN}">${soldN}</b><span>${soldN === 1 ? 'piece' : 'pieces'} sold</span></div>
          <div><b data-count="${cash}" data-money="1">${money(cash) || '$0'}</b><span>cash</span></div><div><b data-count="${card}" data-money="1">${money(card) || '$0'}</b><span>card</span></div>
          <div class="etotal"><b data-count="${total}" data-money="1">${money(total) || '$0'}</b><span>total</span></div></div>
        ${sold[0] ? `<p class="ebest">Best seller: <b>${esc(tagTitle(sold[0].it))}</b>, ${sold[0].n} sold</p>` : ''}
        ${don ? `<p class="ebest">Donations: <b>${money(don)}</b> (in the total)</p>` : ''}
        <p class="muted small">Check the cash: the envelope should have ${money(cash) || '$0'} more than it started with.</p>
        ${sold.length ? `<details class="more"><summary>Everything that sold</summary><div class="rlist">${sold.map(row).join('')}</div></details>` : ''}
        <div class="row gap"><button class="btn" data-close>Stay at the event</button><button class="btn" id="packMore">Pack more</button>
        <button class="btn primary grow" id="toPutBack">Next: put things back</button></div>`;
      if (!counted) { counted = true; countUp($('#sheet')); }
    } else {
      const groups = {};
      for (const x of left) { const k = locOf(x.it.path) || ''; (groups[k] = groups[k] || []).push(x); }
      const spots = Object.keys(groups).sort((a, b) => (a === '') - (b === '') || cmpName(a, b));
      $('#sheet').innerHTML = head('Put things back', leftN ? `${plural(leftN, 'piece')} came back. Here's where each one goes.` : 'Nothing came back.') + `
        ${spots.map(k => `<h3 class="espot">${k ? `Spot ${esc(k)}` : 'No spot set'}</h3><div class="rlist">${groups[k].sort((a, b) => byName(a.it, b.it)).map(row).join('')}</div>`).join('')}
        <p class="muted small">A count looks wrong? Tap it to fix it before you finish.</p>
        <div class="row gap"><button class="btn" id="toSum">Back</button>
        <button class="btn primary grow" id="endEvent">${leftN ? "Everything's back. Finish the event" : 'Finish the event'}</button></div>`;
    }
  };
  openModal(draw);
  $('#sheet').onclick = e => {
    const o = e.target.closest('[data-open]'); if (o) { openItem(o.dataset.open); return; }
    if (e.target.id === 'toPutBack') { step = 'put'; draw(); return; }
    if (e.target.id === 'toSum') { step = 'sum'; draw(); return; }
    if (e.target.id === 'packMore') { closeModal(); startSess('pack'); }
    if (e.target.id === 'endEvent') {
      for (const [id, n] of Object.entries(kits[MY_KIT]?.stock || {})) if (items[id] && n !== 0) push({ type: 'move', id, n, from: MY_KIT, to: 'center', eid: event.eid });
      push({ type: 'kit_info', loc: MY_KIT, active: false });
      push({ type: 'event_def', eid: event.eid, end: Date.now() }); // the event's end time is when selling finished
      const name = event.name;
      if (typeof ks !== 'undefined') { ks.mode = 'start'; ks.step = null; ksSave(); }
      event = null; save('inv.event', null); quickSell = false; save('inv.quickSell', false); invChosen = true; try { sessionStorage.setItem('sd.inv', '1'); } catch (er) { }
      if (sess && sess.kind === 'pack') { sess = null; saveSess(); }
      closeModal(); commit(); navigate([]);
      toast(`${name} is finished. Leftovers are back in center stock.`);
    }
  };
}
async function openEvents() {
  let devices = {};
  try { const r = await net(apiUrl('api/state'), { timeout: 3000 }); devices = (await r.json()).devices || {}; } catch { }
  openModal(() => {
    const list = Object.values(kits).filter(k => k.active || Object.keys(k.stock).length);
    $('#sheet').innerHTML = head('Tablets at events', list.length ? `${plural(list.length, 'tablet')} out right now` : 'Every tablet is at the center') + list.map(k => {
      const dev = devices[k.loc.slice(4)] || {};
      const rows = Object.entries(k.stock).map(([id, n]) => ({ it: items[id], n })).filter(x => x.it).sort((a, b) => byName(a.it, b.it));
      return `<div class="kit"><h3>${esc(k.event || 'Event')}, with ${esc(dev.name || k.name || 'a tablet')}${k.active ? '' : ' (finished)'}</h3>
        <p class="muted small">${plural(rows.reduce((s, x) => s + x.n, 0), 'piece')} with them. Last synced ${esc(dev.last_seen ? new Date(dev.last_seen * 1000).toLocaleString() : 'not yet')}.</p>
        <div class="rlist">${rows.map(x => `<div class="rrow"><span class="rthumb">${artInner(x.it.path, false)}</span><span class="rname">${esc(x.it.path.join(' / '))}</span><span class="rnums"><b>${x.n}</b></span></div>`).join('')}</div></div>`;
    }).join('') + `<p class="muted small">Numbers are from each tablet's last sync. Sales made out of WiFi range show up when the tablet comes back.</p>`;
  });
}

// ---------- scanning ----------
let scanAction = load('inv.scanAction', 'open');
let camStream = null, camLoop = null, zxReader = null, lastCode = '', lastCodeAt = 0;
function stopCamera() {
  if (camLoop) { clearInterval(camLoop); camLoop = null; }
  if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; }
  if (zxReader) { try { zxReader.reset(); } catch { } zxReader = null; }
}
function handleCode(code, src) {
  code = String(code).trim(); if (!code) return;
  if ($('#modal')._locked && !$('#modal').hidden) { toast("Finish what's on the screen first"); return; }
  if (src === 'cam' && code === lastCode && Date.now() - lastCodeAt < 2000) return;
  lastCode = code; lastCodeAt = Date.now();
  const it = findBarcode(code);
  const log = msg => { const l = $('#scanLog'); if (l) l.insertAdjacentHTML('afterbegin', `<div>${msg}</div>`); };
  if (!it) {
    vibrate([60, 60, 60]);
    if (src) log(`<span class="down">${esc(code)} isn't in the inventory yet.</span> <button class="btn small" data-newcode="${esc(code)}">Add it</button>`);
    else if (!atEvent() && isLeader()) { closeModal(); openAdd({ barcode: code }); toast("New barcode. Add the item it's on."); }
    else toast(`${code} isn't in the inventory`);
    return;
  }
  const label = esc(it.path.slice(-2).join(' '));
  if (sess && sess.kind === 'count') { closeModal(); openTallyEditor(it.id); return; }
  if (sess) { tally(it.id); log(`${KIND[sess.kind].verb} <b>${label}</b>: ${sess.counts[it.id]}`); return; }
  if (typeof sellMode === 'function' && sellMode()) { if (!$('#modal')._locked) { closeModal(); addToCart(it.id); } return; }
  if (scanAction === 'plus') { addDelta(it.id, 1); log(`Received <b>${label}</b>, now ${hereQty(items[it.id])}`); return; }
  if (scanAction === 'minus') { addDelta(it.id, -1); log(`Took out <b>${label}</b>, now ${hereQty(items[it.id])}`); return; }
  closeModal(); openItem(it.id);
}
function openScan() {
  openModal(() => {
    $('#sheet').innerHTML = head(sess ? `Scan to ${KIND[sess.kind].verb.toLowerCase()}` : 'Scan a barcode') + `
      ${sess ? '<p class="muted">Each scan adds one.</p>' : `<p class="q">When I scan something:</p><div class="seg three">${[['open', 'Show it'], ['minus', atEvent() ? 'Sell one' : 'Take out one'], ['plus', 'Receive one']].map(([v, l]) => `<button data-sact="${v}" class="${scanAction === v ? 'on' : ''}">${l}</button>`).join('')}</div>`}
      <input id="codeIn" placeholder="Scan with a scanner, or type a barcode and press Enter" autocomplete="off">
      <button class="btn wide" id="camBtn">${ic('camera')}Scan with the camera</button>
      <video id="cam" playsinline muted hidden></video><div id="scanLog" class="scanlog"></div>`;
    setTimeout(() => $('#codeIn') && $('#codeIn').focus(), 50);
  }, null, false);
  $('#sheet').onclick = e => {
    const a = e.target.closest('[data-sact]');
    if (a) { scanAction = a.dataset.sact; save('inv.scanAction', scanAction); $$('[data-sact]').forEach(b => b.classList.toggle('on', b === a)); $('#codeIn').focus(); }
    const nc = e.target.closest('[data-newcode]'); if (nc) { const code = nc.dataset.newcode; closeModal(); openAdd({ barcode: code }); }
    if (e.target.closest('#camBtn')) startScanCamera();
  };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'codeIn') { handleCode(e.target.value, 'typed'); e.target.value = ''; } };
}
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
async function startScanCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast("The camera isn't available here. A Bluetooth barcode scanner works anywhere."); return; }
  const v = $('#cam'); v.hidden = false; $('#camBtn').hidden = true;
  try {
    if ('BarcodeDetector' in window) {
      const det = new BarcodeDetector();
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      v.srcObject = camStream; await v.play();
      camLoop = setInterval(async () => { if (!v.videoWidth) return; try { const c = await det.detect(v); if (c.length) handleCode(c[0].rawValue, 'cam'); } catch { } }, 250);
    } else {
      if (!window.ZXing) await loadScript('zxing.min.js');
      zxReader = new ZXing.BrowserMultiFormatReader();
      zxReader.decodeFromConstraints({ video: { facingMode: 'environment' } }, v, r => { if (r) handleCode(r.getText(), 'cam'); });
    }
  } catch (err) { toast("The camera couldn't open. Allow camera access for Stock Deck in the tablet's settings."); v.hidden = true; $('#camBtn').hidden = false; }
}
// A scanner types fast and ends with Enter. On a locked screen (checkout, the startup event
// picker) a scan that lands in a text box is thrown away instead of being typed and submitted.
let burst = [], burstFrom = '';
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag !== 'input' && tag !== 'textarea') return;
  const m = $('#modal');
  if (!m._locked || m.hidden) { burst = []; return; }
  const t = Date.now();
  if (e.key === 'Enter') {
    const fast = burst.length >= 6 && t - burst[burst.length - 1] < 80 && burst.every((x, i) => i === 0 || x - burst[i - 1] < 40);
    if (fast) {
      e.preventDefault(); e.stopImmediatePropagation();
      const box = (e.target.id && document.getElementById(e.target.id)) || e.target;
      box.value = burstFrom; box.dispatchEvent(new Event('input', { bubbles: true }));
      toast("Finish what's on the screen first");
    }
    burst = []; return;
  }
  if (e.key.length !== 1) return;
  if (!burst.length || t - burst[burst.length - 1] > 80) { burst = []; burstFrom = e.target.value; }
  burst.push(t);
}, true);
let wedge = '', wedgeAt = 0;
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  const t = Date.now(); if (t - wedgeAt > 80) wedge = ''; wedgeAt = t;
  if (e.key === 'Enter') { if (wedge.length >= 4) { handleCode(wedge, null); e.preventDefault(); } wedge = ''; return; }
  if (e.key.length === 1) wedge += e.key;
});

// ---------- import / export / template ----------
function parseCSV(text) {
  const firstLine = text.split(/\r?\n/)[0] || '';
  const delim = (firstLine.split('\t').length > firstLine.split(',').length) ? '\t' : ',';
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && f === '') q = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}
function interpret(rows) {
  if (!rows.length) return { recs: [] };
  const h = rows[0].map(x => x.trim().toLowerCase());
  const isQty = x => /^(qty|quantity|count|stock|amount|on hand|in stock|how many)$/.test(x);
  const isBc = x => /^(barcode|isbn|upc|ean|sku|code)$/.test(x);
  const isIgnored = x => /^(notes?|cost|description|id|at_events|at events|total)$/.test(x);
  const isPrice = x => /^(price|sell price|sale price)$/.test(x), isLoc = x => /^(location|spot|shelf|loc)$/.test(x);
  const hasHeader = h.some(x => isQty(x) || isBc(x) || /^(category|subcategory|type|size|name|title|item|design|color|level\d*)$/.test(x));
  let qi, bi, pcols;
  let pi = -1, li = -1;
  if (hasHeader) { qi = h.findIndex(isQty); bi = h.findIndex(isBc); pi = h.findIndex(isPrice); li = h.findIndex(isLoc); pcols = h.map((_, i) => i).filter(i => i !== qi && i !== bi && i !== pi && i !== li && !isIgnored(h[i])); }
  else { const w = Math.max(...rows.map(r => r.length)); qi = w - 1; bi = -1; pcols = [...Array(Math.max(0, w - 1)).keys()]; }
  const agg = new Map();
  for (const r of (hasHeader ? rows.slice(1) : rows)) {
    const path = cleanPath(pcols.map(i => r[i] || '')); if (!path.length) continue;
    let qty = qi >= 0 ? parseInt(String(r[qi] || '').replace(/[^\d-]/g, ''), 10) : 0; if (isNaN(qty)) qty = 0;
    const bc = bi >= 0 ? String(r[bi] || '').trim() : '';
    const pr = pi >= 0 ? parseFloat(String(r[pi] || '').replace(/[^\d.]/g, '')) : NaN, lo = li >= 0 ? String(r[li] || '').trim() : '';
    const k = key(path), prev = agg.get(k);
    if (prev) { prev.qty += qty; if (bc) prev.bc = bc; if (!isNaN(pr)) prev.price = pr; if (lo) prev.loc = lo; } else agg.set(k, { path, qty, bc, price: isNaN(pr) ? null : pr, loc: lo });
  }
  return { recs: [...agg.values()], cols: pcols.map(i => hasHeader ? rows[0][i] : 'column ' + (i + 1)), qtyCol: qi >= 0 ? (hasHeader ? rows[0][qi] : 'the last column') : null, bcCol: bi >= 0 ? rows[0][bi] : null };
}
const TEMPLATE = `category,subcategory,folder,item,size,qty,price,location,barcode
Clothes,Shirts,PACC shirts,Black logo tee,S,12,15,3A,
Clothes,Shirts,PACC shirts,Black logo tee,M,20,15,3A,
Clothes,Shirts,PACC shirts,Black logo tee,L,15,15,3A,
Clothes,Shirts,PACC shirts,Black logo tee,XL,6,15,3A,
Clothes,Shirts,Specialty shirts,Tie-dye tee,M,4,20,3C,
Clothes,Shirts,Specialty shirts,Tie-dye tee,L,3,20,3C,
Clothes,Sweaters,,Grey hoodie,M,10,25,3B,
Clothes,Sweaters,,Grey hoodie,L,7,25,3B,
Toys,Board Games,,Monopoly,,2,20,4A,
Toys,Board Games,,Uno,,5,8,4A,
Toys,Stuffed Animals,,Teddy bear,,9,12,4B,
Books,Fiction,,Charlotte's Web,,4,9,5A,9780064400558
Books,Non-fiction,,The Way Things Work,,1,18,5B,
`;
function download(name, text) {
  if (NATIVE) { NATIVE.share(name, text); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function exportCSV() {
  const list = Object.values(items).sort(byName);
  // Same columns as the template: category, subcategory, folder (folder 2, …), item, size.
  const split = p => p.length >= 3 && isSize(last(p)) ? [p.slice(0, -2), p[p.length - 2], last(p)] : [p.slice(0, -1), last(p) || '', ''];
  const folders = Math.max(1, ...list.map(it => split(it.path)[0].length - 2));
  const names = ['category', 'subcategory', 'folder'].concat(Array.from({ length: folders - 1 }, (_, i) => 'folder ' + (i + 2)), 'item', 'size');
  const cells = p => { const [pre, item, size] = split(p); const c = Array(2 + folders).fill(''); pre.forEach((v, i) => { c[i] = v; }); return c.concat(item, size); };
  const q = s => /[",\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : s;
  const lines = [names.concat('qty', 'price', 'location', 'at_events', 'barcode').join(',')].concat(list.map(it => cells(it.path).map(q).concat(it.qty, priceOf(it.path) ?? '', q(locOf(it.path)), awayQty(it.id), q(it.barcode || '')).join(',')));
  download(`inventory-${todayStr()}.csv`, lines.join('\n') + '\n');
}
function openTemplate() {
  openModal(() => {
    $('#sheet').innerHTML = head('Blank template') + `
      <p>Send this to anyone who's sending you stock, or fill it in yourself. Open it in Excel or Google Sheets, add one row for each item, then bring it back with Import a list.</p>
      <ul class="plain">
        <li><b>Clothes:</b> one row per size. Put S, M, L and so on in the size column.</li>
        <li><b>Board games, books, toys:</b> leave the size column empty.</li>
        <li><b>qty</b> is how many there are. <b>price</b> is what it sells for (sizes share their design's price). <b>location</b> is the shelf spot, like 3A.</li>
        <li><b>barcode</b> is optional: use the one already on a book or game box. Leave it empty and Stock Deck makes a sticker code.</li>
      </ul>
      <div class="tplpreview"><table>${TEMPLATE.trim().split('\n').slice(0, 9).map((l, i) => `<tr>${l.split(',').map(c => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table></div>
      <div class="row gap"><button class="btn" id="tplBlank">Download empty template</button><button class="btn primary grow" id="tplEx">Download template with examples</button></div>`;
  });
  $('#sheet').onclick = e => {
    if (e.target.id === 'tplBlank') download('stockdeck-template.csv', TEMPLATE.split('\n')[0] + '\n');
    if (e.target.id === 'tplEx') download('stockdeck-template-with-examples.csv', TEMPLATE);
  };
}
function openImport() {
  let mode = 'add', parsed = null;
  const draw = () => {
    $('#sheet').innerHTML = head('Import a list') + `
      <p>Choose a CSV file, or copy rows from Excel or Google Sheets and paste them below. Use the same columns as the <button class="linkbtn" id="tplLink">template</button>: category, subcategory, folder, item, size, qty, price, location, barcode. Folder is for a folder inside the subcategory, like PACC shirts; leave it empty if you don't need one. Leave size empty for books, games and toys. Need more levels? Add more columns before item.</p>
      <label class="btn file">Choose a file<input type="file" id="fileIn" accept=".csv,.txt,.tsv,text/csv,text/plain,text/comma-separated-values" hidden></label>
      <textarea id="csvIn" rows="7" placeholder="category,subcategory,folder,item,size,qty,price&#10;Clothes,Shirts,PACC shirts,Black logo tee,M,20,15&#10;Toys,Board Games,,Monopoly,,2,20"></textarea>
      <p class="q">What should the numbers do?</p>
      <div class="seg three"><button data-mode="add" class="${mode === 'add' ? 'on' : ''}">Add to stock<small>A new shipment</small></button>
      <button data-mode="remove" class="${mode === 'remove' ? 'on' : ''}">Take out<small>Sold or given away</small></button>
      <button data-mode="replace" class="${mode === 'replace' ? 'on' : ''}">Replace<small>After a full count</small></button></div>
      <div id="preview" class="muted"></div>
      <button class="btn primary wide" id="doImport" disabled>Import</button>`;
  };
  const preview = () => {
    parsed = interpret(parseCSV($('#csvIn').value));
    const p = $('#preview');
    if (!parsed.recs.length) { p.textContent = ''; $('#doImport').disabled = true; return; }
    const newN = parsed.recs.filter(r => !byPath.has(key(r.path))).length;
    p.innerHTML = `<p><b>${plural(parsed.recs.length, 'row')}</b>: ${plural(newN, 'new item')} and ${parsed.recs.length - newN} already in the inventory.${mode === 'remove' && newN ? ' New items are skipped when taking out.' : ''}<br>
      First row reads as ${esc(parsed.recs[0].path.join(' / '))}, quantity ${parsed.recs[0].qty}.</p>`;
    $('#doImport').disabled = false;
    $('#doImport').textContent = { add: `Add ${plural(parsed.recs.length, 'row')} to stock`, remove: `Take out ${plural(parsed.recs.length, 'row')}`, replace: `Replace ${plural(parsed.recs.length, 'number')}` }[mode];
  };
  openModal(draw, null, false);
  $('#sheet').oninput = e => { if (e.target.id === 'csvIn') preview(); };
  $('#sheet').onchange = async e => { if (e.target.id === 'fileIn' && e.target.files[0]) { $('#csvIn').value = (await readText(e.target.files[0])).replace(/^﻿/, ''); preview(); } };
  $('#sheet').onclick = e => {
    if (e.target.id === 'tplLink') { openTemplate(); return; }
    const m = e.target.closest('[data-mode]');
    if (m) { mode = m.dataset.mode; const v = $('#csvIn').value; draw(); $('#csvIn').value = v; preview(); }
    if (e.target.id === 'doImport' && parsed && parsed.recs.length) {
      let n = 0; const tagJobs = [];
      for (const r of parsed.recs) {
        const k = key(r.path); let id = byPath.get(k);
        if (!id) { if (mode === 'remove') continue; id = uid(); }
        push({ type: 'upsert', id, path: r.path, barcode: r.bc || undefined });
        if (mode === 'replace') push({ type: 'set', id, n: r.qty, loc: 'center' });
        else if (r.qty) push({ type: 'delta', id, n: mode === 'remove' ? -r.qty : r.qty, loc: 'center' });
        byPath.set(k, id); n++;
        const tgt = r.path.length > 1 && isSize(last(r.path)) ? r.path.slice(0, -1) : r.path;
        if (r.price != null) push({ type: 'attr', path: tgt, price: r.price });
        if (r.loc) push({ type: 'attr', path: tgt, loc: r.loc });
        if (mode === 'add' && r.qty > 0) tagJobs.push([id, r.qty]);
      }
      recompute(); tagJobs.forEach(([id, q]) => queueTags(id, q));
      commit(); closeModal(); toast(`Imported ${plural(n, 'row')}${tagJobs.length ? '. Stickers added to Print stickers.' : ''}`);
    }
  };
}

// ---------- Google Sheet backup (laptop) ----------
async function openSheetSetup() {
  let st = null, script = '';
  try { st = await (await net('api/sheet', { timeout: 3000 })).json(); } catch { }
  try { script = await (await net('google-sheet-backup.gs', { timeout: 3000 })).text(); } catch { }
  if (!st || st.error === 'only on the center laptop') { openModal(() => { $('#sheet').innerHTML = head('Google Sheet backup') + '<p>Set this up on the center laptop itself.</p>'; }); return; }
  const when = t => t ? new Date(t * 1000).toLocaleString() : 'never';
  openModal(() => {
    const connected = !!st.url;
    $('#sheet').innerHTML = head('Google Sheet backup') + `
      ${connected ? `<div class="statusbox ${st.error ? 'bad' : 'good'}"><b>${st.error ? "The last backup didn't go through." : 'Backing up to your Google Sheet.'}</b>
        <span>${st.error ? esc(st.error) : `Last backup ${when(st.last_ok)}. It updates about 10 seconds after any change, and every 10 minutes. Edits you make in the Inventory tab (qty, price, location, or a new row with qty filled in last) come back here within about 30 seconds${st.pulled ? `. ${plural(st.pulled, 'edit')} brought in so far, last ${when(st.pulled_at)}` : ''}.`}</span></div>` :
        `<p>Keep a copy of the whole inventory in a Google Sheet that updates by itself. If this laptop ever breaks, download the sheet's Inventory tab as a CSV and import it on a new laptop.</p>`}
      <ol class="steps">
        <li>Make a new Google Sheet (sheets.new) and name it something like <b>Stock Deck backup</b>.</li>
        <li>In the sheet, open <b>Extensions</b>, then <b>Apps Script</b>. Delete what's there and paste this script. <button class="btn small" id="copyScript">Copy the script</button></li>
        <li>Click <b>Deploy</b>, then <b>New deployment</b>. Choose type <b>Web app</b>. Set <b>Execute as: Me</b> and <b>Who has access: Anyone</b>. Click <b>Deploy</b> and allow access when Google asks.</li>
        <li>Copy the <b>Web app URL</b> and paste it here.</li>
      </ol>
      <textarea id="scriptText" rows="5" readonly>${esc(script)}</textarea>
      <label for="sheetUrl">Web app URL</label>
      <div class="setrow"><input id="sheetUrl" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(st.url || '')}"><button class="btn primary" id="sheetSave">${connected ? 'Save and back up now' : 'Connect'}</button></div>
      <p id="sheetMsg" class="muted small"></p>
      ${connected ? '<div class="row gap"><button class="btn" id="sheetTest">Back up now</button><button class="btn danger" id="sheetOff">Disconnect</button></div>' : ''}
      <p class="muted small">Tablets don't need any setup. Their changes reach the sheet once they sync with this laptop.</p>`;
  }, null, false);
  const run = async body => {
    $('#sheetMsg').textContent = 'Sending the inventory to Google…';
    try { st = await (await net('api/sheet', { method: 'POST', body: JSON.stringify(body), timeout: 70000 })).json(); } catch (e) { $('#sheetMsg').textContent = "Stock Deck on this laptop didn't answer."; return; }
    if (st.error) { $('#sheetMsg').innerHTML = `<span class="down">${esc(st.error)}</span>`; return; }
    openSheetSetup(); toast(body.url === '' ? 'Disconnected from the Google Sheet' : 'Backed up to the Google Sheet');
  };
  $('#sheet').onclick = e => {
    if (e.target.id === 'copyScript') { const t = $('#scriptText'); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(script) : Promise.reject()).then(() => toast('Script copied'), () => { document.execCommand('copy'); toast('Script copied'); }); }
    if (e.target.id === 'sheetSave') { const u = $('#sheetUrl').value.trim(); if (!u) { $('#sheetMsg').textContent = 'Paste the Web app URL first.'; return; } run({ url: u }); }
    if (e.target.id === 'sheetTest') run({ test: true });
    if (e.target.id === 'sheetOff' && confirm('Stop backing up to the Google Sheet? The sheet keeps what it has.')) run({ url: '' });
  };
}

// ---------- setup (tablet app: connect to the center laptop) ----------
function openSetup(first) {
  openModal(() => {
    $('#sheet').innerHTML = (first ? '<div class="welcome"><span class="logo-mark big">' + ic('sell') + '</span><b>PACC Store</b></div>' : '') + head(first ? 'Connect to the center laptop' : 'Center laptop address') + `
      <p>Type the address shown at the bottom left of Stock Deck on the center laptop.</p>
      <label for="srvIn">Laptop address</label>
      <input id="srvIn" inputmode="decimal" placeholder="e.g. 192.168.1.50" value="${esc((settings.server || '').replace(/^https?:\/\//, '').replace(/:8080$/, ''))}">
      <label for="devIn">Name for this tablet</label><input id="devIn" value="${esc(deviceName)}">
      <p id="srvMsg" class="muted"></p>
      <button class="btn primary wide" id="srvConnect">Connect and download the inventory</button>
      ${first ? '<button class="btn wide" data-close>Not now, work offline</button>' : ''}`;
    setTimeout(() => $('#srvIn') && $('#srvIn').focus(), 60);
  }, null, false);
  $('#sheet').onclick = async e => {
    if (e.target.id !== 'srvConnect') return;
    const url = normalizeServer($('#srvIn').value), msg = $('#srvMsg');
    if (!url) { msg.innerHTML = '<span class="down">Type the address, like 192.168.1.50</span>'; return; }
    const nm = $('#devIn').value.trim(); if (nm) { deviceName = nm.slice(0, 40); save('inv.device', deviceName); }
    msg.textContent = 'Connecting…';
    try { const r = await net(url + '/api/ping', { timeout: 5000 }); const j = await r.json(); if (!j.ok) throw 0; }
    catch { msg.innerHTML = `<span class="down">Can't reach ${esc(url)}.</span> Make sure this tablet is on the center WiFi and Stock Deck is running on the laptop.`; return; }
    if (settings.server && settings.server !== url) serverVersion = -1;
    settings.server = url; save('inv.settings', settings);
    msg.textContent = 'Downloading the inventory and photos…';
    await sync(); await downloadPhotos();
    closeModal(); toast(`Connected. ${plural(Object.keys(items).length, 'item')} downloaded.`); if (typeof maybeAskEvent === 'function') setTimeout(maybeAskEvent, 300);
  };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter') $('#srvConnect').click(); };
}

// ---------- menu / settings, history, low stock ----------
async function openMenu() {
  let info = null, laptop = null;
  const onLaptop = !IN_APP && ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!IN_APP || settings.server) { try { info = await (await net(apiUrl('api/info'), { timeout: 1500 })).json(); } catch { } }
  let upd = null;
  if (onLaptop) { try { laptop = await (await net('api/laptop', { timeout: 1500 })).json(); } catch { } try { upd = await (await net('api/update', { timeout: 1500 })).json(); } catch { } }
  openModal(() => {
    const total = Object.values(items).reduce((s, i) => s + Math.max(0, i.qty), 0);
    const addr = info && info.ips && info.ips.length ? info.ips[0] : null;
    $('#sheet').innerHTML = head(DESK ? 'Settings' : 'Menu', `${plural(Object.keys(items).length, 'item')}, ${total} pieces at the center`) + `
      ${!IN_APP && addr ? `<div class="statusbox good"><b>Tablets connect to ${esc(addr)}</b>${info.apk ? `<span>To install the tablet app, open http://${esc(addr)}:${info.port}/apk in the tablet's Chrome.</span>` : ''}</div>` : ''}
      ${DESK ? '' : `<div class="menu">
        <button class="btn wide" id="mImport">${ic('file')}Import a list</button>
        <button class="btn wide" id="mType">${ic('type')}Type numbers</button>
        <button class="btn wide" id="mExport">${ic('download')}Export to CSV</button>
        <button class="btn wide" id="mTemplate">${ic('list')}Blank template</button>
        <button class="btn wide" id="mTags">${ic('scan')}Print stickers</button>
        <button class="btn wide" id="mLocs">${ic('home')}Locations</button>
        <button class="btn wide" id="mOrder">${ic('warn')}Order more</button>
        <button class="btn wide" id="mSales">${ic('history')}Sales</button>
        <button class="btn wide" id="mEvents">${ic('event')}Tablets at events</button>
        <button class="btn wide" id="mLow">${ic('warn')}Running low</button>
        <button class="btn wide" id="mHist">${ic('history')}History</button></div>`}
      <div class="menu"><button class="btn wide" id="mSync">Sync now</button>${IN_APP ? '<button class="btn wide" id="mServer">Center laptop address</button>' : ''}${pinOn() ? '<button class="btn wide" id="mLock">Lock this tablet</button>' : ''}${DESK ? `<button class="btn wide" id="mPin">${appSettings.pin_hash ? 'Change the tablet PIN' : 'Set a tablet PIN'}</button><button class="btn wide" id="mCard">Card payment link (Givebutter)</button><button class="btn wide" id="mSell">Tablet sell screen and receipts</button>` : ''}</div>
      ${!DESK && typeof tabletUpdate === 'function' && tabletUpdate() ? `<div class="statusbox warn"><b>A newer tablet app is ready</b><span>The center laptop has a newer version of Stock Deck.</span><button class="btn primary" id="mUpdate">Update the tablet app</button></div>` : ''}
      ${upd ? updateBox(upd) : ''}
      ${laptop && laptop.windows ? `<div class="laptopbox"><h3>This laptop</h3>
        <label class="check"><input type="checkbox" id="lpAuto" ${laptop.autostart ? 'checked' : ''}> Start Stock Deck when this laptop turns on</label>
        <p class="muted small">Closing this window doesn't stop Stock Deck. It keeps running so the tablets can sync. Open it again from the Stock Deck icon on the Desktop or in the Start menu.</p>
        <div class="row gap"><button class="btn" id="lpShort">Make the Desktop and Start menu icons again</button><button class="btn danger" id="lpQuit">Stop Stock Deck</button></div>
        <p class="muted small">Data folder: ${esc(laptop.data)}</p></div>` : ''}
      <label for="lowIn">Warn me when there are this many or fewer</label>
      <div class="setrow"><input id="lowIn" type="number" inputmode="numeric" value="${settings.low}"><button class="btn" id="lowBtn">Save</button></div>
      <label for="devIn">Name for this ${IN_APP ? 'tablet' : 'device'} (shown in History)</label>
      <div class="setrow"><input id="devIn" value="${esc(deviceName)}"><button class="btn" id="devBtn">Save</button></div>
      ${IN_APP ? '' : `<p class="q">Screen style on this device</p><div class="seg three">${[['auto', 'Automatic'], ['deck', 'Tablet'], ['desk', 'Laptop']].map(([v, l]) => `<button data-layout="${v}" class="${(settings.layout || 'auto') === v ? 'on' : ''}">${l}</button>`).join('')}</div>`}
      <p class="muted small">${IN_APP ? `Laptop ${esc(settings.server || 'not set')}. ` : ''}${online ? 'Connected' : 'Offline'}. ${plural(pending.length, 'change')} and ${plural(photoUploads.length, 'photo')} waiting to send. Last sync ${lastSync ? new Date(lastSync).toLocaleString() : 'never'}.</p>`;
  });
  $('#sheet').onclick = e => {
    const b = e.target.closest('button'); const id = b ? b.id : e.target.id;
    if (id === 'mImport') openImport();
    if (id === 'mType') { closeModal(); view = 'grid'; render(); }
    if (id === 'mExport') exportCSV();
    if (id === 'mTemplate') openTemplate();
    if (id === 'mTags') { closeModal(); openPage('tags'); }
    if (id === 'mLocs') { closeModal(); openPage('locs'); }
    if (id === 'mOrder') { closeModal(); openPage('order'); }
    if (id === 'mSales') { closeModal(); openPage('sales'); }
    if (id === 'mLock') { closeModal(); lockNow(); }
    if (id === 'mPin') setPin();
    if (id === 'mSell' && ACT.sellSettings) { closeModal(); ACT.sellSettings(); }
    if (id === 'mCard') { closeModal(); ACT.cardLink(); }
    if (id === 'mEvents') openEvents();
    if (id === 'mLow') openLow();
    if (id === 'mHist') openHistory();
    if (id === 'mServer') openSetup(false);
    if (id === 'mUpdate') installTabletUpdate();
    if (id === 'upCheck' || id === 'upInstall') updateAction(id === 'upInstall', b);
    if (e.target.id === 'upAuto') net('api/update', { method: 'POST', body: JSON.stringify({ auto: e.target.checked }) }).then(() => toast(e.target.checked ? 'Updates install by themselves' : "Updates won't install by themselves"));
    if (id === 'mSync') sync().then(ok => toast(ok ? 'Synced' : "Can't reach the center laptop"));
    if (id === 'lowBtn') { settings.low = parseInt($('#lowIn').value, 10) || 0; save('inv.settings', settings); render(); toast('Saved'); }
    if (id === 'devBtn') { const v = $('#devIn').value.trim(); if (v) { deviceName = v.slice(0, 40); save('inv.device', deviceName); if (atEvent()) { push({ type: 'kit_info', loc: MY_KIT, name: deviceName }); commit(); } toast('Saved'); } }
    if (id === 'lpShort') net('api/laptop', { method: 'POST', body: JSON.stringify({ shortcuts: true }) }).then(r => toast(r.ok ? 'Icons added to the Desktop and Start menu' : "Couldn't make the icons"));
    if (id === 'lpQuit' && confirm("Stop Stock Deck on this laptop? Tablets keep working, but can't sync until you open it again.")) {
      net('api/quit', { method: 'POST', body: '{}' }).then(() => { document.body.innerHTML = '<div class="stopped"><h1>Stock Deck is stopped</h1><p>Open it again from the Stock Deck icon on the Desktop or in the Start menu. You can close this window.</p></div>'; });
    }
    if (e.target.id === 'lpAuto') net('api/laptop', { method: 'POST', body: JSON.stringify({ autostart: e.target.checked }) }).then(r => toast(r.ok ? (e.target.checked ? 'Stock Deck will start with this laptop' : "Stock Deck won't start by itself") : "Couldn't change that setting"));
    const l = e.target.closest('[data-layout]'); if (l) { settings.layout = l.dataset.layout; save('inv.settings', settings); location.href = location.pathname; }
  };
}
function openLow() {
  const list = Object.values(items).filter(i => i.qty <= settings.low && !shelved(i)).sort((a, b) => a.qty - b.qty || byName(a, b));
  openModal(() => {
    $('#sheet').innerHTML = head('Running low', `${plural(list.length, 'item')} at ${settings.low} or fewer at the center`) +
      `<div class="rlist">${list.map(it => `<div class="rrow ${it.qty <= 0 ? 'diff' : ''}" data-open="${it.id}"><span class="rthumb">${artInner(it.path, false)}</span><span class="rname">${esc(it.path.join(' / '))}</span><span class="rnums"><b>${it.qty}</b>${awayQty(it.id) ? ` <span class="muted">${awayQty(it.id)} out at events</span>` : ''}</span></div>`).join('') || '<p class="muted center">Nothing is running low.</p>'}</div>`;
  });
  $('#sheet').onclick = e => { const o = e.target.closest('[data-open]'); if (o) openItem(o.dataset.open); };
}
async function openHistory() {
  openModal(() => { $('#sheet').innerHTML = head('History') + '<p class="muted center">Loading…</p>'; }, null, false);
  try {
    const r = await net(apiUrl('api/history?limit=400'), { timeout: 8000 }); const list = await r.json();
    const fmt = h => {
      const d = h.op || {};
      if (h.type === 'delta') return `${d.n > 0 ? '+' : ''}${d.n}`;
      if (h.type === 'set') return `set to ${d.n}`;
      if (h.type === 'move') return `moved ${d.n}`;
      return { upsert: 'added or edited', delete: 'deleted', rename_prefix: 'renamed', delete_prefix: 'deleted folder', kit_info: 'event', photo: 'photo', folder: 'sizes setting', event_def: 'event details', past: 'past event', attr: 'details', setting: 'setting', sale: 'sale', void_sale: 'sale deleted', tags: 'stickers' }[h.type] || h.type;
    };
    $('#sheet').innerHTML = head('History', 'The last 400 changes, newest first') + `<div class="rlist">${list.map(h => `
      <div class="rrow"><span class="rname">${esc(h.label)}<span class="muted small">${new Date((h.ts || h.received) * 1000).toLocaleString()}, ${esc(h.device)}</span></span><span class="rnums">${esc(fmt(h))}</span></div>`).join('')}</div>`;
  } catch { $('#sheet').innerHTML = head('History') + '<p class="muted center">History is kept on the center laptop. Connect to its WiFi to see it.</p>'; }
}

// ---------- wiring ----------
const ACT = {
  home: () => { view = 'browse'; navigate([]); },
  inventory: () => { view = 'browse'; gridLoc = null; navigate([]); },
  priceFor: el => openPrice(decP(el.dataset.p), false), locFor: el => openLoc(decP(el.dataset.p)),
  receive: () => startSess('receive'), remove: () => startSess('remove'), count: () => startSess('count'), pack: () => startSess('pack'),
  review: () => openReview(),
  cancelSess: () => { if (confirm('Cancel and throw away these taps?')) { sess = null; saveSess(); render(); } },
  type: () => { if (sess) { toast('Finish or cancel first'); return; } view = view === 'grid' ? 'browse' : 'grid'; render(); },
  typeHere: () => { view = 'grid'; render(); },
  gReceive: () => { gridLoc = null; view = 'grid'; gridMode = 'receive'; save('inv.gridMode', gridMode); render(); },
  gRemove: () => { gridLoc = null; view = 'grid'; gridMode = 'remove'; save('inv.gridMode', gridMode); render(); },
  gCount: () => { gridLoc = null; view = 'grid'; gridMode = 'count'; save('inv.gridMode', gridMode); render(); },
  scan: () => openScan(), event: () => openLocation(), eventEnd: () => openEventEnd(),
  quickSell: () => { if (sess) { toast('Finish packing first'); return; } quickSell = !quickSell; save('inv.quickSell', quickSell); render(); toast(quickSell ? 'Quick sell is on. Each tap on a tile sells one.' : 'Quick sell is off'); },
  menu: () => openMenu(), import: () => openImport(), export: () => exportCSV(), template: () => openTemplate(), sheetSetup: () => openSheetSetup(),
  events: () => openEvents(), low: () => openLow(), history: () => openHistory(),
  folderMenu: () => openFolderMenu(),
  photoHere: () => openPhoto(nav.slice()),
  photoFor: el => openPhoto(decP(el.dataset.p)),
};
document.addEventListener('click', e => {
  if (e.target.closest('#sheet')) return;
  const pm = e.target.closest('[data-pay]'); if (pm) { payMode = pm.dataset.pay; save('inv.payMode', payMode); render(); return; }
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act]) { ACT[a.dataset.act](a); return; }
  const nv = e.target.closest('[data-nav]'); if (nv) { view = 'browse'; navigate(decP(nv.dataset.nav)); }
});
const grid = $('#grid');
let pressTimer = null, longPressed = false;
grid.addEventListener('pointerdown', e => {
  const t = e.target.closest('[data-item]'); if (!t) return;
  longPressed = false;
  pressTimer = setTimeout(() => { longPressed = true; vibrate(30); sess ? openTallyEditor(t.dataset.item) : openItem(t.dataset.item); }, 550);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => grid.addEventListener(ev, () => clearTimeout(pressTimer)));
grid.addEventListener('contextmenu', e => { if (e.target.closest('[data-item],.card')) e.preventDefault(); });
grid.addEventListener('click', e => {
  if (longPressed) { longPressed = false; return; }
  const gm = e.target.closest('[data-gmode]'); if (gm) { gridMode = gm.dataset.gmode; save('inv.gridMode', gridMode); render(); return; }
  const gl = e.target.closest('[data-glayout]'); if (gl) { gridLayout = gl.dataset.glayout; render(); return; }
  const gp = e.target.closest('[data-gpreset]'); if (gp) { PRESETS[gp.dataset.gpreset].forEach(c => extraCols.push(c)); render(); return; }
  if (e.target.id === 'gSave') { saveGrid(); return; }
  if (e.target.id === 'gLocOff') { gridLoc = null; gridVals = {}; render(); return; }
  if (e.target.id === 'gClear') { gridVals = {}; render(); return; }
  const f = e.target.closest('[data-folder]'); if (f) { navigate(nav.concat(f.dataset.folder)); return; }
  const it = e.target.closest('[data-item]');
  if (it) {
    const id = it.dataset.item;
    if (sess) tally(id);
    else if (typeof sellMode === 'function' && sellMode()) addToCart(id);
    else openItem(id);
    return;
  }
  if (e.target.closest('[data-add]')) openAdd();
});
grid.addEventListener('input', e => { if (e.target.classList.contains('cell')) { gridVals[e.target.dataset.k] = e.target.value.replace(/[^\d-]/g, ''); updateSaveButtons(); } });
grid.addEventListener('keydown', e => {
  const t = e.target;
  if (t.id === 'newRow' && e.key === 'Enter') {
    const names = t.value.split(',').map(s => s.trim()).filter(Boolean);
    names.forEach(n => extraRows.push(nav.concat(n))); t.value = ''; render();
    const m = grid._model, idx = m.rows.findIndex(r => key(r) === key(nav.concat(names[0] || '')));
    const first = $(`.cell[data-r="${idx}"][data-c="0"]`); if (first) first.focus(); else { const nr = $('#newRow'); if (nr) nr.focus(); }
    return;
  }
  if (t.id === 'newCol' && e.key === 'Enter') { t.value.split(',').map(s => s.trim()).filter(Boolean).forEach(c => extraCols.push(c.toUpperCase())); t.value = ''; render(); return; }
  if (!t.classList.contains('cell')) return;
  const r = +t.dataset.r, c = +t.dataset.c; let target = null;
  if (e.key === 'Enter' || e.key === 'ArrowDown') target = $(`.cell[data-r="${r + 1}"][data-c="${c}"]`) || (e.key === 'Enter' ? $('#newRow') : null);
  if (e.key === 'ArrowUp') target = $(`.cell[data-r="${r - 1}"][data-c="${c}"]`);
  if (target) { e.preventDefault(); target.focus(); if (target.select) target.select(); }
});
grid.addEventListener('focusin', e => { if (e.target.classList.contains('cell')) e.target.select(); });
$('#crumbs').addEventListener('click', e => { const c = e.target.closest('[data-depth]'); if (c) navigate(nav.slice(0, +c.dataset.depth)); });
$('#backBtn').onclick = () => navigate(nav.slice(0, -1));
$('#syncPill').onclick = () => IN_APP && !settings.server ? openSetup(true) : sync().then(ok => toast(ok ? 'Synced' : "Can't reach the center laptop"));
$('#search').addEventListener('input', e => { query = e.target.value; render(); });

if (!IN_APP && window.isSecureContext && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
if (DESK) net(apiUrl('api/info'), { timeout: 2000 }).then(r => r.json()).then(j => { deskInfo = j; renderSide(); }).catch(() => { });

history.replaceState({ nav: [] }, '');
recompute(); render(); tick();
loadPhotoCache().then(() => { render(); downloadPhotos(); });
if (IN_APP && !settings.server) openSetup(true); else sync();
