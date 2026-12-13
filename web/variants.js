'use strict';
// Shopify-style "add a product" (3.15): a name, a price, then Options (sizes and colors) and a live grid
// of every combination with how many you have. One color = one design ("Rooted Tee (Black)"), each with its sizes.
// Opened on an existing design it adds new sizes or new colors next to what's already there.
// Anything this doesn't cover (new category, folders, things without sizes) goes to the old dialog.

const V_PRESETS = {
  'Adult XS–2XL': ['XS', 'S', 'M', 'L', 'XL', '2XL'],
  'Youth XS–XL': ['XS', 'S', 'M', 'L', 'XL'],
  'One size': ['One size'],
};
const V_COLORS = ['Black', 'White', 'Olive', 'Grey', 'Navy', 'Maroon', 'Peach', 'Pink'];
let vSkip = false;

// Folders that hold designs with sizes, for "Where does it go?".
function vFolders() {
  const seen = new Map();
  for (const it of Object.values(items)) {
    if (shelved(it) || !isSize(last(it.path))) continue;
    const d = it.path.slice(0, -1);
    for (let i = 1; i < d.length; i++) { const p = d.slice(0, i); if (!isRetired(p)) seen.set(key(p), p); }
  }
  return [...seen.values()].filter(p => usesSizes(p) && !isDesignPath(p)).sort((a, b) => a.join('/').localeCompare(b.join('/')));
}
const vSplit = name => { const m = /^(.*) \(([^()]+)\)$/.exec(name); return m ? { base: m[1], color: m[2] } : { base: name, color: '' }; };
const vCap = s => s.trim().replace(/\s+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const vSizeSort = arr => arr.slice().sort(cmpName);

function openAddDesign(opts = {}) {
  if (vSkip) { vSkip = false; return false; }
  const where = (opts.where || nav).slice();
  if (!where.length || !usesSizes(where)) return false; // categories and things without sizes: old dialog
  const existing = isDesignPath(where) && itemsUnder(where).length ? where : null;
  const parent = existing ? where.slice(0, -1) : where;
  const ex = existing ? vSplit(last(existing)) : null;
  const exSizes = existing ? vSizeSort(itemsUnder(existing).filter(it => it.path.length === existing.length + 1).map(it => last(it.path))) : [];
  const st = {
    name: ex ? ex.base : '', folder: parent, price: existing ? (priceOf(existing) != null ? String(priceOf(existing)) : '') : '',
    dealN: '', dealP: '', sizes: existing ? exSizes.slice() : V_PRESETS['Adult XS–2XL'].slice(),
    colors: [], qty: {}, off: new Set(), fresh: new Set(),
  };
  const exRow = ex ? (ex.color || '') : null; // the existing design's own row
  const cellKey = (c, s) => c + SEP + s;
  const rowsList = () => (existing ? [exRow] : []).concat(st.colors.length ? st.colors : (existing ? [] : ['']));
  const isExCell = (c, s) => existing && c === exRow && exSizes.includes(s);
  const qtyOf = (c, s) => isExCell(c, s) ? (byPath.has(key(existing.concat(s))) ? items[byPath.get(key(existing.concat(s)))].qty : 0) : (parseInt(st.qty[cellKey(c, s)], 10) || 0);
  const live = (c, s) => !st.off.has(cellKey(c, s));
  const designFor = c => existing && c === exRow ? existing : st.folder.concat(c ? `${vCap(st.name)} (${c})` : vCap(st.name));

  const grid = () => {
    const rows = rowsList(), sizes = st.sizes;
    if (!sizes.length) return '<p class="vempty">Pick at least one size above.</p>';
    let tot = 0;
    const colTot = sizes.map(() => 0);
    const body = rows.map(c => {
      let rt = 0;
      const cells = sizes.map((s, j) => {
        const k = cellKey(c, s), exc = isExCell(c, s), on = live(c, s), q = qtyOf(c, s);
        if (on) { rt += q; colTot[j] += q; }
        const isNew = st.fresh.has(k) ? ' new' : '';
        if (exc) return `<td class="vcell has${isNew}"><span class="vhave">${q}</span><small>have now</small></td>`;
        return `<td class="vcell ${on ? '' : 'off'}${isNew}"><input class="vq" data-k="${esc(k)}" type="number" inputmode="numeric" min="0" value="${esc(st.qty[k] || '')}" placeholder="0" ${on ? '' : 'disabled'} aria-label="${esc((c ? c + ' ' : '') + s)}: how many">
          <button class="vtog" data-tog="${esc(k)}" aria-label="${on ? `Don't carry ${esc((c ? c + ' ' : '') + s)}` : `Carry ${esc((c ? c + ' ' : '') + s)}`}" title="${on ? "We don't carry this one" : 'We carry this one'}">${on ? '×' : '+'}</button></td>`;
      }).join('');
      tot += rt;
      const label = existing && c === exRow ? `${esc(last(existing))}<small>already in stock</small>` : c ? `${esc(c)}${existing ? '<small>new color</small>' : ''}` : esc(vCap(st.name) || 'This design');
      return `<tr><th class="vrow">${label}</th>${cells}<td class="vtot" data-rt="${esc(c)}">${rt}</td></tr>`;
    }).join('');
    return `<div class="vgridwrap"><table class="vgrid"><thead><tr><th></th>${sizes.map(s => `<th>${esc(s)}</th>`).join('')}<th class="vtot">Total</th></tr></thead>
      <tbody>${body}</tbody><tfoot><tr><th>Total</th>${colTot.map(n => `<td class="vtot">${n}</td>`).join('')}<td class="vtot vgrand">${tot}</td></tr></tfoot></table></div>`;
  };
  const preview = () => {
    const rows = rowsList().filter(c => !(existing && c === exRow) || st.sizes.some(s => !exSizes.includes(s)));
    if (!st.name.trim() && !existing) return 'Type a name to see what gets added.';
    const ds = rows.map(c => designFor(c));
    const dup = ds.filter((d, i) => !(existing && rows[i] === exRow) && byPath.has(key(d.concat(st.sizes[0] || ''))));
    return `${ds.length ? `Adds ${ds.length === 1 ? `<b>${esc(last(ds[0]))}</b>` : `<b>${ds.length} designs</b>`} in ${esc(st.folder.join(' / '))}` : 'Nothing new yet.'}${dup.length ? ` <span class="vwarn">${esc(last(dup[0]))} is already there and will be skipped.</span>` : ''}`;
  };
  const draw = () => {
    const folders = vFolders(); if (!folders.some(p => key(p) === key(st.folder))) folders.unshift(st.folder);
    const presetOn = n => V_PRESETS[n].join() === st.sizes.join();
    const allSizes = vSizeSort([...new Set(Object.values(V_PRESETS).flat().concat(st.sizes))]).filter(s => s !== 'One size' || presetOn('One size'));
    $('#sheet').innerHTML = head(existing ? `Add sizes or colors to ${last(existing)}` : 'Add a product', existing ? existing.slice(0, -1).join(' / ') : 'Name it, pick its sizes and colors, then type how many you have.') + `
      <div class="vform">
        ${existing ? '' : `<div class="vfield"><label for="vName">Name</label><input id="vName" value="${esc(st.name)}" placeholder="e.g. Rooted Tee" autocomplete="off"></div>
        <div class="vfield"><label for="vWhere">Where it goes</label><select id="vWhere">${folders.map(p => `<option value="${esc(encP(p))}" ${key(p) === key(st.folder) ? 'selected' : ''}>${esc(p.join(' / '))}</option>`).join('')}</select></div>`}
        <div class="vfield vprice"><label for="vPrice">Price${existing ? ' for new colors' : ''}</label><div class="vmoney"><span>$</span><input id="vPrice" inputmode="decimal" value="${esc(st.price)}" placeholder="${priceOf(st.folder) != null ? priceOf(st.folder) : '20'}"></div>
          ${priceOf(st.folder) != null && !st.price ? `<small>Empty uses ${money(priceOf(st.folder))} from ${esc(last(st.folder))}</small>` : ''}</div>
        ${existing ? '' : `<div class="vfield vdeal"><label>Deal <small>(optional)</small></label><div class="vdealrow"><span>Buy</span><input id="vDealN" inputmode="numeric" value="${esc(st.dealN)}" placeholder="2"><span>for $</span><input id="vDealP" inputmode="decimal" value="${esc(st.dealP)}" placeholder="35"></div></div>`}
      </div>
      <h3 class="vh">Sizes</h3>
      <div class="vchips">${Object.keys(V_PRESETS).map(n => `<button class="vpreset ${presetOn(n) ? 'on' : ''}" data-preset="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <div class="vchips">${allSizes.map(s => `<button class="vchip ${st.sizes.includes(s) ? 'on' : ''} ${existing && exSizes.includes(s) ? 'locked' : ''}" data-size="${esc(s)}" ${existing && exSizes.includes(s) ? 'disabled title="Already in stock"' : ''}>${esc(s)}</button>`).join('')}
        <input class="vadd" id="vAddSize" placeholder="Other size" maxlength="10" autocomplete="off"></div>
      <h3 class="vh">Colors <small>${existing ? 'each new color becomes its own design next to this one' : 'leave empty if it only comes in one color'}</small></h3>
      <div class="vchips">${st.colors.map(c => `<button class="vchip on col" data-dropcolor="${esc(c)}" aria-label="Remove ${esc(c)}">${esc(c)}<b>×</b></button>`).join('')}
        ${V_COLORS.filter(c => !st.colors.includes(c) && c !== exRow).slice(0, 6).map(c => `<button class="vchip sugg" data-color="${esc(c)}">+ ${esc(c)}</button>`).join('')}
        <input class="vadd" id="vAddColor" placeholder="Other color" maxlength="24" autocomplete="off"></div>
      <h3 class="vh">How many you have now <small>tap × on a box for a combination you don't carry</small></h3>
      <div id="vGrid">${grid()}</div>
      <p class="vpreview" id="vPreview">${preview()}</p>
      <div class="row gap">${existing ? '' : '<button class="btn" id="vOld">Make a folder instead</button>'}<button class="btn primary grow" id="vSave">${existing ? 'Add them' : 'Add product'}</button></div>`;
    st.fresh.clear();
  };
  const keep = () => {
    const n = $('#vName'); if (n) st.name = n.value;
    const p = $('#vPrice'); if (p) st.price = p.value;
    const dn = $('#vDealN'); if (dn) st.dealN = dn.value;
    const dp = $('#vDealP'); if (dp) st.dealP = dp.value;
  };
  const redraw = () => { keep(); const a = document.activeElement && document.activeElement.id; const sc = $('#sheet').scrollTop; draw(); $('#sheet').scrollTop = sc; if (a && $('#' + a)) $('#' + a).focus(); };
  const freshen = (cs, ss) => { for (const c of cs) for (const s of ss) st.fresh.add(cellKey(c, s)); };
  const addColor = raw => {
    const c = vCap(raw); if (!c) return;
    if (st.colors.includes(c) || c === exRow) { toast(`${c} is already there`); return; }
    st.colors.push(c); freshen([c], st.sizes); redraw();
  };
  const addSize = raw => {
    const s = raw.trim().toUpperCase().replace(/^XXL$/, '2XL'); if (!s) return;
    if (st.sizes.includes(s)) { toast(`${s} is already there`); return; }
    st.sizes = vSizeSort(st.sizes.concat(s)); freshen(rowsList(), [s]); redraw();
  };

  const sh = $('#sheet');
  const done = () => sh.classList.remove('vsheet');
  openModal(draw, done, false); sh.classList.add('vsheet');
  setTimeout(() => { const f = $('#vName') || $('#vAddSize'); if (f) f.focus(); }, 40);

  sh.oninput = e => {
    const t = e.target;
    if (t.classList.contains('vq')) {
      st.qty[t.dataset.k] = t.value;
      keep(); const g = $('#vGrid'), a = t.dataset.k, pos = t.selectionStart;
      g.innerHTML = grid(); const n = g.querySelector(`.vq[data-k="${CSS.escape(a)}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { } }
      return;
    }
    if (t.id === 'vName') { st.name = t.value; $('#vPreview').innerHTML = preview(); $$('.vrow', sh).forEach(th => { if (!st.colors.length && !existing) th.textContent = vCap(st.name) || 'This design'; }); }
    if (t.id === 'vPrice') st.price = t.value;
  };
  sh.onchange = e => { if (e.target.id === 'vWhere') { st.folder = decP(e.target.value); redraw(); } };
  sh.onkeydown = e => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'vAddColor') { e.preventDefault(); addColor(e.target.value); const n = $('#vAddColor'); if (n) n.focus(); }
    else if (e.target.id === 'vAddSize') { e.preventDefault(); addSize(e.target.value); const n = $('#vAddSize'); if (n) n.focus(); }
  };
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.preset) {
      const keepEx = existing ? exSizes : [];
      const ns = vSizeSort([...new Set(keepEx.concat(V_PRESETS[d.preset]))]);
      freshen(rowsList(), ns.filter(s => !st.sizes.includes(s))); st.sizes = ns; redraw(); return;
    }
    if (d.size) { const s = d.size; if (st.sizes.includes(s)) st.sizes = st.sizes.filter(x => x !== s); else { st.sizes = vSizeSort(st.sizes.concat(s)); freshen(rowsList(), [s]); } redraw(); return; }
    if (d.color) { addColor(d.color); return; }
    if (d.dropcolor) { st.colors = st.colors.filter(c => c !== d.dropcolor); redraw(); return; }
    if (d.tog) { if (st.off.has(d.tog)) st.off.delete(d.tog); else st.off.add(d.tog); keep(); $('#vGrid').innerHTML = grid(); return; }
    if (b.id === 'vOld') { closeModal(); if (key(st.folder) !== key(nav)) navigate(st.folder); vSkip = true; openAdd({}); return; }
    if (b.id === 'vSave') save();
  };

  function save() {
    keep();
    if (!existing && !st.name.trim()) { toast('Type a name, like Rooted Tee'); $('#vName').focus(); return; }
    if (!st.sizes.length) { toast('Pick at least one size'); return; }
    const pr = parseFloat(String(st.price).replace(/[^\d.]/g, ''));
    const dn = parseInt(st.dealN, 10), dpv = parseFloat(String(st.dealP).replace(/[^\d.]/g, ''));
    let designs = 0, pieces = 0, skipped = [];
    const tags = [];
    for (const c of rowsList()) {
      const dpath = designFor(c), isEx = existing && c === exRow;
      if (!isEx && itemsUnder(dpath).length) { skipped.push(last(dpath)); continue; }
      let added = 0;
      for (const s of st.sizes) {
        if (isEx && exSizes.includes(s)) continue;
        if (!live(c, s)) continue;
        const path = dpath.concat(s), k = key(path);
        if (byPath.has(k)) continue;
        const id = uid(), q = parseInt(st.qty[cellKey(c, s)], 10) || 0;
        push({ type: 'upsert', id, path }); byPath.set(k, id); added++;
        if (q > 0) { push({ type: 'set', id, n: q, loc: 'center' }); pieces += q; tags.push([id, q]); }
      }
      if (!added) continue;
      designs++;
      if (!isEx) {
        if (!isNaN(pr)) push({ type: 'attr', path: dpath, price: pr });
        if (dn >= 2 && dpv > 0) push({ type: 'attr', path: dpath, deal: { n: dn, price: dpv } });
      }
    }
    if (!designs) { toast(skipped.length ? `${skipped[0]} is already there. Nothing new to add.` : 'Nothing new to add. Pick a new size or color.'); return; }
    recompute(); tags.forEach(([id, q]) => queueTags(id, q));
    closeModal(); commit(); navigate(existing ? existing : st.folder);
    const nc = rowsList().filter(c => c).length, ns = st.sizes.length;
    toast(existing ? `Added to ${last(existing)}${pieces ? `, ${plural(pieces, 'piece')}` : ''}` :
      `Added ${nc > 1 ? `${nc} colors × ${plural(ns, 'size')}` : plural(ns, 'size')}${pieces ? `, ${plural(pieces, 'piece')}` : ''}${skipped.length ? `. Skipped ${skipped.join(', ')} (already there)` : ''}`);
  }
  return true;
}
