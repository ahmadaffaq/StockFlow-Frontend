import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, CircularProgress, InputAdornment, MenuItem, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageTitle, StatusChip, errorMessage, formatAmount, formatDate, platformApi, timeAgo, usePlatformSession } from './platformShared';

const usageText = (used, limit) => (limit === null || limit === undefined ? `${used}` : `${used} / ${limit}`);

export default function PlatformClients() {
  const navigate = useNavigate();
  const { meta } = usePlatformSession();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || '');
  const status = params.get('status') || '';
  const plan = params.get('plan') || '';
  const [businesses, setBusinesses] = useState(null);
  const [error, setError] = useState('');

  // Debounced server-side search; filters go in the URL so views can be bookmarked.
  useEffect(() => {
    const timer = setTimeout(() => {
      const query = new URLSearchParams();
      if (search.trim()) query.set('search', search.trim());
      if (status) query.set('status', status);
      if (plan) query.set('plan', plan);
      platformApi.get(`/businesses?${query}`)
        .then((data) => { setBusinesses(data.businesses); setError(''); })
        .catch((requestError) => setError(errorMessage(requestError, 'Could not load clients.')));
    }, 250);
    return () => clearTimeout(timer);
  }, [search, status, plan]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  const counts = useMemo(() => ({
    total: businesses?.length || 0,
    blocked: (businesses || []).filter((b) => !b.access?.allowed).length,
  }), [businesses]);

  return (
    <>
      <PageTitle title="Clients" subtitle="Every business using StockFlow. Open one to change its plan, modules, limits or access." />

      <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2.5, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField
          size="small" placeholder="Search business, email or admin username" value={search}
          onChange={(e) => setSearch(e.target.value)} sx={{ flex: '1 1 280px' }} inputProps={{ 'aria-label': 'Search clients' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
        />
        <TextField size="small" select label="Status" value={status} onChange={(e) => setFilter('status', e.target.value)} sx={{ minWidth: 150 }}>
          <MenuItem value="">All statuses</MenuItem>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="trial">Trial</MenuItem>
          <MenuItem value="suspended">Suspended</MenuItem>
          <MenuItem value="cancelled">Closed</MenuItem>
        </TextField>
        <TextField size="small" select label="Plan" value={plan} onChange={(e) => setFilter('plan', e.target.value)} sx={{ minWidth: 150 }}>
          <MenuItem value="">All plans</MenuItem>
          {(meta?.plans || []).map((option) => <MenuItem key={option.key} value={option.key}>{option.label}</MenuItem>)}
        </TextField>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!businesses ? <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}><CircularProgress /></Box> : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {counts.total} {counts.total === 1 ? 'business' : 'businesses'}{counts.blocked ? ` · ${counts.blocked} without access` : ''}
          </Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2.5 }}>
            <Table sx={{ minWidth: 860 }}>
              <TableHead>
                <TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', fontSize: 13, whiteSpace: 'nowrap' } }}>
                  <TableCell>Business</TableCell>
                  <TableCell>Plan</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Staff</TableCell>
                  <TableCell align="right">Products</TableCell>
                  <TableCell align="right">Sales, 30 days</TableCell>
                  <TableCell>Last activity</TableCell>
                  <TableCell>Joined</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {businesses.map((business) => (
                  <TableRow
                    key={business.id} hover tabIndex={0} sx={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/platform/clients/${business.id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/platform/clients/${business.id}`); }}
                  >
                    <TableCell sx={{ maxWidth: 280 }}>
                      <Typography fontWeight={700} noWrap>{business.name}</Typography>
                      <Typography variant="caption" color="text.secondary" noWrap component="div">
                        {business.owner ? `${business.owner.username}${business.owner.email ? ` · ${business.owner.email}` : ''}` : business.email || 'No admin'}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{business.planLabel}</TableCell>
                    <TableCell><StatusChip business={business} /></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{usageText(business.usage.staff, business.limits.maxStaff)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{usageText(business.usage.products, business.limits.maxProducts)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{formatAmount(business.usage.sales30d, business.currency)}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{timeAgo(business.usage.lastActivityAt)}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{formatDate(business.createdAt)}</TableCell>
                  </TableRow>
                ))}
                {businesses.length === 0 && (
                  <TableRow><TableCell colSpan={8} align="center" sx={{ py: 6, color: 'text.secondary' }}>No businesses match these filters.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}
    </>
  );
}
