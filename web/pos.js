'use strict';
/* Stock Deck checkout (point of sale).
   Tap items to add them to the sale, then Checkout. At checkout: one discount (from the laptop's
   Discounts list), an optional donation, then cash (the change is shown) or card (they scan the
   Givebutter code; you photograph their confirmation before the sale can finish).
   Swaps and returns: tap "Swap or return", tap what they're bringing back, then what they take instead.
   Every checkout is saved as one transaction line. */

const DEFAULT_CARD_LINK = 'https://givebutter.com/PACCstore';
const cardLink = () => appSettings.card_link || DEFAULT_CARD_LINK;
let cart = load('inv.cart', []);       // [{ id, n, ret }]  ret: they're bringing it back
let centerSell = load('inv.centerSell', false);
let returning = false;                 // the next tapped item is one they're bringing back
const saveCart = () => save('inv.cart', cart);
const sellMode = () => !sess && view === 'browse' && !DESK && (atEvent() || centerSell || !isLeader()); // volunteers are always selling
const cartQty = id => cart.filter(l => l.id === id && !l.ret).reduce((s, l) => s + l.n, 0);
const backQty = id => cart.filter(l => l.id === id && l.ret).reduce((s, l) => s + l.n, 0);
const stockHere = id => atEvent() ? kitQty(MY_KIT, id) : (items[id] ? items[id].qty : 0);
const r2 = v => Math.round(v * 100) / 100;

// ---------- discounts (set up on the laptop under Discounts) ----------
function discountList() {
  try { const d = JSON.parse(appSettings.discounts || '[]'); return Array.isArray(d) ? d : []; } catch (e) { return []; }
}
const activeDiscounts = () => discountList().filter(d => d && d.name && d.pct > 0);
const inScope = (d, path) => !d.scope || !d.scope.length || startsWith(path, d.scope);

function addToCart(id) {
  const it = items[id]; if (!it) return;
  if (returning) {
    const l = cart.find(x => x.id === id && x.ret);
    if (l) l.n++; else cart.push({ id, n: 1, ret: true });
    const guided = typeof guidedOn === 'function' && guidedOn();
    if (guided) guidedAdded(it);
    returning = false; saveCart(); vibrate(15); renderCart();
    if (typeof registerOn === 'function' && registerOn()) { const f = rgFrom; rgFrom = null; rgAdded(id, f); toast(`${tagTitle(it)} is coming back. Now tap what they are taking instead.`); return; }
    if (guided) { render(); return; }
    toast(`${tagTitle(it)} is coming back. Now tap what they are taking instead.`);
    return;
  }
  if (stockHere(id) + backQty(id) - cartQty(id) <= 0) {
    vibrate([50, 50, 50]);
    toast(atEvent() ? `None left with you. ${it.qty} at the center.` : `None left in stock`);
    return;
  }
  const l = cart.find(x => x.id === id && !x.ret);
  if (l) l.n++; else cart.push({ id, n: 1 });
  saveCart(); vibrate(15); renderCart();
  if (typeof registerOn === 'function' && registerOn()) { const f = rgFrom; rgFrom = null; rgAdded(id, f); return; }
  if (typeof guidedOn === 'function' && guidedOn()) { guidedAdded(it); render(); return; }
  const ln = document.querySelector(`[data-cl="${id}"]`); if (ln) { ln.classList.remove('flash'); void ln.offsetWidth; ln.classList.add('flash'); }
}
// Lines with prices; with a discount, `price` is what they pay each and `list` the normal price.
function cartLines(disc) {
  const lines = cart.map((l, i) => {
    // a custom amount typed on the register: money only, no item, no discount or deal
    if (l.id === 'custom') { const p = r2(+l.price || 0); return { i, id: 'custom', custom: true, it: null, n: l.n, ret: false, list: p, price: p, name: l.name || 'Custom amount', sum: r2(p * l.n) }; }
    const it = items[l.id]; if (!it) return null;
    const list = priceOf(it.path);
    const price = list == null ? null : (disc && inScope(disc, it.path) ? r2(list * (1 - disc.pct / 100)) : list);
    return { i, id: l.id, it, n: l.n, ret: !!l.ret, list, price, name: tagTitle(it), sum: (price || 0) * l.n * (l.ret ? -1 : 1) };
  }).filter(Boolean);
  // Deals like "2 for $15": count everything under the deal together and spread the saving over those lines.
  const groups = {};
  for (const l of lines) { if (l.ret || l.list == null || l.custom) continue; const dl = dealOf(l.it.path); if (!dl) continue; const k = key(dl.path); (groups[k] = groups[k] || { d: dl.d, ls: [] }).ls.push(l); }
  for (const k in groups) {
    const { d, ls } = groups[k], n = ls.reduce((s, l) => s + l.n, 0), sets = Math.floor(n / d.n);
    if (!sets) continue;
    const full = ls.reduce((s, l) => s + l.list * l.n, 0), dealTotal = sets * d.price + (n - sets * d.n) * ls[0].list;
    if (dealTotal >= full) continue;
    const k2 = dealTotal / full; // then any discount still applies on top
    let exact = 0, rounded = 0;
    for (const l of ls) {
      const pct = disc && inScope(disc, l.it.path) ? disc.pct : 0, x = l.list * l.n * k2 * (1 - pct / 100);
      exact += x; l.sum = r2(x); rounded += l.sum; l.price = r2(l.sum / l.n); l.deal = `${d.n} for ${money(d.price)}`;
    }
    const last = ls[ls.length - 1]; last.sum = r2(last.sum + r2(exact) - rounded); // cents land exactly on the deal
  }
  return lines;
}
const sumOf = lines => r2(lines.reduce((s, l) => s + l.sum, 0));

