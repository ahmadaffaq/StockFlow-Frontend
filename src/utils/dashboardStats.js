// Figures for the admin and staff home dashboards. Pure functions so the maths
// can be tested on its own.
//
// How revenue is counted
// - A sale's `netAmount` is what the customer is charged after line and invoice
//   discounts AND after any refunds (the backend lowers it on every refund), so
//   adding up net amounts gives net revenue. Refunds must not be subtracted again.
// - Sales are dated by when they were made; refunds by when they were given.
// - Gross profit = net revenue − cost of goods sold, where cost is the unit cost
//   captured on each item at the time of sale, less the cost of refunded items.

import { localDateKey, localMonthKey, roundMoney, saleDueAmount, saleNetAmount, toNumber } from './money';
import { stockOf } from './productStats';

const dateOf = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
const saleDate = (sale) => dateOf(sale.createdAt ?? sale.date);
const nameKey = (name) => String(name || '').trim().toLowerCase();

export const refundAmount = (refund) => {
  const stated = toNumber(refund?.totalRefundAmount);
  if (stated > 0) return stated;
  return (refund?.items || []).reduce((sum, item) => sum + toNumber(item.perPiecePrice ?? item.price) * toNumber(item.quantity), 0);
};

// Cost of what is still sold on this invoice; null when an item has no cost.
export const saleCost = (sale) => {
  let cost = 0;
  let known = true;
  (sale.items || []).forEach((item) => {
    if (item.unitCost === undefined || item.unitCost === null || item.unitCost === '') known = false;
    cost += toNumber(item.unitCost) * toNumber(item.quantity);
  });
  (sale.refunds || []).forEach((refund) => {
    (refund.items || []).forEach((item) => {
      if (item.unitCost === undefined || item.unitCost === null || item.unitCost === '') known = false;
      cost -= toNumber(item.unitCost) * toNumber(item.quantity);
    });
  });
  return known ? roundMoney(Math.max(0, cost)) : null;
};

const emptyPeriod = () => ({ revenue: 0, orders: 0, cost: 0, costKnown: true, refunds: 0 });

/**
 * @param {Array} sales
 * @param {Date} [now]
 */
export function salesSummary(sales = [], now = new Date()) {
  const todayKey = localDateKey(now);
  const monthKey = localMonthKey(now);
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthKey = localMonthKey(lastMonthDate);
  // Same stretch of last month (1st up to today's day number) for a fair comparison.
  const dayOfMonth = now.getDate();

  const all = emptyPeriod();
  const today = emptyPeriod();
  const month = emptyPeriod();
  const lastMonthToDate = emptyPeriod();
  const byDay = {};
  let outstanding = 0;
  let unpaidInvoices = 0;

  const add = (period, net, cost) => {
    period.revenue += net;
    period.orders += 1;
    if (cost === null) period.costKnown = false;
    else period.cost += cost;
  };

  sales.forEach((sale) => {
    const net = saleNetAmount(sale);
    const cost = saleCost(sale);
    const date = saleDate(sale);
    add(all, net, cost);
    if (date) {
      const day = localDateKey(date);
      const mKey = localMonthKey(date);
      byDay[day] = (byDay[day] || 0) + net;
      if (day === todayKey) add(today, net, cost);
      if (mKey === monthKey) add(month, net, cost);
      if (mKey === lastMonthKey && date.getDate() <= dayOfMonth) add(lastMonthToDate, net, cost);
    }

    (sale.refunds || []).forEach((refund) => {
      const amount = refundAmount(refund);
      all.refunds += amount;
      const refundDate = dateOf(refund.createdAt) || date;
      if (refundDate && localDateKey(refundDate) === todayKey) today.refunds += amount;
      if (refundDate && localMonthKey(refundDate) === monthKey) month.refunds += amount;
    });

    // Fully settled invoices (including ones settled by customer credit) owe nothing.
    const status = String(sale.paymentStatus || '').toLowerCase();
    const due = status === 'paid' ? 0 : saleDueAmount(sale);
    if (due > 0) {
      outstanding += due;
      unpaidInvoices += 1;
    }
  });

  const finish = (period) => {
    const revenue = roundMoney(period.revenue);
    const profit = period.costKnown ? roundMoney(revenue - period.cost) : null;
    return {
      revenue,
      orders: period.orders,
      refunds: roundMoney(period.refunds),
      averageOrder: period.orders ? roundMoney(revenue / period.orders) : 0,
      profit,
      margin: profit !== null && revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : null,
    };
  };

  const last7Days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = localDateKey(day);
    last7Days.push({ key, date: day, value: roundMoney(byDay[key] || 0) });
  }

  const monthSummary = finish(month);
  const previous = finish(lastMonthToDate);
  return {
    all: finish(all),
    today: finish(today),
    month: monthSummary,
    lastMonthToDate: previous,
    growth: previous.revenue > 0 ? Math.round(((monthSummary.revenue - previous.revenue) / previous.revenue) * 1000) / 10 : null,
    last7Days,
    last7Total: roundMoney(last7Days.reduce((sum, day) => sum + day.value, 0)),
    outstanding: roundMoney(outstanding),
    unpaidInvoices,
  };
}

