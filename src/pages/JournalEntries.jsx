import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Grid, CircularProgress, Alert, Chip, Divider,
  TextField, InputAdornment
} from '@mui/material';
import { useDarkMode } from '../context/DarkModeContext';
import API from '../api/api';
import SearchIcon from '@mui/icons-material/Search';
import BookIcon from '@mui/icons-material/Book';
import { currencyPrefix } from '../utils/businessProfile';

const formatReference = (entry) => {
  if (entry?.reference) return String(entry.reference);
  const type = entry?.referenceType ? String(entry.referenceType).replace(/([a-z])([A-Z])/g, '$1 $2') : '';
  const id = entry?.referenceId ? String(entry.referenceId) : '';
  if (type && id) return `${type} #${id.slice(-6)}`;
  if (type) return type;
  if (id) return `#${id.slice(-6)}`;
  return '-';
};

const JOURNAL_LIMIT = 500;

const JournalEntries = () => {
  const { darkMode } = useDarkMode();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const fetchJournal = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await API.get(`/accounting/journal?limit=${JOURNAL_LIMIT}`);
      setEntries(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to fetch journal entries. Confirm the accounting API is available.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJournal();
  }, [fetchJournal]);

  const filteredEntries = entries.filter(entry => {
    const query = searchQuery.toLowerCase();
    const matchesSearch = entry.description?.toLowerCase().includes(query) || formatReference(entry).toLowerCase().includes(query) || entry.accountName?.toLowerCase().includes(query);
    const date = entry.date ? new Date(entry.date) : null;
    const afterStart = !startDate || (date && date >= new Date(`${startDate}T00:00:00`));
    const beforeEnd = !endDate || (date && date <= new Date(`${endDate}T23:59:59.999`));
    return matchesSearch && afterStart && beforeEnd;
  });

  return (
    <Box sx={{ p: { xs: 1, md: 3 } }}>
        <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'primary.main', display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <BookIcon sx={{ fontSize: 40 }} /> Journal Entries
          </Typography>
          <Typography variant="body2" color="text.secondary">Detailed view of all accounting transactions</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <TextField type="date" size="small" label="From" value={startDate} onChange={event => setStartDate(event.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField type="date" size="small" label="To" value={endDate} onChange={event => setEndDate(event.target.value)} InputLabelProps={{ shrink: true }} />
        </Box>
      </Box>

      <Paper elevation={2} sx={{ p: 2, borderRadius: 2, mb: 3 }}>
        <TextField
          fullWidth
          placeholder="Search by description or reference..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          InputProps={{
            startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment>,
          }}
        />
      </Paper>

      {!loading && !error && entries.length >= JOURNAL_LIMIT && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Only {JOURNAL_LIMIT} journal lines were loaded. Older entries may be hidden, and search and date filters only cover the lines loaded here.
        </Alert>
      )}

      <Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden' }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 10 }}><CircularProgress /></Box>
        ) : error ? (
          <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ fontWeight: 700 }}>Date</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Reference</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Description</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Account</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Debit</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Credit</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredEntries.length > 0 ? filteredEntries.map((entry, index) => (
                  <TableRow key={entry._id || index} hover>
                    <TableCell>{entry.date && !Number.isNaN(new Date(entry.date).getTime()) ? new Date(entry.date).toLocaleDateString() : '—'}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{formatReference(entry)}</TableCell>
                    <TableCell>{entry.description}</TableCell>
                    <TableCell>{entry.accountName || entry.accountId?.name}</TableCell>
                    <TableCell align="right" sx={{ color: entry.type === 'Debit' ? 'error.main' : 'inherit', fontWeight: entry.type === 'Debit' ? 600 : 400 }}>
                      {entry.type === 'Debit' ? `${currencyPrefix()}${(Number(entry.amount) || 0).toLocaleString()}` : '-'}
                    </TableCell>
                    <TableCell align="right" sx={{ color: entry.type === 'Credit' ? 'success.main' : 'inherit', fontWeight: entry.type === 'Credit' ? 600 : 400 }}>
                      {entry.type === 'Credit' ? `${currencyPrefix()}${(Number(entry.amount) || 0).toLocaleString()}` : '-'}
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 3 }}>
                      No journal entries found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
    </Box>
  );
};

export default JournalEntries;
