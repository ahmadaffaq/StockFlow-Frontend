// Customer receivables: balances, aging and risk for the Ledger List and
// Outstanding Balances pages. Pure functions (no React, no API) so the maths
// can be tested on its own.
//
// Where the numbers come from
// - A registered customer's balance is `currentBalance` on the customer record.
//   The backend keeps it in step with every invoice linked to the customer
//   (sale, payments taken on the invoice, edits, refunds, write-offs) and with
//   payments recorded straight on the ledger.
// - A walk-in customer (sales with a name but no customer record) has no ledger,
//   so the balance is the sum of what is still due on those invoices.
//
// Aging
// The balance is spread over the customer's open invoices, using each invoice's
// own due amount. If the customer paid more on the ledger than the invoices show
// (an unapplied payment), that credit settles the OLDEST invoices first. If the
// balance is higher than the open invoices (an opening balance or adjustment),
// the rest is shown as "Opening / other" because it has no invoice date.

import { roundMoney, toNumber, saleNetAmount, saleDueAmount, salePaidAmount } from './money';

const DAY_MS = 24 * 60 * 60 * 1000;

export const AGING_BUCKETS = [
  { key: 'current', label: 'Not yet due', short: 'Current' },
  { key: 'd30', label: '1–30 days', short: '1–30' },
  { key: 'd60', label: '31–60 days', short: '31–60' },
  { key: 'd90', label: '61–90 days', short: '61–90' },
  { key: 'd90plus', label: 'Over 90 days', short: '90+' },
  { key: 'other', label: 'Opening / other', short: 'Other' },
];

const emptyAging = () => ({ current: 0, d30: 0, d60: 0, d90: 0, d90plus: 0, other: 0 });

export const bucketForDays = (days) => {
  if (days === null || days === undefined) return 'other';
  if (days <= 0) return 'current';
  if (days <= 30) return 'd30';
  if (days <= 60) return 'd60';
  if (days <= 90) return 'd90';
  return 'd90plus';
};

const idOf = (value) => {
  const id = value?._id ?? value;
  return id === undefined || id === null || id === '' ? '' : String(id);
};

const nameKey = (name) => String(name || '').trim().toLowerCase();

const saleDate = (sale) => {
  const date = new Date(sale.date ?? sale.createdAt);
  return Number.isNaN(date.getTime()) ? null : date;
};

// The day an invoice falls due: its due date for credit sales, otherwise the
// invoice date (the money was due at the counter).
const dueReference = (sale) => {
  const date = new Date(sale.dueDate ?? sale.date ?? sale.createdAt);
  return Number.isNaN(date.getTime()) ? null : date;
};

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

// Whole days past the due day (0 = due today or later, i.e. not overdue).
export const daysPastDue = (sale, now = new Date()) => {
  const reference = dueReference(sale);
  if (!reference) return null;
  return Math.max(0, Math.round((startOfDay(now) - startOfDay(reference)) / DAY_MS));
};

// Spreads `balance` over `invoices` (each { sale, due }) and returns the aging
// buckets plus the open invoices with the amount still owed on each.
export const allocateBalance = (balance, invoices, now = new Date()) => {
  const aging = emptyAging();
  const target = roundMoney(Math.max(0, balance));
  if (target <= 0) return { aging, open: [] };

  const sorted = invoices
    .filter((invoice) => invoice.due > 0)
    .map((invoice) => ({ ...invoice, days: daysPastDue(invoice.sale, now), ref: dueReference(invoice.sale) }))
    .sort((a, b) => (a.ref?.getTime() ?? 0) - (b.ref?.getTime() ?? 0)); // oldest first

  const totalDue = roundMoney(sorted.reduce((sum, invoice) => sum + invoice.due, 0));
  // Unapplied credit (ledger payments not shown on invoices) settles oldest first.
  let credit = roundMoney(Math.max(0, totalDue - target));
  const open = [];
  for (const invoice of sorted) {
    const applied = Math.min(credit, invoice.due);
    credit = roundMoney(credit - applied);
    const owed = roundMoney(invoice.due - applied);
    if (owed <= 0) continue;
    open.push({ sale: invoice.sale, owed, days: invoice.days, dueDate: invoice.ref });
    const bucket = bucketForDays(invoice.days);
    aging[bucket] = roundMoney(aging[bucket] + owed);
  }
  // Balance not explained by any open invoice.
  const explained = roundMoney(open.reduce((sum, invoice) => sum + invoice.owed, 0));
  if (target - explained >= 0.01) aging.other = roundMoney(aging.other + target - explained);
  return { aging, open };
};