function renderCart() {
  let el = $('#cart');
  const on = sellMode() && !(typeof guidedOn === 'function' && guidedOn()) && !(typeof registerOn === 'function' && registerOn()) && !(typeof kioskOn === 'function' && kioskOn()); // 3.17: the start-screen flows show their own cart // the guided screens and the register show the sale themselves
  document.body.classList.toggle('selling', on);
  if (!on) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('aside'); el.id = 'cart'; document.body.appendChild(el); el.addEventListener('click', cartClick); }
  el.hidden = false;
  const lines = cartLines(null), total = sumOf(lines), pcs = lines.filter(l => !l.ret).reduce((s, l) => s + l.n, 0);
  const noPrice = lines.filter(l => l.price == null).length;
  const back = lines.some(l => l.ret);
  el.innerHTML = `<div class="cart-head"><h2>Sale</h2>${lines.length ? '<button class="linkbtn" id="cartClear">Clear</button>' : ''}</div>
    ${returning ? `<div class="retnote">${ic('back')}<span>Tap the item they're bringing back</span><button class="linkbtn" id="retCancel">Cancel</button></div>` : ''}
    <div class="cart-lines">${lines.map(l => `<div class="cline ${l.ret ? 'ret' : ''}" data-cl="${l.id}">
        <span class="rthumb">${l.custom ? '' : artInner(l.it.path, false)}</span>
        <span class="cname">${esc(l.name)}<small>${l.ret ? '<b>Coming back</b>' : l.price == null ? '<b class="down">No price</b>' : l.deal ? `<b>Deal: ${esc(l.deal)}</b>` : money(l.price) + ' each'}</small></span>
        <span class="cqty"><button data-cq="${l.i}" data-d="-1" aria-label="One less">−</button><b>${l.n}</b><button data-cq="${l.i}" data-d="1" aria-label="One more">+</button></span>
        <span class="csum">${l.price == null ? '' : (l.ret ? '−' : '') + money(Math.abs(l.sum))}</span>
        <button class="crm" data-crm="${l.i}" aria-label="Remove ${esc(l.name)}" title="Remove">${ic('trash')}</button></div>`).join('') || '<p class="muted cart-empty">Tap items to add them to this sale.</p>'}</div>
    <div class="cart-foot">${noPrice ? `<p class="small down">${plural(noPrice, 'item')} without a price count as $0. Set prices on the laptop.</p>` : ''}
      <div class="cartbtns"><button class="btn small ${returning ? 'on' : ''}" id="swapBtn">${ic('back')}Swap or return</button>${lines.length ? '' : `<button class="btn small" id="donOnly">${ic('sell')}Just a donation</button>`}</div>
      <div class="ctotal"><span>${back && total < 0 ? 'Give back' : back && total === 0 ? 'Even swap' : plural(pcs, 'item')}</span><b>${money(Math.abs(total)) || '$0'}</b></div>
      <button class="btn primary checkout" id="checkoutBtn" ${lines.length ? '' : 'disabled'}>Checkout</button></div>`;
}
function cartClick(e) {
  const q = e.target.closest('[data-cq]');
  if (q) {
    const l = cart[+q.dataset.cq]; if (!l) return;
    if (+q.dataset.d > 0 && !l.ret && l.id !== 'custom' && stockHere(l.id) + backQty(l.id) - cartQty(l.id) <= 0) { toast('No more of those in stock'); return; }
    l.n += +q.dataset.d; if (l.n <= 0) cart = cart.filter(x => x !== l);
    saveCart(); renderCart(); return;
  }
  const rm = e.target.closest('[data-crm]');
  if (rm) { cart.splice(+rm.dataset.crm, 1); saveCart(); renderCart(); return; }
  const id = (e.target.closest('button') || {}).id;
  if (id === 'cartClear') { askYesNo('Clear this sale?', 'Everything in the current sale comes off. Nothing has been charged.', 'Yes, clear it', () => { cart = []; returning = false; saveCart(); renderCart(); }); return; }
  if (id === 'swapBtn') { returning = !returning; renderCart(); if (returning) toast("Tap the item they're bringing back"); return; }
  if (id === 'retCancel') { returning = false; renderCart(); return; }
  if (id === 'donOnly') { openCheckout({ donationOnly: true }); return; }
  if (id === 'checkoutBtn') openCheckout();
  if (e.target.closest('.cart-head') && window.innerWidth < 1000) $('#cart').classList.toggle('open');
}

// ---------- checkout ----------
function openCheckout(opts) {
  const donOnly = !!(opts && opts.donationOnly);
  if (!donOnly && !cart.length) return;
  const discs = activeDiscounts();
  let step = 'choose', given = '', shot = null, cardPhase = 'qr', disc = null, don = 0, donPick = '', donOther = '';
  const m = $('#modal'), sheet = $('#sheet');
  const calc = () => {
    const lines = donOnly ? [] : cartLines(disc);
    const net = sumOf(lines);
    return { lines, net, total: r2(net + don) };
  };
  const summary = c => `<div class="cosum">${c.lines.map(l => `<div class="${l.ret ? 'ret' : ''}"><span>${l.n} × ${esc(l.name)}${l.ret ? ' <small>coming back</small>' : ''}</span><span>${l.price == null ? 'no price' : (l.ret ? '−' : '') + (l.list !== l.price ? `<s>${money(l.list * l.n)}</s> ` : '') + money(Math.abs(l.sum))}</span></div>`).join('')}
    ${don ? `<div><span>Donation</span><span>${money(don)}</span></div>` : ''}
    <div class="cototal"><span>${c.total < 0 ? 'Give back' : 'Total'}</span><b>${money(Math.abs(c.total)) || '$0'}</b></div></div>`;
  const donRow = c => {
    const ru = c.net > 0 ? r2(Math.ceil(c.net) - c.net) : 0;
    const opts2 = donOnly ? [['5', '$5'], ['10', '$10'], ['20', '$20']] : [['round', ru > 0 ? `Round up +${money(ru)}` : null], ['1', '+$1'], ['5', '+$5']];
    return `<p class="q">${donOnly ? 'How much are they giving?' : 'Add a donation?'}</p>
      <div class="chips donchips">${donOnly ? '' : `<button class="chip ${donPick === '' ? 'on' : ''}" data-don="">No</button>`}${opts2.filter(o => o[1]).map(([v, l]) => `<button class="chip ${donPick === v ? 'on' : ''}" data-don="${v}">${l}</button>`).join('')}<button class="chip ${donPick === 'other' ? 'on' : ''}" data-don="other">Other</button></div>
      ${donPick === 'other' ? `<div class="setrow"><span class="dollar">$</span><input id="donIn" inputmode="decimal" placeholder="Amount" value="${esc(donOther)}"></div>` : ''}`;
  };
  const setDon = () => {
    const c0 = calc(); // net doesn't depend on the donation
    if (donPick === 'round') don = c0.net > 0 ? r2(Math.ceil(c0.net) - c0.net) : 0;
    else if (donPick === 'other') { const v = parseFloat(donOther); don = isNaN(v) || v < 0 ? 0 : Math.min(r2(v), 10000); }
    else don = donPick ? +donPick : 0;
  };
  const draw = () => {
    const c = calc(), total = c.total;
    if (step === 'choose') {
      const hasLines = c.lines.length > 0, hasRet = c.lines.some(l => l.ret);
      const act = total > 0
        ? `<p class="q">How are they paying?</p><div class="paychoice"><button class="btn paycash" id="payCash">Cash</button><button class="btn paycard" id="payCard">Card</button></div>`
        : total < 0
          ? `<p class="q">They get ${money(-total)} back</p><div class="row gap"><button class="btn primary grow" id="refundCash">I gave back ${money(-total)} in cash</button><button class="btn" id="refundCard">Refunded on Givebutter</button></div>`
          : hasLines ? `<button class="btn primary wide" id="evenSwap">Finish the swap</button>` : '';
      sheet.innerHTML = `<div class="sh-head"><h2>${donOnly ? 'Donation' : hasRet ? 'Swap or return' : 'Checkout'}</h2></div>
        ${hasLines && discs.length ? `<p class="q">Discount</p><div class="chips discchips"><button class="chip ${!disc ? 'on' : ''}" data-disc="">None</button>${discs.map((d, i) => `<button class="chip ${disc && disc.name === d.name ? 'on' : ''}" data-disc="${i}">${esc(d.name)} ${d.pct}%</button>`).join('')}</div>` : ''}
        ${summary(c)}
        ${(total >= 0 && !hasRet) || donOnly ? donRow(c) : ''}
        ${act}
        <button class="btn wide" id="coCancel">${donOnly ? 'Cancel' : 'Back to the sale'}</button>`;
      if (donPick === 'other') { const i = $('#donIn'); if (i && document.activeElement !== i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    } else if (step === 'cash') {
      const g = parseFloat(given), tooMuch = !isNaN(g) && g > total + 1000, ok = !isNaN(g) && g >= total && !tooMuch, change = ok ? r2(g - total) : null;
      const quick = [...new Set([total, Math.ceil(total / 5) * 5, Math.ceil(total / 10) * 10, Math.ceil(total / 20) * 20, 50, 100].filter(v => v >= total))].slice(0, 5);
      sheet.innerHTML = `<div class="sh-head"><h2>Cash: ${money(total) || '$0'}</h2></div>
        <label for="given">Cash they gave you</label>
        <div class="setrow big"><span class="dollar big">$</span><input id="given" inputmode="decimal" value="${esc(given)}" placeholder="0"></div>
        <div class="chips">${quick.map(v => `<button class="chip" data-given="${v}">${v === total ? 'Exact ' : ''}${money(v)}</button>`).join('')}</div>
        <div class="change ${ok ? 'ok' : ''}">${ok ? `Give back <b>${money(change) || '$0'}</b>` : tooMuch ? `That's more than $1,000 over. Check the amount` : given ? `That's less than ${money(total)}` : 'Type the amount they handed you'}</div>
        <div class="row gap"><button class="btn" id="coBack">Back</button><button class="btn primary grow" id="cashDone" ${ok ? '' : 'disabled'}>Cash received. Finish sale</button></div>`;
      const i = $('#given'); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
    } else if (step === 'card' && cardPhase === 'qr') {
      // Step 1: just the code, big, so their phone can read it from across the table.
      let qr = '';
      try { const q = qrcode(0, 'M'); q.addData(cardLink()); q.make(); qr = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true }); } catch (e) { qr = `<p>${esc(cardLink())}</p>`; }
      sheet.innerHTML = `<div class="sh-head"><h2>Card: ${money(total) || '$0'}</h2></div>
        <div class="bigqr">${qr}</div>
        <p class="qrsay">Scan with your phone camera and pay <b>${money(total) || '$0'}</b></p>
        <button class="btn primary wide shutter" id="cardPaid">${ic('camera')}They paid. Take a photo of their phone</button>
        <div class="row gap"><button class="btn" id="coBack">Pay another way</button><button class="btn danger" id="coAbort">Cancel this payment</button></div>`;
    } else if (step === 'card') {
      // Step 2: photo of the payment confirmation on their phone.
      sheet.innerHTML = `<div class="sh-head"><h2>Card: ${money(total) || '$0'}</h2></div>
        <p>Take a photo of the screen on their phone that shows the payment went through.</p>
        ${shot ? `<img class="pv proof" src="${shot}" alt="Payment confirmation">
          <div class="row gap"><button class="btn" id="proofRetake">Retake photo</button><button class="btn primary grow" id="cardDone">Payment confirmed. Finish sale</button></div>` : `
          <div class="camwrap short"><video id="pcam" autoplay playsinline muted></video><p id="camMsg"></p></div>
          <button class="btn primary wide shutter" id="proofShoot">${ic('camera')}Take the photo</button>
          <label class="btn file wide">Choose a picture instead<input type="file" id="proofFile" accept="image/*" hidden></label>`}
        <div class="row gap"><button class="btn" id="showQr">Show the code again</button><button class="btn danger" id="coAbort">Cancel this payment</button></div>
        ${shot ? '' : '<p class="muted small">The sale can\'t finish until there\'s a photo of their confirmation.</p>'}`;
      if (!shot) startPhotoCam();
    }
  };
  if (donOnly) donPick = '5';
  setDon();
  openModal(draw, null, false);
  m._locked = true;
  sheet.oninput = e => {
    if (e.target.id === 'given') { given = e.target.value.replace(/[^\d.]/g, ''); draw(); }
    if (e.target.id === 'donIn') { donOther = e.target.value.replace(/[^\d.]/g, ''); setDon(); draw(); }
  };
  sheet.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'given') { const b = $('#cashDone'); if (b && !b.disabled) b.click(); } };
  sheet.onchange = async e => { if (e.target.id === 'proofFile' && e.target.files[0]) { try { shot = await fileToPhoto(e.target.files[0]); stopCamera(); draw(); } catch (err) { toast(err.message); } } };
  const finish = (pay, extra) => {
    const c = calc(), total = c.total;
    const loc = here(), txid = 't' + uid();
    const sold = c.lines.filter(l => !l.ret), back = c.lines.filter(l => l.ret);
    const leftAfter = id => id === 'custom' ? undefined : stockHere(id) - cartQty(id) + backQty(id);
    let photo;
    if (extra.shot) {
      photo = 'p' + uid(); photoCache[photo] = extra.shot; idb.set(photo, extra.shot).catch(() => { });
      photoUploads.push(photo); save('inv.photoUploads', photoUploads);
    }
    push({ type: 'sale', txid, loc, eid: atEvent() ? event.eid : undefined, pay, total, given: extra.given, change: extra.change, photo,
      lines: sold.map(l => ({ id: l.id, n: l.n, price: l.price == null ? undefined : l.price, list: l.list != null && l.list !== l.price ? l.list : undefined, name: l.name, left: leftAfter(l.id) })),
      returns: back.length ? back.map(l => ({ id: l.id, n: l.n, price: l.price == null ? undefined : l.price, name: l.name, left: leftAfter(l.id) })) : undefined,
      discount: disc && c.lines.some(l => l.list !== l.price) ? { name: disc.name, pct: disc.pct } : undefined,
      donation: don > 0 ? don : undefined });
    if (atEvent()) {
      for (const l of c.lines) {
        if (l.custom) continue;
        const e = event.log[l.id] || (event.log[l.id] = { sold: 0, added: 0 });
        const n = l.ret ? -l.n : l.n;
        e.sold += n; e[pay] = (e[pay] || 0) + n; e.money = (e.money || 0) + l.sum;
      }
      event.money = event.money || { cash: 0, card: 0 }; event.money[pay] = (event.money[pay] || 0) + total;
      if (don > 0) { event.donations = r2((event.donations || 0) + don); }
      save('inv.event', event);
    }
    if (!donOnly) { cart = []; returning = false; saveCart(); }
    m._locked = false; closeModal(); commit();
    const d = don > 0 ? ` (${money(don)} donation)` : '';
    if (!DESK && typeof offerReceipt === 'function') { // the done screen with a receipt QR they can scan
      try { if (navigator.vibrate) navigator.vibrate(30); } catch (er) { }
      offerReceipt({ id: txid, t: Date.now() / 1000, event: atEvent() ? event.name : '', pay, total, given: extra.given, change: extra.change, donation: don > 0 ? don : 0,
        discount: disc && c.lines.some(l => l.list !== l.price && !l.deal) ? disc.name : '', discount_pct: disc ? disc.pct : 0,
        lines: sold.map(l => ({ name: l.name, n: l.n, price: l.price, list: l.list })), returns: back.map(l => ({ name: l.name, n: l.n, price: l.price })) });
      return;
    }
    celebrate(total < 0 ? 'Money given back' : total === 0 ? 'Swap saved' : donOnly ? 'Donation received' : 'Sale complete',
      total < 0 ? money(-total) : total === 0 ? '' : `${money(total)} ${pay === 'cash' ? 'cash' : 'by card'}`);
    toast(total < 0 ? `Saved: gave back ${money(-total)}` : total === 0 ? 'Swap saved' :
      pay === 'cash' ? `Sale saved: ${money(total)} cash${extra.change ? `, ${money(extra.change)} change` : ''}${d}` : `Sale saved: ${money(total)} by card${d}`);
  };
  sheet.onclick = e => {
    const id = (e.target.closest('button') || {}).id || e.target.id;
    const dc = e.target.closest('[data-disc]'); if (dc) { disc = dc.dataset.disc === '' ? null : discs[+dc.dataset.disc]; setDon(); draw(); return; }
    const dn = e.target.closest('[data-don]'); if (dn) { donPick = dn.dataset.don; setDon(); draw(); return; }
    if (id === 'payCash') { step = 'cash'; given = ''; draw(); }
    if (id === 'payCard') { step = 'card'; cardPhase = 'qr'; shot = null; draw(); }
    if (id === 'cardPaid') { cardPhase = 'photo'; draw(); }
    if (id === 'showQr') { stopCamera(); cardPhase = 'qr'; draw(); }
    if (id === 'coBack') { stopCamera(); step = 'choose'; draw(); }
    if (id === 'coCancel') { m._locked = false; closeModal(); }
    if (id === 'coAbort') {
      // two taps instead of a pop-up: the first one asks, the second one cancels
      const b = e.target.closest('button');
      if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = "Tap again if they didn't pay"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Cancel this payment'; } }, 4000); return; }
      stopCamera(); m._locked = false; closeModal(); toast('Payment cancelled. The items are still in the sale.');
    }
    const gq = e.target.closest('[data-given]'); if (gq) { given = gq.dataset.given; draw(); }
    const total = calc().total;
    if (id === 'cashDone') { const g = parseFloat(given); if (!(g >= total) || g > total + 1000) { toast(g > total ? "That's more than $1,000 over the total. Check the amount they gave you" : 'Type the cash they gave you'); return; } finish('cash', { given: g, change: r2(g - total) }); }
    if (id === 'proofShoot') { const v = $('#pcam'); if (!v || !v.videoWidth) { toast('The camera is still starting'); return; } shot = resizeTo(v, v.videoWidth, v.videoHeight, 1000); stopCamera(); draw(); }
    if (id === 'proofRetake') { shot = null; draw(); }
    if (id === 'cardDone') { if (!shot) { toast('Take a photo of their confirmation first'); return; } finish('card', { shot }); }
    if (id === 'refundCash' && total < 0) finish('cash', { given: 0, change: -total });
    if (id === 'refundCard' && total < 0) finish('card', {});
    if (id === 'evenSwap' && total === 0) finish('none', {});
  };
}

// ---------- discounts page (laptop) ----------
PAGES.discounts = g => {
  const list = discountList();
  const folders = typeof folderPaths === 'function' ? folderPaths() : [];
  g.innerHTML = pageHead('Discounts', 'Tablets show these at checkout. One discount per sale. Change them any time; tablets get the change the next time they sync.',
    `<button class="btn primary" id="dAdd">${ic('plus')}Add a discount</button>`) +
    (list.length ? `<div class="disclist">${list.map((d, i) => `<div class="discrow" data-di="${i}">
        <label>Name<input data-f="name" value="${esc(d.name || '')}" placeholder="For example PACC Family"></label>
        <label>Percent off<span class="pct"><input data-f="pct" inputmode="decimal" value="${d.pct || ''}" placeholder="10">%</span></label>
        <label>Works on<select data-f="scope"><option value="">Everything</option>${folders.map(p => `<option value="${encP(p)}" ${d.scope && key(d.scope) === key(p) ? 'selected' : ''}>Only ${esc(p.join(' / '))}</option>`).join('')}</select></label>
        <button class="dtrash" data-ddel="${i}" title="Delete this discount" aria-label="Delete ${esc(d.name || 'discount')}">${ic('trash')}</button></div>`).join('')}</div>
      <p class="muted small">A discount with no percent doesn't show on the tablets.</p>`
      : `<p class="empty">No discounts yet. Add one, or start with: <button class="linkbtn" data-dseed="Volunteer or staff">Volunteer or staff</button> <button class="linkbtn" data-dseed="PACC Family">PACC Family</button></p>`);
};
function saveDiscounts(list) {
  push({ type: 'setting', key: 'discounts', value: list.length ? JSON.stringify(list) : '' }); commit();
}
document.addEventListener('click', e => {
  if (view !== 'discounts') return;
  const list = discountList();
  if (e.target.closest('#dAdd')) { list.push({ name: '', pct: 0 }); saveDiscounts(list); render(); setTimeout(() => { const ins = $$('.discrow [data-f="name"]'); if (ins.length) ins[ins.length - 1].focus(); }, 50); return; }
  const sd = e.target.closest('[data-dseed]'); if (sd) { list.push({ name: sd.dataset.dseed, pct: 0 }); saveDiscounts(list); render(); return; }
  const del = e.target.closest('[data-ddel]');
  if (del) askYesNo('Delete this discount?', `${esc(list[+del.dataset.ddel] && list[+del.dataset.ddel].name || 'This discount')} won't show on the tablets any more.`, 'Delete', () => { list.splice(+del.dataset.ddel, 1); saveDiscounts(list); render(); toast('Discount deleted'); });
});
document.addEventListener('change', e => {
  if (view !== 'discounts') return;
  const row = e.target.closest('[data-di]'); if (!row) return;
  const list = discountList(), d = list[+row.dataset.di]; if (!d) return;
  const f = e.target.dataset.f;
  if (f === 'name') d.name = e.target.value.trim().slice(0, 40);
  if (f === 'pct') { const v = parseFloat(e.target.value.replace(/[^\d.]/g, '')); d.pct = isNaN(v) ? 0 : Math.max(0, Math.min(100, v)); }
  if (f === 'scope') { if (e.target.value) d.scope = decP(e.target.value); else delete d.scope; }
  saveDiscounts(list); toast('Saved');
});

