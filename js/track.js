/**
 * Customer-Facing Repair Status Tracker
 */
(function () {
  const S = window.ShopStorage;
  const esc = S.escapeHtml;
  const $ = (id) => document.getElementById(id);

  const STEPS = [
    { key: 'Pending', label: 'Received' },
    { key: 'Diagnosing', label: 'Diagnosing' },
    { key: 'In Progress', label: 'Repairing' },
    { key: 'Ready', label: 'Ready' },
    { key: 'Delivered', label: 'Delivered' }
  ];

  const STATUS_CLASS = {
    'Pending': 'badge-pending',
    'Diagnosing': 'badge-diagnosing',
    'Waiting for Parts': 'badge-waiting',
    'In Progress': 'badge-progress',
    'Ready': 'badge-ready',
    'Delivered': 'badge-delivered',
    'Cancelled': 'badge-cancelled'
  };

  function getStepIndex(status) {
    if (status === 'Waiting for Parts') return 2;
    const idx = STEPS.findIndex(s => s.key === status);
    return idx === -1 ? 0 : idx;
  }

  function applyShopBranding() {
    const cfg = S.getConfig();
    const name = cfg.shopName || 'Repair Shop';
    document.title = `Track Repair — ${name}`;
    $('tr-shop-name').textContent = name;
    $('tr-shop-tagline').textContent = cfg.shopTagline || 'Check your device repair status online';

    const contactParts = [];
    if (cfg.shopAddress) contactParts.push(cfg.shopAddress);
    if (cfg.shopPhone) contactParts.push(`Phone: ${cfg.shopPhone}`);
    if (cfg.shopEmail) contactParts.push(`Email: ${cfg.shopEmail}`);
    $('tr-contact-line').textContent = contactParts.join('  •  ');

    $('tr-mode-note').textContent = S.isCloudConfigured(cfg)
      ? 'Live status synced with Google Sheet'
      : 'Demo mode (local browser lookup)';
  }

  function renderResult(rec) {
    const cfg = S.getConfig();
    const bill = S.computeBilling(rec);
    const activeIdx = getStepIndex(rec.status);
    const isCancelled = rec.status === 'Cancelled';
    const badgeCls = STATUS_CLASS[rec.status] || 'badge-pending';

    const stepperHtml = isCancelled
      ? `<div class="connection-msg err" style="margin:12px 0;">This repair job has been marked as <strong>Cancelled</strong>. Please contact the shop for details.</div>`
      : `<div class="track-progress">
          ${STEPS.map((st, idx) => {
            const cls = idx < activeIdx ? 'done' : (idx === activeIdx ? 'current' : '');
            const mark = idx < activeIdx ? '&#10003;' : String(idx + 1);
            return `
              <div class="track-step ${cls}">
                <div class="track-step-dot">${mark}</div>
                <div class="track-step-label">${esc(st.label)}</div>
              </div>
            `;
          }).join('')}
        </div>`;

    $('tr-result').innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title mono">${esc(rec.jobNo)}</h2>
          <p class="card-sub">${esc(rec.deviceType || '')} ${rec.brandModel ? '— ' + esc(rec.brandModel) : ''}</p>
        </div>
        <span class="badge ${badgeCls}">${esc(rec.status || 'Pending')}</span>
      </div>
      <div class="card-body">
        ${stepperHtml}
        <div class="detail-grid" style="margin-top:16px;">
          <div class="detail-item"><div class="k">Customer</div><div class="v"><strong>${esc(rec.customerName || '—')}</strong></div></div>
          <div class="detail-item"><div class="k">Received / Expected</div><div class="v">${esc(S.formatDate(rec.dateReceived))}<br>Est. Delivery: <strong>${esc(S.formatDate(rec.expectedDate))}</strong></div></div>
          <div class="detail-item" style="grid-column:1 / -1;"><div class="k">Reported Problem</div><div class="v">${esc(rec.problem || '—')}</div></div>
          <div class="detail-item" style="grid-column:1 / -1;"><div class="k">Technician Update / Diagnosis</div><div class="v">${esc(rec.diagnosis || 'Inspection in progress. Check back soon for updates.')}</div></div>
          <div class="detail-item"><div class="k">Estimated / Final Cost</div><div class="v"><strong>${esc(S.formatCurrency(bill.total, cfg.currency))}</strong><br>Advance Paid: ${esc(S.formatCurrency(bill.advance, cfg.currency))}</div></div>
          <div class="detail-item"><div class="k">Balance Due</div><div class="v"><strong style="font-size:17px; color:${bill.balance > 0 ? 'var(--danger)' : 'var(--success)'};">${esc(S.formatCurrency(bill.balance, cfg.currency))}</strong><br>Payment: ${esc(rec.paymentStatus || S.computePaymentStatus(rec))}</div></div>
        </div>
        ${rec.updatedAt ? `<div style="margin-top:12px; font-size:11.5px; color:var(--text-muted); text-align:right;">Last updated: ${esc(new Date(rec.updatedAt).toLocaleString())}</div>` : ''}
      </div>
    `;
    $('tr-result').classList.remove('hidden');
  }

  async function doLookup(jobNo, phone) {
    $('tr-error').classList.add('hidden');
    $('tr-result').classList.add('hidden');
    const btn = $('tr-submit');
    btn.disabled = true;
    btn.textContent = 'Checking...';
    try {
      const res = await S.trackPublic(jobNo, phone);
      renderResult(res.record);
    } catch (err) {
      $('tr-error').textContent = err.message || 'Unable to find repair job.';
      $('tr-error').classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Check Repair Status';
    }
  }

  function init() {
    applyShopBranding();
    $('track-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      doLookup($('tr-job').value.trim(), $('tr-phone').value.trim());
    });

    const params = new URLSearchParams(window.location.search);
    const job = params.get('job') || params.get('track');
    const phone = params.get('phone') || '';
    if (job) {
      $('tr-job').value = job;
      if (phone) $('tr-phone').value = phone;
      doLookup(job, phone);
    }
  }

  init();
})();
