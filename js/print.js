/**
 * Receipt, Job Sheet & Thermal Slip Renderer
 * Zero external dependencies — crisp vector print CSS layouts.
 */
(function () {
  const S = window.ShopStorage;

  function buildTrackUrl(jobNo) {
    try {
      const base = window.location.href.split('?')[0].split('#')[0];
      const dir = base.substring(0, base.lastIndexOf('/') + 1);
      return `${dir}track.html?job=${encodeURIComponent(jobNo || '')}`;
    } catch (_) {
      return `track.html?job=${encodeURIComponent(jobNo || '')}`;
    }
  }

  function buildWhatsAppUrl(rec, cfg) {
    const digits = S.normalizePhone(rec.phone);
    if (!digits) return '';
    // Default country prefix handling (keep as-is if already 11+ digits)
    const phone = digits.length === 10 ? '91' + digits : digits;
    const bill = S.computeBilling(rec);
    const trackUrl = buildTrackUrl(rec.jobNo);
    const lines = [
      `Hello ${rec.customerName || 'Customer'},`,
      `Update from *${cfg.shopName || 'our repair shop'}*`,
      ``,
      `Job No: *${rec.jobNo}*`,
      `Device: ${rec.deviceType || ''} ${rec.brandModel || ''}`.trim(),
      `Status: *${rec.status || 'Pending'}*`,
      bill.total > 0 ? `Total: ${S.formatCurrency(bill.total, cfg.currency)} | Balance: ${S.formatCurrency(bill.balance, cfg.currency)}` : '',
      rec.expectedDate ? `Expected Date: ${S.formatDate(rec.expectedDate)}` : '',
      ``,
      `Track status online: ${trackUrl}`
    ].filter(Boolean);
    return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function termsListHtml(cfg) {
    const lines = String(cfg.terms || '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    if (!lines.length) return '';
    return `<ul class="rc-terms-list">${lines.map(l => `<li>${S.escapeHtml(l)}</li>`).join('')}</ul>`;
  }

  function renderJobCard(rec, cfg, copyType, isCompact) {
    const bill = S.computeBilling(rec);
    const isShopCopy = copyType === 'SHOP COPY';
    const esc = S.escapeHtml;
    const trackUrl = buildTrackUrl(rec.jobNo);
    const warrantyText = S.toNum(rec.warrantyDays) > 0 ? `${S.toNum(rec.warrantyDays)} Days` : 'None';

    return `
      <div class="rc-sheet ${isCompact ? 'rc-compact' : 'rc-full'}">
        <div class="rc-header">
          <div class="rc-brand">
            <div class="rc-shop-name">${esc(cfg.shopName || 'Repair Shop')}</div>
            ${cfg.shopTagline ? `<div class="rc-shop-tag">${esc(cfg.shopTagline)}</div>` : ''}
            <div class="rc-shop-meta">
              ${cfg.shopAddress ? `<span>${esc(cfg.shopAddress)}</span>` : ''}
              ${cfg.shopPhone ? `<span>Ph: ${esc(cfg.shopPhone)}</span>` : ''}
              ${cfg.shopEmail && !isCompact ? `<span>Email: ${esc(cfg.shopEmail)}</span>` : ''}
              ${cfg.shopGst ? `<span>GST/Tax: ${esc(cfg.shopGst)}</span>` : ''}
            </div>
          </div>
          <div class="rc-ticket-box">
            <div class="rc-copy-badge">${esc(copyType)}</div>
            <div class="rc-job-no">${esc(rec.jobNo)}</div>
            <div class="rc-status-label">Status: <strong>${esc(rec.status || 'Pending')}</strong></div>
            <div class="rc-date-label">Date: ${esc(S.formatDate(rec.dateReceived))}</div>
          </div>
        </div>

        <div class="rc-grid">
          <div class="rc-panel">
            <div class="rc-panel-title">Customer Details</div>
            <div class="rc-kv"><span>Name</span><strong>${esc(rec.customerName || '—')}</strong></div>
            <div class="rc-kv"><span>Phone</span><strong>${esc(rec.phone || '—')}${rec.altPhone ? ` / ${esc(rec.altPhone)}` : ''}</strong></div>
            ${rec.email && !isCompact ? `<div class="rc-kv"><span>Email</span><span>${esc(rec.email)}</span></div>` : ''}
            ${rec.address ? `<div class="rc-kv"><span>Address</span><span>${esc(rec.address)}</span></div>` : ''}
          </div>
          <div class="rc-panel">
            <div class="rc-panel-title">Device Information</div>
            <div class="rc-kv"><span>Device</span><strong>${esc(rec.deviceType || '—')} — ${esc(rec.brandModel || '—')}</strong></div>
            <div class="rc-kv"><span>Serial / IMEI</span><span class="mono">${esc(rec.serialNo || '—')}</span></div>
            <div class="rc-kv"><span>Accessories</span><span>${esc(rec.accessories || 'None')}</span></div>
            ${rec.deviceCondition ? `<div class="rc-kv"><span>Condition</span><span>${esc(rec.deviceCondition)}</span></div>` : ''}
            ${isShopCopy && rec.devicePasscode ? `<div class="rc-kv"><span>Passcode / PIN</span><strong class="mono">${esc(rec.devicePasscode)}</strong></div>` : ''}
          </div>
        </div>

        <div class="rc-problem-row">
          <div class="rc-problem-box">
            <div class="rc-panel-title">Reported Problem / Service Request</div>
            <div class="rc-text">${esc(rec.problem || '—')}</div>
          </div>
          ${(rec.diagnosis || !isCompact) ? `
          <div class="rc-problem-box">
            <div class="rc-panel-title">Diagnosis / Work Done</div>
            <div class="rc-text">${esc(rec.diagnosis || 'Pending inspection')}</div>
          </div>` : ''}
        </div>

        ${isShopCopy && rec.internalNotes ? `
        <div class="rc-internal-note">
          <strong>Internal Note:</strong> ${esc(rec.internalNotes)}
        </div>` : ''}

        <div class="rc-bottom-grid">
          <div class="rc-meta-info">
            <div class="rc-kv"><span>Expected Delivery</span><strong>${esc(S.formatDate(rec.expectedDate))}</strong></div>
            <div class="rc-kv"><span>Warranty</span><span>${esc(warrantyText)}</span></div>
            ${rec.technician ? `<div class="rc-kv"><span>Technician</span><span>${esc(rec.technician)}</span></div>` : ''}
            <div class="rc-kv"><span>Payment Status</span><strong>${esc(rec.paymentStatus || S.computePaymentStatus(rec))}</strong></div>
            ${!isShopCopy && !isCompact ? `<div class="rc-track-hint">Track online: <span class="mono">${esc(trackUrl)}</span></div>` : ''}
          </div>
          <div class="rc-totals">
            <div class="rc-total-row">
              <span>${bill.final > 0 ? 'Final Amount' : 'Estimated Cost'}</span>
              <strong>${esc(S.formatCurrency(bill.total, cfg.currency))}</strong>
            </div>
            <div class="rc-total-row">
              <span>Advance Paid</span>
              <span>${esc(S.formatCurrency(bill.advance, cfg.currency))}</span>
            </div>
            <div class="rc-total-row rc-balance-row">
              <span>Balance Due</span>
              <strong>${esc(S.formatCurrency(bill.balance, cfg.currency))}</strong>
            </div>
          </div>
        </div>

        ${(!isCompact && cfg.terms) ? `
        <div class="rc-terms">
          <div class="rc-panel-title">Terms & Conditions</div>
          ${termsListHtml(cfg)}
        </div>` : ''}

        <div class="rc-signatures">
          <div class="rc-sig-line">
            <div class="rc-sig-space"></div>
            <div>Customer Signature</div>
          </div>
          <div class="rc-sig-line">
            <div class="rc-sig-space"></div>
            <div>Authorized Signatory (${esc(cfg.shopName || 'Shop')})</div>
          </div>
        </div>

        ${isCompact ? `<div class="rc-compact-foot">Track status: <span class="mono">${esc(trackUrl)}</span></div>` : ''}
      </div>
    `;
  }

  function renderThermalSlip(rec, cfg) {
    const bill = S.computeBilling(rec);
    const esc = S.escapeHtml;
    const warrantyText = S.toNum(rec.warrantyDays) > 0 ? `${S.toNum(rec.warrantyDays)} Days` : 'None';
    return `
      <div class="rc-thermal">
        <div class="rc-th-center">
          <div class="rc-th-name">${esc(cfg.shopName || 'Repair Shop')}</div>
          ${cfg.shopTagline ? `<div class="rc-th-sub">${esc(cfg.shopTagline)}</div>` : ''}
          ${cfg.shopAddress ? `<div class="rc-th-sub">${esc(cfg.shopAddress)}</div>` : ''}
          ${cfg.shopPhone ? `<div class="rc-th-sub">Ph: ${esc(cfg.shopPhone)}</div>` : ''}
          ${cfg.shopGst ? `<div class="rc-th-sub">GST: ${esc(cfg.shopGst)}</div>` : ''}
        </div>
        <div class="rc-th-divider"></div>
        <div class="rc-th-job">${esc(rec.jobNo)}</div>
        <div class="rc-th-row"><span>Date:</span><span>${esc(S.formatDate(rec.dateReceived))}</span></div>
        <div class="rc-th-row"><span>Status:</span><strong>${esc(rec.status || 'Pending')}</strong></div>
        <div class="rc-th-row"><span>Expected:</span><span>${esc(S.formatDate(rec.expectedDate))}</span></div>
        <div class="rc-th-divider"></div>
        <div class="rc-th-sec">CUSTOMER</div>
        <div class="rc-th-val"><strong>${esc(rec.customerName || '—')}</strong></div>
        <div class="rc-th-val">${esc(rec.phone || '—')}</div>
        <div class="rc-th-divider"></div>
        <div class="rc-th-sec">DEVICE & ISSUE</div>
        <div class="rc-th-val"><strong>${esc(rec.deviceType || '')} ${esc(rec.brandModel || '')}</strong></div>
        ${rec.serialNo ? `<div class="rc-th-val">S/N: ${esc(rec.serialNo)}</div>` : ''}
        <div class="rc-th-val">Acc: ${esc(rec.accessories || 'None')}</div>
        <div class="rc-th-val">Issue: ${esc(rec.problem || '—')}</div>
        ${rec.diagnosis ? `<div class="rc-th-val">Work: ${esc(rec.diagnosis)}</div>` : ''}
        <div class="rc-th-divider"></div>
        <div class="rc-th-row"><span>${bill.final > 0 ? 'Total' : 'Estimate'}:</span><strong>${esc(S.formatCurrency(bill.total, cfg.currency))}</strong></div>
        <div class="rc-th-row"><span>Advance:</span><span>${esc(S.formatCurrency(bill.advance, cfg.currency))}</span></div>
        <div class="rc-th-row rc-th-balance"><span>Balance Due:</span><strong>${esc(S.formatCurrency(bill.balance, cfg.currency))}</strong></div>
        <div class="rc-th-row"><span>Payment:</span><span>${esc(rec.paymentStatus || S.computePaymentStatus(rec))}</span></div>
        <div class="rc-th-row"><span>Warranty:</span><span>${esc(warrantyText)}</span></div>
        <div class="rc-th-divider"></div>
        <div class="rc-th-center rc-th-foot">
          <div>Thank you for your business!</div>
          <div>Please keep this slip for pickup.</div>
          <div class="rc-th-job-sm">Job: ${esc(rec.jobNo)}</div>
        </div>
      </div>
    `;
  }

  function render(rec, layout, cfgOverride) {
    const cfg = cfgOverride || S.getConfig();
    const mode = layout || cfg.printLayout || 'a4-dual';
    if (mode === 'thermal-80') {
      return `<div class="print-wrapper mode-thermal">${renderThermalSlip(rec, cfg)}</div>`;
    }
    if (mode === 'a4-single') {
      return `<div class="print-wrapper mode-single">${renderJobCard(rec, cfg, 'SERVICE RECEIPT', false)}</div>`;
    }
    return `
      <div class="print-wrapper mode-dual">
        ${renderJobCard(rec, cfg, 'CUSTOMER COPY', true)}
        <div class="rc-cut-line"><span>✂ Cut Here — Keep Customer Copy for Device Pickup</span></div>
        ${renderJobCard(rec, cfg, 'SHOP COPY', true)}
      </div>
    `;
  }

  window.ShopPrint = {
    render,
    buildTrackUrl,
    buildWhatsAppUrl
  };
})();
