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
    if (!confirm(`Delete ${path.join(' / ')} from the inventory? This can't be undone.`)) return;
    push({ type: 'delete', id }); commit(); toast('Deleted');
  } else {
    const n = itemsUnder(path).length;
    if (!confirm(`Delete ${path.join(' / ')} and all ${plural(n, 'size')} in it? This can't be undone.`)) return;
    push({ type: 'delete_prefix', path });
    for (const d of [...drafts]) if (startsWith(d.split(SEP), path)) drafts.delete(d);
    commit(); toast('Deleted');
  }
};

// ---------- delete a checkout: its pieces go back into stock ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-void]'); if (!b) return;
  const t = ((report && report.transactions) || []).find(x => x.id === b.dataset.void); if (!t) return;
  const pcs = (t.lines || []).reduce((s, l) => s + l.n, 0);
  const kit = t.loc && t.loc !== 'center' && kits[t.loc] && kits[t.loc].active ? t.loc : 'center';
  const where = kit === 'center' ? 'the center' : 'the tablet at ' + (t.event || 'the event');
  if (!confirm(`Delete this ${money(t.total) || '$0'} ${t.pay} sale? ${plural(pcs, 'piece')} go back to ${where}${t.pay === 'cash' ? ', and give back the cash if they returned it' : '. Refund the card payment on Givebutter yourself'}.`)) return;
  push({ type: 'void_sale', txid: t.id, to: kit, lines: (t.lines || []).map(l => ({ id: l.id, n: l.n })), returns: (t.returns || []).length ? t.returns.map(l => ({ id: l.id, n: l.n })) : undefined });
  commit(); t.voided = true; render(); toast('Sale deleted. Stock put back');
  setTimeout(() => getReport(true).then(() => render()), 1500);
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
  if (IN_APP && !settings.server) return; // still connecting to the laptop
  if (!$('#modal').hidden) return;
  openLocation(true);
}

render();
setTimeout(maybeAskEvent, 300);

// ---------- laptop home: four big jobs and what needs a look ----------
PAGES.dhome = g => {
  const h = new Date().getHours();
  const low = Object.values(items).filter(i => i.qty <= settings.low && !shelved(i)).length;
  const noPrice = new Set(Object.values(items).filter(i => priceOf(i.path) == null && !shelved(i)).map(i => key(photoTarget(i)))).size;
  const tags = Object.values(tagQ).reduce((a, b) => a + b, 0);
  const todayEv = eventList().filter(e => e.date === todayStr());
  const out = Object.values(kits).filter(k => k.active).length;
  const toCount = Object.keys(attrs).filter(k => attrs[k].needcount).length;
  const empty = !Object.keys(items).length;
  const card = (act, icon, title, sub, cls) => `<button class="dcardbig ${cls}" data-act="${act}"><span class="dci">${ic(icon)}</span><b>${title}</b><span>${sub}</span></button>`;
  const look = [
    todayEv.length ? [`pEvents`, 'event', `${todayEv.map(e => esc(e.name)).join(', ')} ${todayEv.length === 1 ? 'is' : 'are'} today`] : null,
    out ? ['events', 'pack', `${plural(out, 'tablet')} out at an event`] : null,
    low ? ['low', 'warn', `${plural(low, 'item')} running low`] : null,
    noPrice ? ['pPrices', 'sell', `${plural(noPrice, 'thing')} with no price yet`] : null,
    typeof belowReorder === 'function' && belowReorder().length ? ['pStockReport', 'receive', `${plural(belowReorder().length, 'design')} at or below the reorder point`] : null,
    toCount ? ['pNeedCount', 'count', `${plural(toCount, 'thing')} ${toCount === 1 ? 'needs' : 'need'} a count`] : null,
    tags ? ['pTags', 'scan', `${plural(tags, 'sticker')} waiting to print`] : null,
  ].filter(Boolean);
  g.innerHTML = `<div class="dhome">
    <h1>${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}</h1>
    <p class="d-sub">What do you want to do?</p>
    ${empty ? `<button class="dseed" data-act="loadPacc"><b>Load PACC's inventory</b><span>Everything from the Palestine Day 2026 count, with prices, plus past events so packing hints work right away.</span></button>` : ''}
    <div class="dbig">
      ${card('gReceive', 'receive', 'Add stock', 'A box came in, or you made more', 'c1')}
      ${card('pEvents', 'event', 'Plan an event', 'Name it and pick the date', 'c2')}
      ${card('pSales', 'history', 'See sales', "What sold and what's running out", 'c3')}
      ${card('menu', 'gear', 'Settings', 'PIN, discounts and backups', 'c4')}
    </div>
    <h2>Needs a look</h2>
    ${look.length ? `<div class="dlook">${look.map(([a, i, t]) => `<button class="dlookrow" data-act="${a}">${ic(i)}<span>${t}</span>${ic('chev')}</button>`).join('')}</div>` : '<p class="dallgood">All good. Nothing needs a look right now.</p>'}
  </div>`;
};
// Things nobody knows the count of yet. Counting or adding stock clears them.
PAGES.needcount = g => {
  const rows = Object.keys(attrs).filter(k => attrs[k].needcount).map(k => k.split(SEP)).sort((a, b) => a.join('/').localeCompare(b.join('/')));
  g.innerHTML = pageHead('Needs a count', 'Nobody wrote down how many of these there are. Count them on the shelf, then use Count shelf or tap one to set it.') +
    (rows.length ? `<div class="dlook">${rows.map(p => `<button class="dlookrow" data-nav="${encP(p)}">${ic('count')}<span>${esc(p.join(' / '))}</span>${ic('chev')}</button>`).join('')}</div>` : '<p class="empty">Everything has been counted.</p>');
};
// One tap fills the laptop with PACC's own stock, prices and history. Safe to tap twice: each change
// has a fixed id, so the laptop skips anything it already has.
async function loadPacc() {
  if (Object.keys(items).length && !confirm("This adds PACC's Palestine Day 2026 inventory. Items you already have stay as they are. Go ahead?")) return;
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
