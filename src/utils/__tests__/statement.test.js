import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { buildStatement, walkInEntries } from '../receivables';

// Hand-checked figures: every expected number below was worked out by hand.
test('customer statement: opening, running and closing balance', () => {
  const d = (m, day) => new Date(2026, m - 1, day, 12).toISOString();
  const sales = [{ _id: 's1', invoiceNumber: 'INV-1' }, { _id: 'abcdef123456' }];
  // Customer registered with 12,000 already owed (no ledger line for it).
  const entries = [
    { transactionDate: d(11, 20), transactionType: 'Payment', debit: 0, credit: 2000, referenceId: 's1', referenceModel: 'Sale' },
    { transactionDate: d(10, 1), transactionType: 'Sale', debit: 5000, credit: 0, referenceId: 's1', referenceModel: 'Sale' },
    { transactionDate: d(12, 5), transactionType: 'Refund', debit: 300, credit: 300, referenceId: 'abcdef123456', referenceModel: 'Sale' },  // cash refund: both sides
    { transactionDate: d(12, 10), transactionType: 'Bad Debt Write-Off', debit: 0, credit: 1000, referenceId: 'c1', referenceModel: 'Customer' },
  ];
  // Current balance = 12,000 opening + 5,000 - 2,000 + 0 - 1,000 = 14,000
  const all = buildStatement({ entries, balance: 14000, sales });
  assert.equal(all.opening, 12000);
  assert.equal(all.debit, 5300); assert.equal(all.credit, 3300); assert.equal(all.closing, 14000);
  assert.deepEqual(all.lines.map(l => l.balance), [17000, 15000, 15000, 14000], 'sorted oldest first with running balance');
  assert.deepEqual(all.lines.map(l => l.type), ['Invoice', 'Payment', 'Refund', 'Write-off']);
  assert.equal(all.lines[0].reference, '#INV-1'); assert.equal(all.lines[2].reference, '#123456');
  assert.equal(all.lines[3].reference, '', 'write-off does not point to a sale');
  // Period: December only -> opening is the balance on 30 Nov
  const dec = buildStatement({ entries, balance: 14000, sales, from: new Date(2026, 11, 1), to: new Date(2026, 11, 31, 23, 59) });
  assert.equal(dec.opening, 15000); assert.equal(dec.lines.length, 2); assert.equal(dec.closing, 14000);
  // Period up to end of October -> closing is balance then
  const oct = buildStatement({ entries, balance: 14000, sales, to: new Date(2026, 9, 31, 23, 59) });
  assert.equal(oct.closing, 17000); assert.equal(oct.lines.length, 1);
  // Walk-in: from invoices, no stored balance
  const walk = buildStatement({ entries: walkInEntries([
    { _id: 'w1', netAmount: 3000, paidAmount: 1500, createdAt: d(11, 9) },
    { _id: 'w2', netAmount: 1000, paidAmount: 1200, createdAt: d(12, 12) }, // overpaid at counter (change) -> capped
  ]), sales: [] });
  assert.equal(walk.opening, 0); assert.equal(walk.debit, 4000); assert.equal(walk.credit, 2500); assert.equal(walk.closing, 1500);
  // Empty ledger, registered customer with a balance -> all opening
  const empty = buildStatement({ entries: [], balance: 7000 });
  assert.equal(empty.opening, 7000); assert.equal(empty.closing, 7000); assert.equal(empty.lines.length, 0);
});
