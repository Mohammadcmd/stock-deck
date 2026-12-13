'use strict';
// Laptop reports in the style of Lightspeed (3.15): stock value, reorder points, vendors and purchase orders.
// Reorder point: attr `reorder` on a design (or folder above it); reorder when the center's total
// across sizes is at or below it. A size can carry its own point too.

const RP_VIEWS = ['stockreport', 'vendors', 'pos'];
let rp = { cat: 'all', sort: 'value', dir: -1, below: false, po: null, anim: true };

// ---------- shared numbers ----------
function reorderOf(path) {
  for (let i = path.length; i > 0; i--) { const a = attrs[key(path.slice(0, i))]; if (a && a.reorder != null) return a.reorder; }
  return null;
}
function vendorOf(path) {
  for (let i = path.length; i > 0; i--) { const a = attrs[key(path.slice(0, i))]; if (a && a.vendor) return a.vendor; }
  return '';
}
// Sold per item id in the last `days` days, from the laptop's sales log.
function rpSold(days) {
  const out = {}, from = Date.now() / 1000 - days * 86400;
  for (const [t, id, n] of (report && report.log) || []) if (t >= from && items[id]) out[id] = (out[id] || 0) + n;
  return out;
}
// Designs (a design, or a single item that has no sizes) with what's in them.
function rpDesigns() {
  const sold = rpSold(90), m = new Map();
  for (const it of Object.values(items)) {
    if (shelved(it)) continue;
    const d = photoTarget(it), k = key(d);
    let o = m.get(k);
    if (!o) { o = { k, path: d, cat: d[0], its: [], qty: 0, value: 0, noPrice: 0, sold: 0 }; m.set(k, o); }
    const pr = priceOf(it.path), q = Math.max(0, it.qty);
    o.its.push(it); o.qty += q; o.sold += Math.max(0, sold[it.id] || 0);
    if (pr == null) o.noPrice += q; else o.value += q * pr;
  }
  for (const o of m.values()) {
    o.reorder = reorderOf(o.path);
    o.below = o.reorder != null && o.qty <= o.reorder;
    o.through = o.sold + o.qty ? o.sold / (o.sold + o.qty) : 0;
    const perWeek = o.sold / (90 / 7);
    o.weeks = perWeek > 0 ? o.qty / perWeek : null;
    o.vendor = vendorOf(o.path);
  }
  return [...m.values()];
}
// Designs at or below their reorder point, plus sizes that have their own point and are at or below it.
function belowReorder() {
  const out = rpDesigns().filter(o => o.below).map(o => ({ path: o.path, qty: o.qty, reorder: o.reorder }));
  const seen = new Set(out.map(o => key(o.path)));
  for (const it of Object.values(items)) {
    const a = attrs[key(it.path)];
    if (a && a.reorder != null && it.qty <= a.reorder && !shelved(it) && !seen.has(key(it.path))) out.push({ path: it.path, qty: it.qty, reorder: a.reorder });
  }
  return out;
}
window.reorderOf = reorderOf; window.belowReorder = belowReorder;

