import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, CircularProgress, InputAdornment, Link as MuiLink, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { Link } from 'react-router-dom';
import { PageTitle, errorMessage, formatDateTime, platformApi } from './platformShared';

// Readable summary of what a change did.
function detailText(details) {
  if (!details) return '';
  const parts = [];
  if (details.reason) parts.push(`Reason: ${details.reason}`);
  if (details.username) parts.push(`User: ${details.username}`);
  if (details.plan) parts.push(`Plan: ${details.plan}`);
  if (details.status) parts.push(`Status: ${details.status}`);
  if (details.role) parts.push(`Role: ${details.role}`);
  if (details.subscriptionEndsAt !== undefined) parts.push(`Ends: ${details.subscriptionEndsAt ? new Date(details.subscriptionEndsAt).toLocaleDateString() : 'no end date'}`);
  if (details.features) parts.push(`Modules: ${Object.entries(details.features).map(([key, on]) => `${key} ${on ? 'on' : 'off'}`).join(', ')}`);
  if (details.limits) parts.push(`Limits: ${Object.entries(details.limits).map(([key, value]) => `${key} ${value ?? 'unlimited'}`).join(', ')}`);
  ['name', 'email', 'phone', 'address', 'website', 'currency'].forEach((key) => { if (details[key] !== undefined) parts.push(`${key}: ${details[key] || '—'}`); });
  if (details.notes) parts.push('Notes updated');
  return parts.join(' · ');
}

export default function PlatformActivity() {
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    platformApi.get('/audit-logs').then((data) => setLogs(data.logs)).catch((requestError) => setError(errorMessage(requestError, 'Could not load the activity log.')));
  }, []);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (logs || []).filter((entry) => !term || `${entry.action} ${entry.actor} ${entry.businessName} ${detailText(entry.details)}`.toLowerCase().includes(term));
  }, [logs, search]);

  return (
    <>
      <PageTitle title="Activity log" subtitle="Every sign-in and change made by the platform team, newest first." />
      <TextField
        size="small" placeholder="Search action, person or business" value={search} onChange={(e) => setSearch(e.target.value)}
        sx={{ mb: 2, width: { xs: '100%', sm: 380 } }} inputProps={{ 'aria-label': 'Search activity' }}
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!logs ? <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}><CircularProgress /></Box> : (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2.5 }}>
          <Table size="small" sx={{ minWidth: 720 }}>
            <TableHead>
              <TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', fontSize: 13, py: 1.5 } }}>
                <TableCell>When</TableCell><TableCell>Who</TableCell><TableCell>What</TableCell><TableCell>Business</TableCell><TableCell>Details</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((entry, index) => (
                <TableRow key={index} hover>
                  <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{formatDateTime(entry.createdAt)}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{entry.actor || '—'}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{entry.action}</TableCell>
                  <TableCell>{entry.businessId ? <MuiLink component={Link} to={`/platform/clients/${entry.businessId}`}>{entry.businessName || 'Open'}</MuiLink> : '—'}</TableCell>
                  <TableCell sx={{ color: 'text.secondary', fontSize: 13 }}>{detailText(entry.details) || '—'}</TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 5, color: 'text.secondary' }}>{logs.length ? 'No entries match your search.' : 'No activity yet.'}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Shows the latest 300 entries.</Typography>
    </>
  );
}
