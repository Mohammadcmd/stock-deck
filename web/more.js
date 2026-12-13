// Stock Deck: easy Back, pull down to refresh, delete buttons, and app updates.

Object.assign(ICON, {
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5.5M14 11v5.5"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4v4.5H15"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
});

// ---------- Back: a big button at the bottom, the Android back button, or a swipe from the left edge ----------
function canGoBack() {
  if (typeof guidedOn === 'function' && guidedOn()) return false; // the guided screens have their own Back
  if (DESK) return nav.length > 0 || !!query.trim() || view !== 'dhome';
  return nav.length > 0 || !!query.trim() || view !== 'browse';
}
function goBack() {
  if (!$('#modal').hidden) { if (!$('#modal')._locked) closeModal(); return; }
  if (query.trim()) { query = ''; $('#search').value = ''; render(); return; }
  if (view !== 'browse') { view = DESK ? 'dhome' : 'browse'; render(); $('#main').scrollTop = 0; return; }
  if (nav.length) navigate(nav.slice(0, -1));
  else if (DESK) { view = 'dhome'; render(); }
}
function renderFab() {
  let b = $('#fabBack');
  if (!b) {
    b = document.createElement('button'); b.id = 'fabBack'; b.className = 'fabback';
    b.innerHTML = `${ic('arrowLeft')}<span>Back</span>`; b.setAttribute('aria-label', 'Back');
    b.onclick = goBack; document.body.appendChild(b);
  }
  b.hidden = !canGoBack();
  // Sit above the session bar and the sale panel when those are at the bottom.
  const cb = $('#countBar'), ca = $('#cart');
  let bottom = 20;
  if (cb && !cb.hidden) bottom += cb.offsetHeight;
  if (ca && !ca.hidden && window.innerWidth < 1000) bottom += ca.offsetHeight;
  b.style.bottom = bottom + 'px';
}
window.addEventListener('resize', () => renderFab());
(function swipeBack() {
  let x0 = null, y0 = 0;
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    x0 = e.touches.length === 1 && t.clientX < 40 && $('#modal').hidden ? t.clientX : null; y0 = t.clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 == null) return;
    const t = e.changedTouches[0];
    if (t.clientX - x0 > 90 && Math.abs(t.clientY - y0) < 60 && canGoBack()) goBack();
    x0 = null;
  }, { passive: true });
})();
document.addEventListener('keydown', e => {
  if (e.key === 'Backspace' && e.altKey) { e.preventDefault(); goBack(); }
});

// ---------- pull down at the top to refresh ----------
async function refreshAll() {
  const ok = await sync();
  if (typeof getReport === 'function' && apiUrl('api/report')) await getReport(true);
  recompute(); render();
  return ok;
}
(function pullToRefresh() {
  const main = $('#main');
  const ind = document.createElement('div'); ind.id = 'ptr'; ind.innerHTML = `${ic('refresh')}<span></span>`;
  document.body.appendChild(ind);
  let y0 = null, dy = 0, busy = false;
  const show = (h, txt) => { ind.style.transform = `translate(-50%, ${h - 56}px)`; ind.style.opacity = h > 8 ? 1 : 0; $('span', ind).textContent = txt; };
  const reset = () => { ind.classList.remove('spin'); ind.style.transition = 'transform .2s, opacity .2s'; show(0, ''); };
  main.addEventListener('touchstart', e => {
    if (busy || e.touches.length !== 1 || main.scrollTop > 0 || !$('#modal').hidden) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; ind.style.transition = 'none';
  }, { passive: true });
  main.addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy <= 0 || main.scrollTop > 0) { show(0, ''); return; }
    if (e.cancelable) e.preventDefault();
    const h = Math.min(dy * 0.5, 110);
    show(h, h > 70 ? 'Let go to refresh' : 'Pull to refresh');
  }, { passive: false });
  main.addEventListener('touchend', async () => {
    if (y0 == null) return; y0 = null;
    if (Math.min(dy * 0.5, 110) <= 70) { reset(); return; }
    busy = true; ind.style.transition = 'transform .15s'; show(76, 'Refreshing'); ind.classList.add('spin');
    const ok = await refreshAll();
    busy = false; reset();
    toast(ok ? 'Up to date' : (IN_APP ? "Can't reach the center laptop. Showing what's saved on this tablet." : "Can't reach Stock Deck"));
  });
})();

