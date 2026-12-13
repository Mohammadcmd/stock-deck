'use strict';
/* Stock Deck register (3.15): a Square-style selling screen for tablets.
   Left: category chips and a grid of everything for sale (photo or drawn picture, price, how many left).
   Tap a design with sizes and a size sheet pops up; tap anything else and it goes straight into the sale.
   Right: the running sale with − / +, Swap or return, Custom amount, and a big Charge button that opens
   the same checkout as before (discount, donation, cash or card).
   The laptop chooses the screen: appSettings.sell_screen = 'register' (default) or 'guided'
   (the older one-question-at-a-time flow). */

const sellScreen = () => (appSettings.sell_screen === 'guided' ? 'guided' : 'register');
// On for volunteers whenever they're selling, and for leaders at an event or with Sell turned on.
// Packing (stage.js) and receiving/counting sessions win, because `sess` is set then.
const registerOn = () => !DESK && !sess && view === 'browse' && !query.trim() && sellScreen() === 'register' &&
  (!isLeader() || atEvent() || (typeof centerSell !== 'undefined' && centerSell));

let rgCat = 'all', rgLast = null, rgLastN = 0;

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

function renderRegister(g) {
  g.className = 'register';
  const all = rgDesigns();
  const cats = [...new Set(all.map(d => d.path[0]))].sort(cmpName);
  if (rgCat !== 'all' && !cats.includes(rgCat)) rgCat = 'all';
  const shown = all.filter(d => rgCat === 'all' || d.path[0] === rgCat);
  // headings: the category in "All", the folder inside it otherwise
  const groups = new Map();
  for (const d of shown) {
    const h = rgCat === 'all' ? d.path[0] : (d.path.length > 2 ? d.path.slice(1, -1).join(' / ') : '');
    if (!groups.has(h)) groups.set(h, []);
    groups.get(h).push(d);
  }
  const heads = [...groups.keys()].sort(cmpName);
  const tile = d => {
    const sized = d.its.length > 1 || isSize(last(d.its[0].path));
    const left = d.its.reduce((s, it) => s + Math.max(0, rgLeft(it)), 0);
    const pr = priceOf(d.its[0].path), dl = dealOf(d.its[0].path);
    const off = left <= 0 && !returning;
    return `<button class="rgtile ${off ? 'off' : ''}" ${sized ? `data-rgsize="${esc(key(d.path))}"` : `data-rgadd="${d.its[0].id}"`} aria-label="${esc(last(d.path))}${pr != null ? ', ' + money(pr) : ''}">
      <span class="rgart">${artInner(d.path, sized)}${dl ? `<span class="rgdeal">${dl.d.n} for ${money(dl.d.price)}</span>` : ''}</span>
      <span class="rgtxt"><b>${esc(last(d.path))}</b><span><em>${pr != null ? money(pr) : 'No price'}</em><small>${off ? 'None left' : `${left} left`}${sized ? ` · ${d.its.length} sizes` : ''}</small></span></span>
    </button>`;
  };
  const sortD = ds => ds.sort((a, b) => {
    const la = a.its.some(it => rgLeft(it) > 0) ? 0 : 1, lb = b.its.some(it => rgLeft(it) > 0) ? 0 : 1;
    return la - lb || cmpName(last(a.path), last(b.path)); // sold out last
  });
  g.innerHTML = `<div class="rg">
    <section class="rgleft">
      <div class="rgchips">
        <button class="rgchip ${rgCat === 'all' ? 'on' : ''}" data-rgcat="all">${picSvg('shelf', 'rgci')}Everything</button>
        ${cats.map(c => `<button class="rgchip ${rgCat === c ? 'on' : ''}" data-rgcat="${esc(c)}">${picSvg(picFor([c]), 'rgci')}${esc(c)}</button>`).join('')}
      </div>
      ${returning ? `<div class="rgret">${ic('back')}<span><b>Swap or return:</b> tap the thing they're bringing back.</span><button class="rgretx" data-rgret>Cancel</button></div>` : ''}
      ${shown.length ? heads.map(h => `${h ? `<h2 class="rghead">${esc(h)}</h2>` : ''}<div class="rggrid">${sortD(groups.get(h)).map(tile).join('')}</div>`).join('')
        : `<p class="empty">${atEvent() ? 'Nothing in the box yet. Use Pack more at the top to add things.' : 'Nothing to sell yet. Add stock on the laptop.'}</p>`}
    </section>
    ${rgSalePanel()}
  </div>`;
  // the line that just changed gives a little pulse, and the total hops
  if (rgLast) {
    const ln = g.querySelector(`[data-rl="${rgLast}"]`); if (ln) ln.classList.add('pulse');
    const tot = g.querySelector('.rgtotal'); if (tot) tot.classList.add('hop');
    rgLast = null;
  }
}

function rgSalePanel() {
  const lines = cartLines(null), total = sumOf(lines);
  const pcs = lines.filter(l => !l.ret).reduce((s, l) => s + l.n, 0), back = lines.some(l => l.ret);
  const noPrice = lines.filter(l => l.price == null).length;
  const charge = !lines.length ? 'Charge' : total < 0 ? `Give back ${money(-total)}` : total === 0 ? 'Finish the swap' : `Charge ${money(total)}`;
  return `<aside class="rgsale" aria-label="Current sale">
    <div class="rgshead"><h2>Current sale</h2>${lines.length ? '<button class="rglink" data-rgclear>Clear</button>' : ''}</div>
    <div class="rglines">${lines.map(l => `<div class="rgline ${l.ret ? 'ret' : ''}" data-rl="${esc(l.custom ? 'c' + l.i : l.id)}">
        <span class="rgthumb">${l.custom ? picSvg('tag', 'rgkey') : artInner(l.it.path, false)}</span>
        <span class="rgname"><b>${esc(l.name)}</b><small>${l.ret ? 'Coming back' : l.price == null ? '<i class="down">No price</i>' : l.deal ? `Deal: ${esc(l.deal)}` : money(l.price) + ' each'}</small></span>
        <span class="rgqty"><button data-rgq="${l.i}" data-d="-1" aria-label="One less">−</button><b>${l.n}</b><button data-rgq="${l.i}" data-d="1" aria-label="One more">+</button></span>
        <span class="rgsum">${l.price == null ? '' : (l.ret ? '−' : '') + money(Math.abs(l.sum))}</span>
      </div>`).join('') || `<div class="rgempty">${picSvg('bag', 'rgemptyic')}<b>Nothing in this sale yet</b><span>Tap what they're buying on the left. It shows up here.</span></div>`}</div>
    <div class="rgtools">
      <button class="rgtool ${returning ? 'on' : ''}" data-rgswap>${ic('back')}${returning ? 'Cancel swap' : 'Swap or return'}</button>
      <button class="rgtool" data-rgcustom>${ic('plus')}Custom amount</button>
      ${lines.length ? '' : `<button class="rgtool" data-rgdon>${ic('sell')}Just a donation</button>`}
    </div>
    ${noPrice ? `<p class="rgwarn">${plural(noPrice, 'item')} without a price ${noPrice === 1 ? 'counts' : 'count'} as $0. Ask a leader.</p>` : ''}
    <div class="rgtotal"><span>${back && total < 0 ? 'They get back' : back && total === 0 ? 'Even swap' : plural(pcs, 'item')}</span><b>${money(Math.abs(total)) || '$0'}</b></div>
    <button class="rgcharge" data-rgcharge ${lines.length ? '' : 'disabled'}>${esc(charge)}</button>
  </aside>`;
}

// Something landed in the sale: remember it so the line pulses, and fly a dot from the tile.
function rgAdded(id, fromEl) {
  rgLast = id;
  if (fromEl && !REDUCED_MOTION && fromEl.animate) {
    const a = fromEl.getBoundingClientRect(), panel = document.querySelector('.rgsale');
    if (panel) {
      const b = panel.getBoundingClientRect();
      const dot = document.createElement('div'); dot.className = 'rgfly';
      dot.style.left = (a.left + a.width / 2 - 22) + 'px'; dot.style.top = (a.top + a.height / 2 - 22) + 'px';
      document.body.appendChild(dot);
      const dx = b.left + 60 - (a.left + a.width / 2), dy = b.top + 90 - (a.top + a.height / 2);
      const anim = dot.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.4)`, opacity: .2 }], { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)' });
      anim.onfinish = () => dot.remove();
    }
  }
  render();
}

