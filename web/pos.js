'use strict';
/* Stock Deck checkout (point of sale).
   Tap items to add them to the sale, then Checkout. Cash: type what they gave, the change is shown.
   Card: they scan the Givebutter code and pay; you take a photo of their confirmation screen before the sale can finish.
   Every checkout is saved as one transaction line. */

const DEFAULT_CARD_LINK = 'https://givebutter.com/PACCstore';
const cardLink = () => appSettings.card_link || DEFAULT_CARD_LINK;
let cart = load('inv.cart', []);       // [{ id, n }]
let centerSell = load('inv.centerSell', false);
const saveCart = () => save('inv.cart', cart);
const sellMode = () => !sess && view === 'browse' && !DESK && (atEvent() || centerSell);
const cartQty = id => (cart.find(l => l.id === id) || {}).n || 0;
const stockHere = id => atEvent() ? kitQty(MY_KIT, id) : (items[id] ? items[id].qty : 0);

function addToCart(id) {
  const it = items[id]; if (!it) return;
  if (stockHere(id) - cartQty(id) <= 0) {
    vibrate([50, 50, 50]);
    toast(atEvent() ? `None left with you. ${it.qty} at the center.` : `None left in stock`);
    return;
  }
  const l = cart.find(x => x.id === id);
  if (l) l.n++; else cart.push({ id, n: 1 });
  saveCart(); vibrate(15); renderCart();
  const ln = document.querySelector(`[data-cl="${id}"]`); if (ln) { ln.classList.remove('flash'); void ln.offsetWidth; ln.classList.add('flash'); }
}
function cartLines() {
  return cart.map(l => {
    const it = items[l.id]; if (!it) return null;
    const price = priceOf(it.path);
    return { id: l.id, it, n: l.n, price, name: tagTitle(it), sum: price == null ? 0 : price * l.n };
  }).filter(Boolean);
}
const cartTotal = () => Math.round(cartLines().reduce((s, l) => s + l.sum, 0) * 100) / 100;

function renderCart() {
  let el = $('#cart');
  const on = sellMode();
  document.body.classList.toggle('selling', on);
  if (!on) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('aside'); el.id = 'cart'; document.body.appendChild(el); el.addEventListener('click', cartClick); }
  el.hidden = false;
  const lines = cartLines(), total = cartTotal(), pcs = lines.reduce((s, l) => s + l.n, 0);
  const noPrice = lines.filter(l => l.price == null).length;
  el.innerHTML = `<div class="cart-head"><h2>Sale</h2>${lines.length ? '<button class="linkbtn" id="cartClear">Clear</button>' : ''}</div>
    <div class="cart-lines">${lines.map(l => `<div class="cline" data-cl="${l.id}">
        <span class="rthumb">${artInner(l.it.path, false)}</span>
        <span class="cname">${esc(l.name)}<small>${l.price == null ? '<b class="down">No price</b>' : money(l.price) + ' each'}</small></span>
        <span class="cqty"><button data-cq="${l.id}" data-d="-1" aria-label="One less">−</button><b>${l.n}</b><button data-cq="${l.id}" data-d="1" aria-label="One more">+</button></span>
        <span class="csum">${l.price == null ? '' : money(l.sum)}</span>
        <button class="crm" data-crm="${l.id}" aria-label="Remove ${esc(l.name)} from the sale" title="Remove">${ic('trash')}</button></div>`).join('') || '<p class="muted cart-empty">Tap items to add them to this sale.</p>'}</div>
    <div class="cart-foot">${noPrice ? `<p class="small down">${plural(noPrice, 'item')} without a price count as $0. Set prices on the laptop.</p>` : ''}
      <div class="ctotal"><span>${plural(pcs, 'item')}</span><b>${money(total) || '$0'}</b></div>
      <button class="btn primary checkout" id="checkoutBtn" ${lines.length ? '' : 'disabled'}>Checkout</button></div>`;
}
function cartClick(e) {
  const q = e.target.closest('[data-cq]');
  if (q) {
    const l = cart.find(x => x.id === q.dataset.cq); if (!l) return;
    if (+q.dataset.d > 0 && stockHere(l.id) - l.n <= 0) { toast('No more of those in stock'); return; }
    l.n += +q.dataset.d; if (l.n <= 0) cart = cart.filter(x => x !== l);
    saveCart(); renderCart(); return;
  }
  const rm = e.target.closest('[data-crm]');
  if (rm) { cart = cart.filter(x => x.id !== rm.dataset.crm); saveCart(); renderCart(); return; }
  if (e.target.id === 'cartClear' && confirm('Clear this sale?')) { cart = []; saveCart(); renderCart(); return; }
  if (e.target.id === 'checkoutBtn') openCheckout();
  if (e.target.closest('.cart-head') && window.innerWidth < 1000) $('#cart').classList.toggle('open');
}