// ---------- delete buttons on the laptop list ----------
ACT.delFor = el => {
  const path = decP(el.dataset.p);
  if (el.dataset.single) {
    const id = Object.keys(items).find(k => key(items[k].path) === key(path));
    if (!id) return;
    askYesNo(`Delete ${esc(last(path))}?`, `${esc(path.join(' / '))} comes out of the inventory. This can't be undone.`, 'Delete', () => { push({ type: 'delete', id }); commit(); toast('Deleted'); });
  } else {
    const n = itemsUnder(path).length;
    askYesNo(`Delete ${esc(last(path))}?`, `${esc(path.join(' / '))} and all ${plural(n, 'size')} in it come out of the inventory. This can't be undone.`, 'Delete', () => {
      push({ type: 'delete_prefix', path });
      for (const d of [...drafts]) if (startsWith(d.split(SEP), path)) drafts.delete(d);
      commit(); toast('Deleted');
    });
  }
};

// ---------- delete a checkout: its pieces go back into stock ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-void]'); if (!b) return;
  const t = ((report && report.transactions) || []).find(x => x.id === b.dataset.void); if (!t) return;
  const pcs = (t.lines || []).reduce((s, l) => s + l.n, 0);
  const kit = t.loc && t.loc !== 'center' && kits[t.loc] && kits[t.loc].active ? t.loc : 'center';
  const where = kit === 'center' ? 'the center' : 'the tablet at ' + (t.event || 'the event');
  askYesNo(`Delete this ${esc(money(t.total) || '$0')} ${esc(t.pay)} sale?`, `${plural(pcs, 'piece')} go back to ${esc(where)}${t.pay === 'cash' ? '. Give back the cash if they returned it.' : '. Refund the card payment on Givebutter yourself.'}`, 'Delete sale', () => {
    push({ type: 'void_sale', txid: t.id, to: kit, lines: (t.lines || []).filter(l => items[l.id]).map(l => ({ id: l.id, n: l.n })), returns: (t.returns || []).length ? t.returns.map(l => ({ id: l.id, n: l.n })) : undefined });
    commit(); t.voided = true; render(); toast('Sale deleted. Stock put back');
    setTimeout(() => getReport(true).then(() => render()), 1500);
  });
});

// ---------- updates ----------
let pageBuild = null, laptopBuild = 0;
function tabletBuild() { try { return NATIVE && NATIVE.build ? +NATIVE.build() : 0; } catch (e) { return 0; } }
function tabletUpdate() { return IN_APP && tabletBuild() > 0 && laptopBuild > tabletBuild(); }
function onSyncInfo(j) {
  if (!j || !j.build) return;
  laptopBuild = j.apk_build || j.build;
  // The laptop screen comes from the laptop: when it has updated itself, load the new screen.
  if (!IN_APP) { if (pageBuild == null) pageBuild = j.build; else if (pageBuild !== j.build && !sess && $('#modal').hidden) location.reload(); }
  renderUpdChip();
}
function renderUpdChip() {
  let c = $('#updChip');
  if (!tabletUpdate()) { if (c) c.remove(); return; }
  if (!c) { c = document.createElement('button'); c.id = 'updChip'; c.className = 'updchip'; c.onclick = installTabletUpdate; $('#syncPill').before(c); }
  c.textContent = 'Update the app';
}
function installTabletUpdate() {
  const url = apiUrl('apk');
  if (!url) { toast('Connect to the center laptop first'); return; }
  if (sess || (typeof cart !== 'undefined' && cart.length)) { toast('Finish the sale or session first'); return; }
  if (pending.length) { sync(); toast(`Sending ${plural(pending.length, 'change')} first. Try again in a moment`); return; }
  if (NATIVE && NATIVE.installUpdate) { NATIVE.installUpdate(url); toast('Downloading the update. Tap Install when Android asks'); }
  else location.href = url;
}
function updateBox(u) {
  const when = u.checked ? new Date(u.checked * 1000).toLocaleString() : 'not yet';
  const newer = u.latest && u.latest > u.build;
  return `<div class="laptopbox"><h3>Updates</h3>
    <p>${u.build ? `Version ${esc(u.version)} (build ${u.build})` : 'Development copy'}. ${newer ? `<b>Version ${esc(u.latest_version)} is ready.</b>` : u.latest ? 'This is the newest version.' : ''}</p>
    ${u.error ? `<p class="down small">${esc(u.error)}</p>` : ''}
    <label class="check"><input type="checkbox" id="upAuto" ${u.auto ? 'checked' : ''}> Install updates from GitHub by themselves</label>
    <p class="muted small">Checked ${esc(when)}. Stock Deck looks every 6 hours, waits until nobody is in the middle of a sale, then restarts in a few seconds. Tablets then show "Update the app".</p>
    <div class="row gap"><button class="btn" id="upCheck">Check now</button>${newer && u.can_install ? '<button class="btn primary" id="upInstall">Update now</button>' : ''}</div></div>`;
}
function updateAction(install, btn) {
  if (btn) { btn.disabled = true; btn.textContent = install ? 'Updating' : 'Checking'; }
  net('api/update', { method: 'POST', timeout: 40000, body: JSON.stringify({ check: true, install }) }).then(r => r.json()).then(u => {
    if (install && u.latest > u.build) { closeModal(); toast('Updating. Stock Deck restarts in a few seconds'); return; }
    toast(u.error ? u.error : (u.latest > u.build ? `Version ${u.latest_version} is ready` : 'Stock Deck is up to date'));
    closeModal(); openMenu();
  }).catch(() => toast("Couldn't check for updates"));
}

