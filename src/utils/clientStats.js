// A seller's clients, built from that seller's invoices. Pure functions so the
// maths can be tested on its own.
//
// - A client is a registered customer (customerId) or, for walk-in sales, a
//   name; "Ali" and "ali " are the same walk-in client. Invoices are matched
//   exactly, never by "name contains".
// - Amounts are this seller's invoices only: invoiced = net after discounts and
//   refunds; paid is capped at the invoice total (cash change is not income);
//   due is what is still open on the invoice ("Paid" invoices owe nothing, even
//   when they were settled with customer credit).

import { localMonthKey, roundMoney, saleDueAmount, saleNetAmount, salePaidAmount, toNumber } from './money';

const nameKey = (name) => String(name || '').trim().toLowerCase();
const dateOf = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
export const saleDate = (sale) => dateOf(sale.createdAt ?? sale.date);

export const invoicePaid = (sale) => Math.min(salePaidAmount(sale), saleNetAmount(sale));
export const invoiceDue = (sale) => (String(sale.paymentStatus || '').toLowerCase() === 'paid' ? 0 : saleDueAmount(sale));
export const refundTotal = (sale) => roundMoney((sale.refunds || []).reduce((sum, refund) => sum + toNumber(refund.totalRefundAmount), 0));

export const clientKeyOf = (sale) => {
  const id = sale.customerId?._id ?? sale.customerId;
  if (id) return `id:${id}`;
  const key = nameKey(sale.customerName || sale.customer?.name);
  return key ? `name:${key}` : 'walk-in';
};

export function totalsOf(sales) {
  let invoiced = 0;
  let paid = 0;
  let due = 0;
  let refunds = 0;
  sales.forEach((sale) => {
    invoiced += saleNetAmount(sale);
    paid += invoicePaid(sale);
    due += invoiceDue(sale);
    refunds += refundTotal(sale);
  });
  return {
    invoiceCount: sales.length,
    invoiced: roundMoney(invoiced),
    paid: roundMoney(paid),
    due: roundMoney(due),
    refunds: roundMoney(refunds),
    paidShare: invoiced > 0 ? Math.min(100, Math.round((paid / invoiced) * 100)) : 0,
  };
}

/** One entry per client, biggest buyers first. */
export function groupClients(sales = []) {
  const map = new Map();
  sales.forEach((sale) => {
    const key = clientKeyOf(sale);
    const name = String(sale.customerName || sale.customer?.name || '').trim();
    let client = map.get(key);
    if (!client) {
      client = { key, registered: key.startsWith('id:'), customerId: key.startsWith('id:') ? key.slice(3) : null, name: name || 'Walk-in customer', contact: '', email: '', invoices: [] };
      map.set(key, client);
    }
    // Prefer the best-written spelling ("Ali" over "ali").
    if (name && client.name === client.name.toLowerCase() && name !== name.toLowerCase()) client.name = name;
    if (!client.contact) client.contact = String(sale.customerContact || sale.customerPhone || sale.customer?.phone || '').trim();
    if (!client.email) client.email = String(sale.customerEmail || sale.customer?.email || '').trim();
    client.invoices.push(sale);
  });
  return [...map.values()].map((client) => {
    const invoices = [...client.invoices].sort((a, b) => (saleDate(b)?.getTime() ?? 0) - (saleDate(a)?.getTime() ?? 0));
    return {
      ...client,
      invoices,
      ...totalsOf(invoices),
      refundInvoices: invoices.filter((sale) => (sale.refunds || []).length > 0).length,
      lastSale: invoices.length ? saleDate(invoices[0]) : null,
    };
  }).sort((a, b) => b.invoiced - a.invoiced || a.name.localeCompare(b.name));
}

/**
 * Money received on these invoices, oldest first: what was paid when the sale
 * was made, then each later payment (recorded as payment parts).
 */
export function paymentsOf(sales = []) {
  const payments = [];
  sales.forEach((sale) => {
    const invoice = sale.invoiceNumber || String(sale._id).slice(-6).toUpperCase();
    const parts = (sale.paymentParts || []).filter((part) => toNumber(part.amount) > 0);
    const later = parts.reduce((sum, part) => sum + toNumber(part.amount), 0);
    const atSale = roundMoney(Math.max(0, invoicePaid(sale) - later));
    if (atSale > 0) payments.push({ date: saleDate(sale), amount: atSale, kind: 'At sale', method: sale.paymentMethod || 'Cash', invoice, saleId: sale._id });
    parts.forEach((part) => payments.push({ date: dateOf(part.date) || saleDate(sale), amount: roundMoney(toNumber(part.amount)), kind: 'Payment', method: sale.paymentMethod || 'Cash', invoice, saleId: sale._id }));
  });
  return payments.sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));
}

