'use strict';
/* Stock Deck for volunteers: one question at a time.
   "What are they buying?" → "Which one?" (as many folders deep as needed) → "Which size?" →
   "Added. Add something else, or pay?" Scanning a tag jumps straight to "Added".
   Leaders (after the PIN) get the full tools instead. */

let gAdded = null; // what was just added: { name, ret }
// Off when the laptop picked the register (register.js) as the tablets' sell screen.
const guidedOn = () => !DESK && !isLeader() && !sess && view === 'browse' && !query.trim() && !(typeof registerOn === 'function' && registerOn());
const G_COLORS = ['#1F5A45', '#B5562E', '#3F5F93', '#7A4E8C', '#9C6B1F', '#2F7A84'];

// Is there anything under this folder to sell here (or, when they're bringing something back, at all)?
const gHas = path => itemsUnder(path).some(it => returning || stockHere(it.id) > 0);
const gLeft = it => stockHere(it.id) + backQty(it.id) - cartQty(it.id);

function guidedAdded(it) {
  gAdded = { name: tagTitle(it), ret: returning };
  nav = []; history.replaceState({ nav }, '');
}

let gLastCount = 0;
function renderGuided(g) {
  g.className = 'guided';
  const lines = cartLines(null), total = sumOf(lines);
  const pcs = lines.filter(l => !l.ret).reduce((s, l) => s + l.n, 0), back = lines.filter(l => l.ret).reduce((s, l) => s + l.n, 0);
  const bump = pcs + back > gLastCount; gLastCount = pcs + back; // the sale bar gives a little hop when something's added
  const saleText = [pcs ? plural(pcs, 'item') : '', back ? `${back} coming back` : ''].filter(Boolean).join(', ');
  const payLabel = total < 0 ? `Give back ${money(-total)}` : total === 0 && lines.length ? 'Finish' : `Pay ${money(total) || '$0'}`;
  let html = `<div class="gtop">
    ${nav.length || gAdded ? `<button class="gback" data-gback>${ic('arrowLeft')}Back</button>` : ''}
    <div class="gtools">
      <button class="gtool ${returning ? 'on' : ''}" data-gswap>${ic('back')}${returning ? 'Cancel swap' : 'Swap or return'}</button>
      ${lines.length ? '' : `<button class="gtool" data-gdon>${ic('sell')}Donation</button>`}
      <button class="gtool" data-gfind>${ic('scan')}Check stock</button>
    </div>
    ${lines.length ? `<div class="gsale${bump ? ' bump' : ''}"><span>${esc(saleText)}</span><button class="gpay" data-gpay>${payLabel}</button></div>` : ''}
  </div>`;
  if (gAdded) {
    const a = gAdded;
    html += `<section class="gstep gdone">
      <span class="gcheck ${a.ret ? 'ret' : ''}">${a.ret ? ic('back') : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'}</span>
      <h1>${a.ret ? 'Coming back:' : 'Added'} ${esc(a.name)}</h1>
      <p>${lines.length ? `${esc(saleText)}${total ? `, ${total < 0 ? 'they get back ' + money(-total) : money(total)}` : ''}` : ''}</p>
      <div class="gbig2">
        <button class="gbtn ghost" data-gmore>${a.ret ? 'Pick what they take instead' : 'Add something else'}</button>
        <button class="gbtn go" data-gpay>${a.ret ? (total < 0 ? `Give back ${money(-total)}` : 'Finish') : `That's all. ${payLabel}`}</button>
      </div>
      <button class="linkbtn gundo" data-gundo>Undo, take it off</button>
    </section>`;
    g.innerHTML = html; return;
  }
  const atDesign = nav.length && isDesignPath(nav);
  if (atDesign) {
    const sizes = itemsUnder(nav).filter(it => it.path.length === nav.length + 1).sort((a, b) => cmpName(last(a.path), last(b.path)));
    const pr = priceOf(nav.concat(last(sizes[0] ? sizes[0].path : [])));
    html += `<section class="gstep"><h1>${returning ? 'Which size are they bringing back?' : 'Which size?'} <small>${esc(last(nav))}${pr != null ? `, ${money(pr)}` : ''}</small></h1>
      <div class="gsizes">${sizes.map(it => {
        const left = gLeft(it), off = !returning && left <= 0;
        return `<button class="gsize ${off ? 'off' : left <= 3 && !returning ? 'low' : ''}" data-gadd="${it.id}" ${off ? 'disabled' : ''}><b>${esc(last(it.path))}</b><span>${returning ? '' : off ? 'None left' : left + ' left'}</span></button>`;
      }).join('')}</div></section>`;
    g.innerHTML = html; return;
  }
  const kids = children(nav).filter(c => gHas(nav.concat(c.name)));
  const q = !nav.length ? (returning ? 'What are they bringing back?' : 'What are they buying?') : (returning ? 'Which one are they bringing back?' : 'Which one?');
  if (!kids.length) {
    html += `<section class="gstep"><h1>${q}</h1><p class="gempty">${atEvent() ? `Nothing is packed for ${esc(event.name)} yet. Ask a leader to pack the box.` : 'Nothing in stock here. Ask a leader to add stock.'}</p></section>`;
    g.innerHTML = html; return;
  }
  if (!nav.length) {
    html += `<section class="gstep"><h1>${q}</h1><div class="gcats n${Math.min(kids.length, 4)}">${kids.map((c, i) => {
      const p = [c.name], n = new Set(itemsUnder(p).filter(it => returning || stockHere(it.id) > 0).map(it => key(photoTarget(it)))).size; // designs, not sizes
      return `<button class="gcat" style="background:${G_COLORS[i % G_COLORS.length]}" data-gnav="${encP(p)}">${typeof picSvg === 'function' ? picSvg(picFor(p), 'gcic') : ''}<b>${esc(c.name)}</b><span>${plural(n, 'thing')} to pick from</span></button>`;
    }).join('')}</div></section>`;
  } else {
    html += `<section class="gstep"><h1>${q} <small>${esc(last(nav))}</small></h1><div class="gitems">${kids.map(c => {
      const p = nav.concat(c.name);
      if (c.leaf && !c.sub) {
        const it = c.leaf, left = gLeft(it), pr = priceOf(it.path), off = !returning && left <= 0;
        return `<button class="gitem ${off ? 'off' : ''}" data-gadd="${it.id}" ${off ? 'disabled' : ''}><span class="gart">${artInner(it.path, false)}</span><span class="gtxt"><b>${esc(c.name)}</b><span>${pr != null ? money(pr) : 'No price'}${returning ? '' : `<em>${off ? 'None left' : left + ' left'}</em>`}</span></span></button>`;
      }
      const design = isDesignPath(p), pr = priceOf(itemsUnder(p)[0] ? itemsUnder(p)[0].path : p);
      const sub = design ? itemsUnder(p).filter(it => returning || stockHere(it.id) > 0).map(it => last(it.path)).sort(cmpName).join(' ') : plural(children(p).filter(k => gHas(p.concat(k.name))).length, 'kind');
      return `<button class="gitem" data-gnav="${encP(p)}"><span class="gart">${artInner(p, true)}</span><span class="gtxt"><b>${esc(c.name)}</b><span>${design && pr != null ? money(pr) : ''}<em>${esc(sub)}</em></span></span></button>`;
    }).join('')}</div></section>`;
  }
  g.innerHTML = html;
  // going back slides in from the left, going deeper from the right
  const depth = nav.length + (gAdded ? 9 : 0), st = g.querySelector('.gstep');
  if (st && depth < gDepth) st.classList.add('rev');
  gDepth = depth;
}
let gDepth = 0;

document.addEventListener('click', e => {
  if (!guidedOn()) return;
  const t = e.target.closest('[data-gnav],[data-gadd],[data-gback],[data-gmore],[data-gpay],[data-gundo],[data-gswap],[data-gdon],[data-gfind]');
  if (!t) return;
  if (t.dataset.gnav) { navigate(decP(t.dataset.gnav)); return; }
  if (t.dataset.gadd) { addToCart(t.dataset.gadd); return; }
  if ('gback' in t.dataset) { if (gAdded) { gAdded = null; navigate([]); } else navigate(nav.slice(0, -1)); return; }
  if ('gmore' in t.dataset) { gAdded = null; navigate([]); return; }
  if ('gundo' in t.dataset) {
    const l = cart[cart.length - 1];
    if (l) { l.n--; if (l.n <= 0) cart.pop(); saveCart(); }
    gAdded = null; navigate([]); toast('Taken off'); return;
  }
  if ('gpay' in t.dataset) { gAdded = null; navigate([]); openCheckout(); return; }
  if ('gswap' in t.dataset) { returning = !returning; gAdded = null; navigate([]); if (returning) toast("Pick what they're bringing back"); return; }
  if ('gdon' in t.dataset) { openCheckout({ donationOnly: true }); return; }
  if ('gfind' in t.dataset) { const s = $('#search'); s.focus(); toast('Type a name, or scan a tag'); }
});