// ---------- packing hints: how many of each sold at the last few events ----------
let packSugg = null, packSuggAt = -1;
function packSuggestion(id) {
  if (typeof report === 'undefined' || !report || !report.events) return 0;
  if (packSuggAt !== reportAt) {
    packSuggAt = reportAt; packSugg = {};
    const past = report.events.filter(e => e.sold > 0 && !e.active).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 5);
    for (const e of past) for (const it of e.items || []) if (it.id && it.sold > 0) packSugg[it.id] = (packSugg[it.id] || 0) + it.sold;
    for (const k in packSugg) packSugg[k] = Math.ceil(packSugg[k] / past.length * 1.25); // average, plus a little extra
  }
  return (packSugg && packSugg[id]) || 0;
}
const _startSess = startSess;
startSess = function (kind) { _startSess(kind); if (kind === 'pack' && apiUrl('api/report')) getReport(true).then(() => render()).catch(() => { }); };

// ---------- tablets open on "What event is this for?" ----------
let invChosen = false;
try { invChosen = sessionStorage.getItem('sd.inv') === '1'; } catch (e) { }
function maybeAskEvent() {
  if (DESK || atEvent() || invChosen || sess) return;
  if (typeof kioskOn === 'function' && sellScreen() === 'simple') return; // 3.17: the start screen asks instead
  if (IN_APP && !settings.server) return; // still connecting to the laptop
  if (!$('#modal').hidden) return;
  openLocation(true);
}

render();
setTimeout(maybeAskEvent, 300);

