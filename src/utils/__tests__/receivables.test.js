import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { buildReceivables, summarizeReceivables, daysPastDue } from '../receivables';

// Hand-checked figures: every expected number below was worked out by hand.
test('receivables: balances, aging and risk', () => {
  const now = new Date(2026, 11, 14, 15, 0);
  const d = (y,m,day) => new Date(y, m-1, day, 10).toISOString();
  const customers = [
    { _id: 'c1', name: 'Ali', contact: '0300', currentBalance: 700, totalPurchases: 1500, totalPaid: 800 },
    { _id: 'c2', name: 'Sara', contact: '0311', currentBalance: -50, totalPurchases: 200, totalPaid: 250 },
    { _id: 'c3', name: 'Omar', contact: '0322', currentBalance: 500, totalPurchases: 300, totalPaid: 0 },
    { _id: 'c4', name: 'Zero', contact: '0', currentBalance: 0 },
  ];
  const sales = [
    // Ali: three invoices with dues 300 (100 days old), 400 (45 days), 500 (not due yet) = 1200 due,
    // but balance is 700 -> 500 unapplied ledger credit settles oldest first:
    // 300 gone, 400 -> 200 left (45d), 500 current.
    { _id: 's1', customerId: 'c1', sellerId: 'u1', netAmount: 300, paidAmount: 0, date: d(2026,9,5) },
    { _id: 's2', customerId: { _id: 'c1' }, sellerId: 'u1', netAmount: 600, paidAmount: 200, date: d(2026,10,30) },
    { _id: 's3', customerId: 'c1', sellerId: 'u2', netAmount: 600, paidAmount: 100, date: d(2026,12,1), dueDate: d(2026,12,31) },
    // Omar: linked invoice due 300 (10 days), balance 500 -> 200 opening/other
    { _id: 's4', customerId: 'c3', sellerId: 'u2', netAmount: 300, paidAmount: 0, date: d(2026,12,4) },
    // walk-ins, different case -> same group
    { _id: 's5', customerName: 'Bilal ', customerContact: '0399', sellerId: 'u1', netAmount: 1000, paidAmount: 250, date: d(2026,11,1) },
    { _id: 's6', customerName: 'bilal', sellerId: 'u1', netAmount: 100, paidAmount: 100, date: d(2026,12,10) },
    // sale with Sara's name but not linked: not in Sara's balance
    { _id: 's7', customerName: 'SARA', sellerId: 'u2', netAmount: 80, paidAmount: 0, date: d(2026,12,13) },
  ];
  const rows = buildReceivables({ customers, sales, now });
  const by = Object.fromEntries(rows.map(r => [r.name, r]));
  assert.equal(rows.length, 5);
  const ali = by.Ali;
  assert.equal(ali.balance, 700); assert.equal(ali.receivable, 700);
  assert.deepEqual(ali.aging, { current: 500, d30: 0, d60: 200, d90: 0, d90plus: 0, other: 0 });
  assert.equal(ali.overdue, 200); assert.equal(ali.oldestDays, 45); assert.equal(ali.risk, 'Medium'); assert.equal(ali.status, 'overdue');
  assert.equal(ali.openInvoices.length, 2);
  const sara = by.Sara;
  assert.equal(sara.status, 'advance'); assert.equal(sara.advance, 50); assert.equal(sara.receivable, 0); assert.equal(sara.risk, null);
  assert.deepEqual(sara.unlinkedSaleIds, ['s7']);
  const omar = by.Omar;
  assert.deepEqual(omar.aging, { current: 0, d30: 300, d60: 0, d90: 0, d90plus: 0, other: 200 });
  assert.equal(omar.oldestDays, 10); assert.equal(omar.risk, 'Low');
  const bilal = by['Bilal'];
  assert.ok(bilal && !bilal.registered); assert.equal(bilal.name, 'Bilal'); assert.equal(bilal.invoiceCount, 2);
  assert.equal(bilal.balance, 750); assert.equal(bilal.totalPurchases, 1100); assert.equal(bilal.totalPaid, 350);
  assert.equal(bilal.contact, '0399'); assert.equal(bilal.oldestDays, 43); assert.equal(bilal.aging.d60, 750);
  assert.equal(by.Zero.status, 'clear');
  // seller filter: u2 -> Ali (s3), Omar, Sara (via unlinked s7)
  assert.deepEqual(buildReceivables({ customers, sales, sellerId: 'u2', now }).map(r => r.name).sort(), ['Ali','Omar','Sara']);
  // staff view: only customers with sales
  assert.equal(buildReceivables({ customers, sales, onlyWithSales: true, now }).some(r => r.name === 'Zero'), false);
  const s = summarizeReceivables(rows);
  assert.equal(s.receivable, 700 + 500 + 750); assert.equal(s.advances, 50);
  assert.equal(s.outstanding, 3); assert.equal(s.overdueCustomers, 3);
  assert.equal(s.overdue, 200 + 300 + 750); assert.equal(s.aging.other, 200); assert.equal(s.aging.current, 500);
  assert.equal(s.average, 650);
  assert.equal(Object.values(s.aging).reduce((a,b)=>a+b,0), s.receivable, 'buckets add up to the receivable');
  assert.equal(daysPastDue({ date: d(2026,12,14) }, now), 0);
  assert.equal(daysPastDue({ date: 'garbage' }, now), null);
  // no crash on empty
  assert.deepEqual(summarizeReceivables([]).receivable, 0);
});
