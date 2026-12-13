'use strict';
// Items (3.16): a Shopify-style products table for the laptop. One row per design (sizes summed),
// filter tabs, search, sortable columns and bulk actions. Clicking a row opens it in the inventory.

let itv = { tab: 'all', q: '', sort: 'name', dir: 1, sel: new Set(), limit: 100 };

const itVendor = p => typeof vendorOf === 'function' ? vendorOf(p) : '';
const itReorder = p => typeof reorderOf === 'function' ? reorderOf(p) : null;

// Every design (or single item without sizes) with what's in it.
function itRows() {
  const m = new Map();
  for (const it of Object.values(items)) {
    const d = photoTarget(it), k = key(d);
    let o = m.get(k);
    if (!o) { o = { k, path: d, cat: d[0], its: [], qty: 0, away: 0 }; m.set(k, o); }
    o.its.push(it); o.qty += Math.max(0, it.qty); o.away += Math.max(0, awayQty(it.id));
  }
  for (const o of m.values()) {
    o.its.sort((a, b) => cmpName(last(a.path), last(b.path)));
    o.sized = o.its.some(it => it.path.length > o.path.length && isSize(last(it.path)));
    o.price = priceOf(o.its[0].path);
    o.deal = dealOf(o.path);
    o.loc = locOf(o.path);
    o.vendor = itVendor(o.path);
    o.retired = isRetired(o.path);
    o.count = needsCount(o.path) || o.its.some(it => needsCount(it.path));
    const rp = itReorder(o.path);
    o.low = o.qty > 0 && (rp != null ? o.qty <= rp : o.its.some(it => it.qty <= settings.low));
    o.status = o.retired && o.qty <= 0 ? 'old' : o.count ? 'count' : o.qty <= 0 ? 'out' : o.low ? 'low' : 'ok';
    o.name = typeof svName === 'function' ? svName(o.path) : last(o.path);
    o.hay = (o.path.join(' ') + ' ' + o.its.map(it => it.barcode || '').join(' ') + ' ' + o.vendor + ' ' + o.loc).toLowerCase();
  }
  return [...m.values()];
}
const IT_STATUS = { ok: ['Active', 'ok'], low: ['Low stock', 'warn'], out: ['Out of stock', 'bad'], count: ['Needs a count', 'warn'], old: ['Old design', 'muted'] };
const IT_SPECIAL = ['all', 'low', 'out', 'count', 'old'];

function itFiltered(all, tab = itv.tab, q = itv.q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = all.filter(o => {
    if (tab === 'old') { if (!o.retired) return false; }
    else if (o.status === 'old') return false;
    else if (tab === 'low' || tab === 'out' || tab === 'count') { if (o.status !== tab) return false; }
    else if (tab !== 'all' && o.cat !== tab) return false;
    return terms.every(t => o.hay.includes(t));
  });
  const by = {
    name: o => o.path.join(' ').toLowerCase(), status: o => ['out', 'low', 'count', 'ok', 'old'].indexOf(o.status),
    qty: o => o.qty, price: o => o.price == null ? -1 : o.price, loc: o => o.loc || '~', vendor: o => (o.vendor || '~').toLowerCase(),
  }[itv.sort];
  rows.sort((a, b) => { const x = by(a), y = by(b); return (x < y ? -1 : x > y ? 1 : cmpName(a.name, b.name)) * itv.dir; });
  return rows;
}

PAGES.items = g => {
  const all = itRows(), live = all.filter(o => o.status !== 'old');
  const pieces = live.reduce((s, o) => s + o.qty, 0);
  const cats = children([]).map(c => c.name).filter(n => !isRetired([n])).sort(cmpName);
  const tabs = [['all', 'All']].concat(cats.map(c => [c, c]), [['low', 'Low stock'], ['out', 'Out of stock'], ['count', 'Needs a count'], ['old', 'Old designs']]);
  g.innerHTML = pageHead('Items', all.length ? `${plural(live.length, 'product')}, ${plural(pieces, 'piece')} at the center` : 'Everything the store sells.',
    `<button class="btn" data-act="import">${ic('file')}Import</button><button class="btn" data-act="export">${ic('download')}Export</button><button class="btn primary" data-itadd>${ic('plus')}Add product</button>`) +
    (all.length ? `<section class="pcard ittable">
      <div class="ittabs" role="tablist">${tabs.map(([v, t]) => {
        const c = itFiltered(all, v, '').length;
        if (!c && v !== 'all' && v !== itv.tab) return '';
        return `<button role="tab" aria-selected="${itv.tab === v}" class="${itv.tab === v ? 'on' : ''}" data-ittab="${esc(v)}">${esc(t)}<span>${c}</span></button>`;
      }).join('')}</div>
      <div class="ittools"><label class="itsearch"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg><input id="itQ" type="search" placeholder="Search by name, barcode, vendor or spot" value="${esc(itv.q)}" autocomplete="off" aria-label="Search items"></label></div>
      <div id="itBody"></div></section>`
    : `<section class="pcard dempty">${picSvg('tag')}<h2>Add your first product</h2><p>Products show up here with their sizes, stock and price.</p>
        <div class="row gap"><button class="btn" data-act="loadPacc">Load PACC's inventory</button><button class="btn primary" data-itadd>${ic('plus')}Add product</button></div></section>`);
  if (all.length) itTable(all);
};

