/**
 * Sales Autonomy — Google Sheets Sync (Initial Load + Monday Incremental Cursor Sync)
 * Setup: Extensions -> Apps Script -> paste file. Add SA_API_KEY in Project Settings -> Script Properties.
 * Reload Sheet, then run Sales Autonomy -> Sync Now and Install Monday Trigger.
 * Safety: Writes only Sales Autonomy managed columns (starting at A). Rep notes in columns to the right stay untouched.
 * Uses single batch range setValues() to stay well below the 6-minute Apps Script execution limit.
 */
const SA_BASE_URL = 'https://www.salesautonomy.com/api/v1';
const SA_SHEET_NAME = 'Sales Autonomy Accounts';
const SA_BASE_HEADERS = [
  'account_id',
  'parent_company',
  'domain',
  'hq_city',
  'hq_state',
  'operating_states',
  'location_count',
  'record_status',
  'priority_score',
  'signal_events',
  'fit_rule_passed',
  'raw_fact',
  'source_url',
  'team_page_url',
  'target_buyer_titles',
  'custom_fit_summary',
  'last_checked_at',
];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Sales Autonomy')
    .addItem('Sync Now', 'syncSalesAutonomy')
    .addItem('Install Monday Trigger', 'installMondayTrigger')
    .addToUi();
}

function installMondayTrigger() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'syncSalesAutonomy') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncSalesAutonomy')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(7)
    .create();
  notify_('Monday sync set for 7:00 AM every week.');
}

function syncSalesAutonomy() {
  const props = PropertiesService.getScriptProperties();
  const apiKey = (props.getProperty('SA_API_KEY') || '').trim();
  if (!apiKey) {
    throw new Error('Add SA_API_KEY in Project Settings -> Script Properties before syncing.');
  }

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
  let cursor = '';
  const allRows = [];
  for (let page = 0; page < 200; page++) {
    const data = fetchJson_(
      '/accounts?limit=250' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
      apiKey,
    );
    const rows = data.accounts || data.items || [];
    if (rows.length) allRows.push.apply(allRows, rows);
    cursor = data.next_cursor || '';
    if (!cursor || !rows.length) break;
  }
  if (!allRows.length) return 0;
  return upsertAccountsBatch_(sheet, allRows);
}

function fetchChanges_(apiKey, startCursor, sheet) {
  let cursor = String(startCursor || '0');
  const changedAccounts = [];
  for (let page = 0; page < 100; page++) {
    const data = fetchJson_(
      '/sync/changes?after_cursor=' + encodeURIComponent(cursor) + '&limit=100',
      apiKey,
    );
    const events = data.events || [];
    if (sheet && events.length) {
      events.forEach((ev) => {
        const acct = ev.payload || ev.account || ev;
        if (acct && (acct.account_id || acct.external_account_id)) {
          changedAccounts.push(acct);
        }
      });
    }
    if (data.next_cursor !== undefined && data.next_cursor !== null) {
      cursor = String(data.next_cursor);
    }
    if (!data.has_more || !events.length) break;
  }
  const count = sheet && changedAccounts.length ? upsertAccountsBatch_(sheet, changedAccounts) : 0;
  return { count, nextCursor: cursor };
}

function sanitizeSheetCell_(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const s = String(val);
  if (/^[\s\t\r]*[=+\-@]|^[\t\r]/.test(s)) return "'" + s;
  return s;
}

function formatCustomFitSummary_(fit) {
  if (!fit || typeof fit !== 'object') return '';
  const parts = [];
  Object.keys(fit)
    .sort()
    .forEach((k) => {
      const raw = fit[k];
      const v = raw && typeof raw === 'object' && 'value' in raw ? raw.value : raw;
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        parts.push(k + ': ' + String(v).trim());
      }
    });
  return parts.join(' | ');
}

