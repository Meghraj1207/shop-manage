/**
 * Data Storage & Google Sheets Sync Layer
 * Works offline in Local Mode (localStorage) out of the box,
 * and seamlessly syncs with Google Sheets via Apps Script Web App URL.
 */
(function () {
  const KEYS = {
    CONFIG: 'repairshop_config_v1',
    RECORDS: 'repairshop_records_v1',
    INIT: 'repairshop_initialized_v1',
    LAST_SYNC: 'repairshop_last_sync_v1',
    SESSION: 'repairshop_session_v1',
    LOCAL_AUTH: 'repairshop_local_auth_v1'
  };

  const STATUS_LIST = [
    'Pending',
    'Diagnosing',
    'Waiting for Parts',
    'In Progress',
    'Ready',
    'Delivered',
    'Cancelled'
  ];

  const DEVICE_TYPES = [
    'Laptop',
    'Desktop',
    'Mobile',
    'Tablet',
    'Printer',
    'Monitor',
    'Other'
  ];

  const COMMON_ACCESSORIES = [
    'Charger / Adapter',
    'Laptop Bag',
    'Power Cable',
    'Mouse',
    'Battery',
    'SIM / SD Card',
    'Box'
  ];

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDaysISO(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizePhone(phone) {
    return String(phone || '').replace(/\D/g, '');
  }

  function toNum(v) {
    const n = Number(v);
    return isNaN(n) ? 0 : n;
  }

  function getConfig() {
    const defaults = Object.assign({}, window.SHOP_DEFAULT_CONFIG || {});
    try {
      const saved = JSON.parse(localStorage.getItem(KEYS.CONFIG) || '{}');
      return Object.assign({}, defaults, saved);
    } catch (_) {
      return defaults;
    }
  }

  function saveConfig(partial) {
    const current = getConfig();
    const next = Object.assign({}, current, partial);
    if (next.scriptUrl) {
      next.scriptUrl = String(next.scriptUrl).trim();
    }
    if (next.spreadsheetUrl) {
      next.spreadsheetUrl = String(next.spreadsheetUrl).trim();
    }
    if (next.jobPrefix) {
      next.jobPrefix = String(next.jobPrefix).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'REP';
    }
    localStorage.setItem(KEYS.CONFIG, JSON.stringify(next));
    return next;
  }

  function resetConfigOverrides() {
    localStorage.removeItem(KEYS.CONFIG);
    return getConfig();
  }

  function isCloudConfigured(cfg) {
    const c = cfg || getConfig();
    return Boolean(c.scriptUrl && /^https:\/\/script\.google\.com\//i.test(c.scriptUrl.trim()));
  }

  function generateConfigJsFile(cfg) {
    const c = cfg || getConfig();
    const clean = {
      scriptUrl: c.scriptUrl || '',
      spreadsheetUrl: c.spreadsheetUrl || '',
      shopName: c.shopName || 'My Repair Shop',
      shopTagline: c.shopTagline || '',
      shopPhone: c.shopPhone || '',
      shopEmail: c.shopEmail || '',
      shopAddress: c.shopAddress || '',
      shopGst: c.shopGst || '',
      jobPrefix: c.jobPrefix || 'REP',
      currency: c.currency || '₹',
      defaultWarrantyDays: toNum(c.defaultWarrantyDays || 30),
      terms: c.terms || '',
      printLayout: c.printLayout || 'a4-dual'
    };
    return '// Login credentials stay privately in google-apps-script/Code.gs (never in this public file).\n'
      + 'window.SHOP_DEFAULT_CONFIG = ' + JSON.stringify(clean, null, 2) + ';\n';
  }

  function sampleRecords() {
    const now = new Date().toISOString();
    return [
      {
        jobNo: 'REP-0001',
        dateReceived: addDaysISO(-5),
        expectedDate: addDaysISO(-2),
        status: 'Delivered',
        customerName: 'Rahul Sharma',
        phone: '9876543210',
        altPhone: '',
        email: 'rahul.sharma@example.com',
        address: '14 MG Road, Sector 5',
        deviceType: 'Laptop',
        brandModel: 'HP Pavilion 15-eg2000',
        serialNo: '5CD2184KLM',
        accessories: 'Charger / Adapter, Laptop Bag',
        deviceCondition: 'Minor lid scratches, powers on',
        devicePasscode: '1234',
        problem: 'Screen flickering and hinge feels loose on the left side.',
        diagnosis: 'Replaced loose left hinge bracket and reseated eDP display cable.',
        technician: 'Arjun',
        estimatedCost: 2200,
        advancePaid: 500,
        finalCost: 2000,
        warrantyDays: 90,
        paymentStatus: 'Paid',
        internalNotes: 'Repeat customer — gave ₹200 loyalty discount.',
        createdAt: now,
        updatedAt: now
      },
      {
        jobNo: 'REP-0002',
        dateReceived: addDaysISO(-2),
        expectedDate: addDaysISO(0),
        status: 'Ready',
        customerName: 'Priya Verma',
        phone: '9811223344',
        altPhone: '9811223355',
        email: 'priya.v@example.com',
        address: '22 Park Avenue',
        deviceType: 'Laptop',
        brandModel: 'Dell Inspiron 14 5420',
        serialNo: 'DL99283AB',
        accessories: 'Charger / Adapter',
        deviceCondition: 'Clean body, battery health low',
        devicePasscode: '',
        problem: 'Battery drains in 20 minutes and laptop gets very hot.',
        diagnosis: 'Replaced thermal paste, cleaned fan dust, installed new 3-cell OEM battery.',
        technician: 'Arjun',
        estimatedCost: 3800,
        advancePaid: 1000,
        finalCost: 3800,
        warrantyDays: 180,
        paymentStatus: 'Partial',
        internalNotes: 'Informed customer via WhatsApp; ready for pickup.',
        createdAt: now,
        updatedAt: now
      },
      {
        jobNo: 'REP-0003',
        dateReceived: addDaysISO(-1),
        expectedDate: addDaysISO(2),
        status: 'Waiting for Parts',
        customerName: 'Amit Patel',
        phone: '9765432109',
        altPhone: '',
        email: '',
        address: '8 Station Colony',
        deviceType: 'Laptop',
        brandModel: 'Lenovo ThinkPad T14',
        serialNo: 'PF3X89Q1',
        accessories: 'Charger / Adapter, Mouse',
        deviceCondition: 'No visible damage',
        devicePasscode: '',
        problem: 'Keyboard keys E, R, T not working after light coffee spill.',
        diagnosis: 'Motherboard safe; backlit replacement keyboard ordered from supplier.',
        technician: 'Sameer',
        estimatedCost: 2800,
        advancePaid: 500,
        finalCost: 0,
        warrantyDays: 90,
        paymentStatus: 'Partial',
        internalNotes: 'Part ETA tomorrow afternoon.',
        createdAt: now,
        updatedAt: now
      },
      {
        jobNo: 'REP-0004',
        dateReceived: todayISO(),
        expectedDate: addDaysISO(1),
        status: 'Pending',
        customerName: 'Rahul Sharma',
        phone: '9876543210',
        altPhone: '',
        email: 'rahul.sharma@example.com',
        address: '14 MG Road, Sector 5',
        deviceType: 'Desktop',
        brandModel: 'Custom Office PC (i5)',
        serialNo: '',
        accessories: 'Power Cable',
        deviceCondition: 'Dusty cabinet, powers on with no display',
        devicePasscode: '',
        problem: 'Slow boot and upgrading from 256GB HDD to 512GB NVMe SSD + RAM check.',
        diagnosis: '',
        technician: 'Sameer',
        estimatedCost: 4200,
        advancePaid: 0,
        finalCost: 0,
        warrantyDays: 365,
        paymentStatus: 'Unpaid',
        internalNotes: 'Check if data clone is needed.',
        createdAt: now,
        updatedAt: now
      }
    ];
  }

  function readLocal() {
    try {
      const initialized = localStorage.getItem(KEYS.INIT);
      if (!initialized && !isCloudConfigured()) {
        const samples = sampleRecords();
        writeLocal(samples);
        localStorage.setItem(KEYS.INIT, '1');
        return samples;
      }
      const data = JSON.parse(localStorage.getItem(KEYS.RECORDS) || '[]');
      return Array.isArray(data) ? data : [];
    } catch (_) {
      return [];
    }
  }

  function writeLocal(records) {
    localStorage.setItem(KEYS.RECORDS, JSON.stringify(records));
    localStorage.setItem(KEYS.INIT, '1');
  }

  function setLastSync() {
    localStorage.setItem(KEYS.LAST_SYNC, new Date().toISOString());
  }

  function getLastSync() {
    return localStorage.getItem(KEYS.LAST_SYNC) || '';
  }

  function computeBilling(rec) {
    const est = toNum(rec.estimatedCost);
    const fin = toNum(rec.finalCost);
    const adv = toNum(rec.advancePaid);
    const total = fin > 0 ? fin : est;
    const balance = Math.max(0, total - adv);
    const overpaid = adv > total ? adv - total : 0;
    return { total, advance: adv, balance, overpaid, estimated: est, final: fin };
  }

  function computePaymentStatus(rec) {
    const { total, advance } = computeBilling(rec);
    if (total <= 0) return advance > 0 ? 'Partial' : 'Unpaid';
    if (advance >= total) return 'Paid';
    if (advance > 0) return 'Partial';
    return 'Unpaid';
  }

  function generateNextJobNo(records, prefix) {
    const cfg = getConfig();
    const cleanPrefix = (prefix || cfg.jobPrefix || 'REP').toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'REP';
    let maxNum = 0;
    (records || []).forEach(function (r) {
      const m = String(r.jobNo || '').match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return `${cleanPrefix}-${String(maxNum + 1).padStart(4, '0')}`;
  }

  function formatCurrency(amount, currency) {
    const cfg = getConfig();
    const sym = currency !== undefined ? currency : (cfg.currency || '₹');
    const n = toNum(amount);
    return `${sym}${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr.length === 10 ? dateStr + 'T00:00:00' : dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function getCustomersSummary(records) {
    const map = new Map();
    (records || []).forEach(function (r) {
      const phoneKey = normalizePhone(r.phone);
      const nameKey = String(r.customerName || '').trim().toLowerCase();
      const key = phoneKey || nameKey || r.jobNo;
      if (!map.has(key)) {
        map.set(key, {
          key,
          customerName: r.customerName || 'Unnamed',
          phone: r.phone || '',
          altPhone: r.altPhone || '',
          email: r.email || '',
          address: r.address || '',
          totalJobs: 0,
          activeJobs: 0,
          totalSpent: 0,
          balanceDue: 0,
          lastVisit: '',
          jobs: []
        });
      }
      const c = map.get(key);
      // Keep richest info
      if (!c.email && r.email) c.email = r.email;
      if (!c.address && r.address) c.address = r.address;
      if (!c.altPhone && r.altPhone) c.altPhone = r.altPhone;
      if (r.customerName && r.dateReceived >= c.lastVisit) {
        c.customerName = r.customerName;
      }
      const bill = computeBilling(r);
      c.totalJobs += 1;
      if (r.status !== 'Delivered' && r.status !== 'Cancelled') {
        c.activeJobs += 1;
      }
      if (r.status !== 'Cancelled') {
        c.totalSpent += bill.total;
        c.balanceDue += bill.balance;
      }
      if (!c.lastVisit || String(r.dateReceived || '') > c.lastVisit) {
        c.lastVisit = String(r.dateReceived || '');
      }
      c.jobs.push(r);
    });

    const list = Array.from(map.values());
    list.forEach(function (c) {
      c.jobs.sort(function (a, b) {
        return String(b.dateReceived || '').localeCompare(String(a.dateReceived || '')) ||
          String(b.jobNo || '').localeCompare(String(a.jobNo || ''));
      });
    });
    list.sort(function (a, b) {
      return String(b.lastVisit || '').localeCompare(String(a.lastVisit || ''));
    });
    return list;
  }

  /* ================= Auth & Session Helpers ================= */
  function getSession() {
    const raw = sessionStorage.getItem(KEYS.SESSION) || localStorage.getItem(KEYS.SESSION);
    if (!raw) return null;
    try {
      const s = JSON.parse(raw);
      if (!s || !s.token) return null;
      if (s.expiresAt && new Date(s.expiresAt).getTime() <= Date.now()) {
        clearSession();
        return null;
      }
      return s;
    } catch (_) {
      return null;
    }
  }

  function saveSession(session, remember) {
    sessionStorage.removeItem(KEYS.SESSION);
    localStorage.removeItem(KEYS.SESSION);
    const data = JSON.stringify({
      token: session.token,
      username: session.username || 'admin',
      mode: session.mode || 'local',
      expiresAt: session.expiresAt || new Date(Date.now() + 12 * 3600 * 1000).toISOString()
    });
    if (remember) {
      localStorage.setItem(KEYS.SESSION, data);
    } else {
      sessionStorage.setItem(KEYS.SESSION, data);
    }
  }

  function clearSession(clearCloudCache) {
    sessionStorage.removeItem(KEYS.SESSION);
    localStorage.removeItem(KEYS.SESSION);
    if (clearCloudCache && isCloudConfigured()) {
      localStorage.removeItem(KEYS.RECORDS);
      localStorage.removeItem(KEYS.LAST_SYNC);
    }
  }

  function getLocalAuth() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEYS.LOCAL_AUTH) || 'null');
      if (raw && raw.username && raw.password) return raw;
    } catch (_) {}
    return { username: 'admin', password: 'admin123' };
  }

  function makeApiError(json, fallback) {
    const err = new Error(json.error || fallback);
    if (json.authError) err.authError = true;
    return err;
  }

  async function apiGet(params, overrideCfg) {
    const cfg = overrideCfg || getConfig();
    if (!isCloudConfigured(cfg)) {
      throw new Error('Google Apps Script URL is not configured.');
    }
    const qs = new URLSearchParams(params);
    if (!params.token && params.action !== 'track') {
      const s = getSession();
      if (s && s.mode === 'cloud' && s.token) {
        qs.set('token', s.token);
      }
    }
    const url = cfg.scriptUrl.trim() + (cfg.scriptUrl.includes('?') ? '&' : '?') + qs.toString();
    const res = await fetch(url, { method: 'GET', redirect: 'follow' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: Failed to reach Google Sheet.`);
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (_) {
      throw new Error('Unexpected response from script URL. Make sure it ends in /exec and access is set to "Anyone".');
    }
    if (!json.ok) {
      throw makeApiError(json, 'Google Sheet returned an error.');
    }
    return json;
  }

  async function apiPost(payload, overrideCfg) {
    const cfg = overrideCfg || getConfig();
    if (!isCloudConfigured(cfg)) {
      throw new Error('Google Apps Script URL is not configured.');
    }
    const body = Object.assign({}, payload);
    if (!body.token && body.action !== 'login') {
      const s = getSession();
      if (s && s.mode === 'cloud' && s.token) {
        body.token = s.token;
      }
    }
    // Using text/plain avoids CORS OPTIONS preflight against Google Apps Script
    const res = await fetch(cfg.scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow'
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: Failed to save to Google Sheet.`);
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (_) {
      throw new Error('Unexpected response from script URL. Check Apps Script deployment permissions.');
    }
    if (!json.ok) {
      throw makeApiError(json, 'Failed to update Google Sheet.');
    }
    return json;
  }

  async function login(username, password, remember) {
    const u = String(username || '').trim();
    const p = String(password || '');
    if (!u || !p) throw new Error('Please enter both User ID and Password.');

    if (isCloudConfigured()) {
      const res = await apiPost({ action: 'login', username: u, password: p, remember: Boolean(remember) });
      const session = {
        token: res.token,
        username: res.username || u,
        mode: 'cloud',
        expiresAt: res.expiresAt
      };
      saveSession(session, Boolean(remember));
      return session;
    }

    // Local Demo Mode authentication
    const localAuth = getLocalAuth();
    if (u.toLowerCase() !== String(localAuth.username).toLowerCase() || p !== String(localAuth.password)) {
      throw new Error('Invalid User ID or Password. (Demo default: admin / admin123)');
    }
    const hours = remember ? 168 : 12;
    const session = {
      token: 'local-' + Math.random().toString(36).slice(2),
      username: localAuth.username,
      mode: 'local',
      expiresAt: new Date(Date.now() + hours * 3600 * 1000).toISOString()
    };
    saveSession(session, Boolean(remember));
    return session;
  }

  async function logout() {
    const s = getSession();
    if (s && s.mode === 'cloud' && isCloudConfigured()) {
      try {
        await apiPost({ action: 'logout', token: s.token });
      } catch (_) {}
    }
    clearSession(true);
  }

  async function verifySession() {
    const s = getSession();
    if (!s) return null;
    if (isCloudConfigured()) {
      if (s.mode !== 'cloud') {
        clearSession(false);
        return null;
      }
      try {
        const res = await apiGet({ action: 'verify', token: s.token });
        return Object.assign({}, s, { username: res.username || s.username, expiresAt: res.expiresAt || s.expiresAt });
      } catch (err) {
        if (err && err.authError) {
          clearSession(true);
          return null;
        }
        // Network issue: fail closed or return null to prompt sign-in safely?
        throw err;
      }
    }
    return s;
  }

  async function changeCredentials(currentPassword, newUsername, newPassword) {
    const s = getSession();
    if (!s) throw new Error('You must be signed in to update credentials.');

    if (isCloudConfigured()) {
      const res = await apiPost({
        action: 'changeCredentials',
        token: s.token,
        currentPassword: String(currentPassword || ''),
        newUsername: String(newUsername || '').trim(),
        newPassword: String(newPassword || '')
      });
      const remember = Boolean(localStorage.getItem(KEYS.SESSION));
      const updated = {
        token: res.token,
        username: res.username,
        mode: 'cloud',
        expiresAt: res.expiresAt
      };
      saveSession(updated, remember);
      return updated;
    }

    const localAuth = getLocalAuth();
    if (String(currentPassword || '') !== String(localAuth.password)) {
      throw new Error('Current password is incorrect.');
    }
    const cleanUser = String(newUsername || localAuth.username).trim();
    const cleanPass = String(newPassword || '');
    if (!cleanUser) throw new Error('User ID cannot be empty.');
    if (cleanPass.length < 4) throw new Error('New password must be at least 4 characters.');
    localStorage.setItem(KEYS.LOCAL_AUTH, JSON.stringify({ username: cleanUser, password: cleanPass }));
    const updated = Object.assign({}, s, { username: cleanUser });
    saveSession(updated, Boolean(localStorage.getItem(KEYS.SESSION)));
    return updated;
  }

  async function ping(scriptUrl) {
    const tempCfg = Object.assign({}, getConfig(), {
      scriptUrl: (scriptUrl || '').trim()
    });
    return apiGet({ action: 'ping' }, tempCfg);
  }

  async function loadAll() {
    const cfg = getConfig();
    if (!isCloudConfigured(cfg)) {
      return { mode: 'local', records: readLocal(), syncedAt: '' };
    }
    const data = await apiGet({ action: 'list' }, cfg);
    const records = Array.isArray(data.records) ? data.records : [];
    writeLocal(records);
    setLastSync();
    if (data.spreadsheetUrl && !cfg.spreadsheetUrl) {
      saveConfig({ spreadsheetUrl: data.spreadsheetUrl });
    }
    return { mode: 'cloud', records, syncedAt: getLastSync(), spreadsheetUrl: data.spreadsheetUrl };
  }

  async function create(record) {
    const cfg = getConfig();
    const now = new Date().toISOString();
    const clean = Object.assign({}, record, {
      estimatedCost: toNum(record.estimatedCost),
      advancePaid: toNum(record.advancePaid),
      finalCost: toNum(record.finalCost),
      warrantyDays: toNum(record.warrantyDays),
      createdAt: record.createdAt || now,
      updatedAt: now
    });
    if (!clean.paymentStatus) {
      clean.paymentStatus = computePaymentStatus(clean);
    }

    if (isCloudConfigured(cfg)) {
      const res = await apiPost({ action: 'create', record: clean, prefix: cfg.jobPrefix }, cfg);
      const saved = res.record || clean;
      const list = readLocal();
      list.push(saved);
      writeLocal(list);
      setLastSync();
      return { mode: 'cloud', record: saved };
    }

    const list = readLocal();
    if (!clean.jobNo || list.some(r => String(r.jobNo).toLowerCase() === String(clean.jobNo).toLowerCase())) {
      clean.jobNo = generateNextJobNo(list, cfg.jobPrefix);
    }
    list.push(clean);
    writeLocal(list);
    return { mode: 'local', record: clean };
  }

  async function update(record) {
    const cfg = getConfig();
    const now = new Date().toISOString();
    const clean = Object.assign({}, record, {
      estimatedCost: toNum(record.estimatedCost),
      advancePaid: toNum(record.advancePaid),
      finalCost: toNum(record.finalCost),
      warrantyDays: toNum(record.warrantyDays),
      updatedAt: now
    });

    if (isCloudConfigured(cfg)) {
      const res = await apiPost({ action: 'update', record: clean }, cfg);
      const saved = res.record || clean;
      const list = readLocal();
      const idx = list.findIndex(r => String(r.jobNo).toLowerCase() === String(saved.jobNo).toLowerCase());
      if (idx !== -1) list[idx] = saved;
      else list.push(saved);
      writeLocal(list);
      setLastSync();
      return { mode: 'cloud', record: saved };
    }

    const list = readLocal();
    const idx = list.findIndex(r => String(r.jobNo).toLowerCase() === String(clean.jobNo).toLowerCase());
    if (idx === -1) throw new Error('Record not found: ' + clean.jobNo);
    const merged = Object.assign({}, list[idx], clean, { createdAt: list[idx].createdAt || now });
    list[idx] = merged;
    writeLocal(list);
    return { mode: 'local', record: merged };
  }

  async function updateStatus(jobNo, status) {
    const cfg = getConfig();
    const now = new Date().toISOString();
    if (isCloudConfigured(cfg)) {
      await apiPost({ action: 'updateStatus', jobNo, status }, cfg);
      setLastSync();
    }
    const list = readLocal();
    const idx = list.findIndex(r => String(r.jobNo).toLowerCase() === String(jobNo).toLowerCase());
    if (idx !== -1) {
      list[idx].status = status;
      list[idx].updatedAt = now;
      writeLocal(list);
    }
    return { mode: isCloudConfigured(cfg) ? 'cloud' : 'local' };
  }

  async function remove(jobNo) {
    const cfg = getConfig();
    if (isCloudConfigured(cfg)) {
      await apiPost({ action: 'delete', jobNo }, cfg);
      setLastSync();
    }
    const list = readLocal().filter(r => String(r.jobNo).toLowerCase() !== String(jobNo).toLowerCase());
    writeLocal(list);
    return { mode: isCloudConfigured(cfg) ? 'cloud' : 'local' };
  }

  async function pushLocalToSheet() {
    const cfg = getConfig();
    if (!isCloudConfigured(cfg)) {
      throw new Error('Configure and save your Google Apps Script URL first.');
    }
    const localRecords = readLocal();
    if (!localRecords.length) {
      return { imported: 0, skipped: 0 };
    }
    const res = await apiPost({ action: 'bulkImport', records: localRecords }, cfg);
    setLastSync();
    return res;
  }

  async function trackPublic(jobNo, phone) {
    const cfg = getConfig();
    const cleanJob = String(jobNo || '').trim();
    const cleanPhone = normalizePhone(phone);
    if (!cleanJob) throw new Error('Please enter your Job Number.');

    if (isCloudConfigured(cfg)) {
      const params = { action: 'track', jobNo: cleanJob };
      if (cleanPhone) params.phone = cleanPhone;
      const res = await apiGet(params, cfg);
      return { mode: 'cloud', record: res.record };
    }

    // Local fallback (for demo / same-browser preview)
    const list = readLocal();
    const found = list.find(r => String(r.jobNo || '').toLowerCase() === cleanJob.toLowerCase());
    if (!found) throw new Error('Job number not found.');
    if (cleanPhone) {
      const storedDigits = normalizePhone(found.phone);
      const matches = storedDigits && (
        storedDigits === cleanPhone ||
        (cleanPhone.length >= 4 && storedDigits.slice(-cleanPhone.length) === cleanPhone)
      );
      if (!matches) throw new Error('Phone number does not match this Job Number.');
    }
    // Strip sensitive fields just like the Apps Script endpoint
    return {
      mode: 'local',
      record: {
        jobNo: found.jobNo,
        dateReceived: found.dateReceived,
        expectedDate: found.expectedDate,
        status: found.status,
        customerName: found.customerName,
        deviceType: found.deviceType,
        brandModel: found.brandModel,
        problem: found.problem,
        diagnosis: found.diagnosis,
        estimatedCost: found.estimatedCost,
        advancePaid: found.advancePaid,
        finalCost: found.finalCost,
        warrantyDays: found.warrantyDays,
        paymentStatus: found.paymentStatus,
        updatedAt: found.updatedAt
      }
    };
  }

  function clearLocalData() {
    writeLocal([]);
  }

  function loadDemoData() {
    const samples = sampleRecords();
    writeLocal(samples);
    return samples;
  }

  const EXPORT_COLUMNS = [
    'jobNo', 'dateReceived', 'expectedDate', 'status',
    'customerName', 'phone', 'altPhone', 'email', 'address',
    'deviceType', 'brandModel', 'serialNo', 'accessories',
    'deviceCondition', 'devicePasscode', 'problem', 'diagnosis',
    'technician', 'estimatedCost', 'advancePaid', 'finalCost',
    'warrantyDays', 'paymentStatus', 'internalNotes', 'updatedAt', 'createdAt'
  ];

  function csvCell(v) {
    const s = String(v === null || v === undefined ? '' : v);
    if (/[",\n\r]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportCSV(records) {
    const lines = [EXPORT_COLUMNS.join(',')];
    (records || []).forEach(function (r) {
      lines.push(EXPORT_COLUMNS.map(k => csvCell(r[k])).join(','));
    });
    return lines.join('\r\n');
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(cell);
          cell = '';
        } else if (ch === '\n') {
          row.push(cell);
          if (row.some(c => c.trim() !== '')) rows.push(row);
          row = [];
          cell = '';
        } else if (ch !== '\r') {
          cell += ch;
        }
      }
    }
    row.push(cell);
    if (row.some(c => c.trim() !== '')) rows.push(row);
    if (rows.length < 2) return [];
    const headers = rows[0].map(h => h.trim());
    return rows.slice(1).map(function (r) {
      const obj = {};
      headers.forEach(function (h, idx) {
        if (!h) return;
        obj[h] = r[idx] !== undefined ? r[idx] : '';
      });
      return obj;
    }).filter(obj => Boolean(obj.jobNo || obj.customerName));
  }

  window.ShopStorage = {
    STATUS_LIST,
    DEVICE_TYPES,
    COMMON_ACCESSORIES,
    todayISO,
    addDaysISO,
    escapeHtml,
    normalizePhone,
    toNum,
    getConfig,
    saveConfig,
    resetConfigOverrides,
    isCloudConfigured,
    generateConfigJsFile,
    readLocal,
    writeLocal,
    getLastSync,
    computeBilling,
    computePaymentStatus,
    generateNextJobNo,
    formatCurrency,
    formatDate,
    getCustomersSummary,
    getSession,
    clearSession,
    login,
    logout,
    verifySession,
    changeCredentials,
    ping,
    loadAll,
    create,
    update,
    updateStatus,
    remove,
    pushLocalToSheet,
    trackPublic,
    clearLocalData,
    loadDemoData,
    exportCSV,
    parseCSV
  };
})();
