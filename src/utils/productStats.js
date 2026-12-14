// Product profile figures: stock, pricing, sales performance and purchases.
// Pure functions so the page and tests compute every number the same way.
import { localMonthKey, roundMoney, toNumber } from './money';

const DEFAULT_LOW_STOCK_PIECES = 10;

// Stock in pieces: the backend's totalPieces is authoritative (it includes
// warranty adjustments); cartons x pieces + loose is only a fallback.
export function stockOf(product) {
  const piecesPerCarton = toNumber(product.piecesPerCarton);
  const derived = toNumber(product.cartonQuantity) * piecesPerCarton + toNumber(product.losePieces);
  const stored = product.totalPieces;
  const total = stored !== null && stored !== undefined && stored !== '' && Number.isFinite(Number(stored)) ? Number(stored) : derived;
  const reorderLevel = toNumber(product.reorderLevel);
  // Low: at/below the reorder level if set; otherwise under one carton (or <= 10 pcs without cartons).
  const threshold = reorderLevel > 0 ? reorderLevel : piecesPerCarton > 0 ? piecesPerCarton : DEFAULT_LOW_STOCK_PIECES;
  const isLow = reorderLevel > 0 ? total <= reorderLevel : piecesPerCarton > 0 ? total < piecesPerCarton : total <= DEFAULT_LOW_STOCK_PIECES;
  return {
    total,
    piecesPerCarton,
    cartons: piecesPerCarton > 0 ? Math.floor(total / piecesPerCarton) : 0,
    loose: piecesPerCarton > 0 ? total % piecesPerCarton : total,
    reorderLevel,
    threshold,
    isLow,
    isOut: total <= 0,
    // "Watch" when stock is above the threshold but within 1.5x of it.
    isWatch: !isLow && total <= threshold * 1.5,
  };
}

export function pricingOf(product, stock) {
  const cost = toNumber(product.costPerPiece);
  const price = toNumber(product.sellingPerPiece);
  const profit = roundMoney(price - cost);
  return {
    cost,
    price,
    profit,
    margin: price > 0 ? (profit / price) * 100 : null, // profit as % of selling price
    markup: cost > 0 ? (profit / cost) * 100 : null, // profit as % of cost
    costPerCarton: roundMoney(cost * stock.piecesPerCarton),
    pricePerCarton: roundMoney(price * stock.piecesPerCarton),
    stockAtCost: roundMoney(cost * Math.max(stock.total, 0)),
    stockAtPrice: roundMoney(price * Math.max(stock.total, 0)),
    potentialProfit: roundMoney(profit * Math.max(stock.total, 0)),
  };
}

const idOf = (value) => String(value?._id ?? value ?? '');

// Does a sale/refund/warranty line belong to this product? By id when the line
// has one, otherwise by SKU.
const lineMatcher = (productId, sku) => (item) => {
  const id = idOf(item?.productId);
  if (id) return id === String(productId);
  return Boolean(sku) && String(item?.SKU || '').trim() === String(sku).trim();
};

// What a sale line really earned: its subtotal (after the line discount) minus
// its share of any invoice-level discount.
export function lineNet(sale, item) {
  const lines = Array.isArray(sale.items) ? sale.items : [];
  const lineSubtotal = (line) => (Number.isFinite(Number(line.subtotal))
    ? Number(line.subtotal)
    : toNumber(line.perPiecePrice) * toNumber(line.quantity) - toNumber(line.discount));
  const gross = lines.reduce((sum, line) => sum + lineSubtotal(line), 0);
  const invoiceDiscount = toNumber(sale.discountAmount);
  const own = lineSubtotal(item);
  const share = gross > 0 ? (invoiceDiscount * own) / gross : 0;
  return Math.max(0, own - share);
}

