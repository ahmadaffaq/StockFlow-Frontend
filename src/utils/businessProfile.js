// Tenant business details for printed documents (invoices, refunds, statements,
// purchase orders). App.jsx caches GET /business/profile per tenant after login;
// BusinessProfile.jsx refreshes the cache on save. Never hardcode a business here:
// every tenant must see only its own name, contact details and currency.
import store from '../redux/store';

const profileCacheKey = (tenantId) => `stockflow:business-profile:${tenantId}`;

export const getCurrentTenantId = (source = {}) => {
  const user = store.getState()?.auth?.user || {};
  return source.tenantId || source.businessId || user.tenantId || user.businessId || user.organizationId || '';
};

export const getCachedBusinessProfile = (source = {}) => {
  const tenantId = getCurrentTenantId(source);
  if (!tenantId) return {};
  try {
    const cached = JSON.parse(localStorage.getItem(profileCacheKey(tenantId)) || '{}');
    return cached.profile || cached.businessProfile || cached.business || cached || {};
  } catch {
    return {};
  }
};

// Store the tenant's profile and tell the app it changed, so every screen
// re-renders with the new name/currency (App.jsx listens for this event).
export const BUSINESS_PROFILE_EVENT = 'stockflow:business-profile-changed';
export const saveBusinessProfileCache = (tenantId, profile) => {
  if (!tenantId) return;
  try { localStorage.setItem(profileCacheKey(tenantId), JSON.stringify({ profile })); } catch { /* storage may be unavailable */ }
  try { window.dispatchEvent(new CustomEvent(BUSINESS_PROFILE_EVENT, { detail: { tenantId } })); } catch { /* non-browser */ }
};

const first = (...values) => values.find((value) => value !== undefined && value !== null && value !== '');
const flatten = (value) => (value && typeof value === 'object' ? Object.values(value).filter(Boolean).join(', ') : value);

// Normalized details for document headers. `source` may be a sale/order carrying
// its own businessName/tenantId; `override` is a freshly fetched profile.
export const getBusinessDetails = (source = {}, override = {}) => {
  const profile = { ...getCachedBusinessProfile(source), ...override };
  const invoiceSettings = profile.invoiceDetails || profile.invoice || {};
  return {
    name: first(source.businessName, invoiceSettings.businessName, invoiceSettings.name, profile.businessName, profile.name, 'Your Business'),
    address: flatten(first(invoiceSettings.address, profile.invoiceAddress, profile.address, '')),
    city: first(invoiceSettings.city, profile.city, ''),
    phone: first(invoiceSettings.phone, profile.invoicePhone, profile.phone, ''),
    email: first(invoiceSettings.email, profile.invoiceEmail, profile.email, ''),
    website: first(profile.website, ''),
    taxNumber: first(invoiceSettings.taxNumber, invoiceSettings.taxId, profile.invoiceTaxNumber, profile.taxNumber, profile.taxId, ''),
    currency: first(profile.currency, DEFAULT_CURRENCY),
  };
};

