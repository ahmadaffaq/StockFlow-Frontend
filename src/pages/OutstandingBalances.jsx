import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Box, Typography, Paper, Grid, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, IconButton, Button, CircularProgress, Alert,
  TableSortLabel, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Tooltip
} from '@mui/material';
import { useDarkMode } from '../context/DarkModeContext';
import API from '../api/api';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import VisibilityIcon from '@mui/icons-material/Visibility';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import MoneyOffIcon from '@mui/icons-material/MoneyOff';
import { toNumber, roundMoney, saleNetAmount, salePaidAmount, saleDueAmount } from '../utils/money';
import { currencyPrefix } from '../utils/businessProfile';

const OutstandingBalances = () => {
  const authUser = useSelector((state) => state.auth.user);
  const { darkMode } = useDarkMode();
  const navigate = useNavigate();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [sortConfig, setSortConfig] = useState({ key: 'remainingBalance', direction: 'desc' });
  const [writeOffTarget, setWriteOffTarget] = useState(null);
  const [writeOffAmount, setWriteOffAmount] = useState('');
  const [writeOffReason, setWriteOffReason] = useState('');
  const [writeOffSaving, setWriteOffSaving] = useState(false);
  const [writeOffError, setWriteOffError] = useState('');
  const [notice, setNotice] = useState('');
  const [registerTarget, setRegisterTarget] = useState(null);
  const [registerContact, setRegisterContact] = useState('');
  const [registerSaving, setRegisterSaving] = useState(false);
  const [registerError, setRegisterError] = useState('');
  const isAdmin = authUser?.role === 'admin';

  const fetchOutstanding = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let formalCustomers = [];
      try {
        const res = await API.get('/customers');
        formalCustomers = Array.isArray(res.data) ? res.data : [];
      } catch (e) {
        try {
          const res = await API.get('/customers/outstanding');
          formalCustomers = Array.isArray(res.data) ? res.data : [];
        } catch (fallbackError) {
          console.error('Could not load registered customers:', fallbackError);
        }
      }

      // Fetch sales data to compute days overdue & support aggregation fallback
      let allSales = [];
      try {
        const salesRes = await API.get('/sales');
        allSales = Array.isArray(salesRes.data) ? salesRes.data : [];
      } catch (err) {
        console.error('Failed to fetch sales for overdue computation:', err);
      }

      const isStaff = authUser?.role === 'staff';
      if (isStaff) {
        const ownCustomerKeys = new Set(allSales.flatMap(s => [
          String(s.customerId?._id || s.customerId || ''),
          String(s.customerName || s.customer?.name || '').trim().toLowerCase(),
        ]));
        formalCustomers = formalCustomers.filter(c => ownCustomerKeys.has(String(c._id)) || ownCustomerKeys.has(String(c.name || '').trim().toLowerCase()));
      }

      // Map of customer ID to oldest unpaid invoice date
      const today = new Date();
      const oldestUnpaidMap = {};
      allSales.forEach(s => {
        const status = (s.paymentStatus || '').toLowerCase();
        // Only invoices with money still owing; age from the due date when present.
        const isUnpaid = status !== 'paid' && status !== 'clear' && saleDueAmount(s) > 0;
        if (isUnpaid) {
          const custId = String(s.customerId?._id || s.customerId || s.customerName);
          const invoiceDate = new Date(s.dueDate ?? s.date ?? s.createdAt);
          if (Number.isNaN(invoiceDate.getTime())) return;
          if (!oldestUnpaidMap[custId] || invoiceDate < oldestUnpaidMap[custId]) {
            oldestUnpaidMap[custId] = invoiceDate;
          }
        }
      });

      // Dynamically merge formal outstanding balances and derived outstanding balances from sales
      const map = {};

      // 1. Initialize map with formal outstanding customers
      formalCustomers.forEach(c => {
        const idStr = String(c._id);
        map[idStr] = {
          _id: c._id,
          name: c.name,
          contact: c.contact || '',
          totalPurchases: toNumber(c.totalPurchases),
          totalPaid: toNumber(c.totalPaid),
          remainingBalance: toNumber(c.currentBalance ?? c.remainingBalance ?? c.previousDue ?? 0),
          isFormal: true
        };
      });

      // 2. Aggregate sales
      allSales.forEach(s => {
        const name = s.customerName || s.customer?.name || 'Unknown';
        const contact = s.customerContact || s.customer?.phone || s.customerPhone || '';
        const idObj = s.customerId?._id || s.customerId;

        let key = null;
        if (idObj) {
          key = String(idObj);
        } else {
          // Check if formal name matches
          const matched = formalCustomers.find(fc => fc.name?.toLowerCase() === name.toLowerCase());
          if (matched) {
            key = String(matched._id);
          } else {
            key = name;
          }
        }

        if (!map[key]) {
          map[key] = {
            _id: key,
            name,
            contact,
            totalPurchases: 0,
            totalPaid: 0,
            remainingBalance: 0
          };
        }

        if (map[key].isFormal) return;

        const net = saleNetAmount(s);
        const paid = salePaidAmount(s);

        map[key].totalPurchases = roundMoney(map[key].totalPurchases + net);
        map[key].totalPaid = roundMoney(map[key].totalPaid + paid);
        map[key].remainingBalance = roundMoney(map[key].remainingBalance + (net - paid));
      });

      // Filter to only keep customers with positive outstanding balance
      let finalData = Object.values(map).filter(c => c.remainingBalance > 0);

      // Map days overdue onto the dataset
      finalData = finalData.map(c => {
        const oldestDate = oldestUnpaidMap[String(c._id)] || oldestUnpaidMap[String(c.name)];
        let daysOverdue = 0;
        if (oldestDate) {
          const timeDiff = today - oldestDate;
          daysOverdue = Math.max(0, Math.floor(timeDiff / (1000 * 60 * 60 * 24)));
        }
        return {
          ...c,
          daysOverdue
        };
      });

      setData(finalData);
    } catch (e) {
      console.error('Fetch Outstanding Error:', e);
      setError(e.response?.data?.message || 'Failed to fetch outstanding balances');
    } finally {
      setLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    fetchOutstanding();
  }, [fetchOutstanding]);

  const openWriteOff = (customer) => {
    setWriteOffTarget(customer);
    setWriteOffAmount(String(Math.max(0, Number(customer.remainingBalance) || 0)));
    setWriteOffReason('');
    setWriteOffError('');
  };

  const submitWriteOff = async () => {
    if (!writeOffTarget) return;
    setWriteOffSaving(true);
    setWriteOffError('');
    try {
      await API.post(`/customers/${writeOffTarget._id}/bad-debt-writeoff`, {
        amount: Number(writeOffAmount),
        reason: writeOffReason.trim(),
      });
      setWriteOffTarget(null);
      setNotice('Bad debt written off. Customer balance and accounting were updated.');
      await fetchOutstanding();
    } catch (requestError) {
      setWriteOffError(requestError.response?.data?.message || 'Could not write off this balance.');
    } finally {
      setWriteOffSaving(false);
    }
  };

  const openRegisterCustomer = (customer) => {
    setRegisterTarget(customer);
    setRegisterContact(customer.contact || '');
    setRegisterError('');
  };

  const submitRegisterCustomer = async () => {
    if (!registerTarget || !registerContact.trim()) return;
    setRegisterSaving(true);
    setRegisterError('');
    try {
      await API.post('/customers', {
        name: registerTarget.name,
        contact: registerContact.trim(),
        currentBalance: Number(registerTarget.remainingBalance) || 0,
        totalPurchases: Number(registerTarget.totalPurchases) || 0,
        totalPaid: Number(registerTarget.totalPaid) || 0,
      });
      setRegisterTarget(null);
      setNotice('Customer registered with the existing outstanding balance. You can now write it off.');
      await fetchOutstanding();
    } catch (requestError) {
      setRegisterError(requestError.response?.data?.message || 'Could not register this customer.');
    } finally {
      setRegisterSaving(false);
    }
  };

  // Calculations
  const totalOutstanding = useMemo(() => {
    return data.reduce((sum, c) => sum + (c.remainingBalance || 0), 0);
  }, [data]);

  const averageBalanceDue = useMemo(() => {
    if (data.length === 0) return 0;
    return totalOutstanding / data.length;
  }, [data, totalOutstanding]);

  // Dynamic sorting logic
  const handleRequestSort = (key) => {
    const isAsc = sortConfig.key === key && sortConfig.direction === 'asc';
    setSortConfig({ key, direction: isAsc ? 'desc' : 'asc' });
  };

  const sortedData = useMemo(() => {
    const sortableItems = [...data];
    if (sortConfig.key) {
      sortableItems.sort((a, b) => {
        let valA = a[sortConfig.key];
        let valB = b[sortConfig.key];

        // Handle undefined or null values gracefully
        if (valA === undefined || valA === null) valA = 0;
        if (valB === undefined || valB === null) valB = 0;

        if (typeof valA === 'string') {
          return sortConfig.direction === 'asc'
            ? valA.localeCompare(valB)
            : valB.localeCompare(valA);
        } else {
          return sortConfig.direction === 'asc'
            ? valA - valB
            : valB - valA;
        }
      });
    }
    return sortableItems;
  }, [data, sortConfig]);

  // Export to CSV Functionality
  const handleDownloadReport = () => {
    const headers = ['Customer', 'Contact', 'Total Purchases', 'Total Paid', 'Balance Due', 'Severity', 'Days Overdue'];
    const rows = sortedData.map(c => {
      const severity = c.remainingBalance > 50000 ? 'High' : (c.remainingBalance > 10000 ? 'Medium' : 'Low');
      return [
        c.name,
        c.contact || '-',
        c.totalPurchases || 0,
        c.totalPaid || 0,
        c.remainingBalance || 0,
        severity,
        c.daysOverdue || 0
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF'
      + [headers.join(','), ...rows.map(r => r.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'Outstanding_Balances_Report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Box sx={{ p: { xs: 1, md: 3 } }}>
      {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'error.main', display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <WarningAmberIcon sx={{ fontSize: 40 }} /> Outstanding Balances
          </Typography>
          <Typography variant="body2" color="text.secondary">Customers with unpaid invoices and pending dues</Typography>
        </Box>
        <Button 
          variant="contained" 
          color="primary" 
          startIcon={<FileDownloadIcon />}
          onClick={handleDownloadReport}
          disabled={data.length === 0}
        >
          Download Report
        </Button>
      </Box>

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={4}>
          <Paper elevation={3} sx={{ p: 3, borderRadius: 2, bgcolor: darkMode ? '#b71c1c' : '#ffebee', borderLeft: '6px solid red' }}>
            <Typography variant="subtitle2" gutterBottom>Total Amount Receivable</Typography>
            <Typography variant="h4" sx={{ fontWeight: 800, whiteSpace: 'nowrap', fontSize: { xs: '1.6rem', md: '2rem' } }}>{loading ? '—' : `${currencyPrefix()}${totalOutstanding.toLocaleString()}`}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper elevation={3} sx={{ p: 3, borderRadius: 2, bgcolor: darkMode ? '#333' : '#fff' }}>
            <Typography variant="subtitle2" gutterBottom>Outstanding Accounts</Typography>
            <Typography variant="h4" sx={{ fontWeight: 800, whiteSpace: 'nowrap', fontSize: { xs: '1.6rem', md: '2rem' } }}>{loading ? '—' : data.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper elevation={3} sx={{ p: 3, borderRadius: 2, bgcolor: darkMode ? '#0288d1' : '#e1f5fe', borderLeft: '6px solid #0288d1' }}>
            <Typography variant="subtitle2" gutterBottom>Average Balance Due</Typography>
            <Typography variant="h4" sx={{ fontWeight: 800, whiteSpace: 'nowrap', fontSize: { xs: '1.6rem', md: '2rem' } }}>{loading ? '—' : `${currencyPrefix()}${Math.round(averageBalanceDue).toLocaleString()}`}</Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* Table */}
      <Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden' }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 10 }}><CircularProgress /></Box>
        ) : error ? (
          <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>
        ) : (
          <TableContainer>
            <Table stickyHeader>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ fontWeight: 700 }}>
                    <TableSortLabel
                      active={sortConfig.key === 'name'}
                      direction={sortConfig.key === 'name' ? sortConfig.direction : 'asc'}
                      onClick={() => handleRequestSort('name')}
                    >
                      Customer
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Contact</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">
                    <TableSortLabel
                      active={sortConfig.key === 'totalPurchases'}
                      direction={sortConfig.key === 'totalPurchases' ? sortConfig.direction : 'asc'}
                      onClick={() => handleRequestSort('totalPurchases')}
                    >
                      Total Purchases
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">
                    <TableSortLabel
                      active={sortConfig.key === 'totalPaid'}
                      direction={sortConfig.key === 'totalPaid' ? sortConfig.direction : 'asc'}
                      onClick={() => handleRequestSort('totalPaid')}
                    >
                      Total Paid
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">
                    <TableSortLabel
                      active={sortConfig.key === 'remainingBalance'}
                      direction={sortConfig.key === 'remainingBalance' ? sortConfig.direction : 'desc'}
                      onClick={() => handleRequestSort('remainingBalance')}
                    >
                      Balance Due
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">
                    <TableSortLabel
                      active={sortConfig.key === 'daysOverdue'}
                      direction={sortConfig.key === 'daysOverdue' ? sortConfig.direction : 'desc'}
                      onClick={() => handleRequestSort('daysOverdue')}
                    >
                      Days Overdue
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">Severity</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sortedData.length > 0 ? sortedData.map((customer) => {
                  const severity = customer.remainingBalance > 50000 ? 'High' : (customer.remainingBalance > 10000 ? 'Medium' : 'Low');
                  const severityColor = severity === 'High' ? 'error' : (severity === 'Medium' ? 'warning' : 'info');
                  
                  return (
                    <TableRow key={customer._id} hover>
                      <TableCell sx={{ fontWeight: 600 }}>{customer.name}</TableCell>
                      <TableCell>{customer.contact || '-'}</TableCell>
                      <TableCell align="right">{currencyPrefix()}{(customer.totalPurchases || 0).toLocaleString()}</TableCell>
                      <TableCell align="right">{currencyPrefix()}{(customer.totalPaid || 0).toLocaleString()}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, color: 'error.main' }}>
                        {currencyPrefix()}{(customer.remainingBalance || 0).toLocaleString()}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600 }}>
                        {customer.daysOverdue || 0} {customer.daysOverdue === 1 ? 'day' : 'days'}
                      </TableCell>
                      <TableCell align="center">
                        <Chip label={severity} color={severityColor} size="small" />
                      </TableCell>
                      <TableCell align="center">
                        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                          <IconButton aria-label="View customer statement" color="primary" onClick={() => navigate(`../customer-statement/${customer._id}`)}>
                            <VisibilityIcon />
                          </IconButton>
                          {isAdmin && (customer.isFormal ? <Button size="small" variant="outlined" color="warning" startIcon={<MoneyOffIcon />} onClick={() => openWriteOff(customer)}>Write off</Button> : <Button size="small" variant="outlined" onClick={() => openRegisterCustomer(customer)}>Register customer</Button>)}
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                }) : (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 5 }}>
                      <Typography variant="body1" color="text.secondary">No outstanding balances found! Great job.</Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
      <Dialog open={Boolean(writeOffTarget)} onClose={() => !writeOffSaving && setWriteOffTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Write off customer debt?</DialogTitle>
        <DialogContent dividers>
          {writeOffError && <Alert severity="error" sx={{ mb: 2 }}>{writeOffError}</Alert>}
          <Typography sx={{ mb: 2 }}>
            This records an uncollectible receivable as <strong>Bad Debt Expense</strong>. It will reduce this customer's balance and Accounts Receivable. Inventory and the original sale remain unchanged.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Customer: {writeOffTarget?.name} · Current balance: {currencyPrefix()}{(Number(writeOffTarget?.remainingBalance) || 0).toLocaleString()}
          </Typography>
          <TextField label={`Amount to write off (${currencyPrefix().trim()})`} type="number" value={writeOffAmount} onChange={event => setWriteOffAmount(event.target.value)} inputProps={{ min: 0.01, max: writeOffTarget?.remainingBalance, step: '0.01' }} required fullWidth sx={{ mb: 2 }} />
          <TextField label="Reason / collection notes" value={writeOffReason} onChange={event => setWriteOffReason(event.target.value)} inputProps={{ maxLength: 500 }} multiline minRows={3} required fullWidth />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWriteOffTarget(null)} disabled={writeOffSaving}>Cancel</Button>
          <Button color="warning" variant="contained" onClick={submitWriteOff} disabled={writeOffSaving || !writeOffReason.trim() || !(Number(writeOffAmount) > 0) || Number(writeOffAmount) > Number(writeOffTarget?.remainingBalance)}>
            {writeOffSaving ? 'Saving…' : 'Confirm write-off'}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(registerTarget)} onClose={() => !registerSaving && setRegisterTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Register this customer</DialogTitle>
        <DialogContent dividers>
          {registerError && <Alert severity="error" sx={{ mb: 2 }}>{registerError}</Alert>}
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            This creates a customer ledger using the existing sales balance of {currencyPrefix()}{(Number(registerTarget?.remainingBalance) || 0).toLocaleString()}.
          </Typography>
          <TextField label="Customer name" value={registerTarget?.name || ''} fullWidth disabled sx={{ mb: 2 }} />
          <TextField label="Contact number" value={registerContact} onChange={event => setRegisterContact(event.target.value)} required fullWidth />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRegisterTarget(null)} disabled={registerSaving}>Cancel</Button>
          <Button variant="contained" onClick={submitRegisterCustomer} disabled={registerSaving || !registerContact.trim()}>{registerSaving ? 'Registering…' : 'Register customer'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default OutstandingBalances;
