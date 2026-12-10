'use strict';
/* Stock Deck screens. Tablets get the "deck" look (big photo cards); the laptop gets the "desk" layout. */

document.body.classList.add(DESK ? 'desk' : 'deck');
let gridMode = load('inv.gridMode', 'receive');
let quickSell = load('inv.quickSell', false);

const KIND = {
  receive: { verb: 'Receive', bar: 'Receiving', icon: '⬇', hint: 'tap a size once for each piece that arrived', done: 'Add to stock' },
  remove: { verb: 'Take out', bar: 'Taking out', icon: '⬆', hint: 'tap a size once for each piece going out (sold, given away, damaged)', done: 'Take out of stock' },
  count: { verb: 'Count', bar: 'Counting', icon: '🔢', hint: 'tap a size once per piece on the shelf, hold to type a number', done: 'Save counts' },
  pack: { verb: 'Pack', bar: 'Packing', icon: '📦', hint: 'tap a size once for each piece you bring, hold to type a number', done: 'Take these with me' },
};

// ---------- cards ----------
function hue(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
function artHtml(path, folder, icon) {
  const src = photoSrc(artFor(path, folder));
  if (src) return `<div class="art"><img src="${src}" alt="" loading="lazy" draggable="false"></div>`;
  const h = hue(path.join('/'));
  return `<div class="art"><div class="ph" style="--h:${h}">${icon || esc((last(path) || '?').slice(0, 2).toUpperCase())}</div></div>`;
}
function card({ cls = '', attrs = '', path, folder, icon, title, kicker, sub, badge, badgeCls = '', big }) {
  return `<button class="card ${cls}" ${attrs}>${artHtml(path, folder, icon)}
    ${big ? `<div class="bigname">${esc(big)}</div>` : ''}
    ${badge != null ? `<div class="badge ${badgeCls}">${badge}</div>` : ''}
    <div class="meta">${kicker ? `<div class="k">${esc(kicker)}</div>` : ''}${title ? `<div class="t">${esc(title)}</div>` : ''}${sub ? `<div class="s">${sub}</div>` : ''}</div>
  </button>`;
}
function folderCard(c, path) {
  let sub, badge = null, badgeCls = '', cls = 'folder';
  if (sess) { sub = `${c.tallied} of ${c.sub + (c.leaf ? 1 : 0)} done`; }
  else if (atEvent()) { sub = c.mine ? `${c.total} at center` : `none with you · ${c.total} at center`; badge = c.mine || null; badgeCls = 'ev'; if (!c.mine) cls += ' none'; }
  else { sub = c.draft ? 'empty — tap to fill' : `${plural(c.sub + (c.leaf ? 1 : 0), 'item')}`; badge = c.total; }
  return card({ cls, attrs: `data-folder="${esc(c.name)}"`, path, folder: true, icon: iconFor(c.name), title: c.name, sub, badge, badgeCls });
}
function leafCard(it, showPath) {
  const name = last(it.path), size = isSize(name) && !showPath;
  const kicker = showPath ? it.path.slice(0, -1).join(' › ') : '';
  const base = { attrs: `data-item="${it.id}"`, path: it.path, folder: false, kicker, title: size ? '' : name, big: size ? name : '' };
  if (sess) {
    const c = sess.counts[it.id], k = sess.kind;
    const shown = c == null ? null : (k === 'receive' ? '+' + c : k === 'remove' ? '−' + c : c);
    const info = { receive: `now ${it.qty}`, remove: `now ${it.qty}`, count: `was ${it.qty}`, pack: `${it.qty} at center` }[k];
    return card({ ...base, cls: `leaf tally ${c == null ? '' : 'done'} ${size ? 'size' : ''}`, badge: shown, badgeCls: 'tally', sub: c == null ? `${info} · tap +1` : info });
  }
  if (atEvent()) {
    const mine = kitQty(MY_KIT, it.id);
    if (!mine) return card({ ...base, cls: `leaf none ${size ? 'size' : ''}`, sub: `<b>None with you today</b><br>${it.qty} at the center` });
    return card({ ...base, cls: `leaf ${stockClass(mine)} ${size ? 'size' : ''}`, badge: mine, badgeCls: stockClass(mine), sub: `with you · ${it.qty} at center` });
  }
  const away = awayQty(it.id);
  return card({ ...base, cls: `leaf ${stockClass(it.qty)} ${size ? 'size' : ''}`, badge: it.qty, badgeCls: stockClass(it.qty),
    sub: (it.qty <= 0 ? 'out of stock' : 'in stock') + (away ? ` · +${away} at events` : '') });
}
const addCard = () => `<button class="card add" data-add="1"><div class="art"><div class="ph plus">＋</div></div><div class="meta"><div class="t">Add here</div><div class="s">${nav.length ? 'sizes, items or folders' : 'a category'}</div></div></button>`;

// ---------- main render ----------
function render() {
  pruneDrafts();
  renderSide(); renderTop(); renderSync(); renderSessBar();
  const g = $('#grid');
  if (query.trim()) { g.className = 'cards'; g.innerHTML = renderSearch(); return; }
  if (view === 'grid') { g.className = 'matrixview'; renderMatrix(g); return; }
  g.className = DESK ? 'deskview' : 'deckview';
  g.innerHTML = DESK ? renderDesk() : renderDeck();
}
function renderSearch() {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const res = Object.values(items).filter(it => { const hay = (it.path.join(' ') + ' ' + it.barcode).toLowerCase(); return terms.every(t => hay.includes(t)); }).sort(byName);
  return `<div class="sec">Results for “${esc(query)}” · ${res.length}</div><div class="cardgrid">${res.slice(0, 200).map(it => leafCard(it, true)).join('')}</div>` +
    (res.length ? '' : `<div class="empty">Nothing matches “${esc(query)}”.</div>`);
}

function hero(path) {
  const all = itemsUnder(path);
  const center = all.reduce((s, i) => s + i.qty, 0), mine = all.reduce((s, i) => s + kitQty(MY_KIT, i.id), 0), away = all.reduce((s, i) => s + awayQty(i.id), 0);
  const src = photoSrc(artFor(path, true));
  const stats = atEvent() ? `<b>${mine}</b> with you · ${center} at the center` : `<b>${center}</b> at the center${away ? ` · ${away} out at events` : ''}`;
  return `<div class="hero">${src ? `<div class="hero-bg" style="background-image:url('${src}')"></div>` : ''}
    <div class="hero-art">${artHtml(path, true, iconFor(last(path)))}</div>
    <div class="hero-info"><div class="k">${esc(path.slice(0, -1).join(' › ') || 'Inventory')}</div><h1>${esc(last(path))}</h1>
      <div class="hero-stats">${stats} · ${plural(all.length, 'item')}</div>
      <div class="hero-btns"><button class="hbtn" data-act="photoHere">📷 ${photos[key(path)] ? 'Change photo' : 'Add photo'}</button>
      ${atEvent() || sess ? '' : '<button class="hbtn" data-act="typeHere">⌨ Type numbers</button>'}
      <button class="hbtn" data-act="folderMenu">⋯ More</button></div></div></div>`;
}
function renderDeck() {
  const kids = children(nav);
  let html = '';
  if (nav.length) html += hero(nav);
  else if (atEvent() && !sess) {
    const mine = Object.entries(kits[MY_KIT]?.stock || {}).map(([id, n]) => items[id]).filter(Boolean).sort(byName);
    html += `<div class="sec">With you at ${esc(event.name)} · ${plural(mine.length, 'item')}</div>` +
      (mine.length ? `<div class="shelf">${mine.map(it => leafCard(it, true)).join('')}</div>` : `<div class="empty small">Nothing packed yet. Tap <b>📦 Pack</b> on the left.</div>`);
    html += `<div class="sec">Everything</div>`;
  } else {
    const low = Object.values(items).filter(i => i.qty <= settings.low).sort((a, b) => a.qty - b.qty || byName(a, b));
    html += `<div class="sec">Inventory</div>`;
    if (!kids.length) html += `<div class="empty">No inventory yet. Tap <b>Add here</b> to make categories (Shirts, Sweaters, Toys, Books…), or open <b>☰ Menu → Import</b> to load a spreadsheet.</div>`;
    if (low.length && !sess) html = `<div class="sec">Running low · ${low.length}</div><div class="shelf">${low.slice(0, 30).map(it => leafCard(it, true)).join('')}</div>` + html;
  }
  html += `<div class="cardgrid">${kids.map(c => (c.leaf && !c.sub) ? leafCard(c.leaf, false) : folderCard(c, nav.concat(c.name))).join('')}${(!atEvent() || sess) ? addCard() : ''}</div>`;
  return html;
}

// ----- laptop layout -----
function isDesign(path) {
  const u = itemsUnder(path).filter(i => i.path.length > path.length);
  return u.length > 0 && u.every(i => i.path.length === path.length + 1) && u.filter(i => isSize(last(i.path))).length / u.length >= 0.6;
}
function dcard(path, leaves, isSingle) {
  const ppath = isSingle ? leaves[0].path : path;
  const src = photoSrc(artFor(ppath, !isSingle));
  const sorted = isSingle ? leaves : leaves.slice().sort((a, b) => cmpName(last(a.path), last(b.path)));
  const total = leaves.reduce((s, i) => s + i.qty, 0), away = leaves.reduce((s, i) => s + awayQty(i.id), 0);
  return `<div class="dcard">
    <button class="dimg ${src ? 'hasimg' : ''}" data-act="photoFor" data-p="${encP(ppath)}" title="Add or change photo">${src ? `<img src="${src}" alt="">` : '<span>📷<br>Add photo</span>'}</button>
    <div class="dbody">
      ${isSingle ? `<div class="dname">${esc(last(path))}</div>` : `<button class="dname link" data-nav="${encP(path)}">${esc(last(path))}</button>`}
      <div class="dpath">${esc(path.slice(0, -1).join(' › '))}${leaves[0].barcode && isSingle ? ' · ' + esc(leaves[0].barcode) : ''}</div>
      <div class="chips">${sorted.map(it => `<button class="sz ${stockClass(it.qty)}" data-item="${it.id}" title="${esc(it.path.join(' › '))}"><b>${esc(isSingle ? 'In stock' : last(it.path))}</b><span>${it.qty}</span>${awayQty(it.id) ? `<i>+${awayQty(it.id)}</i>` : ''}</button>`).join('')}</div>
    </div>
    <div class="dtotal"><b>${total}</b><small>at center${away ? `<br>+${away} at events` : ''}</small></div></div>`;
}
function renderDesk() {
  const kids = children(nav);
  const all = itemsUnder(nav), pieces = all.reduce((s, i) => s + i.qty, 0);
  let html = `<div class="d-head"><div><div class="d-k">${esc(nav.slice(0, -1).join(' › ') || (nav.length ? 'Inventory' : ''))}</div><h1>${esc(last(nav) || 'Inventory')}</h1>
    <div class="d-sub">${plural(all.length, 'item')} · ${pieces} pieces at the center</div></div>
    <div class="d-actions"><button class="btn primary" data-add="1">＋ New</button>${nav.length ? `<button class="btn" data-act="photoHere">📷 Photo</button><button class="btn" data-act="typeHere">⌨ Type numbers</button><button class="btn" data-act="folderMenu">⋯</button>` : ''}</div></div>`;
  if (nav.length && isDesign(nav)) return html + `<div class="dlist">${dcard(nav, itemsUnder(nav), false)}</div>`;
  const folders = [], designs = [], singles = [];
  for (const c of kids) {
    const p = nav.concat(c.name);
    if (c.leaf && !c.sub) singles.push(c.leaf);
    else if (!c.draft && isDesign(p)) designs.push(p);
    else folders.push(c);
  }
  if (folders.length) html += `<div class="sec">${nav.length ? 'Folders' : 'Categories'}</div><div class="cardgrid small">${folders.map(c => folderCard(c, nav.concat(c.name))).join('')}</div>`;
  if (designs.length) html += `<div class="sec">${plural(designs.length, 'design')}</div><div class="dlist">${designs.map(p => dcard(p, itemsUnder(p), false)).join('')}</div>`;
  if (singles.length) {
    const sizeLeaves = singles.filter(i => isSize(last(i.path)));
    if (sizeLeaves.length / singles.length >= 0.6 && nav.length) html += `<div class="dlist">${dcard(nav, singles, false)}</div>`;
    else html += `<div class="sec">${plural(singles.length, 'item')}</div><div class="dlist">${singles.sort(byName).map(it => dcard(it.path, [it], true)).join('')}</div>`;
  }
  if (!kids.length) html += `<div class="empty">Nothing here yet. Click <b>＋ New</b> to add categories, designs or sizes, or use <b>Receive shipment</b> on the left to type a whole box in at once.</div>`;
  return html;
}

// ---------- side navigation ----------
let deskInfo = null;
function renderSide() {
  const s = $('#side');
  if (DESK) {
    const nb = (act, icon, label, on) => `<button class="nav ${on ? 'on' : ''}" data-act="${act}"><span>${icon}</span>${label}</button>`;
    const top = children([]).filter(c => !c.leaf || c.sub);
    const g = view === 'grid';
    s.innerHTML = `<div class="logo"><div class="logo-mark"><i></i><i></i><i></i><i></i></div>Stock Deck</div>
      ${nb('inventory', '▦', 'Inventory', !g)}
      ${nb('gReceive', '⬇', 'Receive shipment', g && gridMode === 'receive')}
      ${nb('gRemove', '⬆', 'Take out', g && gridMode === 'remove')}
      ${nb('gCount', '🔢', 'Count shelf', g && gridMode === 'count')}
      <div class="navsec">Data</div>
      ${nb('import', '📄', 'Import spreadsheet')}${nb('export', '💾', 'Export to CSV')}
      ${nb('events', '🎪', `Tablets at events <em>${Object.values(kits).filter(k => k.active || Object.keys(k.stock).length).length || ''}</em>`)}
      ${nb('low', '⚠', `Low stock <em>${Object.values(items).filter(i => i.qty <= settings.low).length || ''}</em>`)}
      ${nb('history', '🕘', 'History')}${nb('menu', '⚙', 'Settings')}
      ${top.length ? `<div class="navsec">Categories</div>${top.map(c => `<button class="nav cat" data-nav="${encP([c.name])}"><span>${iconFor(c.name)}</span>${esc(c.name)}</button>`).join('')}` : ''}
      <div class="sidefoot">${deskInfo && deskInfo.ips && deskInfo.ips[0] ? `Tablets connect to<br><b>${esc(deskInfo.ips[0])}</b>` : 'Stock Deck'}</div>`;
    return;
  }
  const rb = (act, icon, label, on, extra = '') => `<button class="rail ${on ? 'on' : ''} ${extra}" data-act="${act}"><span>${icon}</span><small>${label}</small></button>`;
  const k = sess && sess.kind;
  let html = rb('home', '⌂', 'Home', !nav.length && !k && view !== 'grid');
  if (atEvent()) {
    html += rb('quickSell', '💵', 'Quick sell', quickSell && !k) + rb('pack', '📦', 'Pack', k === 'pack') + rb('scan', '▦', 'Scan') +
      rb('eventEnd', '🏁', 'Back at center', false, 'ev') + rb('menu', '☰', 'Menu');
  } else {
    html += rb('receive', '⬇', 'Receive', k === 'receive') + rb('remove', '⬆', 'Take out', k === 'remove') + rb('count', '🔢', 'Count', k === 'count') +
      rb('type', '⌨', 'Type', view === 'grid') + rb('scan', '▦', 'Scan') + rb('event', '🎪', 'Event') + rb('menu', '☰', 'Menu');
  }
  s.innerHTML = `<div class="rail-logo"><i></i><i></i><i></i><i></i></div>${html}`;
}
function renderTop() {
  const parts = [`<button class="crumb" data-depth="0">${DESK ? 'Inventory' : 'Home'}</button>`];
  nav.forEach((s, i) => parts.push(`<span class="sep">›</span><button class="crumb" data-depth="${i + 1}">${esc(s)}</button>`));
  $('#crumbs').innerHTML = parts.join('');
  $('#backBtn').hidden = !nav.length;
  const c = $('#crumbs'); c.scrollLeft = c.scrollWidth;
  const ev = $('#evChip');
  ev.innerHTML = atEvent() ? `<button class="chip ev" data-act="eventEnd">🎪 ${esc(event.name)}</button>` : (DESK ? '' : `<button class="chip" data-act="event">📍 At center</button>`);
  document.body.classList.toggle('at-event', atEvent());
  const b = $('#banner');
  if (atEvent() && !sess) {
    const n = Object.values(kits[MY_KIT]?.stock || {}).reduce((a, x) => a + Math.max(0, x), 0);
    b.hidden = false; b.className = 'evbanner';
    b.innerHTML = quickSell ? `💵 <b>Quick sell is on</b> · tap a size = sold 1 · ${plural(n, 'piece')} with you`
      : `🎪 <b>${esc(event.name)}</b> · ${plural(n, 'piece')} with you · tap a size, then <b>Sold 1</b> (or turn on 💵 Quick sell)`;
  } else b.hidden = true;
}
function renderSync() {
  const p = $('#syncPill'); const n = pending.length + photoUploads.length;
  if (IN_APP && !settings.server) { p.className = 'pill off'; p.textContent = 'Not set up'; return; }
  if (syncing && n) { p.className = 'pill busy'; p.textContent = `Sending ${n}…`; return; }
  if (online) { p.className = 'pill ok'; p.textContent = n ? `Online · ${n} to send` : '● Synced'; }
  else { p.className = 'pill off'; p.textContent = n ? `● Offline · ${n} saved` : '● Offline'; }
}
function renderSessBar() {
  const bar = $('#countBar');
  document.body.classList.toggle('in-sess', !!sess);
  if (!sess) { bar.hidden = true; return; }
  const K = KIND[sess.kind], n = Object.keys(sess.counts).length, pcs = Object.values(sess.counts).reduce((a, b) => a + b, 0);
  bar.hidden = false; bar.className = 'sess-' + sess.kind;
  bar.innerHTML = `<div class="sb-l"><span class="sb-icon">${K.icon}</span><div><b>${K.bar}${sess.kind === 'pack' && event ? ' for ' + esc(event.name) : ''}</b> · ${plural(n, 'item')}${sess.kind !== 'count' ? `, ${plural(pcs, 'piece')}` : ''}<div class="small">${K.hint}</div></div></div>
    <div class="sb-r">${sess.kind === 'receive' ? '<button class="btn" data-act="import">📄 Import list</button>' : ''}<button class="btn" data-act="cancelSess">Cancel</button><button class="btn primary" data-act="review">Review &amp; finish</button></div>`;
}
function tick() { const c = $('#clock'); if (c) c.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
setInterval(tick, 20000);

// ---------- typing grid (fast on the laptop, works on tablets too) ----------
let gridLayout = null, extraRows = [], extraCols = [], gridVals = {}, gridFor = '';
function gridModel() {
  const leaves = itemsUnder(nav).filter(it => it.path.length > nav.length);
  const sizeLike = leaves.filter(it => isSize(last(it.path))).length;
  const draftRows = [...drafts].map(d => d.split(SEP)).filter(p => p.length > nav.length && startsWith(p, nav));
  const layout = gridLayout || (leaves.length ? (sizeLike / leaves.length >= 0.6 ? 'matrix' : 'list') : (draftRows.length || nav.length ? 'matrix' : 'list'));
  if (layout === 'matrix') {
    const rows = new Map(), cols = new Set(extraCols);
    for (const it of leaves) { const rp = it.path.slice(0, -1); if (rp.length < nav.length) continue; const k = key(rp); if (!rows.has(k)) rows.set(k, rp); cols.add(last(it.path)); }
    for (const p of draftRows.concat(extraRows)) { const k = key(p); if (!rows.has(k) && !byPath.has(k)) rows.set(k, p); }
    let colList = [...cols].sort(cmpName); if (!colList.length) colList = ['S', 'M', 'L', 'XL'];
    return { layout, rows: [...rows.values()].sort((a, b) => a.join(' ').localeCompare(b.join(' '), undefined, { numeric: true })), cols: colList };
  }
  const rowList = leaves.map(it => it.path).concat(extraRows.filter(p => !byPath.has(key(p)))).sort((a, b) => a.join(' ').localeCompare(b.join(' '), undefined, { numeric: true }));
  return { layout, rows: rowList, cols: ['Qty'] };
}
const cellPath = (m, row, col) => m.layout === 'matrix' ? row.concat(col) : row;
function renderMatrix(g) {
  if (gridFor !== key(nav)) { extraRows = []; extraCols = []; gridVals = {}; gridLayout = null; gridFor = key(nav); }
  if (gridMode === 'pack' && !atEvent()) gridMode = 'receive';
  const m = gridModel();
  const modes = [['receive', '⬇ Receive shipment', 'adds to stock'], ['remove', '⬆ Take out', 'sold, given away, damaged'], ['count', '🔢 Count shelf', 'replaces the numbers']];
  if (atEvent()) modes.push(['pack', '📦 Pack for event', `moves to ${event.name}`]);
  const rel = p => p.slice(nav.length).join(' › ') || last(p) || 'Home';
  const hasVals = Object.values(gridVals).some(v => v !== '');
  let html = `<div class="mx-head"><h1>${esc(last(nav) || 'All inventory')}</h1><div class="muted">${nav.length ? esc(nav.slice(0, -1).join(' › ')) : 'Tip: open a category first (e.g. Clothes › Shirts) to see just those items'}</div></div>
    <div class="seg mx-modes" style="grid-template-columns:repeat(${modes.length},1fr)">${modes.map(([v, l, s]) => `<button data-gmode="${v}" class="${gridMode === v ? 'on' : ''} gm-${v}">${l}<small>${s}</small></button>`).join('')}</div>
    <div class="mx-tools"><button class="btn small" data-glayout="${m.layout === 'matrix' ? 'list' : 'matrix'}">${m.layout === 'matrix' ? 'Show as a simple list' : 'Show as a size grid'}</button>
      ${m.layout === 'matrix' ? `<span class="muted small">Add sizes:</span>${Object.keys(PRESETS).map(p => `<button class="chip" data-gpreset="${esc(p)}">${esc(p)}</button>`).join('')}` : ''}</div>`;
  html += `<div class="mx-wrap"><table class="mx"><thead><tr><th class="rowh">${m.layout === 'matrix' ? 'Design' : 'Item'}</th>${m.cols.map(c => `<th>${esc(c)}</th>`).join('')}${m.layout === 'matrix' ? '<th class="addcol"><input id="newCol" placeholder="+ size" maxlength="12"></th><th>Total</th>' : ''}</tr></thead><tbody>`;
  m.rows.forEach((row, ri) => {
    let total = 0;
    const src = photoSrc(artFor(row, m.layout === 'matrix'));
    html += `<tr><th class="rowh"><div class="rowname"><button class="thumb" data-act="photoFor" data-p="${encP(row)}" title="Photo">${src ? `<img src="${src}" alt="">` : '📷'}</button><span>${esc(rel(row))}</span></div></th>`;
    m.cols.forEach((col, ci) => {
      const p = cellPath(m, row, col), k = key(p), id = byPath.get(k), it = id && items[id];
      if (it) total += it.qty;
      const v = gridVals[k] ?? '';
      const sub = it ? (gridMode === 'pack' ? `${it.qty} here · ${kitQty(MY_KIT, id)} packed` : `now ${it.qty}`) : '<span class="new">new</span>';
      html += `<td class="${it && it.qty <= 0 ? 'zero' : ''}"><input class="cell" inputmode="numeric" enterkeyhint="next" data-r="${ri}" data-c="${ci}" data-k="${esc(k)}" value="${esc(v)}" placeholder="${gridMode === 'count' && it ? it.qty : ''}"><div class="cur">${sub}</div></td>`;
    });
    if (m.layout === 'matrix') html += `<td></td><td class="tot">${total}</td>`;
    html += '</tr>';
  });
  html += `<tr class="newrow"><th class="rowh"><input id="newRow" enterkeyhint="done" placeholder="+ ${m.layout === 'matrix' ? 'new design, e.g. Black logo tee' : 'new item, e.g. a book title'}"></th><td colspan="${m.cols.length + (m.layout === 'matrix' ? 2 : 0)}" class="muted small">Type a name and press Enter to add a row</td></tr></tbody></table></div>
    <div class="mx-save"><div class="muted">${{ receive: 'Type how many arrived. Empty boxes are skipped.', remove: 'Type how many are going out.', count: 'Type what is on the shelf. Empty boxes stay the same.', pack: 'Type how many you are taking.' }[gridMode]} <span class="kbd">Enter</span> moves down, <span class="kbd">Tab</span> moves right.</div>
    <button class="btn" id="gClear" ${hasVals ? '' : 'disabled'}>Clear</button>
    <button class="btn primary gsave gm-${gridMode}" id="gSave" ${hasVals ? '' : 'disabled'}>${{ receive: 'Add to stock', remove: 'Take out of stock', count: 'Save counts', pack: 'Pack these' }[gridMode]}</button></div>`;
  const focusK = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.k;
  g.innerHTML = html; g._model = m;
  if (focusK) { const el = $$('.cell', g).find(e => e.dataset.k === focusK); if (el) el.focus(); }
}
function updateSaveButtons() { const h = Object.values(gridVals).some(v => v !== ''); const s = $('#gSave'), c = $('#gClear'); if (s) s.disabled = !h; if (c) c.disabled = !h; }
function saveGrid() {
  let pieces = 0, cells = 0, neg = 0;
  for (const [k, raw] of Object.entries(gridVals)) {
    if (raw === '') continue;
    const n = parseInt(raw, 10);
    if (isNaN(n) || (gridMode !== 'count' && n <= 0)) continue;
    const path = k.split(SEP);
    let id = byPath.get(k);
    if (!id) { if (gridMode === 'pack' || gridMode === 'remove') continue; id = uid(); push({ type: 'upsert', id, path }); byPath.set(k, id); }
    if (gridMode === 'receive') push({ type: 'delta', id, n, loc: 'center' });
    else if (gridMode === 'remove') { push({ type: 'delta', id, n: -n, loc: 'center' }); if (items[id] && items[id].qty - n < 0) neg++; }
    else if (gridMode === 'count') push({ type: 'set', id, n: Math.max(0, n), loc: 'center' });
    else push({ type: 'move', id, n, from: 'center', to: MY_KIT });
    pieces += n; cells++;
  }
  gridVals = {}; extraRows = []; extraCols = [];
  commit();
  toast({ receive: `Added ${plural(pieces, 'piece')} to ${plural(cells, 'item')}`, remove: `Took out ${plural(pieces, 'piece')}`, count: `Saved counts for ${plural(cells, 'item')}`, pack: `Packed ${plural(pieces, 'piece')}` }[gridMode] + (neg ? ` · ${neg} now below zero, please recount` : ''));
}

// ---------- navigation ----------
function navigate(p) {
  nav = p; query = ''; $('#search').value = '';
  history.pushState({ nav }, '');
  render(); $('#main').scrollTo(0, 0); window.scrollTo(0, 0);
}
window.addEventListener('popstate', e => {
  if (!$('#modal').hidden) { closeModal(); history.pushState({ nav }, ''); return; }
  nav = (e.state && e.state.nav) || []; render();
});

// ---------- modal & toast ----------
function openModal(draw, onClose, refresh = true) {
  stopCamera();
  const sh = $('#sheet');
  delete sh.dataset.for; sh.onclick = sh.oninput = sh.onchange = sh.onkeydown = null;
  sheetRefresh = refresh ? draw : null; $('#modal').hidden = false; $('#modal')._onClose = onClose; draw();
}
function closeModal() {
  stopCamera();
  sheetRefresh = null; const m = $('#modal'); m.hidden = true; $('#sheet').innerHTML = '';
  const f = m._onClose; m._onClose = null; if (f) f();
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
let toastTimer;
function toast(msg, action, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button class="btn small">${esc(action)}</button>` : '');
  t.hidden = false;
  if (action) $('button', t).onclick = () => { t.hidden = true; fn(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, action ? 5000 : 2400);
}
const head = (title, sub) => `<div class="sh-head"><div>${sub ? `<div class="sh-path">${esc(sub)}</div>` : ''}<h2>${esc(title)}</h2></div><button class="x" data-close>✕</button></div>`;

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
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That file is not a picture')); };
    im.src = url;
  });
}
function openPhoto(path) {
  let shot = null;
  const sheet = $('#sheet');
  const draw = () => {
    const cur = photoSrc(photos[key(path)]);
    sheet.innerHTML = head('Photo', path.join(' › ')) + (shot ? `
      <img class="pv" src="${shot}" alt="">
      <div class="row gap"><button class="btn" id="phRetake">↺ Retake</button><button class="btn primary grow" id="phUse">✓ Use this photo</button></div>` : `
      <div class="camwrap"><video id="pcam" autoplay playsinline muted></video><div id="camMsg"></div></div>
      <button class="btn primary wide shutter" id="phShoot">📸 Take photo</button>
      <div class="row gap"><label class="btn file grow">🖼 Choose a picture instead<input type="file" id="phFile" accept="image/*" hidden></label>${cur ? '<button class="btn danger" id="phRemove">Remove photo</button>' : ''}</div>
      ${cur ? `<div class="muted small" style="margin-top:10px">Current photo</div><img class="pv small" src="${cur}" alt="">` : ''}
      <p class="muted small">Every size of this item shows the same photo, so you only need one per design.</p>`);
    if (!shot) startPhotoCam();
  };
  openModal(draw, null, false);
  sheet.onclick = e => {
    if (e.target.id === 'phShoot') {
      const v = $('#pcam'); if (!v || !v.videoWidth) { toast('The camera is not ready yet'); return; }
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
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } } });
    if (!$('#pcam')) { stopCamera(); return; }
    v.srcObject = camStream; await v.play();
  } catch (e) { noCam('Camera not available (' + (e.name || 'blocked') + '). Choose a picture instead.'); }
}

// ---------- item sheet ----------
function openItem(id) {
  const sheet = $('#sheet');
  openModal(() => {
    const it = items[id];
    if (!it) { closeModal(); return; }
    const q = hereQty(it);
    const note = atEvent()
      ? (q > 0 ? `${q} with you · ${it.qty} at the center` : `None with you today · ${it.qty} at the center`)
      : (q > 0 ? `${q} at the center` : 'Out of stock at the center') + (awayQty(id) ? ` · also at events: ${awayList(id).join(', ')}` : '');
    if (sheet.dataset.for === id && sheet.firstChild) {
      $('.bigqty', sheet).textContent = q; $('.bigqty', sheet).className = 'bigqty ' + stockClass(q);
      $('.stocknote', sheet).textContent = note; return;
    }
    sheet.dataset.for = id;
    const src = photoSrc(artFor(it.path, false));
    sheet.innerHTML = head(last(it.path), it.path.slice(0, -1).join(' › ')) + `
      <div class="itemtop"><button class="itemphoto ${src ? 'hasimg' : ''}" id="phBtn">${src ? `<img src="${src}" alt="">` : '<span>📷<br>Add photo</span>'}</button>
        <div class="itemnum">${atEvent() ? '<div class="k">WITH YOU AT ' + esc(event.name.toUpperCase()) + '</div>' : '<div class="k">AT THE CENTER</div>'}
        <div class="bigqty ${stockClass(q)}">${q}</div><div class="stocknote muted">${esc(note)}</div></div></div>
      ${atEvent() ? `<button class="btn sell wide" data-d="-1">💵 Sold 1</button><div class="adj">${[-5, -1, 1, 5].map(n => `<button class="adjbtn ${n < 0 ? 'neg' : 'pos'}" data-d="${n}">${n > 0 ? '+' : '−'}${Math.abs(n)}</button>`).join('')}</div>`
      : `<div class="adjlbl">Take out</div><div class="adj">${[-1, -5, -10].map(n => `<button class="adjbtn neg" data-d="${n}">−${-n}</button>`).join('')}</div>
         <div class="adjlbl">Receive</div><div class="adj">${[1, 5, 10].map(n => `<button class="adjbtn pos" data-d="${n}">+${n}</button>`).join('')}</div>`}
      <div class="setrow"><input id="setN" type="number" inputmode="numeric" placeholder="${atEvent() ? 'Set how many you have' : 'Set the exact number'}"><button class="btn" id="setBtn">Set</button></div>
      ${atEvent() ? `<div class="setrow"><input id="packN" type="number" inputmode="numeric" placeholder="Brought more from the center? How many"><button class="btn" id="packBtn">Add</button></div>` : ''}
      <details class="more"><summary>Edit item (name, barcode, delete)</summary>
        <label>Name</label><div class="setrow"><input id="renameIn" value="${esc(last(it.path))}"><button class="btn" id="renameBtn">Rename</button></div>
        <label>Barcode / ISBN</label><div class="setrow"><input id="bcIn" value="${esc(it.barcode)}" placeholder="Scan or type"><button class="btn" id="bcBtn">Save</button></div>
        <button class="btn danger wide" id="delBtn">Delete this item everywhere</button>
      </details>`;
  }, () => { delete sheet.dataset.for; });
  sheet.onclick = e => {
    const it = items[id]; if (!it) return;
    if (e.target.closest('#phBtn')) { openPhoto(photoTarget(it)); return; }
    const d = e.target.closest('[data-d]');
    if (d) {
      const n = +d.dataset.d;
      if (atEvent() && n < 0 && kitQty(MY_KIT, id) + n < 0) { toast(`You only have ${kitQty(MY_KIT, id)} with you`); return; }
      addDelta(id, n); vibrate(15);
      toast(atEvent() && n < 0 ? `Sold ${-n} × ${it.path.slice(-2).join(' ')}` : `${n > 0 ? 'Received' : 'Took out'} ${Math.abs(n)}`);
      return;
    }
    if (e.target.id === 'setBtn') { const v = parseInt($('#setN').value, 10); if (!isNaN(v)) { setQty(id, v); $('#setN').value = ''; toast(`Set to ${v}`); } }
    if (e.target.id === 'packBtn') { const v = parseInt($('#packN').value, 10); if (v > 0) { packFromCenter(id, v); $('#packN').value = ''; toast(`Added ${v} from the center`); } }
    if (e.target.id === 'renameBtn') {
      const nn = $('#renameIn').value.trim(); if (!nn) return;
      const np = it.path.slice(0, -1).concat(nn);
      if (byPath.has(key(np)) && byPath.get(key(np)) !== id && !confirm(`"${nn}" already exists here. Combine them?`)) return;
      push({ type: 'upsert', id, path: np }); delete sheet.dataset.for; commit(); toast('Renamed');
    }
    if (e.target.id === 'bcBtn') { push({ type: 'upsert', id, path: it.path, barcode: $('#bcIn').value.trim() }); commit(); toast('Barcode saved'); }
    if (e.target.id === 'delBtn' && confirm(`Delete "${it.path.join(' › ')}" from the whole inventory?`)) { push({ type: 'delete', id }); commit(); closeModal(); toast('Deleted'); }
  };
  sheet.onkeydown = e => { if (e.key !== 'Enter') return; const map = { setN: 'setBtn', bcIn: 'bcBtn', renameIn: 'renameBtn', packN: 'packBtn' }; if (map[e.target.id]) $('#' + map[e.target.id]).click(); };
}
function sellOne(id) {
  const it = items[id]; if (!it) return;
  const mine = kitQty(MY_KIT, id);
  if (mine <= 0) { vibrate([50, 50, 50]); toast(`None with you today · ${it.qty} at the center`); return; }
  addDelta(id, -1); vibrate(25);
  toast(`Sold 1 × ${it.path.slice(-2).join(' ')} · ${mine - 1} left`, 'Undo', () => {
    push({ type: 'delta', id, n: 1, loc: MY_KIT });
    if (event && event.log[id]) { event.log[id].sold = Math.max(0, event.log[id].sold - 1); save('inv.event', event); }
    commit();
  });
}

// ---------- add sheet ----------
const PRESETS = {
  'Adult XS–3XL': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'],
  'Adult S–XL': ['S', 'M', 'L', 'XL'],
  'Youth XS–XL': ['YXS', 'YS', 'YM', 'YL', 'YXL'],
  'Kids 2T–5T': ['2T', '3T', '4T', '5T'],
  'Kids 4–16': ['4', '5', '6', '7', '8', '10', '12', '14', '16'],
  'Baby': ['0-3M', '3-6M', '6-12M', '12-18M', '18-24M'],
};
function openAdd(opts = {}) {
  const where = nav.slice();
  let kind = opts.barcode ? 'items' : (where.length ? 'items' : 'folders');
  let step = 1, rows = [];
  const sheet = $('#sheet');
  const draw = () => {
    const whereTxt = ['Inventory', ...where].join(' › ');
    if (step === 1) {
      sheet.innerHTML = head('Add new', whereTxt) + `
        <div class="seg"><button data-kind="folders" class="${kind === 'folders' ? 'on' : ''}">📁 Folder or design<small>e.g. Shirts, Black logo tee, Fiction</small></button>
        <button data-kind="items" class="${kind === 'items' ? 'on' : ''}">🏷 Sizes or items<small>the things you count: M, L… or a book title</small></button></div>
        <textarea id="names" rows="4" placeholder="${kind === 'items' ? 'One per line or with commas, e.g.\nS, M, L, XL\nor a book title / toy name' : 'One per line or with commas, e.g.\nBlack logo tee, Grey hoodie'}"></textarea>
        ${kind === 'items' ? `<div class="chips">${Object.keys(PRESETS).map(p => `<button class="chip" data-preset="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}
        <button class="btn primary wide" id="nextBtn">${kind === 'items' ? 'Next: how many →' : 'Create'}</button>`;
      $('#names').focus();
    } else {
      sheet.innerHTML = head('How many of each?', whereTxt) + `
        <div class="qrows">${rows.map((r, i) => `
          <div class="qrow"><div class="qname">${esc(r.name)}${byPath.has(key(where.concat(r.name))) ? ' <small class="muted">(exists – adds to it)</small>' : ''}</div>
            <button class="btn small" data-qi="${i}" data-qd="-1">−</button><input type="number" inputmode="numeric" class="qin" data-i="${i}" value="${r.qty}"><button class="btn small" data-qi="${i}" data-qd="1">+</button>
            ${rows.length === 1 ? `<input class="bcin" data-i="${i}" placeholder="Barcode (optional)" value="${esc(r.barcode || '')}">` : ''}
          </div>`).join('')}</div>
        <div class="row gap"><button class="btn" id="backBtn2">← Back</button><button class="btn primary grow" id="saveBtn">Add ${plural(rows.length, 'item')}</button></div>`;
      const first = $('.qin', sheet); if (first) first.select();
    }
  };
  openModal(draw, null, false);
  sheet.oninput = e => {
    if (e.target.classList.contains('qin')) rows[+e.target.dataset.i].qty = parseInt(e.target.value, 10) || 0;
    if (e.target.classList.contains('bcin')) rows[+e.target.dataset.i].barcode = e.target.value.trim();
  };
  sheet.onclick = e => {
    const kb = e.target.closest('[data-kind]'); if (kb) { kind = kb.dataset.kind; draw(); return; }
    const pr = e.target.closest('[data-preset]'); if (pr) { const ta = $('#names'); ta.value = (ta.value.trim() ? ta.value.trim() + ', ' : '') + PRESETS[pr.dataset.preset].join(', '); return; }
    const qd = e.target.closest('[data-qd]'); if (qd) { const r = rows[+qd.dataset.qi]; r.qty = Math.max(0, r.qty + +qd.dataset.qd); $(`.qin[data-i="${qd.dataset.qi}"]`).value = r.qty; return; }
    if (e.target.id === 'nextBtn') {
      const names = [...new Set($('#names').value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean))];
      if (!names.length) { toast('Type at least one name'); return; }
      if (kind === 'folders') {
        names.forEach(n => drafts.add(key(where.concat(n)))); save('inv.drafts', [...drafts]);
        closeModal();
        if (names.length === 1) { navigate(where.concat(names[0])); toast('Created. Add a photo so everyone knows which one it is', '📷 Add photo', () => openPhoto(where.concat(names[0]))); }
        else { render(); toast(`${plural(names.length, 'folder')} created`); }
        return;
      }
      rows = names.map(n => ({ name: n, qty: 0, barcode: opts.barcode || '' })); step = 2; draw(); return;
    }
    if (e.target.id === 'backBtn2') { step = 1; draw(); return; }
    if (e.target.id === 'saveBtn') {
      for (const r of rows) {
        const path = where.concat(r.name), k = key(path), id = byPath.get(k) || uid();
        push({ type: 'upsert', id, path, barcode: r.barcode ? r.barcode : undefined });
        if (r.qty) push({ type: 'delta', id, n: r.qty, loc: 'center' });
        byPath.set(k, id);
      }
      commit(); closeModal();
      const target = rows.length === 1 && !isSize(rows[0].name) ? where.concat(rows[0].name) : where;
      if (!photoOf(target) && target.length) toast(`Added ${plural(rows.length, 'item')}`, '📷 Add photo', () => openPhoto(target));
      else toast(`Added ${plural(rows.length, 'item')}`);
    }
  };
}

// ---------- folder options ----------
function openFolderMenu() {
  const path = nav.slice(); const n = itemsUnder(path).length;
  openModal(() => {
    $('#sheet').innerHTML = head(last(path), ['Inventory', ...path.slice(0, -1)].join(' › ')) + `
      <button class="btn wide" id="fPhoto">📷 ${photos[key(path)] ? 'Change' : 'Add'} photo</button>
      <label>Rename</label>
      <div class="setrow"><input id="fRename" value="${esc(last(path))}"><button class="btn" id="fRenameBtn">Rename</button></div>
      <button class="btn danger wide" id="fDel">Delete “${esc(last(path))}” and its ${plural(n, 'item')}</button>`;
  });
  $('#sheet').onclick = e => {
    if (e.target.id === 'fPhoto') openPhoto(path);
    if (e.target.id === 'fRenameBtn') {
      const nn = $('#fRename').value.trim(); if (!nn || nn === last(path)) return;
      const to = path.slice(0, -1).concat(nn);
      push({ type: 'rename_prefix', from: path, to });
      for (const d of [...drafts]) { const p = d.split(SEP); if (startsWith(p, path)) { drafts.delete(d); drafts.add(key(to.concat(p.slice(path.length)))); } }
      save('inv.drafts', [...drafts]);
      closeModal(); nav = to; history.replaceState({ nav }, ''); commit(); toast('Renamed');
    }
    if (e.target.id === 'fDel' && confirm(`Delete "${path.join(' › ')}" and all ${n} items inside? This cannot be undone.`)) {
      push({ type: 'delete_prefix', path });
      for (const d of [...drafts]) if (startsWith(d.split(SEP), path)) drafts.delete(d);
      save('inv.drafts', [...drafts]);
      closeModal(); navigate(path.slice(0, -1)); commit(); toast('Deleted');
    }
  };
}

// ---------- tap sessions: receive, take out, count, pack ----------
function saveSess() { save('inv.sess', sess); }
function startSess(kind) {
  if (sess && sess.kind === kind) { openReview(); return; }
  if (sess) { toast(`Finish ${KIND[sess.kind].bar.toLowerCase()} first (Review & finish at the bottom)`); return; }
  sess = { kind, counts: {}, started: Date.now() }; saveSess();
  view = 'browse'; render();
  toast(`${KIND[kind].verb}: ${KIND[kind].hint}`);
}
function tally(id, n = 1) {
  const it = items[id]; if (!it) return;
  const before = sess.counts[id];
  sess.counts[id] = Math.max(0, (before || 0) + n); saveSess(); render(); vibrate(20);
  toast(`${it.path.slice(-2).join(' › ')}: ${sess.counts[id]}`, 'Undo', () => {
    if (!sess) return;
    if (before == null) delete sess.counts[id]; else sess.counts[id] = before; saveSess(); render();
  });
}
function openTallyEditor(id, after) {
  const it = items[id]; if (!it) return;
  const ask = { receive: 'How many arrived?', remove: 'How many are going out?', count: `System says ${it.qty}. How many did you count?`, pack: `${it.qty} at the center. How many are you taking?` }[sess.kind];
  openModal(() => {
    const c = sess.counts[id];
    $('#sheet').innerHTML = head(last(it.path), it.path.slice(0, -1).join(' › ')) + `
      <div class="center muted">${ask}</div>
      <div class="setrow big"><button class="btn" data-cd="-1">−</button><input id="cIn" type="number" inputmode="numeric" value="${c ?? ''}" placeholder="0"><button class="btn" data-cd="1">+</button></div>
      <div class="row gap"><button class="btn" id="cClear">Clear</button><button class="btn primary grow" id="cOk">Save</button></div>`;
    setTimeout(() => { const i = $('#cIn'); if (i) { i.focus(); i.select(); } }, 50);
  }, null, false);
  $('#sheet').onclick = e => {
    const cd = e.target.closest('[data-cd]');
    if (cd) { const i = $('#cIn'); i.value = Math.max(0, (parseInt(i.value, 10) || 0) + +cd.dataset.cd); }
    if (e.target.id === 'cOk') { const v = parseInt($('#cIn').value, 10); sess.counts[id] = isNaN(v) ? 0 : Math.max(0, v); saveSess(); closeModal(); render(); if (after) after(); }
    if (e.target.id === 'cClear') { delete sess.counts[id]; saveSess(); closeModal(); render(); if (after) after(); }
  };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter') $('#cOk').click(); };
}
function openReview() {
  const scope = nav.slice(), kind = sess.kind, K = KIND[kind];
  openModal(() => {
    const t = Object.entries(sess.counts).map(([id, c]) => ({ it: items[id], c })).filter(x => x.it && (kind === 'count' || x.c > 0)).sort((a, b) => byName(a.it, b.it));
    const pcs = t.reduce((s, x) => s + x.c, 0);
    let rows, extra = '', title;
    if (kind === 'count') {
      const uncounted = itemsUnder(scope).filter(it => sess.counts[it.id] == null && it.qty !== 0);
      title = `${t.length} counted · ${t.filter(x => x.c !== x.it.qty).length} different from the system`;
      rows = t.map(({ it, c }) => `<div class="rrow ${c === it.qty ? '' : 'diff'}" data-edit="${it.id}"><div class="rname">${esc(it.path.join(' › '))}</div><div class="rnums">${it.qty} → <b>${c}</b> ${c === it.qty ? '✓' : `<span class="${c > it.qty ? 'up' : 'down'}">(${c > it.qty ? '+' : ''}${c - it.qty})</span>`}</div></div>`);
      if (uncounted.length) extra = `<label class="check"><input type="checkbox" id="zeroOthers"> Set the ${plural(uncounted.length, 'item')} I didn't count in <b>${esc(['Inventory', ...scope].join(' › '))}</b> to 0</label>`;
    } else {
      title = `${plural(t.length, 'item')} · ${plural(pcs, 'piece')}`;
      rows = t.map(({ it, c }) => {
        const after = kind === 'receive' ? it.qty + c : kind === 'remove' ? it.qty - c : null;
        const right = kind === 'pack' ? `<b>${c}</b> <span class="muted">of ${it.qty} at center</span>` : `${kind === 'receive' ? '+' : '−'}<b>${c}</b> <span class="muted">(${it.qty} → ${after})</span>`;
        return `<div class="rrow ${(after != null && after < 0) || (kind === 'pack' && c > it.qty) ? 'diff' : ''}" data-edit="${it.id}"><div class="rname">${esc(it.path.join(' › '))}</div><div class="rnums">${right}</div></div>`;
      });
    }
    $('#sheet').innerHTML = head(`${K.icon} ${K.verb} — review`, title) + `
      <div class="rlist">${rows.join('') || '<div class="muted center">Nothing yet. Tap sizes on the main screen.</div>'}</div>${extra}
      <div class="muted small">Tap a row to change its number.</div>
      <div class="row gap"><button class="btn danger" id="discard">Cancel</button><button class="btn" data-close>Keep going</button>
      <button class="btn primary grow" id="apply" ${t.length ? '' : 'disabled'}>${K.done}</button></div>`;
  });
  $('#sheet').onclick = e => {
    const ed = e.target.closest('[data-edit]'); if (ed) { openTallyEditor(ed.dataset.edit, openReview); return; }
    if (e.target.id === 'discard' && confirm('Cancel and throw away these taps?')) { sess = null; saveSess(); closeModal(); render(); }
    if (e.target.id !== 'apply') return;
    let n = 0;
    for (const [id, c] of Object.entries(sess.counts)) {
      if (!items[id]) continue;
      if (kind === 'receive' && c > 0) { push({ type: 'delta', id, n: c, loc: 'center' }); n += c; }
      if (kind === 'remove' && c > 0) { push({ type: 'delta', id, n: -c, loc: 'center' }); n += c; }
      if (kind === 'pack' && c > 0) { push({ type: 'move', id, n: c, from: 'center', to: MY_KIT }); n += c; }
      if (kind === 'count' && items[id].qty !== c) { push({ type: 'set', id, n: c, loc: 'center' }); n++; }
    }
    if (kind === 'count' && $('#zeroOthers') && $('#zeroOthers').checked)
      for (const it of itemsUnder(scope)) if (sess.counts[it.id] == null && it.qty !== 0) { push({ type: 'set', id: it.id, n: 0, loc: 'center' }); n++; }
    sess = null; saveSess(); closeModal(); commit();
    toast({ receive: `Added ${plural(n, 'piece')} to stock`, remove: `Took ${plural(n, 'piece')} out of stock`, count: `Count saved · ${plural(n, 'change')}`, pack: `Packed ${plural(n, 'piece')}. Have a good event!` }[kind]);
  };
}

// ---------- events ----------
function openLocation() {
  if (atEvent()) return openEventEnd();
  openModal(() => {
    const d = new Date();
    $('#sheet').innerHTML = head('Where is this tablet?') + `
      <div class="seg"><button class="on" data-close>📍 At the center<small>uses center stock</small></button><button id="goEvent">🎪 Going to an event<small>track what you bring and sell</small></button></div>
      <div id="eventForm" hidden><label>Event name</label>
        <input id="evName" value="Event ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}" placeholder="e.g. Clifton fair">
        <p class="muted">Next, tap each item you're bringing. Those pieces move from the center to this tablet. At the event, tap a size to sell it. No WiFi needed.</p>
        <button class="btn primary wide" id="startEvent">Start event & pack items →</button></div>`;
  }, null, false);
  $('#sheet').onclick = e => {
    if (e.target.closest('#goEvent')) { $('#eventForm').hidden = false; $('#goEvent').classList.add('on'); $('.seg button').classList.remove('on'); $('#evName').select(); }
    if (e.target.id === 'startEvent') {
      if (sess) { sess = null; saveSess(); }
      const name = $('#evName').value.trim() || 'Event';
      event = { name, start: Date.now(), log: {} }; save('inv.event', event);
      push({ type: 'kit_info', loc: MY_KIT, name: deviceName, event: name, active: true, started: event.start });
      closeModal(); commit(); navigate([]); startSess('pack');
    }
  };
}
function openEventEnd() {
  if (!atEvent()) return openLocation();
  openModal(() => {
    const stock = kits[MY_KIT]?.stock || {};
    const sold = Object.entries(event.log).map(([id, v]) => ({ it: items[id], n: v.sold })).filter(x => x.it && x.n > 0).sort((a, b) => byName(a.it, b.it));
    const left = Object.entries(stock).map(([id, n]) => ({ it: items[id], n })).filter(x => x.it && x.n !== 0).sort((a, b) => byName(a.it, b.it));
    const soldN = sold.reduce((s, x) => s + x.n, 0), leftN = left.reduce((s, x) => s + x.n, 0);
    const row = x => `<div class="rrow ${x.n < 0 ? 'diff' : ''}" data-open="${x.it.id}"><div class="rthumb">${artHtml(x.it.path, false)}</div><div class="rname">${esc(x.it.path.join(' › '))}</div><div class="rnums"><b>${x.n}</b></div></div>`;
    $('#sheet').innerHTML = head('🎪 ' + event.name, `Started ${new Date(event.start).toLocaleString()}`) + `
      <h3>Sold · ${soldN}</h3><div class="rlist">${sold.map(row).join('') || '<div class="muted">Nothing sold yet.</div>'}</div>
      <h3>Still with you · ${leftN}</h3><div class="rlist">${left.map(row).join('') || '<div class="muted">Nothing left.</div>'}</div>
      <p class="muted small">Tap a row to fix a number first. Sales reach the laptop as soon as this tablet is on the center WiFi.</p>
      <div class="row gap"><button class="btn" data-close>Stay at event</button><button class="btn" id="packMore">📦 Pack more</button>
      <button class="btn primary grow" id="endEvent">🏁 We're back: put leftovers into center stock</button></div>`;
  });
  $('#sheet').onclick = e => {
    const o = e.target.closest('[data-open]'); if (o) { openItem(o.dataset.open); return; }
    if (e.target.id === 'packMore') { closeModal(); startSess('pack'); }
    if (e.target.id === 'endEvent') {
      for (const [id, n] of Object.entries(kits[MY_KIT]?.stock || {})) if (items[id] && n !== 0) push({ type: 'move', id, n, from: MY_KIT, to: 'center' });
      push({ type: 'kit_info', loc: MY_KIT, active: false });
      const name = event.name;
      event = null; save('inv.event', null); quickSell = false; save('inv.quickSell', false);
      if (sess && sess.kind === 'pack') { sess = null; saveSess(); }
      closeModal(); commit(); navigate([]);
      toast(`${name} finished. Leftovers are back in center stock.`);
    }
  };
}
async function openEvents() {
  let devices = {};
  try { const r = await net(apiUrl('api/state'), { timeout: 3000 }); devices = (await r.json()).devices || {}; } catch { }
  openModal(() => {
    const list = Object.values(kits).filter(k => k.active || Object.keys(k.stock).length);
    $('#sheet').innerHTML = head('Tablets at events', list.length ? `${plural(list.length, 'tablet')} out` : 'All tablets are at the center') + list.map(k => {
      const dev = devices[k.loc.slice(4)] || {};
      const rows = Object.entries(k.stock).map(([id, n]) => ({ it: items[id], n })).filter(x => x.it).sort((a, b) => byName(a.it, b.it));
      return `<div class="kit"><div class="kit-h"><b>🎪 ${esc(k.event || 'Event')}</b> · ${esc(dev.name || k.name || 'tablet')} ${k.active ? '' : '<span class="muted">(finished)</span>'}
        <div class="muted small">${plural(rows.reduce((s, x) => s + x.n, 0), 'piece')} with them · last synced ${esc(dev.last_seen ? new Date(dev.last_seen * 1000).toLocaleString() : 'unknown')}</div></div>
        <div class="rlist">${rows.map(x => `<div class="rrow"><div class="rthumb">${artHtml(x.it.path, false)}</div><div class="rname">${esc(x.it.path.join(' › '))}</div><div class="rnums"><b>${x.n}</b></div></div>`).join('')}</div></div>`;
    }).join('') + `<p class="muted small">Numbers are as of each tablet's last sync. Sales made out of WiFi range show up when the tablet gets back.</p>`;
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
  if (src === 'cam' && code === lastCode && Date.now() - lastCodeAt < 2000) return;
  lastCode = code; lastCodeAt = Date.now();
  const it = findBarcode(code);
  const log = msg => { const l = $('#scanLog'); if (l) l.insertAdjacentHTML('afterbegin', `<div>${msg}</div>`); };
  if (!it) {
    vibrate([60, 60, 60]);
    if (src) log(`<span class="down">Unknown code ${esc(code)}</span> <button class="btn small" data-newcode="${esc(code)}">Add it</button>`);
    else if (!atEvent()) { closeModal(); openAdd({ barcode: code }); toast('New barcode — add the item'); }
    else toast('Unknown barcode ' + code);
    return;
  }
  const label = esc(it.path.slice(-2).join(' › '));
  if (sess) { tally(it.id); log(`${KIND[sess.kind].verb} <b>${label}</b> → ${sess.counts[it.id]}`); return; }
  if (atEvent() && (scanAction === 'minus' || quickSell)) { sellOne(it.id); log(`Sold <b>${label}</b>`); return; }
  if (scanAction === 'plus') { addDelta(it.id, 1); log(`+1 <b>${label}</b> → ${hereQty(items[it.id])}`); return; }
  if (scanAction === 'minus') { addDelta(it.id, -1); log(`−1 <b>${label}</b> → ${hereQty(items[it.id])}`); return; }
  closeModal(); openItem(it.id);
}
function openScan() {
  openModal(() => {
    $('#sheet').innerHTML = head(sess ? `Scan to ${KIND[sess.kind].verb.toLowerCase()}` : 'Scan') + `
      ${sess ? '<div class="muted">Each scan adds 1.</div>' : `<div class="seg three">${[['open', 'Show item'], ['minus', atEvent() ? '💵 Sold' : '⬆ Take out 1'], ['plus', '⬇ Receive 1']].map(([v, l]) => `<button data-sact="${v}" class="${scanAction === v ? 'on' : ''}">${l}</button>`).join('')}</div>`}
      <input id="codeIn" placeholder="Use a scanner, or type a barcode and press Enter" autocomplete="off">
      <button class="btn wide" id="camBtn">📷 Use the camera</button>
      <video id="cam" playsinline muted hidden></video><div id="scanLog" class="scanlog"></div>`;
    setTimeout(() => $('#codeIn') && $('#codeIn').focus(), 50);
  }, null, false);
  $('#sheet').onclick = e => {
    const a = e.target.closest('[data-sact]');
    if (a) { scanAction = a.dataset.sact; save('inv.scanAction', scanAction); $$('[data-sact]').forEach(b => b.classList.toggle('on', b === a)); $('#codeIn').focus(); }
    const nc = e.target.closest('[data-newcode]'); if (nc) { const code = nc.dataset.newcode; closeModal(); openAdd({ barcode: code }); }
    if (e.target.id === 'camBtn') startScanCamera();
  };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'codeIn') { handleCode(e.target.value, 'typed'); e.target.value = ''; } };
}
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
async function startScanCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('The camera is not available here. A Bluetooth barcode scanner works anywhere.'); return; }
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
  } catch (err) { toast('Could not open the camera: ' + (err.message || err)); v.hidden = true; $('#camBtn').hidden = false; }
}
let wedge = '', wedgeAt = 0;
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  const t = Date.now(); if (t - wedgeAt > 80) wedge = ''; wedgeAt = t;
  if (e.key === 'Enter') { if (wedge.length >= 4) { handleCode(wedge, null); e.preventDefault(); } wedge = ''; return; }
  if (e.key.length === 1) wedge += e.key;
});

