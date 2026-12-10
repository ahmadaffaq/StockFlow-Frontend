// Shared helpers and small components for the platform (SaaS owner) console.
import React, { createContext, useContext } from 'react';
import { Box, Chip, Paper, Typography } from '@mui/material';
import API from '../api/api';
import { prefixForCurrency } from '../utils/businessProfile';

export const platformApi = {
  get: (path, config) => API.get(`/platform${path}`, config).then((response) => response.data),
  post: (path, body) => API.post(`/platform${path}`, body).then((response) => response.data),
  patch: (path, body) => API.patch(`/platform${path}`, body).then((response) => response.data),
};

export const errorMessage = (error, fallback = 'Something went wrong. Please try again.') =>
  error?.response?.data?.message || fallback;

// Signed-in platform admin, provided by PlatformApp.
export const PlatformSessionContext = createContext({ admin: null, setAdmin: () => {}, meta: null });
export const usePlatformSession = () => useContext(PlatformSessionContext);
export const isOwner = (admin) => admin?.role === 'owner';

export const formatAmount = (value, currency) => `${prefixForCurrency(currency)}${Math.round(Number(value) || 0).toLocaleString()}`;
export const formatDate = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const formatDateTime = (value) => (value ? new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

export function timeAgo(value) {
  if (!value) return 'No activity yet';
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 31) return `${days} day${days === 1 ? '' : 's'} ago`;
  return formatDate(value);
}

const STATUS_STYLE = {
  active: { label: 'Active', color: 'success' },
  trial: { label: 'Trial', color: 'info' },
  suspended: { label: 'Suspended', color: 'error' },
  cancelled: { label: 'Closed', color: 'default' },
};

// Status plus why access is blocked (e.g. an expired subscription on an "active" business).
export function StatusChip({ business, size = 'small' }) {
  const blocked = business?.access && !business.access.allowed && ['TRIAL_EXPIRED', 'SUBSCRIPTION_EXPIRED'].includes(business.access.code);
  if (blocked) return <Chip size={size} color="warning" label={business.access.code === 'TRIAL_EXPIRED' ? 'Trial expired' : 'Expired'} />;
  const style = STATUS_STYLE[business?.status] || { label: business?.status || '—', color: 'default' };
  return <Chip size={size} color={style.color} label={style.label} variant={business?.status === 'active' ? 'filled' : 'outlined'} />;
}

export function PageTitle({ title, subtitle, action }) {
  return (
    <Box sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 2, mb: 3, flexDirection: { xs: 'column', sm: 'row' } }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h4" component="h1" fontWeight={800} sx={{ letterSpacing: '-0.02em', fontSize: { xs: '1.7rem', sm: '2.1rem' } }}>{title}</Typography>
        {subtitle && <Typography color="text.secondary" sx={{ mt: 0.5 }}>{subtitle}</Typography>}
      </Box>
      {action}
    </Box>
  );
}

export function StatCard({ label, value, hint, tone = 'primary.main', onClick }) {
  return (
    <Paper
      variant="outlined"
      onClick={onClick}
      sx={{ p: 2.25, borderRadius: 2.5, cursor: onClick ? 'pointer' : 'default', transition: 'border-color .15s', '&:hover': onClick ? { borderColor: tone } : undefined }}
    >
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.6rem', md: '1.9rem' }, lineHeight: 1.2, color: tone, whiteSpace: 'nowrap' }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Paper>
  );
}
