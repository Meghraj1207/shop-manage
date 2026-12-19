/**
 * Main Shop Management UI Controller
 */
(function () {
  const S = window.ShopStorage;
  const P = window.ShopPrint;

  const state = {
    records: [],
    mode: 'local',
    session: null,
    editingJobNo: null,
    activePrintRecord: null,
    activeDetailJobNo: null,
    activeCustomerKey: null,
    lastSyncError: '',
    currentView: 'dashboard'
  };

  const VIEW_TITLES = {
    dashboard: 'Dashboard',
    form: 'New Repair Job',
    records: 'Repair Records',
    customers: 'Customers Database',
    settings: 'Google Sheet & Settings'
  };

  const STATUS_CLASS = {
    'Pending': 'badge-pending',
    'Diagnosing': 'badge-diagnosing',
    'Waiting for Parts': 'badge-waiting',
    'In Progress': 'badge-progress',
    'Ready': 'badge-ready',
    'Delivered': 'badge-delivered',
    'Cancelled': 'badge-cancelled'
  };

  const STATUS_COLORS = {
    'Pending': '#f59e0b',
    'Diagnosing': '#7c3aed',
    'Waiting for Parts': '#ea580c',
    'In Progress': '#2563eb',
    'Ready': '#059669',
    'Delivered': '#64748b',
    'Cancelled': '#dc2626'
  };

  const ICONS = {
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>'
  };

  const $ = (id) => document.getElementById(id);
  const esc = S.escapeHtml;

  function toast(message, type) {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function applyBranding() {
    const cfg = S.getConfig();
    const name = cfg.shopName || 'Repair Shop';
    document.title = `${name} — Repair Shop Manager`;
    $('sidebar-shop-name').textContent = name;
    document.querySelectorAll('.currency-sym').forEach(el => {
      el.textContent = cfg.currency || '₹';
    });

    const sheetBtn = $('btn-open-sheet');
    if (cfg.spreadsheetUrl) {
      sheetBtn.href = cfg.spreadsheetUrl;
      sheetBtn.classList.remove('hidden');
    } else {
      sheetBtn.classList.add('hidden');
    }
  }

  function updateSyncBadge() {
    const dot = $('sync-dot');
    const label = $('sync-label');
    const meta = $('sync-meta');
    const banner = $('local-mode-banner');
    const configured = S.isCloudConfigured();

    dot.className = 'sync-dot';
    if (state.lastSyncError) {
      dot.classList.add('error');
      label.textContent = 'Sync Issue';
      meta.textContent = 'Showing cached data';
      banner.classList.add('hidden');
    } else if (configured && state.mode === 'cloud') {
      dot.classList.add('online');
      label.textContent = 'Google Sheet Connected';
      const ts = S.getLastSync();
      meta.textContent = ts ? 'Synced ' + new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Live sync active';
      banner.classList.add('hidden');
    } else {
      label.textContent = 'Local Demo Mode';
      meta.textContent = configured ? 'Not synced yet' : 'Saved in this browser';
      banner.classList.toggle('hidden', configured);
    }
  }

  function switchView(viewName, options) {
    if (!VIEW_TITLES[viewName]) viewName = 'dashboard';
    state.currentView = viewName;
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
    $('view-' + viewName).classList.add('active');

    document.querySelectorAll('.nav-item[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    if (viewName === 'form' && state.editingJobNo) {
      $('page-title').textContent = `Edit Job ${state.editingJobNo}`;
    } else {
      $('page-title').textContent = VIEW_TITLES[viewName];
    }

    // Close mobile sidebar
    $('sidebar').classList.remove('open');
    $('sidebar-backdrop').classList.remove('open');
    window.scrollTo({ top: 0, behavior: 'auto' });

    if (viewName === 'form' && !(options && options.keepForm)) {
      if (!state.editingJobNo) prepareNewForm();
    } else if (viewName === 'settings') {
      populateSettingsForm();
    } else if (viewName === 'dashboard') {
      renderDashboard();
    } else if (viewName === 'records') {
      renderRecordsTable();
    } else if (viewName === 'customers') {
      renderCustomersTable();
    }
  }

  function populateSelectOptions() {
    const statusOpts = S.STATUS_LIST.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    $('f-status').innerHTML = statusOpts;
    $('filter-status').innerHTML = '<option value="">All Statuses</option>' + statusOpts;

    const devOpts = S.DEVICE_TYPES.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
    $('f-deviceType').innerHTML = devOpts;
    $('filter-device').innerHTML = '<option value="">All Devices</option>' + devOpts;

    $('accessories-chips').innerHTML = S.COMMON_ACCESSORIES.map(acc => `
      <label class="chip">
        <input type="checkbox" name="acc" value="${esc(acc)}">
        <span>${esc(acc)}</span>
      </label>
    `).join('');
  }

  function updateCountsAndDatalists() {
    $('nav-records-count').textContent = state.records.length;
    const customers = S.getCustomersSummary(state.records);
    $('nav-customers-count').textContent = customers.length;

    $('customer-phone-list').innerHTML = customers
      .filter(c => c.phone)
      .map(c => `<option value="${esc(c.phone)}">${esc(c.customerName)} (${c.totalJobs} job${c.totalJobs > 1 ? 's' : ''})</option>`)
      .join('');
    $('customer-name-list').innerHTML = customers
      .map(c => `<option value="${esc(c.customerName)}">${esc(c.phone)}</option>`)
      .join('');
  }

  function renderAll() {
    applyBranding();
    updateSyncBadge();
    updateCountsAndDatalists();
    renderDashboard();
    renderRecordsTable();
    renderCustomersTable();
  }

  function statusBadge(status) {
    const cls = STATUS_CLASS[status] || 'badge-pending';
    return `<span class="badge ${cls}">${esc(status || 'Pending')}</span>`;
  }

  function inlineStatusSelect(rec) {
    const cls = STATUS_CLASS[rec.status] || 'badge-pending';
    const opts = S.STATUS_LIST.map(st =>
      `<option value="${esc(st)}" ${rec.status === st ? 'selected' : ''}>${esc(st)}</option>`
    ).join('');
    return `<select class="inline-status-select ${cls}" data-action="quick-status" data-job="${esc(rec.jobNo)}" aria-label="Change status for ${esc(rec.jobNo)}">${opts}</select>`;
  }

  /* ================= Dashboard ================= */
  function renderDashboard() {
    const cfg = S.getConfig();
    const records = state.records;
    const active = records.filter(r => r.status !== 'Delivered' && r.status !== 'Cancelled');
    const ready = records.filter(r => r.status === 'Ready');
    const today = S.todayISO();
    const todayCount = records.filter(r => r.dateReceived === today).length;
    const customers = S.getCustomersSummary(records);

    let pendingBalance = 0;
    let totalRevenue = 0;
    records.forEach(r => {
      if (r.status === 'Cancelled') return;
      const bill = S.computeBilling(r);
      pendingBalance += bill.balance;
      if (r.status === 'Delivered' || r.paymentStatus === 'Paid') {
        totalRevenue += bill.total;
      } else {
        totalRevenue += bill.advance;
      }
    });

    $('dashboard-stats').innerHTML = `
      <div class="stat-card">
        <div>
          <div class="stat-label">Total Jobs</div>
          <div class="stat-value">${records.length}</div>
          <div class="stat-hint">${todayCount} received today</div>
        </div>
        <div class="stat-icon blue"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg></div>
      </div>
      <div class="stat-card">
        <div>
          <div class="stat-label">Active Repairs</div>
          <div class="stat-value">${active.length}</div>
          <div class="stat-hint">${ready.length} ready for pickup</div>
        </div>
        <div class="stat-icon amber"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
      </div>
      <div class="stat-card">
        <div>
          <div class="stat-label">Customers</div>
          <div class="stat-value">${customers.length}</div>
          <div class="stat-hint">${customers.filter(c => c.totalJobs > 1).length} repeat clients</div>
        </div>
        <div class="stat-icon purple"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></div>
      </div>
      <div class="stat-card">
        <div>
          <div class="stat-label">Balance Due</div>
          <div class="stat-value">${esc(S.formatCurrency(pendingBalance, cfg.currency))}</div>
          <div class="stat-hint">Collected: ${esc(S.formatCurrency(totalRevenue, cfg.currency))}</div>
        </div>
        <div class="stat-icon green"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg></div>
      </div>
    `;

    const recent = records.slice().sort((a, b) =>
      String(b.dateReceived || '').localeCompare(String(a.dateReceived || '')) ||
      String(b.jobNo || '').localeCompare(String(a.jobNo || ''))
    ).slice(0, 6);

    const tbody = $('recent-jobs-body');
    if (!recent.length) {
      tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><h3>No repair jobs yet</h3><p>Click "New Repair Job" to log your first device.</p></div></td></tr>`;
    } else {
      tbody.innerHTML = recent.map(r => {
        const bill = S.computeBilling(r);
        return `
          <tr>
            <td><strong class="mono">${esc(r.jobNo)}</strong><div class="cell-sub nowrap">${esc(S.formatDate(r.dateReceived))}</div></td>
            <td><div class="cell-main">${esc(r.customerName)}</div><div class="cell-sub mono">${esc(r.phone)}</div></td>
            <td><div class="cell-main">${esc(r.brandModel || '—')}</div><div class="cell-sub">${esc(r.deviceType)}</div></td>
            <td>${statusBadge(r.status)}</td>
            <td><strong style="color:${bill.balance > 0 ? 'var(--danger)' : 'var(--success)'};">${esc(S.formatCurrency(bill.balance, cfg.currency))}</strong></td>
            <td>
              <div class="row-actions">
                <button class="icon-btn" title="Print Receipt" data-action="print" data-job="${esc(r.jobNo)}">${ICONS.print}</button>
                <button class="icon-btn" title="Edit" data-action="edit" data-job="${esc(r.jobNo)}">${ICONS.edit}</button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    const totalForBars = Math.max(records.length, 1);
    $('status-breakdown').innerHTML = S.STATUS_LIST.map(st => {
      const count = records.filter(r => r.status === st).length;
      const pct = Math.round((count / totalForBars) * 100);
      return `
        <div class="status-bar-item">
          <span class="status-bar-name">${esc(st)}</span>
          <div class="status-bar-track">
            <div class="status-bar-fill" style="width:${pct}%; background:${STATUS_COLORS[st] || '#64748b'};"></div>
          </div>
          <span class="status-bar-count">${count}</span>
        </div>
      `;
    }).join('');
  }

  /* ================= Form Handling ================= */
  function updateBillingPreview() {
    const cfg = S.getConfig();
    const rec = {
      estimatedCost: $('f-estimatedCost').value,
      advancePaid: $('f-advancePaid').value,
      finalCost: $('f-finalCost').value
    };
    const bill = S.computeBilling(rec);
    $('bp-total').textContent = S.formatCurrency(bill.total, cfg.currency);
    $('bp-advance').textContent = S.formatCurrency(bill.advance, cfg.currency);
    const balEl = $('bp-balance');
    balEl.textContent = S.formatCurrency(bill.balance, cfg.currency);
    balEl.className = 'billing-preview-val ' + (bill.balance > 0 ? 'due' : 'clear');
  }

  function setAccessoriesFields(accString) {
    const parts = String(accString || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const known = new Set(S.COMMON_ACCESSORIES);
    document.querySelectorAll('#accessories-chips input[name="acc"]').forEach(cb => {
      cb.checked = parts.includes(cb.value);
    });
    const others = parts.filter(p => !known.has(p));
    $('f-accessoriesOther').value = others.join(', ');
  }

  function getAccessoriesValue() {
    const checked = Array.from(document.querySelectorAll('#accessories-chips input[name="acc"]:checked')).map(cb => cb.value);
    const other = $('f-accessoriesOther').value
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    return Array.from(new Set(checked.concat(other))).join(', ');
  }

  function prepareNewForm(prefillCustomer) {
    const cfg = S.getConfig();
    state.editingJobNo = null;
    $('job-form').reset();
    $('f-jobNo').value = S.generateNextJobNo(state.records, cfg.jobPrefix);
    $('f-jobNo').readOnly = false;
    $('f-status').value = 'Pending';
    $('f-deviceType').value = 'Laptop';
    $('f-dateReceived').value = S.todayISO();
    $('f-expectedDate').value = S.addDaysISO(2);
    $('f-warrantyDays').value = cfg.defaultWarrantyDays !== undefined ? cfg.defaultWarrantyDays : 30;
    $('f-paymentStatus').value = 'AUTO';
    setAccessoriesFields('');
    $('edit-mode-banner').classList.add('hidden');
    $('returning-badge').classList.add('hidden');
    $('btn-save-job').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg> Save Repair Job`;
    if (state.currentView === 'form') {
      $('page-title').textContent = 'New Repair Job';
    }

    if (prefillCustomer) {
      $('f-customerName').value = prefillCustomer.customerName || '';
      $('f-phone').value = prefillCustomer.phone || '';
      $('f-altPhone').value = prefillCustomer.altPhone || '';
      $('f-email').value = prefillCustomer.email || '';
      $('f-address').value = prefillCustomer.address || '';
      $('returning-badge').classList.remove('hidden');
    }

    updateBillingPreview();
  }

  function startEditJob(jobNo) {
    const rec = state.records.find(r => String(r.jobNo).toLowerCase() === String(jobNo).toLowerCase());
    if (!rec) {
      toast('Record not found.', 'error');
      return;
    }
    state.editingJobNo = rec.jobNo;
    $('f-jobNo').value = rec.jobNo;
    $('f-jobNo').readOnly = true;
    $('f-status').value = rec.status || 'Pending';
    $('f-phone').value = rec.phone || '';
    $('f-altPhone').value = rec.altPhone || '';
    $('f-customerName').value = rec.customerName || '';
    $('f-email').value = rec.email || '';
    $('f-address').value = rec.address || '';
    $('f-deviceType').value = rec.deviceType || 'Laptop';
    $('f-brandModel').value = rec.brandModel || '';
    $('f-serialNo').value = rec.serialNo || '';
    $('f-devicePasscode').value = rec.devicePasscode || '';
    setAccessoriesFields(rec.accessories || '');
    $('f-deviceCondition').value = rec.deviceCondition || '';
    $('f-problem').value = rec.problem || '';
    $('f-dateReceived').value = rec.dateReceived || S.todayISO();
    $('f-expectedDate').value = rec.expectedDate || '';
    $('f-technician').value = rec.technician || '';
    $('f-estimatedCost').value = rec.estimatedCost || '';
    $('f-advancePaid').value = rec.advancePaid || '';
    $('f-finalCost').value = rec.finalCost || '';
    $('f-warrantyDays').value = rec.warrantyDays !== undefined ? rec.warrantyDays : 0;
    $('f-paymentStatus').value = rec.paymentStatus || 'AUTO';
    $('f-diagnosis').value = rec.diagnosis || '';
    $('f-internalNotes').value = rec.internalNotes || '';

    $('edit-mode-banner').classList.remove('hidden');
    $('edit-mode-title').textContent = `Editing Job ${rec.jobNo}`;
    $('returning-badge').classList.add('hidden');
    $('btn-save-job').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/></svg> Update Repair Job`;
    updateBillingPreview();
    switchView('form', { keepForm: true });
    $('page-title').textContent = `Edit Job ${rec.jobNo}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function tryAutofillCustomerByPhone() {
    if (state.editingJobNo) return;
    const digits = S.normalizePhone($('f-phone').value);
    if (digits.length < 6) {
      $('returning-badge').classList.add('hidden');
      return;
    }
    const customers = S.getCustomersSummary(state.records);
    const match = customers.find(c => S.normalizePhone(c.phone) === digits);
    if (match) {
      if (!$('f-customerName').value) $('f-customerName').value = match.customerName;
      if (!$('f-altPhone').value && match.altPhone) $('f-altPhone').value = match.altPhone;
      if (!$('f-email').value && match.email) $('f-email').value = match.email;
      if (!$('f-address').value && match.address) $('f-address').value = match.address;
      $('returning-badge').textContent = `Returning (${match.totalJobs} past job${match.totalJobs > 1 ? 's' : ''})`;
      $('returning-badge').classList.remove('hidden');
    } else {
      $('returning-badge').classList.add('hidden');
    }
  }

  function collectFormRecord() {
    const paymentChoice = $('f-paymentStatus').value;
    const rec = {
      jobNo: $('f-jobNo').value.trim(),
      status: $('f-status').value,
      phone: $('f-phone').value.trim(),
      altPhone: $('f-altPhone').value.trim(),
      customerName: $('f-customerName').value.trim(),
      email: $('f-email').value.trim(),
      address: $('f-address').value.trim(),
      deviceType: $('f-deviceType').value,
      brandModel: $('f-brandModel').value.trim(),
      serialNo: $('f-serialNo').value.trim(),
      devicePasscode: $('f-devicePasscode').value.trim(),
      accessories: getAccessoriesValue(),
      deviceCondition: $('f-deviceCondition').value.trim(),
      problem: $('f-problem').value.trim(),
      dateReceived: $('f-dateReceived').value,
      expectedDate: $('f-expectedDate').value,
      technician: $('f-technician').value.trim(),
      estimatedCost: S.toNum($('f-estimatedCost').value),
      advancePaid: S.toNum($('f-advancePaid').value),
      finalCost: S.toNum($('f-finalCost').value),
      warrantyDays: S.toNum($('f-warrantyDays').value),
      diagnosis: $('f-diagnosis').value.trim(),
      internalNotes: $('f-internalNotes').value.trim()
    };
    rec.paymentStatus = paymentChoice === 'AUTO' ? S.computePaymentStatus(rec) : paymentChoice;
    return rec;
  }

  async function handleFormSubmit(ev) {
    ev.preventDefault();
    const submitter = ev.submitter;
    const printAfter = submitter && submitter.dataset.printAfter === '1';
    const rec = collectFormRecord();
    if (!rec.customerName || !rec.phone || !rec.brandModel || !rec.problem) {
      toast('Please fill all required fields marked with *', 'error');
      return;
    }

    const saveBtn = $('btn-save-job');
    const printBtn = $('btn-save-print');
    saveBtn.disabled = true;
    printBtn.disabled = true;

    try {
      let saved;
      if (state.editingJobNo) {
        rec.jobNo = state.editingJobNo;
        const res = await S.update(rec);
        saved = res.record;
        state.mode = res.mode;
        const idx = state.records.findIndex(r => r.jobNo === saved.jobNo);
        if (idx !== -1) state.records[idx] = saved;
        toast(`Updated Job ${saved.jobNo} (${res.mode === 'cloud' ? 'Saved to Sheet' : 'Saved locally'})`, 'success');
      } else {
        const res = await S.create(rec);
        saved = res.record;
        state.mode = res.mode;
        state.records.push(saved);
        toast(`Created Job ${saved.jobNo} (${res.mode === 'cloud' ? 'Saved to Sheet' : 'Saved locally'})`, 'success');
      }
      state.lastSyncError = '';
      state.editingJobNo = null;
      renderAll();
      prepareNewForm();

      if (printAfter) {
        openPrintModal(saved);
      } else {
        switchView('records');
      }
    } catch (err) {
      if (handleAuthError(err)) return;
      toast(err.message || 'Failed to save repair job.', 'error');
    } finally {
      saveBtn.disabled = false;
      printBtn.disabled = false;
    }
  }

  /* ================= Records Table ================= */
  function getFilteredRecords() {
    const q = $('filter-search').value.trim().toLowerCase();
    const st = $('filter-status').value;
    const dev = $('filter-device').value;
    const sort = $('filter-sort').value;

    const list = state.records.filter(r => {
      if (st && r.status !== st) return false;
      if (dev && r.deviceType !== dev) return false;
      if (q) {
        const hay = [
          r.jobNo, r.customerName, r.phone, r.altPhone, r.email,
          r.deviceType, r.brandModel, r.serialNo, r.problem, r.diagnosis, r.technician
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sort === 'oldest') {
        return String(a.dateReceived || '').localeCompare(String(b.dateReceived || '')) ||
          String(a.jobNo || '').localeCompare(String(b.jobNo || ''));
      }
      if (sort === 'job-desc') {
        return String(b.jobNo || '').localeCompare(String(a.jobNo || ''));
      }
      if (sort === 'balance-desc') {
        return S.computeBilling(b).balance - S.computeBilling(a).balance;
      }
      return String(b.dateReceived || '').localeCompare(String(a.dateReceived || '')) ||
        String(b.jobNo || '').localeCompare(String(a.jobNo || ''));
    });

    return list;
  }

  function renderRecordsTable() {
    const cfg = S.getConfig();
    const list = getFilteredRecords();
    const tbody = $('records-table-body');

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state"><h3>No matching records</h3><p>Try clearing filters or add a new repair job.</p></div></td></tr>`;
    } else {
      tbody.innerHTML = list.map(r => {
        const bill = S.computeBilling(r);
        const waUrl = P.buildWhatsAppUrl(r, cfg);
        return `
          <tr>
            <td><strong class="mono">${esc(r.jobNo)}</strong></td>
            <td style="white-space:nowrap;">${esc(S.formatDate(r.dateReceived))}${r.expectedDate ? `<div class="cell-sub">Due: ${esc(S.formatDate(r.expectedDate))}</div>` : ''}</td>
            <td><div class="cell-main">${esc(r.customerName)}</div><div class="cell-sub mono">${esc(r.phone)}</div></td>
            <td><div class="cell-main">${esc(r.brandModel || '—')}</div><div class="cell-sub">${esc(r.deviceType)}${r.serialNo ? ' · ' + esc(r.serialNo) : ''}</div></td>
            <td><div class="cell-problem" title="${esc(r.problem)}">${esc(r.problem)}</div></td>
            <td>${inlineStatusSelect(r)}</td>
            <td style="white-space:nowrap;">
              <div class="cell-main">${esc(S.formatCurrency(bill.total, cfg.currency))}</div>
              <div class="cell-sub" style="color:${bill.balance > 0 ? 'var(--danger)' : 'var(--success)'}; font-weight:600;">
                ${bill.balance > 0 ? 'Bal: ' + esc(S.formatCurrency(bill.balance, cfg.currency)) : 'Paid'}
              </div>
            </td>
            <td>
              <div class="row-actions">
                <button class="icon-btn" title="View Details" data-action="view" data-job="${esc(r.jobNo)}">${ICONS.eye}</button>
                <button class="icon-btn" title="Edit" data-action="edit" data-job="${esc(r.jobNo)}">${ICONS.edit}</button>
                <button class="icon-btn" title="Print Receipt" data-action="print" data-job="${esc(r.jobNo)}">${ICONS.print}</button>
                ${waUrl ? `<a class="icon-btn whatsapp" title="Send WhatsApp Update" href="${esc(waUrl)}" target="_blank" rel="noopener">${ICONS.chat}</a>` : ''}
                <button class="icon-btn danger" title="Delete" data-action="delete" data-job="${esc(r.jobNo)}">${ICONS.trash}</button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    const totalBal = list.reduce((sum, r) => r.status === 'Cancelled' ? sum : sum + S.computeBilling(r).balance, 0);
    $('records-summary-text').textContent = `Showing ${list.length} of ${state.records.length} jobs`;
    $('records-balance-summary').textContent = `Total Balance Due: ${S.formatCurrency(totalBal, cfg.currency)}`;
  }

  /* ================= Customers DB ================= */
  function renderCustomersTable() {
    const cfg = S.getConfig();
    const q = $('customer-search').value.trim().toLowerCase();
    const all = S.getCustomersSummary(state.records);
    const filtered = all.filter(c => {
      if (!q) return true;
      return [c.customerName, c.phone, c.altPhone, c.email, c.address].join(' ').toLowerCase().includes(q);
    });

    const tbody = $('customers-table-body');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state"><h3>No customers found</h3><p>Customers are automatically organized here from your repair forms.</p></div></td></tr>`;
    } else {
      tbody.innerHTML = filtered.map(c => `
        <tr>
          <td>
            <div class="cell-main">${esc(c.customerName)}</div>
            ${c.email ? `<div class="cell-sub">${esc(c.email)}</div>` : (c.address ? `<div class="cell-sub">${esc(c.address)}</div>` : '')}
          </td>
          <td class="mono">${esc(c.phone || '—')}${c.altPhone ? `<div class="cell-sub">${esc(c.altPhone)}</div>` : ''}</td>
          <td><strong>${c.totalJobs}</strong></td>
          <td>${c.activeJobs > 0 ? `<span class="badge badge-progress">${c.activeJobs} active</span>` : '<span class="cell-sub">0</span>'}</td>
          <td>${esc(S.formatCurrency(c.totalSpent, cfg.currency))}</td>
          <td><strong style="color:${c.balanceDue > 0 ? 'var(--danger)' : 'var(--success)'};">${esc(S.formatCurrency(c.balanceDue, cfg.currency))}</strong></td>
          <td style="white-space:nowrap;">${esc(S.formatDate(c.lastVisit))}</td>
          <td>
            <div class="row-actions">
              <button class="btn btn-sm" data-action="view-customer" data-key="${esc(c.key)}">History</button>
              <button class="btn btn-sm btn-primary" data-action="new-for-customer" data-key="${esc(c.key)}">+ Job</button>
            </div>
          </td>
        </tr>
      `).join('');
    }
    $('customers-summary-text').textContent = `${filtered.length} unique customer${filtered.length === 1 ? '' : 's'}`;
  }

  /* ================= Modals ================= */
  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  function openPrintModal(rec) {
    const cfg = S.getConfig();
    state.activePrintRecord = rec;
    $('print-modal-title').textContent = `Print Receipt — ${rec.jobNo}`;
    $('print-layout-select').value = cfg.printLayout || 'a4-dual';

    const waBtn = $('btn-print-whatsapp');
    const waUrl = P.buildWhatsAppUrl(rec, cfg);
    if (waUrl) {
      waBtn.href = waUrl;
      waBtn.classList.remove('hidden');
    } else {
      waBtn.classList.add('hidden');
    }

    refreshPrintPreview();
    openModal('modal-print');
  }

  function refreshPrintPreview() {
    if (!state.activePrintRecord) return;
    const layout = $('print-layout-select').value;
    const html = P.render(state.activePrintRecord, layout);
    $('print-preview-content').innerHTML = html;
    $('print-area').innerHTML = html;
  }

  function openDetailModal(jobNo) {
    const rec = state.records.find(r => r.jobNo === jobNo);
    if (!rec) return;
    const cfg = S.getConfig();
    const bill = S.computeBilling(rec);
    state.activeDetailJobNo = jobNo;
    $('detail-modal-title').textContent = `Job ${rec.jobNo} — ${rec.customerName}`;
    $('detail-modal-body').innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
        <div>${statusBadge(rec.status)} <span class="badge ${rec.paymentStatus === 'Paid' ? 'badge-paid' : rec.paymentStatus === 'Partial' ? 'badge-partial' : 'badge-unpaid'}">${esc(rec.paymentStatus || S.computePaymentStatus(rec))}</span></div>
        <div class="cell-sub">Tracking link: <a href="${esc(P.buildTrackUrl(rec.jobNo))}" target="_blank" rel="noopener">Open Tracker</a></div>
      </div>
      <div class="detail-grid">
        <div class="detail-item"><div class="k">Customer</div><div class="v"><strong>${esc(rec.customerName)}</strong><br>${esc(rec.phone)}${rec.altPhone ? ' / ' + esc(rec.altPhone) : ''}${rec.email ? '<br>' + esc(rec.email) : ''}</div></div>
        <div class="detail-item"><div class="k">Address</div><div class="v">${esc(rec.address || '—')}</div></div>
        <div class="detail-item"><div class="k">Device</div><div class="v"><strong>${esc(rec.deviceType)} — ${esc(rec.brandModel)}</strong><br>S/N: <span class="mono">${esc(rec.serialNo || '—')}</span></div></div>
        <div class="detail-item"><div class="k">Accessories &amp; Condition</div><div class="v">${esc(rec.accessories || 'None')}${rec.deviceCondition ? '<br><em>' + esc(rec.deviceCondition) + '</em>' : ''}</div></div>
        <div class="detail-item" style="grid-column:1 / -1;"><div class="k">Reported Problem</div><div class="v" style="white-space:pre-wrap;">${esc(rec.problem || '—')}</div></div>
        <div class="detail-item" style="grid-column:1 / -1;"><div class="k">Diagnosis / Work Done</div><div class="v" style="white-space:pre-wrap;">${esc(rec.diagnosis || 'Pending inspection')}</div></div>
        <div class="detail-item"><div class="k">Dates &amp; Technician</div><div class="v">Received: ${esc(S.formatDate(rec.dateReceived))}<br>Expected: ${esc(S.formatDate(rec.expectedDate))}<br>Tech: ${esc(rec.technician || '—')}</div></div>
        <div class="detail-item"><div class="k">Billing &amp; Warranty</div><div class="v">Total: <strong>${esc(S.formatCurrency(bill.total, cfg.currency))}</strong><br>Advance: ${esc(S.formatCurrency(bill.advance, cfg.currency))}<br>Balance: <strong style="color:${bill.balance > 0 ? 'var(--danger)' : 'var(--success)'};">${esc(S.formatCurrency(bill.balance, cfg.currency))}</strong><br>Warranty: ${S.toNum(rec.warrantyDays) > 0 ? S.toNum(rec.warrantyDays) + ' days' : 'None'}</div></div>
        ${rec.devicePasscode ? `<div class="detail-item"><div class="k">Device Passcode (Shop Only)</div><div class="v mono">${esc(rec.devicePasscode)}</div></div>` : ''}
        ${rec.internalNotes ? `<div class="detail-item"><div class="k">Internal Note (Private)</div><div class="v">${esc(rec.internalNotes)}</div></div>` : ''}
      </div>
    `;
    openModal('modal-detail');
  }

  function openCustomerModal(key) {
    const customers = S.getCustomersSummary(state.records);
    const c = customers.find(x => x.key === key);
    if (!c) return;
    const cfg = S.getConfig();
    state.activeCustomerKey = key;
    $('customer-modal-title').textContent = `${c.customerName} (${c.totalJobs} job${c.totalJobs > 1 ? 's' : ''})`;
    $('customer-modal-body').innerHTML = `
      <div class="detail-grid" style="margin-bottom:16px;">
        <div class="detail-item"><div class="k">Contact</div><div class="v mono">${esc(c.phone || '—')}${c.altPhone ? ' / ' + esc(c.altPhone) : ''}${c.email ? '<br><span style="font-family:var(--font)">' + esc(c.email) + '</span>' : ''}</div></div>
        <div class="detail-item"><div class="k">Summary</div><div class="v">Spent: <strong>${esc(S.formatCurrency(c.totalSpent, cfg.currency))}</strong> &nbsp;|&nbsp; Balance Due: <strong style="color:${c.balanceDue > 0 ? 'var(--danger)' : 'var(--success)'};">${esc(S.formatCurrency(c.balanceDue, cfg.currency))}</strong></div></div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Job #</th><th>Date</th><th>Device</th><th>Problem</th><th>Status</th><th>Balance</th><th>Action</th></tr>
          </thead>
          <tbody>
            ${c.jobs.map(j => `
              <tr>
                <td class="mono"><strong>${esc(j.jobNo)}</strong></td>
                <td style="white-space:nowrap;">${esc(S.formatDate(j.dateReceived))}</td>
                <td>${esc(j.deviceType)} — ${esc(j.brandModel)}</td>
                <td class="cell-problem" title="${esc(j.problem)}">${esc(j.problem)}</td>
                <td>${statusBadge(j.status)}</td>
                <td>${esc(S.formatCurrency(S.computeBilling(j).balance, cfg.currency))}</td>
                <td>
                  <div class="row-actions">
                    <button class="icon-btn" title="Print" data-action="print" data-job="${esc(j.jobNo)}">${ICONS.print}</button>
                    <button class="icon-btn" title="Edit" data-action="edit" data-job="${esc(j.jobNo)}">${ICONS.edit}</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    openModal('modal-customer');
  }

  /* ================= Actions ================= */
  async function handleQuickStatus(jobNo, newStatus) {
    try {
      const res = await S.updateStatus(jobNo, newStatus);
      const rec = state.records.find(r => r.jobNo === jobNo);
      if (rec) rec.status = newStatus;
      state.mode = res.mode;
      renderAll();
      toast(`${jobNo} marked as "${newStatus}"`, 'success');
    } catch (err) {
      if (handleAuthError(err)) return;
      toast(err.message || 'Failed to update status.', 'error');
      renderRecordsTable();
    }
  }

  async function handleDelete(jobNo) {
    if (!confirm(`Delete repair job ${jobNo}? This cannot be undone.`)) return;
    try {
      await S.remove(jobNo);
      state.records = state.records.filter(r => r.jobNo !== jobNo);
      renderAll();
      toast(`Deleted Job ${jobNo}`, 'success');
    } catch (err) {
      if (handleAuthError(err)) return;
      toast(err.message || 'Failed to delete record.', 'error');
    }
  }

  async function syncRecords(silent) {
    const btn = $('btn-sync');
    btn.disabled = true;
    try {
      const res = await S.loadAll();
      state.records = res.records;
      state.mode = res.mode;
      state.lastSyncError = '';
      renderAll();
      if (!silent) {
        toast(res.mode === 'cloud' ? `Synced ${res.records.length} jobs from Google Sheet` : `Loaded ${res.records.length} local jobs`, 'success');
      }
    } catch (err) {
      if (handleAuthError(err)) return;
      state.lastSyncError = err.message;
      state.records = S.readLocal();
      renderAll();
      toast(err.message || 'Could not sync with Google Sheet.', 'error');
    } finally {
      btn.disabled = false;
    }
  }

  /* ================= Settings ================= */
  function populateSettingsForm() {
    const cfg = S.getConfig();
    $('s-scriptUrl').value = cfg.scriptUrl || '';
    $('s-spreadsheetUrl').value = cfg.spreadsheetUrl || '';
    $('s-shopName').value = cfg.shopName || '';
    $('s-shopTagline').value = cfg.shopTagline || '';
    $('s-shopPhone').value = cfg.shopPhone || '';
    $('s-shopEmail').value = cfg.shopEmail || '';
    $('s-shopAddress').value = cfg.shopAddress || '';
    $('s-shopGst').value = cfg.shopGst || '';
    $('s-jobPrefix').value = cfg.jobPrefix || 'REP';
    $('s-currency').value = cfg.currency || '₹';
    $('s-defaultWarrantyDays').value = cfg.defaultWarrantyDays !== undefined ? cfg.defaultWarrantyDays : 30;
    $('s-printLayout').value = cfg.printLayout || 'a4-dual';
    $('s-terms').value = cfg.terms || '';
    $('config-js-preview').textContent = S.generateConfigJsFile(cfg);
    if (state.session && state.session.username) {
      $('c-newUsername').value = state.session.username;
    }
  }

  function readSettingsForm() {
    return {
      scriptUrl: $('s-scriptUrl').value.trim(),
      spreadsheetUrl: $('s-spreadsheetUrl').value.trim(),
      shopName: $('s-shopName').value.trim() || 'Repair Shop',
      shopTagline: $('s-shopTagline').value.trim(),
      shopPhone: $('s-shopPhone').value.trim(),
      shopEmail: $('s-shopEmail').value.trim(),
      shopAddress: $('s-shopAddress').value.trim(),
      shopGst: $('s-shopGst').value.trim(),
      jobPrefix: $('s-jobPrefix').value.trim().toUpperCase() || 'REP',
      currency: $('s-currency').value.trim() || '₹',
      defaultWarrantyDays: S.toNum($('s-defaultWarrantyDays').value),
      printLayout: $('s-printLayout').value,
      terms: $('s-terms').value
    };
  }

  function showConnMsg(text, isOk) {
    const el = $('conn-feedback');
    el.textContent = text;
    el.className = 'connection-msg ' + (isOk ? 'ok' : 'err');
  }

  async function saveSettingsAndSync() {
    const wasCloud = state.session && state.session.mode === 'cloud';
    const values = readSettingsForm();
    S.saveConfig(values);
    populateSettingsForm();
    applyBranding();
    if (S.isCloudConfigured()) {
      if (!wasCloud) {
        await S.logout();
        showLoginScreen('Google Sheet URL saved! Please sign in with your Sheet User ID & Password.');
        return;
      }
      toast('Settings saved!', 'success');
      await syncRecords(false);
    } else {
      toast('Settings saved!', 'success');
      state.mode = 'local';
      state.lastSyncError = '';
      updateSyncBadge();
    }
  }

  async function testConnection() {
    const url = $('s-scriptUrl').value.trim();
    if (!url) {
      showConnMsg('Please paste your Google Apps Script Web App URL (ending in /exec).', false);
      return;
    }
    const btn = $('btn-test-conn');
    btn.disabled = true;
    showConnMsg('Testing connection to Google Sheet...', true);
    try {
      const res = await S.ping(url);
      if (res.spreadsheetUrl && !$('s-spreadsheetUrl').value) {
        $('s-spreadsheetUrl').value = res.spreadsheetUrl;
      }
      if (res.authenticated) {
        showConnMsg(`Connected! Sheet "${res.sheetName}" has ${res.recordCount} row(s). Click "Save All Settings" to start syncing.`, true);
      } else {
        showConnMsg('Script URL reachable! Click "Save All Settings" to save, then sign out and sign in with your Google Sheet credentials.', true);
      }
    } catch (err) {
      showConnMsg(`Connection failed: ${err.message}`, false);
    } finally {
      btn.disabled = false;
    }
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 100);
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} copied!`, 'success');
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast(`${label} copied!`, 'success');
    }
  }

  /* ================= Events Binding ================= */
  function bindEvents() {
    // Sidebar nav
    document.querySelectorAll('.nav-item[data-view]').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.goto));
    });

    $('menu-btn').addEventListener('click', () => {
      $('sidebar').classList.toggle('open');
      $('sidebar-backdrop').classList.toggle('open');
    });
    $('sidebar-backdrop').addEventListener('click', () => {
      $('sidebar').classList.remove('open');
      $('sidebar-backdrop').classList.remove('open');
    });

    // Topbar
    $('btn-sync').addEventListener('click', () => syncRecords(false));
    $('btn-top-new').addEventListener('click', () => {
      state.editingJobNo = null;
      prepareNewForm();
      switchView('form', { keepForm: true });
    });
    $('qa-new-job').addEventListener('click', () => {
      state.editingJobNo = null;
      prepareNewForm();
      switchView('form', { keepForm: true });
    });
    $('banner-goto-settings').addEventListener('click', () => switchView('settings'));
    $('qa-copy-track').addEventListener('click', () => copyText(P.buildTrackUrl(''), 'Customer tracker link'));

    // Form
    $('job-form').addEventListener('submit', handleFormSubmit);
    $('btn-reset-form').addEventListener('click', () => prepareNewForm());
    $('btn-cancel-edit').addEventListener('click', () => prepareNewForm());
    $('f-phone').addEventListener('input', tryAutofillCustomerByPhone);
    $('f-phone').addEventListener('blur', tryAutofillCustomerByPhone);
    ['f-estimatedCost', 'f-advancePaid', 'f-finalCost'].forEach(id => {
      $(id).addEventListener('input', updateBillingPreview);
    });

    // Filters
    $('filter-search').addEventListener('input', renderRecordsTable);
    $('filter-status').addEventListener('change', renderRecordsTable);
    $('filter-device').addEventListener('change', renderRecordsTable);
    $('filter-sort').addEventListener('change', renderRecordsTable);
    $('customer-search').addEventListener('input', renderCustomersTable);

    // Export CSV
    $('btn-export-csv').addEventListener('click', () => {
      const csv = S.exportCSV(getFilteredRecords());
      downloadFile(`repair-jobs-${S.todayISO()}.csv`, csv, 'text/csv;charset=utf-8;');
      toast('CSV exported!', 'success');
    });
    $('btn-export-customers').addEventListener('click', () => {
      const list = S.getCustomersSummary(state.records);
      const header = 'Customer Name,Phone,Alt Phone,Email,Address,Total Repairs,Active Jobs,Total Spent,Balance Due,Last Visit';
      const rows = list.map(c => [c.customerName, c.phone, c.altPhone, c.email, c.address, c.totalJobs, c.activeJobs, c.totalSpent, c.balanceDue, c.lastVisit]
        .map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(','));
      downloadFile(`customers-${S.todayISO()}.csv`, [header].concat(rows).join('\r\n'), 'text/csv;charset=utf-8;');
      toast('Customers CSV exported!', 'success');
    });

    // Delegated table & modal actions
    document.body.addEventListener('click', (ev) => {
      const closeBtn = ev.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.dataset.closeModal);
        return;
      }

      const el = ev.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      if (action === 'print') {
        const rec = state.records.find(r => r.jobNo === el.dataset.job);
        if (rec) {
          closeModal('modal-customer');
          openPrintModal(rec);
        }
      } else if (action === 'edit') {
        closeModal('modal-customer');
        startEditJob(el.dataset.job);
      } else if (action === 'view') {
        openDetailModal(el.dataset.job);
      } else if (action === 'delete') {
        handleDelete(el.dataset.job);
      } else if (action === 'view-customer') {
        openCustomerModal(el.dataset.key);
      } else if (action === 'new-for-customer') {
        const c = S.getCustomersSummary(state.records).find(x => x.key === el.dataset.key);
        if (c) {
          prepareNewForm(c);
          switchView('form', { keepForm: true });
        }
      }
    });

    document.body.addEventListener('change', (ev) => {
      const sel = ev.target.closest('[data-action="quick-status"]');
      if (sel) handleQuickStatus(sel.dataset.job, sel.value);
    });

    // Close modals on backdrop click
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (ev) => {
        if (ev.target === overlay) overlay.classList.add('hidden');
      });
    });

    // Modal controls
    $('print-layout-select').addEventListener('change', refreshPrintPreview);
    $('btn-do-print').addEventListener('click', () => {
      refreshPrintPreview();
      window.print();
    });
    $('btn-copy-track-link').addEventListener('click', () => {
      if (!state.activePrintRecord) return;
      copyText(P.buildTrackUrl(state.activePrintRecord.jobNo), 'Customer tracking link');
    });
    $('detail-btn-edit').addEventListener('click', () => {
      closeModal('modal-detail');
      if (state.activeDetailJobNo) startEditJob(state.activeDetailJobNo);
    });
    $('detail-btn-print').addEventListener('click', () => {
      closeModal('modal-detail');
      const rec = state.records.find(r => r.jobNo === state.activeDetailJobNo);
      if (rec) openPrintModal(rec);
    });
    $('customer-btn-new-job').addEventListener('click', () => {
      const c = S.getCustomersSummary(state.records).find(x => x.key === state.activeCustomerKey);
      closeModal('modal-customer');
      if (c) {
        prepareNewForm(c);
        switchView('form', { keepForm: true });
      }
    });

    // Settings
    $('btn-test-conn').addEventListener('click', testConnection);
    $('btn-save-settings').addEventListener('click', saveSettingsAndSync);
    $('btn-save-settings-2').addEventListener('click', saveSettingsAndSync);
    $('btn-push-local').addEventListener('click', async () => {
      try {
        S.saveConfig(readSettingsForm());
        const res = await S.pushLocalToSheet();
        toast(`Pushed ${res.imported} record(s) to Google Sheet (${res.skipped} skipped as duplicates).`, 'success');
        await syncRecords(true);
      } catch (err) {
        if (handleAuthError(err)) return;
        toast(err.message || 'Failed to push records.', 'error');
      }
    });
    $('credentials-form').addEventListener('submit', handleCredentialsSubmit);
    $('btn-logout').addEventListener('click', handleLogout);
    $('btn-copy-configjs').addEventListener('click', () => {
      copyText(S.generateConfigJsFile(readSettingsForm()), 'config.js');
    });
    $('btn-download-configjs').addEventListener('click', () => {
      downloadFile('config.js', S.generateConfigJsFile(readSettingsForm()), 'application/javascript');
    });
    $('btn-copy-codegs').addEventListener('click', async () => {
      try {
        const res = await fetch('google-apps-script/Code.gs');
        if (!res.ok) throw new Error('Open Code.gs file directly.');
        const code = await res.text();
        await copyText(code, 'Code.gs');
      } catch (_) {
        toast('Please click "Open Code.gs" to view and copy the script.', 'error');
      }
    });
    $('btn-load-demo').addEventListener('click', () => {
      if (!confirm('Add sample repair shop records to your local browser cache?')) return;
      state.records = S.loadDemoData();
      renderAll();
      toast('Sample records loaded!', 'success');
    });
    $('btn-clear-local').addEventListener('click', () => {
      if (!confirm('Clear all local browser records? (This does NOT delete anything in Google Sheets.)')) return;
      S.clearLocalData();
      state.records = [];
      renderAll();
      toast('Local cache cleared.', 'success');
    });
    $('btn-reset-overrides').addEventListener('click', () => {
      if (!confirm('Reset browser settings back to js/config.js defaults?')) return;
      S.resetConfigOverrides();
      populateSettingsForm();
      applyBranding();
      updateSyncBadge();
      toast('Settings reset to config.js defaults.', 'success');
    });
    $('input-import-csv').addEventListener('change', async (ev) => {
      const file = ev.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const rows = S.parseCSV(text);
        if (!rows.length) {
          toast('No valid rows found in CSV.', 'error');
          return;
        }
        const existing = S.readLocal();
        const existingIds = new Set(existing.map(r => String(r.jobNo || '').toLowerCase()));
        let added = 0;
        rows.forEach(r => {
          const jobNo = r.jobNo || S.generateNextJobNo(existing, S.getConfig().jobPrefix);
          if (existingIds.has(String(jobNo).toLowerCase())) return;
          existing.push(Object.assign({}, r, { jobNo }));
          existingIds.add(String(jobNo).toLowerCase());
          added++;
        });
        S.writeLocal(existing);
        state.records = existing;
        renderAll();
        toast(`Imported ${added} job(s) into local records.${S.isCloudConfigured() ? ' Click "Push Local Records to Sheet" to sync.' : ''}`, 'success');
      } catch (err) {
        toast('CSV import failed: ' + err.message, 'error');
      } finally {
        ev.target.value = '';
      }
    });

    // Keyboard Escape closes open modals
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden'));
      }
    });
  }

  /* ================= Auth Screen & Session Control ================= */
  function showLoginScreen(errorMsg) {
    const cfg = S.getConfig();
    state.session = null;
    $('app-shell').classList.add('hidden');
    $('login-screen').classList.remove('hidden');
    $('login-shop-name').textContent = cfg.shopName || 'Repair Shop';
    document.title = `Sign In — ${cfg.shopName || 'Repair Shop'}`;
    $('login-script-url').value = cfg.scriptUrl || '';

    const isCloud = S.isCloudConfigured(cfg);
    $('login-demo-hint').classList.toggle('hidden', isCloud);
    $('login-subtitle').textContent = isCloud
      ? 'Sign in with your Google Sheet admin credentials'
      : 'Sign in to manage repairs & customers';

    const errEl = $('login-error');
    if (errorMsg) {
      errEl.textContent = errorMsg;
      errEl.classList.remove('hidden');
    } else {
      errEl.classList.add('hidden');
    }
    $('login-password').value = '';
    setTimeout(() => $('login-username').focus(), 50);
  }

  function handleAuthError(err) {
    if (err && err.authError) {
      S.clearSession(true);
      state.records = [];
      showLoginScreen('Your session has expired. Please sign in again.');
      return true;
    }
    return false;
  }

  async function enterApp(session) {
    state.session = session;
    $('sidebar-username').textContent = session.username || 'admin';
    $('login-screen').classList.add('hidden');
    $('app-shell').classList.remove('hidden');
    state.currentView = 'dashboard';
    state.records = S.readLocal();
    prepareNewForm();
    renderAll();
    switchView('dashboard');
    if (S.isCloudConfigured()) {
      await syncRecords(true);
    }
  }

  async function handleLoginSubmit(ev) {
    ev.preventDefault();
    const u = $('login-username').value.trim();
    const p = $('login-password').value;
    const remember = $('login-remember').checked;
    const btn = $('btn-login-submit');
    const errEl = $('login-error');
    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Signing in...';
    try {
      const session = await S.login(u, p, remember);
      toast(`Welcome, ${session.username}!`, 'success');
      await enterApp(session);
    } catch (err) {
      errEl.textContent = err.message || 'Sign in failed.';
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  }

  async function handleLogout() {
    await S.logout();
    state.records = [];
    state.editingJobNo = null;
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
    showLoginScreen('');
    toast('Signed out.', 'success');
  }

  async function handleCredentialsSubmit(ev) {
    ev.preventDefault();
    const cur = $('c-currentPassword').value;
    const newUser = $('c-newUsername').value.trim();
    const newPass = $('c-newPassword').value;
    const confirmPass = $('c-confirmPassword').value;
    const fb = $('creds-feedback');
    const showFb = (msg, ok) => {
      fb.textContent = msg;
      fb.className = 'connection-msg ' + (ok ? 'ok' : 'err');
    };

    if (newPass !== confirmPass) {
      showFb('New password and confirm password do not match.', false);
      return;
    }
    const btn = $('btn-change-creds');
    btn.disabled = true;
    try {
      const updated = await S.changeCredentials(cur, newUser, newPass);
      state.session = updated;
      $('sidebar-username').textContent = updated.username;
      $('c-currentPassword').value = '';
      $('c-newPassword').value = '';
      $('c-confirmPassword').value = '';
      showFb(
        updated.mode === 'cloud'
          ? `Login updated for "${updated.username}"! Stored securely in Google Apps Script. Other devices have been signed out.`
          : `Demo login updated for "${updated.username}" in this browser.`,
        true
      );
      toast('Login credentials updated!', 'success');
    } catch (err) {
      if (handleAuthError(err)) return;
      showFb(err.message || 'Failed to update login credentials.', false);
    } finally {
      btn.disabled = false;
    }
  }

  function bindLoginEvents() {
    $('login-form').addEventListener('submit', handleLoginSubmit);
    $('btn-toggle-pass').addEventListener('click', () => {
      const input = $('login-password');
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      $('btn-toggle-pass').textContent = isHidden ? 'Hide' : 'Show';
    });
    $('btn-login-toggle-sheet').addEventListener('click', () => {
      $('login-sheet-panel').classList.toggle('hidden');
    });
    $('btn-login-save-url').addEventListener('click', () => {
      const url = $('login-script-url').value.trim();
      if (!url || !/^https:\/\/script\.google\.com\//i.test(url)) {
        const errEl = $('login-error');
        errEl.textContent = 'Please enter a valid Google Apps Script Web App URL starting with https://script.google.com/';
        errEl.classList.remove('hidden');
        return;
      }
      S.saveConfig({ scriptUrl: url });
      S.clearSession(false);
      $('login-sheet-panel').classList.add('hidden');
      showLoginScreen('');
      toast('Google Sheet URL saved! Sign in with your Sheet credentials.', 'success');
    });
    $('btn-login-clear-url').addEventListener('click', () => {
      S.saveConfig({ scriptUrl: '' });
      S.clearSession(false);
      $('login-sheet-panel').classList.add('hidden');
      showLoginScreen('');
      toast('Switched to Local Demo Mode.', 'success');
    });
  }

  async function init() {
    populateSelectOptions();
    bindLoginEvents();
    bindEvents();

    const cfg = S.getConfig();
    $('login-shop-name').textContent = cfg.shopName || 'Repair Shop';

    try {
      const session = await S.verifySession();
      if (session) {
        await enterApp(session);
        return;
      }
    } catch (err) {
      showLoginScreen('Could not verify session with Google Sheet: ' + (err.message || 'Network error'));
      return;
    }

    showLoginScreen('');
  }

  init();
})();
