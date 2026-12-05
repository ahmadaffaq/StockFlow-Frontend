export const STAFF_PERMISSION_MODULES = [
  { key: 'sales', label: 'Sales' },
  { key: 'customers', label: 'Customers / Client Details' },
  { key: 'customerLedger', label: 'Customer Ledger' },
  { key: 'products', label: 'Products' },
  { key: 'refunds', label: 'Refunds' },
  { key: 'warrantyClaims', label: 'Warranty Claims' },
];

export const STAFF_PERMISSION_ACTIONS = ['read', 'create', 'update', 'delete'];
export const STAFF_PERMISSION_SUPPORTED_ACTIONS = {
  sales: ['read', 'create', 'update'],
  customers: ['read', 'create'],
  customerLedger: ['read', 'create'],
  products: ['read'],
  refunds: ['read', 'create', 'update'],
  warrantyClaims: ['create', 'update'],
};

export const createDefaultStaffPermissions = () => Object.fromEntries(
  STAFF_PERMISSION_MODULES.map(({ key }) => [key, {
    read: ['sales', 'customers', 'customerLedger', 'products'].includes(key),
    create: key === 'sales' || key === 'customers' || key === 'customerLedger',
    update: key === 'sales',
    delete: false,
  }]),
);

export const hasStaffPermission = (user, module, action = 'read') => {
  if (user?.role === 'admin') return true;
  const defaults = createDefaultStaffPermissions();
  const actions = Array.isArray(action) ? action : [action];
  return actions.some(right => (user?.permissions?.[module]?.[right] ?? defaults[module]?.[right]) === true);
};
