/**
 * Stock Deck backup for Google Sheets.
 * Paste this into the sheet (Extensions → Apps Script), then Deploy → New deployment → Web app,
 * Execute as: Me, Who has access: Anyone. Copy the web app address into Stock Deck → Settings.
 *
 * The laptop sends the whole inventory here a few seconds after every change.
 * Tabs: "Inventory" (same columns as the import template, so it can be re-imported),
 *       "At events", "Recent changes". Only the laptop that connected first can write.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var data = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    var key = props.getProperty('STOCKDECK_KEY');
    if (!key) { props.setProperty('STOCKDECK_KEY', data.key); key = data.key; }
    if (data.key !== key) return reply({ ok: false, error: 'this sheet is already connected to a different Stock Deck laptop' });

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    writeTab(ss, 'Inventory', data.inventory, 'Inventory backup from Stock Deck. Updated ' + data.updated);
    writeTab(ss, 'At events', data.events, 'What tablets have taken to events. Updated ' + data.updated);
    writeTab(ss, 'Recent changes', data.history, 'Last 300 changes. Updated ' + data.updated);
    var first = ss.getSheets()[0];
    if (first.getName() !== 'Inventory' && first.getLastRow() === 0) ss.deleteSheet(first);
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function writeTab(ss, name, table, note) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var width = table.header.length;
  var rows = [table.header].concat(table.rows.map(function (r) {
    r = r.slice(0, width); while (r.length < width) r.push('');
    return r;
  }));
  sh.clearContents();
  sh.getRange(1, 1, rows.length, width).setValues(rows);
  sh.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#e9e2d0');
  sh.setFrozenRows(1);
  sh.getRange(1, 1).setNote(note);
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
