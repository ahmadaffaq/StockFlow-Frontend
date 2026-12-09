import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, InputAdornment, MenuItem, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import API from '../api/api';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';

// Audit entries are recorded per API call ("POST /", "PUT /:id/refund").
// Translate them into plain language for business owners.
const RESOURCE_LABELS = {
  sales: 'sale', products: 'product', 'purchase-orders': 'purchase order', vendors: 'vendor', customers: 'customer',
  users: 'staff account', auth: 'staff account', business: 'business profile', accounting: 'journal entry', upload: 'file',
};
const PATH_VERBS = [
  [/refund/i, 'Refunded'], [/warranty/i, 'Recorded warranty claim on'], [/payment/i, 'Recorded payment for'],
  [/permission/i, 'Changed permissions of'], [/status/i, 'Changed status of'], [/resend-email/i, 'Re-sent receipt for'],
  [/bad-debt|write-?off/i, 'Wrote off balance of'], [/permanent/i, 'Permanently deleted'],
];
const METHOD_VERBS = { POST: 'Created', PUT: 'Updated', PATCH: 'Updated', DELETE: 'Deleted' };

const describe = (log) => {
  const raw = String(log.action || log.event || log.type || '').trim();
  const [method = '', path = ''] = raw.split(/\s+/);
  const resourceKey = String(log.resource || '').toLowerCase();
  const noun = RESOURCE_LABELS[resourceKey] || resourceKey.replace(/-/g, ' ').replace(/s$/, '') || 'record';
  const special = PATH_VERBS.find(([pattern]) => pattern.test(path));
  const verb = special ? special[1] : METHOD_VERBS[method.toUpperCase()];
  return verb ? `${verb} ${noun}` : (raw || '—');
};

const actorName = (log) => log.actorId?.username || log.actorId?.email || log.actor?.username
  || (typeof log.actorId === 'string' ? `User …${log.actorId.slice(-6)}` : '—');

const BusinessAuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [resource, setResource] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await API.get('/business/audit-logs');
      const rows = Array.isArray(response.data) ? response.data : response.data?.logs || response.data?.auditLogs;
      setLogs(Array.isArray(rows) ? rows : []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load audit history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadLogs(); }, [loadLogs]);

  const resources = useMemo(() => [...new Set(logs.map(log => log.resource).filter(Boolean))].sort(), [logs]);
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return logs
      .filter(log => !resource || log.resource === resource)
      .map(log => ({ log, text: describe(log), actor: actorName(log) }))
      .filter(row => !term || `${row.text} ${row.actor} ${row.log.resourceId || ''}`.toLowerCase().includes(term));
  }, [logs, resource, search]);

  return (
    <Box sx={{ py: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" component="h1" fontWeight={700} gutterBottom>Audit history</Typography>
          <Typography color="text.secondary">Who changed what in your business, newest first.</Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={loadLogs} disabled={loading}>Refresh</Button>
      </Box>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <TextField size="small" placeholder="Search action, person or record" value={search} onChange={e => setSearch(e.target.value)}
          sx={{ flex: '1 1 260px' }} inputProps={{ 'aria-label': 'Search audit history' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
        <TextField size="small" select label="Area" value={resource} onChange={e => setResource(e.target.value)} sx={{ minWidth: 180 }}>
          <MenuItem value="">All areas</MenuItem>
          {resources.map(item => <MenuItem key={item} value={item}>{(RESOURCE_LABELS[item] || item).replace(/^./, c => c.toUpperCase())}</MenuItem>)}
        </TextField>
      </Box>
      {loading ? <Box sx={{ display: 'grid', placeItems: 'center', p: 5 }}><CircularProgress /></Box> : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead><TableRow>
              <TableCell>When</TableCell><TableCell>What happened</TableCell><TableCell>By</TableCell><TableCell>Record</TableCell><TableCell>Result</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {rows.map(({ log, text, actor }, index) => {
                const ok = !log.statusCode || Number(log.statusCode) < 400;
                return (
                  <TableRow key={log._id || log.id || index} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>{text}</TableCell>
                    <TableCell>{actor}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', color: 'text.secondary' }} title={log.resourceId || ''}>{log.resourceId ? `#${String(log.resourceId).slice(-6)}` : '—'}</TableCell>
                    <TableCell><Chip size="small" label={ok ? 'Done' : 'Failed'} color={ok ? 'success' : 'error'} variant="outlined" /></TableCell>
                  </TableRow>
                );
              })}
              {!rows.length && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>{logs.length ? 'No entries match your search.' : 'No audit entries yet.'}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
};

export default BusinessAuditLogs;