function itTable(all) {
  const box = $('#itBody'); if (!box) return;
  all = all || itRows();
  const rows = itFiltered(all), shown = rows.slice(0, itv.limit);
  for (const k of [...itv.sel]) if (!all.some(o => o.k === k)) itv.sel.delete(k);
  const selN = itv.sel.size, allOn = shown.length > 0 && shown.every(o => itv.sel.has(o.k));
  const th = (k, t, cls = '') => `<th class="${cls} ${itv.sort === k ? 'sorted' : ''}" aria-sort="${itv.sort === k ? (itv.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button data-itsort="${k}">${t}<i>${itv.sort === k ? (itv.dir > 0 ? '↑' : '↓') : ''}</i></button></th>`;
  box.innerHTML = (selN ? `<div class="itbulk"><b>${selN} selected</b><button class="btn small" data-itbulk="price">Set price</button><button class="btn small" data-itbulk="vendor">Set vendor</button><button class="btn small" data-itbulk="loc">Set location</button><button class="btn small" data-itbulk="tags">Print stickers</button><button class="linkbtn" data-itbulk="clear">Clear selection</button></div>` : '') +
    (rows.length ? `<table class="dtable">
      <thead><tr><th class="cb"><input type="checkbox" aria-label="Select all shown" data-itall ${allOn ? 'checked' : ''}></th>${th('name', 'Item')}${th('status', 'Status')}<th>Sizes</th>${th('qty', 'In stock', 'num')}${th('price', 'Price', 'num')}${th('loc', 'Location')}${th('vendor', 'Vendor')}</tr></thead>
      <tbody>${shown.map(o => {
        const [st, tone] = IT_STATUS[o.status];
        const sizes = o.sized ? o.its.map(it => `<span class="${it.qty > 0 ? '' : 'z'}" title="${esc(last(it.path))}: ${it.qty} at the center">${esc(last(it.path))}</span>`).join('') : '<span class="muted">One size</span>';
        return `<tr class="${itv.sel.has(o.k) ? 'sel' : ''}" data-itrow="${esc(o.k)}">
          <td class="cb"><input type="checkbox" aria-label="Select ${esc(o.name)}" data-itsel="${esc(o.k)}" ${itv.sel.has(o.k) ? 'checked' : ''}></td>
          <td><div class="itname"><span class="ithumb">${artInner(o.path, true)}</span><span><b>${esc(o.name)}</b><small>${esc(o.path.slice(0, -1).join(' / '))}</small></span></div></td>
          <td><span class="badge ${tone}">${st}</span></td>
          <td class="itsizes">${sizes}</td>
          <td class="num"><b>${o.qty}</b>${o.away ? `<small>+${o.away} at events</small>` : ''}</td>
          <td class="num">${o.price != null ? esc(money(o.price)) : '<span class="muted">No price</span>'}${o.deal ? `<small>${o.deal.d.n} for ${esc(money(o.deal.d.price))}</small>` : ''}</td>
          <td>${o.loc ? `<span class="locpill">${esc(o.loc)}</span>` : '<span class="muted">None</span>'}</td>
          <td>${o.vendor ? esc(o.vendor) : '<span class="muted">None</span>'}</td></tr>`;
      }).join('')}</tbody></table>
      <div class="itfoot"><span>Showing ${shown.length} of ${plural(rows.length, 'product')}</span>${rows.length > shown.length ? `<button class="btn small" data-itmore>Show ${Math.min(100, rows.length - shown.length)} more</button>` : ''}</div>`
    : `<div class="dempty small"><p>No items match${itv.q ? ` “${esc(itv.q)}”` : ' this filter'}.</p><button class="btn small" data-itclear>Clear search and filters</button></div>`);
}

