import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { salesSummary, lowStock, topCustomers, topSellers, saleCost, activeProductCount } from '../dashboardStats';

// Hand-checked figures: every expected number below was worked out by hand.
test('dashboards: revenue, refunds, profit and low stock', () => {
  const now = new Date(2026, 11, 15, 16, 0);
  const at = (m, d, h = 11) => new Date(2026, m - 1, d, h).toISOString();
  const item = (qty, price, cost) => ({ quantity: qty, perPiecePrice: price, unitCost: cost, subtotal: qty * price });
  const sales = [
    // today: 10 x 250 (cost 180), invoice discount 100 -> net 2,400; paid 1,000
    { _id: 'a', sellerId: 'u1', customerName: 'Ali', netAmount: 2400, paidAmount: 1000, paymentStatus: 'Partial', createdAt: at(12, 15), items: [item(10, 250, 180)] },
    // today 00:30 local (UTC date may be yesterday) -> still today
    { _id: 'b', sellerId: 'u2', customerName: 'ali ', netAmount: 500, paidAmount: 500, paymentStatus: 'Paid', createdAt: new Date(2026, 11, 15, 0, 30).toISOString(), items: [item(2, 250, 180)] },
    // Dec 3: 8 x 250 sold, 2 refunded on Dec 14 -> net already 1,500; cost 6 x 180 = 1,080
    { _id: 'c', sellerId: 'u1', customerId: 'c9', customerName: 'Sara', netAmount: 1500, paidAmount: 1500, paymentStatus: 'Paid', createdAt: at(12, 3),
      items: [item(8, 250, 180)], refunds: [{ totalRefundAmount: 500, createdAt: at(12, 14), items: [{ quantity: 2, perPiecePrice: 250, unitCost: 180 }] }] },
    // Nov 10 (within "same stretch" of last month): 4,000
    { _id: 'd', sellerId: 'u1', customerName: 'Omar', netAmount: 4000, paidAmount: 0, paymentStatus: 'Unpaid', createdAt: at(11, 10), items: [item(16, 250, 180)] },
    // Nov 20 (after day 15, excluded from last-month-to-date), refund given this month with no item list
    { _id: 'e', sellerId: 'u2', customerName: '', netAmount: 1000, paidAmount: 1000, paymentStatus: 'Paid', createdAt: at(11, 20), items: [item(4, 250, 180)],
      refunds: [{ createdAt: at(12, 1), items: [{ quantity: 1, perPiecePrice: 250 }] }] },
    // Paid status with a stale due (settled by customer credit) -> not outstanding
    { _id: 'f', sellerId: 'u1', customerName: 'Hina', netAmount: 300, paidAmount: 0, paymentStatus: 'Paid', createdAt: at(10, 1), items: [item(1, 300, 200)] },
  ];
  const s = salesSummary(sales, now);
  assert.equal(s.today.revenue, 2900); assert.equal(s.today.orders, 2);
  assert.equal(s.month.revenue, 4400); assert.equal(s.month.orders, 3);
  assert.equal(s.month.refunds, 750, 'refunds dated this month: 500 + 250 (from items)');
  assert.equal(s.today.refunds, 0);
  // month cost = 1800 + 360 + 1080 = 3240 -> profit 1160
  assert.equal(s.month.profit, 1160); assert.equal(s.month.margin, 26.4);
  assert.equal(s.lastMonthToDate.revenue, 4000);
  assert.equal(s.growth, 10);
  assert.equal(s.all.revenue, 9700); assert.equal(s.all.orders, 6); assert.equal(s.all.refunds, 750);
  assert.equal(s.month.averageOrder, 1466.67);
  assert.equal(s.outstanding, 1400 + 4000); assert.equal(s.unpaidInvoices, 2);
  assert.equal(s.last7Days.length, 7); assert.equal(s.last7Days[6].value, 2900); assert.equal(s.last7Total, 2900);
  assert.equal(saleCost({ items: [{ quantity: 1, unitCost: undefined }] }), null);
  assert.equal(salesSummary([{ netAmount: 100, createdAt: at(12, 2), items: [{ quantity: 1 }] }], now).month.profit, null, 'unknown cost -> no profit figure');
  const customers = topCustomers(sales);
  assert.equal(customers[0].name, 'Omar'); assert.equal(customers[0].spent, 4000);
  const ali = customers.find(c => c.name === 'Ali'); assert.equal(ali.invoices, 2); assert.equal(ali.spent, 2900);
  assert.equal(customers.some(c => c.name === ''), false);
  const sellers = topSellers(sales, [{ _id: 'u1', name: 'Bilal' }], now);
  assert.deepEqual(sellers.map(x => [x.name, x.revenue, x.orders]), [['Bilal', 3900, 2], ['Admin', 500, 1]]);
  const products = [
    { name: 'A', status: 'active', totalPieces: 5, piecesPerCarton: 20, cartonQuantity: 9, losePieces: 0 },
    { name: 'B', status: 'trashed', totalPieces: 0, piecesPerCarton: 20 },
    { name: 'C', totalPieces: 30, reorderLevel: 40, piecesPerCarton: 20 },
    { name: 'D', status: 'active', totalPieces: 100, piecesPerCarton: 20 },
  ];
  assert.deepEqual(lowStock(products).map(x => x.product.name), ['A', 'C'], 'backend total wins, trashed excluded, most urgent first');
  assert.equal(activeProductCount(products), 3);
  assert.equal(salesSummary([], now).growth, null);
});
