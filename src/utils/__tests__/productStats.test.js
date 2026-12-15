import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { stockOf, pricingOf, salesStatsOf, purchasesOf, chartMonthsOf } from '../productStats';


// Hand-checked figures: every expected number below was worked out by hand.
test('product profile: stock, pricing and sales maths', () => {
  const PID = 'p1';
  const now = new Date();
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 2, 12).toISOString();
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15, 12).toISOString();
  const product = { _id: PID, SKU: 'LED-12W', piecesPerCarton: 10, cartonQuantity: 5, losePieces: 3, totalPieces: 50, costPerPiece: 100, sellingPerPiece: 150 };

  const sales = [
    { _id: 'A', createdAt: thisMonth, customerName: 'Ali', discountAmount: 100,
      items: [{ productId: PID, quantity: 4, perPiecePrice: 150, subtotal: 600 }, { productId: 'other', quantity: 1, perPiecePrice: 400, subtotal: 400 }],
      refunds: [{ createdAt: thisMonth, items: [{ productId: PID, quantity: 1, perPiecePrice: 150 }] }] },
    { _id: 'B', createdAt: lastMonth, customerName: 'Sara', items: [{ productId: { _id: PID }, quantity: 2, perPiecePrice: 150, subtotal: 300 }] },
    { _id: 'C', createdAt: thisMonth, customerName: 'Other', items: [{ productId: 'other', quantity: 9, subtotal: 900 }], refunds: [{ createdAt: thisMonth }] }, // refund with no items must not crash
    { _id: 'D', createdAt: thisMonth, customerName: '', items: [{ SKU: 'LED-12W', quantity: 1, perPiecePrice: 150, subtotal: 150 }], warrantyClaims: [{ createdAt: thisMonth, items: [{ SKU: 'LED-12W', quantity: 1 }] }] }, // matched by SKU
  ];

  const stock = stockOf(product);
  assert.equal(stock.total, 50, 'backend totalPieces wins over cartons x pcs + loose (53)');
  assert.deepEqual([stock.cartons, stock.loose], [5, 0]);
  assert.equal(stock.isLow, false);
  assert.equal(stockOf({ ...product, totalPieces: 0 }).total, 0, 'a real 0 is kept');
  assert.equal(stockOf({ ...product, totalPieces: null }).total, 53, 'falls back when backend has no total');
  assert.equal(stockOf({ ...product, totalPieces: 8 }).isLow, true, 'under one carton is low');

  const pricing = pricingOf(product, stock);
  assert.equal(pricing.profit, 50);
  assert.equal(pricing.margin.toFixed(1), '33.3');
  assert.equal(pricing.markup, 50);
  assert.equal(pricing.costPerCarton, 1000);
  assert.equal(pricing.stockAtCost, 5000);
  assert.equal(pricing.potentialProfit, 2500);

  const stats = salesStatsOf(sales, product, PID, now);
  assert.equal(stats.unitsSold, 4 + 2 + 1, 'units sold across A, B (object id) and D (SKU)');
  assert.equal(stats.refundedUnits, 1);
  assert.equal(stats.netUnits, 6);
  assert.equal(stats.grossRevenue, 540 + 300 + 150, 'A gets its share of the invoice discount: 600 - 60');
  assert.equal(stats.refundedAmount, 135, 'refund valued at the discounted unit price, not 150');
  assert.equal(stats.netRevenue, 855);
  assert.equal(stats.thisMonthRevenue, 540 - 135 + 150);
  assert.equal(stats.prevMonthRevenue, 300);
  assert.equal(stats.growth.toFixed(1), '85.0');
  assert.equal(stats.averagePrice, 142.5);
  assert.equal(stats.warrantyUnits, 1);
  assert.equal(stats.recent.length, 3, 'sale C (other product only) excluded');
  assert.equal(stats.recent.find(s => s.id === 'A').amount, 540, 'recent sale shows this product\'s amount, not the invoice total');
  assert.deepEqual(stats.topCustomers.map(c => [c.name, c.quantity, c.revenue]), [['Walk-in customer', 1, 150], ['Ali', 3, 405], ['Sara', 2, 300]].sort((a, b) => b[2] - a[2]));

  const pos = [
    { _id: 'po1', poNumber: 'PO-1', poDate: thisMonth, orderStatus: 'Received', items: [{ itemCode: 'LED-12W', quantityOrdered: 20, perPiecePrice: 100, unitPrice: 2000 }, { itemCode: 'X', quantityOrdered: 5, unitPrice: 500 }] },
    { _id: 'po2', poNumber: 'PO-2', poDate: thisMonth, orderStatus: 'Cancelled', items: [{ itemCode: 'LED-12W', quantityOrdered: 99, unitPrice: 9900 }] },
  ];
  const purchases = purchasesOf(pos, product, PID);
  assert.equal(purchases.length, 1, 'cancelled PO excluded');
  assert.equal(purchases[0].amount, 2000);
  const chart = chartMonthsOf(stats, purchases);
  const chartAgain = chartMonthsOf(stats, purchases);
  assert.equal(chart.at(-1).purchases, 2000);
  assert.equal(chartAgain.at(-1).purchases, 2000, 'recomputing does not double-count purchases');
  assert.equal(chart.at(-1).revenue, 555);
});