/** Invoiced / paid / due per month (newest first) or per year. */
export function breakdown(sales = [], by = 'month') {
  const map = new Map();
  sales.forEach((sale) => {
    const date = saleDate(sale);
    if (!date) return;
    const key = by === 'year' ? String(date.getFullYear()) : localMonthKey(date);
    const row = map.get(key) || { key, invoices: 0, invoiced: 0, paid: 0, due: 0 };
    row.invoices += 1;
    row.invoiced += saleNetAmount(sale);
    row.paid += invoicePaid(sale);
    row.due += invoiceDue(sale);
    map.set(key, row);
  });
  return [...map.values()]
    .map((row) => ({ ...row, invoiced: roundMoney(row.invoiced), paid: roundMoney(row.paid), due: roundMoney(row.due) }))
    .sort((a, b) => b.key.localeCompare(a.key));
}

/** Refund events on these invoices, newest first. */
export function refundsOf(sales = []) {
  const events = [];
  sales.forEach((sale) => {
    (sale.refunds || []).forEach((refund) => {
      events.push({
        date: dateOf(refund.createdAt) || saleDate(sale),
        invoice: sale.invoiceNumber || String(sale._id).slice(-6).toUpperCase(),
        saleId: sale._id,
        customer: String(sale.customerName || '').trim() || 'Walk-in',
        items: (refund.items || []).map((item) => `${item.productName || item.SKU || 'Item'} × ${toNumber(item.quantity)}`).join(', '),
        quantity: toNumber(refund.totalRefundQty) || (refund.items || []).reduce((sum, item) => sum + toNumber(item.quantity), 0),
        amount: roundMoney(toNumber(refund.totalRefundAmount)),
        method: refund.settlementMethod || '',
        reason: refund.reason || '',
      });
    });
  });
  return events.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
}

/**
 * Warranty on an invoice from each product's warranty months (not a fixed
 * year). Returns null when no item carries a warranty.
 */
export function warrantyOf(sale, productsById = new Map(), now = new Date()) {
  const date = saleDate(sale);
  if (!date) return null;
  let until = null;
  (sale.items || []).forEach((item) => {
    const product = productsById.get(String(item.productId));
    const months = toNumber(product?.warrantyMonths);
    if (months <= 0) return;
    const end = new Date(date);
    end.setMonth(end.getMonth() + months);
    if (!until || end > until) until = end;
  });
  const claimed = new Map();
  (sale.warrantyClaims || []).forEach((claim) => {
    (claim.items || []).forEach((item) => {
      const name = item.productName || item.SKU || 'Item';
      claimed.set(name, (claimed.get(name) || 0) + toNumber(item.quantity));
    });
  });
  if (!until && claimed.size === 0) return null;
  return { until, active: until ? now <= until : false, claims: [...claimed.entries()].map(([name, quantity]) => ({ name, quantity })) };
}

/** Items still on the invoice after refunds, e.g. "Bulb × 8 (2 refunded)". */
export function itemsSummary(sale) {
  const refunded = new Map();
  (sale.refunds || []).forEach((refund) => (refund.items || []).forEach((item) => {
    const key = String(item.productId);
    refunded.set(key, (refunded.get(key) || 0) + toNumber(item.quantity));
  }));
  return (sale.items || []).map((item) => {
    const back = refunded.get(String(item.productId)) || 0;
    const kept = Math.max(0, toNumber(item.quantity) - back);
    return `${item.productName || item.SKU || 'Item'} × ${kept}${back ? ` (${back} refunded)` : ''}`;
  }).join(', ');
}

/** Per-seller summary for the seller list. */
export function sellerSummary(sales = [], now = new Date()) {
  const monthKey = localMonthKey(now);
  const totals = totalsOf(sales);
  const clients = new Set(sales.map(clientKeyOf));
  let month = 0;
  let last = null;
  sales.forEach((sale) => {
    const date = saleDate(sale);
    if (date && localMonthKey(date) === monthKey) month += saleNetAmount(sale);
    if (date && (!last || date > last)) last = date;
  });
  return { ...totals, clients: clients.size, month: roundMoney(month), lastSale: last };
}
