/**
 * Stock Deck backup for Google Sheets.
 * Paste this into the sheet (Extensions → Apps Script), then Deploy → New deployment → Web app,
 * Execute as: Me, Who has access: Anyone. Copy the web app address into Stock Deck → Google Sheet backup.
 * If you're updating an older copy of this script: Deploy → Manage deployments → Edit (pencil) →
 * Version: New version → Deploy. The address stays the same.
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
    var note = 'Updated ' + data.updated + ' by Stock Deck';
    writeTab(ss, 'Inventory', data.inventory, note);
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
      var sh = ss.getSheetByName(name) || ss.insertSheet(name);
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

function fit(r, width) { r = r.slice(0, width); while (r.length < width) r.push(''); return r; }

function writeTab(ss, name, table, note) {
  if (!table) return;
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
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