// Active products at or below their low-stock level, most urgent first.
export function lowStock(products = []) {
  const items = products
    .filter((product) => (product.status || 'active') === 'active')
    .map((product) => ({ product, stock: stockOf(product) }))
    .filter(({ stock }) => stock.isLow);
  items.sort((a, b) => (a.stock.total / (a.stock.threshold || 1)) - (b.stock.total / (b.stock.threshold || 1)));
  return items;
}

export const activeProductCount = (products = []) => products.filter((product) => (product.status || 'active') === 'active').length;

// Best customers by what they spent (net), grouped by customer record or name.
export function topCustomers(sales = [], limit = 5) {
  const map = new Map();
  sales.forEach((sale) => {
    const name = String(sale.customerName || sale.customer?.name || '').trim();
    const id = sale.customerId?._id ?? sale.customerId;
    if (!id && !name) return;
    const key = id ? `id:${id}` : `name:${nameKey(name)}`;
    const entry = map.get(key) || { name: name || 'Customer', invoices: 0, spent: 0 };
    if (name && entry.name === entry.name.toLowerCase() && name !== name.toLowerCase()) entry.name = name;
    entry.invoices += 1;
    entry.spent += saleNetAmount(sale);
    map.set(key, entry);
  });
  return [...map.values()]
    .map((entry) => ({ ...entry, spent: roundMoney(entry.spent) }))
    .sort((a, b) => b.spent - a.spent || b.invoices - a.invoices)
    .slice(0, limit);
}

// Revenue this month per seller, best first.
export function topSellers(sales = [], sellers = [], now = new Date(), limit = 5) {
  const monthKey = localMonthKey(now);
  const names = new Map(sellers.map((seller) => [String(seller._id), seller.name || seller.username || seller.email]));
  const map = new Map();
  sales.forEach((sale) => {
    const date = saleDate(sale);
    if (!date || localMonthKey(date) !== monthKey) return;
    const id = String(sale.sellerId?._id ?? sale.sellerId ?? '');
    const entry = map.get(id) || { id, name: names.get(id) || sale.sellerName || 'Admin', orders: 0, revenue: 0 };
    entry.orders += 1;
    entry.revenue += saleNetAmount(sale);
    map.set(id, entry);
  });
  return [...map.values()]
    .map((entry) => ({ ...entry, revenue: roundMoney(entry.revenue) }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit);
}

export const latestSales = (sales = [], limit = 6) => [...sales]
  .sort((a, b) => (saleDate(b)?.getTime() ?? 0) - (saleDate(a)?.getTime() ?? 0))
  .slice(0, limit);