// Currencies a business can choose at signup or in Business Profile. `prefix`
// is what is printed before amounts; it only uses characters the built-in PDF
// fonts can draw (so no ₹ or ৳: those currencies print their code).
export const CURRENCIES = [
  { code: 'PKR', name: 'Pakistani rupee', prefix: 'Rs.' },
  { code: 'INR', name: 'Indian rupee', prefix: 'Rs.' },
  { code: 'USD', name: 'US dollar', prefix: '$' },
  { code: 'EUR', name: 'Euro', prefix: '€' },
  { code: 'GBP', name: 'British pound', prefix: '£' },
  { code: 'AED', name: 'UAE dirham', prefix: 'AED' },
  { code: 'SAR', name: 'Saudi riyal', prefix: 'SAR' },
  { code: 'QAR', name: 'Qatari riyal', prefix: 'QAR' },
  { code: 'BDT', name: 'Bangladeshi taka', prefix: 'BDT' },
  { code: 'LKR', name: 'Sri Lankan rupee', prefix: 'LKR' },
  { code: 'NPR', name: 'Nepalese rupee', prefix: 'NPR' },
  { code: 'AFN', name: 'Afghan afghani', prefix: 'AFN' },
  { code: 'CAD', name: 'Canadian dollar', prefix: 'CA$' },
  { code: 'AUD', name: 'Australian dollar', prefix: 'A$' },
  { code: 'CNY', name: 'Chinese yuan', prefix: '¥' },
  { code: 'TRY', name: 'Turkish lira', prefix: 'TRY' },
  { code: 'MYR', name: 'Malaysian ringgit', prefix: 'RM' },
  { code: 'ZAR', name: 'South African rand', prefix: 'R' },
  { code: 'NGN', name: 'Nigerian naira', prefix: 'NGN' },
  { code: 'KES', name: 'Kenyan shilling', prefix: 'KSh' },
];
export const DEFAULT_CURRENCY = 'PKR';

// The business's plan, module switches and limits, set by the platform owner.
// Missing data (older API, not loaded yet) means everything is enabled.
export const getSubscription = () => {
  const subscription = getCachedBusinessProfile().subscription || {};
  return {
    plan: subscription.plan || '',
    planLabel: subscription.planLabel || '',
    status: subscription.status || 'active',
    subscriptionEndsAt: subscription.subscriptionEndsAt || null,
    features: subscription.features || {},
    limits: subscription.limits || {},
  };
};

// Is a dashboard module switched on? (purchases, customerLedger, accounting, staff, refunds)
export const hasFeature = (key) => getSubscription().features[key] !== false;

export const getCurrencyCode = () => String(getCachedBusinessProfile().currency || DEFAULT_CURRENCY).toUpperCase();

// Text placed before every amount: "Rs. 1,200", "$1,200", "AED 1,200". The
// space is non-breaking so the prefix and the number never split across lines.
export const currencyPrefix = () => {
  const code = getCurrencyCode();
  const known = CURRENCIES.find((currency) => currency.code === code);
  const prefix = known ? known.prefix : code;
  // Symbols touch the number ($1,200, €1,200); codes and "Rs." keep a space.
  return /[A-Za-z.]$/.test(prefix) ? `${prefix}\u00a0` : prefix;
};

// Prefix for any currency code (platform console shows many businesses at once).
export const prefixForCurrency = (code) => {
  const upper = String(code || DEFAULT_CURRENCY).toUpperCase();
  const prefix = CURRENCIES.find((currency) => currency.code === upper)?.prefix || upper;
  return /[A-Za-z.]$/.test(prefix) ? `${prefix}\u00a0` : prefix;
};

// Amount with the business currency, e.g. formatMoney(1200) -> "Rs. 1,200".
export const formatMoney = (value, { decimals } = {}) => {
  const number = Number(value);
  const safe = Number.isFinite(number) ? number : 0;
  const text = decimals === undefined
    ? safe.toLocaleString()
    : safe.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${currencyPrefix()}${text}`;
};

// One-line contact string for document headers, e.g. "Phone: 0300… | Email: a@b.com".
export const getBusinessContactLine = (details = getBusinessDetails()) =>
  [details.phone && `Phone: ${details.phone}`, details.email && `Email: ${details.email}`].filter(Boolean).join(' | ');

// <h1>/<p> header block for printed HTML documents, escaped.
export const getBusinessHeaderHtml = (source = {}) => {
  const details = getBusinessDetails(source);
  const lines = [
    details.address,
    details.city,
    getBusinessContactLine(details),
    details.website && `Website: ${details.website}`,
    details.taxNumber && `Tax No: ${details.taxNumber}`,
  ].filter(Boolean);
  return `<h1>${escapeHtml(details.name)}</h1>${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}`;
};

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