export function salesStatsOf(sales, product, productId, now = new Date()) {
  const matches = lineMatcher(productId, product.SKU);
  const thisMonth = localMonthKey(now);
  const prevMonth = localMonthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const months = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    return { key: localMonthKey(date), label: date.toLocaleString(undefined, { month: 'short' }), revenue: 0, purchases: 0 };
  });
  const monthMap = Object.fromEntries(months.map((month) => [month.key, month]));
  const customers = {};
  const recent = [];
  const refunds = [];
  const warranty = [];
  let unitsSold = 0;
  let grossRevenue = 0;
  let refundedUnits = 0;
  let refundedAmount = 0;
  let warrantyUnits = 0;
  let thisMonthRevenue = 0;
  let prevMonthRevenue = 0;

  sales.forEach((sale) => {
    const lines = (Array.isArray(sale.items) ? sale.items : []).filter(matches);
    if (!lines.length) return;
    const createdKey = localMonthKey(sale.createdAt);
    // Unit price actually charged for this product in this sale (after discounts).
    let qty = 0;
    let net = 0;
    lines.forEach((line) => { qty += toNumber(line.quantity); net += lineNet(sale, line); });
    const unitNet = qty > 0 ? net / qty : 0;
    unitsSold += qty;
    grossRevenue += net;
    if (createdKey === thisMonth) thisMonthRevenue += net;
    if (createdKey === prevMonth) prevMonthRevenue += net;
    if (monthMap[createdKey]) monthMap[createdKey].revenue += net;

    const customer = (sale.customerName || '').trim() || 'Walk-in customer';
    customers[customer] = customers[customer] || { name: customer, quantity: 0, revenue: 0, orders: 0 };
    customers[customer].quantity += qty;
    customers[customer].revenue += net;
    customers[customer].orders += 1;

    let saleRefundQty = 0;
    let saleRefundAmount = 0;
    (Array.isArray(sale.refunds) ? sale.refunds : []).forEach((refund) => {
      const refundQty = (Array.isArray(refund.items) ? refund.items : []).filter(matches).reduce((sum, item) => sum + toNumber(item.quantity), 0);
      if (!refundQty) return;
      const amount = refundQty * unitNet;
      const refundKey = localMonthKey(refund.createdAt || sale.createdAt);
      saleRefundQty += refundQty;
      saleRefundAmount += amount;
      if (refundKey === thisMonth) thisMonthRevenue -= amount;
      if (refundKey === prevMonth) prevMonthRevenue -= amount;
      if (monthMap[refundKey]) monthMap[refundKey].revenue -= amount;
      refunds.push({ saleId: sale._id, invoice: sale.invoiceNumber || idOf(sale._id).slice(-6), qty: refundQty, amount, date: refund.createdAt || sale.createdAt, reason: refund.reason || '' });
    });
    refundedUnits += saleRefundQty;
    refundedAmount += saleRefundAmount;
    customers[customer].quantity -= saleRefundQty;
    customers[customer].revenue -= saleRefundAmount;

    (Array.isArray(sale.warrantyClaims) ? sale.warrantyClaims : []).forEach((claim) => {
      const claimQty = (Array.isArray(claim.items) ? claim.items : []).filter(matches).reduce((sum, item) => sum + toNumber(item.quantity), 0);
      if (!claimQty) return;
      warrantyUnits += claimQty;
      warranty.push({ saleId: sale._id, invoice: sale.invoiceNumber || idOf(sale._id).slice(-6), qty: claimQty, date: claim.createdAt || sale.createdAt, reason: claim.reason || '' });
    });

    recent.push({ id: sale._id, invoice: sale.invoiceNumber || idOf(sale._id).slice(-6), date: sale.createdAt, customer, qty, amount: net, refundedQty: saleRefundQty });
  });

  const netUnits = unitsSold - refundedUnits;
  const netRevenue = roundMoney(grossRevenue - refundedAmount);
  thisMonthRevenue = roundMoney(thisMonthRevenue);
  prevMonthRevenue = roundMoney(prevMonthRevenue);
  const byDate = (a, b) => new Date(b.date) - new Date(a.date);
  return {
    unitsSold,
    netUnits,
    grossRevenue: roundMoney(grossRevenue),
    netRevenue,
    refundedUnits,
    refundedAmount: roundMoney(refundedAmount),
    warrantyUnits,
    averagePrice: netUnits > 0 ? roundMoney(netRevenue / netUnits) : null,
    refundRate: unitsSold > 0 ? (refundedUnits / unitsSold) * 100 : 0,
    warrantyRate: unitsSold > 0 ? (warrantyUnits / unitsSold) * 100 : 0,
    thisMonthRevenue,
    prevMonthRevenue,
    growth: prevMonthRevenue > 0 ? ((thisMonthRevenue - prevMonthRevenue) / prevMonthRevenue) * 100 : null,
    months,

    topCustomers: Object.values(customers).map((c) => ({ ...c, revenue: roundMoney(c.revenue) })).filter((c) => c.quantity > 0 || c.revenue > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    recent: recent.sort(byDate),
    refunds: refunds.sort(byDate),
    warranty: warranty.sort(byDate),
  };
}

// Net sales and purchases per month for the chart (last 6 months).
export function chartMonthsOf(stats, purchases) {
  return stats.months.map((month) => ({
    ...month,
    purchases: roundMoney(purchases.filter((row) => localMonthKey(row.date) === month.key).reduce((sum, row) => sum + row.amount, 0)),
    revenue: roundMoney(month.revenue),
  }));
}

// Purchase-order lines for this product (by product id, else by SKU), with the
// line amount (unitPrice holds the line total; quantity x per-piece is the fallback).
export function purchasesOf(purchaseOrders, product, productId) {
  const sku = String(product.SKU || '').trim();
  const rows = [];
  purchaseOrders.forEach((po) => {
    if (po.orderStatus === 'Cancelled') return;
    (Array.isArray(po.items) ? po.items : []).forEach((item) => {
      const id = idOf(item.productId);
      const isThis = id ? id === String(productId) : Boolean(sku) && String(item.itemCode || '').trim() === sku;
      if (!isThis) return;
      const qty = toNumber(item.quantityOrdered ?? item.quantity);
      const lineAmount = Number(item.unitPrice);
      const amount = Number.isFinite(lineAmount) && lineAmount > 0 ? lineAmount : qty * toNumber(item.perPiecePrice);
      rows.push({ id: po._id || po.poNumber, poNumber: po.poNumber, date: po.poDate || po.createdAt, status: po.orderStatus || 'Pending', vendor: po.vendorName || po.vendor?.vendorName || '', qty, amount });
    });
  });
  return rows.sort((a, b) => new Date(b.date) - new Date(a.date));
}