export const overdueAmount = (aging) => roundMoney(aging.d30 + aging.d60 + aging.d90 + aging.d90plus);

export const riskOf = (row) => {
  if (row.receivable <= 0) return null;
  if (row.oldestDays !== null && row.oldestDays > 90) return 'High';
  if (row.oldestDays !== null && row.oldestDays > 30) return 'Medium';
  if (row.overdue > 0) return 'Low';
  if (row.aging.other > 0 && row.aging.other >= row.receivable) return 'Review';
  return 'Low';
};

export const statusOf = (row) => {
  if (row.balance <= -0.005) return 'advance';
  if (row.balance < 0.005) return 'clear';
  return row.overdue > 0 ? 'overdue' : 'due';
};

/**
 * Builds one row per customer.
 * @param {object} input
 * @param {Array} input.customers  registered customers (GET /customers)
 * @param {Array} input.sales      sales visible to the user (GET /sales)
 * @param {string} [input.sellerId] limit to customers who bought from this seller ('all' = no limit)
 * @param {boolean} [input.onlyWithSales] keep only customers that have sales in `sales` (staff view)
 * @param {Date} [input.now]
 */
export function buildReceivables({ customers = [], sales = [], sellerId = 'all', onlyWithSales = false, now = new Date() }) {
  const registered = new Map();
  const registeredByName = new Map();
  customers.forEach((customer) => {
    const id = idOf(customer._id);
    if (!id) return;
    registered.set(id, customer);
    const key = nameKey(customer.name);
    if (key && !registeredByName.has(key)) registeredByName.set(key, id);
  });

  const groups = new Map();
  const groupFor = (key, seed) => {
    if (!groups.has(key)) groups.set(key, { key, linked: [], unlinked: [], sellers: new Set(), ...seed });
    return groups.get(key);
  };

  registered.forEach((customer, id) => groupFor(id, { registered: true, customer }));

  sales.forEach((sale) => {
    const customerId = idOf(sale.customerId);
    const name = String(sale.customerName || sale.customer?.name || '').trim() || 'Walk-in customer';
    const seller = idOf(sale.sellerId);
    let group;
    if (customerId && registered.has(customerId)) {
      group = groupFor(customerId);
      group.linked.push(sale);
    } else if (registeredByName.has(nameKey(name))) {
      // Same name as a registered customer but never linked to it: not part of
      // that customer's ledger balance.
      group = groupFor(registeredByName.get(nameKey(name)));
      group.unlinked.push(sale);
    } else {
      group = groupFor(`walkin:${nameKey(name)}`, { registered: false, name, contact: '' });
      group.unlinked.push(sale);
      // Show the best-written spelling ("Bilal" rather than "bilal").
      if (group.name === group.name.toLowerCase() && name !== name.toLowerCase()) group.name = name;
      if (!group.contact) group.contact = String(sale.customerContact || sale.customerPhone || sale.customer?.phone || '').trim();
    }
    if (seller) group.sellers.add(seller);
  });

  const rows = [];
  groups.forEach((group) => {
    const allSales = [...group.linked, ...group.unlinked];
    if (onlyWithSales && allSales.length === 0) return;
    if (sellerId && sellerId !== 'all' && !group.sellers.has(String(sellerId))) return;

    const dueOf = (sale) => saleDueAmount(sale);
    let balance;
    let totalPurchases;
    let totalPaid;
    let invoices;
    if (group.registered) {
      const customer = group.customer;
      balance = roundMoney(toNumber(customer.currentBalance ?? customer.remainingBalance ?? customer.previousDue));
      totalPurchases = roundMoney(toNumber(customer.totalPurchases));
      totalPaid = roundMoney(toNumber(customer.totalPaid));
      // Linked invoices explain the balance first; same-name unlinked invoices
      // can explain the rest (older customers registered from walk-in sales).
      const linkedInvoices = group.linked.map((sale) => ({ sale, due: dueOf(sale) }));
      const linkedDue = linkedInvoices.reduce((sum, invoice) => sum + invoice.due, 0);
      invoices = balance > linkedDue + 0.005
        ? [...linkedInvoices, ...group.unlinked.map((sale) => ({ sale, due: dueOf(sale) }))]
        : linkedInvoices;
    } else {
      totalPurchases = roundMoney(allSales.reduce((sum, sale) => sum + saleNetAmount(sale), 0));
      totalPaid = roundMoney(allSales.reduce((sum, sale) => sum + Math.min(salePaidAmount(sale), saleNetAmount(sale)), 0));
      balance = roundMoney(allSales.reduce((sum, sale) => sum + dueOf(sale), 0));
      invoices = allSales.map((sale) => ({ sale, due: dueOf(sale) }));
    }

    const { aging, open } = allocateBalance(balance, invoices, now);
    const datedOpen = open.filter((invoice) => invoice.days !== null);
    const oldestDays = datedOpen.length ? Math.max(...datedOpen.map((invoice) => invoice.days)) : null;
    const lastSale = allSales.reduce((latest, sale) => {
      const date = saleDate(sale);
      return date && (!latest || date > latest) ? date : latest;
    }, null);

    const row = {
      _id: group.registered ? idOf(group.customer._id) : group.key,
      name: group.registered ? (group.customer.name || 'Unnamed customer') : group.name,
      contact: group.registered ? (group.customer.contact || '') : group.contact,
      registered: Boolean(group.registered),
      totalPurchases,
      totalPaid,
      balance,
      receivable: Math.max(0, balance),
      advance: Math.max(0, roundMoney(-balance)),
      invoiceCount: allSales.length,
      openInvoices: open,
      unlinkedSaleIds: group.unlinked.map((sale) => idOf(sale._id)).filter(Boolean),
      lastSaleDate: lastSale,
      oldestDays,
      aging,
      overdue: overdueAmount(aging),
    };
    row.status = statusOf(row);
    row.risk = riskOf(row);
    rows.push(row);
  });
  return rows;
}

