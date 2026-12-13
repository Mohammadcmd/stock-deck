// Code 128 (set B) bar patterns, 1 = bar, 0 = space. Table from the Code 128 standard.
const C128 = ["11011001100", "11001101100", "11001100110", "10010011000", "10010001100", "10001001100", "10011001000", "10011000100", "10001100100", "11001001000", "11001000100", "11000100100", "10110011100", "10011011100", "10011001110", "10111001100", "10011101100", "10011100110", "11001110010", "11001011100", "11001001110", "11011100100", "11001110100", "11101101110", "11101001100", "11100101100", "11100100110", "11101100100", "11100110100", "11100110010", "11011011000", "11011000110", "11000110110", "10100011000", "10001011000", "10001000110", "10110001000", "10001101000", "10001100010", "11010001000", "11000101000", "11000100010", "10110111000", "10110001110", "10001101110", "10111011000", "10111000110", "10001110110", "11101110110", "11010001110", "11000101110", "11011101000", "11011100010", "11011101110", "11101011000", "11101000110", "11100010110", "11101101000", "11101100010", "11100011010", "11101111010", "11001000010", "11110001010", "10100110000", "10100001100", "10010110000", "10010000110", "10000101100", "10000100110", "10110010000", "10110000100", "10011010000", "10011000010", "10000110100", "10000110010", "11000010010", "11001010000", "11110111010", "11000010100", "10001111010", "10100111100", "10010111100", "10010011110", "10111100100", "10011110100", "10011110010", "11110100100", "11110010100", "11110010010", "11011011110", "11011110110", "11110110110", "10101111000", "10100011110", "10001011110", "10111101000", "10111100010", "11110101000", "11110100010", "10111011110", "10111101110", "11101011110", "11110101110", "11010000100", "11010010000", "11010011100"];
function code128(text) {
  const vals = [...text].map(ch => ch.charCodeAt(0) - 32);
  if (vals.some(v => v < 0 || v > 94)) return null;
  let sum = 104; vals.forEach((v, i) => { sum += v * (i + 1); });
  return C128[104] + vals.map(v => C128[v]).join('') + C128[sum % 103] + '1100011101011';
}

/* Stock Deck extras: stickers, planned events, sales reports, locations, prices, tablet PIN.
   Loaded after ui.js. */

