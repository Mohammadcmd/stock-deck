'use strict';
// The laptop's Sales page (3.14): filters, headline numbers and charts you can point at and tap.
// Everything is worked out here from report.log: [time, item id, pieces, price, pay, event id].

const SV_CAT = ['#257de0', '#f47230', '#00b894']; // tested set: blue, orange, aqua; categories past three share gray
const SV_OTHER = '#8a948e', SV_BAR = '#006aff', SV_STOCK = '#d4d4d8';
// $7,540 rather than $7540 (display only; receipts and files keep the plain form)
const svMoney = v => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
// "Black" alone is unclear, so short names get their folder: "Tote Bags: Black"
const svName = p => p.length >= 3 && last(p).split(/\s+/).length === 1 && !/shirt|sweater|book/i.test(p[p.length - 2]) ? `${p[p.length - 2]}: ${last(p)}` : last(p);
let sv = { range: 'year', where: 'all', metric: 'money', cat: 'all', open: null, span: null, table: false };
let svAnim = true;

function svCatColor(cat) {
  const cats = children([]).map(c => c.name).filter(n => !isRetired([n])).sort(cmpName);
  const i = cats.indexOf(cat);
  return i >= 0 && i < SV_CAT.length ? SV_CAT[i] : SV_OTHER;
}
function svRows(r) {
  const now = Date.now() / 1000, day = 86400;
  let from = 0, to = Infinity;
  if (sv.span) { from = sv.span.from; to = sv.span.to; }
  else if (sv.range === '30') from = now - 30 * day;
  else if (sv.range === '90') from = now - 90 * day;
  else if (sv.range === 'year') from = new Date(new Date().getFullYear(), 0, 1).getTime() / 1000;
  return (r.log || []).map(([t, id, n, price, pay, eid]) => {
    const it = items[id], d = it ? photoTarget(it) : [id === 'custom' ? 'Custom amount' : 'Something deleted'];
    return { t, id, n, price, pay, eid, it, design: key(d), dpath: d, cat: it ? it.path[0] : 'Other', size: it && isSize(last(it.path)) ? last(it.path) : null, money: price != null ? n * price : 0 };
  }).filter(x => x.t >= from && x.t < to && (sv.where === 'all' || (sv.where === 'center' ? !x.eid : x.eid === sv.where)));
}
const svVal = x => sv.metric === 'money' ? x.money : x.n;
const svFmt = v => sv.metric === 'money' ? svMoney(v) : plural(Math.round(v), 'piece');
const svShort = v => sv.metric === 'money' ? (v >= 1000 ? '$' + (v / 1000).toFixed(v >= 10000 ? 0 : 1) + 'k' : '$' + Math.round(v)) : String(Math.round(v));
function svNice(max) { if (max <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(max))), f = max / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }

// ---------- tooltip ----------
function svTip(e, html) {
  let t = $('#svtip'); if (!t) { t = document.createElement('div'); t.id = 'svtip'; t.setAttribute('role', 'tooltip'); document.body.appendChild(t); }
  if (!html) { t.hidden = true; return; }
  t.innerHTML = html; t.hidden = false;
  const w = t.offsetWidth, h = t.offsetHeight;
  let x = e.clientX + 16, y = e.clientY - h - 12;
  if (x + w > innerWidth - 8) x = e.clientX - w - 16;
  if (y < 8) y = e.clientY + 18;
  t.style.left = x + 'px'; t.style.top = y + 'px';
}