// ---------- laptop home: four big jobs and what needs a look ----------
// Laptop Home (3.16): Shopify-style. Today's numbers, what needs doing, quick actions, what's coming up.
PAGES.dhome = g => {
  const low = Object.values(items).filter(i => i.qty <= settings.low && !shelved(i)).length;
  const noPrice = new Set(Object.values(items).filter(i => priceOf(i.path) == null && !shelved(i)).map(i => key(photoTarget(i)))).size;
  const tags = Object.values(tagQ).reduce((a, b) => a + b, 0);
  const evs = eventList(), today = todayStr();
  const todayEv = evs.filter(e => e.date === today), soon = evs.filter(e => e.date >= today).slice(0, 3);
  const out = Object.values(kits).filter(k => k.active).length;
  const toCount = Object.keys(attrs).filter(k => attrs[k].needcount).length;
  const below = typeof belowReorder === 'function' ? belowReorder().length : 0;
  const empty = !Object.keys(items).length;
  const fmt$ = v => typeof svMoney === 'function' ? svMoney(v) : (money(v) || '$0');
  // numbers from the sales log
  const now = new Date(), mid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000, wk = Date.now() / 1000 - 7 * 86400, wk2 = wk - 7 * 86400;
  let tM = 0, tN = 0, wM = 0, wN = 0, pM = 0;
  const txT = new Set();
  for (const [t, id, n, price] of (report && report.log) || []) {
    const m = price != null ? n * price : 0;
    if (t >= mid) { tM += m; tN += n; txT.add(Math.round(t)); }
    if (t >= wk) { wM += m; wN += n; } else if (t >= wk2) pM += m;
  }
  let stockV = 0; for (const it of Object.values(items)) { const p = priceOf(it.path); if (p != null && !shelved(it)) stockV += Math.max(0, it.qty) * p; }
  const ch = pM > 0 ? Math.round((wM - pM) / pM * 100) : null;
  const kpi = (act, label, val, sub, tone = '') => `<button class="kpi" data-act="${act}"><span>${label}</span><b>${val}</b><small class="${tone}">${sub}</small></button>`;
  const r = report;
  const look = [
    todayEv.length ? ['pEvents', 'event', 'info', `${todayEv.map(e => esc(e.name)).join(', ')} ${todayEv.length === 1 ? 'is' : 'are'} today`, ''] : null,
    out ? ['events', 'pack', 'info', `${plural(out, 'tablet')} out at an event`, 'See what they took'] : null,
    below ? ['pStockReport', 'receive', 'warn', `${plural(below, 'design')} at or below the reorder point`, 'Order more'] : null,
    low ? ['low', 'warn', 'warn', `${plural(low, 'item')} running low`, 'Review'] : null,
    noPrice ? ['pPrices', 'sell', 'warn', `${plural(noPrice, 'product')} with no price`, 'Add prices'] : null,
    toCount ? ['pNeedCount', 'count', 'warn', `${plural(toCount, 'product')} ${toCount === 1 ? 'needs' : 'need'} a count`, 'Count them'] : null,
    tags ? ['pTags', 'scan', 'info', `${plural(tags, 'sticker')} waiting to print`, 'Print'] : null,
  ].filter(Boolean);
  const quick = [['pItems', 'plus', 'Add product', 'dhAdd'], ['gReceive', 'receive', 'Add stock'], ['pEvents', 'event', 'Plan an event', 'dhEvent'], ['pPOs', 'list', 'Create purchase order'], ['pTags', 'scan', 'Print stickers']];
  g.innerHTML = pageHead('Home', now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }),
    `<button class="btn" data-act="pSales">${ic('history')}View sales</button><button class="btn primary" data-dhadd>${ic('plus')}Add product</button>`) + `
    ${empty ? `<section class="pcard dseedcard"><div><h2>Set up the store</h2><p>Load everything from PACC's Palestine Day 2026 count, with prices and past events, so packing suggestions and reports work right away.</p></div><button class="btn primary" data-act="loadPacc">Load PACC's inventory</button></section>` : ''}
    <div class="kpis">
      ${kpi('pSales', "Today's sales", r ? fmt$(tM) : '…', r ? (txT.size ? `${plural(txT.size, 'sale')}, ${plural(tN, 'piece')}` : 'No sales yet today') : 'Loading')}
      ${kpi('pSales', 'Last 7 days', r ? fmt$(wM) : '…', ch == null ? 'Nothing to compare yet' : `${ch >= 0 ? '↑' : '↓'} ${Math.abs(ch)}% from the week before`, ch == null ? '' : ch >= 0 ? 'up' : 'down')}
      ${kpi('pSales', 'Pieces sold, 7 days', r ? String(wN) : '…', 'Center and events')}
      ${kpi('pStockReport', 'Stock value', fmt$(stockV), 'At sale price')}
    </div>
    <div class="dcols">
      <section class="pcard"><div class="pcard-h"><h2>Needs a look</h2>${look.length ? `<span class="badge ${look.some(x => x[2] === 'warn') ? 'warn' : 'info'}">${look.length}</span>` : ''}</div>
        ${look.length ? `<div class="tasks">${look.map(([a, i, tone, t, cta]) => `<button class="task" data-act="${a}"><span class="tico ${tone}">${ic(i)}</span><span class="ttxt">${t}</span>${cta ? `<span class="tcta">${cta}</span>` : ''}${ic('chev')}</button>`).join('')}</div>`
          : `<div class="dempty small"><span class="tico ok">${ic('count')}</span><p>You're all caught up.</p></div>`}</section>
      <div class="dside">
        <section class="pcard"><div class="pcard-h"><h2>Quick actions</h2></div><div class="quick">${quick.map(([a, i, t, alt]) => `<button class="qa" ${alt === 'dhAdd' ? 'data-dhadd' : alt === 'dhEvent' ? 'data-dhevent' : `data-act="${a}"`}>${ic(i)}<span>${t}</span></button>`).join('')}</div></section>
        <section class="pcard"><div class="pcard-h"><h2>Coming up</h2><button class="linkbtn" data-act="pEvents">All events</button></div>
          ${soon.length ? `<div class="soon">${soon.map(e => { const d = new Date(e.date + 'T12:00'); return `<button class="soonrow" data-act="pEvents"><span class="cal"><small>${d.toLocaleDateString([], { month: 'short' })}</small><b>${d.getDate()}</b></span><span><b>${esc(e.name)}</b><small>${e.date === today ? 'Today' : esc(fmtDate(e.date))}</small></span></button>`; }).join('')}</div>`
            : `<p class="muted small">Nothing planned. <button class="linkbtn" data-dhevent>Plan an event</button></p>`}</section>
      </div>
    </div>`;
  if (!r || Date.now() - reportAt > 30000) getReport(true).then(x => { if (x && view === 'dhome') PAGES.dhome($('#grid')); }).catch(() => { });
};
document.addEventListener('click', e => {
  if (view !== 'dhome' || e.target.closest('#sheet')) return;
  if (e.target.closest('[data-dhadd]')) { e.stopPropagation(); if (typeof itAddProduct === 'function') itAddProduct(''); else { view = 'browse'; navigate([]); openAdd({}); } }
  else if (e.target.closest('[data-dhevent]')) { e.stopPropagation(); if (typeof openEventEdit === 'function') openEventEdit(null); }
}, true);
// Things nobody knows the count of yet. Counting or adding stock clears them.
PAGES.needcount = g => {
  const rows = Object.keys(attrs).filter(k => attrs[k].needcount).map(k => k.split(SEP)).sort((a, b) => a.join('/').localeCompare(b.join('/')));
  g.innerHTML = pageHead('Needs a count', 'Nobody wrote down how many of these there are. Count them on the shelf, then use Count shelf or tap one to set it.') +
    (rows.length ? `<div class="dlook">${rows.map(p => `<button class="dlookrow" data-nav="${encP(p)}">${ic('count')}<span>${esc(p.join(' / '))}</span>${ic('chev')}</button>`).join('')}</div>` : '<p class="empty">Everything has been counted.</p>');
};
// One tap fills the laptop with PACC's own stock, prices and history. Safe to tap twice: each change
// has a fixed id, so the laptop skips anything it already has.
async function loadPacc(sure) {
  if (Object.keys(items).length && sure !== true) { askYesNo("Add PACC's inventory?", "This adds the Palestine Day 2026 inventory. Items you already have stay as they are.", 'Add it', () => loadPacc(true)); return; }
  let data;
  try { data = await (await fetch('pacc_seed.json', { cache: 'no-store' })).json(); } catch (e) { toast("Couldn't read the PACC list. Try again."); return; }
  const have = new Set(Object.values(items).map(it => key(it.path)));
  const skip = new Set();
  for (const o of data.ops) {
    if (o.type === 'upsert' && have.has(key(o.path))) { skip.add(o.id); continue; }
    if (o.id && skip.has(o.id)) continue;
    pending.push(Object.assign({}, o));
  }
  commit(); toast("PACC's inventory is loading. It takes a few seconds.");
}
Object.assign(ACT, {
  dHome: () => openPage('dhome'),
  pNeedCount: () => openPage('needcount'),
  loadPacc,
  deskMore: () => { deskMore = !deskMore; save('inv.deskMore', deskMore); render(); },
});
if (DESK && view === 'dhome') render();
