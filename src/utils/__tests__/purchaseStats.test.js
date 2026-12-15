import { test, vi } from 'vitest';

vi.mock('../businessProfile', () => ({ currencyPrefix: () => 'Rs. ' }));
import assert from 'node:assert/strict';
import { paidOf, remainingOf, overpaidOf, refundDueOf, paymentsOf, dueDateOf, isOverdue, summarize, vendorsWithOrders, money, currencyKeyOf } from '../purchaseStats';

// Hand-checked figures: every expected number below was worked out by hand.
test('vendors: paid, still to pay, overdue and refunds due', () => {
  const now = new Date(2026, 11, 15, 12);
  const d = (m, day) => new Date(2026, m - 1, day, 10).toISOString();
  const pos = [
    // partial: 40,000 total, 15,000 initial + 5,000 final; stale cashPaid must be ignored
    { _id: 'a', vendorId: 'v1', vendorName: 'Pak Lights', poNumber: 'PO-1', poDate: d(11, 1), paymentTerms: 'Partial Payment', grandTotal: 40000, initialPayment: 15000, finalPayment: 5000, cashPaid: 99999, orderStatus: 'Received', initialPaymentDateTime: d(11, 1) },
    // advance: 10,000 advance + 2,000 final on 12,000 -> paid
    { _id: 'b', vendorId: 'v1', vendorName: 'Pak Lights', poNumber: 'PO-2', poDate: d(12, 1), paymentTerms: 'Advance Payment', grandTotal: 12000, advanceAmount: 10000, finalPayment: 2000, orderStatus: 'Approved' },
    // Net 30 from Nov 1 -> due Dec 1 -> overdue, nothing paid
    { _id: 'c', vendorId: 'v2', vendorName: 'Fan House', poNumber: 'PO-3', poDate: d(11, 1), paymentTerms: 'Net 30', grandTotal: 8000, orderStatus: 'Received' },
    // cash, legacy cashAmount, overpaid by 500
    { _id: 'd', vendorId: 'v2', vendorName: 'Fan House', poNumber: 'PO-4', poDate: d(12, 5), paymentTerms: 'Cash Payment', grandTotal: 3000, cashAmount: 3500, orderStatus: 'Received' },
    // cancelled with 1,000 paid -> refund due, not owed
    { _id: 'e', vendorId: 'v2', vendorName: 'Fan House', poNumber: 'PO-5', poDate: d(12, 6), paymentTerms: 'Advance Payment', grandTotal: 5000, advanceAmount: 1000, orderStatus: 'Cancelled' },
    // dollar order: kept apart
    { _id: 'f', vendorId: 'v1', vendorName: 'Pak Lights', poNumber: 'PO-6', poDate: d(12, 10), paymentTerms: 'Net 60', grandTotal: 1200, currency: 'DOLLAR', orderStatus: 'Pending' },
    // old order with a deleted vendor id, matched by name (case-insensitive)
    { _id: 'g', vendorId: 'old-id', vendorName: 'fan house ', poNumber: 'PO-7', poDate: d(10, 1), paymentTerms: 'COD', grandTotal: 2000, cashPaid: 2000, orderStatus: 'Received' },
    // vendor that no longer exists at all
    { _id: 'h', vendorId: 'gone', vendorName: 'Old Supplier', poNumber: 'PO-8', poDate: d(9, 1), paymentTerms: 'Net 30', grandTotal: 700, orderStatus: 'Received' },
  ];
  assert.equal(paidOf(pos[0]), 20000); assert.equal(remainingOf(pos[0]), 20000);
  assert.equal(paidOf(pos[1]), 12000); assert.equal(remainingOf(pos[1]), 0);
  assert.equal(remainingOf(pos[2]), 8000); assert.equal(dueDateOf(pos[2]).getDate(), 1); assert.equal(isOverdue(pos[2], now), true);
  assert.equal(paidOf(pos[3]), 3500); assert.equal(overpaidOf(pos[3]), 500); assert.equal(remainingOf(pos[3]), 0);
  assert.equal(remainingOf(pos[4]), 0); assert.equal(refundDueOf(pos[4]), 1000);
  assert.equal(currencyKeyOf(pos[5]), 'DOLLAR'); assert.equal(currencyKeyOf({ currency: 'PKR' }), 'LOCAL');
  assert.deepEqual(paymentsOf(pos[0]).map(p => [p.label, p.amount]), [['Initial payment', 15000], ['Final payment', 5000]]);
  assert.equal(paymentsOf(pos[0]).reduce((s, p) => s + p.amount, 0), paidOf(pos[0]));
  assert.equal(dueDateOf(pos[1]), null);
  const vendors = [{ _id: 'v1', vendorName: 'Pak Lights' }, { _id: 'v2', vendorName: 'Fan House' }, { _id: 'v3', vendorName: 'No Orders Co' }];
  const rows = vendorsWithOrders(vendors, pos, now);
  const by = Object.fromEntries(rows.map(r => [r.vendorName, r]));
  assert.equal(rows.length, 4);
  const pak = by['Pak Lights'].summary;
  assert.equal(pak.orders, 3); assert.deepEqual(pak.currencies.sort(), ['DOLLAR', 'LOCAL']);
  assert.deepEqual(pak.local, { ordered: 52000, paid: 32000, remaining: 20000, overpaid: 0, refundDue: 0, overdue: 0 });
  assert.equal(pak.byCurrency.DOLLAR.remaining, 1200); assert.equal(pak.paidShare, 62);
  assert.equal(pak.nextDue.getMonth(), 1, 'Net 60 from Dec 10 -> Feb 8');
  const fan = by['Fan House'].summary;
  assert.equal(fan.orders, 4, 'includes the order matched by name');
  assert.deepEqual(fan.local, { ordered: 13000, paid: 5500, remaining: 8000, overpaid: 500, refundDue: 1000, overdue: 8000 });
  assert.equal(fan.cancelled, 1); assert.equal(fan.overdueCount, 1); assert.equal(fan.open, 1); assert.equal(fan.received, 3);
  assert.equal(by['No Orders Co'].summary.orders, 0); assert.equal(by['No Orders Co'].summary.local.remaining, 0);
  assert.ok(by['Old Supplier'].missing); assert.equal(by['Old Supplier'].summary.local.remaining, 700);
  assert.equal(by['Pak Lights'].orders[0].poNumber, 'PO-6', 'newest first');
  assert.equal(money('DOLLAR', 1200), '$ 1,200.00');
});