// ---------- checkout ----------
function openCheckout() {
  const lines = cartLines(); if (!lines.length) return;
  const total = cartTotal();
  let step = 'choose', given = '', shot = null, cardPhase = 'qr';
  const m = $('#modal'), sheet = $('#sheet');
  const summary = () => `<div class="cosum">${lines.map(l => `<div><span>${l.n} × ${esc(l.name)}</span><span>${l.price == null ? 'no price' : money(l.sum)}</span></div>`).join('')}<div class="cototal"><span>Total</span><b>${money(total) || '$0'}</b></div></div>`;
  const draw = () => {
    if (step === 'choose') {
      sheet.innerHTML = `<div class="sh-head"><h2>Checkout</h2></div>${summary()}
        <p class="q">How are they paying?</p>
        <div class="paychoice"><button class="btn paycash" id="payCash">Cash</button><button class="btn paycard" id="payCard">Card</button></div>
        <button class="btn wide" id="coCancel">Back to the sale</button>`;
    } else if (step === 'cash') {
      const g = parseFloat(given), tooMuch = !isNaN(g) && g > total + 1000, ok = !isNaN(g) && g >= total && !tooMuch, change = ok ? Math.round((g - total) * 100) / 100 : null;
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
  openModal(draw, null, false);
  m._locked = true;
  sheet.oninput = e => { if (e.target.id === 'given') { given = e.target.value.replace(/[^\d.]/g, ''); const pos = e.target.selectionStart; draw(); } };
  sheet.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'given') { const b = $('#cashDone'); if (b && !b.disabled) b.click(); } };
  sheet.onchange = async e => { if (e.target.id === 'proofFile' && e.target.files[0]) { try { shot = await fileToPhoto(e.target.files[0]); stopCamera(); draw(); } catch (err) { toast(err.message); } } };
  const finish = (pay, extra) => {
    const loc = here(), txid = 't' + uid();
    const saleLines = lines.map(l => ({ id: l.id, n: l.n, price: l.price == null ? undefined : l.price, name: l.name, left: stockHere(l.id) - l.n }));
    let photo;
    if (extra.shot) {
      photo = 'p' + uid(); photoCache[photo] = extra.shot; idb.set(photo, extra.shot).catch(() => { });
      photoUploads.push(photo); save('inv.photoUploads', photoUploads);
    }
    push({ type: 'sale', txid, loc, eid: atEvent() ? event.eid : undefined, pay, total, given: extra.given, change: extra.change, photo, lines: saleLines });
    if (atEvent()) {
      for (const l of lines) { const e = event.log[l.id] || (event.log[l.id] = { sold: 0, added: 0 }); e.sold += l.n; e[pay] = (e[pay] || 0) + l.n; e.money = (e.money || 0) + l.sum; }
      event.money = event.money || { cash: 0, card: 0 }; event.money[pay] += total; save('inv.event', event);
    }
    cart = []; saveCart(); m._locked = false; closeModal(); commit();
    toast(pay === 'cash' ? `Sale saved: ${money(total)} cash${extra.change ? `, ${money(extra.change)} change` : ''}` : `Sale saved: ${money(total)} by card`);
  };
  sheet.onclick = e => {
    const id = (e.target.closest('button') || {}).id || e.target.id;
    if (id === 'payCash') { step = 'cash'; draw(); }
    if (id === 'payCard') { step = 'card'; cardPhase = 'qr'; shot = null; draw(); }
    if (id === 'cardPaid') { cardPhase = 'photo'; draw(); }
    if (id === 'showQr') { stopCamera(); cardPhase = 'qr'; draw(); }
    if (id === 'coBack') { stopCamera(); step = 'choose'; draw(); }
    if (id === 'coCancel') { m._locked = false; closeModal(); }
    if (id === 'coAbort' && confirm("Cancel this card payment? Only do this if they didn't pay. The items stay in the sale.")) { stopCamera(); m._locked = false; closeModal(); }
    const gq = e.target.closest('[data-given]'); if (gq) { given = gq.dataset.given; draw(); }
    if (id === 'cashDone') { const g = parseFloat(given); if (!(g >= total) || g > total + 1000) { toast(g > total ? "That's more than $1,000 over the total. Check the amount they gave you" : 'Type the cash they gave you'); return; } finish('cash', { given: g, change: Math.round((g - total) * 100) / 100 }); }
    if (id === 'proofShoot') { const v = $('#pcam'); if (!v || !v.videoWidth) { toast('The camera is still starting'); return; } shot = resizeTo(v, v.videoWidth, v.videoHeight, 1000); stopCamera(); draw(); }
    if (id === 'proofRetake') { shot = null; draw(); }
    if (id === 'cardDone') { if (!shot) { toast('Take a photo of their confirmation first'); return; } finish('card', { shot }); }
  };
}