function ensureHeaders_(sheet, accounts) {
  const existingLastCol = Math.max(sheet.getLastColumn(), SA_BASE_HEADERS.length);
  const currentHeaders = sheet
    .getRange(1, 1, 1, existingLastCol)
    .getValues()[0]
    .map((h) => String(h || '').trim());

  // Collect managed header columns (all SA_BASE_HEADERS + any existing fit_* columns)
  let managedHeaders = currentHeaders.filter((h) => Boolean(h));
  if (managedHeaders.length === 0) {
    // Discover up to 10 custom fit columns on initial sheet creation
    const fitKeys = {};
    accounts.forEach((acct) => {
      const fit = acct.custom_fit_fields || {};
      Object.keys(fit).forEach((k) => {
        const safe = String(k).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        if (safe) fitKeys[safe] = true;
      });
    });
    const dynamicCols = Object.keys(fitKeys)
      .sort()
      .slice(0, 10)
      .map((k) => 'fit_' + k);
    managedHeaders = SA_BASE_HEADERS.concat(dynamicCols);
    sheet.getRange(1, 1, 1, managedHeaders.length).setValues([managedHeaders]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return managedHeaders;
  }

  // Only manage contiguous Sales Autonomy columns from column A so rep columns to the right stay untouched
  const managed = [];
  for (let i = 0; i < currentHeaders.length; i++) {
    const h = currentHeaders[i];
    if (SA_BASE_HEADERS.indexOf(h) !== -1 || h.indexOf('fit_') === 0) {
      managed.push(h);
    } else {
      break;
    }
  }
  return managed.length > 0 ? managed : SA_BASE_HEADERS;
}

function upsertAccountsBatch_(sheet, accounts) {
  const managedHeaders = ensureHeaders_(sheet, accounts);
  const width = managedHeaders.length;
  const lastRow = sheet.getLastRow();

  // Read the managed block once into memory (avoids per-row RPC timeouts)
  const existingGrid = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, width).getValues() : [];
  const rowIndex = {};
  for (let i = 0; i < existingGrid.length; i++) {
    const id = String(existingGrid[i][0] || '').trim();
    if (id) rowIndex[id] = i;
  }

  const appends = [];
  const pendingIdx = {};
  let updated = false;
  let count = 0;

  accounts.forEach((acct) => {
    const row = toRow_(acct, managedHeaders);
    const id = String(row[0] || '').trim();
    if (!id) return;
    count++;
    if (rowIndex[id] !== undefined) {
      existingGrid[rowIndex[id]] = row;
      updated = true;
    } else if (pendingIdx[id] !== undefined) {
      appends[pendingIdx[id]] = row;
    } else {
      pendingIdx[id] = appends.length;
      appends.push(row);
    }
  });

  // Single batch write for all modified existing rows (rep columns to the right stay untouched)
  if (updated && existingGrid.length > 0) {
    sheet.getRange(2, 1, existingGrid.length, width).setValues(existingGrid);
  }
  // Single batch append for all net-new accounts
  if (appends.length > 0) {
    sheet.getRange(lastRow + 1, 1, appends.length, width).setValues(appends);
  }
  return count;
}

function toRow_(acct, headers) {
  const r = acct.enrichment_ready || {};
  const titles = r.target_buyer_titles || acct.target_buyer_titles || [];
  const states = Array.isArray(acct.operating_states) ? acct.operating_states.join(', ') : '';
  const signals = Array.isArray(acct.signal_events) ? acct.signal_events.join(', ') : '';
  const fit = acct.custom_fit_fields || {};

  const map = {
    account_id: String(acct.account_id || acct.external_account_id || '').trim(),
    parent_company: acct.parent_company || '',
    domain: acct.domain || r.domain || '',
    hq_city: acct.hq_city || '',
    hq_state: acct.hq_state || '',
    operating_states: states,
    location_count: acct.location_count ?? '',
    record_status: acct.record_status || '',
    priority_score: acct.priority_score ?? '',
    signal_events: signals,
    fit_rule_passed: acct.fit_rule_passed || '',
    raw_fact: acct.raw_fact || '',
    source_url: acct.source_url || '',
    team_page_url: r.team_page_url || acct.team_page_url || '',
    target_buyer_titles: Array.isArray(titles) ? titles.join(', ') : String(titles || ''),
    custom_fit_summary: formatCustomFitSummary_(fit),
    last_checked_at: acct.last_checked_at || '',
  };

  const normalizedFit = {};
  Object.keys(fit).forEach((k) => {
    const safe = String(k).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (safe && !(safe in normalizedFit)) normalizedFit[safe] = fit[k];
  });

  return headers.map((col) => {
    if (col in map) return sanitizeSheetCell_(map[col]);
    if (col.indexOf('fit_') === 0) {
      const key = col.slice(4);
      const raw = key in fit ? fit[key] : normalizedFit[key];
      const v = raw && typeof raw === 'object' && 'value' in raw ? raw.value : raw;
      return sanitizeSheetCell_(v ?? '');
    }
    return '';
  });
}

function getOrInitSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SA_SHEET_NAME) || ss.insertSheet(SA_SHEET_NAME);
}

function fetchJson_(path, apiKey) {
  const res = UrlFetchApp.fetch(SA_BASE_URL + path, {
    method: 'get',
    headers: { 'x-api-key': apiKey },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 400) {
    throw new Error('Sales Autonomy API error HTTP ' + res.getResponseCode() + '. Check SA_API_KEY.');
  }
  return JSON.parse(res.getContentText() || '{}');
}

function notify_(msg) {
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast(msg, 'Sales Autonomy', 5);
  } catch (_) {}
}