const rpMoney = v => typeof svMoney === 'function' ? svMoney(v) : (money(v) || '$0');
const rpName = p => typeof svName === 'function' ? svName(p) : last(p);
const rpColor = c => typeof svCatColor === 'function' ? svCatColor(c) : '#257de0';
function rpVendors() { try { const v = JSON.parse(appSettings.vendors || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function rpSaveVendors(list) { push({ type: 'setting', key: 'vendors', value: list.length ? JSON.stringify(list) : '' }); commit(); }
function rpPOs() { try { const v = JSON.parse(appSettings.purchase_orders || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function rpSavePOs(list) { push({ type: 'setting', key: 'purchase_orders', value: list.length ? JSON.stringify(list) : '' }); commit(); }
const rpId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const rpDate = t => t ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '';

// ---------- 1. Stock value ----------
PAGES.stockreport = g => {
  if (!report) getReport().then(x => { if (x && view === 'stockreport') PAGES.stockreport($('#grid')); });
  const all = rpDesigns();
  const cats = [...new Set(all.map(o => o.cat))].sort(cmpName);
  const list = all.filter(o => (rp.cat === 'all' || o.cat === rp.cat) && (!rp.below || o.below));
  const pcs = all.reduce((s, o) => s + o.qty, 0), val = all.reduce((s, o) => s + o.value, 0);
  const noPrice = all.filter(o => o.noPrice > 0).length, below = all.filter(o => o.below).length;
  const sorters = { name: (a, b) => cmpName(rpName(a.path), rpName(b.path)), qty: (a, b) => a.qty - b.qty, value: (a, b) => a.value - b.value, sold: (a, b) => a.sold - b.sold,
    through: (a, b) => a.through - b.through, weeks: (a, b) => (a.weeks == null ? 1e9 : a.weeks) - (b.weeks == null ? 1e9 : b.weeks), reorder: (a, b) => (a.reorder == null ? -1 : a.reorder) - (b.reorder == null ? -1 : b.reorder) };
  list.sort((a, b) => rp.dir * (sorters[rp.sort] || sorters.value)(a, b) || cmpName(rpName(a.path), rpName(b.path)));
  // value by category
  const byCat = cats.map(c => { const ds = all.filter(o => o.cat === c); return { c, value: ds.reduce((s, o) => s + o.value, 0), qty: ds.reduce((s, o) => s + o.qty, 0), n: ds.length }; }).sort((a, b) => b.value - a.value);
  const maxCat = Math.max(1, ...byCat.map(x => x.value));
  const th = (k, t, cls = '') => `<th class="${cls} ${rp.sort === k ? 'on' : ''}"><button data-rpsort="${k}">${t}${rp.sort === k ? (rp.dir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`;
  const seg = (opts, cur, attr) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button class="${String(cur) === v ? 'on' : ''}" data-${attr}="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
  g.innerHTML = pageHead('Stock value', 'What\'s on the shelves, what it\'s worth, and what\'s selling through. Point at anything for the numbers.',
    `<button class="btn" data-act="pVendors">${ic('list')}Vendors</button><button class="btn primary" data-act="pPOs">${ic('receive')}Purchase orders</button>`) + `
    <div class="svstats rpstats">
      <div><b data-count="${pcs}">${pcs.toLocaleString('en-US')}</b><span>pieces at the center</span></div>
      <div><b data-count="${Math.round(val * 100) / 100}" data-money="1">${rpMoney(val)}</b><span>worth at sale price</span></div>
      <button class="rptile ${rp.below ? 'on' : ''}" data-rpbelow="${rp.below ? '' : '1'}"><b>${below}</b><span>${below === 1 ? 'design is' : 'designs are'} at or below the reorder point</span></button>
      <button class="rptile" data-act="pPrices"><b>${noPrice}</b><span>${noPrice === 1 ? 'design has' : 'designs have'} no price, so ${noPrice === 1 ? "it isn't" : "they aren't"} counted</span></button>
    </div>
    <section class="svcard"><h2>Worth by category</h2>
      <div class="rpcats">${byCat.map((x, i) => `<button class="evbar" data-rpcat="${esc(x.c)}" data-tip="${esc(`<b>${esc(x.c)}</b><span><strong>${rpMoney(x.value)}</strong> at sale price</span><span><strong>${x.qty.toLocaleString('en-US')}</strong> pieces, <strong>${x.n}</strong> designs</span><em>Tap to show only ${esc(x.c)}</em>`)}" style="--d:${i * 40}ms">
        <span class="ename"><b><i class="dot" style="background:${rpColor(x.c)}"></i>${esc(x.c)}</b><small>${x.qty.toLocaleString('en-US')} pieces</small></span>
        <span class="mtrack"><i class="grow-x" style="width:${Math.max(1, x.value / maxCat * 100)}%;background:${rpColor(x.c)}"></i></span><span class="mval">${rpMoney(x.value)}</span></button>`).join('')}</div></section>
    <section class="svcard">
      <div class="svhead"><h2>By design</h2>${seg([['all', 'Everything']].concat(cats.map(c => [c, c])), rp.cat, 'rpcat')}</div>
      <div class="rpfilters"><label class="check"><input type="checkbox" id="rpBelow" ${rp.below ? 'checked' : ''}> Only show what's at or below its reorder point</label></div>
      <p class="muted small">Sell-through is how much of what you had in the last 90 days sold. Weeks left is how long the stock lasts at that speed. Tap "Set" to choose when to reorder.</p>
      <div class="rptablewrap"><table class="rptable">
        <thead><tr>${th('name', 'Design')}${th('qty', 'In stock', 'num')}${th('value', 'Worth', 'num')}${th('sold', 'Sold, 90 days', 'num')}${th('through', 'Sell-through')}${th('weeks', 'Weeks left', 'num')}${th('reorder', 'Reorder at', 'num')}<th>Vendor</th></tr></thead>
        <tbody>${list.map(o => {
          const tip = `<b>${esc(o.path.join(' / '))}</b><span><strong>${o.qty}</strong> in stock, worth <strong>${rpMoney(o.value)}</strong></span><span><strong>${o.sold}</strong> sold in 90 days</span><span><strong>${Math.round(o.through * 100)}%</strong> sell-through</span>${o.noPrice ? `<span>${o.noPrice} pieces have no price</span>` : ''}`;
          return `<tr class="${o.below ? 'below' : ''}" data-tip="${esc(tip)}">
          <td><button class="rpname" data-nav="${encP(o.path)}"><span class="mart">${artInner(o.path, true)}</span><span><b>${esc(rpName(o.path))}</b><small>${esc(o.path.slice(0, -1).join(' / '))}</small></span></button></td>
          <td class="num">${o.qty}${o.below ? ' <em class="rplow">Low</em>' : ''}</td>
          <td class="num">${o.noPrice && !o.value ? '<span class="muted">No price</span>' : rpMoney(o.value)}</td>
          <td class="num">${o.sold}</td>
          <td><span class="rpthru"><i style="width:${Math.round(o.through * 100)}%"></i></span><span class="rppct">${Math.round(o.through * 100)}%</span></td>
          <td class="num">${o.weeks == null ? '<span class="muted">No sales</span>' : o.weeks > 52 ? '52+' : o.weeks < 1 ? 'Under 1' : Math.round(o.weeks)}</td>
          <td class="num"><button class="rpset ${o.reorder == null ? 'empty' : ''}" data-rpreorder="${encP(o.path)}">${o.reorder == null ? 'Set' : o.reorder}</button></td>
          <td><button class="rpset ${o.vendor ? '' : 'empty'}" data-rpvendor="${encP(o.path)}">${o.vendor ? esc(o.vendor) : 'Choose'}</button></td></tr>`;
        }).join('') || `<tr><td colspan="8" class="empty">${rp.below ? 'Nothing is at or below its reorder point.' : 'Nothing here yet.'}</td></tr>`}</tbody></table></div>
    </section>`;
  g.classList.toggle('svanim', rp.anim);
  if (rp.anim && typeof countUp === 'function') countUp(g.querySelector('.rpstats'));
  rp.anim = false;
};

// Reorder point: a small number pad.
function rpOpenReorder(path) {
  const own = (attrs[key(path)] || {}).reorder, inh = reorderOf(path.slice(0, -1));
  const qty = itemsUnder(path).reduce((s, it) => s + Math.max(0, it.qty), 0);
  openModal(() => {
    $('#sheet').innerHTML = head(`When to reorder ${rpName(path)}`, path.slice(0, -1).join(' / ')) + `
      <p>Reorder when the center has this many or fewer, counting every size together. Right now there ${qty === 1 ? 'is' : 'are'} <b>${qty}</b>.${inh != null && own == null ? ` It uses ${inh} from the folder above.` : ''}</p>
      <div class="setrow big"><button class="btn" data-rpd="-1">−</button><input id="rpIn" type="text" inputmode="numeric" autocomplete="off" value="${own != null ? own : ''}" placeholder="${inh != null ? inh : '5'}"><button class="btn" data-rpd="1">+</button></div>
      <div class="rpquick">${[3, 5, 10, 20].map(n => `<button class="btn small" data-rpq="${n}">${n}</button>`).join('')}</div>
      <div class="row gap">${own != null ? '<button class="btn" id="rpClear">No reorder point</button>' : ''}<button class="btn" data-close>Cancel</button><button class="btn primary grow" id="rpSave">Save</button></div>`;
    setTimeout(() => { const i = $('#rpIn'); if (i) { i.focus(); i.select(); } }, 40);
  }, null, false);
  const val = () => parseInt(($('#rpIn').value || '').replace(/\D/g, ''), 10);
  $('#sheet').onclick = e => {
    const d = e.target.closest('[data-rpd]'); if (d) { const v = (isNaN(val()) ? (inh || 0) : val()) + +d.dataset.rpd; $('#rpIn').value = Math.max(0, v); return; }
    const q = e.target.closest('[data-rpq]'); if (q) { $('#rpIn').value = q.dataset.rpq; return; }
    if (e.target.closest('#rpClear')) { push({ type: 'attr', path, reorder: null }); commit(); closeModal(); toast('Reorder point removed'); return; }
    if (e.target.closest('#rpSave')) {
      const v = val(); if (isNaN(v)) { toast('Type a number, like 5'); return; }
      push({ type: 'attr', path, reorder: v }); commit(); closeModal(); toast(`Reorder ${rpName(path)} at ${v}`);
    }
  };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter') $('#rpSave').click(); };
}
// Vendor for a design or folder.
function rpOpenVendorPick(path) {
  const vs = rpVendors(), cur = (attrs[key(path)] || {}).vendor || '', inh = vendorOf(path.slice(0, -1));
  openModal(() => {
    $('#sheet').innerHTML = head(`Who do you order ${rpName(path)} from?`, path.slice(0, -1).join(' / ')) + `
      ${inh && !cur ? `<p class="muted">Right now it uses ${esc(inh)} from the folder above.</p>` : ''}
      <div class="rppick">${vs.map(v => `<button class="rppickbtn ${v.name === cur ? 'on' : ''}" data-rpv="${esc(v.name)}"><b>${esc(v.name)}</b>${v.contact ? `<small>${esc(v.contact)}</small>` : ''}</button>`).join('') || '<p class="muted">No vendors yet. Add one first.</p>'}</div>
      <div class="row gap">${cur ? '<button class="btn" data-rpv="">No vendor</button>' : ''}<button class="btn" id="rpNewV">${ic('plus')}Add a vendor</button><button class="btn" data-close>Cancel</button></div>`;
  }, null, false);
  $('#sheet').onclick = e => {
    const b = e.target.closest('[data-rpv]'); if (b) { push({ type: 'attr', path, vendor: b.dataset.rpv }); commit(); closeModal(); toast(b.dataset.rpv ? `${rpName(path)} comes from ${b.dataset.rpv}` : 'Vendor removed'); return; }
    if (e.target.closest('#rpNewV')) rpOpenVendorForm(null, name => { push({ type: 'attr', path, vendor: name }); commit(); });
  };
}

// ---------- 2. Vendors ----------
PAGES.vendors = g => {
  const vs = rpVendors(), designs = rpDesigns();
  const supplied = name => {
    const paths = Object.keys(attrs).filter(k => attrs[k].vendor === name).map(k => k.split(SEP)).sort((a, b) => a.join('/').localeCompare(b.join('/')));
    return paths;
  };
  g.innerHTML = pageHead('Vendors', 'Who you order from. Give a design or folder a vendor, and its purchase orders fill themselves in.',
    `<button class="btn" data-act="pStockReport">${ic('list')}Stock value</button><button class="btn primary" id="rpAddV">${ic('plus')}Add a vendor</button>`) +
    (vs.length ? `<div class="rpvendors">${vs.map(v => {
      const ps = supplied(v.name), low = designs.filter(o => o.vendor === v.name && o.below).length;
      return `<section class="svcard rpvendor"><div class="rpvhead"><div><h2>${esc(v.name)}</h2>
        <p class="rpcontact">${[v.contact, v.email ? `<a href="mailto:${esc(v.email)}">${esc(v.email)}</a>` : '', v.phone ? `<a href="tel:${esc(v.phone)}">${esc(v.phone)}</a>` : ''].filter(Boolean).join('<span class="sep"></span>') || '<span class="muted">No contact details yet</span>'}</p></div>
        <div class="rpvbtns"><button class="btn small" data-rpeditv="${esc(v.id)}">Edit</button><button class="btn small primary" data-rpnewpo="${esc(v.name)}">${ic('receive')}New order${low ? ` (${low} low)` : ''}</button></div></div>
        ${v.notes ? `<p class="rpnotes">${esc(v.notes)}</p>` : ''}
        <h3 class="rpsub">Supplies</h3>${ps.length ? `<div class="rpsupplies">${ps.map(p => `<button class="rpchip" data-nav="${encP(p)}"><span class="mart">${artInner(p, true)}</span>${esc(p.slice(-2).join(' / '))}</button>`).join('')}</div>` : '<p class="muted small">Nothing yet. Open Stock value and tap "Choose" in the Vendor column.</p>'}
      </section>`;
    }).join('')}</div>` : `<div class="svcard rpempty"><b>No vendors yet</b><p class="muted">Add the companies you order shirts, books and bags from. Only you see their details.</p><button class="btn primary" id="rpAddV2">${ic('plus')}Add your first vendor</button></div>`);
};
function rpOpenVendorForm(id, after) {
  const vs = rpVendors(), v = vs.find(x => x.id === id) || { name: '', contact: '', email: '', phone: '', notes: '' };
  openModal(() => {
    const f = (k, label, type = 'text', ph = '') => `<label class="rpfield"><span>${label}</span><input id="rpf_${k}" type="${type}" value="${esc(v[k] || '')}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
    $('#sheet').innerHTML = head(id ? `Edit ${v.name}` : 'Add a vendor') + `
      ${f('name', 'Company name')}${f('contact', 'Person to talk to')}${f('email', 'Email', 'email')}${f('phone', 'Phone', 'tel')}
      <label class="rpfield"><span>Notes</span><textarea id="rpf_notes" rows="3" placeholder="What you order from them, how long it takes">${esc(v.notes || '')}</textarea></label>
      <div class="row gap">${id ? '<button class="btn danger" id="rpDelV">Delete</button>' : ''}<button class="btn" data-close>Cancel</button><button class="btn primary grow" id="rpSaveV">Save vendor</button></div>`;
    setTimeout(() => { const i = $('#rpf_name'); if (i) i.focus(); }, 40);
  }, null, false);
  $('#sheet').onclick = e => {
    if (e.target.closest('#rpSaveV')) {
      const val = k => ($('#rpf_' + k).value || '').trim();
      const name = val('name').slice(0, 80); if (!name) { toast('Type the company name'); return; }
      if (vs.some(x => x.name.toLowerCase() === name.toLowerCase() && x.id !== id)) { toast('There is already a vendor with that name'); return; }
      const nv = { id: id || rpId(), name, contact: val('contact'), email: val('email'), phone: val('phone'), notes: val('notes') };
      const old = vs.find(x => x.id === id);
      const list = id ? vs.map(x => x.id === id ? nv : x) : vs.concat(nv);
      rpSaveVendors(list);
      if (old && old.name !== name) { // renamed: move every design and order over to the new name
        for (const k of Object.keys(attrs)) if (attrs[k].vendor === old.name) push({ type: 'attr', path: k.split(SEP), vendor: name });
        const pos = rpPOs(); if (pos.some(p => p.vendor === old.name)) rpSavePOs(pos.map(p => p.vendor === old.name ? Object.assign({}, p, { vendor: name }) : p));
        commit();
      }
      closeModal(); toast(id ? 'Vendor saved' : `${name} added`); if (after) after(name);
      return;
    }
    if (e.target.closest('#rpDelV')) {
      const old = vs.find(x => x.id === id);
      askYesNo(`Delete ${old.name}?`, 'Designs that come from them will have no vendor. Past purchase orders stay.', 'Delete', () => {
        rpSaveVendors(vs.filter(x => x.id !== id));
        for (const k of Object.keys(attrs)) if (attrs[k].vendor === old.name) push({ type: 'attr', path: k.split(SEP), vendor: '' });
        commit(); toast('Vendor deleted');
      });
    }
  };
}

// ---------- 3. Purchase orders ----------
const PO_STATUS = { draft: 'Draft', ordered: 'Ordered', received: 'Received' };
// Suggested lines: designs from this vendor at or below their reorder point. Each size gets enough
// for about 8 weeks at the last 90 days' speed, and at least 1 for any size that sold.
function rpSuggest(vendor) {
  const sold = rpSold(90), lines = [];
  for (const o of rpDesigns()) {
    if (o.vendor !== vendor || !o.below) continue;
    for (const it of o.its) {
      const s = Math.max(0, sold[it.id] || 0), need = Math.ceil(s / (90 / 7) * 8) - Math.max(0, it.qty);
      const n = Math.max(s > 0 ? 1 : 0, need);
      if (n > 0) lines.push({ id: it.id, n });
    }
    if (!o.its.some(it => lines.some(l => l.id === it.id))) { // below the point but nothing sold lately: refill to the point
      const per = Math.max(1, Math.ceil((o.reorder + 1 - o.qty) / o.its.length));
      for (const it of o.its) lines.push({ id: it.id, n: per });
    }
  }
  return lines;
}
function rpNewPO(vendor) {
  const lines = rpSuggest(vendor);
  const po = { id: rpId(), vendor, status: 'draft', created: Date.now(), lines, note: '' };
  rpSavePOs([po].concat(rpPOs()));
  rp.po = po.id; openPage('pos');
  toast(lines.length ? `Started an order with ${plural(lines.reduce((s, l) => s + l.n, 0), 'piece')} suggested. Change any number.` : 'Started an empty order. Add designs below.');
}
function rpPOTotals(po) { let n = 0, cost = 0; for (const l of po.lines) { n += l.n; } return { n }; }
PAGES.pos = g => {
  const pos = rpPOs(), vs = rpVendors();
  const po = rp.po && pos.find(p => p.id === rp.po);
  if (po) return rpPOEditor(g, po);
  rp.po = null;
  const group = st => pos.filter(p => p.status === st);
  const card = p => {
    const n = p.lines.reduce((s, l) => s + l.n, 0), designs = new Set(p.lines.map(l => items[l.id] ? key(photoTarget(items[l.id])) : l.id)).size;
    return `<button class="rpo" data-rpopen="${esc(p.id)}"><span class="rpstatus s-${p.status}">${PO_STATUS[p.status]}</span><b>${esc(p.vendor || 'No vendor')}</b>
      <small>${plural(n, 'piece')}, ${plural(designs, 'design')}</small><small>${p.status === 'received' ? 'Received ' + rpDate(p.received) : p.status === 'ordered' ? 'Ordered ' + rpDate(p.ordered) : 'Started ' + rpDate(p.created)}</small></button>`;
  };
  g.innerHTML = pageHead('Purchase orders', 'Order more from a vendor, then check the box off when it arrives. Received orders go straight into stock.',
    `<button class="btn" data-act="pVendors">${ic('list')}Vendors</button>`) + `
    <section class="svcard"><h2>Start an order</h2>
      ${vs.length ? `<div class="rppick">${vs.map(v => { const low = rpDesigns().filter(o => o.vendor === v.name && o.below).length; return `<button class="rppickbtn" data-rpnewpo="${esc(v.name)}"><b>${esc(v.name)}</b><small>${low ? `${plural(low, 'design')} running low` : 'Nothing low right now'}</small></button>`; }).join('')}</div>`
        : `<p class="muted">Add a vendor first, then give your designs a vendor on the Stock value page.</p><button class="btn primary" data-act="pVendors">${ic('plus')}Add a vendor</button>`}
    </section>
    ${['draft', 'ordered', 'received'].map(st => { const l = group(st); return l.length ? `<section class="svcard"><h2>${st === 'draft' ? 'Not sent yet' : st === 'ordered' ? 'Waiting to arrive' : 'Received'}</h2><div class="rpos">${l.map(card).join('')}</div></section>` : ''; }).join('')}
    ${pos.length ? '' : '<p class="empty">No purchase orders yet.</p>'}`;
};
function rpPOEditor(g, po) {
  const edit = po.status === 'draft';
  // group lines by design, sizes as columns
  const groups = new Map();
  for (const l of po.lines) {
    const it = items[l.id]; const d = it ? photoTarget(it) : ['Deleted item']; const k = key(d);
    if (!groups.has(k)) groups.set(k, { path: d, its: it ? itemsUnder(d).filter(x => !shelved(x) || po.lines.some(y => y.id === x.id)) : [] });
  }
  const qtyOf = id => (po.lines.find(l => l.id === id) || {}).n || 0;
  const gotOf = id => (po.lines.find(l => l.id === id) || {}).got;
  const n = po.lines.reduce((s, l) => s + l.n, 0);
  const vend = rpVendors().find(v => v.name === po.vendor);
  g.innerHTML = pageHead(`Order from ${po.vendor || 'a vendor'}`, `<span class="rpstatus s-${po.status}">${PO_STATUS[po.status]}</span> Started ${rpDate(po.created)}${po.ordered ? `, ordered ${rpDate(po.ordered)}` : ''}${po.received ? `, received ${rpDate(po.received)}` : ''}`,
    `<button class="btn" data-rpback>${ic('arrowLeft')}All orders</button><button class="btn" data-rpprint>Print</button>`) + `
    ${vend && (vend.email || vend.phone) ? `<p class="rpcontact">${[vend.contact, vend.email ? `<a href="mailto:${esc(vend.email)}">${esc(vend.email)}</a>` : '', vend.phone ? `<a href="tel:${esc(vend.phone)}">${esc(vend.phone)}</a>` : ''].filter(Boolean).join('<span class="sep"></span>')}</p>` : ''}
    <section class="svcard">
      <div class="svhead"><h2>${plural(n, 'piece')}</h2>${edit ? `<button class="btn small" data-rpadd>${ic('plus')}Add a design</button>` : ''}</div>
      ${edit ? '<p class="muted small">Type how many of each size to order. Sizes left at 0 are not ordered.</p>' : ''}
      ${groups.size ? [...groups.values()].map(gr => `<div class="rpline"><div class="rplname"><span class="mart">${artInner(gr.path, true)}</span><span><b>${esc(rpName(gr.path))}</b><small>${esc(gr.path.slice(0, -1).join(' / '))}</small></span></div>
        <div class="rpsizes">${gr.its.slice().sort((a, b) => cmpName(last(a.path), last(b.path))).map(it => {
          const q = qtyOf(it.id), got = gotOf(it.id), lbl = isSize(last(it.path)) ? last(it.path) : 'How many';
          return `<label class="rpsz ${q ? 'on' : ''}"><span>${esc(lbl)}</span>${edit ? `<input type="text" inputmode="numeric" data-rpq="${esc(it.id)}" value="${q || ''}" placeholder="0">` : `<b>${q}${po.status === 'received' && got != null && got !== q ? ` <small>(${got} came)</small>` : ''}</b>`}<small>${it.qty} here</small></label>`;
        }).join('')}</div>${edit ? `<button class="rpx" data-rpdrop="${encP(gr.path)}" aria-label="Remove ${esc(rpName(gr.path))}">×</button>` : ''}</div>`).join('') : '<p class="empty">Nothing in this order yet. Add a design.</p>'}
      <label class="rpfield"><span>Note for this order</span><textarea id="rpPONote" rows="2" ${edit ? '' : 'readonly'} placeholder="Colors, delivery date, anything to remember">${esc(po.note || '')}</textarea></label>
    </section>
    <div class="rpactions">
      ${po.status === 'draft' ? `<button class="btn danger" data-rpdel>Delete order</button><span class="grow"></span><button class="btn primary big" data-rpordered ${n ? '' : 'disabled'}>Mark as ordered</button>` : ''}
      ${po.status === 'ordered' ? `<button class="btn" data-rpunorder>Back to draft</button><span class="grow"></span><button class="btn primary big" data-rpreceive>${ic('receive')}It arrived: check it in</button>` : ''}
      ${po.status === 'received' ? '<span class="muted">This order is in stock.</span>' : ''}
    </div>`;
}
function rpUpdatePO(id, fn) { const list = rpPOs().map(p => p.id === id ? fn(Object.assign({}, p, { lines: p.lines.map(l => Object.assign({}, l)) })) : p); rpSavePOs(list); }
function rpAddDesign(po) {
  let q = '';
  const draw = () => {
    const vendorFirst = rpDesigns().filter(o => !q || o.path.join(' ').toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => (b.vendor === po.vendor) - (a.vendor === po.vendor) || (b.below - a.below) || cmpName(rpName(a.path), rpName(b.path))).slice(0, 40);
    const box = $('#rpAddList');
    const html = vendorFirst.map(o => `<button class="rppickbtn" data-rpaddk="${encP(o.path)}"><span class="mart">${artInner(o.path, true)}</span><span><b>${esc(rpName(o.path))}</b><small>${esc(o.path.slice(0, -1).join(' / '))}${o.vendor === po.vendor ? ' · from this vendor' : ''}${o.below ? ' · low' : ''}</small></span></button>`).join('') || '<p class="muted">Nothing matches.</p>';
    if (box) { box.innerHTML = html; return; }
    $('#sheet').innerHTML = head('Add a design to the order') + `<input id="rpAddQ" placeholder="Search designs" autocomplete="off"><div class="rppick col" id="rpAddList">${html}</div>`;
    setTimeout(() => { const i = $('#rpAddQ'); if (i) i.focus(); }, 40);
  };
  openModal(draw, null, false);
  $('#sheet').oninput = e => { if (e.target.id === 'rpAddQ') { q = e.target.value; draw(); } };
  $('#sheet').onclick = e => {
    const b = e.target.closest('[data-rpaddk]'); if (!b) return;
    const path = decP(b.dataset.rpaddk), its = itemsUnder(path).filter(it => !shelved(it) || it.qty >= 0);
    rpUpdatePO(po.id, p => { for (const it of its) if (!p.lines.some(l => l.id === it.id)) p.lines.push({ id: it.id, n: 0 }); return p; });
    closeModal(); toast(`${rpName(path)} added. Type how many of each size.`);
  };
}
function rpReceive(po) {
  const lines = po.lines.filter(l => l.n > 0 && items[l.id]).sort((a, b) => { const pa = items[a.id].path, pb = items[b.id].path; return cmpName(pa.slice(0, -1).join(' '), pb.slice(0, -1).join(' ')) || cmpName(last(pa), last(pb)); });
  openModal(() => {
    $('#sheet').innerHTML = head('Check in the delivery', `From ${po.vendor}`) + `
      <p>Count what's in the box. Change a number if fewer (or more) came than you ordered.</p>
      <div class="rlist rpcheck">${lines.map(l => { const it = items[l.id]; return `<div class="rrow"><span class="rthumb">${artInner(it.path, false)}</span><span class="rname">${esc(it.path.slice(-3).join(' / '))}<small>ordered ${l.n}</small></span>
        <span class="rpgot"><button class="btn small" data-rpg="${esc(l.id)}" data-d="-1">−</button><input type="text" inputmode="numeric" data-rpgot="${esc(l.id)}" value="${l.got != null ? l.got : l.n}"><button class="btn small" data-rpg="${esc(l.id)}" data-d="1">+</button></span></div>`; }).join('')}</div>
      <div class="row gap"><button class="btn" data-close>Not yet</button><button class="btn primary grow" id="rpGotAll">Add to stock</button></div>`;
  }, null, false);
  $('#sheet').onclick = e => {
    const d = e.target.closest('[data-rpg]'); if (d) { const i = $(`[data-rpgot="${d.dataset.rpg}"]`); i.value = Math.max(0, (parseInt(i.value, 10) || 0) + +d.dataset.d); return; }
    if (!e.target.closest('#rpGotAll')) return;
    let total = 0; const got = {};
    $$('[data-rpgot]').forEach(i => { const n = Math.max(0, parseInt(i.value, 10) || 0); got[i.dataset.rpgot] = n; });
    for (const [id, n] of Object.entries(got)) if (n > 0 && items[id]) { push({ type: 'delta', id, n, loc: 'center' }); total += n; }
    rpUpdatePO(po.id, p => { p.lines.forEach(l => { if (got[l.id] != null) l.got = got[l.id]; }); p.status = 'received'; p.received = Date.now(); return p; });
    recompute(); if (typeof queueTags === 'function') for (const [id, n] of Object.entries(got)) if (n > 0 && items[id]) queueTags(id, n);
    commit(); closeModal();
    if (typeof celebrate === 'function') celebrate('Checked in', `${plural(total, 'piece')} added to stock`);
    toast(`${plural(total, 'piece')} added to stock. Stickers are waiting in Print stickers.`);
  };
}
function rpPrint(po) {
  const vend = rpVendors().find(v => v.name === po.vendor) || {};
  const rows = po.lines.filter(l => l.n > 0 && items[l.id]).map(l => `<tr><td>${esc(items[l.id].path.join(' / '))}</td><td class="num">${l.n}</td></tr>`).join('');
  let el = $('#rpPrint'); if (!el) { el = document.createElement('div'); el.id = 'rpPrint'; document.body.appendChild(el); }
  el.innerHTML = `<h1>Purchase order</h1><p><b>To:</b> ${esc(po.vendor || '')}${vend.contact ? `, ${esc(vend.contact)}` : ''}${vend.email ? `<br>${esc(vend.email)}` : ''}${vend.phone ? `<br>${esc(vend.phone)}` : ''}</p>
    <p><b>From:</b> PACC Store<br><b>Date:</b> ${rpDate(po.ordered || po.created)}<br><b>Order:</b> ${esc(po.id.toUpperCase())}</p>
    <table><thead><tr><th>Item</th><th class="num">How many</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td>Total pieces</td><td class="num">${po.lines.reduce((s, l) => s + l.n, 0)}</td></tr></tfoot></table>
    ${po.note ? `<p><b>Note:</b> ${esc(po.note)}</p>` : ''}`;
  document.body.classList.add('rp-printing');
  const done = () => { document.body.classList.remove('rp-printing'); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  try { window.print(); } catch (e) { } setTimeout(done, 1500);
}

// ---------- taps and pointing ----------
document.addEventListener('pointermove', e => {
  if (!RP_VIEWS.includes(view) || typeof svTip !== 'function') return;
  const h = e.target.closest && e.target.closest('[data-tip]');
  svTip(e, h ? h.dataset.tip : null);
});
document.addEventListener('click', e => {
  if (!RP_VIEWS.includes(view) || e.target.closest('#sheet')) return;
  const t = e.target.closest('[data-rpsort],[data-rpcat],[data-rpbelow],[data-rpreorder],[data-rpvendor],#rpAddV,#rpAddV2,[data-rpeditv],[data-rpnewpo],[data-rpopen],[data-rpback],[data-rpprint],[data-rpadd],[data-rpdrop],[data-rpdel],[data-rpordered],[data-rpunorder],[data-rpreceive]');
  if (!t) return;
  e.stopPropagation(); if (typeof svTip === 'function') svTip(null, null);
  const d = t.dataset, po = rp.po && rpPOs().find(p => p.id === rp.po);
  if (d.rpsort) { if (rp.sort === d.rpsort) rp.dir = -rp.dir; else { rp.sort = d.rpsort; rp.dir = d.rpsort === 'name' ? 1 : -1; } }
  else if (d.rpcat != null) { rp.cat = d.rpcat; rp.anim = true; }
  else if (d.rpbelow != null) { rp.below = !!d.rpbelow; rp.anim = true; }
  else if (d.rpreorder) return rpOpenReorder(decP(d.rpreorder));
  else if (d.rpvendor) return rpOpenVendorPick(decP(d.rpvendor));
  else if (t.id === 'rpAddV' || t.id === 'rpAddV2') return rpOpenVendorForm(null);
  else if (d.rpeditv) return rpOpenVendorForm(d.rpeditv);
  else if (d.rpnewpo) return rpNewPO(d.rpnewpo);
  else if (d.rpopen) { rp.po = d.rpopen; $('#main').scrollTop = 0; }
  else if ('rpback' in d) { rp.po = null; }
  else if ('rpprint' in d) { if (po) rpPrint(po); return; }
  else if ('rpadd' in d) { if (po) rpAddDesign(po); return; }
  else if (d.rpdrop) { const p = decP(d.rpdrop), ids = new Set(itemsUnder(p).map(it => it.id)); rpUpdatePO(po.id, x => { x.lines = x.lines.filter(l => !ids.has(l.id)); return x; }); }
  else if ('rpdel' in d) { return askYesNo('Delete this order?', 'It was never sent, so nothing changes in stock.', 'Delete', () => { rpSavePOs(rpPOs().filter(p => p.id !== po.id)); rp.po = null; render(); toast('Order deleted'); }); }
  else if ('rpordered' in d) { rpUpdatePO(po.id, p => { p.lines = p.lines.filter(l => l.n > 0); p.status = 'ordered'; p.ordered = Date.now(); return p; }); toast('Marked as ordered. Check it in when the box arrives.'); }
  else if ('rpunorder' in d) { rpUpdatePO(po.id, p => { p.status = 'draft'; delete p.ordered; return p; }); }
  else if ('rpreceive' in d) { if (po) rpReceive(po); return; }
  render();
}, true);
document.addEventListener('change', e => {
  if (!RP_VIEWS.includes(view)) return;
  if (e.target.id === 'rpBelow') { rp.below = e.target.checked; rp.anim = true; render(); return; }
  const po = rp.po && rpPOs().find(p => p.id === rp.po); if (!po || po.status !== 'draft') return;
  if (e.target.dataset.rpq) {
    const id = e.target.dataset.rpq, n = Math.max(0, parseInt(e.target.value, 10) || 0);
    rpUpdatePO(po.id, p => { const l = p.lines.find(x => x.id === id); if (l) l.n = n; else if (n) p.lines.push({ id, n }); return p; });
    render(); const nx = $(`[data-rpq="${CSS.escape ? CSS.escape(id) : id}"]`); if (nx) nx.closest('.rpsz').classList.toggle('on', n > 0);
  }
  if (e.target.id === 'rpPONote') rpUpdatePO(po.id, p => { p.note = e.target.value.trim().slice(0, 500); return p; });
});
Object.assign(ACT, {
  pStockReport: () => { rp.anim = true; openPage('stockreport'); },
  pVendors: () => openPage('vendors'),
  pPOs: () => { rp.po = null; openPage('pos'); },
});
