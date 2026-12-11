/**
 * Stock Deck backup for Google Sheets.
 * Paste this into the sheet (Extensions → Apps Script), then Deploy → New deployment → Web app,
 * Execute as: Me, Who has access: Anyone. Copy the web app address into Stock Deck → Google Sheet backup.
 * If you're updating an older copy of this script: Deploy → Manage deployments → Edit (pencil) →
 * Version: New version → Deploy. The address stays the same.
 *
 * Two-way: change a qty, price or location in the Inventory tab (or type a new row at the bottom,
 * filling in qty last) and the laptop brings it into Stock Deck within about 30 seconds. A changed qty adds or takes away
 * the difference, so sales made in the meantime aren't lost. Deleting rows here does nothing;
 * delete items in Stock Deck.
 *
 * Tabs it keeps up to date: Inventory (same columns as the import template, so it can be re-imported),
 * Order more, Sales, Not selling, Sales by month, Events, At events, Recent changes,
 * and one tab per event. An event's tab is shown only on the event day; it's hidden (not deleted)
 * before and after. Use the Stock Deck menu at the top to show them all.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var data = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    var key = props.getProperty('STOCKDECK_KEY');
    if (!key) { props.setProperty('STOCKDECK_KEY', data.key); key = data.key; }
    if (data.key !== key) return reply({ ok: false, error: 'this sheet is already connected to a different Stock Deck laptop' });

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (data.action === 'pull') {
      // The laptop asks every 30 seconds. Nothing edited: answer right away.
      var mark = props.getProperty('STOCKDECK_DIRTY');
      if (!mark) return reply({ ok: true, dirty: false });
      var inv = ss.getSheetByName('Inventory');
      var vals = inv ? inv.getDataRange().getDisplayValues() : [];
      if (vals.length < 1) { props.deleteProperty('STOCKDECK_DIRTY'); return reply({ ok: true, dirty: false }); }
      // The edits stay marked until the laptop says it has them (below), so nothing is lost
      // if this answer never arrives.
      return reply({ ok: true, dirty: true, mark: mark, header: vals[0], rows: vals.slice(1) });
    }
    if (data.action === 'ack') {
      // The laptop has these edits. Forget them, unless someone edited again since.
      if (props.getProperty('STOCKDECK_DIRTY') === data.mark) props.deleteProperty('STOCKDECK_DIRTY');
      return reply({ ok: true });
    }
    // Edits the laptop hasn't picked up yet: don't write over them. The laptop pulls, then sends again.
    if (props.getProperty('STOCKDECK_DIRTY')) return reply({ ok: false, dirty: true });

    var note = 'Updated ' + data.updated + ' by Stock Deck';
    // Rows someone is still typing (no qty yet) are kept below the inventory, not wiped.
    var partial = [];
    var oldInv = ss.getSheetByName('Inventory');
    if (oldInv && oldInv.getLastRow() > 1) {
      var old = oldInv.getDataRange().getDisplayValues();
      var oh = old[0].map(function (h) { return String(h).toLowerCase(); });
      var qc = oh.indexOf('qty'), ic = oh.indexOf('id');
      if (qc >= 0) {
        old.slice(1).forEach(function (r) {
          if ((ic < 0 || r[ic] === '') && r[qc] === '' && r.some(function (v) { return v !== ''; })) {
            // Same column names line up; if the columns changed, cells follow their column name.
            partial.push(data.inventory.header.map(function (h) { var i = oh.indexOf(String(h).toLowerCase()); return i >= 0 ? r[i] : ''; }));
          }
        });
      }
    }
    // Last check right before writing: an edit that came in meanwhile is brought in first.
    if (props.getProperty('STOCKDECK_DIRTY')) return reply({ ok: false, dirty: true });
    writeTab(ss, 'Inventory', data.inventory, 'You can edit qty, price and location here, or add a row at the bottom (fill in qty last). Stock Deck picks it up in about 30 seconds. ' + note);
    var invSh = ss.getSheetByName('Inventory');
    var idCol = data.inventory.header.length;
    if (partial.length) invSh.getRange(data.inventory.rows.length + 2, 1, partial.length, idCol).setValues(partial);
    invSh.showColumns(1, invSh.getMaxColumns());
    invSh.getRange(1, idCol, invSh.getMaxRows(), 1).setNumberFormat('@');
    invSh.hideColumns(idCol); // Stock Deck's own id for each row; leave it alone
    writeTab(ss, 'Transactions', data.transactions, 'Every checkout, newest first. ' + note);
    writeTab(ss, 'Order more', data.order, 'Selling fast and will run out in about 2 weeks or less. ' + note);
    writeTab(ss, 'Sales', data.sales, note);
    writeTab(ss, 'Not selling', data.slow, 'In stock but nothing went out in 60 days. ' + note);
    writeTab(ss, 'Sales by month', data.months, note);

    // One tab per event, shown only on the event day.
    var today = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
    var gids = {}, keep = {};
    (data.eventTabs || []).forEach(function (ev) {
      var name = ev.title.substring(0, 90);
      keep[name] = true;
      var sh = ss.getSheetByName(name) || ss.insertSheet(name, ss.getSheets().length); // new event tabs go at the end
      sh.clearContents();
      sh.getRange(1, 1, ev.summary.length, 2).setValues(ev.summary.map(function (r) { return [r[0], r[1] === null ? '' : r[1]]; }));
      sh.getRange(1, 1, ev.summary.length, 1).setFontWeight('bold');
      var start = ev.summary.length + 2;
      var rows = [ev.header].concat(ev.rows.map(function (r) { return fit(r, ev.header.length); }));
      sh.getRange(start, 1, rows.length, ev.header.length).setValues(rows);
      sh.getRange(start, 1, 1, ev.header.length).setFontWeight('bold').setBackground('#e9e2d0');
      sh.getRange(1, 1).setNote('Event ' + ev.id + '. ' + note);
      gids[ev.id] = sh.getSheetId();
      if (ev.date === today) sh.showSheet(); else if (ss.getSheets().length > 1) sh.hideSheet();
    });
    ss.getSheets().forEach(function (sh) {
      var n = sh.getName();
      if (n.indexOf('Event 2') === 0 && !keep[n]) ss.deleteSheet(sh); // event was deleted in Stock Deck
    });

    var list = data.eventlist;
    var evs = data.eventTabs || [];
    list.rows = list.rows.map(function (r, i) {
      var ev = evs[i];
      r = fit(r, list.header.length);
      if (ev && gids[ev.id] != null) {
        r[list.header.length - 1] = ev.date === today
          ? '=HYPERLINK("#gid=' + gids[ev.id] + '","Open the ' + ev.title.replace(/"/g, '') + ' tab")'
          : 'Tab is hidden until the event day. Use the Stock Deck menu, Show all event tabs.';
      }
      return r;
    });
    writeTab(ss, 'Events', list, 'Every event and its results. ' + note);
    writeTab(ss, 'At events', data.events, 'What tablets have taken to events right now. ' + note);
    writeTab(ss, 'Recent changes', data.history, 'Last 300 changes. ' + note);

    var first = ss.getSheets()[0];
    if (first.getName() !== 'Inventory' && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Runs by itself whenever a person edits the sheet. Marks the Inventory tab as edited so the
// laptop picks the change up. (Changes the laptop writes don't trigger this.)
function onEdit(e) {
  try {
    if (e && e.range && e.range.getSheet().getName() === 'Inventory' && e.range.getLastRow() > 1) {
      PropertiesService.getScriptProperties().setProperty('STOCKDECK_DIRTY', Date.now() + '-' + Math.random()); // a new mark for every edit
    }
  } catch (err) {}
}

function fit(r, width) { r = r.slice(0, width); while (r.length < width) r.push(''); return r; }

function writeTab(ss, name, table, note) {
  if (!table) return;
  var sh = ss.getSheetByName(name);
  if (!sh) {
    // Keep the event tabs last: a new regular tab goes before the first event tab.
    var all = ss.getSheets(), at = all.length;
    for (var i = 0; i < all.length; i++) if (all[i].getName().indexOf('Event 2') === 0) { at = i; break; }
    sh = ss.insertSheet(name, at);
  }
  var width = table.header.length;
  var rows = [table.header].concat(table.rows.map(function (r) { return fit(r, width); }));
  sh.clearContents();
  sh.getRange(1, 1, rows.length, width).setValues(rows);
  sh.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#e9e2d0');
  sh.setFrozenRows(1);
  sh.getRange(1, 1).setNote(note);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Stock Deck')
    .addItem('Show all event tabs', 'showEventTabs')
    .addItem("Hide event tabs that aren't today", 'hideEventTabs')
    .addToUi();
}
function showEventTabs() {
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function (sh) { if (sh.getName().indexOf('Event 2') === 0) sh.showSheet(); });
}
function hideEventTabs() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var today = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  ss.getSheets().forEach(function (sh) { var n = sh.getName(); if (n.indexOf('Event 2') === 0 && n.indexOf('Event ' + today) !== 0) sh.hideSheet(); });
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
