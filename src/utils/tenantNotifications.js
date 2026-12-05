export const getNotificationTenantId = (user) => {
  const value = user?.tenantId ?? user?.businessId ?? user?.tenant?._id ?? user?.business?._id;
  return value == null ? '' : String(value);
};

export const notificationStorageKey = (tenantId, kind, field) =>
  `stockflow:notifications:${encodeURIComponent(String(tenantId))}:${kind}:${field}`;

export const notificationSalesChannel = (tenantId) =>
  `stockflow:notifications:${encodeURIComponent(String(tenantId))}:sales`;
