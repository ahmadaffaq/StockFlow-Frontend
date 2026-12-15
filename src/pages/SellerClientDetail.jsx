import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Avatar, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, IconButton,
  InputAdornment, LinearProgress, Link, MenuItem, Paper, Skeleton, Tab, Table, TableBody, TableCell, TableContainer,
  TableFooter, TableHead, TablePagination, TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
  useMediaQuery,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import AddCardOutlinedIcon from '@mui/icons-material/AddCardOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import API from '../api/api';
import AddPaymentModal from '../components/AddPaymentModal';
import DownloadPdfButton from '../components/DownloadPdfButton';
import { StatCard } from '../components/receivables/ReceivableUi';
import {
  breakdown, groupClients, invoiceDue, invoicePaid, itemsSummary, paymentsOf, refundsOf, saleDate, totalsOf, warrantyOf,
} from '../utils/clientStats';
import { formatMoney, hasFeature } from '../utils/businessProfile';
import { endOfLocalDay, saleNetAmount, startOfLocalDay } from '../utils/money';
import { hasStaffPermission } from '../utils/staffPermissions';
import { downloadReportPdf, pdfDate, pdfMoney } from '../utils/reportPdf';
import { generateInvoiceHTML } from '../utils/invoiceUtils';

const shortDate = (date) => (date ? date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const invoiceNo = (sale) => sale.invoiceNumber || String(sale._id).slice(-6).toUpperCase();
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
const monthLabel = (key) => (key.length === 7 ? new Date(`${key}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : key);

const STATUS_FILTERS = ['All', 'Paid', 'Partial', 'Unpaid', 'Credit'];
const statusMatches = (sale, filter) => {
  if (filter === 'All') return true;
  const status = String(sale.paymentStatus || '').toLowerCase();
  if (filter === 'Partial') return status.includes('partial');
  return status === filter.toLowerCase();
};

function StatusChip({ sale }) {
  const due = invoiceDue(sale);
  const status = String(sale.paymentStatus || '').toLowerCase();
  if (status === 'paid' || due <= 0) return <Chip label="Paid" size="small" color="success" variant="outlined" />;
  if (status === 'credit') return <Chip label="Credit" size="small" color="info" variant="outlined" />;
  if (invoicePaid(sale) > 0) return <Chip label="Partial" size="small" color="warning" variant="outlined" />;
  return <Chip label="Unpaid" size="small" color="error" variant="outlined" />;
}

function WarrantyChip({ warranty }) {
  if (!warranty) return <Typography variant="caption" color="text.disabled">—</Typography>;
  const claims = warranty.claims.length
    ? warranty.claims.map((claim) => `${claim.name}: ${claim.quantity} pcs claimed`).join(' · ')
    : 'No warranty claims on this invoice';
  return (
    <Tooltip title={claims}>
      <Chip
        size="small"
        variant="outlined"
        color={warranty.active ? 'success' : 'default'}
        label={warranty.until ? (warranty.active ? `Until ${shortDate(warranty.until)}` : 'Expired') : `${warranty.claims.length} claim(s)`}
      />
    </Tooltip>
  );
}

const SellerClientDetail = ({ sellerId: propSellerId }) => {
  const { sellerId: routeSellerId } = useParams();
  const authUser = useSelector((state) => state.auth.user);
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('md'));
  const isAdmin = authUser?.role === 'admin';
  const rawSeller = propSellerId ?? routeSellerId ?? authUser?._id ?? authUser?.id;
  const sellerId = rawSeller && typeof rawSeller === 'object' ? (rawSeller._id || rawSeller.id) : (rawSeller ? String(rawSeller).trim() : '');
  const isSelf = String(sellerId) === String(authUser?._id ?? authUser?.id ?? '');
  const canPay = isAdmin || hasStaffPermission(authUser, 'sales', 'update') || hasStaffPermission(authUser, 'customerLedger', 'create');
  const showStatement = hasFeature('customerLedger') && (isAdmin || hasStaffPermission(authUser, 'customerLedger', 'read'));
  const base = isAdmin ? '/admin' : '/seller';

  const [state, setState] = useState({ loading: true, error: '', sales: [], products: [], sellers: [], customers: [] });
  const [search, setSearch] = useState('');
  const [clientSort, setClientSort] = useState('invoiced');
  const [selectedKey, setSelectedKey] = useState(null);
  const [tab, setTab] = useState('invoices');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [range, setRange] = useState({ from: '', to: '' });
  const [page, setPage] = useState(0);
  const [period, setPeriod] = useState('month');
  const [preview, setPreview] = useState(null);
  const [payment, setPayment] = useState(null);
  const [deleting, setDeleting] = useState({ open: false, busy: false, error: '' });
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!sellerId) {
      setState({ loading: false, error: 'No seller selected. Open a seller from the staff list.', sales: [], products: [], sellers: [], customers: [] });
      return;
    }
    setState((current) => ({ ...current, loading: true, error: '' }));
    const [salesResult, productsResult, sellersResult, customersResult] = await Promise.allSettled([
      API.get(`/sales?sellerId=${encodeURIComponent(sellerId)}`),
      API.get('/products'),
      isAdmin ? API.get('/users/sellers') : Promise.resolve({ data: [] }),
      // Registered customers keep their phone and email on the customer record.
      API.get('/customers'),
    ]);
    const list = (result) => (result.status === 'fulfilled' && Array.isArray(result.value?.data) ? result.value.data : []);
    if (salesResult.status === 'rejected') {
      setState({ loading: false, error: salesResult.reason?.response?.data?.message || 'Could not load this seller’s invoices.', sales: [], products: [], sellers: [], customers: [] });
      return;
    }
    // The server filters by seller; keep this check in case an older API ignores the filter.
    const sales = list(salesResult).filter((sale) => String(sale.sellerId?._id ?? sale.sellerId) === String(sellerId));
    setState({ loading: false, error: '', sales, products: list(productsResult), sellers: list(sellersResult), customers: list(customersResult) });
  }, [sellerId, isAdmin]);

  useEffect(() => { load(); }, [load]);

  const productsById = useMemo(() => new Map(state.products.map((product) => [String(product._id), product])), [state.products]);
  const clients = useMemo(() => {
    const records = new Map(state.customers.map((customer) => [String(customer._id), customer]));
    return groupClients(state.sales).map((item) => {
      const record = item.registered ? records.get(String(item.customerId)) : null;
      return record ? { ...item, name: record.name || item.name, contact: record.contact || item.contact, email: record.email || item.email } : item;
    });
  }, [state.sales, state.customers]);
  const overall = useMemo(() => totalsOf(state.sales), [state.sales]);
  const seller = state.sellers.find((item) => String(item._id) === String(sellerId));
  const sellerName = isSelf ? 'My clients' : `${seller?.name || seller?.username || 'Staff member'}’s clients`;

  const visibleClients = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = clients.filter((client) => !query || client.name.toLowerCase().includes(query) || client.contact.toLowerCase().includes(query));
    if (clientSort === 'due') return [...list].sort((a, b) => b.due - a.due || b.invoiced - a.invoiced);
    if (clientSort === 'recent') return [...list].sort((a, b) => (b.lastSale?.getTime() ?? 0) - (a.lastSale?.getTime() ?? 0));
    if (clientSort === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [clients, search, clientSort]);

  const client = clients.find((item) => item.key === selectedKey) || null;

  useEffect(() => { setPage(0); }, [selectedKey, invoiceSearch, statusFilter, range]);
  // Keep the selection after a reload; drop it if the client is gone.
  useEffect(() => {
    if (selectedKey && !clients.some((item) => item.key === selectedKey)) setSelectedKey(null);
  }, [clients, selectedKey]);

  const filteredInvoices = useMemo(() => {
    if (!client) return [];
    const query = invoiceSearch.trim().toLowerCase();
    const from = range.from ? startOfLocalDay(range.from) : null;
    const to = range.to ? endOfLocalDay(range.to) : null;
    return client.invoices.filter((sale) => {
      const date = saleDate(sale);
      if (from && (!date || date < from)) return false;
      if (to && (!date || date > to)) return false;
      if (!statusMatches(sale, statusFilter)) return false;
      if (query && !invoiceNo(sale).toLowerCase().includes(query) && !String(sale._id).toLowerCase().includes(query)) return false;
      return true;
    });
  }, [client, invoiceSearch, statusFilter, range]);

  const filteredTotals = useMemo(() => totalsOf(filteredInvoices), [filteredInvoices]);
  const payments = useMemo(() => (client ? paymentsOf(client.invoices) : []), [client]);
  const refunds = useMemo(() => (client ? refundsOf(client.invoices) : []), [client]);
  const periods = useMemo(() => (client ? breakdown(client.invoices, period) : []), [client, period]);
  const filtersActive = Boolean(invoiceSearch || statusFilter !== 'All' || range.from || range.to);

  const statementPath = client
    ? `${base}/customer-statement/${encodeURIComponent(client.registered ? client.customerId : `walkin:${client.name.trim().toLowerCase()}`)}`
    : '';

  const openPreview = (sale) => setPreview({ sale, html: generateInvoiceHTML(sale, state.products) });
  const printPreview = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(preview.html);
    win.document.close();
    setTimeout(() => win.print(), 300);
  };

  const downloadClientsPdf = () => downloadReportPdf({
    title: 'Clients',
    subtitle: `${sellerName} · ${clients.length} clients`,
    fileName: 'clients',
    orientation: 'landscape',
    summary: [
      { label: 'Clients', value: String(clients.length) },
      { label: 'Invoiced', value: pdfMoney(overall.invoiced) },
      { label: 'Collected', value: pdfMoney(overall.paid), tone: 'good' },
      { label: 'Still due', value: pdfMoney(overall.due), tone: overall.due > 0 ? 'bad' : 'good' },
    ],
    sections: [{
      head: ['Client', 'Contact', 'Invoices', 'Invoiced', 'Paid', 'Due', 'Refunds', 'Last sale'],
      body: visibleClients.map((item) => [
        `${item.name}${item.registered ? '' : ' (walk-in)'}`, item.contact || '-', String(item.invoiceCount),
        pdfMoney(item.invoiced), pdfMoney(item.paid), pdfMoney(item.due), item.refunds ? pdfMoney(item.refunds) : '-',
        item.lastSale ? pdfDate(item.lastSale) : '-',
      ]),
      foot: ['Total', '', String(overall.invoiceCount), pdfMoney(overall.invoiced), pdfMoney(overall.paid), pdfMoney(overall.due), pdfMoney(overall.refunds), ''],
      money: [2, 3, 4, 5, 6],
    }],
    note: 'Amounts are this seller’s invoices only. Invoiced is after discounts and refunds; paid excludes cash change.',
  });

  const downloadClientPdf = () => downloadReportPdf({
    title: 'Client Invoices',
    subtitle: `${client.name}${client.contact ? ` · ${client.contact}` : ''} · ${isSelf ? 'My sales' : seller?.username || 'Staff'}${filtersActive ? ' · filtered' : ''}`,
    fileName: `client-${client.name}`,
    orientation: 'landscape',
    summary: [
      { label: 'Invoices', value: String(filteredTotals.invoiceCount) },
      { label: 'Invoiced', value: pdfMoney(filteredTotals.invoiced) },
      { label: 'Paid', value: pdfMoney(filteredTotals.paid), tone: 'good' },
      { label: 'Due', value: pdfMoney(filteredTotals.due), tone: filteredTotals.due > 0 ? 'bad' : 'good' },
    ],
    sections: [
      {
        heading: 'Invoices',
        head: ['Invoice', 'Date', 'Items', 'Total', 'Paid', 'Due', 'Status'],
        body: filteredInvoices.map((sale) => [
          `#${invoiceNo(sale)}`, pdfDate(saleDate(sale)), itemsSummary(sale) || '-', pdfMoney(saleNetAmount(sale)),
          pdfMoney(invoicePaid(sale)), pdfMoney(invoiceDue(sale)), sale.paymentStatus || '-',
        ]),
        foot: ['Total', '', '', pdfMoney(filteredTotals.invoiced), pdfMoney(filteredTotals.paid), pdfMoney(filteredTotals.due), ''],
        money: [3, 4, 5],
        widths: { 0: 24, 1: 24, 2: 90 },
      },
      ...(payments.length ? [{
        heading: 'Payments received',
        head: ['Date', 'Invoice', 'Type', 'Method', 'Amount'],
        body: payments.map((item) => [item.date ? pdfDate(item.date) : '-', `#${item.invoice}`, item.kind, item.method, pdfMoney(item.amount)]),
        money: [4],
      }] : []),
    ],
  });

  const deleteClient = async () => {
    setDeleting((current) => ({ ...current, busy: true, error: '' }));
    try {
      await API.delete(`/customers/delete-client?name=${encodeURIComponent(client.name)}&contact=${encodeURIComponent(client.contact || '')}`);
      setDeleting({ open: false, busy: false, error: '' });
      setSelectedKey(null);
      setNotice(`${client.name} and their invoices were deleted.`);
      load();
    } catch (error) {
      setDeleting({ open: true, busy: false, error: error.response?.data?.message || 'Could not delete this client.' });
    }
  };

  // ---------- Render ----------
  const header = (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2, flexWrap: 'wrap', mb: 3 }}>
      <Box>
        {isAdmin && (
          <Button component={RouterLink} to="/admin/seller-clients" startIcon={<ArrowBackIcon />} size="small" sx={{ mb: 0.5, ml: -0.5 }}>Staff & clients</Button>
        )}
        <Typography variant="h5" sx={{ fontWeight: 800 }}>{sellerName}</Typography>
        <Typography variant="body2" color="text.secondary">Invoices, payments and refunds for each client{isSelf ? ' you sold to' : ' of this seller'}.</Typography>
      </Box>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Tooltip title="Refresh">
          <span><IconButton onClick={load} disabled={state.loading} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh"><RefreshIcon /></IconButton></span>
        </Tooltip>
        <DownloadPdfButton onDownload={downloadClientsPdf} disabled={state.loading || clients.length === 0} label="Clients PDF" />
      </Box>
    </Box>
  );

  const clientList = (
    <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden', display: 'flex', flexDirection: 'column', height: { md: 'calc(100vh - 230px)' }, minHeight: { md: 520 } }}>
      <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
        <TextField
          size="small" placeholder="Search name or phone" value={search} onChange={(event) => setSearch(event.target.value)}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
        />
        <TextField select size="small" label="Sort clients" value={clientSort} onChange={(event) => setClientSort(event.target.value)}>
          <MenuItem value="invoiced">Biggest buyers</MenuItem>
          <MenuItem value="due">Most still due</MenuItem>
          <MenuItem value="recent">Latest sale</MenuItem>
          <MenuItem value="name">Name A–Z</MenuItem>
        </TextField>
      </Box>
      <Divider />
      <Box sx={{ overflowY: 'auto', flex: 1, maxHeight: { xs: 360, md: 'none' } }}>
        {visibleClients.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>{clients.length ? 'No client matches your search.' : 'No sales yet.'}</Typography>
        ) : visibleClients.map((item) => {
          const active = item.key === selectedKey;
          return (
            <Box
              key={item.key}
              component="button"
              type="button"
              onClick={() => { setSelectedKey(item.key); setTab('invoices'); }}
              sx={{
                width: '100%', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer', border: 0,
                borderBottom: 1, borderColor: 'divider', px: 1.5, py: 1.25, display: 'flex', gap: 1.25, alignItems: 'center',
                bgcolor: active ? alpha(theme.palette.primary.main, 0.12) : 'transparent',
                borderLeft: `3px solid ${active ? theme.palette.primary.main : 'transparent'}`,
                '&:hover': { bgcolor: active ? alpha(theme.palette.primary.main, 0.16) : 'action.hover' },
              }}
            >
              <Avatar sx={{ width: 34, height: 34, fontSize: '0.8rem', fontWeight: 700, color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.12) }}>{initials(item.name)}</Avatar>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }} noWrap>{item.name}</Typography>
                  <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', whiteSpace: 'nowrap' }}>{formatMoney(item.invoiced)}</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'center' }}>
                  <Typography variant="caption" color="text.secondary" noWrap>{item.contact || 'No contact'} · {item.invoiceCount} inv.</Typography>
                  {item.due > 0
                    ? <Typography variant="caption" sx={{ color: 'error.main', fontWeight: 700, whiteSpace: 'nowrap' }}>{formatMoney(item.due)} due</Typography>
                    : <Typography variant="caption" sx={{ color: 'success.main', fontWeight: 600 }}>Paid up</Typography>}
                </Box>
              </Box>
            </Box>
          );
        })}
      </Box>
      <Box sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary">{visibleClients.length} of {clients.length} clients</Typography>
      </Box>
    </Paper>
  );

  const invoicesTab = client && (
    <>
      <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" placeholder="Invoice no." value={invoiceSearch} onChange={(event) => setInvoiceSearch(event.target.value)} sx={{ flex: '1 1 160px' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
        <TextField select size="small" label="Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} sx={{ minWidth: 130 }}>
          {STATUS_FILTERS.map((option) => <MenuItem key={option} value={option}>{option}</MenuItem>)}
        </TextField>
        <TextField size="small" type="date" label="From" value={range.from} onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))} InputLabelProps={{ shrink: true }} />
        <TextField size="small" type="date" label="To" value={range.to} onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))} InputLabelProps={{ shrink: true }} />
        {filtersActive && <Button size="small" onClick={() => { setInvoiceSearch(''); setStatusFilter('All'); setRange({ from: '', to: '' }); }}>Clear</Button>}
      </Box>
      <Divider />
      {filteredInvoices.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>No invoices match these filters.</Typography>
      ) : isPhone ? (
        <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
          {filteredInvoices.slice(page * 10, page * 10 + 10).map((sale) => (
            <Paper key={sale._id} variant="outlined" sx={{ p: 1.25, borderRadius: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700 }}>#{invoiceNo(sale)}</Typography>
                  <Typography variant="caption" color="text.secondary">{shortDate(saleDate(sale))}</Typography>
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                  <Typography sx={{ fontWeight: 700 }}>{formatMoney(saleNetAmount(sale))}</Typography>
                  <StatusChip sale={sale} />
                </Box>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>{itemsSummary(sale) || 'No items'}</Typography>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1 }}>
                <Typography variant="caption">Paid {formatMoney(invoicePaid(sale))} · <Box component="span" sx={{ color: invoiceDue(sale) > 0 ? 'error.main' : 'text.secondary', fontWeight: 700 }}>Due {formatMoney(invoiceDue(sale))}</Box></Typography>
                <Box>
                  <IconButton size="small" onClick={() => openPreview(sale)} aria-label="Preview invoice"><VisibilityOutlinedIcon fontSize="small" /></IconButton>
                  {canPay && invoiceDue(sale) > 0 && <IconButton size="small" color="success" onClick={() => setPayment({ invoice: sale })} aria-label="Pay this invoice"><AddCardOutlinedIcon fontSize="small" /></IconButton>}
                </Box>
              </Box>
            </Paper>
          ))}
        </Box>
      ) : (
        <TableContainer>
          <Table size="small" sx={{ '& td, & th': { py: 1.1 } }}>
            <TableHead>
              <TableRow>
                {['Invoice', 'Date', 'Items', 'Total', 'Paid', 'Due', 'Status', 'Warranty', ''].map((label, index) => (
                  <TableCell key={index} align={index >= 3 && index <= 5 ? 'right' : index >= 6 ? 'center' : 'left'} sx={{ fontWeight: 700, color: 'text.secondary', whiteSpace: 'nowrap' }}>{label}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredInvoices.slice(page * 10, page * 10 + 10).map((sale) => (
                <TableRow key={sale._id} hover>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <Link component={RouterLink} to={`${base}/sales-report?highlight=${encodeURIComponent(sale._id)}`} underline="hover">#{invoiceNo(sale)}</Link>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{shortDate(saleDate(sale))}</TableCell>
                  <TableCell sx={{ maxWidth: 260, color: 'text.secondary' }}>
                    <Typography variant="body2" noWrap title={itemsSummary(sale)}>{itemsSummary(sale) || '—'}</Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{formatMoney(saleNetAmount(sale))}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', color: 'success.main' }}>{formatMoney(invoicePaid(sale))}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 700, color: invoiceDue(sale) > 0 ? 'error.main' : 'text.disabled' }}>{invoiceDue(sale) > 0 ? formatMoney(invoiceDue(sale)) : '—'}</TableCell>
                  <TableCell align="center"><StatusChip sale={sale} /></TableCell>
                  <TableCell align="center"><WarrantyChip warranty={warrantyOf(sale, productsById)} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Preview / print invoice"><IconButton size="small" onClick={() => openPreview(sale)} aria-label="Preview invoice"><VisibilityOutlinedIcon fontSize="small" /></IconButton></Tooltip>
                    {canPay && invoiceDue(sale) > 0 && (
                      <Tooltip title="Receive payment for this invoice"><IconButton size="small" color="success" onClick={() => setPayment({ invoice: sale })} aria-label="Pay this invoice"><AddCardOutlinedIcon fontSize="small" /></IconButton></Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', bgcolor: 'action.hover', whiteSpace: 'nowrap', borderBottom: 0 } }}>
                <TableCell colSpan={3}>{filtersActive ? 'Filtered total' : 'Total'} · {filteredTotals.invoiceCount} invoices</TableCell>
                <TableCell align="right">{formatMoney(filteredTotals.invoiced)}</TableCell>
                <TableCell align="right">{formatMoney(filteredTotals.paid)}</TableCell>
                <TableCell align="right" sx={{ color: `${filteredTotals.due > 0 ? theme.palette.error.main : 'inherit'} !important` }}>{formatMoney(filteredTotals.due)}</TableCell>
                <TableCell colSpan={3} />
              </TableRow>
            </TableFooter>
          </Table>
        </TableContainer>
      )}
      {filteredInvoices.length > 10 && (
        <TablePagination component="div" count={filteredInvoices.length} page={page} rowsPerPage={10} rowsPerPageOptions={[10]} onPageChange={(event, next) => setPage(next)} sx={{ borderTop: 1, borderColor: 'divider' }} />
      )}
    </>
  );

  const simpleTable = (head, rows, empty, foot) => (rows.length === 0 ? (
    <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>{empty}</Typography>
  ) : (
    <TableContainer>
      <Table size="small" sx={{ '& td, & th': { py: 1.1 } }}>
        <TableHead>
          <TableRow>{head.map(([label, align], index) => <TableCell key={index} align={align} sx={{ fontWeight: 700, color: 'text.secondary', whiteSpace: 'nowrap' }}>{label}</TableCell>)}</TableRow>
        </TableHead>
        <TableBody>{rows}</TableBody>
        {foot && <TableFooter><TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', bgcolor: 'action.hover', borderBottom: 0 } }}>{foot}</TableRow></TableFooter>}
      </Table>
    </TableContainer>
  ));

  const clientPanel = client ? (
    <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden' }}>
      <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="h6" sx={{ fontWeight: 800 }}>{client.name}</Typography>
            <Chip size="small" variant="outlined" label={client.registered ? 'Registered' : 'Walk-in'} color={client.registered ? 'primary' : 'default'} />
          </Box>
          <Typography variant="body2" color="text.secondary">{[client.contact || 'No contact', client.email].filter(Boolean).join(' · ')}</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {canPay && client.due > 0 && (
            <Button variant="contained" color="success" size="small" startIcon={<AddCardOutlinedIcon />} onClick={() => setPayment({ invoice: null })}>Receive payment</Button>
          )}
          {showStatement && <Button variant="outlined" size="small" component={RouterLink} to={statementPath}>Statement</Button>}
          <DownloadPdfButton onDownload={downloadClientPdf} label="PDF" sx={{ py: 0.5 }} />
          {isAdmin && (
            <Tooltip title="Delete client and all their invoices">
              <IconButton color="error" size="small" onClick={() => setDeleting({ open: true, busy: false, error: '' })} sx={{ border: 1, borderColor: 'divider' }} aria-label="Delete client"><DeleteOutlineIcon fontSize="small" /></IconButton>
            </Tooltip>
          )}
        </Box>
      </Box>
      <Box sx={{ px: 2, pb: 2 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' }, gap: 1.5 }}>
          {[
            ['Invoiced', formatMoney(client.invoiced), 'text.primary'],
            ['Paid', formatMoney(client.paid), 'success.main'],
            ['Still due', formatMoney(client.due), client.due > 0 ? 'error.main' : 'text.primary'],
            ['Refunded', formatMoney(client.refunds), 'text.primary'],
          ].map(([label, value, color]) => (
            <Box key={label} sx={{ p: 1.25, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Typography variant="caption" color="text.secondary">{label}</Typography>
              <Typography sx={{ fontWeight: 800, color }}>{value}</Typography>
            </Box>
          ))}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 1.5 }}>
          <LinearProgress variant="determinate" value={client.paidShare} color={client.paidShare >= 100 ? 'success' : 'primary'} sx={{ flex: 1, height: 8, borderRadius: 4 }} />
          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{client.paidShare}% paid</Typography>
        </Box>
      </Box>
      <Divider />
      <Tabs value={tab} onChange={(event, value) => setTab(value)} variant="scrollable" sx={{ px: 1, '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, minHeight: 46 } }}>
        <Tab value="invoices" label={`Invoices (${client.invoiceCount})`} />
        <Tab value="payments" label={`Payments (${payments.length})`} />
        <Tab value="refunds" label={`Refunds (${refunds.length})`} />
        <Tab value="periods" label="By month" />
      </Tabs>
      <Divider />
      {tab === 'invoices' && invoicesTab}
      {tab === 'payments' && simpleTable(
        [['Date'], ['Invoice'], ['Type'], ['Method'], ['Amount', 'right']],
        payments.map((item, index) => (
          <TableRow key={index} hover>
            <TableCell sx={{ whiteSpace: 'nowrap' }}>{shortDate(item.date)}</TableCell>
            <TableCell sx={{ fontWeight: 600 }}>#{item.invoice}</TableCell>
            <TableCell><Chip size="small" variant="outlined" label={item.kind === 'At sale' ? 'Paid at sale' : 'Later payment'} color={item.kind === 'At sale' ? 'default' : 'success'} /></TableCell>
            <TableCell>{item.method}</TableCell>
            <TableCell align="right" sx={{ fontWeight: 700, color: 'success.main', whiteSpace: 'nowrap' }}>{formatMoney(item.amount)}</TableCell>
          </TableRow>
        )),
        'No payments on these invoices yet.',
        [<TableCell key="l" colSpan={4}>Total received</TableCell>, <TableCell key="v" align="right">{formatMoney(client.paid)}</TableCell>],
      )}
      {tab === 'refunds' && simpleTable(
        [['Date'], ['Invoice'], ['Items'], ['Qty', 'right'], ['Method'], ['Amount', 'right']],
        refunds.map((item, index) => (
          <TableRow key={index} hover>
            <TableCell sx={{ whiteSpace: 'nowrap' }}>{shortDate(item.date)}</TableCell>
            <TableCell sx={{ fontWeight: 600 }}>#{item.invoice}</TableCell>
            <TableCell sx={{ color: 'text.secondary', maxWidth: 260 }}><Typography variant="body2" noWrap title={`${item.items}${item.reason ? ` — ${item.reason}` : ''}`}>{item.items || '—'}</Typography></TableCell>
            <TableCell align="right">{item.quantity}</TableCell>
            <TableCell>{item.method || '—'}</TableCell>
            <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatMoney(item.amount)}</TableCell>
          </TableRow>
        )),
        'No refunds for this client.',
        [<TableCell key="l" colSpan={5}>Total refunded</TableCell>, <TableCell key="v" align="right">{formatMoney(client.refunds)}</TableCell>],
      )}
      {tab === 'periods' && (
        <>
          <Box sx={{ p: 1.5, display: 'flex', justifyContent: 'flex-end' }}>
            <ToggleButtonGroup size="small" exclusive value={period} onChange={(event, value) => value && setPeriod(value)}>
              <ToggleButton value="month">Monthly</ToggleButton>
              <ToggleButton value="year">Yearly</ToggleButton>
            </ToggleButtonGroup>
          </Box>
          {simpleTable(
            [[period === 'year' ? 'Year' : 'Month'], ['Invoices', 'right'], ['Invoiced', 'right'], ['Paid', 'right'], ['Due', 'right'], ['Collected']],
            periods.map((row) => {
              const share = row.invoiced > 0 ? Math.min(100, Math.round((row.paid / row.invoiced) * 100)) : 0;
              return (
                <TableRow key={row.key} hover>
                  <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{monthLabel(row.key)}</TableCell>
                  <TableCell align="right">{row.invoices}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(row.invoiced)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', color: 'success.main' }}>{formatMoney(row.paid)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', color: row.due > 0 ? 'error.main' : 'text.disabled', fontWeight: 700 }}>{row.due > 0 ? formatMoney(row.due) : '—'}</TableCell>
                  <TableCell sx={{ minWidth: 140 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <LinearProgress variant="determinate" value={share} color={share >= 100 ? 'success' : 'primary'} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
                      <Typography variant="caption" color="text.secondary">{share}%</Typography>
                    </Box>
                  </TableCell>
                </TableRow>
              );
            }),
            'No invoices yet.',
          )}
        </>
      )}
    </Paper>
  ) : (
    <Paper variant="outlined" sx={{ borderRadius: 2.5, p: 4, textAlign: 'center', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
      <GroupsOutlinedIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
      <Typography sx={{ fontWeight: 700 }}>Select a client</Typography>
      <Typography variant="body2" color="text.secondary">Choose a client on the left to see their invoices, payments and refunds.</Typography>
    </Paper>
  );

  return (
    <Box sx={{ width: '100%', pb: 4 }}>
      {header}
      {state.error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{state.error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { label: 'Clients', value: clients.length, hint: `${clients.filter((item) => item.registered).length} registered · ${clients.filter((item) => !item.registered).length} walk-in`, icon: <GroupsOutlinedIcon />, tone: 'primary' },
          { label: 'Invoiced', value: formatMoney(overall.invoiced), hint: `${overall.invoiceCount} invoices, after discounts and refunds`, icon: <ReceiptLongOutlinedIcon />, tone: 'info' },
          { label: 'Collected', value: formatMoney(overall.paid), hint: `${overall.paidShare}% of invoiced`, icon: <PaymentsOutlinedIcon />, tone: 'success' },
          { label: 'Still due', value: formatMoney(overall.due), hint: (() => { const owing = clients.filter((item) => item.due > 0).length; return `${owing} client${owing === 1 ? '' : 's'} owe${owing === 1 ? 's' : ''} money`; })(), icon: <AccountBalanceWalletOutlinedIcon />, tone: overall.due > 0 ? 'error' : 'success' },
        ].map((card) => (
          <Grid item xs={12} sm={6} lg={3} key={card.label}>{state.loading ? <Skeleton variant="rounded" height={92} /> : <StatCard {...card} />}</Grid>
        ))}
      </Grid>

      {state.loading ? <Skeleton variant="rounded" height={420} /> : !state.error && (
        <Grid container spacing={2}>
          <Grid item xs={12} md={4} lg={3}>{clientList}</Grid>
          <Grid item xs={12} md={8} lg={9}>{clientPanel}</Grid>
        </Grid>
      )}

      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Invoice #{preview ? invoiceNo(preview.sale) : ''}</DialogTitle>
        <DialogContent dividers sx={{ p: 0, bgcolor: '#fff' }}>
          {preview && <Box component="iframe" title="Invoice preview" srcDoc={preview.html} sx={{ width: '100%', height: '70vh', border: 0, display: 'block' }} />}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreview(null)}>Close</Button>
          <Button variant="contained" startIcon={<PrintOutlinedIcon />} onClick={printPreview}>Print</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={deleting.open} onClose={() => !deleting.busy && setDeleting({ open: false, busy: false, error: '' })} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete {client?.name}?</DialogTitle>
        <DialogContent dividers>
          {deleting.error && <Alert severity="error" sx={{ mb: 2 }}>{deleting.error}</Alert>}
          <Typography variant="body2">
            This permanently deletes this client’s customer record, ledger and payments, and <strong>every invoice under this name and contact for all sellers</strong>, and reverses their accounting. It cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting({ open: false, busy: false, error: '' })} disabled={deleting.busy}>Cancel</Button>
          <Button color="error" variant="contained" onClick={deleteClient} disabled={deleting.busy}>{deleting.busy ? 'Deleting…' : 'Delete permanently'}</Button>
        </DialogActions>
      </Dialog>

      {payment && client && (
        <AddPaymentModal
          open
          customer={{ _id: client.registered ? client.customerId : `walkin:${client.name.trim().toLowerCase()}`, name: client.name, contact: client.contact }}
          preselectedInvoice={payment.invoice || undefined}
          onClose={() => { setPayment(null); load(); }}
        />
      )}
    </Box>
  );
};

export default SellerClientDetail;