// ---------- size sheet ----------
function rgOpenSizes(k, fromEl) {
  const its = itemsUnder(k.split(SEP)).filter(it => !shelved(it)).sort((a, b) => cmpName(last(a.path), last(b.path)));
  if (!its.length) return;
  const dpath = photoTarget(its[0]), pr = priceOf(its[0].path);
  openModal(() => {
    $('#sheet').innerHTML = head(last(dpath), pr != null ? money(pr) : 'No price') + `
      <p class="rgsq">${returning ? 'Which size are they bringing back?' : 'Which size?'}</p>
      <div class="rgsizes">${its.map(it => {
        const left = rgLeft(it), off = left <= 0 && !returning;
        return `<button class="rgsz ${off ? 'off' : ''}" data-rgpick="${it.id}" ${off ? 'disabled' : ''}><b>${esc(isSize(last(it.path)) ? last(it.path) : last(it.path))}</b><small>${off ? 'None left' : `${left} left`}</small></button>`;
      }).join('')}</div>`;
    $('#sheet').classList.add('rgsheet');
  }, () => $('#sheet').classList.remove('rgsheet'), true);
  $('#sheet').onclick = e => {
    const b = e.target.closest('[data-rgpick]'); if (!b || b.disabled) return;
    closeModal();
    rgFrom = fromEl;
    addToCart(b.dataset.rgpick);
  };
}
let rgFrom = null;