// ---------- charts ----------
function svTimeChart(rows, W) {
  const span = sv.span ? (sv.span.to - sv.span.from) / 86400 : sv.range === '30' || sv.range === '90' ? 90 : 9999;
  const weekly = span <= 95;
  const bucket = t => { const d = new Date(t * 1000); if (weekly) { d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - d.getDay()); return d.getTime() / 1000; } return new Date(d.getFullYear(), d.getMonth(), 1).getTime() / 1000; };
  const next = b => { const d = new Date(b * 1000); if (weekly) d.setDate(d.getDate() + 7); else d.setMonth(d.getMonth() + 1); return d.getTime() / 1000; };
  const m = new Map();
  for (const x of rows) { const b = bucket(x.t); const o = m.get(b) || { money: 0, n: 0 }; o.money += x.money; o.n += x.n; m.set(b, o); }
  if (!m.size) return '<p class="empty">No sales in this time.</p>';
  // fill the gaps so quiet weeks/months show as empty, not missing
  // the whole chosen time, so one busy week doesn't fill the chart: 90 days shows 13 weeks
  const keys = [...m.keys()].sort((a, b) => a - b), all = [], now = Date.now() / 1000;
  const start = sv.span ? bucket(sv.span.from) : sv.range === '30' ? bucket(now - 30 * 86400) : sv.range === '90' ? bucket(now - 90 * 86400) : sv.range === 'year' ? bucket(new Date(new Date().getFullYear(), 0, 1).getTime() / 1000) : keys[0];
  const end = sv.span ? bucket(sv.span.to - 1) : bucket(Math.max(now, keys[keys.length - 1]));
  for (let b = Math.min(start, keys[0]); b <= end && all.length < 160; b = next(b)) all.push(b);
  const H = 240, padL = 56, padB = 34, padT = 12, iw = W - padL - 8, ih = H - padB - padT;
  const vals = all.map(b => { const o = m.get(b) || { money: 0, n: 0 }; return sv.metric === 'money' ? o.money : o.n; });
  const top = svNice(Math.max(...vals)), bw = iw / all.length, gap = Math.max(Math.min(8, bw * 0.25), bw - 64); // bars no wider than 64px
  const lab = b => new Date(b * 1000).toLocaleDateString([], weekly ? { month: 'short', day: 'numeric' } : { month: 'short', year: '2-digit' });
  const every = Math.ceil(all.length / Math.max(1, Math.floor(iw / 70)));
  let s = `<svg class="svchart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sales by ${weekly ? 'week' : 'month'}">`;
  for (let i = 0; i <= 4; i++) { const v = top * i / 4, y = padT + ih - ih * i / 4; s += `<line class="grid" x1="${padL}" x2="${W - 8}" y1="${y}" y2="${y}"/><text class="ax" x="${padL - 8}" y="${y + 4}" text-anchor="end">${svShort(v)}</text>`; }
  all.forEach((b, i) => {
    const v = vals[i], h = v > 0 ? Math.max(2, ih * v / top) : 0, x = padL + i * bw + gap / 2, w = Math.max(2, bw - gap), y = padT + ih - h, o = m.get(b) || { money: 0, n: 0 };
    const tip = `<b>${esc(weekly ? 'Week of ' + lab(b) : new Date(b * 1000).toLocaleDateString([], { month: 'long', year: 'numeric' }))}</b><span><strong>${svMoney(o.money)}</strong> money</span><span><strong>${o.n}</strong> pieces</span><em>Tap to look at just this ${weekly ? 'week' : 'month'}</em>`;
    s += `<g class="hit" data-tip="${esc(tip)}" data-span="${b},${next(b)}"><rect class="hitbox" x="${padL + i * bw}" y="${padT}" width="${bw}" height="${ih}"/>${h ? `<path class="bar grow" style="--d:${Math.min(i * 12, 400)}ms" d="M${x},${padT + ih}V${y + Math.min(4, h)}q0,-${Math.min(4, h)} ${Math.min(4, w / 2)},-${Math.min(4, h)}H${x + w - Math.min(4, w / 2)}q${Math.min(4, w / 2)},0 ${Math.min(4, w / 2)},${Math.min(4, h)}V${padT + ih}z" fill="${SV_BAR}"/>` : ''}</g>`;
    if (i % every === 0) s += `<text class="ax" x="${x + w / 2}" y="${H - 12}" text-anchor="middle">${esc(lab(b))}</text>`;
  });
  return s + `<line class="base" x1="${padL}" x2="${W - 8}" y1="${padT + ih}" y2="${padT + ih}"/></svg>`;
}

