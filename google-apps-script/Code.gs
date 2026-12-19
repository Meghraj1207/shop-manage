/**
 * Repair Shop Management System - Google Apps Script Backend
 * -----------------------------------------------------------
 * Includes REAL server-side single-user authentication (ID + Password + Session Tokens)
 * so your shop data stays protected even when your HTML site is hosted publicly on GitHub Pages.
 *
 * How to deploy:
 * 1. Create a new Google Sheet (or open your existing one).
 * 2. Go to Extensions -> Apps Script.
 * 3. Delete any code in Code.gs and paste this entire file.
 * 4. Change ADMIN_USERNAME and ADMIN_PASSWORD below (or change them later inside Settings).
 * 5. Click Save (Ctrl+S).
 * 6. Click Deploy -> New deployment -> Web app.
 * 7. Execute as: "Me" | Who has access: "Anyone".
 * 8. Click Deploy -> Authorize access -> Copy the Web app URL (ends in /exec).
 * 9. Paste that URL into your website's Sheet & Settings (or js/config.js).
 *
 * Updating an existing deployment?
 * Click Deploy -> Manage deployments -> Edit (pencil) -> Version: "New version" -> Deploy.
 */

const SHEET_NAME = 'Repairs';

// Default single-user login credentials.
// IMPORTANT: Change ADMIN_PASSWORD before deploying (or update inside the app's Settings -> Account).
const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'change-me-123';

// Session duration (in hours). "Remember me" uses REMEMBER_HOURS.
const SESSION_HOURS = 12;
const REMEMBER_HOURS = 168; // 7 days
const MAX_SESSIONS = 6;

const PROP_USER = 'AUTH_USERNAME';
const PROP_PASS_HASH = 'AUTH_PASSWORD_HASH';
const PROP_SALT = 'AUTH_SALT';
const PROP_SESSIONS = 'AUTH_SESSIONS_JSON';

const HEADERS = [
  'jobNo',
  'dateReceived',
  'expectedDate',
  'status',
  'customerName',
  'phone',
  'altPhone',
  'email',
  'address',
  'deviceType',
  'brandModel',
  'serialNo',
  'accessories',
  'deviceCondition',
  'devicePasscode',
  'problem',
  'diagnosis',
  'technician',
  'estimatedCost',
  'advancePaid',
  'finalCost',
  'warrantyDays',
  'paymentStatus',
  'internalNotes',
  'updatedAt',
  'createdAt'
];

// Only these non-sensitive fields are returned by the public customer tracker (?action=track)
const PUBLIC_TRACK_FIELDS = [
  'jobNo',
  'dateReceived',
  'expectedDate',
  'status',
  'customerName',
  'deviceType',
  'brandModel',
  'problem',
  'diagnosis',
  'estimatedCost',
  'advancePaid',
  'finalCost',
  'warrantyDays',
  'paymentStatus',
  'updatedAt'
];

/* ================= Auth & Session Helpers ================= */

function sha256Hex_(input) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function safeEqual_(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function getAuthConfig_() {
  const props = PropertiesService.getScriptProperties();
  const storedUser = props.getProperty(PROP_USER);
  const storedHash = props.getProperty(PROP_PASS_HASH);
  const storedSalt = props.getProperty(PROP_SALT);

  if (storedUser && storedHash && storedSalt) {
    return { username: storedUser, hash: storedHash, salt: storedSalt, fromProps: true };
  }
  return {
    username: String(ADMIN_USERNAME || 'admin').trim(),
    password: String(ADMIN_PASSWORD || ''),
    fromProps: false
  };
}

function verifyPassword_(usernameInput, passwordInput) {
  const cfg = getAuthConfig_();
  const uIn = String(usernameInput || '').trim().toLowerCase();
  const uCfg = String(cfg.username || '').trim().toLowerCase();
  if (!safeEqual_(uIn, uCfg)) return false;

  if (cfg.fromProps) {
    const computed = sha256Hex_(cfg.salt + ':' + String(passwordInput || ''));
    return safeEqual_(computed, cfg.hash);
  }
  // If using constants in Code.gs
  return safeEqual_(String(passwordInput || ''), cfg.password);
}

function loadSessions_() {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty(PROP_SESSIONS);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    const now = Date.now();
    return Array.isArray(arr) ? arr.filter(function (s) { return s && s.token && s.expiresAt > now; }) : [];
  } catch (_) {
    return [];
  }
}

function saveSessions_(sessions) {
  const trimmed = sessions.slice(-MAX_SESSIONS);
  PropertiesService.getScriptProperties().setProperty(PROP_SESSIONS, JSON.stringify(trimmed));
}