// ---------- transactions (laptop) ----------
PAGES.tx = g => {
  const r = report;
  const when = t => new Date(t * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const paid = t => t.total < 0 ? (t.pay === 'card' ? `Refunded on Givebutter<div class="muted small">${money(-t.total)}</div>` : `Gave back ${money(-t.total)} cash`)
    : t.pay === 'none' ? 'Even swap' : t.pay === 'cash' ? `Cash<div class="muted small">gave ${money(t.given)}, change ${money(t.change) || '$0'}</div>` : 'Card';
  g.innerHTML = pageHead('Transactions', 'Every checkout from the tablets, newest first. Card sales have a photo of the buyer\'s payment confirmation.') + (!r ? '<p class="empty">Loading. This needs the center laptop.</p>' :
    (r.transactions || []).length ? `<table class="rtable txtable"><tr><th>When</th><th>Where</th><th>Bought</th><th>Total</th><th>Paid</th><th>Proof</th><th></th></tr>${r.transactions.map(t => `<tr class="${t.voided ? 'voided' : ''}">
      <td>${esc(when(t.t))}<div class="muted small">${esc(t.device)}</div></td><td>${esc(t.event || '')}</td>
      <td>${(t.lines || []).map(l => `${l.n} × ${esc(l.name)}${l.id === 'custom' ? ' <span class="muted small">(custom amount)</span>' : ` <span class="muted small">(${l.left} left)</span>`}`).join('<br>')}${(t.returns || []).map(l => `<div class="small">Brought back ${l.n} × ${esc(l.name)}</div>`).join('')}${t.discount ? `<div class="muted small">${esc(t.discount)} ${t.discount_pct}% off</div>` : ''}${t.donation ? `<div class="muted small">Includes ${money(t.donation)} donation</div>` : ''}${!(t.lines || []).length && !(t.returns || []).length && t.donation ? '<div>Donation</div>' : ''}</td>
      <td><b>${money(Math.abs(t.total)) || '$0'}</b></td>
      <td>${paid(t)}</td>
      <td>${t.photo ? `<button class="proofthumb" data-proof="${esc(t.photo)}"><img src="${photoSrc(t.photo) || apiUrl('api/photo/' + t.photo + '.jpg')}" alt="Payment confirmation"></button>` : ''}</td>
      <td class="txacts">${t.voided ? '<span class="muted small">Deleted, stock put back</span>' : `<button class="btn small" data-rcprint="${esc(t.id)}">${ic('file')}Print receipt</button><button class="btn small danger" data-void="${esc(t.id)}">${ic('trash')}Delete</button>`}</td></tr>`).join('')}</table>`
      : '<p class="empty">No checkouts yet.</p>');
  getReport().then(x => { if (x && x !== r && view === 'tx') PAGES.tx($('#grid')); });
};
document.addEventListener('click', e => {
  const p = e.target.closest('[data-proof]'); if (!p) return;
  const src = photoSrc(p.dataset.proof) || apiUrl('api/photo/' + p.dataset.proof + '.jpg');
  openModal(() => { $('#sheet').innerHTML = head('Payment confirmation') + `<img class="pv" src="${src}" alt="">`; }, null, false);
});
Object.assign(ACT, {
  pTx: () => openPage('tx'),
  pDiscounts: () => openPage('discounts'),
  sell: () => { if (sess) { toast('Finish or cancel first'); return; } centerSell = !centerSell; save('inv.centerSell', centerSell); view = 'browse'; render(); toast(centerSell ? 'Selling: tap items to add them to the sale' : 'Selling is off'); },
  cardLink: () => {
    openModal(() => {
      $('#sheet').innerHTML = head('Card payment link', 'Shown as a QR code at checkout') + `
        <div class="setrow"><input id="clIn" value="${esc(cardLink())}" autocomplete="off"></div>
        <div class="row gap"><button class="btn" data-close>Cancel</button><button class="btn primary grow" id="clSave">Save</button></div>`;
    }, null, false);
    $('#sheet').onclick = e => {
      if (!e.target.closest('#clSave')) return;
      const v = $('#clIn').value.trim();
      push({ type: 'setting', key: 'card_link', value: v === DEFAULT_CARD_LINK ? '' : v }); commit(); closeModal(); toast('Card link saved');
    };
  },
});
renderCart();
