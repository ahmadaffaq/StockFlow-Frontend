import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, CircularProgress, Alert, Chip, Button,
  TextField, InputAdornment, MenuItem, TablePagination
} from '@mui/material';
import API from '../api/api';
import SearchIcon from '@mui/icons-material/Search';
import BookIcon from '@mui/icons-material/Book';
import FilterAltOffOutlinedIcon from '@mui/icons-material/FilterAltOffOutlined';
import { currencyPrefix } from '../utils/businessProfile';
import { roundMoney } from '../utils/money';
import { downloadReportPdf, pdfDate, pdfMoney } from '../utils/reportPdf';
import DownloadPdfButton from '../components/DownloadPdfButton';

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
const amountOf = (entry) => Number(entry.amount) || 0;
const accountOf = (entry) => entry.accountName || entry.accountId?.name || 'Unknown';
const money = (value) => `${currencyPrefix()}${(Number(value) || 0).toLocaleString()}`;
const validDate = (value) => value && !Number.isNaN(new Date(value).getTime());

function SummaryCard({ label, value, tone }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.25rem', md: '1.45rem' }, whiteSpace: 'nowrap', color: tone || 'text.primary' }}>{value}</Typography>
    </Paper>
  );
}

const JournalEntries = () => {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [account, setAccount] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);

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

  const accounts = useMemo(() => [...new Set(entries.map(accountOf))].sort((a, b) => a.localeCompare(b)), [entries]);

  // Newest first; search, account and date filters apply to the table, totals and PDF alike.
  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const from = startDate ? new Date(`${startDate}T00:00:00`) : null;
    const to = endDate ? new Date(`${endDate}T23:59:59.999`) : null;
    return entries
      .filter((entry) => {
        const matchesSearch = !query || [entry.description, formatReference(entry), accountOf(entry)].some((text) => String(text || '').toLowerCase().includes(query));
        const matchesAccount = !account || accountOf(entry) === account;
        const date = validDate(entry.date) ? new Date(entry.date) : null;
        const inRange = (!from || (date && date >= from)) && (!to || (date && date <= to));
        return matchesSearch && matchesAccount && inRange;
      })
      .sort((a, b) => (validDate(b.date) ? new Date(b.date).getTime() : 0) - (validDate(a.date) ? new Date(a.date).getTime() : 0));
  }, [entries, searchQuery, account, startDate, endDate]);

  const totals = useMemo(() => filteredEntries.reduce((result, entry) => {
    if (entry.type === 'Debit') result.debit = roundMoney(result.debit + amountOf(entry));
    else result.credit = roundMoney(result.credit + amountOf(entry));
    return result;
  }, { debit: 0, credit: 0 }), [filteredEntries]);
  const difference = roundMoney(totals.debit - totals.credit);
  const filtersActive = Boolean(searchQuery || account || startDate || endDate);

  useEffect(() => { setPage(0); }, [searchQuery, account, startDate, endDate, rowsPerPage]);

  const clearFilters = () => { setSearchQuery(''); setAccount(''); setStartDate(''); setEndDate(''); };

  const periodText = startDate || endDate
    ? `${startDate ? pdfDate(`${startDate}T00:00:00`) : 'Beginning'} to ${endDate ? pdfDate(`${endDate}T00:00:00`) : 'today'}`
    : 'All dates';

  const downloadPdf = () => {
    const filters = [account && `Account: ${account}`, searchQuery.trim() && `Search: "${searchQuery.trim()}"`].filter(Boolean);
    downloadReportPdf({
      title: 'Journal Entries',
      subtitle: [periodText, ...filters].join('  |  '),
      orientation: 'landscape',
      summary: [
        { label: 'Journal lines', value: filteredEntries.length.toLocaleString() },
        { label: 'Total debit', value: pdfMoney(totals.debit) },
        { label: 'Total credit', value: pdfMoney(totals.credit) },
        { label: difference === 0 ? 'Status' : 'Difference', value: difference === 0 ? 'Balanced' : pdfMoney(difference), tone: difference === 0 ? 'good' : 'bad' },
      ],
      sections: [{
        head: ['Date', 'Reference', 'Description', 'Account', 'Debit', 'Credit'],
        body: filteredEntries.map((entry) => [
          pdfDate(entry.date),
          formatReference(entry),
          entry.description || '-',
          accountOf(entry),
          entry.type === 'Debit' ? pdfMoney(amountOf(entry)) : '',
          entry.type === 'Credit' ? pdfMoney(amountOf(entry)) : '',
        ]),
        foot: ['', '', '', 'Total', pdfMoney(totals.debit), pdfMoney(totals.credit)],
        money: [4, 5],
        widths: { 0: 24, 1: 34, 3: 46 },
      }],
      note: entries.length >= JOURNAL_LIMIT ? `Only the latest ${JOURNAL_LIMIT} journal lines were loaded; older entries are not included.` : '',
      fileName: 'journal-entries',
    });
  };

  const visibleRows = filteredEntries.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  return (
    <Box sx={{ p: { xs: 1, md: 3 } }}>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'primary.main', display: 'flex', alignItems: 'center', gap: 1.5, fontSize: { xs: '1.75rem', sm: '2.125rem' } }}>
            <BookIcon sx={{ fontSize: { xs: 32, sm: 40 } }} /> Journal Entries
          </Typography>
          <Typography variant="body2" color="text.secondary">Every debit and credit posted to your accounts</Typography>
        </Box>
        <DownloadPdfButton onDownload={downloadPdf} disabled={loading || Boolean(error) || !filteredEntries.length} />
      </Box>

      {/* Filters */}
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, mb: 2.5, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))', lg: 'minmax(0,2fr) minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr) auto' }, alignItems: 'center' }}>
        <TextField
          size="small" placeholder="Search description, reference or account" value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)} inputProps={{ 'aria-label': 'Search journal entries' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
        />
        <TextField select size="small" label="Account" value={account} onChange={(e) => setAccount(e.target.value)}>
          <MenuItem value="">All accounts</MenuItem>
          {accounts.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
        </TextField>
        <TextField type="date" size="small" label="From" value={startDate} onChange={(e) => setStartDate(e.target.value)} InputLabelProps={{ shrink: true }} />
        <TextField type="date" size="small" label="To" value={endDate} onChange={(e) => setEndDate(e.target.value)} InputLabelProps={{ shrink: true }} />
        <Button startIcon={<FilterAltOffOutlinedIcon />} onClick={clearFilters} disabled={!filtersActive} sx={{ textTransform: 'none', whiteSpace: 'nowrap', justifySelf: { xs: 'end', lg: 'stretch' }, gridColumn: { sm: '1 / -1', lg: 'auto' } }}>Clear filters</Button>
      </Paper>

      {!loading && !error && entries.length >= JOURNAL_LIMIT && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Only the latest {JOURNAL_LIMIT} journal lines were loaded. Older entries are hidden, and filters, totals and the PDF only cover the lines loaded here.
        </Alert>
      )}

      {/* Totals for whatever is filtered */}
      {!loading && !error && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0,1fr))', md: 'repeat(4, minmax(0,1fr))' }, gap: 1.5, mb: 2.5 }}>
          <SummaryCard label={filtersActive ? 'Matching lines' : 'Journal lines'} value={filteredEntries.length.toLocaleString()} />
          <SummaryCard label="Total debit" value={money(totals.debit)} tone="error.main" />
          <SummaryCard label="Total credit" value={money(totals.credit)} tone="success.main" />
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="body2" color="text.secondary">{difference === 0 ? 'Debits vs credits' : 'Difference'}</Typography>
            {difference === 0
              ? <Chip label="Balanced" color="success" size="small" sx={{ mt: 0.75, fontWeight: 700 }} />
              : <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.25rem', md: '1.45rem' }, whiteSpace: 'nowrap', color: 'warning.main' }}>{money(difference)}</Typography>}
          </Paper>
        </Box>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 10 }}><CircularProgress /></Box>
        ) : error ? (
          <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>
        ) : (
          <>
            <TableContainer sx={{ maxHeight: { xs: 'none', md: '62vh' } }}>
              <Table stickyHeader size="small" sx={{ minWidth: 760 }}>
                <TableHead>
                  <TableRow sx={{ '& th': { fontWeight: 700, bgcolor: 'background.paper', color: 'text.secondary', fontSize: 13, py: 1.5 } }}>
                    <TableCell>Date</TableCell>
                    <TableCell>Reference</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell>Account</TableCell>
                    <TableCell align="right">Debit</TableCell>
                    <TableCell align="right">Credit</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibleRows.length > 0 ? visibleRows.map((entry, index) => (
                    <TableRow key={entry._id || index} hover sx={{ '& td': { py: 1.25 } }}>
                      <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{validDate(entry.date) ? new Date(entry.date).toLocaleDateString() : '—'}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Chip label={formatReference(entry)} size="small" variant="outlined" sx={{ fontWeight: 600, maxWidth: 200 }} />
                      </TableCell>
                      <TableCell sx={{ minWidth: 200 }}>{entry.description || '—'}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{accountOf(entry)}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600, color: entry.type === 'Debit' ? 'error.main' : 'text.disabled' }}>
                        {entry.type === 'Debit' ? money(amountOf(entry)) : '—'}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600, color: entry.type === 'Credit' ? 'success.main' : 'text.disabled' }}>
                        {entry.type === 'Credit' ? money(amountOf(entry)) : '—'}
                      </TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                        {entries.length ? 'No journal entries match these filters.' : 'No journal entries yet. They appear here as sales, purchases and payments are recorded.'}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div" count={filteredEntries.length} page={page} onPageChange={(_event, next) => setPage(next)}
              rowsPerPage={rowsPerPage} onRowsPerPageChange={(event) => setRowsPerPage(Number(event.target.value))}
              rowsPerPageOptions={[25, 50, 100]} labelRowsPerPage="Rows per page"
              sx={{ borderTop: 1, borderColor: 'divider' }}
            />
          </>
        )}
      </Paper>
    </Box>
  );
};

export default JournalEntries;
