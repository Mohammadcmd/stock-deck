'use strict';
// Stage bar, packing screen and drawn pictures (3.13).
// A tablet is always in one of three places, and the bar at the top says which:
//   center  - selling from the shelves at the center
//   pack    - step 1: getting ready for an event (packing the box)
//   sell    - step 2: at the event, selling from the box
// Step 3 ("Back at center") is the summary that ends the event.

// ---------- the stage bar ----------
function stageNow() {
  if (DESK) return null;
  if (!atEvent()) return 'center';
  return sess && sess.kind === 'pack' ? 'pack' : 'sell';
}
let lastStage = null;
function renderStage() {
  const el = $('#stage'); if (!el) return;
  const st = stageNow();
  document.body.dataset.stage = st || '';
  if (!st || sess && sess.kind !== 'pack') { el.hidden = true; return; } // receiving/counting keep their own bar
  el.hidden = false;
  const changed = lastStage !== null && lastStage !== st; lastStage = st;
  // A slim strip like Square/Shopify: where this tablet is, as a status pill, plus the one or two actions that make sense now.
  const steps = [['pack', 'Pack'], ['sell', 'Sell'], ['back', 'Wrap up']];
  const stepper = st === 'center' ? '' : `<ol class="steps" aria-label="Event steps">${steps.map(([k, t], i) => {
    const done = st === 'sell' && k === 'pack', now = k === st;
    return `<li class="${now ? 'now' : done ? 'done' : ''}" ${now ? 'aria-current="step"' : ''}><i>${done ? '✓' : i + 1}</i><span>${t}</span></li>`;
  }).join('')}</ol>`;
  let pill, text, acts = '';
  if (st === 'center') {
    pill = '<span class="spill gray"><i></i>At the center</span>';
    text = 'Selling from the shelves here';
    acts = `<button class="btn small" data-act="event">${ic('event')}Go to an event</button>`;
  } else if (st === 'pack') {
    pill = `<span class="spill blue"><i></i>Packing</span>`;
    text = `${esc(event.name)}. Tap what goes in the box, then Done packing`;
  } else {
    const n = Object.values(kits[MY_KIT]?.stock || {}).reduce((a, x) => a + Math.max(0, x), 0);
    pill = `<span class="spill green"><i></i>Selling</span>`;
    text = `${esc(event.name)}. ${plural(n, 'piece')} in the box`;
    acts = `<button class="btn small" data-act="packMore">${ic('pack')}Pack more</button><button class="btn small" data-act="eventEnd">${ic('home')}Back at center</button>`;
  }
  el.className = `stage s-${st}${changed ? ' swap' : ''}`;
  el.innerHTML = `<div class="srow">${pill}<span class="stext">${text}</span>${stepper}<span class="sacts">${acts}</span></div>`;
}

