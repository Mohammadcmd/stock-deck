'use strict';
/* Stock Deck register (3.15): a Square-style selling screen for tablets.
   Left: category chips and a grid of everything for sale (photo or drawn picture, price, how many left).
   Tap a design with sizes and a size sheet pops up; tap anything else and it goes straight into the sale.
   Right: the running sale with − / +, Swap or return, Custom amount, and a big Charge button that opens
   the same checkout as before (discount, donation, cash or card).
   The laptop chooses the screen: appSettings.sell_screen = 'register' (default) or 'guided'
   (the older one-question-at-a-time flow). */

const sellScreen = () => (appSettings.sell_screen === 'guided' || appSettings.sell_screen === 'register' ? appSettings.sell_screen : 'simple'); // 3.17: the start screen is the default
// On for volunteers whenever they're selling, and for leaders at an event or with Sell turned on.
// Packing (stage.js) and receiving/counting sessions win, because `sess` is set then.
const registerOn = () => !DESK && !sess && view === 'browse' && !query.trim() && sellScreen() === 'register' &&
  (!isLeader() || atEvent() || (typeof centerSell !== 'undefined' && centerSell));

let rgCat = 'all', rgLast = null, rgLastN = 0;
let rgTab = null;           // 'fav' | 'lib' | 'key' (Square: Favorites, Library, Keypad)
let rgTabPicked = false;    // once someone taps a tab, stop choosing for them
let rgRepAsked = false;     // ask the laptop once for sales history, so Favorites can show best sellers
let rgKey = { s: '', note: '' };

// Everything that can be sold here, grouped into designs (sizes of one shirt together).
function rgDesigns() {
  const m = new Map();
  for (const it of Object.values(items)) {
    if (shelved(it)) continue;
    const left = stockHere(it.id);
    if (atEvent() && left <= 0 && !returning) continue; // at an event: only what's in the box
    const d = photoTarget(it), k = key(d);
    if (!m.has(k)) m.set(k, { path: d, its: [] });
    m.get(k).its.push(it);
  }
  return [...m.values()];
}
const rgLeft = it => stockHere(it.id) + backQty(it.id) - cartQty(it.id);
const rgDLeft = d => d.its.reduce((s, it) => s + Math.max(0, rgLeft(it)), 0);

// Favorites: the 12 best sellers from the sales history; with no history yet, the 12 with the most stock.
function rgFavs(all) {
  const sold = {};
  if (typeof report !== 'undefined' && report && report.log) for (const row of report.log) { const it = items[row[1]]; if (it) { const k = key(photoTarget(it)); sold[k] = (sold[k] || 0) + row[2]; } }
  const fromSales = Object.keys(sold).length > 0;
  const avail = all.filter(d => returning || rgDLeft(d) > 0);
  const list = avail.slice().sort((a, b) => (sold[key(b.path)] || 0) - (sold[key(a.path)] || 0) || rgDLeft(b) - rgDLeft(a) || cmpName(last(a.path), last(b.path))).slice(0, 12);
  return { list, fromSales };
}