function svMVP(rows) {
  const m = new Map();
  for (const x of rows) {
    if (sv.cat !== 'all' && x.cat !== sv.cat) continue;
    const o = m.get(x.design) || { path: x.dpath, cat: x.cat, money: 0, n: 0 }; o.money += x.money; o.n += x.n; m.set(x.design, o);
  }
  const list = [...m.entries()].map(([k, o]) => Object.assign(o, { k, v: sv.metric === 'money' ? o.money : o.n })).filter(o => o.v > 0).sort((a, b) => b.v - a.v).slice(0, 10);
  if (!list.length) return '<p class="empty">Nothing sold here yet.</p>';
  const max = list[0].v;
  return `<div class="mvps">${list.map((o, i) => {
    const stock = itemsUnder(o.path).reduce((s, it) => s + it.qty, 0);
    const tip = `<b>${esc(o.path.slice(-2).join(' / '))}</b><span><strong>${svMoney(o.money)}</strong> money</span><span><strong>${o.n}</strong> sold</span><span><strong>${stock}</strong> left at the center</span><em>Tap to see sizes</em>`;
    return `<button class="mvp ${sv.open === o.k ? 'open' : ''}" data-mvp="${esc(o.k)}" data-tip="${esc(tip)}" style="--d:${i * 40}ms">
      <span class="mrank">${i + 1}</span><span class="mart">${artInner(o.path, true)}</span>
      <span class="mname"><b>${esc(svName(o.path))}</b><small>${esc(o.path.slice(0, -1).join(' / '))}</small></span>
      <span class="mtrack"><i class="grow-x" style="width:${Math.max(2, o.v / max * 100)}%;background:${svCatColor(o.cat)}"></i></span>
      <span class="mval">${svFmt(o.v)}</span></button>${sv.open === o.k ? svDetail(o, rows) : ''}`;
  }).join('')}</div>`;
}
// Tap an MVP: how each size sold next to how many are left, plus a plain-words hint.
function svDetail(o, rows) {
  const its = itemsUnder(o.path).slice().sort((a, b) => cmpName(last(a.path), last(b.path)));
  const sold = {}; for (const x of rows) if (x.design === o.k) sold[x.id] = (sold[x.id] || 0) + x.n;
  const max = Math.max(1, ...its.map(it => Math.max(sold[it.id] || 0, it.qty)));
  const hints = [];
  for (const it of its) { const s = sold[it.id] || 0; if (s >= 3 && it.qty <= Math.ceil(s / 3)) hints.push(`${isSize(last(it.path)) ? 'Size ' + last(it.path) : last(it.path)} sells well and ${it.qty ? `only ${it.qty} ${it.qty === 1 ? 'is' : 'are'} left` : 'none are left'}. Worth ordering more.`); }
  return `<div class="mdetail">
    <div class="mlegend"><span><i style="background:${SV_BAR}"></i>Sold</span><span><i style="background:${SV_STOCK}"></i>Left at the center</span></div>
    <div class="msizes">${its.map(it => {
      const s = sold[it.id] || 0, nm = isSize(last(it.path)) ? last(it.path) : last(it.path);
      return `<div class="msz" data-tip="${esc(`<b>${esc(nm)}</b><span><strong>${s}</strong> sold</span><span><strong>${it.qty}</strong> left at the center</span>`)}">
        <div class="mbars"><i class="grow" style="height:${s / max * 100}%;background:${SV_BAR}"></i><i class="grow" style="height:${it.qty / max * 100}%;background:${SV_STOCK}"></i></div>
        <b>${esc(nm)}</b><small>${s} / ${it.qty}</small></div>`;
    }).join('')}</div>
    ${hints.length ? `<ul class="mhints">${hints.map(h => `<li>${ic('warn')}${esc(h)}</li>`).join('')}</ul>` : '<p class="muted small">No size is running out compared with how fast it sells.</p>'}
    <button class="btn small" data-nav="${encP(o.path)}">Open in inventory</button></div>`;
}

