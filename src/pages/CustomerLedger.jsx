import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Button, TextField, Grid, CircularProgress,
  Alert, Chip, IconButton, Tooltip, InputAdornment, MenuItem, Tabs, Tab,
  Dialog, DialogTitle, DialogContent, DialogActions
} from '@mui/material';
import { useDarkMode } from '../context/DarkModeContext';
import API from '../api/api';
import VisibilityIcon from '@mui/icons-material/Visibility';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import MoneyOffIcon from '@mui/icons-material/MoneyOff';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import AddPaymentModal from '../components/AddPaymentModal';
import { hasStaffPermission } from '../utils/staffPermissions';
import { toNumber, roundMoney, saleNetAmount, salePaidAmount, saleDueAmount } from '../utils/money';
import { currencyPrefix } from '../utils/businessProfile';

const DAY_MS = 1000 * 60 * 60 * 24;

const CustomerLedger = () => {
  const authUser = useSelector((state) => state.auth.user);
  const isAdmin = authUser?.role === 'admin';
  const canAddPayment = hasStaffPermission(authUser, 'customerLedger', 'create');
  const { darkMode } = useDarkMode();
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [selectedSellerId, setSelectedSellerId] = useState('all');
  const [loading, setLoading] = useState(false);
  const [sellersLoading, setSellersLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All'); // 'All', 'Outstanding', 'Clear'
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [writeOffTarget, setWriteOffTarget] = useState(null);
  const [writeOffAmount, setWriteOffAmount] = useState('');
  const [writeOffReason, setWriteOffReason] = useState('');
  const [writeOffError, setWriteOffError] = useState('');
  const [writeOffSaving, setWriteOffSaving] = useState(false);
  const [writeOffNotice, setWriteOffNotice] = useState('');
  const [registerTarget, setRegisterTarget] = useState(null);
  const [registerContact, setRegisterContact] = useState('');
  const [registerSaving, setRegisterSaving] = useState(false);
  const [registerError, setRegisterError] = useState('');
  const [overdueMap, setOverdueMap] = useState({});

  const fetchSellers = useCallback(async () => {
    if (!isAdmin) {
      setSellers([]);
      return;
    }
    setSellersLoading(true);
    try {
      const res = await API.get('/users/sellers');
      setSellers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to fetch sellers:', err);
    } finally {
      setSellersLoading(false);
    }
  }, [isAdmin]);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const currentUserId = authUser?._id || authUser?.id || null;
      const currentUserRole = authUser?.role || null;

      let formalCustomers = [];
      try {
        const res = await API.get('/customers');
        formalCustomers = Array.isArray(res.data) ? res.data : [];
      } catch (e) {
        console.error('Backend /customers fetch failed, falling back to sales aggregation:', e);
      }

      // If user is seller/staff, fetch only their own sales
      // Also filter by selected seller tab if admin
      let allSales = [];
      try {
        let url = '/sales';
        const params = new URLSearchParams();
        
        // If staff, only show their own sales
        if (currentUserRole === 'staff' && currentUserId) {
          params.append('sellerId', currentUserId);
        }
        // If admin and specific seller selected, filter by that seller
        else if (currentUserRole === 'admin' && selectedSellerId !== 'all') {
          params.append('sellerId', selectedSellerId);
        }
        
        if (params.toString()) {
          url += `?${params.toString()}`;
        }
        
        const salesRes = await API.get(url);
        allSales = Array.isArray(salesRes.data) ? salesRes.data : [];
      } catch (err) {
        console.error('Failed to fetch sales for overdue computation:', err);
      }

      // Compute >30 days overdue map
      const tempOverdueMap = {};
      const today = new Date();
      allSales.forEach(s => {
        const status = (s.paymentStatus || '').toLowerCase();
        // Only invoices that still have money owing; measured from the due date
        // when one exists (credit sales), otherwise from the invoice date.
        const isUnpaid = status !== 'paid' && status !== 'clear' && saleDueAmount(s) > 0;
        if (isUnpaid) {
          const referenceDate = new Date(s.dueDate ?? s.date ?? s.createdAt);
          if (Number.isNaN(referenceDate.getTime())) return;
          const daysDiff = Math.floor((today - referenceDate) / DAY_MS);
          if (daysDiff > 30) {
            const custId = s.customerId?._id || s.customerId || s.customerName;
            tempOverdueMap[String(custId)] = true;
          }
        }
      });
      setOverdueMap(tempOverdueMap);

      // Dynamically merge formal customers and derived customers from sales
      const map = {};
      
      // 1. Initialize map with formal customers
      formalCustomers.forEach(c => {
        const idStr = String(c._id);
        map[idStr] = {
          _id: c._id,
          name: c.name,
          contact: c.contact || '',
          totalPurchases: toNumber(c.totalPurchases),
          totalPaid: toNumber(c.totalPaid),
          remainingBalance: toNumber(c.currentBalance ?? c.remainingBalance ?? c.previousDue ?? 0),
          previousDue: toNumber(c.previousDue),
          isDerived: false,
          hasSalesWithSeller: false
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
          // Check if a formal customer name matches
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
            remainingBalance: 0,
            previousDue: 0,
            isDerived: true,
            hasSalesWithSeller: false
          };
        }

        // Registered customer balances already include sales and payments.
        // Avoid counting those sales a second time on top of currentBalance.
        if (!map[key].isDerived) {
          map[key].hasSalesWithSeller = true;
          return;
        }

        const net = saleNetAmount(s);
        const paid = salePaidAmount(s);

        map[key].totalPurchases = roundMoney(map[key].totalPurchases + net);
        map[key].totalPaid = roundMoney(map[key].totalPaid + paid);
        map[key].remainingBalance = roundMoney(map[key].remainingBalance + (net - paid));
        map[key].hasSalesWithSeller = true;
      });

      // Only keep customers with sales for the current scope: staff see their own,
      // and an admin on a specific seller tab sees that seller's customers.
      // Note: a registered customer's balance is still the customer's overall balance.
      let finalCustomers = Object.values(map);
      if (currentUserRole === 'staff' || (currentUserRole === 'admin' && selectedSellerId !== 'all')) {
        finalCustomers = finalCustomers.filter(c => c.hasSalesWithSeller);
      }

      setCustomers(finalCustomers);
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to fetch customers');
    } finally {
      setLoading(false);
    }
  }, [selectedSellerId, authUser]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  useEffect(() => {
    fetchSellers();
  }, [fetchSellers]);

  // Apply filters
  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      const matchesSearch = c.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            c.contact?.includes(searchQuery);
      if (!matchesSearch) return false;

      if (statusFilter === 'Outstanding') return c.remainingBalance > 0;
      if (statusFilter === 'Clear') return c.remainingBalance <= 0;
      return true;
    });
  }, [customers, searchQuery, statusFilter]);

  // Global summary statistics
  const stats = useMemo(() => {
    return {
      // Advances (negative balances) are not receivables; don't let them offset dues.
      totalReceivable: roundMoney(customers.reduce((sum, c) => sum + Math.max(0, toNumber(c.remainingBalance)), 0)),
      totalCustomers: customers.length,
      outstandingCount: customers.filter(c => (c.remainingBalance || 0) > 0).length
    };
  }, [customers]);

  // Filtered total receivable
  const filteredTotalReceivable = useMemo(() => {
    return roundMoney(filteredCustomers.reduce((sum, c) => sum + Math.max(0, toNumber(c.remainingBalance)), 0));
  }, [filteredCustomers]);

  const handleAddPayment = (customer) => {
    setSelectedCustomer(customer);
    setPaymentModalOpen(true);
  };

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
        amount: Number(writeOffAmount), reason: writeOffReason.trim(),
      });
      setWriteOffTarget(null);
      setWriteOffNotice('Bad debt written off and recorded in the customer ledger.');
      await fetchCustomers();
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
      setWriteOffNotice('Customer registered with the existing outstanding balance.');
      await fetchCustomers();
    } catch (requestError) {
      setRegisterError(requestError.response?.data?.message || 'Could not register this customer.');
    } finally {
      setRegisterSaving(false);
    }
  };

  return (
    <Box sx={{ p: { xs: 1, md: 3 } }}>
      {/* Header & Stats */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'primary.main', display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <AccountBalanceWalletIcon sx={{ fontSize: 40 }} /> Customer Ledger
          </Typography>
          <Typography variant="body2" color="text.secondary">Manage customer balances and payment history</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button variant="contained" startIcon={<RefreshIcon />} onClick={fetchCustomers} disabled={loading}>
            Refresh
          </Button>
        </Box>
      </Box>
      {writeOffNotice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setWriteOffNotice('')}>{writeOffNotice}</Alert>}

      {/* Seller Tabs - Only show for admin users */}
      {!sellersLoading && sellers.length > 0 && (
        <Paper elevation={2} sx={{ mb: 3, borderRadius: 2 }}>
          <Tabs
            value={selectedSellerId}
            onChange={(e, newValue) => setSelectedSellerId(newValue)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              '& .MuiTab-root': {
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '0.95rem',
                minHeight: 48
              }
            }}
          >
            <Tab label="All Sellers" value="all" />
            {sellers.map((seller) => (
              <Tab 
                key={seller._id} 
                label={seller.name || seller.username || seller.email} 
                value={seller._id}
              />
            ))}
          </Tabs>
        </Paper>
      )}

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={4}>
          <Paper elevation={3} sx={{ p: 3, borderRadius: 2, textAlign: 'center', background: darkMode ? 'linear-gradient(135deg, #0d47a1 0%, #1565c0 100%)' : 'linear-gradient(135deg, #e3f2fd 0%, #bbdefb 100%)' }}>
            <Typography variant="overline" display="block" gutterBottom>Total Receivable</Typography>
            <Typography variant="h4" sx={{ fontWeight: 800, whiteSpace: 'nowrap', fontSize: { xs: '1.6rem', md: '2rem' } }}>{loading ? '—' : `${currencyPrefix()}${stats.totalReceivable.toLocaleString()}`}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper elevation={3} sx={{ p: 3, borderRadius: 2, textAlign: 'center', background: darkMode ? 'linear-gradient(135deg, #1b5e20 0%, #2e7d32 100%)' : 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)' }}>
            <Typography variant="overline" display="block" gutterBottom>Total Customers</Typography>
            <Typography variant="h4" sx={{ fontWeight: 800, whiteSpace: 'nowrap', fontSize: { xs: '1.6rem', md: '2rem' } }}>{loading ? '—' : stats.totalCustomers}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper elevation={3} sx={{ p: 3, borderRadius: 2, textAlign: 'center', background: darkMode ? 'linear-gradient(135deg, #b71c1c 0%, #d32f2f 100%)' : 'linear-gradient(135deg, #ffebee 0%, #ffcdd2 100%)' }}>
            <Typography variant="overline" display="block" gutterBottom>Outstanding Accounts</Typography>
            <Typography variant="h4" sx={{ fontWeight: 800, whiteSpace: 'nowrap', fontSize: { xs: '1.6rem', md: '2rem' } }}>{loading ? '—' : stats.outstandingCount}</Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* Search & Filters Table */}
      <Paper elevation={2} sx={{ p: 2, borderRadius: 2 }}>
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={8}>
            <TextField
              fullWidth
              placeholder="Search by customer name or contact..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              select
              label="Status Filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <MenuItem value="All">All Customers</MenuItem>
              <MenuItem value="Outstanding">Outstanding Dues</MenuItem>
              <MenuItem value="Clear">Clear / No Dues</MenuItem>
            </TextField>
          </Grid>
        </Grid>

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 5 }}><CircularProgress /></Box>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Customer Name</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Contact</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Total Purchases</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Total Paid</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Remaining Balance</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">Status</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredCustomers.length > 0 ? (
                  <>
                    {filteredCustomers.map((customer) => {
                      const isOverdue30 = overdueMap[String(customer._id)] || overdueMap[String(customer.name)];
                      return (
                        <TableRow key={customer._id} hover>
                          <TableCell sx={{ fontWeight: 600 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              {customer.name}
                              {isOverdue30 && (
                                <Tooltip title="Has invoices overdue by more than 30 days">
                                  <Chip
                                    label="Overdue >30d"
                                    color="error"
                                    size="small"
                                    icon={<WarningAmberIcon style={{ fontSize: 14 }} />}
                                    sx={{ fontWeight: 'bold', height: 20, fontSize: '0.65rem' }}
                                  />
                                </Tooltip>
                              )}
                            </Box>
                          </TableCell>
                          <TableCell>{customer.contact || '-'}</TableCell>
                          <TableCell align="right">{currencyPrefix()}{(customer.totalPurchases || 0).toLocaleString()}</TableCell>
                          <TableCell align="right">{currencyPrefix()}{(customer.totalPaid || 0).toLocaleString()}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700, color: customer.remainingBalance > 0 ? 'error.main' : 'success.main' }}>
                            {currencyPrefix()}{(customer.remainingBalance || 0).toLocaleString()}
                          </TableCell>
                          <TableCell align="center">
                            <Chip 
                              label={customer.remainingBalance > 0 ? 'Outstanding' : 'Clear'} 
                              color={customer.remainingBalance > 0 ? 'error' : 'success'}
                              size="small"
                              variant="outlined"
                            />
                          </TableCell>
                          <TableCell align="center">
                            <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1 }}>
                              <Tooltip title="View Statement">
                                <IconButton color="primary" onClick={() => navigate(`../customer-statement/${customer._id}`)}>
                                  <VisibilityIcon />
                                </IconButton>
                              </Tooltip>
                              {canAddPayment && <Tooltip title="Add Payment">
                                <IconButton color="success" onClick={() => handleAddPayment(customer)}>
                                  <AddIcon />
                                </IconButton>
                              </Tooltip>}
                              {isAdmin && (customer.isDerived ? <Button size="small" variant="outlined" onClick={() => openRegisterCustomer(customer)}>Register customer</Button> : <Button size="small" color="warning" variant="outlined" startIcon={<MoneyOffIcon />} disabled={!(customer.remainingBalance > 0)} onClick={() => openWriteOff(customer)}>Write off</Button>)}
                            </Box>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    
                    {/* Summary row at the bottom of the table representing total receivable of filtered customers */}
                    <TableRow sx={{ bgcolor: darkMode ? '#1c1c1c' : '#f5f5f5', fontWeight: 'bold' }}>
                      <TableCell colSpan={2} sx={{ fontWeight: 800 }}>Total Filtered Receivable</TableCell>
                      <TableCell align="right" colSpan={3} sx={{ fontWeight: 800, color: filteredTotalReceivable > 0 ? 'error.main' : 'success.main', fontSize: '1.05rem' }}>
                        {currencyPrefix()}{filteredTotalReceivable.toLocaleString()}
                      </TableCell>
                      <TableCell colSpan={2} />
                    </TableRow>
                  </>
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 3 }}>
                      <Typography variant="body1" color="text.secondary">No customers found</Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {/* Payment Modal */}
      <Dialog open={Boolean(writeOffTarget)} onClose={() => !writeOffSaving && setWriteOffTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Write off customer debt?</DialogTitle>
        <DialogContent dividers>
          {writeOffError && <Alert severity="error" sx={{ mb: 2 }}>{writeOffError}</Alert>}
          <Typography sx={{ mb: 2 }}>This records an uncollectible receivable as Bad Debt Expense and reduces Accounts Receivable. The original sale and inventory stay unchanged.</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Customer: {writeOffTarget?.name} · Balance: {currencyPrefix()}{(Number(writeOffTarget?.remainingBalance) || 0).toLocaleString()}</Typography>
          <TextField label={`Amount to write off (${currencyPrefix().trim()})`} type="number" value={writeOffAmount} onChange={event => setWriteOffAmount(event.target.value)} inputProps={{ min: 0.01, max: writeOffTarget?.remainingBalance, step: '0.01' }} required fullWidth sx={{ mb: 2 }} />
          <TextField label="Reason / collection notes" value={writeOffReason} onChange={event => setWriteOffReason(event.target.value)} inputProps={{ maxLength: 500 }} multiline minRows={3} required fullWidth />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWriteOffTarget(null)} disabled={writeOffSaving}>Cancel</Button>
          <Button color="warning" variant="contained" onClick={submitWriteOff} disabled={writeOffSaving || !writeOffReason.trim() || !(Number(writeOffAmount) > 0) || Number(writeOffAmount) > Number(writeOffTarget?.remainingBalance)}>{writeOffSaving ? 'Saving…' : 'Confirm write-off'}</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(registerTarget)} onClose={() => !registerSaving && setRegisterTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Register this customer</DialogTitle>
        <DialogContent dividers>
          {registerError && <Alert severity="error" sx={{ mb: 2 }}>{registerError}</Alert>}
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            This creates a customer ledger with the existing sales balance of {currencyPrefix()}{(Number(registerTarget?.remainingBalance) || 0).toLocaleString()}.
          </Typography>
          <TextField label="Customer name" value={registerTarget?.name || ''} fullWidth disabled sx={{ mb: 2 }} />
          <TextField label="Contact number" value={registerContact} onChange={event => setRegisterContact(event.target.value)} required fullWidth />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRegisterTarget(null)} disabled={registerSaving}>Cancel</Button>
          <Button variant="contained" onClick={submitRegisterCustomer} disabled={registerSaving || !registerContact.trim()}>{registerSaving ? 'Registering…' : 'Register customer'}</Button>
        </DialogActions>
      </Dialog>
      {paymentModalOpen && (
        <AddPaymentModal 
          open={paymentModalOpen} 
          onClose={() => {
            setPaymentModalOpen(false);
            fetchCustomers();
          }} 
          customer={selectedCustomer}
        />
      )}
    </Box>
  );
};

export default CustomerLedger;