function barcodeSVG(text, h = 40) {
  const bits = code128(text); if (!bits) return '';
  const q = 10, w = bits.length + q * 2;
  let x = q, out = '';
  for (let i = 0; i < bits.length;) {
    if (bits[i] === '1') { let j = i; while (bits[j] === '1') j++; out += `<rect x="${x + i - 0}" y="0" width="${j - i}" height="${h}"/>`; i = j; }
    else i++;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" shape-rendering="crispEdges">${out.replace(/x="(\d+)"/g, (m, v) => `x="${+v}"`)}</svg>`;
}
const tagTitle = it => isSize(last(it.path)) && it.path.length > 1 ? `${it.path[it.path.length - 2]}, ${last(it.path)}` : last(it.path);

// ---------- pages in the main area ----------
const PAGES = {};
let report = null, reportAt = 0, reportVer = null;
// The report is reused for 15 seconds, unless the laptop's data changed since (a sale synced, stock loaded).
async function getReport(force) {
  if (!force && report && Date.now() - reportAt < 15000 && reportVer === serverVersion) return report;
  const ver = serverVersion;
  try { const r = await net(apiUrl('api/report'), { timeout: 8000 }); report = await r.json(); reportAt = Date.now(); reportVer = ver; } catch { }
  return report;
}
function pageHead(title, sub, actions = '') {
  return `<div class="d-head"><div><h1>${esc(title)}</h1>${sub ? `<p class="d-sub">${sub}</p>` : ''}</div><div class="d-actions">${actions}</div></div>`;
}
function openPage(name) { if (sess) { toast('Finish or cancel first'); return; } view = name; query = ''; $('#search').value = ''; render(); $('#main').scrollTop = 0; }

// ---------- stickers ----------
let tagStart = 1;
PAGES.tags = g => {
  const list = Object.entries(tagQ).map(([id, n]) => ({ it: items[id], n })).filter(x => x.it).sort((a, b) => byName(a.it, b.it));
  const total = list.reduce((s, x) => s + x.n, 0);
  g.innerHTML = pageHead('Print stickers', 'For Avery 5160 sheets (30 stickers per page, 1 × 2⅝ inch). Each item and size has its own barcode, the same on every sticker for it.',
    `<button class="btn primary" id="tPrint" ${total ? '' : 'disabled'}>${ic('file')}Print ${plural(total, 'sticker')}</button>`) + `
    <div class="tagadd"><input id="tagFind" placeholder="Add stickers for… (type a name)" autocomplete="off"><div id="tagHits"></div></div>
    ${list.length ? `<div class="taglist">${list.map(({ it, n }) => `
      <div class="tagrow"><span class="rthumb">${artInner(it.path, false)}</span>
        <span class="rname">${esc(tagTitle(it))}<span class="muted small">${esc(it.barcode || 'gets a code when printed')}</span></span>
        <button class="btn small" data-tq="${it.id}" data-d="-1">−</button><b class="tagn">${n}</b><button class="btn small" data-tq="${it.id}" data-d="1">+</button>
        <button class="btn small" data-tq="${it.id}" data-d="${-n}">Remove</button></div>`).join('')}</div>`
      : `<p class="empty">No stickers waiting. When you receive new stock, one sticker per piece is added here. Items that already have a maker's barcode (books, game boxes) are skipped. You can add extra stickers above.</p>`}
    <div class="setrow narrow"><label for="tStart">Start at sticker number (if the sheet is partly used)</label><input id="tStart" type="number" min="1" max="30" value="${tagStart}"></div>
    <p class="muted small">Print at 100% or "Actual size", not "Fit to page", so the stickers line up.</p>`;
};
function tagPageClick(e) {
  const b = e.target.closest('[data-tq]');
  if (b) { push({ type: 'tags', id: b.dataset.tq, n: +b.dataset.d }); commit(); return true; }
  const h = e.target.closest('[data-taghit]');
  if (h) { const id = h.dataset.taghit; const it = items[id]; if (!it.barcode) { const c = newCode(); push({ type: 'upsert', id, path: it.path, barcode: c }); } push({ type: 'tags', id, n: 1 }); commit(); toast(`Added a sticker for ${tagTitle(it)}`); return true; }
  if (e.target.closest('#tPrint')) { printTags(); return true; }
  return false;
}
function tagPageInput(e) {
  if (e.target.id === 'tStart') tagStart = Math.min(30, Math.max(1, parseInt(e.target.value, 10) || 1));
  if (e.target.id === 'tagFind') {
    const t = e.target.value.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = t.length ? Object.values(items).filter(it => t.every(w => it.path.join(' ').toLowerCase().includes(w))).sort(byName).slice(0, 12) : [];
    $('#tagHits').innerHTML = hits.map(it => `<button class="hit" data-taghit="${it.id}">${esc(it.path.join(' / '))}${it.barcode && !isOurCode(it.barcode) ? ' <span class="muted small">has a maker\'s barcode</span>' : ''}</button>`).join('');
  }
}
function stickerHTML(labels, start) {
  const per = 30, slots = [];
  for (let i = 0; i < start - 1; i++) slots.push(null);
  labels.forEach(l => slots.push(l));
  let pages = '';
  for (let p = 0; p * per < slots.length; p++) {
    let cells = '';
    slots.slice(p * per, p * per + per).forEach((l, i) => {
      if (!l) return;
      const col = i % 3, row = Math.floor(i / 3);
      cells += `<div class="lbl" style="left:${(0.1875 + col * 2.75).toFixed(4)}in;top:${(0.5 + row).toFixed(4)}in"><div class="t">${esc(l.title)}</div>${barcodeSVG(l.code)}<div class="c">${esc(l.code)}</div></div>`;
    });
    pages += `<div class="page">${cells}</div>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>Stock Deck stickers</title><style>
    @page { size: letter; margin: 0 } html, body { margin: 0; padding: 0 }
    .page { position: relative; width: 8.5in; height: 11in; overflow: hidden; page-break-after: always; break-after: page }
    .page:last-child { page-break-after: auto; break-after: auto }
    .lbl { position: absolute; width: 2.625in; height: 1in; box-sizing: border-box; padding: 0.08in 0.16in 0.06in; display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: Arial, Helvetica, sans-serif; color: #000 }
    .lbl .t { font-size: 9.5pt; font-weight: bold; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; margin-bottom: 2px }
    .lbl svg { width: 2.25in; height: 0.48in; display: block } .lbl rect { fill: #000 }
    .lbl .c { font-size: 7pt; letter-spacing: .08em; margin-top: 1px }
  </style></head><body>${pages}</body></html>`;
}
function printTags() {
  const list = Object.entries(tagQ).map(([id, n]) => ({ it: items[id], n })).filter(x => x.it);
  if (!list.length) return;
  const labels = [];
  for (const { it, n } of list) {
    if (!it.barcode) { const c = newCode(); push({ type: 'upsert', id: it.id, path: it.path, barcode: c }); it.barcode = c; }
    for (let i = 0; i < n; i++) labels.push({ title: tagTitle(it), code: it.barcode });
  }
  persist(); recompute();
  const html = stickerHTML(labels, tagStart);
  const printed = list.map(x => [x.it.id, x.n]);
  const after = () => setTimeout(() => {
    askYesNo('Did the stickers print correctly?', `If all ${plural(labels.length, 'sticker')} came out right, clear them from the list. If not, keep them and try again.`, 'Yes, clear the list', () => {
      printed.forEach(([id, n]) => push({ type: 'tags', id, n: -n })); tagStart = 1; commit(); toast('Stickers cleared from the list');
    });
  }, 600);
  if (NATIVE && NATIVE.printHtml) { NATIVE.printHtml(html, 'Stock Deck stickers'); after(); return; }
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast("This screen can't print. Use the laptop."); } after(); setTimeout(() => f.remove(), 60000); };
  f.srcdoc = html;
}

// ---------- planned events ----------
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); };
function eventList() { return Object.values(events).filter(e => !e.deleted).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.created || 9e12) - (b.created || 9e12) || (a.name || '').localeCompare(b.name || '')); }
let evOpen = null;
PAGES.events = g => {
  const today = todayStr(), all = eventList();
  const rep = {}; (report && report.events || []).forEach(r => { rep[r.id] = r; });
  const $$m = v => typeof svMoney === 'function' ? svMoney(v || 0) : (money(v) || '$0');
  const up = all.filter(e => e.date >= today), past = all.filter(e => e.date < today).reverse();
  const upRows = up.map(e => {
    const live = Object.values(kits).some(k => k.active && k.eid === e.id);
    return `<tr><td class="nowrap">${esc(fmtDate(e.date))}</td><td><b>${esc(e.name)}</b>${e.notes ? `<small>${esc(e.notes)}</small>` : ''}</td>
      <td>${e.date === today ? `<span class="badge ${live ? 'ok' : 'info'}">${live ? 'Happening now' : 'Today'}</span>` : '<span class="badge muted">Planned</span>'}</td>
      <td class="act"><button class="btn small" data-evedit="${e.id}">Edit</button></td></tr>`;
  }).join('');
  const pastRows = past.map(e => {
    const r = rep[e.id] || {}, open = evOpen === e.id, has = r.items && r.items.length;
    const detail = open && has ? `<tr class="detail"><td colspan="8"><table class="dtable inner"><thead><tr><th>Item</th><th class="num">Price</th><th class="num">Packed</th><th class="num">Sold</th><th class="num">Back</th><th class="num">Money</th></tr></thead>
      <tbody>${r.items.slice().sort((a, b) => (b.sold || 0) - (a.sold || 0)).map(i => `<tr><td>${esc(i.item.split(' › ').slice(-2).join(' / '))}</td><td class="num">${i.has_price ? esc(money(i.price)) : '<span class="muted">None</span>'}</td><td class="num">${i.packed || 0}</td><td class="num">${i.sold || 0}</td><td class="num">${i.returned || 0}</td><td class="num">${$$m(i.money)}</td></tr>`).join('')}</tbody></table></td></tr>` : '';
    return `<tr class="${has ? 'click' : ''} ${open ? 'open' : ''}" ${has ? `data-evopen="${e.id}"` : ''}>
      <td class="nowrap">${has ? `<span class="chev">${ic('chev')}</span>` : '<span class="chev"></span>'}${esc(fmtDate(e.date))}</td>
      <td><b>${esc(e.name)}</b>${e.notes ? `<small>${esc(e.notes)}</small>` : ''}</td>
      <td class="num">${r.sold != null ? r.sold : '<span class="muted">0</span>'}</td><td class="num">${$$m(r.cash)}</td><td class="num">${$$m(r.card)}</td><td class="num"><b>${$$m(r.total)}</b></td>
      <td class="best">${r.best ? esc(r.best.split(' › ').slice(-2).join(' / ')) : '<span class="muted">None</span>'}</td>
      <td class="act"><button class="btn small" data-evedit="${e.id}">Edit</button></td></tr>${detail}`;
  }).join('');
  g.innerHTML = pageHead('Events', 'Plan events here. On the day, tablets pick the event from this list when they pack.', `<button class="btn primary" id="evNew">${ic('plus')}Plan an event</button>`) +
    `<section class="pcard"><div class="pcard-h"><h2>Today and coming up</h2></div>${upRows ? `<table class="dtable"><thead><tr><th>Date</th><th>Event</th><th>Status</th><th></th></tr></thead><tbody>${upRows}</tbody></table>` : '<div class="dempty small"><p>Nothing planned yet.</p><button class="btn small" id="evNew2">Plan an event</button></div>'}</section>` +
    (past.length ? `<section class="pcard"><div class="pcard-h"><h2>Past events</h2><span class="muted small">Click an event to see every item</span></div><table class="dtable"><thead><tr><th>Date</th><th>Event</th><th class="num">Sold</th><th class="num">Cash</th><th class="num">Card</th><th class="num">Total</th><th>Best seller</th><th></th></tr></thead><tbody>${pastRows}</tbody></table></section>` : '') +
    (report ? '' : '<p class="muted small">Results show when this device can reach the center laptop.</p>');
  if (!report || Date.now() - reportAt > 15000) getReport(true).then(r => { if (r && view === 'events') PAGES.events($('#grid')); });
};
document.addEventListener('click', e => {
  if (view !== 'events' || e.target.closest('#sheet')) return;
  if (e.target.closest('#evNew2')) { e.stopPropagation(); openEventEdit(null); return; }
  const r = e.target.closest('[data-evopen]');
  if (r && !e.target.closest('button')) { e.stopPropagation(); evOpen = evOpen === r.dataset.evopen ? null : r.dataset.evopen; PAGES.events($('#grid')); }
}, true);
function openEventEdit(id) {
  const e = id ? events[id] : { name: '', date: todayStr(), notes: '' };
  openModal(() => {
    $('#sheet').innerHTML = head(id ? 'Edit event' : 'Plan an event') + `
      <label for="evN">Name</label><input id="evN" value="${esc(e.name)}" placeholder="e.g. Clifton fair">
      <label for="evD">Date</label><input id="evD" type="date" value="${esc(e.date)}">
      <label for="evT">Notes (optional)</label><input id="evT" value="${esc(e.notes || '')}" placeholder="Where, who's working, anything to remember">
      <div class="row gap">${id ? '<button class="btn danger" id="evDel">Delete event</button>' : ''}<button class="btn primary grow" id="evSave">${id ? 'Save' : 'Add event'}</button></div>`;
    setTimeout(() => $('#evN').focus(), 40);
  }, null, false);
  $('#sheet').onclick = ev => {
    if (ev.target.id === 'evSave') {
      const name = $('#evN').value.trim(), date = $('#evD').value;
      if (!name || !date) { toast('Give the event a name and a date'); return; }
      push({ type: 'event_def', eid: id || 'e' + uid().slice(-10), name, date, notes: $('#evT').value.trim() }); commit(); closeModal(); toast(id ? 'Event saved' : `${name} added for ${fmtDate(date)}`);
    }
    if (ev.target.id === 'evDel') askYesNo(`Delete ${esc(e.name)}?`, "Its results stay in the History, but it won't show here anymore.", 'Delete event', () => { push({ type: 'event_def', eid: id, deleted: true }); commit(); toast('Event deleted'); });
  };
}

// ---------- reports ----------
PAGES.order = g => {
  const r = report;
  g.innerHTML = pageHead('Order more', 'Selling fast and will run out in about 2 weeks or less, judged by the last 30 days.', typeof ACT.pPOs === 'function' ? `<button class="btn primary" data-act="pPOs">${ic('plus')}Create purchase order</button>` : '') +
    (!r ? '<p class="empty">Loading. This needs the center laptop.</p>' : r.order.length ? `<table class="rtable"><tr><th>Item</th><th>Spot</th><th>Have now</th><th>Gone in 30 days</th><th>Per week</th><th>Runs out in about</th></tr>${r.order.map(o => `<tr data-open="${o.id}"><td>${esc(o.item)}</td><td>${esc(o.loc)}</td><td>${o.have}</td><td>${o.out30}</td><td>${o.per_week}</td><td>${o.days_left <= 0 ? '<b class="down">Out now</b>' : `${Math.max(1, Math.round(o.days_left))} days`}</td></tr>`).join('')}</table>`
      : '<p class="empty">Nothing is running out fast right now.</p>');
  getReport().then(x => { if (x && x !== r && view === 'order') PAGES.order($('#grid')); });
};
PAGES.sales = g => {
  const r = report;
  const d = t => t ? new Date(t * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'never';
  g.innerHTML = pageHead('Sales', 'Everything that went out: sold at events and taken out at the center.') + (!r ? '<p class="empty">Loading. This needs the center laptop.</p>' : `
    <h2 class="sec">Best sellers</h2>${r.top.length ? `<table class="rtable"><tr><th>Item</th><th>Last 7 days</th><th>Last 30 days</th><th>All time</th><th>Money</th><th>In stock</th></tr>${r.top.slice(0, 40).map(o => `<tr data-open="${o.id}"><td>${esc(o.item)}</td><td>${o.out7}</td><td>${o.out30}</td><td>${o.out_all}</td><td>${money(o.money)}</td><td>${o.have}</td></tr>`).join('')}</table>` : '<p class="empty">Nothing sold yet.</p>'}
    <h2 class="sec">Not selling</h2><p class="muted small">In stock, but nothing went out in 60 days.</p>${r.slow.length ? `<table class="rtable"><tr><th>Item</th><th>In stock</th><th>Sold all time</th><th>Last sold</th></tr>${r.slow.slice(0, 60).map(o => `<tr data-open="${o.id}"><td>${esc(o.item)}</td><td>${o.have}</td><td>${o.out_all}</td><td>${d(o.last)}</td></tr>`).join('')}</table>` : '<p class="empty">Everything is moving.</p>'}
    <h2 class="sec">By month</h2>${r.months.length ? `<table class="rtable"><tr><th>Month</th><th>Pieces</th><th>Money</th></tr>${r.months.map(m => `<tr><td>${esc(new Date(m.month + '-15').toLocaleDateString([], { month: 'long', year: 'numeric' }))}</td><td>${m.pieces}</td><td>${money(m.money)}</td></tr>`).join('')}</table>` : '<p class="empty">No sales yet.</p>'}`);
  getReport().then(x => { if (x && x !== r && view === 'sales') PAGES.sales($('#grid')); });
};

// ---------- locations ----------
PAGES.locs = g => {
  const groups = {};
  for (const it of Object.values(items)) { const l = locOf(it.path) || ''; (groups[l] = groups[l] || []).push(it); }
  const keys = Object.keys(groups).sort((a, b) => !a ? 1 : !b ? -1 : a.localeCompare(b, undefined, { numeric: true }));
  g.innerHTML = pageHead('Locations', 'Where things are kept, like 3A or 3B. Set a spot on a category, a design or one item, from its settings.') +
    keys.map(l => `<div class="locgroup"><div class="lochead"><span class="locsign">${esc(l || '?')}</span><div><b>${l ? 'Spot ' + esc(l) : 'No spot yet'}</b><span class="muted small">${plural(groups[l].length, 'item')}, ${groups[l].reduce((s, i) => s + i.qty, 0)} pieces</span></div>
      ${l ? `<button class="btn small" data-loccount="${esc(l)}">Count this spot</button>` : ''}</div>
      <div class="locitems">${groups[l].sort(byName).map(it => `<button class="locitem" data-open="${it.id}"><span>${esc(it.path.slice(-2).join(' / '))}</span><b>${it.qty}</b></button>`).join('')}</div></div>`).join('') || '<p class="empty">Nothing in the inventory yet.</p>';
};
let gridLoc = null;

// ---------- prices ----------
PAGES.prices = g => {
  const seen = new Set(), rows = [];
  for (const it of Object.values(items).sort(byName)) {
    const target = photoTarget(it), k = key(target);
    if (seen.has(k) || priceOf(it.path) != null || shelved(it)) continue;
    seen.add(k); rows.push(target);
  }
  g.innerHTML = pageHead('Missing prices', 'Tablets can\'t charge for these until they have a price. A price on a design covers every size.', rows.length ? '<button class="btn primary" id="savePrices">Save prices</button>' : '') +
    (rows.length ? `<section class="pcard"><table class="dtable pricetable"><thead><tr><th>Product</th><th class="num">Price</th></tr></thead><tbody>${rows.map(p => `<tr><td><div class="itname"><span class="ithumb">${artInner(p, true)}</span><span><b>${esc(last(p))}</b><small>${esc(p.slice(0, -1).join(' / '))}</small></span></div></td><td class="num"><label class="money-in"><span>$</span><input class="pin" data-pp="${encP(p)}" inputmode="decimal" placeholder="0.00" aria-label="Price for ${esc(last(p))}"></label></td></tr>`).join('')}</tbody></table></section>`
      : '<section class="pcard dempty small"><p>Everything has a price.</p></section>');
};
function openPrice(path, isFolder) {
  openModal(() => {
    const own = ownPrice(path), inh = priceOf(path.slice(0, -1));
    $('#sheet').innerHTML = head(`Price for ${last(path)}`, path.slice(0, -1).join(' / ')) + `
      <p>${isFolder ? `This price covers everything in ${esc(last(path))}, unless an item has its own price.` : isDesignPath(path) ? 'This price covers every size.' : 'The price charged at events.'}${inh != null && own == null ? ` Right now it uses ${money(inh)} from the folder.` : ''}</p>
      <div class="setrow"><span class="dollar big">$</span><input id="prIn" inputmode="decimal" value="${own != null ? own : ''}" placeholder="${inh != null ? inh : '0.00'}"><button class="btn primary" id="prSave">Save price</button></div>
      ${own != null ? `<button class="btn wide" id="prClear">${inh != null ? `Use the folder price (${money(inh)}) instead` : 'Remove the price'}</button>` : ''}
      <h3 class="sec2">Deal</h3>
      <p class="muted small">Like "2 for $15". Checkout applies it by itself when someone buys enough.${(attrs[key(path)] || {}).deal ? '' : ' Leave it empty for no deal.'}</p>
      <div class="setrow dealrow"><span>Buy</span><input id="dlN" inputmode="numeric" value="${(attrs[key(path)] || {}).deal ? attrs[key(path)].deal.n : ''}" placeholder="2"><span>for</span><span class="dollar big">$</span><input id="dlP" inputmode="decimal" value="${(attrs[key(path)] || {}).deal ? attrs[key(path)].deal.price : ''}" placeholder="15"><button class="btn" id="dlSave">Save deal</button></div>
      ${(attrs[key(path)] || {}).deal ? '<button class="btn wide" id="dlClear">Remove the deal</button>' : ''}`;
    setTimeout(() => { const i = $('#prIn'); i.focus(); i.select(); }, 40);
  }, null, false);
  $('#sheet').onclick = e => {
    if (e.target.id === 'prSave') { const v = parseFloat($('#prIn').value.replace(/[^\d.]/g, '')); if (isNaN(v)) { toast('Type a price, like 15 or 12.50'); return; } push({ type: 'attr', path, price: v }); commit(); closeModal(); toast(`Price set to ${money(v)}`); }
    if (e.target.id === 'prClear') { push({ type: 'attr', path, price: null }); commit(); closeModal(); toast('Price removed'); }
    if (e.target.id === 'dlSave') {
      const n = parseInt($('#dlN').value, 10), p = parseFloat($('#dlP').value.replace(/[^\d.]/g, ''));
      if (!(n >= 2) || !(p > 0)) { toast('Type how many and the price, like 2 for 15'); return; }
      push({ type: 'attr', path, deal: { n, price: p } }); commit(); closeModal(); toast(`Deal saved: ${n} for ${money(p)}`);
    }
    if (e.target.id === 'dlClear') { push({ type: 'attr', path, deal: null }); commit(); closeModal(); toast('Deal removed'); }
  };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter') $('#prSave').click(); };
}
function openLoc(path) {
  openModal(() => {
    const own = (attrs[key(path)] || {}).loc || '', inh = locOf(path.slice(0, -1));
    $('#sheet').innerHTML = head(`Where is ${last(path)} kept?`, path.slice(0, -1).join(' / ')) + `
      <p>Type the spot from your shelf sign, like 3A.${inh && !own ? ` Right now it uses ${esc(inh)} from the folder.` : ''}</p>
      <div class="setrow"><input id="locIn" value="${esc(own)}" placeholder="${esc(inh || '3A')}" maxlength="20" autocapitalize="characters"><button class="btn primary" id="locSave">Save spot</button></div>
      ${own ? '<button class="btn wide" id="locClear">Remove the spot</button>' : ''}`;
    setTimeout(() => $('#locIn').focus(), 40);
  }, null, false);
  $('#sheet').onclick = e => {
    if (e.target.id === 'locSave') { const v = $('#locIn').value.trim(); if (!v) return; push({ type: 'attr', path, loc: v }); commit(); closeModal(); toast(`Spot set to ${v.toUpperCase()}`); }
    if (e.target.id === 'locClear') { push({ type: 'attr', path, loc: '' }); commit(); closeModal(); toast('Spot removed'); }
  };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter') $('#locSave').click(); };
}

// ---------- tablet PIN ----------
let lastActive = Date.now(), locked = false, pinEntry = '';
const LOCK_AFTER = 15 * 60 * 1000;
const pinOn = () => !DESK && !!appSettings.pin_hash;
function lockNow(forLeader) {
  if (!forLeader) { if (leaderOn) { leaderOn = false; render(); } if (!pinOn()) return; locked = true; }
  pinEntry = '';
  let el = $('#lock');
  if (!el) { el = document.createElement('div'); el.id = 'lock'; document.body.appendChild(el); }
  const draw = () => {
    el.innerHTML = `<div class="lockbox"><span class="logo-tag big"></span><h2>${forLeader ? 'Leader tools' : 'Enter the PIN'}</h2>${forLeader ? '<p class="muted">Enter the tablet PIN</p>' : ''}
      <div class="pindots">${[0, 1, 2, 3].map(i => `<i class="${i < pinEntry.length ? 'on' : ''}"></i>`).join('')}</div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-k="${k}">${k}</button>`).join('')}</div>
      <p class="muted small" id="pinMsg"></p>${forLeader ? '<button class="btn wide" id="pinCancel">Cancel</button>' : ''}</div>`;
  };
  draw(); el.hidden = false;
  el.onclick = e => {
    if (e.target.id === 'pinCancel') { el.hidden = true; return; }
    const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k; vibrate(10);
    if (k === '⌫') pinEntry = pinEntry.slice(0, -1); else if (pinEntry.length < 8) pinEntry += k;
    draw();
    if (pinEntry.length >= 4 && pinHash(pinEntry) === appSettings.pin_hash) {
      el.hidden = true; lastActive = Date.now();
      if (forLeader) { leaderOn = true; render(); toast('Leader tools are on. Tap Done when you finish.'); } else locked = false;
    }
    else if (pinEntry.length >= 8) { pinEntry = ''; draw(); $('#pinMsg').textContent = "That PIN isn't right. Try again."; vibrate([60, 60, 60]); }
  };
}
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (!locked) lastActive = Date.now(); }, true));
setInterval(() => {
  if (pinOn() && !locked && Date.now() - lastActive > LOCK_AFTER) lockNow();
  else if (leaderOn && !sess && Date.now() - lastActive > LOCK_AFTER) { leaderOn = false; render(); }
}, 30000);
function openLeader() {
  if (!appSettings.pin_hash) { leaderOn = true; render(); toast('Leader tools are on. Set a tablet PIN on the laptop to lock them.'); return; }
  lockNow(true);
}
const _resume = window.sdResume;
window.sdResume = () => { if (pinOn() && !locked && Date.now() - lastActive > LOCK_AFTER) lockNow(); return _resume && _resume(); };
function setPin() {
  openModal(() => {
    $('#sheet').innerHTML = head('Tablet PIN') + `
      <p>Tablets ask for this PIN when Stock Deck opens and after 15 minutes without use. The laptop never asks.</p>
      <label for="pinA">New PIN (4 to 8 numbers)</label><input id="pinA" type="password" inputmode="numeric" maxlength="8" autocomplete="off">
      <label for="pinB">Type it again</label><input id="pinB" type="password" inputmode="numeric" maxlength="8" autocomplete="off">
      <div class="row gap">${appSettings.pin_hash ? '<button class="btn danger" id="pinOff">Turn off the PIN</button>' : ''}<button class="btn primary grow" id="pinSave">Save PIN</button></div>`;
    setTimeout(() => $('#pinA').focus(), 40);
  }, null, false);
  $('#sheet').onclick = e => {
    if (e.target.id === 'pinSave') {
      const a = $('#pinA').value, b = $('#pinB').value;
      if (!/^\d{4,8}$/.test(a)) { toast('Use 4 to 8 numbers'); return; }
      if (a !== b) { toast("The two PINs don't match"); return; }
      push({ type: 'setting', key: 'pin_hash', value: pinHash(a) }); commit(); closeModal(); toast('PIN saved. Tablets get it the next time they sync.');
    }
    if (e.target.id === 'pinOff') askYesNo('Turn off the PIN?', 'Tablets will open without a PIN, and leader tools will be open to everyone.', 'Turn it off', () => { push({ type: 'setting', key: 'pin_hash', value: '' }); commit(); toast('PIN turned off'); });
  };
}

