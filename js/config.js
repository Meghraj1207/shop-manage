/**
 * Default Shop & Google Sheets Configuration
 * ------------------------------------------
 * Edit these defaults BEFORE pushing to GitHub Pages so that:
 *  - Every device opening your link connects to your Google Sheet automatically.
 *  - Your customer status tracker (track.html / ?track=JOB_NO) works on customers' phones.
 *  - Receipts always show your shop name, address, phone, and terms.
 *
 * You can also change any of these anytime inside the app's "Settings" tab
 * (saved in your browser's localStorage and overriding these defaults).
 */
window.SHOP_DEFAULT_CONFIG = {
  // Paste your deployed Google Apps Script Web App URL here (ends in /exec)
  scriptUrl: 'https://script.google.com/macros/s/AKfycbwGpOsHPWOI2fz87-XKUdKk0taLMyj29Nasm9LACNACp7H2cAOQ1h9FTPSSUR01WtLF/exec',

  // Optional: Your direct Google Sheet URL (just for quick "Open Sheet" button)
  spreadsheetUrl: '',

  // Shop branding (shown in header, receipts, and customer tracker)
  shopName: 'TechCare Repair Shop',
  shopTagline: 'Laptop, Desktop & Electronics Repair Center',
  shopPhone: '+91 98765 43210',
  shopEmail: 'support@example.com',
  shopAddress: 'Shop No. 12, Main Market Road, City - 400001',
  shopGst: '',

  // Formatting & numbering
  jobPrefix: 'REP',
  currency: '₹',
  defaultWarrantyDays: 30,

  // Printed receipt terms (one term per line)
  terms: [
    'Please bring this receipt at the time of device delivery.',
    'Not responsible for data loss; please keep a backup before repair.',
    'Warranty covers only the replaced part / repaired issue shown above.',
    'Physical or liquid damage after repair voids the warranty.',
    'Devices not collected within 30 days of completion may incur storage fees.'
  ].join('\n'),

  // Default print layout: 'a4-dual' | 'a4-single' | 'thermal-80'
  printLayout: 'a4-dual'
};
