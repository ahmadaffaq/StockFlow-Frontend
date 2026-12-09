// Shared money and date helpers. Use these instead of ad-hoc arithmetic so every
// screen, report, print and export computes the same figures.

// Coerce API/input values to a finite number (null, '', 'abc' -> 0).
export const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

// Round to 2 decimals (paisa/cents) and remove binary float noise:
// roundMoney(1.15 * 3) === 3.45, roundMoney(100.1 - 33.37) === 66.73.
export const roundMoney = (value) => Math.round((toNumber(value) + Number.EPSILON) * 100) / 100;

// Equality within half a cent, for comparing paid vs net etc.
export const moneyEquals = (a, b) => Math.abs(roundMoney(a) - roundMoney(b)) < 0.005;

// Net amount of a sale. A real 0 (fully discounted/refunded) must stay 0, so use
// `??` rather than `||`, which would fall back to the gross total.
export const saleNetAmount = (sale = {}) => toNumber(sale.netAmount ?? sale.totalAmount ?? 0);

// Amount received on a sale; an explicit paidAmount of 0 means unpaid.
export const salePaidAmount = (sale = {}) => toNumber(sale.paidAmount ?? sale.cashAmount ?? 0);

// Remaining balance on a sale, never negative.
export const saleDueAmount = (sale = {}) => Math.max(0, roundMoney(saleNetAmount(sale) - salePaidAmount(sale)));

// Whole-unit quantity >= 0 (stock is counted in pieces).
export const toQuantity = (value) => Math.max(0, Math.floor(toNumber(value)));

const pad = (value) => String(value).padStart(2, '0');

// YYYY-MM-DD in the user's local timezone. toISOString() is UTC and shifts
// sales made after midnight local time into the previous day.
export const localDateKey = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const localMonthKey = (value = new Date()) => localDateKey(value).slice(0, 7);

// Inclusive local-day bounds for a YYYY-MM-DD filter value, as Date objects.
export const startOfLocalDay = (ymd) => new Date(`${ymd}T00:00:00`);
export const endOfLocalDay = (ymd) => new Date(`${ymd}T23:59:59.999`);