// ---------- transactions (laptop) ----------
PAGES.tx = g => {
  const r = report;
  const when = t => new Date(t * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  g.innerHTML = pageHead('Transactions', 'Every checkout from the tablets, newest first. Card sales have a photo of the buyer\'s payment confirmation.') + (!r ? '<p class="empty">Loading. This needs the center laptop.</p>' :
    (r.transactions || []).length ? `<table class="rtable txtable"><tr><th>When</th><th>Where</th><th>Bought</th><th>Total</th><th>Paid</th><th>Proof</th><th></th></tr>${r.transactions.map(t => `<tr class="${t.voided ? 'voided' : ''}">
      <td>${esc(when(t.t))}<div class="muted small">${esc(t.device)}</div></td><td>${esc(t.event || '')}</td>
      <td>${(t.lines || []).map(l => `${l.n} × ${esc(l.name)} <span class="muted small">(${l.left} left)</span>`).join('<br>')}</td>
      <td><b>${money(t.total) || '$0'}</b></td>
      <td>${t.pay === 'cash' ? `Cash<div class="muted small">gave ${money(t.given)}, change ${money(t.change) || '$0'}</div>` : 'Card'}</td>
      <td>${t.photo ? `<button class="proofthumb" data-proof="${esc(t.photo)}"><img src="${photoSrc(t.photo) || apiUrl('api/photo/' + t.photo + '.jpg')}" alt="Payment confirmation"></button>` : ''}</td>
      <td>${t.voided ? '<span class="muted small">Deleted, stock put back</span>' : `<button class="btn small danger" data-void="${esc(t.id)}">${ic('trash')}Delete</button>`}</td></tr>`).join('')}</table>`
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
  sell: () => { if (sess) { toast('Finish or cancel first'); return; } centerSell = !centerSell; save('inv.centerSell', centerSell); view = 'browse'; render(); toast(centerSell ? 'Selling: tap items to add them to the sale' : 'Selling is off'); },
  cardLink: () => {
    const v = prompt('Card payment link (shown as a QR code at checkout):', cardLink());
    if (v != null) { push({ type: 'setting', key: 'card_link', value: v.trim() === DEFAULT_CARD_LINK ? '' : v.trim() }); commit(); toast('Card link saved'); }
  },
});
renderCart();