function createSession_(remember) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const hours = remember ? REMEMBER_HOURS : SESSION_HOURS;
  const expiresAt = Date.now() + hours * 3600 * 1000;
  const cfg = getAuthConfig_();
  const sessions = loadSessions_();
  sessions.push({ token: token, username: cfg.username, expiresAt: expiresAt });
  saveSessions_(sessions);
  return { token: token, username: cfg.username, expiresAt: new Date(expiresAt).toISOString() };
}

function getValidSession_(token) {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const sessions = loadSessions_();
  for (let i = 0; i < sessions.length; i++) {
    if (safeEqual_(sessions[i].token, clean)) {
      return sessions[i];
    }
  }
  return null;
}

function revokeSession_(token) {
  const clean = String(token || '').trim();
  if (!clean) return;
  const sessions = loadSessions_().filter(function (s) { return !safeEqual_(s.token, clean); });
  saveSessions_(sessions);
}

function revokeAllSessions_() {
  PropertiesService.getScriptProperties().deleteProperty(PROP_SESSIONS);
}

function isLoginRateLimited_() {
  const cache = CacheService.getScriptCache();
  const count = Number(cache.get('LOGIN_FAILS') || 0);
  return count >= 10;
}

function recordLoginFailure_() {
  const cache = CacheService.getScriptCache();
  const count = Number(cache.get('LOGIN_FAILS') || 0) + 1;
  cache.put('LOGIN_FAILS', String(count), 300); // 5-minute window
}

function clearLoginFailures_() {
  CacheService.getScriptCache().remove('LOGIN_FAILS');
}

/* ================= Spreadsheet Helpers ================= */

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#1e293b');
    headerRange.setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    sheet.getRange('A:Z').setNumberFormat('@');
  } else {
    const existing = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
    HEADERS.forEach(function (col) {
      if (existing.indexOf(col) === -1) {
        const nextCol = sheet.getLastColumn() + 1;
        const cell = sheet.getRange(1, nextCol);
        cell.setValue(col);
        cell.setFontWeight('bold');
        cell.setBackground('#1e293b');
        cell.setFontColor('#ffffff');
      }
    });
  }

  return sheet;
}

function getHeaderMap_(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), HEADERS.length);
  const row = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const map = {};
  row.forEach(function (name, idx) {
    if (name) map[String(name).trim()] = idx;
  });
  return { headers: row, map: map };
}

function rowToObject_(row, headers) {
  const obj = {};
  headers.forEach(function (key, i) {
    if (!key) return;
    const val = row[i];
    if (val instanceof Date) {
      if (key === 'dateReceived' || key === 'expectedDate') {
        obj[key] = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      } else {
        obj[key] = val.toISOString();
      }
    } else if (val === null || val === undefined) {
      obj[key] = '';
    } else if (['estimatedCost', 'advancePaid', 'finalCost', 'warrantyDays'].indexOf(key) !== -1) {
      const n = Number(val);
      obj[key] = isNaN(n) ? 0 : n;
    } else {
      obj[key] = String(val);
    }
  });
  return obj;
}

function sanitizeCell_(key, value) {
  if (value === null || value === undefined) return '';
  if (['estimatedCost', 'advancePaid', 'finalCost', 'warrantyDays'].indexOf(key) !== -1) {
    const num = Number(value);
    return isNaN(num) ? 0 : num;
  }
  const str = String(value);
  if (str.length > 0 && /^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function objectToRow_(obj, headers) {
  return headers.map(function (key) {
    return sanitizeCell_(key, obj[key]);
  });
}

function normalizePhone_(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function jsonOut_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function unauthorizedOut_() {
  return jsonOut_({
    ok: false,
    authError: true,
    error: 'Session expired or unauthorized. Please sign in.'
  });
}

function findRowIndexByJobNo_(sheet, headerMap, jobNo) {
  const colIdx = headerMap.map['jobNo'];
  if (colIdx === undefined) return -1;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const values = sheet.getRange(2, colIdx + 1, lastRow - 1, 1).getValues();
  const target = String(jobNo || '').trim().toLowerCase();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0] || '').trim().toLowerCase() === target) {
      return i + 2;
    }
  }
  return -1;
}

