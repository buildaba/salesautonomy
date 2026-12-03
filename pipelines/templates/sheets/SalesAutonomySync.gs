/**
 * Sales Autonomy — Google Sheets Sync (Initial Load + Monday Incremental Cursor Sync)
 * Setup: Extensions -> Apps Script -> paste file. Add SA_API_KEY in Project Settings -> Script Properties.
 * Reload Sheet, then run Sales Autonomy -> Sync Now and Install Monday Trigger.
 * Safety: Writes only columns A-N (corporate data only, zero PII). Rep notes in O+ stay untouched.
 */
const SA_BASE_URL = 'https://salesautonomy.com/api/v1';
const SA_SHEET_NAME = 'Sales Autonomy Accounts';
const SA_HEADERS = [
  'account_id', 'parent_company', 'domain', 'hq_city', 'hq_state', 'location_count', 'record_status',
  'priority_score', 'fit_rule_passed', 'raw_fact', 'source_url', 'team_page_url', 'target_buyer_titles', 'last_checked_at'
];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Sales Autonomy')
    .addItem('Sync Now', 'syncSalesAutonomy')
    .addItem('Install Monday Trigger', 'installMondayTrigger')
    .addToUi();
}

function installMondayTrigger() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'syncSalesAutonomy') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncSalesAutonomy').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
  notify_('Monday sync set for 7:00 AM every week.');
}

function syncSalesAutonomy() {
  const props = PropertiesService.getScriptProperties();
  const apiKey = (props.getProperty('SA_API_KEY') || '').trim();
  if (!apiKey) throw new Error('Add SA_API_KEY in Project Settings -> Script Properties before syncing.');

  const sheet = getOrInitSheet_();
  const savedCursor = props.getProperty('SA_LAST_CURSOR');
  let synced = 0;

  if (!savedCursor || sheet.getLastRow() <= 1) {
    synced = runFullLoad_(sheet, apiKey);
    const { nextCursor } = fetchChanges_(apiKey, '0', null);
    props.setProperty('SA_LAST_CURSOR', nextCursor);
  } else {
    const res = fetchChanges_(apiKey, savedCursor, sheet);
    synced = res.count;
    props.setProperty('SA_LAST_CURSOR', res.nextCursor);
  }
  notify_('Sync finished. Updated ' + synced + ' corporate accounts.');
}

function runFullLoad_(sheet, apiKey) {
  let cursor = '', total = 0;
  for (let page = 0; page < 200; page++) {
    const data = fetchJson_('/accounts?limit=250' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), apiKey);
    const rows = data.accounts || data.items || [];
    if (rows.length) total += upsertAccounts_(sheet, rows);
    cursor = data.next_cursor || '';
    if (!cursor || !rows.length) break;
  }
  return total;
}

function fetchChanges_(apiKey, startCursor, sheet) {
  let cursor = String(startCursor || '0'), count = 0;
  for (let page = 0; page < 100; page++) {
    const data = fetchJson_('/sync/changes?after_cursor=' + encodeURIComponent(cursor) + '&limit=100', apiKey);
    const events = data.events || [];
    if (sheet && events.length) {
      const accounts = events.map((ev) => ev.payload || ev.account || ev).filter((a) => a && (a.account_id || a.external_account_id));
      if (accounts.length) count += upsertAccounts_(sheet, accounts);
    }
    if (data.next_cursor !== undefined && data.next_cursor !== null) cursor = String(data.next_cursor);
    if (!data.has_more || !events.length) break;
  }
  return { count, nextCursor: cursor };
}

function upsertAccounts_(sheet, accounts) {
  const lastRow = sheet.getLastRow(), rowIndex = {};
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, 1).getValues().forEach((c, i) => {
      const id = String(c[0] || '').trim();
      if (id) rowIndex[id] = i + 2;
    });
  }
  const appends = [], pendingIdx = {};
  let count = 0;
  accounts.forEach((acct) => {
    const row = toRow_(acct), id = row[0];
    if (!id) return;
    count++;
    if (rowIndex[id]) sheet.getRange(rowIndex[id], 1, 1, SA_HEADERS.length).setValues([row]); // Preserves rep notes in O+
    else if (pendingIdx[id] !== undefined) appends[pendingIdx[id]] = row;
    else { pendingIdx[id] = appends.length; appends.push(row); }
  });
  if (appends.length) sheet.getRange(lastRow + 1, 1, appends.length, SA_HEADERS.length).setValues(appends);
  return count;
}

function toRow_(acct) {
  const r = acct.enrichment_ready || {}, titles = r.target_buyer_titles || acct.target_buyer_titles || [];
  return [
    String(acct.account_id || acct.external_account_id || '').trim(), acct.parent_company || '',
    acct.domain || r.domain || '', acct.hq_city || '', acct.hq_state || '', acct.location_count ?? '',
    acct.record_status || '', acct.priority_score ?? '', acct.fit_rule_passed || '', acct.raw_fact || '',
    acct.source_url || '', r.team_page_url || acct.team_page_url || '',
    Array.isArray(titles) ? titles.join(', ') : String(titles || ''), acct.last_checked_at || ''
  ];
}

function getOrInitSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SA_SHEET_NAME) || ss.insertSheet(SA_SHEET_NAME);
  if (!String(sheet.getRange(1, 1).getValue() || '').trim()) {
    sheet.getRange(1, 1, 1, SA_HEADERS.length).setValues([SA_HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function fetchJson_(path, apiKey) {
  const res = UrlFetchApp.fetch(SA_BASE_URL + path, { method: 'get', headers: { 'x-api-key': apiKey }, muteHttpExceptions: true });
  if (res.getResponseCode() >= 400) throw new Error('Sales Autonomy API error HTTP ' + res.getResponseCode() + '. Check SA_API_KEY.');
  return JSON.parse(res.getContentText() || '{}');
}

function notify_(msg) { try { SpreadsheetApp.getActiveSpreadsheet().toast(msg, 'Sales Autonomy', 5); } catch (_) {} }