// Bulk actions on the selected designs.
function itBulk(kind) {
  const sel = itRows().filter(o => itv.sel.has(o.k)); if (!sel.length) return;
  const names = sel.length === 1 ? esc(sel[0].name) : `${sel.length} products`;
  if (kind === 'tags') {
    const pieces = sel.reduce((s, o) => s + o.its.reduce((a, it) => a + Math.max(0, it.qty), 0), 0), sizes = sel.reduce((s, o) => s + o.its.length, 0);
    openModal(() => {
      $('#sheet').innerHTML = head('Print stickers', names) + `<p>How many stickers should go in the print list?</p>
      <div class="menu"><button class="btn wide" id="tgPieces">One for every piece in stock (${pieces})</button><button class="btn wide" id="tgSizes">One for each size (${sizes})</button></div>
      <p class="muted small">Books and other things with a maker's barcode are skipped.</p>`;
    }, null, false);
    $('#sheet').onclick = e => {
      const per = e.target.closest('#tgPieces') ? 'p' : e.target.closest('#tgSizes') ? 's' : ''; if (!per) return;
      for (const o of sel) for (const it of o.its) queueTags(it.id, per === 'p' ? Math.max(0, it.qty) : 1);
      commit(); closeModal(); toast('Added to Print stickers'); itv.sel.clear(); render();
    };
    return;
  }
  const cfg = {
    price: { title: 'Set price', label: 'Price for every size', ph: '20', input: 'decimal', save: v => { const p = parseFloat(v.replace(/[^\d.]/g, '')); if (isNaN(p)) return null; sel.forEach(o => push({ type: 'attr', path: o.path, price: p })); return `Price set to ${money(p)}`; } },
    vendor: { title: 'Set vendor', label: 'Vendor', ph: 'Vendor name', save: v => { sel.forEach(o => push({ type: 'attr', path: o.path, vendor: v.trim() })); return v.trim() ? `Vendor set to ${v.trim()}` : 'Vendor removed'; } },
    loc: { title: 'Set location', label: 'Shelf spot, like 3A', ph: '3A', save: v => { sel.forEach(o => push({ type: 'attr', path: o.path, loc: v.trim() })); return v.trim() ? `Location set to ${v.trim().toUpperCase()}` : 'Location removed'; } },
  }[kind];
  let vendors = []; try { vendors = JSON.parse(appSettings.vendors || '[]').map(v => v.name).filter(Boolean); } catch (e) { }
  openModal(() => {
    $('#sheet').innerHTML = head(cfg.title, names) + `<label for="itIn">${cfg.label}</label>
      <input id="itIn" ${cfg.input ? `inputmode="${cfg.input}"` : ''} placeholder="${cfg.ph}" autocomplete="off" ${kind === 'vendor' && vendors.length ? 'list="itVendors"' : ''}>
      ${kind === 'vendor' && vendors.length ? `<datalist id="itVendors">${vendors.map(v => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}
      <p class="muted small">${kind === 'price' ? 'Goes on the design, so every size uses it.' : 'Leave it empty to remove it.'}</p>
      <div class="row gap"><button class="btn" data-close>Cancel</button><button class="btn primary grow" id="itSave">Save for ${names}</button></div>`;
    setTimeout(() => $('#itIn') && $('#itIn').focus(), 40);
  }, null, false);
  const go = () => { const msg = cfg.save($('#itIn').value); if (!msg) { toast('Type a price, like 20 or 12.50'); return; } commit(); closeModal(); toast(msg); itv.sel.clear(); render(); };
  $('#sheet').onclick = e => { if (e.target.closest('#itSave')) go(); };
  $('#sheet').onkeydown = e => { if (e.key === 'Enter') go(); };
}

document.addEventListener('click', e => {
  if (view !== 'items' || e.target.closest('#sheet')) return;
  const t = e.target.closest('[data-ittab],[data-itsort],[data-itsel],[data-itall],[data-itrow],[data-itmore],[data-itclear],[data-itbulk],[data-itadd]');
  if (!t) return;
  const d = t.dataset;
  if (d.itsel != null) { if (t.checked) itv.sel.add(d.itsel); else itv.sel.delete(d.itsel); itTable(); return; }
  if (d.itall != null) { itFiltered(itRows()).slice(0, itv.limit).forEach(o => t.checked ? itv.sel.add(o.k) : itv.sel.delete(o.k)); itTable(); return; }
  e.stopPropagation();
  if (d.ittab != null) { itv.tab = d.ittab; itv.limit = 100; itv.sel.clear(); PAGES.items($('#grid')); return; }
  if (d.itsort) { if (itv.sort === d.itsort) itv.dir = -itv.dir; else { itv.sort = d.itsort; itv.dir = d.itsort === 'qty' || d.itsort === 'price' ? -1 : 1; } itTable(); return; }
  if (d.itmore != null) { itv.limit += 100; itTable(); return; }
  if (d.itclear != null) { itv.q = ''; itv.tab = 'all'; PAGES.items($('#grid')); return; }
  if (d.itbulk) { if (d.itbulk === 'clear') { itv.sel.clear(); itTable(); } else itBulk(d.itbulk); return; }
  if (d.itadd != null) { itAddProduct(IT_SPECIAL.includes(itv.tab) ? '' : itv.tab); return; }
  if (d.itrow != null) { view = 'browse'; navigate(d.itrow.split(SEP)); }
}, true);
document.addEventListener('input', e => { if (e.target.id === 'itQ' && view === 'items') { itv.q = e.target.value; itv.limit = 100; itTable(); } });

// "Add product": the size/color picker in the first folder that uses sizes (or the old dialog for things without sizes, like books).
function itAddProduct(cat) {
  const start = cat ? [cat] : [];
  const q = [start];
  while (q.length) {
    const p = q.shift();
    if (p.length && usesSizes(p) && !isDesignPath(p) && !isRetired(p)) { view = 'browse'; navigate(p); if (typeof openAddDesign === 'function' && openAddDesign({ where: p }) !== false) return; openAdd({}); return; }
    if (q.length > 200) break;
    for (const c of children(p)) if (!c.leaf || c.sub) q.push(p.concat(c.name));
  }
  view = 'browse'; navigate(start); openAdd({});
}
ACT.pItems = () => openPage('items');
