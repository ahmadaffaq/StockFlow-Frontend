import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Grid, CircularProgress, Alert, Chip, Divider,
  IconButton, Tooltip, TextField, InputAdornment, Dialog, DialogTitle,
  DialogContent, TablePagination
} from '@mui/material';
import { useDarkMode } from '../context/DarkModeContext';
import API from '../api/api';
import SearchIcon from '@mui/icons-material/Search';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { currencyPrefix } from '../utils/businessProfile';
import { downloadReportPdf, pdfDate, pdfMoney } from '../utils/reportPdf';
import DownloadPdfButton from '../components/DownloadPdfButton';

const ChartOfAccounts = () => {
  const { darkMode } = useDarkMode();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [ledgerRows, setLedgerRows] = useState([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState('');
  const [ledgerPage, setLedgerPage] = useState(0);

  const openAccountLedger = async (account) => {
    setSelectedAccount(account);
    setLedgerRows([]);
    setLedgerError('');
    setLedgerPage(0);
    setLedgerLoading(true);
    try {
      const response = await API.get(`/accounting/ledger/${account._id}`);
      setLedgerRows(Array.isArray(response.data) ? response.data : []);
    } catch (requestError) {
      setLedgerError(requestError.response?.data?.message || 'Could not load account ledger.');
    } finally {
      setLedgerLoading(false);
    }
  };

  const fetchAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Use trial-balance endpoint which returns all accounts
      const res = await API.get('/accounting/trial-balance');
      // Backend returns Category, Frontend expects Type
      const rawAccounts = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.accounts) ? res.data.accounts : []);
      const mappedAccounts = rawAccounts.map(a => ({
        ...a,
        type: a.category || 'Asset'
      }));
      setAccounts(mappedAccounts);
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to fetch accounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const filteredAccounts = accounts.filter(a => 
    a.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.code?.includes(searchQuery)
  );

  // PDF: accounts grouped by type, each group with its subtotal.
  const downloadPdf = () => {
    const groupOf = (type) => {
      const t = String(type || '').toLowerCase();
      if (t.includes('asset')) return 'Assets';
      if (t.includes('liabilit')) return 'Liabilities';
      if (t.includes('equity')) return 'Equity';
      if (t.includes('income') || t.includes('revenue')) return 'Income';
      if (t.includes('expense')) return 'Expenses';
      return 'Other accounts';
    };
    const order = ['Assets', 'Liabilities', 'Equity', 'Income', 'Expenses', 'Other accounts'];
    const rows = [...filteredAccounts].sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), undefined, { numeric: true }));
    const groups = order
      .map((name) => ({ name, accounts: rows.filter((account) => groupOf(account.type) === name) }))
      .filter((group) => group.accounts.length);
    const total = (name) => groups.find((group) => group.name === name)?.accounts.reduce((sum, account) => sum + (Number(account.balance) || 0), 0) || 0;
    downloadReportPdf({
      title: 'Chart of Accounts',
      subtitle: searchQuery.trim() ? `Filtered by "${searchQuery.trim()}"` : `As of ${pdfDate(new Date())}`,
      summary: [
        { label: 'Accounts', value: String(rows.length) },
        { label: 'Total assets', value: pdfMoney(total('Assets')) },
        { label: 'Total liabilities', value: pdfMoney(total('Liabilities')) },
        { label: 'Total equity', value: pdfMoney(total('Equity')) },
      ],
      sections: groups.map((group) => ({
        heading: group.name,
        head: ['Code', 'Account name', 'Type', 'Current balance'],
        body: group.accounts.map((account) => [account.code || '-', account.name || '-', account.type || '-', pdfMoney(account.balance)]),
        foot: ['', `Total ${group.name.toLowerCase()}`, '', pdfMoney(group.accounts.reduce((sum, account) => sum + (Number(account.balance) || 0), 0))],
        money: [3],
        widths: { 0: 22, 2: 32 },
      })),
      fileName: 'chart-of-accounts',
    });
  };

  const getAccountTypeColor = (type) => {
    const normalized = type?.toLowerCase();
    if (normalized?.includes('asset')) return 'success';
    if (normalized?.includes('liabilit')) return 'error';
    if (normalized?.includes('equity')) return 'warning';
    if (normalized?.includes('income') || normalized?.includes('revenue')) return 'primary';
    if (normalized?.includes('expense')) return 'secondary';
    return 'default';
  };

  return (
    <Box sx={{ p: { xs: 1, md: 3 } }}>
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'primary.main', display: 'flex', alignItems: 'center', gap: 1.5, fontSize: { xs: '1.75rem', sm: '2.125rem' } }}>
            <AccountTreeIcon sx={{ fontSize: { xs: 32, sm: 40 } }} /> Chart of Accounts
          </Typography>
          <Typography variant="body2" color="text.secondary">Master list of all general ledger accounts</Typography>
        </Box>
        <DownloadPdfButton onDownload={downloadPdf} disabled={loading || Boolean(error) || !filteredAccounts.length} />
      </Box>

      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} md={8}>
          <Paper elevation={2} sx={{ p: 2, borderRadius: 2 }}>
            <TextField
              fullWidth
              placeholder="Search by account name or code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              InputProps={{
                startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment>,
              }}
            />
          </Paper>
        </Grid>
      </Grid>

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
                  <TableCell sx={{ fontWeight: 700 }}>Code</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Account Name</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Type</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Current Balance</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredAccounts.length > 0 ? filteredAccounts.map((account) => (
                  <TableRow key={account._id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{account.code || '-'}</TableCell>
                    <TableCell>{account.name}</TableCell>
                    <TableCell>
                      <Chip 
                        label={account.type} 
                        color={getAccountTypeColor(account.type)} 
                        size="small" 
                        variant="outlined" 
                      />
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      {currencyPrefix()}{(Number(account.balance) || 0).toLocaleString()}
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip title="View Ledger">
                        <IconButton color="primary" aria-label={`View ledger for ${account.name}`} onClick={() => openAccountLedger(account)}>
                          <VisibilityIcon />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 3 }}>
                      No accounts found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
      <Dialog open={Boolean(selectedAccount)} onClose={() => setSelectedAccount(null)} fullWidth maxWidth="lg">
        <DialogTitle>{selectedAccount?.name} · Account Ledger</DialogTitle>
        <DialogContent dividers>
          {ledgerError && <Alert severity="error" sx={{ mb: 2 }}>{ledgerError}</Alert>}
          {ledgerLoading ? <Box sx={{ display: 'grid', placeItems: 'center', p: 5 }}><CircularProgress /></Box> : (
            <TableContainer>
              <Table size="small">
                <TableHead><TableRow><TableCell>Date</TableCell><TableCell>Description</TableCell><TableCell align="right">Debit</TableCell><TableCell align="right">Credit</TableCell><TableCell align="right">Running balance</TableCell></TableRow></TableHead>
                <TableBody>
                  {ledgerRows.slice(ledgerPage * 10, ledgerPage * 10 + 10).map((entry, index) => <TableRow key={entry._id || index}>
                    <TableCell>{entry.transactionDate ? new Date(entry.transactionDate).toLocaleString() : '—'}</TableCell>
                    <TableCell>{entry.description || '—'}</TableCell>
                    <TableCell align="right">{Number(entry.debit) ? `${currencyPrefix()}${Number(entry.debit).toLocaleString()}` : '—'}</TableCell>
                    <TableCell align="right">{Number(entry.credit) ? `${currencyPrefix()}${Number(entry.credit).toLocaleString()}` : '—'}</TableCell>
                    <TableCell align="right">{currencyPrefix()}{(Number(entry.runningBalance) || 0).toLocaleString()}</TableCell>
                  </TableRow>)}
                  {!ledgerRows.length && !ledgerError && <TableRow><TableCell colSpan={5} align="center">No ledger transactions for this account.</TableCell></TableRow>}
                </TableBody>
              </Table>
              <TablePagination component="div" count={ledgerRows.length} page={ledgerPage} onPageChange={(_event, page) => setLedgerPage(page)} rowsPerPage={10} rowsPerPageOptions={[]} />
            </TableContainer>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
};

export default ChartOfAccounts;