export function summarizeReceivables(rows) {
  const aging = emptyAging();
  let receivable = 0;
  let advances = 0;
  let outstanding = 0;
  let overdueCustomers = 0;
  rows.forEach((row) => {
    receivable += row.receivable;
    advances += row.advance;
    if (row.receivable > 0) outstanding += 1;
    if (row.overdue > 0) overdueCustomers += 1;
    Object.keys(aging).forEach((key) => { aging[key] += row.aging[key]; });
  });
  Object.keys(aging).forEach((key) => { aging[key] = roundMoney(aging[key]); });
  return {
    customers: rows.length,
    receivable: roundMoney(receivable),
    advances: roundMoney(advances),
    outstanding,
    overdueCustomers,
    overdue: overdueAmount(aging),
    aging,
    average: outstanding ? roundMoney(receivable / outstanding) : 0,
  };
}

// True for ids of saved records (UUIDs; also old 24-character ids), false for
// walk-in keys such as "walkin:ali".
export const isRecordId = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || ''))
  || /^[0-9a-f]{24}$/i.test(String(value || ''));

// ---------------------------------------------------------------------------
// Customer statement
// ---------------------------------------------------------------------------

const ENTRY_TYPES = {
  Sale: 'Invoice',
  Payment: 'Payment',
  Refund: 'Refund',
  Adjustment: 'Adjustment',
  'Bad Debt Write-Off': 'Write-off',
  'Opening Balance': 'Opening balance',
};