function generateNextJobNo_(sheet, headerMap, prefix) {
  const cleanPrefix = (prefix || 'REP').toString().trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'REP';
  const lastRow = sheet.getLastRow();
  let maxNum = 0;
  if (lastRow >= 2 && headerMap.map['jobNo'] !== undefined) {
    const colIdx = headerMap.map['jobNo'] + 1;
    const vals = sheet.getRange(2, colIdx, lastRow - 1, 1).getValues();
    vals.forEach(function (r) {
      const m = String(r[0] || '').match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
  }
  return cleanPrefix + '-' + String(maxNum + 1).padStart(4, '0');
}

/* ================= HTTP Handlers ================= */

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'ping').toLowerCase();

    if (action === 'ping') {
      const session = getValidSession_(params.token);
      if (!session) {
        return jsonOut_({
          ok: true,
          authEnabled: true,
          authenticated: false,
          serverTime: new Date().toISOString()
        });
      }
      const sheet = getSheet_();
      return jsonOut_({
        ok: true,
        authEnabled: true,
        authenticated: true,
        username: session.username,
        sheetName: sheet.getName(),
        spreadsheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
        recordCount: Math.max(sheet.getLastRow() - 1, 0),
        serverTime: new Date().toISOString()
      });
    }

    // Public customer status lookup (no login required, privacy-filtered)
    if (action === 'track') {
      const jobNo = String(params.jobNo || '').trim();
      const phoneInput = normalizePhone_(params.phone);
      if (!jobNo) {
        return jsonOut_({ ok: false, error: 'Please provide a Job Number.' });
      }
      const sheet = getSheet_();
      const meta = getHeaderMap_(sheet);
      const rowIdx = findRowIndexByJobNo_(sheet, meta, jobNo);
      if (rowIdx === -1) {
        return jsonOut_({ ok: false, error: 'Job number not found.' });
      }
      const row = sheet.getRange(rowIdx, 1, 1, meta.headers.length).getValues()[0];
      const fullRecord = rowToObject_(row, meta.headers);

      if (phoneInput) {
        const storedDigits = normalizePhone_(fullRecord.phone);
        const matches = storedDigits && (
          storedDigits === phoneInput ||
          (phoneInput.length >= 4 && storedDigits.slice(-phoneInput.length) === phoneInput)
        );
        if (!matches) {
          return jsonOut_({ ok: false, error: 'Phone number does not match this Job Number.' });
        }
      }

      const publicRecord = {};
      PUBLIC_TRACK_FIELDS.forEach(function (field) {
        publicRecord[field] = fullRecord[field] !== undefined ? fullRecord[field] : '';
      });
      return jsonOut_({ ok: true, record: publicRecord });
    }

    // Protected: verify active session token
    if (action === 'verify') {
      const session = getValidSession_(params.token);
      if (!session) return unauthorizedOut_();
      return jsonOut_({
        ok: true,
        username: session.username,
        expiresAt: new Date(session.expiresAt).toISOString()
      });
    }

    // Protected: list all repair records
    if (action === 'list') {
      const session = getValidSession_(params.token);
      if (!session) return unauthorizedOut_();
      const sheet = getSheet_();
      const meta = getHeaderMap_(sheet);
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) {
        return jsonOut_({
          ok: true,
          records: [],
          spreadsheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl()
        });
      }
      const data = sheet.getRange(2, 1, lastRow - 1, meta.headers.length).getValues();
      const records = data
        .map(function (row) { return rowToObject_(row, meta.headers); })
        .filter(function (rec) { return Boolean(rec.jobNo); });

      return jsonOut_({
        ok: true,
        records: records,
        spreadsheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl()
      });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '').toLowerCase();

    // Public: Login
    if (action === 'login') {
      if (isLoginRateLimited_()) {
        return jsonOut_({ ok: false, error: 'Too many failed attempts. Please wait 5 minutes and try again.' });
      }
      if (!verifyPassword_(body.username, body.password)) {
        recordLoginFailure_();
        return jsonOut_({ ok: false, authError: true, error: 'Invalid User ID or Password.' });
      }
      clearLoginFailures_();
      const session = createSession_(Boolean(body.remember));
      return jsonOut_({
        ok: true,
        token: session.token,
        username: session.username,
        expiresAt: session.expiresAt
      });
    }

    // Public/Safe: Logout
    if (action === 'logout') {
      revokeSession_(body.token);
      return jsonOut_({ ok: true });
    }

    // Everything below requires a valid session token
    const session = getValidSession_(body.token);
    if (!session) {
      return unauthorizedOut_();
    }

    // Change single-user ID and/or password (stored hashed in Google ScriptProperties)
    if (action === 'changecredentials') {
      if (!verifyPassword_(session.username, body.currentPassword)) {
        return jsonOut_({ ok: false, error: 'Current password is incorrect.' });
      }
      const newUser = String(body.newUsername || session.username).trim();
      const newPass = String(body.newPassword || '');
      if (!newUser) {
        return jsonOut_({ ok: false, error: 'User ID cannot be empty.' });
      }
      if (newPass.length < 4) {
        return jsonOut_({ ok: false, error: 'New password must be at least 4 characters.' });
      }
      const salt = Utilities.getUuid().replace(/-/g, '');
      const hash = sha256Hex_(salt + ':' + newPass);
      const props = PropertiesService.getScriptProperties();
      props.setProperty(PROP_USER, newUser);
      props.setProperty(PROP_SALT, salt);
      props.setProperty(PROP_PASS_HASH, hash);
      // Invalidate old sessions and issue a fresh token for the current device
      revokeAllSessions_();
      const fresh = createSession_(true);
      return jsonOut_({
        ok: true,
        token: fresh.token,
        username: fresh.username,
        expiresAt: fresh.expiresAt
      });
    }

    const sheet = getSheet_();
    const meta = getHeaderMap_(sheet);
    const now = new Date().toISOString();

    if (action === 'create') {
      const rec = body.record || {};
      if (!rec.jobNo || findRowIndexByJobNo_(sheet, meta, rec.jobNo) !== -1) {
        rec.jobNo = generateNextJobNo_(sheet, meta, body.prefix || 'REP');
      }
      rec.createdAt = rec.createdAt || now;
      rec.updatedAt = now;
      sheet.appendRow(objectToRow_(rec, meta.headers));
      return jsonOut_({ ok: true, record: rec });
    }

    if (action === 'update') {
      const rec = body.record || {};
      const rowIdx = findRowIndexByJobNo_(sheet, meta, rec.jobNo);
      if (rowIdx === -1) {
        return jsonOut_({ ok: false, error: 'Job not found: ' + rec.jobNo });
      }
      const existingRow = sheet.getRange(rowIdx, 1, 1, meta.headers.length).getValues()[0];
      const existing = rowToObject_(existingRow, meta.headers);
      const merged = Object.assign({}, existing, rec, {
        jobNo: existing.jobNo,
        createdAt: existing.createdAt || rec.createdAt || now,
        updatedAt: now
      });
      sheet.getRange(rowIdx, 1, 1, meta.headers.length).setValues([objectToRow_(merged, meta.headers)]);
      return jsonOut_({ ok: true, record: merged });
    }

    if (action === 'updatestatus') {
      const jobNo = body.jobNo;
      const status = body.status;
      const rowIdx = findRowIndexByJobNo_(sheet, meta, jobNo);
      if (rowIdx === -1) {
        return jsonOut_({ ok: false, error: 'Job not found: ' + jobNo });
      }
      if (meta.map['status'] !== undefined) {
        sheet.getRange(rowIdx, meta.map['status'] + 1).setValue(sanitizeCell_('status', status));
      }
      if (meta.map['updatedAt'] !== undefined) {
        sheet.getRange(rowIdx, meta.map['updatedAt'] + 1).setValue(now);
      }
      return jsonOut_({ ok: true, jobNo: jobNo, status: status, updatedAt: now });
    }

    if (action === 'delete') {
      const rowIdx = findRowIndexByJobNo_(sheet, meta, body.jobNo);
      if (rowIdx === -1) {
        return jsonOut_({ ok: false, error: 'Job not found: ' + body.jobNo });
      }
      sheet.deleteRow(rowIdx);
      return jsonOut_({ ok: true, deleted: body.jobNo });
    }

    if (action === 'bulkimport') {
      const incoming = Array.isArray(body.records) ? body.records : [];
      const existingMap = {};
      const lastRow = sheet.getLastRow();
      if (lastRow >= 2 && meta.map['jobNo'] !== undefined) {
        const vals = sheet.getRange(2, meta.map['jobNo'] + 1, lastRow - 1, 1).getValues();
        vals.forEach(function (r) {
          existingMap[String(r[0] || '').trim().toLowerCase()] = true;
        });
      }
      const rowsToAdd = [];
      incoming.forEach(function (rec) {
        const key = String(rec.jobNo || '').trim().toLowerCase();
        if (!key || existingMap[key]) return;
        rec.createdAt = rec.createdAt || now;
        rec.updatedAt = rec.updatedAt || now;
        rowsToAdd.push(objectToRow_(rec, meta.headers));
        existingMap[key] = true;
      });
      if (rowsToAdd.length > 0) {
        sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAdd.length, meta.headers.length).setValues(rowsToAdd);
      }
      return jsonOut_({ ok: true, imported: rowsToAdd.length, skipped: incoming.length - rowsToAdd.length });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}