function svEvents(r, rows) {
  const m = new Map();
  for (const x of rows) { const k = x.eid || 'center'; const o = m.get(k) || { money: 0, n: 0, cash: 0, card: 0 }; o.money += x.money; o.n += x.n; if (x.pay === 'cash') o.cash += x.money; if (x.pay === 'card') o.card += x.money; m.set(k, o); }
  const names = {}; for (const e of r.events || []) names[e.id] = e;
  const list = [...m.entries()].map(([k, o]) => Object.assign(o, { k, v: sv.metric === 'money' ? o.money : o.n, name: k === 'center' ? 'At the center' : (names[k] ? names[k].name : 'An event'), date: k === 'center' ? '' : names[k] ? names[k].date : '' })).filter(o => o.v > 0).sort((a, b) => b.v - a.v);
  if (!list.length) return '<p class="empty">No sales in this time.</p>';
  const max = list[0].v;
  return `<div class="evbars">${list.map((o, i) => {
    const split = o.cash || o.card ? `<span>${svMoney(o.cash)} cash, ${svMoney(o.card)} card</span>` : '<span>Cash or card not written down</span>';
    const tip = `<b>${esc(o.name)}</b>${o.date ? `<span>${esc(fmtDate(o.date))}</span>` : ''}<span><strong>${svMoney(o.money)}</strong> money, <strong>${o.n}</strong> pieces</span>${split}<em>Tap to look at just this</em>`;
    return `<button class="evbar" data-where="${esc(o.k)}" data-tip="${esc(tip)}" style="--d:${i * 40}ms"><span class="ename"><b>${esc(o.name)}</b><small>${o.date ? esc(fmtDate(o.date)) : 'Everyday sales'}</small></span>
      <span class="mtrack"><i class="grow-x" style="width:${Math.max(2, o.v / max * 100)}%;background:${SV_BAR}"></i></span><span class="mval">${svFmt(o.v)}</span></button>`;
  }).join('')}</div>`;
}

