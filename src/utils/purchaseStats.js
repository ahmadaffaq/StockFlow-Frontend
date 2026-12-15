// Purchase orders and what is owed to each vendor. Pure functions so the maths
// can be tested on its own; the Purchase Report and the Vendors page share them.
//
// What counts as paid depends on the order's payment terms, matching the
// backend and the purchase order form:
// - Partial Payment: initial + final payment
// - Advance Payment: advance + final payment
// - Cash Payment:    cash paid
// - other terms:     every recorded payment field
// Cancelled orders are not owed. If money was paid on a cancelled order, the
// vendor owes it back ("refund due").

import { currencyPrefix } from './businessProfile';
import { roundMoney, toNumber } from './money';

const DAY_MS = 24 * 60 * 60 * 1000;
const terms = (po) => String(po?.paymentTerms || '').toLowerCase();
const cashOf = (po) => (toNumber(po.cashPaid) > 0 ? toNumber(po.cashPaid) : toNumber(po.cashAmount));
const dateOf = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const isCancelled = (po = {}) => String(po.orderStatus || '').toLowerCase() === 'cancelled';
export const isReceived = (po = {}) => /received/i.test(String(po.orderStatus || '')) || Boolean(po.inventoryReceived);

export function paidOf(po = {}) {
  const t = terms(po);
  if (t === 'partial payment') return roundMoney(toNumber(po.initialPayment) + toNumber(po.finalPayment));
  if (t === 'advance payment') return roundMoney(toNumber(po.advanceAmount) + toNumber(po.finalPayment));
  if (t === 'cash payment') return roundMoney(cashOf(po));
  return roundMoney(toNumber(po.advanceAmount) + toNumber(po.initialPayment) + toNumber(po.finalPayment) + cashOf(po));
}

export const totalOf = (po = {}) => roundMoney(toNumber(po.grandTotal));
/** Still to pay the vendor (0 for cancelled orders). */
export const remainingOf = (po = {}) => (isCancelled(po) ? 0 : Math.max(0, roundMoney(totalOf(po) - paidOf(po))));
/** Paid more than the order total. */
export const overpaidOf = (po = {}) => (isCancelled(po) ? 0 : Math.max(0, roundMoney(paidOf(po) - totalOf(po))));
/** Money paid on a cancelled order, to get back from the vendor. */
export const refundDueOf = (po = {}) => (isCancelled(po) ? paidOf(po) : 0);

/** Each payment behind paidOf(), with its date when recorded. */
export function paymentsOf(po = {}) {
  const t = terms(po);
  const list = [];
  const add = (label, amount, date) => { if (toNumber(amount) > 0) list.push({ label, amount: roundMoney(toNumber(amount)), date: dateOf(date) }); };
  if (t === 'partial payment') {
    add('Initial payment', po.initialPayment, po.initialPaymentDateTime);
    add('Final payment', po.finalPayment, po.finalPaymentDateTime);
  } else if (t === 'advance payment') {
    add('Advance', po.advanceAmount, po.advancePaymentDateTime);
    add('Final payment', po.finalPayment, po.finalPaymentDateTime);
  } else if (t === 'cash payment') {
    add('Cash', cashOf(po), po.cashPaymentDateTime);
  } else {
    add('Advance', po.advanceAmount, po.advancePaymentDateTime);
    add('Initial payment', po.initialPayment, po.initialPaymentDateTime);
    add('Final payment', po.finalPayment, po.finalPaymentDateTime);
    add('Cash', cashOf(po), po.cashPaymentDateTime);
  }
  return list;
}

/** When payment falls due: Net 30/60 from the order date; otherwise none. */
export function dueDateOf(po = {}) {
  const t = terms(po);
  const ordered = dateOf(po.poDate ?? po.createdAt);
  if (!ordered) return null;
  if (t === 'net 30') return new Date(ordered.getTime() + 30 * DAY_MS);
  if (t === 'net 60') return new Date(ordered.getTime() + 60 * DAY_MS);
  return null;
}

export const isOverdue = (po = {}, now = new Date()) => {
  const due = dueDateOf(po);
  return Boolean(due && remainingOf(po) > 0 && due < now);
};

