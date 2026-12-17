// utility for generating invoice HTML used across various components
import { getBusinessDetails, getCachedBusinessProfile, escapeHtml, currencyPrefix } from './businessProfile';
import { toNumber, roundMoney } from './money';

// The tenant is resolved from the signed-in user in Redux (the app never stores
// the user in localStorage), so invoices show the tenant's own business details.
const getBusinessInvoiceDetails = (invoice = {}) => getBusinessDetails(invoice);

export function generateInvoiceHTML(invoice, products = []) {
  const business = getBusinessInvoiceDetails(invoice);
  const sellerAddress = invoice.sellerAddress || invoice.sellingPoint || '';
  const sellerPhone = invoice.sellerPhone || '';
  const invoiceNumber = invoice.invoiceNumber || String(invoice._id || '').slice(-6);
  const invoiceDate = new Date(invoice.createdAt || invoice.date || Date.now());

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

  // Per-line figures. When the same product appears on several lines, the refunded
  // quantity for that product is consumed line by line (not subtracted from every line).
  const refundPool = new Map(refundQtyMap);
  const lineInfo = (invoice.items || []).map(i => {
    const key = String(i.productId || i.SKU || i._id || '');
    const origQty = toNumber(i.quantity);
    const refundedQty = Math.min(origQty, Math.max(0, toNumber(refundPool.get(key))));
    refundPool.set(key, toNumber(refundPool.get(key)) - refundedQty);
    const keyRefundQty = toNumber(refundQtyMap.get(key));
    const refundAmt = keyRefundQty > 0 ? roundMoney(toNumber(refundAmtMap.get(key)) * refundedQty / keyRefundQty) : 0;
    const remainingQty = Math.max(0, origQty - refundedQty);
    // The line discount is spread over the units, so refunded units take their share with them.
    const lineDiscount = origQty > 0 ? toNumber(i.discount) * remainingQty / origQty : 0;
    const itemSubtotal = Math.max(0, roundMoney(toNumber(i.perPiecePrice) * remainingQty - lineDiscount));
    return { origQty, refundedQty, refundAmt, remainingQty, itemSubtotal };
  });

  const hasSavedNetAmount = invoice.netAmount !== undefined && invoice.netAmount !== null;
  let netAmount;
  if (hasSavedNetAmount) {
    netAmount = toNumber(invoice.netAmount);
  } else {
    netAmount = lineInfo.reduce((s, l) => s + l.itemSubtotal, 0);
    if (toNumber(invoice.discountAmount) > 0) netAmount -= toNumber(invoice.discountAmount);
    netAmount = Math.max(0, roundMoney(netAmount));
  }

  const totalWithoutDiscount = roundMoney(lineInfo.reduce((s, l) => s + l.itemSubtotal, 0));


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

  const money = (value) => `${currencyPrefix()}${Number(value || 0).toLocaleString()}`;
  const num = (value) => Number(value || 0).toLocaleString();
  const status = invoice.paymentStatus || '';
  const paidVal = invoice.paymentMethod === 'Cash'
    ? (invoice.cashAmount || invoice.paidAmount || 0)
    : (invoice.paidAmount || 0);
  const changeVal = invoice.changeAmount || 0;
  const discountVal = invoice.discountAmount || 0;
  const totalRefundAmount = (invoice.refunds || []).reduce(
    (s, r) => s + (Number(r.totalRefundAmount) || 0), 0
  );
  const balanceDue = Math.max(0, roundMoney(netAmount - toNumber(invoice.paidAmount)));
  const totalQty = lineInfo.reduce((s, l) => s + l.remainingQty, 0);
  const itemCount = (invoice.items || []).length;
  const warrantyTexts = (invoice.items || []).map(warrantyForItem);
  const anyWarranty = warrantyTexts.some(w => w !== 'No warranty' && w !== 'Expired');

  const metaRow = (label, value, strong = false) =>
    `<div class="meta-row"><span class="meta-label">${label}</span><span class="meta-value${strong ? ' strong' : ''}">${value}</span></div>`;

  const itemsHtml = (invoice.items || []).map((i, idx) => {
    const { origQty, refundedQty, refundAmt, remainingQty, itemSubtotal } = lineInfo[idx];
    const notes = [];
    const warranty = warrantyTexts[idx];
    if (warranty === 'Expired') notes.push('Warranty expired');
    else if (warranty !== 'No warranty') notes.push(`Warranty until ${escapeHtml(warranty)}`);
    if (Number(i.discount) > 0) notes.push(`Discount ${money(i.discount)}`);
    if (refundedQty) notes.push(`Returned ${num(refundedQty)}${refundAmt ? ` (${money(refundAmt)})` : ''}`);
    return `
      <div class="item">
        <div class="item-name"><span class="item-no">${idx + 1}.</span>${escapeHtml(i.productName || 'Item')}</div>
        <div class="item-line">
          <span>${num(refundedQty ? remainingQty : origQty)} &times; ${num(i.perPiecePrice)}${refundedQty ? ` <span class="muted">(of ${num(origQty)})</span>` : ''}</span>
          <span class="amount">${num(itemSubtotal)}</span>
        </div>
        ${notes.length ? `<div class="item-note">${notes.join(' &middot; ')}</div>` : ''}
      </div>`;
  }).join('');

  let paymentExtra = '';
  if (status === 'Partial Paid') {
    const parts = Array.isArray(invoice.paymentParts) && invoice.paymentParts.length > 0
      ? invoice.paymentParts
      : [{ amount: paidVal, date: invoice.createdAt || invoice.date || null }];
    paymentExtra = parts.map((p, i2) =>
      `<div class="row small"><span>Payment ${i2 + 1}${p.date ? ` &middot; ${new Date(p.date).toLocaleDateString()}` : ''}</span><span>${money(p.amount)}</span></div>`
    ).join('') + `<div class="row due"><span>Balance due</span><span>${money(balanceDue)}</span></div>`;
  } else if (status === 'Unpaid' || status === 'Credit') {
    paymentExtra = `<div class="row due"><span>Balance due</span><span>${money(balanceDue)}</span></div>`
      + (status === 'Credit' ? `<div class="row small"><span>Due date</span><span>${invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : '-'}</span></div>` : '');
  }

  return `
    <html>
      <head>
        <title>Invoice #${escapeHtml(invoiceNumber)}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }

          /* Screen: the receipt sits on a grey page like a paper slip */
          html { background: #e9ebef; overflow-x: hidden; }
          body {
            width: 100vw;
            overflow-x: hidden;
            background: #e9ebef;
            display: flex;
            justify-content: center;
            padding: 12px 0 20px;
          }

          .receipt {
            font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
            font-size: 14px;
            line-height: 1.35;
            color: #000;
            background: #fff;
            width: 272px;
            padding: 14px 12px 12px;
            box-shadow: 0 2px 14px rgba(0,0,0,0.18);
            border-radius: 4px;
            font-variant-numeric: tabular-nums;
          }

          .muted { color: #555; }
          .center { text-align: center; }
          .rule { border-top: 1px dashed #000; margin: 8px 0; }

          /* Header */
          .header { text-align: center; }
          .business { font-size: 19px; font-weight: 800; line-height: 1.2; letter-spacing: 0.2px; }
          .header p { font-size: 12px; margin-top: 2px; color: #222; }
          .title {
            margin: 9px 0 2px;
            padding: 3px 0;
            border-top: 2px solid #000;
            border-bottom: 2px solid #000;
            font-size: 12px;
            font-weight: 800;
            letter-spacing: 3px;
            text-align: center;
          }

          /* Invoice details */
          .meta { margin-top: 6px; }
          .meta-row { display: flex; justify-content: space-between; gap: 8px; font-size: 12.5px; padding: 1px 0; }
          .meta-label { color: #444; white-space: nowrap; }
          .meta-value { text-align: right; word-break: break-word; }
          .meta-value.strong { font-weight: 800; }

          /* Items */
          .items-head {
            display: flex; justify-content: space-between;
            font-size: 11px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase;
            padding-bottom: 3px; border-bottom: 1px solid #000;
          }
          .item { padding: 6px 0; border-bottom: 1px dashed #bbb; }
          .item:last-child { border-bottom: none; }
          .item-name { font-weight: 700; font-size: 13.5px; word-break: break-word; }
          .item-no { display: inline-block; min-width: 18px; }
          .item-line { display: flex; justify-content: space-between; gap: 8px; padding-left: 18px; font-size: 13px; margin-top: 1px; }
          .item-line .amount { font-weight: 700; white-space: nowrap; }
          .item-note { padding-left: 18px; font-size: 11.5px; color: #444; margin-top: 1px; }

          /* Totals */
          .row { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; padding: 1.5px 0; }
          .row span:last-child { white-space: nowrap; text-align: right; }
          .row.small { font-size: 12px; color: #333; }
          .grand {
            display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
            margin: 6px 0 4px; padding: 6px 0;
            border-top: 2px solid #000; border-bottom: 2px solid #000;
            font-weight: 800;
          }
          .grand .label { font-size: 15px; letter-spacing: 1px; }
          .grand .value { font-size: 19px; white-space: nowrap; }
          .row.due { font-weight: 800; font-size: 14px; }
          .pay-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px; font-size: 13px; }
          .badge {
            display: inline-block; border: 1.5px solid #000; border-radius: 3px;
            padding: 0 6px; font-size: 11px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase;
          }

          /* Footer */
          .footer { text-align: center; margin-top: 10px; padding-top: 8px; border-top: 1px dashed #000; }
          .footer .thanks { font-size: 15px; font-weight: 800; }
          .footer p { font-size: 11.5px; color: #333; margin-top: 3px; }

          /* Print: 80mm thermal roll */
          @media print {
            @page { size: 80mm auto; margin: 0; }
            html, body {
              background: white; margin: 0; padding: 0; width: 80mm;
              -webkit-print-color-adjust: exact; print-color-adjust: exact;
            }
            body { display: block; overflow: visible; }
            .receipt {
              width: 72mm !important; max-width: 72mm !important;
              margin: 0 auto !important; padding: 2mm 0 6mm !important;
              box-shadow: none !important; border-radius: 0 !important;
              zoom: 1 !important; transform: none !important;
            }
            .muted, .meta-label, .item-note, .row.small, .footer p, .header p { color: #000; }
            .item { border-bottom-color: #000; }
            .item, .grand, .header, .footer { page-break-inside: avoid; }
          }
        </style>
      </head>
      <body>
        <div class="receipt" id="receipt">

          <div class="header">
            <div class="business">${escapeHtml(business.name)}</div>
            ${business.address ? `<p>${escapeHtml(business.address)}</p>` : ''}
            ${business.city ? `<p>${escapeHtml(business.city)}</p>` : ''}
            ${business.phone ? `<p>Ph: ${escapeHtml(business.phone)}</p>` : ''}
            ${business.taxNumber ? `<p>Tax ID: ${escapeHtml(business.taxNumber)}</p>` : ''}
            ${sellerAddress ? `<p><strong>Branch:</strong> ${escapeHtml(sellerAddress)}</p>` : ''}
            <div class="title">SALES INVOICE</div>
          </div>

          <div class="meta">
            ${metaRow('Invoice #', escapeHtml(invoiceNumber), true)}
            ${metaRow('Date', `${invoiceDate.toLocaleDateString()} &nbsp;${invoiceDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`)}
            ${metaRow('Served by', escapeHtml(invoice.sellerName || invoice.cashierName || '-'))}
            ${sellerPhone ? metaRow('Seller phone', escapeHtml(sellerPhone)) : ''}
            ${metaRow('Customer', escapeHtml(invoice.customerName || 'Walk-in customer'))}
            ${invoice.customerContact ? metaRow('Contact', escapeHtml(invoice.customerContact)) : ''}
          </div>

          <div class="rule"></div>

          <div class="items-head"><span>Item &middot; Qty &times; Rate</span><span>Amount</span></div>
          ${itemsHtml}

          <div class="rule"></div>

          <div class="row small"><span>${num(itemCount)} item${itemCount === 1 ? '' : 's'} &middot; ${num(totalQty)} pcs</span><span></span></div>
          <div class="row"><span>Subtotal</span><span>${money(totalWithoutDiscount)}</span></div>
          ${discountVal > 0 ? `<div class="row"><span>Discount</span><span>- ${money(discountVal)}</span></div>` : ''}
          <div class="grand"><span class="label">TOTAL</span><span class="value">${money(netAmount)}</span></div>

          <div class="pay-head">
            <span>Paid by <strong>${escapeHtml(invoice.paymentMethod || '-')}</strong></span>
            ${status ? `<span class="badge">${escapeHtml(status)}</span>` : ''}
          </div>
          <div class="row"><span>${invoice.paymentMethod === 'Cash' ? 'Cash received' : 'Amount paid'}</span><span>${money(paidVal)}</span></div>
          ${invoice.paymentMethod === 'Cash' || Number(changeVal) > 0 ? `<div class="row"><span>Change</span><span>${money(changeVal)}</span></div>` : ''}
          ${totalRefundAmount > 0 ? `<div class="row"><span>Refunded</span><span>${money(totalRefundAmount)}</span></div>` : ''}
          ${paymentExtra}

          <div class="footer">
            <div class="thanks">Thank you for your business!</div>
            ${anyWarranty ? '<p>Please keep this receipt for warranty claims.</p>' : ''}
            <p>Invoice #${escapeHtml(invoiceNumber)}</p>
          </div>

        </div>

        <script>
          (function () {
            var RECEIPT_W = 272;
            function applyZoom() {
              var el = document.getElementById('receipt');
              if (!el) return;
              var available = window.innerWidth - 32;
              el.style.zoom = available < RECEIPT_W ? (available / RECEIPT_W) : 1;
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
  const profile = { ...getCachedBusinessProfile(sale), ...businessProfile };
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