function renderRegister(g) {
  g.className = 'register';
  if (!rgRepAsked && typeof getReport === 'function' && apiUrl('api/report')) { rgRepAsked = true; getReport().then(() => { if (registerOn()) render(); }).catch(() => { }); }
  const all = rgDesigns();
  const fav = rgFavs(all);
  if (!rgTabPicked) rgTab = fav.fromSales ? 'fav' : 'lib'; // best sellers first, once the history has arrived
  const cats = [...new Set(all.map(d => d.path[0]))].sort(cmpName);
  if (rgCat !== 'all' && !cats.includes(rgCat)) rgCat = 'all';
  const tile = d => {
    const sized = d.its.length > 1 || isSize(last(d.its[0].path));
    const left = rgDLeft(d);
    const pr = priceOf(d.its[0].path), dl = dealOf(d.its[0].path);
    const off = left <= 0 && !returning;
    const stock = off ? 'Sold out' : `${left} left`;
    return `<button class="rgtile ${off ? 'off' : ''}" ${off ? 'disabled' : ''} ${sized ? `data-rgsize="${esc(key(d.path))}"` : `data-rgadd="${d.its[0].id}"`} aria-label="${esc(last(d.path))}${pr != null ? ', ' + money(pr) : ''}, ${stock}">
      <span class="rgart">${artInner(d.path, sized)}${dl ? `<span class="rgdeal">${dl.d.n} for ${money(dl.d.price)}</span>` : ''}</span>
      <span class="rgtxt"><b>${esc(last(d.path))}</b>${d.path.length >= 3 ? `<small class="rgfold">${esc(d.path[d.path.length - 2])}</small>` : ''}<span class="rgmeta"><em>${pr != null ? money(pr) : 'No price'}</em><small class="${off ? 'out' : left <= 2 ? 'low' : ''}">${stock}</small></span></span>
    </button>`;
  };
  const sortD = ds => ds.sort((a, b) => (rgDLeft(a) > 0 ? 0 : 1) - (rgDLeft(b) > 0 ? 0 : 1) || cmpName(last(a.path), last(b.path)));
  let body;
  if (rgTab === 'key') body = rgKeypad();
  else if (rgTab === 'fav') {
    body = fav.list.length ? `<p class="rgnote">${fav.fromSales ? 'Your 12 best sellers.' : 'Most stocked items. Best sellers show here once there are sales.'}</p><div class="rggrid">${fav.list.map(tile).join('')}</div>`
      : `<div class="rgblank"><b>${atEvent() ? 'Nothing in the box yet' : 'Nothing to sell yet'}</b><span>${atEvent() ? 'Use Pack more at the top to add things.' : 'Add stock on the laptop.'}</span></div>`;
  } else {
    const shown = all.filter(d => rgCat === 'all' || d.path[0] === rgCat);
    const groups = new Map();
    for (const d of shown) {
      const h = rgCat === 'all' ? d.path[0] : (d.path.length > 2 ? d.path.slice(1, -1).join(' / ') : '');
      if (!groups.has(h)) groups.set(h, []);
      groups.get(h).push(d);
    }
    const heads = [...groups.keys()].sort(cmpName);
    body = `<div class="rgchips" role="tablist" aria-label="Categories">
        <button class="rgchip ${rgCat === 'all' ? 'on' : ''}" data-rgcat="all">All items</button>
        ${cats.map(c => `<button class="rgchip ${rgCat === c ? 'on' : ''}" data-rgcat="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
      ${shown.length ? heads.map(h => `${h ? `<h2 class="rghead">${esc(h)}</h2>` : ''}<div class="rggrid">${sortD(groups.get(h)).map(tile).join('')}</div>`).join('')
        : `<div class="rgblank"><b>${atEvent() ? 'Nothing in the box yet' : 'Nothing to sell yet'}</b><span>${atEvent() ? 'Use Pack more at the top to add things.' : 'Add stock on the laptop.'}</span></div>`}`;
  }
  g.innerHTML = `<div class="rg">
    <section class="rgleft">
      <div class="rgtabs" role="tablist">
        ${[['fav', 'Favorites'], ['lib', 'Library'], ['key', 'Keypad']].map(([k, t]) => `<button role="tab" aria-selected="${rgTab === k}" class="rgtab ${rgTab === k ? 'on' : ''}" data-rgtab="${k}">${t}</button>`).join('')}
      </div>
      ${returning ? `<div class="rgret">${ic('back')}<span><b>Return or swap.</b> Tap the item they are bringing back.</span><button class="btn small" data-rgret>Cancel</button></div>` : ''}
      <div class="rgbody" data-tab="${rgTab}">${body}</div>
    </section>
    ${rgSalePanel()}
  </div>`;
  if (rgLast) {
    const ln = g.querySelector(`[data-rl="${rgLast}"]`); if (ln) { ln.classList.add('pulse'); ln.scrollIntoView && ln.scrollIntoView({ block: 'nearest' }); }
    rgLast = null;
  }
}

// The Keypad tab: ring up an amount for something without a tag.
function rgKeypad() {
  const v = rgKeyVal();
  return `<div class="rgkp">
    <div class="rgamt ${rgKey.s ? '' : 'empty'}" aria-live="polite">$${esc(rgKey.s ? (rgKey.s.includes('.') ? rgKey.s.split('.')[0] + '.' + (rgKey.s.split('.')[1] + '00').slice(0, 2) : rgKey.s) : '0.00')}</div>
    <input class="rgknote" id="rgWhat" value="${esc(rgKey.note)}" placeholder="Add a note (optional), e.g. Raffle ticket" maxlength="40" autocomplete="off">
    <div class="rgpad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map(k => `<button data-rgk="${k}" aria-label="${k === 'del' ? 'Delete' : k}">${k === 'del' ? ic('arrowLeft') : k}</button>`).join('')}</div>
    <button class="rgaddamt" id="rgAddAmt" ${v > 0 ? '' : 'disabled'}>${v > 0 ? `Add ${money(v)} to sale` : 'Type an amount'}</button>
  </div>`;
}
const rgKeyVal = () => { const v = parseFloat(rgKey.s); return isNaN(v) ? 0 : Math.round(v * 100) / 100; };
function rgKeyPress(c) {
  let s = rgKey.s;
  if (c === 'del') s = s.slice(0, -1);
  else if (c === '.') { if (!s.includes('.')) s = (s || '0') + '.'; }
  else if (!(s.includes('.') && s.split('.')[1].length >= 2) && s.replace('.', '').length < 6) s = s === '0' ? c : s + c;
  rgKey.s = s;
  const box = document.querySelector('.rgkp');
  if (box) { const keep = rgKey.note; box.outerHTML = rgKeypad(); rgKey.note = keep; }
}
function rgAddKeyed() {
  const v = rgKeyVal(); if (!(v > 0)) return;
  cart.push({ id: 'custom', n: 1, price: v, name: (rgKey.note || '').trim() || 'Custom amount' });
  rgKey = { s: '', note: '' }; saveCart(); rgLast = 'c' + (cart.length - 1); render();
  toast(`Added ${money(v)} to the sale`);
}

function rgSalePanel() {
  const lines = cartLines(null), total = sumOf(lines);
  const pcs = lines.filter(l => !l.ret).reduce((s, l) => s + l.n, 0), back = lines.some(l => l.ret);
  const noPrice = lines.filter(l => l.price == null).length;
  const sub = r2(lines.reduce((s, l) => s + (l.list != null ? l.list : 0) * l.n * (l.ret ? -1 : 1), 0));
  const saved = r2(sub - total);
  const charge = !lines.length ? 'Charge' : total < 0 ? `Give back ${money(-total)}` : total === 0 ? 'Finish swap' : `Charge ${money(total)}`;
  return `<aside class="rgsale" aria-label="Current sale">
    <div class="rgshead"><h2>Current sale${pcs ? ` <span class="rgcount">${pcs}</span>` : ''}</h2>${lines.length ? '<button class="rglink" data-rgclear>Clear</button>' : ''}</div>
    <div class="rglines">${lines.map(l => `<button class="rgline ${l.ret ? 'ret' : ''}" data-rl="${esc(l.custom ? 'c' + l.i : l.id)}" data-rgline="${l.i}" aria-label="${esc(l.name)}, ${l.n}. Tap to change">
        <span class="rgthumb">${l.custom ? picSvg('tag', 'rgkey') : artInner(l.it.path, false)}</span>
        <span class="rgname"><b>${esc(l.name)}${l.n > 1 ? ` <i>× ${l.n}</i>` : ''}</b><small>${l.ret ? 'Coming back' : l.price == null ? '<i class="down">No price</i>' : l.deal ? `Deal: ${esc(l.deal)}` : l.n > 1 ? money(l.price) + ' each' : l.custom ? 'Keypad' : ''}</small></span>
        <span class="rgsum">${l.price == null ? '' : (l.ret ? '−' : '') + money(Math.abs(l.sum))}</span>
      </button>`).join('') || `<div class="rgempty">${picSvg('bag', 'rgemptyic')}<b>No items yet</b><span>Tap an item to add it to the sale.</span></div>`}</div>
    <div class="rgtools">
      <button class="rgtool ${returning ? 'on' : ''}" data-rgswap>${ic('back')}${returning ? 'Cancel return' : 'Return or swap'}</button>
      ${lines.length ? '' : `<button class="rgtool" data-rgdon>${ic('sell')}Donation only</button>`}
    </div>
    ${noPrice ? `<p class="rgwarn">${plural(noPrice, 'item')} without a price ${noPrice === 1 ? 'counts' : 'count'} as $0. Ask a leader.</p>` : ''}
    <div class="rgtotals">
      ${saved > 0.004 ? `<div><span>Subtotal</span><span>${money(sub)}</span></div><div class="rgsaved"><span>Deals</span><span>−${money(saved)}</span></div>` : ''}
      <div class="rgtotal"><span>${back && total < 0 ? 'They get back' : back && total === 0 ? 'Even swap' : 'Total'}</span><b>${money(Math.abs(total)) || '$0'}</b></div>
    </div>
    <button class="rgcharge" data-rgcharge ${lines.length ? '' : 'disabled'}>${esc(charge)}</button>
  </aside>`;
}

// Something landed in the sale: remember it so the line highlights.
let rgFrom = null; // pos.js passes the tapped tile; kept for compatibility
function rgAdded(id) { rgLast = id; render(); }

// ---------- tap a line: change how many, or remove it ----------
function rgEditLine(i) {
  const l0 = cart[i]; if (!l0) return;
  const draw = () => {
    const l = cart[i]; if (!l) { closeModal(); return; }
    const ln = cartLines(null).find(x => x.i === i);
    $('#sheet').innerHTML = head(ln ? ln.name : 'Item', ln && ln.price != null ? `${money(ln.price)} each` : '') + `
      <div class="rgstep"><button data-rgq="-1" aria-label="One less">−</button><b>${l.n}</b><button data-rgq="1" aria-label="One more">+</button></div>
      <div class="row gap"><button class="btn danger" id="rgRemove">Remove</button><button class="btn primary grow" data-close>Done</button></div>`;
  };
  openModal(draw, null, false);
  $('#sheet').classList.add('rgsheet');
  $('#modal')._onClose = () => { $('#sheet').classList.remove('rgsheet'); render(); };
  $('#sheet').onclick = e => {
    const l = cart[i]; if (!l) return;
    const q = e.target.closest('[data-rgq]');
    if (q) {
      const d = +q.dataset.rgq;
      if (d > 0 && !l.ret && l.id !== 'custom' && rgLeft(items[l.id] || { id: l.id }) <= 0) { toast('No more of those here'); vibrate([50, 50, 50]); return; }
      l.n += d; if (l.n <= 0) { cart.splice(i, 1); saveCart(); closeModal(); return; }
      saveCart(); draw(); return;
    }
    if (e.target.closest('#rgRemove')) { cart.splice(i, 1); saveCart(); closeModal(); }
  };
}

// ---------- size sheet ----------
function rgOpenSizes(k, fromEl) {
  const its = itemsUnder(k.split(SEP)).filter(it => !shelved(it)).sort((a, b) => cmpName(last(a.path), last(b.path)));
  if (!its.length) return;
  const dpath = photoTarget(its[0]), pr = priceOf(its[0].path);
  openModal(() => {
    $('#sheet').innerHTML = head(last(dpath), (pr != null ? money(pr) : 'No price') + (returning ? '. Which size is coming back?' : '. Choose a size.')) + `
      <div class="rgsizes">${its.map(it => {
        const left = rgLeft(it), off = left <= 0 && !returning;
        return `<button class="rgsz ${off ? 'off' : ''}" data-rgpick="${it.id}" ${off ? 'disabled' : ''}><b>${esc(last(it.path))}</b><small class="${off ? 'out' : left <= 2 ? 'low' : ''}">${off ? 'Sold out' : `${left} left`}</small></button>`;
      }).join('')}</div>`;
    $('#sheet').classList.add('rgsheet');
  }, () => $('#sheet').classList.remove('rgsheet'), true);
  $('#sheet').onclick = e => {
    const b = e.target.closest('[data-rgpick]'); if (!b || b.disabled) return;
    closeModal();
    addToCart(b.dataset.rgpick);
  };
}
// kept for older callers
function rgOpenCustom() { rgTab = 'key'; rgTabPicked = true; render(); }

// ---------- taps ----------
document.addEventListener('click', e => {
  if (!registerOn() || e.target.closest('#sheet')) return;
  const t = e.target.closest('[data-rgtab],[data-rgcat],[data-rgadd],[data-rgsize],[data-rgline],[data-rgswap],[data-rgret],[data-rgcustom],[data-rgdon],[data-rgcharge],[data-rgclear],[data-rgk],#rgAddAmt');
  if (!t) return;
  e.stopPropagation();
  const d = t.dataset;
  if (d.rgtab) { rgTab = d.rgtab; rgTabPicked = true; render(); $('#main').scrollTop = 0; return; }
  if (d.rgk) { rgKeyPress(d.rgk); return; }
  if (t.id === 'rgAddAmt') { rgAddKeyed(); return; }
  if (d.rgcat) { rgCat = d.rgcat; render(); $('#main').scrollTop = 0; return; }
  if (d.rgadd) { addToCart(d.rgadd); return; }
  if (d.rgsize) { rgOpenSizes(d.rgsize, t); return; }
  if (d.rgline != null) { rgEditLine(+d.rgline); return; }
  if ('rgswap' in d || 'rgret' in d) { returning = 'rgret' in d ? false : !returning; if (returning && rgTab === 'key') { rgTab = 'lib'; rgTabPicked = true; } render(); if (returning) toast('Tap the item they are bringing back'); return; }
  if ('rgcustom' in d) { rgOpenCustom(); return; }
  if ('rgdon' in d) { openCheckout({ donationOnly: true }); return; }
  if ('rgcharge' in d) { if (cart.length) openCheckout(); return; }
  if ('rgclear' in d) askYesNo('Clear this sale?', 'Everything in the current sale is removed. Nothing has been charged.', 'Clear sale', () => { cart = []; returning = false; saveCart(); render(); });
}, true);
document.addEventListener('input', e => { if (e.target.id === 'rgWhat' && registerOn()) rgKey.note = e.target.value; });
document.addEventListener('keydown', e => {
  if (!registerOn() || rgTab !== 'key' || !$('#modal').hidden) return;
  if (e.target.id === 'rgWhat') { if (e.key === 'Enter') rgAddKeyed(); return; }
  if (/^[0-9.]$/.test(e.key)) { rgKeyPress(e.key); e.preventDefault(); }
  else if (e.key === 'Backspace') { rgKeyPress('del'); e.preventDefault(); }
  else if (e.key === 'Enter') rgAddKeyed();
});

// ---------- receipts ----------
// Plain text, so a phone camera shows it straight from the QR code with no internet.
function receiptText(r) {
  const L = [];
  const amt = v => (v < 0 ? '-' : '') + '$' + Math.abs(v).toFixed(2);
  L.push('PACC Store');
  L.push(new Date(r.t * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }));
  if (r.event) L.push(r.event);
  L.push('------------------------------');
  for (const l of r.lines || []) {
    L.push(`${l.n} x ${l.name}  ${l.price != null ? amt(l.price * l.n) : ''}`.trim());
    if (l.list != null && l.price != null && l.list !== l.price) L.push(`   was ${amt(l.list * l.n)}`);
  }
  for (const l of r.returns || []) L.push(`Returned ${l.n} x ${l.name}  ${l.price != null ? amt(-l.price * l.n) : ''}`.trim());
  if (r.discount) L.push(`Discount: ${r.discount}${r.discount_pct ? ' ' + r.discount_pct + '% off' : ''}`);
  if (r.donation) L.push(`Donation  ${amt(r.donation)}`);
  L.push('------------------------------');
  L.push(`${r.total < 0 ? 'GIVEN BACK' : 'TOTAL'}  ${amt(Math.abs(r.total || 0))}`);
  const pay = r.pay === 'cash' ? (r.total < 0 ? 'Cash' : `Cash (gave ${amt(r.given || 0)}, change ${amt(r.change || 0)})`) : r.pay === 'card' ? 'Card' : r.pay === 'none' ? 'Even swap' : '';
  if (pay) L.push(`Paid: ${pay}`);
  L.push('');
  L.push(appSettings.receipt_note || 'Thank you for supporting PACC.');
  if (r.id) L.push(`Receipt ${r.id}`);
  return L.join('\n');
}
function receiptQR(text) {
  const keep = qrcode.stringToBytes;
  try {
    // UTF-8, so names in any language come out right on the phone
    qrcode.stringToBytes = s => { const u = unescape(encodeURIComponent(s)), b = []; for (let i = 0; i < u.length; i++) b.push(u.charCodeAt(i) & 0xff); return b; };
    let t = text;
    for (let tries = 0; tries < 6; tries++) {
      try { const q = qrcode(0, 'L'); q.addData(t); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
      catch (err) { const ls = t.split('\n'); if (ls.length < 8) break; ls.splice(4, Math.ceil((ls.length - 8) / 2), '...'); t = ls.join('\n'); } // too long: drop middle lines
    }
  } catch (e) { } finally { qrcode.stringToBytes = keep; }
  return '';
}
// Shown on the tablet right after a sale is saved. Optional: one tap on Done and it's gone.
function offerReceipt(r) {
  const text = receiptText(r), qr = receiptQR(text);
  const title = r.total < 0 ? 'Refund complete' : r.total === 0 ? 'Swap complete' : (r.lines || []).length ? 'Sale complete' : 'Donation received';
  openModal(() => {
    $('#sheet').innerHTML = `<div class="rcdone"><span class="rctick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
        <div><h2>${esc(title)}</h2><p>${r.total ? `${money(Math.abs(r.total))} ${r.pay === 'cash' ? 'cash' : r.pay === 'card' ? 'card' : ''}` : ''}</p></div></div>
      ${r.change ? `<div class="rcchange"><span>Change due</span><b>${money(r.change)}</b></div>` : ''}
      ${qr ? `<div class="rcqrbox"><div class="rcqr">${qr}</div><p class="rcsay"><b>Receipt</b>Customer scans this code with their phone camera. No internet needed.</p></div>` : ''}
      <button class="btn primary wide rcok" data-close>New sale</button>`;
  }, null, false);
  $('#sheet').classList.add('rcsheet');
  $('#modal')._onClose = () => $('#sheet').classList.remove('rcsheet');
}

// The laptop's printable copy, from a saved transaction (Transactions page).
function printReceipt(tx) {
  const r = Object.assign({}, tx, { id: tx.id });
  const rows = (r.lines || []).map(l => `<tr><td>${l.n} × ${esc(l.name)}${l.list != null && l.price != null && l.list !== l.price ? `<div class="rcwas">was ${money(l.list * l.n)}</div>` : ''}</td><td>${l.price != null ? money(l.price * l.n) : ''}</td></tr>`).join('') +
    (r.returns || []).map(l => `<tr><td>Returned ${l.n} × ${esc(l.name)}</td><td>${l.price != null ? '−' + money(l.price * l.n) : ''}</td></tr>`).join('');
  openModal(() => {
    $('#sheet').innerHTML = head('Receipt') + `<div class="rcprint" id="rcPrint">
        <h3>PACC Store</h3>
        <p>${esc(new Date(r.t * 1000).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }))}${r.event ? `<br>${esc(r.event)}` : ''}</p>
        <table>${rows}
          ${r.discount ? `<tr class="rcsub"><td>Discount: ${esc(r.discount)}${r.discount_pct ? ` ${r.discount_pct}% off` : ''}</td><td></td></tr>` : ''}
          ${r.donation ? `<tr><td>Donation</td><td>${money(r.donation)}</td></tr>` : ''}
          <tr class="rctot"><td>${r.total < 0 ? 'Given back' : 'Total'}</td><td>${money(Math.abs(r.total)) || '$0'}</td></tr>
        </table>
        <p>${r.pay === 'cash' ? (r.total < 0 ? 'Paid back in cash' : `Cash: gave ${money(r.given) || '$0'}, change ${money(r.change) || '$0'}`) : r.pay === 'card' ? 'Paid by card' : r.pay === 'none' ? 'Even swap' : ''}</p>
        <p class="rcnote">${esc(appSettings.receipt_note || 'Thank you for supporting PACC.')}</p>
        <p class="rcid">Receipt ${esc(r.id || '')}</p>
      </div>
      <div class="row gap"><button class="btn" data-close>Close</button><button class="btn primary grow" id="rcPrintBtn">${ic('file')}Print</button></div>`;
  }, null, false);
  $('#sheet').onclick = e => { if (e.target.closest('#rcPrintBtn')) { document.body.classList.add('printing-receipt'); try { window.print(); } finally { setTimeout(() => document.body.classList.remove('printing-receipt'), 500); } } };
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rcprint]'); if (!b || !report) return;
  const tx = (report.transactions || []).find(t => t.id === b.dataset.rcprint); if (tx) printReceipt(tx);
});

// ---------- laptop: which screen the tablets sell with, and the receipt message ----------
ACT.sellSettings = () => {
  let pick = sellScreen(), note = appSettings.receipt_note || '';
  const draw = () => {
    $('#sheet').innerHTML = head('Tablet sell screen and receipts') + `
      <p class="q">What should the tablets show when selling?</p>
      <div class="rgpick">
        <button class="rgopt ${pick === 'simple' ? 'on' : ''}" data-ss="simple"><b>Start screen (simplest)</b><span>Four big buttons: Event, Inventory, Store, Returns. Category buttons, then a cart with Checkout.</span></button>
        <button class="rgopt ${pick === 'register' ? 'on' : ''}" data-ss="register"><b>Register</b><span>Items on the left, the current sale on the right, with Favorites, Library and Keypad tabs.</span></button>
        <button class="rgopt ${pick === 'guided' ? 'on' : ''}" data-ss="guided"><b>One question at a time</b><span>"What are they buying?", then "Which one?", then "Which size?".</span></button>
      </div>
      <label class="rgwhat">Message at the bottom of receipts<input id="rcNote" value="${esc(note)}" placeholder="Thank you for supporting PACC." maxlength="120"></label>
      <div class="row gap"><button class="btn" data-close>Cancel</button><button class="btn primary grow" id="ssSave">Save</button></div>`;
  };
  openModal(draw, null, false);
  $('#sheet').oninput = e => { if (e.target.id === 'rcNote') note = e.target.value; };
  $('#sheet').onclick = e => {
    const o = e.target.closest('[data-ss]'); if (o) { pick = o.dataset.ss; draw(); return; }
    if (e.target.closest('#ssSave')) {
      if (pick !== sellScreen()) push({ type: 'setting', key: 'sell_screen', value: pick === 'register' ? '' : pick });
      if (note.trim() !== (appSettings.receipt_note || '')) push({ type: 'setting', key: 'receipt_note', value: note.trim() });
      commit(); closeModal(); toast('Saved. Tablets switch the next time they sync.');
    }
  };
};