// Purchase orders store "PKR" by default even for businesses in another
// currency, so PKR means the business's own currency; DOLLAR/YAN are foreign.
export const currencyKeyOf = (po = {}) => (po.currency === 'DOLLAR' || po.currency === 'YAN' ? po.currency : 'LOCAL');
const FOREIGN_PREFIX = { DOLLAR: '$ ', YAN: '¥ ' };
export const prefixFor = (key) => FOREIGN_PREFIX[key] || currencyPrefix();
export const poPrefix = (po) => prefixFor(currencyKeyOf(po));
export const money = (key, value, decimals = 2) => `${prefixFor(key)}${toNumber(value).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;

const emptyTotals = () => ({ ordered: 0, paid: 0, remaining: 0, overpaid: 0, refundDue: 0, overdue: 0 });

/**
 * Totals for a set of purchase orders, kept apart per currency (a dollar order
 * is never added to a rupee order).
 */
export function summarize(pos = [], now = new Date()) {
  const byCurrency = {};
  let open = 0;
  let cancelled = 0;
  let received = 0;
  let overdueCount = 0;
  let lastOrder = null;
  let nextDue = null;
  pos.forEach((po) => {
    const key = currencyKeyOf(po);
    const totals = byCurrency[key] || (byCurrency[key] = emptyTotals());
    const ordered = dateOf(po.poDate ?? po.createdAt);
    if (ordered && (!lastOrder || ordered > lastOrder)) lastOrder = ordered;
    if (isCancelled(po)) {
      cancelled += 1;
      totals.refundDue += refundDueOf(po);
      return;
    }
    if (isReceived(po)) received += 1;
    totals.ordered += totalOf(po);
    totals.paid += paidOf(po);
    totals.remaining += remainingOf(po);
    totals.overpaid += overpaidOf(po);
    if (remainingOf(po) > 0) {
      open += 1;
      const due = dueDateOf(po);
      if (due && due >= now && (!nextDue || due < nextDue)) nextDue = due;
      if (isOverdue(po, now)) {
        overdueCount += 1;
        totals.overdue += remainingOf(po);
      }
    }
  });
  Object.values(byCurrency).forEach((totals) => {
    Object.keys(totals).forEach((field) => { totals[field] = roundMoney(totals[field]); });
  });
  const local = byCurrency.LOCAL || emptyTotals();
  return {
    orders: pos.length,
    open,
    cancelled,
    received,
    overdueCount,
    lastOrder,
    nextDue,
    byCurrency,
    local,
    currencies: Object.keys(byCurrency),
    paidShare: local.ordered > 0 ? Math.min(100, Math.round((local.paid / local.ordered) * 100)) : 0,
  };
}

/**
 * Purchase orders grouped under each vendor. An order belongs to a vendor by
 * id, or by name for older orders; orders whose vendor no longer exists are
 * kept under their stored vendor name.
 */
export function vendorsWithOrders(vendors = [], pos = [], now = new Date()) {
  const byId = new Map(vendors.map((vendor) => [String(vendor._id), vendor]));
  const byName = new Map();
  vendors.forEach((vendor) => {
    const key = String(vendor.vendorName || '').trim().toLowerCase();
    if (key && !byName.has(key)) byName.set(key, String(vendor._id));
  });
  const groups = new Map(vendors.map((vendor) => [String(vendor._id), []]));
  const orphans = new Map();
  pos.forEach((po) => {
    let id = byId.has(String(po.vendorId)) ? String(po.vendorId) : byName.get(String(po.vendorName || '').trim().toLowerCase());
    if (id) {
      groups.get(id).push(po);
      return;
    }
    const name = String(po.vendorName || 'Unknown vendor').trim();
    id = `missing:${name.toLowerCase()}`;
    if (!orphans.has(id)) orphans.set(id, { _id: id, vendorName: name, missing: true, phone: po.vendorPhone, email: po.vendorEmail, orders: [] });
    orphans.get(id).orders.push(po);
  });
  const sortOrders = (list) => [...list].sort((a, b) => (dateOf(b.poDate ?? b.createdAt)?.getTime() ?? 0) - (dateOf(a.poDate ?? a.createdAt)?.getTime() ?? 0));
  return [
    ...vendors.map((vendor) => {
      const orders = sortOrders(groups.get(String(vendor._id)) || []);
      return { ...vendor, orders, summary: summarize(orders, now) };
    }),
    ...[...orphans.values()].map((vendor) => {
      const orders = sortOrders(vendor.orders);
      return { ...vendor, orders, summary: summarize(orders, now) };
    }),
  ];
}