const entryDate = (entry) => {
  const date = new Date(entry.transactionDate ?? entry.date ?? entry.createdAt);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const invoiceLabel = (sale) => (sale
  ? `#${sale.invoiceNumber || String(sale._id).slice(-6).toUpperCase()}`
  : '');

// Statement lines for a walk-in customer, built from their invoices: the
// invoice total as a debit and what was paid on it as a credit.
export function walkInEntries(sales) {
  const entries = [];
  sales.forEach((sale) => {
    const net = saleNetAmount(sale);
    const paid = Math.min(salePaidAmount(sale), net);
    const date = sale.date ?? sale.createdAt;
    entries.push({ transactionDate: date, transactionType: 'Sale', debit: net, credit: 0, referenceId: sale._id, referenceModel: 'Sale', description: 'Sale' });
    if (paid > 0) {
      entries.push({ transactionDate: date, transactionType: 'Payment', debit: 0, credit: paid, referenceId: sale._id, referenceModel: 'Sale', description: 'Paid at time of sale' });
    }
  });
  return entries;
}

/**
 * Builds a statement for a period.
 * @param {object} input
 * @param {Array}  input.entries  ledger lines ({ transactionDate, transactionType, debit, credit, referenceId, description })
 * @param {number} [input.balance] the customer's current balance (registered customers). When given, the
 *        opening balance is whatever the ledger lines do not explain (e.g. a balance entered when the
 *        customer was created), so the statement always ends on the real balance.
 * @param {Array}  [input.sales]   used to show invoice numbers for lines that refer to a sale
 * @param {Date}   [input.from]    start of the period (inclusive), null = from the beginning
 * @param {Date}   [input.to]      end of the period (inclusive), null = up to now
 */
export function buildStatement({ entries = [], balance, sales = [], from = null, to = null }) {
  const saleById = new Map(sales.map((sale) => [idOf(sale._id), sale]));
  const ordered = entries
    .map((entry, index) => ({ entry, index, date: entryDate(entry) }))
    .sort((a, b) => ((a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0)) || (a.index - b.index));

  const movement = roundMoney(ordered.reduce((sum, { entry }) => sum + toNumber(entry.debit) - toNumber(entry.credit), 0));
  const startingBalance = balance === undefined || balance === null ? 0 : roundMoney(toNumber(balance) - movement);

  let running = startingBalance;
  let opening = startingBalance;
  let debit = 0;
  let credit = 0;
  const lines = [];
  ordered.forEach(({ entry, date }) => {
    const lineDebit = roundMoney(toNumber(entry.debit));
    const lineCredit = roundMoney(toNumber(entry.credit));
    running = roundMoney(running + lineDebit - lineCredit);
    if (from && date && date < from) {
      opening = running;
      return;
    }
    if (to && date && date > to) return;
    debit = roundMoney(debit + lineDebit);
    credit = roundMoney(credit + lineCredit);
    const sale = entry.referenceModel === 'Sale' || !entry.referenceModel ? saleById.get(idOf(entry.referenceId)) : null;
    lines.push({
      date,
      type: ENTRY_TYPES[entry.transactionType] || entry.transactionType || 'Entry',
      rawType: entry.transactionType,
      description: entry.description || '',
      reference: sale ? invoiceLabel(sale) : '',
      saleId: sale ? idOf(sale._id) : '',
      debit: lineDebit,
      credit: lineCredit,
      balance: running,
    });
  });

  return {
    opening,
    debit,
    credit,
    closing: roundMoney(opening + debit - credit),
    lines,
  };
}
