import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { groupClients, paymentsOf, breakdown, refundsOf, warrantyOf, itemsSummary, sellerSummary, totalsOf } from '../clientStats';

// Hand-checked figures: every expected number below was worked out by hand.
test('seller clients: grouping, paid/due, payments, warranty', () => {
  const now = new Date(2026, 11, 15, 12);
  const at = (m, d) => new Date(2026, m - 1, d, 10).toISOString();
  const sales = [
    { _id: 's1', customerName: 'Ali', customerContact: '0300', netAmount: 3000, paidAmount: 1000, paymentStatus: 'Partial', createdAt: at(11, 5),
      paymentParts: [{ amount: 500, date: at(11, 20) }], items: [{ productId: 'p1', productName: 'Bulb', quantity: 12 }] },
    { _id: 's2', customerName: 'ali ', netAmount: 2000, paidAmount: 2500, cashAmount: 2500, paymentStatus: 'Paid', createdAt: at(12, 2), items: [{ productId: 'p2', productName: 'Fan', quantity: 1 }] },
    // "Alina" must not be mixed into Ali
    { _id: 's3', customerName: 'Alina', netAmount: 900, paidAmount: 0, paymentStatus: 'Unpaid', createdAt: at(12, 10), items: [] },
    // registered customer, partly refunded, settled by credit (status Paid but paid < net)
    { _id: 's4', customerId: 'c1', customerName: 'Sara', netAmount: 1500, paidAmount: 1000, paymentStatus: 'Paid', createdAt: at(12, 12),
      items: [{ productId: 'p1', productName: 'Bulb', quantity: 8 }],
      refunds: [{ totalRefundAmount: 500, totalRefundQty: 2, settlementMethod: 'Cash', createdAt: at(12, 13), items: [{ productId: 'p1', productName: 'Bulb', quantity: 2 }] }],
      warrantyClaims: [{ items: [{ productName: 'Bulb', quantity: 1 }] }] },
    { _id: 's5', customerName: '', netAmount: 400, paidAmount: 400, paymentStatus: 'Paid', createdAt: at(12, 14), items: [] },
  ];
  const clients = groupClients(sales);
  const by = Object.fromEntries(clients.map(c => [c.name, c]));
  assert.equal(clients.length, 4);
  assert.equal(by.Ali.invoices.length, 2); assert.equal(by.Ali.contact, '0300');
  assert.equal(by.Ali.invoiced, 5000); assert.equal(by.Ali.paid, 3000, 'cash change not counted: 1000 + min(2500,2000)'); assert.equal(by.Ali.due, 2000);
  assert.equal(by.Alina.invoiced, 900); assert.equal(by.Alina.due, 900);
  assert.equal(by.Sara.registered, true); assert.equal(by.Sara.due, 0, 'Paid status owes nothing'); assert.equal(by.Sara.refunds, 500); assert.equal(by.Sara.refundInvoices, 1);
  assert.ok(by['Walk-in customer']);
  assert.equal(clients[0].name, 'Ali', 'biggest buyer first');
  const pays = paymentsOf(by.Ali.invoices);
  assert.deepEqual(pays.map(p => [p.kind, p.amount]), [['At sale', 500], ['Payment', 500], ['At sale', 2000]]);
  assert.equal(pays.reduce((s, p) => s + p.amount, 0), by.Ali.paid, 'payments add up to paid');
  const months = breakdown(sales);
  assert.deepEqual(months.map(m => [m.key, m.invoices, m.invoiced, m.paid, m.due]), [['2026-12', 4, 4800, 3400, 900], ['2026-11', 1, 3000, 1000, 2000]]);
  assert.deepEqual(breakdown(sales, 'year').map(y => [y.key, y.invoiced]), [['2026', 7800]]);
  const refunds = refundsOf(sales);
  assert.equal(refunds.length, 1); assert.equal(refunds[0].amount, 500); assert.equal(refunds[0].quantity, 2); assert.equal(refunds[0].items, 'Bulb × 2');
  const products = new Map([['p1', { warrantyMonths: 6 }], ['p2', { warrantyMonths: 0 }]]);
  const w1 = warrantyOf(sales[0], products, now); // Nov 5 + 6 months = May 5 2027
  assert.equal(w1.until.getMonth(), 4); assert.equal(w1.until.getFullYear(), 2027); assert.equal(w1.active, true);
  assert.equal(warrantyOf(sales[1], products, now), null, 'no warranty on fan');
  assert.deepEqual(warrantyOf(sales[3], products, now).claims, [{ name: 'Bulb', quantity: 1 }]);
  assert.equal(itemsSummary(sales[3]), 'Bulb × 6 (2 refunded)');
  const seller = sellerSummary(sales, now);
  assert.equal(seller.clients, 4); assert.equal(seller.invoiceCount, 5); assert.equal(seller.invoiced, 7800); assert.equal(seller.month, 4800); assert.equal(seller.due, 2900);
  assert.equal(totalsOf([]).paidShare, 0);
});