// ---------- page wiring ----------
document.addEventListener('click', e => {
  if (e.target.closest('#sheet') || !PAGES[view]) return;
  if (view === 'tags' && tagPageClick(e)) return;
  const o = e.target.closest('[data-open]'); if (o && items[o.dataset.open]) { openItem(o.dataset.open); return; }
  if (e.target.closest('#evNew')) { openEventEdit(null); return; }
  const ee = e.target.closest('[data-evedit]'); if (ee) { openEventEdit(ee.dataset.evedit); return; }
  const lc = e.target.closest('[data-loccount]'); if (lc) { gridLoc = lc.dataset.loccount; gridMode = 'count'; view = 'grid'; render(); return; }
  if (e.target.id === 'savePrices') {
    let n = 0; $$('[data-pp]').forEach(i => { const v = parseFloat(i.value.replace(/[^\d.]/g, '')); if (!isNaN(v)) { push({ type: 'attr', path: decP(i.dataset.pp), price: v }); n++; } });
    if (n) { commit(); toast(`Saved ${plural(n, 'price')}`); } else toast('Type at least one price');
  }
});
document.addEventListener('input', e => { if (view === 'tags' && !e.target.closest('#sheet')) tagPageInput(e); });
Object.assign(ACT, {
  pTags: () => openPage('tags'), pEvents: () => openPage('events'), pOrder: () => openPage('order'), pSales: () => openPage('sales'),
  pLocs: () => openPage('locs'), pPrices: () => openPage('prices'), lockNow: () => lockNow(), setPin: () => setPin(),
  leader: () => openLeader(),
  leaderDone: () => { if (sess) { toast('Finish or cancel first, using the bar at the bottom'); return; } if (view === 'grid') view = 'browse'; leaderOn = false; render(); toast('Leader tools are locked'); },
  priceHere: () => openPrice(nav.slice(), !isDesignPath(nav)), locHere: () => openLoc(nav.slice()),
});
render();
if (pinOn()) lockNow();