// ---------- step 1: the packing screen ----------
let pkCat = null, pkTap = null, pkFresh = true;
const packOn = () => !DESK && atEvent() && sess && sess.kind === 'pack' && view === 'browse' && !query.trim();
function packCats() {
  return children([]).map(c => c.name).filter(n => itemsUnder([n]).some(it => !shelved(it) && (it.qty > 0 || sess.counts[it.id])));
}
function renderPacking(g) {
  g.className = 'packing';
  const cats = packCats();
  if (!cats.includes(pkCat)) { pkCat = cats[0] || null; pkFresh = true; }
  const pcs = Object.values(sess.counts).reduce((a, b) => a + b, 0);
  const sugg = Object.values(items).some(it => !sess.counts[it.id] && it.qty > 0 && packSuggestion(it.id) > 0);
  // group: folder under the category -> design -> sizes
  const its = pkCat ? itemsUnder([pkCat]).filter(it => !shelved(it) && (it.qty > 0 || sess.counts[it.id])) : [];
  const designs = new Map();
  for (const it of its) {
    const d = isSize(last(it.path)) ? it.path.slice(0, -1) : it.path, k = key(d);
    if (!designs.has(k)) designs.set(k, { path: d, sizes: [] });
    designs.get(k).sizes.push(it);
  }
  const groups = new Map();
  for (const d of designs.values()) {
    const gname = d.path.length > 2 ? d.path.slice(1, -1).join(' / ') : '';
    if (!groups.has(gname)) groups.set(gname, []);
    groups.get(gname).push(d);
  }
  const chip = it => {
    const c = sess.counts[it.id] || 0, s = packSuggestion(it.id), sz = isSize(last(it.path)) ? last(it.path) : 'Add';
    return `<span class="pchipw ${c ? 'has' : ''}">${c ? `<button class="pminus" data-pkm="${it.id}" aria-label="One less">−</button>` : ''}<button class="pchip ${c ? 'on' : ''} ${c > it.qty ? 'over' : ''} ${pkTap === it.id ? 'pop' : ''}" data-pk="${it.id}" aria-label="${esc(sz)}: ${c} in the box">
      <b>${esc(sz)}</b>${c ? `<em>${c}</em>` : ''}<small>${it.qty} here${s ? `<br>take ${s}` : ''}</small></button></span>`;
  };
  g.innerHTML = `<section class="gstep pstep ${pkFresh ? '' : 'still'}">
    <h1>What's going in the box?</h1>
    <p class="plead">Tap a size once for each piece you put in. The small number shows how many are on the shelf${sugg ? ', and how many past events say to take' : ''}.</p>
    ${sugg ? `<button class="psugg" data-pksugg>${ic('pack')}Fill in the suggested amounts</button>` : ''}
    <div class="ptabs">${cats.map(c => `<button class="ptab ${c === pkCat ? 'on' : ''}" data-pkcat="${esc(c)}">${picSvg(picFor([c]), 'ticon')}${esc(c)}</button>`).join('')}</div>
    ${[...groups.entries()].map(([gname, ds]) => `${gname ? `<h2 class="pgroup">${esc(gname)}</h2>` : ''}<div class="plist">${ds.sort((a, b) => cmpName(last(a.path), last(b.path))).map(d => {
      const pr = priceOf(d.sizes[0].path);
      return `<div class="prow"><span class="gart">${artInner(d.path, true)}</span><div class="pname"><b>${esc(last(d.path))}</b><span>${pr != null ? money(pr) : ''}</span></div>
        <div class="pchips">${d.sizes.sort((a, b) => cmpName(last(a.path), last(b.path))).map(chip).join('')}</div></div>`;
    }).join('')}</div>`).join('') || '<p class="empty">Nothing at the center to pack.</p>'}
  </section>
  <div class="pfoot"><button class="pcancel" data-pkcancel>Not going after all</button>
    <div class="pcount"><b>${plural(pcs, 'piece')}</b><span>in the box</span></div>
    <button class="pdone" data-pkdone ${pcs ? '' : 'disabled'}>Done packing${ic('arrowRight')}</button></div>`;
  pkFresh = false; pkTap = null;
}
function finishPacking() {
  let n = 0;
  for (const [id, c] of Object.entries(sess.counts)) if (items[id] && c > 0) { push({ type: 'move', id, n: c, from: 'center', to: MY_KIT, eid: event && event.eid }); n += c; }
  sess = null; saveSess(); recompute(); commit(); navigate([]);
  celebrate('Packing done', `${plural(n, 'piece')} packed for ${event.name}. You can start selling.`);
}
// A yes/no question that works everywhere (some browsers block confirm()).
function askYesNo(title, text, yes, onYes) {
  openModal(() => {
    $('#sheet').innerHTML = head(title) + `<p>${text}</p><div class="row gap"><button class="btn" data-close>No, go back</button><button class="btn primary grow" id="askYes">${esc(yes)}</button></div>`;
  }, null, false);
  $('#sheet').onclick = e => { if (e.target.closest('#askYes')) { closeModal(); onYes(); } };
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-pk],[data-pkm],[data-pkcat],[data-pksugg],[data-pkdone],[data-pkcancel]');
  if (!t || !packOn()) return;
  e.stopPropagation();
  const d = t.dataset;
  if (d.pk) { pkTap = d.pk; sess.counts[d.pk] = (sess.counts[d.pk] || 0) + 1; saveSess(); vibrate(15); render(); return; }
  if (d.pkm) { const c = (sess.counts[d.pkm] || 0) - 1; if (c > 0) sess.counts[d.pkm] = c; else delete sess.counts[d.pkm]; saveSess(); render(); return; }
  if (d.pkcat != null) { pkCat = d.pkcat; pkFresh = true; render(); $('#main').scrollTop = 0; return; }
  if ('pksugg' in d) {
    let n = 0;
    for (const it of Object.values(items)) { const s = packSuggestion(it.id); if (s > 0 && !sess.counts[it.id] && it.qty > 0 && !shelved(it)) { sess.counts[it.id] = Math.min(s, it.qty); n += sess.counts[it.id]; } }
    saveSess(); pkFresh = true; render(); toast(`Added ${plural(n, 'piece')} from past events. Change any number you like.`); return;
  }
  if ('pkdone' in d) { finishPacking(); return; }
  if ('pkcancel' in d) {
    askYesNo('Not going after all?', `Nothing has left the center yet. This stops getting ready for ${esc(event.name)} and goes back to selling at the center.`, 'Yes, stop', () => {
      push({ type: 'kit_info', loc: MY_KIT, active: false });
      sess = null; saveSess(); event = null; save('inv.event', null); invChosen = true; try { sessionStorage.setItem('sd.inv', '1'); } catch (er) { }
      commit(); navigate([]); toast('Back to selling at the center');
    });
  }
}, true);
Object.assign(ACT, {
  packMore: () => { if (sess) return; sess = { kind: 'pack', counts: {}, started: Date.now() }; saveSess(); pkFresh = true; view = 'browse'; navigate([]); if (apiUrl('api/report')) getReport(true).then(() => render()).catch(() => { }); },
});
