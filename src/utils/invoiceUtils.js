// utility for generating invoice HTML used across various components

// Helper: split product name into 2 lines (first 4 words on line 1, rest on line 2)
function splitProductName(name) {
  if (!name) return 'Item';
  const words = name.trim().split(/\s+/);
  if (words.length <= 4) return name;
  const line1 = words.slice(0, 4).join(' ');
  const line2 = words.slice(4).join(' ');
  return `<span style="display:block;line-height:1.4">${line1}</span><span style="display:block;line-height:1.4">${line2}</span>`;
}

function getBusinessInvoiceDetails(invoice = {}) {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const tenantId = invoice.tenantId || invoice.businessId || user.tenantId || user.businessId || user.organizationId;
    const cacheKey = tenantId ? `stockflow:business-profile:${tenantId}` : '';
    const cached = JSON.parse(cacheKey ? localStorage.getItem(cacheKey) || '{}' : '{}');
    const profile = cached.profile || cached.businessProfile || cached.business || cached;
    const invoiceSettings = profile.invoiceDetails || profile.invoice || {};
    const first = (...values) => values.find(value => value !== undefined && value !== null && value !== '');
    const format = value => typeof value === 'object' ? Object.values(value).filter(Boolean).join(', ') : value;
    return {
      name: first(invoice.businessName, invoiceSettings.businessName, invoiceSettings.name, profile.businessName, profile.name, 'StockFlow'),
      address: format(first(invoiceSettings.address, profile.invoiceAddress, profile.address, '')),
      city: first(invoiceSettings.city, profile.city, ''),
      phone: first(invoiceSettings.phone, profile.invoicePhone, profile.phone, ''),
      email: first(invoiceSettings.email, profile.invoiceEmail, profile.email, ''),
      taxNumber: first(invoiceSettings.taxNumber, invoiceSettings.taxId, profile.invoiceTaxNumber, profile.taxNumber, profile.taxId, ''),
    };
  } catch {
    return { name: 'StockFlow', address: '', city: '', phone: '', email: '', taxNumber: '' };
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function generateInvoiceHTML(invoice, products = []) {
  const business = getBusinessInvoiceDetails(invoice);
  const sellerAddress = invoice.sellerAddress || invoice.sellingPoint || '';
  const sellerPhone = invoice.sellerPhone || '';
  const invoiceNumber = invoice.invoiceNumber || String(invoice._id || '').slice(-6);
  const invoiceDate = new Date(invoice.createdAt || invoice.date || Date.now());
  const itemsHaveDiscount = (invoice.items || []).some(i => Number(i.discount) > 0);

  const refundQtyMap = new Map();
  const refundAmtMap = new Map();
  (invoice.refunds || []).forEach(r => {
    (r.items || []).forEach(it => {
      const key = String(it.productId || it.SKU || it._id || '');
      const qty = Number(it.quantity) || 0;
      const price = Number(it.perPiecePrice || 0);
      refundQtyMap.set(key, (refundQtyMap.get(key) || 0) + qty);
      refundAmtMap.set(key, (refundAmtMap.get(key) || 0) + qty * price);
    });
  });

  const hasSavedNetAmount = invoice.netAmount !== undefined && invoice.netAmount !== null;
  let netAmount;
  if (hasSavedNetAmount) {
    netAmount = Number(invoice.netAmount) || 0;
  } else {
    netAmount = (invoice.items || []).reduce((s, i) => {
      const key = String(i.productId || i.SKU || i._id || '');
      const origQty = Number(i.quantity) || 0;
      const refundedQty = Number(refundQtyMap.get(key) || 0);
      const usedQty = Math.max(0, origQty - refundedQty);
      return s + ((Number(i.perPiecePrice) || 0) * usedQty - (Number(i.discount) || 0));
    }, 0);
  }

  if (!hasSavedNetAmount && invoice.discountAmount && Number(invoice.discountAmount) > 0) {
    netAmount -= Number(invoice.discountAmount);
  }

  const totalWithoutDiscount = (invoice.items || []).reduce((s, i) => {
    const key = String(i.productId || i.SKU || i._id || '');
    const origQty = Number(i.quantity) || 0;
    const refundedQty = Number(refundQtyMap.get(key) || 0);
    const usedQty = Math.max(0, origQty - refundedQty);
    return s + Math.max(0, ((Number(i.perPiecePrice) || 0) * usedQty) - (Number(i.discount) || 0));
  }, 0);

  const hasRefunds = (invoice.refunds || []).length > 0;

  const warrantyForItem = (i) => {
    let warrantyString = 'No warranty';
    const prod = Array.isArray(products)
      ? products.find(p => p._id === (i.productId || i._id))
      : products[i.productId || i._id];
    const months = prod ? Number(prod.warrantyMonths || 0) : 0;
    if (months > 0) {
      const saleDate = new Date(invoice.createdAt || invoice.date || Date.now());
      const warrantyUntil = new Date(saleDate);
      warrantyUntil.setMonth(warrantyUntil.getMonth() + months);
      const now = new Date();
      warrantyString = now <= warrantyUntil
        ? warrantyUntil.toLocaleDateString()
        : 'Expired';
    }
    return warrantyString;
  };

  return `
    <html>
      <head>
        <title>Invoice #${escapeHtml(invoiceNumber)}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          /* ── Reset ─────────────────────────────────────────────── */
          * { margin: 0; padding: 0; box-sizing: border-box; }

          /* ── SCREEN: page shell ─────────────────────────────────── */
          html {
            background: #e8e8e8;
            overflow-x: hidden;
          }

          body {
            width: 100vw;
            overflow-x: hidden;
            background: #e8e8e8;
            display: flex;
            justify-content: center;
            padding: 8px 0 16px;
          }

          /* ── Receipt card ───────────────────────────────────────── */
          .receipt {
            font-family: 'Times New Roman', Times, serif;
            font-size: 16px;
            line-height: 1.4;
            color: #000;
            background: #fff;
            width: 272px;
            padding: 10px 8px;
            box-shadow: 0 1px 12px rgba(0,0,0,0.2);
            border: 1px solid #ddd;
          }

          /* ── Header ────────────────────────────────────────────── */
          .header {
            text-align: center;
            padding-bottom: 2mm;
            margin-bottom: 2mm;
            border-bottom: 1px dashed #000;
          }
          .header h1 {
            font-size: 20px;
            font-weight: bold;
            letter-spacing: 0.3px;
            margin-bottom: 2px;
          }
          .header p { font-size: 13px; margin: 1px 0; }
          .branch { margin-top: 3px !important; font-weight: bold; }
          .invoice-title { font-size: 13px; font-weight: bold; letter-spacing: 1px; margin: 2px 0 4px; }

          /* ── Invoice meta ──────────────────────────────────────── */
          .invoice-info { margin: 1mm 0; }
          .invoice-info div { font-size: 14px; margin: 1mm 0; }
          .invoice-info strong { font-weight: bold; }

          /* ── Items table ───────────────────────────────────────── */
          table {
            width: 100%;
            border-collapse: collapse;
            margin: 1mm 0;
          }
          th {
            font-size: 14px;
            font-weight: bold;
            padding: 1.5mm 0.5mm;
            border-top: 1px solid #000;
            border-bottom: 1px solid #000;
            text-align: left;
          }
          td {
            font-size: 14px;
            padding: 1.5mm 0.5mm;
            border-bottom: 1px dashed #ccc;
            vertical-align: top;
          }
          tr:last-child td { border-bottom: 1px solid #000; }
          .text-right { text-align: right !important; }

          .total-row td {
            font-size: 15px;
            font-weight: bold;
            border-top: 1px solid #000;
            border-bottom: 1px solid #000;
            padding: 1.5mm 0.5mm;
          }

          /* ── Payment summary ───────────────────────────────────── */
          .payment-info {
            margin-top: 1mm;
            padding-top: 1mm;
            border-top: 1px dashed #000;
          }
          .payment-info .row {
            display: flex;
            justify-content: space-between;
            font-size: 14px;
            margin: 1mm 0;
          }
          .payment-info .row.bold {
            font-size: 15px;
            font-weight: bold;
          }

          /* ── Footer ────────────────────────────────────────────── */
          .footer {
            text-align: center;
            margin-top: 3mm;
            padding: 2mm 0 4mm 0;
            border-top: 2px dashed #000;
            font-size: 16px;
            font-weight: bold;
          }

          /* ── PRINT — BlackCopper BC-88AC 80mm Thermal ──────────── */
          @media print {
            @page {
              size: 80mm auto;
              margin: 0;
            }

            html, body {
              background: white;
              margin: 0;
              padding: 0;
              width: 80mm;
              -webkit-print-color-adjust: exact;
            }

            body {
              display: block;
              overflow: visible;
            }

            .receipt {
              width: 72mm !important;
              max-width: 72mm !important;
              margin: 0 auto !important;
              padding: 2mm 0 !important;
              box-shadow: none !important;
              border: none !important;
              zoom: 1 !important;
              transform: none !important;
              font-size: 16px;
            }

            .header h1         { font-size: 18px; }
            .header p          { font-size: 14px; }
            .invoice-info div  { font-size: 14px; margin: 1mm 0; }
            th, td             { font-size: 14px; padding: 1mm 0.5mm; }
            .total-row td      { font-size: 15px; }
            .payment-info .row        { font-size: 14px; margin: 1mm 0; }
            .payment-info .row.bold   { font-size: 15px; }
            .footer            { font-size: 14px; margin-top: 2mm; padding-bottom: 5mm; }

            tr      { page-break-inside: avoid; }
            .header, .payment-info, .footer { page-break-inside: avoid; }
          }
        </style>
      </head>
      <body>

        <div class="receipt" id="receipt">

          <!-- HEADER -->
          <div class="header">
            <h1>${escapeHtml(business.name)}</h1>
            ${business.address ? `<p>${escapeHtml(business.address)}</p>` : ''}
            ${business.city ? `<p>${escapeHtml(business.city)}</p>` : ''}
            ${business.phone ? `<p>Ph: ${escapeHtml(business.phone)}</p>` : ''}
            ${business.taxNumber ? `<p>Tax ID: ${escapeHtml(business.taxNumber)}</p>` : ''}
            ${sellerAddress ? `<p class="branch">Address: ${escapeHtml(sellerAddress)}</p>` : ''}
            <div class="invoice-title">SALES INVOICE</div>
          </div>

          <!-- INVOICE META -->
          <div class="invoice-info">
            <div><strong>Invoice #:</strong> ${escapeHtml(invoiceNumber)}</div>
            <div><strong>Date:</strong> ${invoiceDate.toLocaleDateString()} &nbsp;<strong>Time:</strong> ${invoiceDate.toLocaleTimeString()}</div>
            <div><strong>Seller:</strong> ${escapeHtml(invoice.sellerName || invoice.cashierName || '-')}</div>
            ${sellerPhone ? `<div><strong>Seller phone:</strong> ${escapeHtml(sellerPhone)}</div>` : ''}
            <div><strong>Customer:</strong> ${escapeHtml(invoice.customerName || '-')}</div>
            <div><strong>Contact:</strong> ${escapeHtml(invoice.customerContact || '-')}</div>
            <div><strong>Payment:</strong> ${escapeHtml(invoice.paymentMethod || '-')} &nbsp;<strong>Status:</strong> ${escapeHtml(invoice.paymentStatus || '-')}${invoice.paymentStatus === 'Credit' && invoice.dueDate ? `<br><strong>Due:</strong> ${new Date(invoice.dueDate).toLocaleDateString()}` : ''}</div>
          </div>

          <!-- ITEMS TABLE -->
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Item</th>
                <th class="text-right">Qty</th>
                <th class="text-right">Rate</th>
                ${hasRefunds ? '<th class="text-right">Refund</th>' : ''}
                <th class="text-right">Wrnty</th>
                ${itemsHaveDiscount ? '<th class="text-right">Disc</th>' : ''}
                <th class="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              ${(invoice.items || []).map((i, idx) => {
                const warrantyString = warrantyForItem(i);
                const key = String(i.productId || i.SKU || i._id || '');
                const origQty      = Number(i.quantity) || 0;
                const refundedQty  = Number(refundQtyMap.get(key) || 0);
                const refundAmt    = Number(refundAmtMap.get(key) || 0);
                const remainingQty = Math.max(0, origQty - refundedQty);
                const itemSubtotal = Math.max(0, ((Number(i.perPiecePrice) || 0) * remainingQty) - (Number(i.discount) || 0));
                return `
                <tr>
                  <td>${idx + 1}</td>
                  <td>${splitProductName(i.productName)}</td>
                  <td class="text-right">${origQty}${refundedQty ? `<br>(-${refundedQty})` : ''}</td>
                  <td class="text-right">${Number(i.perPiecePrice || 0).toLocaleString()}</td>
                  ${hasRefunds ? `<td class="text-right">${refundAmt ? 'Rs.' + refundAmt.toLocaleString() : '-'}</td>` : ''}
                  <td class="text-right">${warrantyString}</td>
                  ${itemsHaveDiscount ? `<td class="text-right">${i.discount || 0}</td>` : ''}
                  <td class="text-right">${Number(itemSubtotal).toLocaleString()}</td>
                </tr>`;
              }).join('')}

              <tr class="total-row">
                <td colspan="${5 + (hasRefunds ? 1 : 0) + (itemsHaveDiscount ? 1 : 0)}"><strong>Total</strong></td>
                <td class="text-right"><strong>Rs.${Number(totalWithoutDiscount).toLocaleString()}</strong></td>
              </tr>
            </tbody>
          </table>

          <!-- PAYMENT SUMMARY -->
          <div class="payment-info">
            ${(() => {
              const paidVal = invoice.paymentMethod === 'Cash'
                ? (invoice.cashAmount || invoice.paidAmount || 0)
                : (invoice.paidAmount || 0);
              const changeVal   = invoice.changeAmount || 0;
              const discountVal = invoice.discountAmount || 0;
              const grossTotal  = netAmount;
              const totalRefundAmount = (invoice.refunds || []).reduce(
                (s, r) => s + (Number(r.totalRefundAmount) || 0), 0
              );

              let extra = '';
              if (invoice.paymentStatus === 'Partial Paid') {
                const remaining = Math.max(0, netAmount - (invoice.paidAmount || 0));
                const parts = Array.isArray(invoice.paymentParts) && invoice.paymentParts.length > 0
                  ? invoice.paymentParts
                  : [{ amount: paidVal, date: new Date(invoice.createdAt || invoice.date).toISOString().split('T')[0] }];
                const partsHtml = parts.map((p, i2) =>
                  `<div class="row"><span>Payment ${i2 + 1} (${p.date ? new Date(p.date).toLocaleDateString() : '-'})</span><span>Rs. ${Number(p.amount || 0).toLocaleString()}</span></div>`
                ).join('');
                extra = `${partsHtml}<div class="row bold"><span>Remaining</span><span>Rs. ${remaining.toLocaleString()}</span></div>`;
              } else if (invoice.paymentStatus === 'Credit') {
                extra = `<div class="row"><span>Due Date</span><span>${invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : '-'}</span></div>`;
              }

              return `
                ${discountVal > 0 ? `<div class="row"><span>Discount</span><span>Rs. ${Number(discountVal).toLocaleString()}</span></div>` : ''}
                <div class="row bold"><span>Total Amount</span><span>Rs. ${Number(grossTotal).toLocaleString()}</span></div>
                <div class="row bold"><span>Paid Amount</span><span>Rs. ${Number(paidVal).toLocaleString()}</span></div>
                ${totalRefundAmount > 0 ? `<div class="row"><span>Refunded</span><span>Rs. ${totalRefundAmount.toLocaleString()}</span></div>` : ''}
                <div class="row"><span>Change</span><span>Rs. ${Number(changeVal).toLocaleString()}</span></div>
                ${extra}
              `;
            })()}
          </div>

          <!-- FOOTER -->
          <div class="footer">*** Thank you for your business! ***</div>

        </div><!-- /.receipt -->

        <script>
          (function () {
            var RECEIPT_W = 272;

            function applyZoom() {
              var el = document.getElementById('receipt');
              if (!el) return;
              var available = window.innerWidth - 32;
              var zoom = available < RECEIPT_W
                ? (available / RECEIPT_W)
                : 1;
              el.style.zoom = zoom;
            }

            applyZoom();
            window.addEventListener('resize', applyZoom);
          })();
        </script>

      </body>
    </html>
  `;
}

export function generateWarrantySlipHTML({ sale = {}, claim = {}, businessProfile = {} } = {}) {
  let cachedProfile = {};
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const tenantId = sale.tenantId || user.tenantId || user.businessId || user.organizationId;
    const cached = tenantId ? JSON.parse(localStorage.getItem(`stockflow:business-profile:${tenantId}`) || '{}') : {};
    cachedProfile = cached.profile || cached.businessProfile || cached.business || cached;
  } catch { /* use the profile fetched from the API */ }
  const profile = { ...cachedProfile, ...businessProfile };
  const businessName = profile.name || profile.businessName || sale.businessName || 'Business';
  const ownerPhone = profile.phone || profile.invoicePhone || 'Not provided';
  const claimedAt = new Date(claim.createdAt || Date.now());
  const pickupDateText = claim.expectedPickupAt ? String(claim.expectedPickupAt).slice(0, 10) : '';
  const fulfillmentMethod = claim.fulfillmentMethod || 'wait-company';
  const fulfillmentLabel = fulfillmentMethod === 'own-stock'
    ? 'Replacement issued from business stock'
    : fulfillmentMethod === 'external-shop'
      ? 'Replacement sourced from another shop'
      : 'Waiting for company replacement';
  const fulfillmentNote = fulfillmentMethod === 'own-stock'
    ? 'The replacement was given to the customer from the business stock. The company warranty claim remains open.'
    : fulfillmentMethod === 'external-shop'
      ? `The replacement was given to the customer from ${escapeHtml(claim.externalShopName || 'another shop')}. The company warranty claim remains open.`
      : 'The replacement has not been handed out yet. The customer can collect it on the expected date after the company replacement arrives.';
  const items = (claim.items || []).map((item, index) => `
    <tr><td>${index + 1}</td><td>${escapeHtml(item.productName || item.SKU || 'Product')}</td>
    <td>${escapeHtml(item.SKU || '-')}</td><td>${Number(item.quantity) || 0}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Warranty claim slip</title>
    <style>
      body{font:14px Arial,sans-serif;color:#222;margin:0;padding:24px}.slip{max-width:720px;margin:auto;border:1px solid #aaa;padding:24px}
      h1,h2,p{margin:0 0 10px}h1{font-size:22px}h2{font-size:18px;text-align:center;margin:20px 0}
      .muted{color:#555}.row{display:flex;justify-content:space-between;gap:16px;margin:8px 0}
      table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #bbb;padding:8px;text-align:left}
      .notice{background:#f5f5f5;padding:12px;margin:18px 0}.sign{display:flex;justify-content:space-between;margin-top:40px}
      @media print{body{padding:0}.slip{border:0}}
    </style></head><body><main class="slip">
      <h1>${escapeHtml(businessName)}</h1><p>Owner contact: ${escapeHtml(ownerPhone)}</p>
      <h2>WARRANTY CLAIM RECEIPT</h2>
      <p><strong>Replacement plan:</strong> ${escapeHtml(fulfillmentLabel)}</p>
      <div class="row"><span>Claim date: ${escapeHtml(claimedAt.toLocaleString())}</span><span>Invoice: ${escapeHtml(sale.invoiceNumber || String(sale._id || '').slice(-6) || '-')}</span></div>
      <div class="row"><span>Customer: ${escapeHtml(sale.customerName || '-')}</span><span>Phone: ${escapeHtml(sale.customerContact || '-')}</span></div>
      <table><thead><tr><th>#</th><th>Product</th><th>SKU</th><th>Qty</th></tr></thead><tbody>${items}</tbody></table>
      ${fulfillmentMethod === 'wait-company' ? `<p><strong>Expected collection date:</strong> ${escapeHtml(pickupDateText || 'To be confirmed')}</p>` : ''}
      ${claim.reason ? `<p><strong>Reason:</strong> ${escapeHtml(claim.reason)}</p>` : ''}
      <div class="notice">${fulfillmentNote} Please keep this slip as proof of the warranty request and contact the business owner before visiting.</div>
      <div class="sign"><span>Customer signature: __________________</span><span>Authorized by: __________________</span></div>
    </main></body></html>`;
}