// ---------- import / export ----------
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
  const isQty = x => /^(qty|quantity|count|stock|amount|on hand|in stock)$/.test(x);
  const isBc = x => /^(barcode|isbn|upc|ean|sku|code)$/.test(x);
  const isIgnored = x => /^(notes?|price|cost|description|id|at_events|at events)$/.test(x);
  const hasHeader = h.some(x => isQty(x) || isBc(x) || /^(category|subcategory|type|size|name|title|item|design|color|level\d*)$/.test(x));
  let qi, bi, pcols;
  if (hasHeader) { qi = h.findIndex(isQty); bi = h.findIndex(isBc); pcols = h.map((_, i) => i).filter(i => i !== qi && i !== bi && !isIgnored(h[i])); }
  else { const w = Math.max(...rows.map(r => r.length)); qi = w - 1; bi = -1; pcols = [...Array(Math.max(0, w - 1)).keys()]; }
  const agg = new Map();
  for (const r of (hasHeader ? rows.slice(1) : rows)) {
    const path = cleanPath(pcols.map(i => r[i] || '')); if (!path.length) continue;
    let qty = qi >= 0 ? parseInt(String(r[qi] || '').replace(/[^\d-]/g, ''), 10) : 0; if (isNaN(qty)) qty = 0;
    const bc = bi >= 0 ? String(r[bi] || '').trim() : '';
    const k = key(path), prev = agg.get(k);
    if (prev) { prev.qty += qty; if (bc) prev.bc = bc; } else agg.set(k, { path, qty, bc });
  }
  return { recs: [...agg.values()], cols: pcols.map(i => hasHeader ? rows[0][i] : 'level ' + (i + 1)), qtyCol: qi >= 0 ? (hasHeader ? rows[0][qi] : 'last column') : null, bcCol: bi >= 0 ? rows[0][bi] : null };
}
const TEMPLATE = `category,subcategory,type,size,qty,barcode
Clothes,Shirts,T-Shirt,S,12,
Clothes,Shirts,T-Shirt,M,20,
Clothes,Shirts,T-Shirt,L,15,
Clothes,Shirts,T-Shirt,XL,6,
Clothes,Shirts,Polo,M,8,
Clothes,Shirts,Polo,L,4,
Clothes,Sweaters,Hoodie,M,10,
Clothes,Sweaters,Hoodie,L,7,
Clothes,Sweaters,Crewneck,S,3,
Toys,Board Games,Monopoly,,2,
Toys,Stuffed Animals,Teddy Bear,,9,
Books,Fiction,Charlotte's Web,,4,9780064400558
Books,Non-Fiction,The Way Things Work,,1,
`;
function download(name, text) {
  if (NATIVE) { NATIVE.share(name, text); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function exportCSV() {
  const list = Object.values(items).sort(byName);
  const depth = Math.max(4, ...list.map(i => i.path.length));
  const names = ['category', 'subcategory', 'type', 'size'].concat(Array.from({ length: depth - 4 }, (_, i) => 'level' + (i + 5)));
  const q = s => /[",\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : s;
  const lines = [names.concat('qty', 'at_events', 'barcode').join(',')].concat(list.map(it => it.path.concat(Array(depth - it.path.length).fill('')).map(q).concat(it.qty, awayQty(it.id), q(it.barcode || '')).join(',')));
  download(`inventory-${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n') + '\n');
}
function openImport() {
  let mode = 'add', parsed = null;
  const draw = () => {
    $('#sheet').innerHTML = head('Import a list') + `
      <p class="muted">Choose a .csv file, or copy rows from Excel or Google Sheets and paste them here. Columns: the levels (category, subcategory, type, size…), then <b>qty</b>, then an optional <b>barcode</b>. Books and toys can leave size empty.</p>
      <div class="row gap"><label class="btn file">📄 Choose a file<input type="file" id="fileIn" accept=".csv,.txt,.tsv,text/csv,text/plain,text/comma-separated-values" hidden></label>
      <button class="btn" id="tmplBtn">Template</button><button class="btn" id="exampleBtn">Fill example</button></div>
      <textarea id="csvIn" rows="7" placeholder="category,subcategory,type,size,qty,barcode&#10;Clothes,Shirts,T-Shirt,M,20,"></textarea>
      <div class="seg three"><button data-mode="add" class="${mode === 'add' ? 'on' : ''}">⬇ Receive<small>add to stock</small></button>
      <button data-mode="remove" class="${mode === 'remove' ? 'on' : ''}">⬆ Take out<small>subtract from stock</small></button>
      <button data-mode="replace" class="${mode === 'replace' ? 'on' : ''}">🔢 Replace<small>full recount</small></button></div>
      <div id="preview" class="muted"></div>
      <button class="btn primary wide" id="doImport" disabled>Import</button>`;
  };
  const preview = () => {
    parsed = interpret(parseCSV($('#csvIn').value));
    const p = $('#preview');
    if (!parsed.recs.length) { p.textContent = ''; $('#doImport').disabled = true; return; }
    const newN = parsed.recs.filter(r => !byPath.has(key(r.path))).length;
    p.innerHTML = `<b>${parsed.recs.length}</b> rows → ${plural(newN, 'new item')}, ${parsed.recs.length - newN} existing.${mode === 'remove' && newN ? ' <span class="down">(new items are skipped when taking out)</span>' : ''}<br>
      Levels: ${parsed.cols.map(esc).join(' › ')} · Quantity: ${esc(parsed.qtyCol || 'none (0)')}${parsed.bcCol ? ' · Barcode: ' + esc(parsed.bcCol) : ''}<br>e.g. ${esc(parsed.recs[0].path.join(' › '))} = ${parsed.recs[0].qty}`;
    $('#doImport').disabled = false;
    $('#doImport').textContent = `Import ${parsed.recs.length} rows (${{ add: 'add to stock', remove: 'take out of stock', replace: 'replace numbers' }[mode]})`;
  };
  openModal(draw, null, false);
  $('#sheet').oninput = e => { if (e.target.id === 'csvIn') preview(); };
  $('#sheet').onchange = async e => { if (e.target.id === 'fileIn' && e.target.files[0]) { $('#csvIn').value = await e.target.files[0].text(); preview(); } };
  $('#sheet').onclick = e => {
    const m = e.target.closest('[data-mode]');
    if (m) { mode = m.dataset.mode; const v = $('#csvIn').value; draw(); $('#csvIn').value = v; preview(); }
    if (e.target.id === 'tmplBtn') download('stockdeck-template.csv', TEMPLATE);
    if (e.target.id === 'exampleBtn') { $('#csvIn').value = TEMPLATE; preview(); }
    if (e.target.id === 'doImport' && parsed && parsed.recs.length) {
      let n = 0;
      for (const r of parsed.recs) {
        const k = key(r.path); let id = byPath.get(k);
        if (!id) { if (mode === 'remove') continue; id = uid(); }
        push({ type: 'upsert', id, path: r.path, barcode: r.bc || undefined });
        if (mode === 'replace') push({ type: 'set', id, n: r.qty, loc: 'center' });
        else if (r.qty) push({ type: 'delta', id, n: mode === 'remove' ? -r.qty : r.qty, loc: 'center' });
        byPath.set(k, id); n++;
      }
      commit(); closeModal(); toast(`Imported ${plural(n, 'row')}`);
    }
  };
}

// ---------- setup (tablet app: connect to the center laptop) ----------
function openSetup(first) {
  openModal(() => {
    $('#sheet').innerHTML = `<div class="welcome">${first ? '<div class="rail-logo big"><i></i><i></i><i></i><i></i></div>' : ''}</div>` + head(first ? 'Welcome to Stock Deck' : 'Center laptop address') + `
      <p>Type the address shown in the Stock Deck window on the center laptop.</p>
      <input id="srvIn" inputmode="decimal" placeholder="e.g. 192.168.1.50" value="${esc((settings.server || '').replace(/^https?:\/\//, '').replace(/:8080$/, ''))}">
      <label>This tablet's name (shows up on the laptop)</label><input id="devIn" value="${esc(deviceName)}">
      <div id="srvMsg" class="muted" style="margin-top:10px"></div>
      <button class="btn primary wide" id="srvConnect">Connect & download inventory</button>
      ${first ? '<button class="btn wide" data-close>Skip for now (work offline)</button>' : ''}`;
    setTimeout(() => $('#srvIn') && $('#srvIn').focus(), 60);
  }, null, false);
  $('#sheet').onclick = async e => {
    if (e.target.id !== 'srvConnect') return;
    const url = normalizeServer($('#srvIn').value), msg = $('#srvMsg');
    if (!url) { msg.innerHTML = '<span class="down">Type the address, like 192.168.1.50</span>'; return; }
    const nm = $('#devIn').value.trim(); if (nm) { deviceName = nm.slice(0, 40); save('inv.device', deviceName); }
    msg.textContent = 'Connecting…';
    try { const r = await net(url + '/api/ping', { timeout: 5000 }); const j = await r.json(); if (!j.ok) throw 0; }
    catch { msg.innerHTML = `<span class="down">Can't reach ${esc(url)}.</span> Check that this tablet is on the center WiFi and the Stock Deck window is open on the laptop.`; return; }
    if (settings.server && settings.server !== url) serverVersion = -1;
    settings.server = url; save('inv.settings', settings);
    msg.textContent = 'Downloading inventory and photos…';
    await sync(); await downloadPhotos();
    closeModal(); toast(`Connected · ${plural(Object.keys(items).length, 'item')} downloaded`);
  };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter') $('#srvConnect').click(); };
}

// ---------- menu / settings, history, low stock ----------
async function openMenu() {
  let info = null, laptop = null;
  const onLaptop = !IN_APP && ['localhost', '127.0.0.1'].includes(location.hostname);
  if (onLaptop) { try { laptop = await (await net('api/laptop', { timeout: 1500 })).json(); } catch { } }
  if (!IN_APP || settings.server) { try { info = await (await net(apiUrl('api/info'), { timeout: 1500 })).json(); } catch { } }
  openModal(() => {
    const total = Object.values(items).reduce((s, i) => s + Math.max(0, i.qty), 0);
    const addr = info && info.ips && info.ips.length ? info.ips[0] : null;
    $('#sheet').innerHTML = head(DESK ? 'Settings' : 'Menu', `${plural(Object.keys(items).length, 'item')} · ${total} pieces at the center`) + `
      ${!IN_APP && addr ? `<div class="addrbox">Tablets connect to <b>${esc(addr)}</b>${info.apk ? `<br><span class="small">Tablet app download: <b>http://${esc(addr)}:${info.port}/apk</b></span>` : ''}</div>` : ''}
      ${DESK ? '' : `<div class="menu">
        <button class="btn wide" id="mImport">📄 Import a list (CSV or paste)</button>
        <button class="btn wide" id="mType">⌨ Type numbers (receive / take out / count)</button>
        <button class="btn wide" id="mExport">💾 Export to CSV</button>
        <button class="btn wide" id="mEvents">🎪 Tablets at events</button>
        <button class="btn wide" id="mLow">⚠ Low / out of stock</button>
        <button class="btn wide" id="mHist">🕘 Change history</button></div>`}
      <div class="menu"><button class="btn wide" id="mSync">⟳ Sync now</button>${IN_APP ? '<button class="btn wide" id="mServer">🖥 Center laptop address</button>' : ''}</div>
      <label>Low-stock warning at or below</label>
      <div class="setrow"><input id="lowIn" type="number" inputmode="numeric" value="${settings.low}"><button class="btn" id="lowBtn">Save</button></div>
      <label>This device's name (shows in history)</label>
      <div class="setrow"><input id="devIn" value="${esc(deviceName)}"><button class="btn" id="devBtn">Save</button></div>
      ${laptop && laptop.windows ? `<div class="laptopbox"><h3>This laptop</h3>
        <label class="check"><input type="checkbox" id="lpAuto" ${laptop.autostart ? 'checked' : ''}> Start Stock Deck by itself when this laptop turns on</label>
        <div class="muted small">Closing this window doesn't stop Stock Deck: it keeps running so the tablets can sync. Open it again from the <b>Stock Deck</b> icon on the Desktop or in the Start menu.</div>
        <div class="row gap"><button class="btn" id="lpShort">Re-make Desktop & Start menu icons</button><button class="btn danger" id="lpQuit">Stop Stock Deck</button></div>
        <div class="muted small" style="margin-top:8px">Data folder: ${esc(laptop.data)}</div></div>` : ''}
      ${IN_APP ? '' : `<label>Screen style on this device</label><div class="seg three">${[['auto', 'Automatic'], ['deck', 'Tablet (big cards)'], ['desk', 'Laptop']].map(([v, l]) => `<button data-layout="${v}" class="${(settings.layout || 'auto') === v ? 'on' : ''}">${l}</button>`).join('')}</div>`}
      <div class="muted small">${IN_APP ? `Laptop: ${esc(settings.server || 'not set')} · ` : ''}${online ? 'connected' : 'offline'} · ${plural(pending.length, 'change')} and ${plural(photoUploads.length, 'photo')} waiting · last sync ${lastSync ? new Date(lastSync).toLocaleString() : 'never'}</div>`;
  });
  $('#sheet').onclick = e => {
    const id = e.target.id;
    if (id === 'mImport') openImport();
    if (id === 'mType') { closeModal(); view = 'grid'; render(); }
    if (id === 'mExport') exportCSV();
    if (id === 'mEvents') openEvents();
    if (id === 'mLow') openLow();
    if (id === 'mHist') openHistory();
    if (id === 'mServer') openSetup(false);
    if (id === 'mSync') sync().then(ok => toast(ok ? 'Synced' : 'The center laptop is not reachable'));
    if (id === 'lpAuto') net('api/laptop', { method: 'POST', body: JSON.stringify({ autostart: e.target.checked }) }).then(r => toast(r.ok ? (e.target.checked ? 'Stock Deck will start with this laptop' : 'Stock Deck will not start by itself') : 'Could not change that setting'));
    if (id === 'lowBtn') { settings.low = parseInt($('#lowIn').value, 10) || 0; save('inv.settings', settings); render(); toast('Saved'); }
    if (id === 'devBtn') { const v = $('#devIn').value.trim(); if (v) { deviceName = v.slice(0, 40); save('inv.device', deviceName); if (atEvent()) { push({ type: 'kit_info', loc: MY_KIT, name: deviceName }); commit(); } toast('Saved'); } }
    if (id === 'lpShort') net('api/laptop', { method: 'POST', body: JSON.stringify({ shortcuts: true }) }).then(r => toast(r.ok ? 'Icons added to the Desktop and Start menu' : 'Could not make the icons'));
    if (id === 'lpQuit' && confirm('Stop Stock Deck on this laptop? Tablets keep working offline but can\'t sync until you open it again.')) {
      net('api/quit', { method: 'POST', body: '{}' }).then(() => { document.body.innerHTML = '<div class="stopped"><h1>Stock Deck is stopped</h1><p>Open it again from the Stock Deck icon on the Desktop or in the Start menu. You can close this window.</p></div>'; });
    }
    const l = e.target.closest('[data-layout]'); if (l) { settings.layout = l.dataset.layout; save('inv.settings', settings); location.href = location.pathname; }
  };
}
function openLow() {
  const list = Object.values(items).filter(i => i.qty <= settings.low).sort((a, b) => a.qty - b.qty || byName(a, b));
  openModal(() => {
    $('#sheet').innerHTML = head('Low / out of stock at the center', `${plural(list.length, 'item')} at or below ${settings.low}`) +
      `<div class="rlist">${list.map(it => `<div class="rrow ${it.qty <= 0 ? 'diff' : ''}" data-open="${it.id}"><div class="rthumb">${artHtml(it.path, false)}</div><div class="rname">${esc(it.path.join(' › '))}</div><div class="rnums"><b>${it.qty}</b>${awayQty(it.id) ? ` <span class="muted">+${awayQty(it.id)} at events</span>` : ''}</div></div>`).join('') || '<div class="muted center">All good!</div>'}</div>`;
  });
  $('#sheet').onclick = e => { const o = e.target.closest('[data-open]'); if (o) openItem(o.dataset.open); };
}
async function openHistory() {
  openModal(() => { $('#sheet').innerHTML = head('Change history') + '<div class="muted center">Loading…</div>'; }, null, false);
  try {
    const r = await net(apiUrl('api/history?limit=400'), { timeout: 8000 }); const list = await r.json();
    const fmt = h => {
      const d = h.op || {};
      if (h.type === 'delta') return `${d.n > 0 ? '+' : ''}${d.n}`;
      if (h.type === 'set') return `set to ${d.n}`;
      if (h.type === 'move') return `moved ${d.n}`;
      return { upsert: 'added/edited', delete: 'deleted', rename_prefix: 'renamed', delete_prefix: 'deleted folder', kit_info: 'event', photo: 'photo' }[h.type] || h.type;
    };
    $('#sheet').innerHTML = head('Change history', 'Last 400 changes, newest first') + `<div class="rlist">${list.map(h => `
      <div class="rrow"><div class="rname">${esc(h.label)}<div class="muted small">${new Date((h.ts || h.received) * 1000).toLocaleString()} · ${esc(h.device)}</div></div><div class="rnums">${esc(fmt(h))}</div></div>`).join('')}</div>`;
  } catch { $('#sheet').innerHTML = head('Change history') + '<div class="muted center">History is kept on the center laptop. Connect to its WiFi to see it.</div>'; }
}

// ---------- wiring ----------
const ACT = {
  home: () => { view = 'browse'; navigate([]); },
  inventory: () => { view = 'browse'; render(); },
  receive: () => startSess('receive'), remove: () => startSess('remove'), count: () => startSess('count'), pack: () => startSess('pack'),
  review: () => openReview(),
  cancelSess: () => { if (confirm('Cancel and throw away these taps?')) { sess = null; saveSess(); render(); } },
  type: () => { if (sess) { toast('Finish or cancel first'); return; } view = view === 'grid' ? 'browse' : 'grid'; render(); },
  typeHere: () => { view = 'grid'; render(); },
  gReceive: () => { view = 'grid'; gridMode = 'receive'; save('inv.gridMode', gridMode); render(); },
  gRemove: () => { view = 'grid'; gridMode = 'remove'; save('inv.gridMode', gridMode); render(); },
  gCount: () => { view = 'grid'; gridMode = 'count'; save('inv.gridMode', gridMode); render(); },
  scan: () => openScan(), event: () => openLocation(), eventEnd: () => openEventEnd(),
  quickSell: () => { if (sess) { toast('Finish packing first'); return; } quickSell = !quickSell; save('inv.quickSell', quickSell); render(); toast(quickSell ? 'Quick sell on: each tap on a size = sold 1' : 'Quick sell off'); },
  menu: () => openMenu(), import: () => openImport(), export: () => exportCSV(), events: () => openEvents(), low: () => openLow(), history: () => openHistory(),
  folderMenu: () => openFolderMenu(),
  photoHere: () => openPhoto(nav.slice()),
  photoFor: el => openPhoto(decP(el.dataset.p)),
};
document.addEventListener('click', e => {
  if (e.target.closest('#sheet')) return;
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
  if (e.target.id === 'gClear') { gridVals = {}; render(); return; }
  const f = e.target.closest('[data-folder]'); if (f) { navigate(nav.concat(f.dataset.folder)); return; }
  const it = e.target.closest('[data-item]');
  if (it) {
    const id = it.dataset.item;
    if (sess) tally(id);
    else if (atEvent() && quickSell) sellOne(id);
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
  if (t.id === 'newCol' && e.key === 'Enter') { t.value.split(',').map(s => s.trim()).filter(Boolean).forEach(c => extraCols.push(c)); t.value = ''; render(); return; }
  if (!t.classList.contains('cell')) return;
  const r = +t.dataset.r, c = +t.dataset.c; let target = null;
  if (e.key === 'Enter' || e.key === 'ArrowDown') target = $(`.cell[data-r="${r + 1}"][data-c="${c}"]`) || (e.key === 'Enter' ? $('#newRow') : null);
  if (e.key === 'ArrowUp') target = $(`.cell[data-r="${r - 1}"][data-c="${c}"]`);
  if (target) { e.preventDefault(); target.focus(); if (target.select) target.select(); }
});
grid.addEventListener('focusin', e => { if (e.target.classList.contains('cell')) e.target.select(); });
$('#crumbs').addEventListener('click', e => { const c = e.target.closest('[data-depth]'); if (c) { if (view === 'grid' && DESK) { } navigate(nav.slice(0, +c.dataset.depth)); } });
$('#backBtn').onclick = () => navigate(nav.slice(0, -1));
$('#syncPill').onclick = () => IN_APP && !settings.server ? openSetup(true) : sync().then(ok => toast(ok ? 'Synced' : 'The center laptop is not reachable'));
$('#search').addEventListener('input', e => { query = e.target.value; render(); });

if (!IN_APP && window.isSecureContext && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
if (DESK) net(apiUrl('api/info'), { timeout: 2000 }).then(r => r.json()).then(j => { deskInfo = j; renderSide(); }).catch(() => { });

history.replaceState({ nav: [] }, '');
recompute(); render(); tick();
loadPhotoCache().then(() => { render(); downloadPhotos(); });
if (IN_APP && !settings.server) openSetup(true); else sync();