// ---------- custom amount keypad ----------
function rgOpenCustom() {
  let s = '', what = '';
  const val = () => { const v = parseFloat(s); return isNaN(v) ? 0 : Math.round(v * 100) / 100; };
  const draw = () => {
    const v = val();
    $('#sheet').innerHTML = head('Custom amount', 'For something without a tag, or a price you agreed on') + `
      <div class="rgamt ${s ? '' : 'empty'}">$${esc(s || '0')}</div>
      <div class="rgpad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map(k => `<button data-rgk="${k}" aria-label="${k === 'del' ? 'Delete' : k}">${k === 'del' ? '⌫' : k}</button>`).join('')}</div>
      <label class="rgwhat">What is it for? <span class="muted">(you can leave this empty)</span><input id="rgWhat" value="${esc(what)}" placeholder="Custom amount" maxlength="40" autocomplete="off"></label>
      <div class="row gap"><button class="btn" data-close>Cancel</button><button class="btn primary grow" id="rgAddAmt" ${v > 0 ? '' : 'disabled'}>Add ${v > 0 ? money(v) : ''} to the sale</button></div>`;
  };
  openModal(draw, null, false);
  $('#sheet').oninput = e => { if (e.target.id === 'rgWhat') what = e.target.value; };
  $('#sheet').onclick = e => {
    const k = e.target.closest('[data-rgk]');
    if (k) {
      const c = k.dataset.rgk;
      if (c === 'del') s = s.slice(0, -1);
      else if (c === '.') { if (!s.includes('.')) s = (s || '0') + '.'; }
      else if (!(s.includes('.') && s.split('.')[1].length >= 2) && s.replace('.', '').length < 6) s = s === '0' ? c : s + c;
      draw(); return;
    }
    if (e.target.closest('#rgAddAmt')) {
      const v = val(); if (!(v > 0)) return;
      cart.push({ id: 'custom', n: 1, price: v, name: what.trim() || 'Custom amount' });
      saveCart(); closeModal(); rgLast = 'c' + (cart.length - 1); render();
    }
  };
  $('#sheet').onkeydown = e => {
    if (e.target.id === 'rgWhat') { if (e.key === 'Enter') $('#rgAddAmt').click(); return; }
    if (/^[0-9.]$/.test(e.key)) { const b = $(`[data-rgk="${e.key}"]`); if (b) b.click(); }
    if (e.key === 'Backspace') $('[data-rgk="del"]').click();
    if (e.key === 'Enter') $('#rgAddAmt').click();
  };
}