PAGES.sales = g => {
  const r = report;
  if (!r) { g.innerHTML = pageHead('Sales', '') + '<p class="empty">Loading. This needs the center laptop.</p>'; getReport().then(x => { if (x && view === 'sales') PAGES.sales($('#grid')); }); return; }
  const rows = svRows(r), W = Math.max(520, (g.clientWidth || 1000) - 48);
  const totM = rows.reduce((s, x) => s + x.money, 0), totN = rows.reduce((s, x) => s + x.n, 0);
  const best = (() => { const m = new Map(); for (const x of rows) m.set(x.design, (m.get(x.design) || 0) + svVal(x)); let b = null, v = 0; for (const [k, n] of m) if (n > v) { v = n; b = k; } return b ? rows.find(x => x.design === b).dpath : null; })();
  const evs = (r.events || []).filter(e => e.sold > 0).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const cats = children([]).map(c => c.name).filter(n => !isRetired([n])).sort(cmpName);
  const seg = (name, opts, cur) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button class="${String(cur) === v ? 'on' : ''}" data-sv="${name}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
  const spanLabel = sv.span ? new Date(sv.span.from * 1000).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) + ' to ' + new Date((sv.span.to - 1) * 1000).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  g.innerHTML = pageHead('Sales', 'Point at anything to see the numbers. Tap a bar to look closer.') + `
    <div class="svfilters">
      ${sv.span ? `<button class="chipx" data-sv="span" data-v="">${esc(spanLabel)} <b>×</b></button>` : seg('range', [['30', '30 days'], ['90', '90 days'], ['year', 'This year'], ['all', 'All time']], sv.range)}
      <label class="svsel">Where <select id="svWhere"><option value="all">Everywhere</option><option value="center" ${sv.where === 'center' ? 'selected' : ''}>At the center</option>${evs.map(e => `<option value="${esc(e.id)}" ${sv.where === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>
      ${seg('metric', [['money', 'Money'], ['pieces', 'Pieces']], sv.metric)}
    </div>
    <div class="svstats">
      <div><b data-count="${totM}" data-money="1">${svMoney(totM)}</b><span>money in</span></div>
      <div><b data-count="${totN}">${totN}</b><span>pieces sold</span></div>
      <div class="svbest">${best ? `<span class="mart">${artInner(best, true)}</span><div><b>${esc(svName(best))}</b><span>best seller</span></div>` : '<div><b>None yet</b><span>best seller</span></div>'}</div>
    </div>
    <section class="svcard"><h2>Over time</h2>${svTimeChart(rows, W - 40)}</section>
    <section class="svcard"><div class="svhead"><h2>Your MVPs</h2><div class="seg small">${[['all', 'Everything', '']].concat(cats.map(c => [c, c, svCatColor(c)])).map(([v, t, c]) => `<button class="${sv.cat === v ? 'on' : ''}" data-sv="cat" data-v="${esc(v)}">${c ? `<i class="dot" style="background:${c}"></i>` : ''}${esc(t)}</button>`).join('')}</div></div>
      <p class="muted small">The ten designs that brought in the most. Tap one to see which sizes sell and what's running out.</p>${svMVP(rows)}</section>
    <section class="svcard"><h2>Where it sold</h2>${svEvents(r, rows)}</section>
    <section class="svcard"><h2>Not selling</h2><p class="muted small">In stock, but nothing went out in 60 days.</p>${r.slow.length ? `<div class="slowlist">${r.slow.slice(0, 24).map(o => { const it = items[o.id]; return `<button class="slow" data-open="${o.id}"><span class="mart">${it ? artInner(it.path, false) : ''}</span><span><b>${esc(o.item.split(' › ').slice(-2).join(' / '))}</b><small>${o.have} in stock</small></span></button>`; }).join('')}</div>` : '<p class="empty">Everything is moving.</p>'}</section>
    <button class="linkbtn" data-sv="table" data-v="${sv.table ? '' : '1'}">${sv.table ? 'Hide the table' : 'Show these numbers as a table'}</button>
    ${sv.table ? svTable(rows) : ''}`;
  g.classList.toggle('svanim', svAnim);
  if (svAnim && typeof countUp === 'function') countUp(g.querySelector('.svstats'));
  svAnim = false;
  getReport().then(x => { if (x && x !== r && view === 'sales') PAGES.sales($('#grid')); });
};
function svTable(rows) {
  const m = new Map();
  for (const x of rows) { const o = m.get(x.design) || { path: x.dpath, money: 0, n: 0 }; o.money += x.money; o.n += x.n; m.set(x.design, o); }
  return `<table class="rtable"><tr><th>Design</th><th>Pieces</th><th>Money</th></tr>${[...m.values()].sort((a, b) => b.money - a.money).map(o => `<tr><td>${esc(o.path.join(' / '))}</td><td>${o.n}</td><td>${svMoney(o.money)}</td></tr>`).join('')}</table>`;
}

// ---------- pointing and tapping ----------
document.addEventListener('pointermove', e => {
  if (view !== 'sales') return;
  const h = e.target.closest && e.target.closest('[data-tip]');
  svTip(e, h ? h.dataset.tip : null);
});
document.addEventListener('pointerleave', () => svTip(null, null));
document.addEventListener('click', e => {
  if (view !== 'sales' || e.target.closest('#sheet')) return;
  const t = e.target.closest('[data-sv],[data-span],[data-mvp],[data-where]'); if (!t) return;
  e.stopPropagation(); svTip(null, null);
  const d = t.dataset;
  if (d.sv) {
    if (d.sv === 'span') sv.span = null;
    else if (d.sv === 'table') sv.table = !!d.v;
    else { sv[d.sv] = d.v; if (d.sv === 'range') sv.span = null; }
    svAnim = d.sv !== 'table';
  } else if (d.span) { const [a, b] = d.span.split(',').map(Number); sv.span = { from: a, to: b }; svAnim = true; }
  else if (d.mvp) { sv.open = sv.open === d.mvp ? null : d.mvp; }
  else if (d.where) { sv.where = d.where; svAnim = true; }
  PAGES.sales($('#grid'));
}, true);
document.addEventListener('change', e => { if (e.target.id === 'svWhere') { sv.where = e.target.value; svAnim = true; PAGES.sales($('#grid')); } });