// ---------- taps ----------
document.addEventListener('click', e => {
  if (!registerOn() || e.target.closest('#sheet')) return;
  const t = e.target.closest('[data-rgcat],[data-rgadd],[data-rgsize],[data-rgq],[data-rgswap],[data-rgret],[data-rgcustom],[data-rgdon],[data-rgcharge],[data-rgclear]');
  if (!t) return;
  e.stopPropagation();
  const d = t.dataset;
  if (d.rgcat) { rgCat = d.rgcat; render(); $('#main').scrollTop = 0; return; }
  if (d.rgadd) { rgFrom = t; addToCart(d.rgadd); return; }
  if (d.rgsize) { rgOpenSizes(d.rgsize, t); return; }
  if (d.rgq) {
    const l = cart[+d.rgq]; if (!l) return;
    if (+d.d > 0 && !l.ret && l.id !== 'custom' && rgLeft(items[l.id] || { id: l.id }) <= 0) { toast('No more of those here'); vibrate([50, 50, 50]); return; }
    l.n += +d.d; if (l.n <= 0) cart = cart.filter(x => x !== l);
    saveCart(); rgLast = l.n > 0 ? (l.id === 'custom' ? 'c' + cart.indexOf(l) : l.id) : null; render(); return;
  }
  if ('rgswap' in d || 'rgret' in d) { returning = 'rgret' in d ? false : !returning; render(); if (returning) toast("Tap the thing they're bringing back"); return; }
  if ('rgcustom' in d) { rgOpenCustom(); return; }
  if ('rgdon' in d) { openCheckout({ donationOnly: true }); return; }
  if ('rgcharge' in d) { if (cart.length) openCheckout(); return; }
  if ('rgclear' in d) askYesNo('Clear this sale?', 'Everything in the current sale comes off. Nothing has been charged.', 'Yes, clear it', () => { cart = []; returning = false; saveCart(); render(); });
}, true);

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
  L.push(appSettings.receipt_note || 'Thank you for supporting PACC!');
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
  const title = r.total < 0 ? 'Money given back' : r.total === 0 ? 'Swap saved' : (r.lines || []).length ? 'Sale done' : 'Thank you!';
  openModal(() => {
    $('#sheet').innerHTML = `<div class="rcdone"><span class="rctick"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-15"/></svg></span>
        <div><h2>${esc(title)}</h2><p>${r.total ? `${money(Math.abs(r.total))} ${r.pay === 'cash' ? 'cash' : r.pay === 'card' ? 'by card' : ''}` : ''}${r.change ? `. Give back <b>${money(r.change)}</b> change.` : ''}</p></div></div>
      ${qr ? `<div class="rcqr">${qr}</div><p class="rcsay">Want a receipt? Point your phone camera here.</p>` : ''}
      <button class="btn primary wide rcok" data-close>Done, next sale</button>`;
  }, null, false);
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
        <p class="rcnote">${esc(appSettings.receipt_note || 'Thank you for supporting PACC!')}</p>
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
        <button class="rgopt ${pick === 'register' ? 'on' : ''}" data-ss="register"><b>Register</b><span>Everything on one screen with the sale on the right, like Square.</span></button>
        <button class="rgopt ${pick === 'guided' ? 'on' : ''}" data-ss="guided"><b>One question at a time</b><span>"What are they buying?", then "Which one?", then "Which size?".</span></button>
      </div>
      <label class="rgwhat">Message at the bottom of receipts<input id="rcNote" value="${esc(note)}" placeholder="Thank you for supporting PACC!" maxlength="120"></label>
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
