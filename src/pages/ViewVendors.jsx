import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Avatar, Box, Button, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, IconButton,
  InputAdornment, LinearProgress, Link, MenuItem, Paper, Skeleton, Table, TableBody, TableCell, TableContainer, TableFooter,
  TableHead, TableRow, TableSortLabel, TextField, Tooltip, Typography, useMediaQuery,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CloseIcon from '@mui/icons-material/Close';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import API from '../api/api';
import DownloadPdfButton from '../components/DownloadPdfButton';
import { StatCard } from '../components/receivables/ReceivableUi';
import {
  dueDateOf, isCancelled, isOverdue, money, overpaidOf, paidOf, paymentsOf, poPrefix, refundDueOf, remainingOf, summarize,
  totalOf, vendorsWithOrders, currencyKeyOf,
} from '../utils/purchaseStats';
import { downloadReportPdf, pdfDate } from '../utils/reportPdf';
import { toNumber } from '../utils/money';

const IMPORTED_VENDOR_NOTE = '[StockFlow Excel Import - New Vendor]';
const PAYMENT_TERMS_OPTIONS = ['Net 30', 'Net 60', 'COD', 'Advance Payment', 'Partial Payment', 'Cash Payment'];
const LEGACY_PAYMENT_TERMS_MAP = { Advance: 'Advance Payment', 'Cash on Delivery': 'Cash Payment', Credit: 'Partial Payment' };
const mapVendorPaymentTerms = (term) => (!term ? '' : PAYMENT_TERMS_OPTIONS.includes(term) ? term : LEGACY_PAYMENT_TERMS_MAP[term] || '');

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'owe', label: 'You owe' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'paid', label: 'Paid up' },
  { key: 'none', label: 'No orders' },
];
const matchesFilter = (vendor, filter) => {
  const totalRemaining = Object.values(vendor.summary.byCurrency).reduce((sum, totals) => sum + totals.remaining, 0);
  if (filter === 'owe') return totalRemaining > 0;
  if (filter === 'overdue') return vendor.summary.overdueCount > 0;
  if (filter === 'paid') return vendor.summary.orders > 0 && totalRemaining <= 0;
  if (filter === 'none') return vendor.summary.orders === 0;
  return true;
};

const shortDate = (date) => (date ? new Date(date).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
const lineQty = (item) => toNumber(item.quantityOrdered ?? item.quantity);
const linePrice = (item) => toNumber(item.perPiecePrice ?? item.unitPrice);
const lineTotal = (item) => toNumber(item.totalLineAmount) || lineQty(item) * linePrice(item);
const foreignLines = (summary, field) => summary.currencies
  .filter((key) => key !== 'LOCAL' && summary.byCurrency[key][field] > 0)
  .map((key) => money(key, summary.byCurrency[key][field]));

function OrderStatusChip({ po }) {
  const status = po.orderStatus || 'Pending';
  const color = isCancelled(po) ? 'default' : /received/i.test(status) ? 'success' : status === 'Approved' ? 'info' : 'warning';
  return <Chip size="small" variant="outlined" label={status} color={color} />;
}

function PaymentChip({ po }) {
  if (isCancelled(po)) {
    return refundDueOf(po) > 0
      ? <Chip size="small" color="warning" variant="outlined" label={`Refund due ${money(currencyKeyOf(po), refundDueOf(po), 0)}`} />
      : <Chip size="small" variant="outlined" label="Cancelled" />;
  }
  if (remainingOf(po) <= 0) return <Chip size="small" color="success" variant="outlined" label={overpaidOf(po) > 0 ? 'Overpaid' : 'Paid'} />;
  if (paidOf(po) > 0) return <Chip size="small" color="warning" variant="outlined" label="Partly paid" />;
  return <Chip size="small" color="error" variant="outlined" label="Unpaid" />;
}

const ViewVendors = () => {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('md'));
  const [state, setState] = useState({ loading: true, error: '', warning: '', vendors: [], orders: [] });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'remaining', direction: 'desc' });
  const [openVendorId, setOpenVendorId] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [editVendor, setEditVendor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '', warning: '' }));
    const [vendorsResult, ordersResult] = await Promise.allSettled([API.get('/vendors'), API.get('/purchase-orders')]);
    const list = (result) => (result.status === 'fulfilled' && Array.isArray(result.value?.data) ? result.value.data : []);
    if (vendorsResult.status === 'rejected') {
      setState({ loading: false, error: vendorsResult.reason?.response?.data?.message || 'Could not load vendors.', warning: '', vendors: [], orders: [] });
      return;
    }
    setState({
      loading: false, error: '',
      warning: ordersResult.status === 'rejected' ? 'Purchase orders could not be loaded, so amounts are missing.' : '',
      vendors: list(vendorsResult), orders: list(ordersResult),
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => vendorsWithOrders(state.vendors, state.orders), [state.vendors, state.orders]);
  const overall = useMemo(() => summarize(state.orders), [state.orders]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((item) => [item.key, rows.filter((row) => matchesFilter(row, item.key)).length])), [rows]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = rows.filter((row) => matchesFilter(row, filter) && (!query
      || [row.vendorName, row.companyName, row.phone, row.email].some((value) => String(value || '').toLowerCase().includes(query))));
    const direction = sort.direction === 'asc' ? 1 : -1;
    const value = (row) => {
      if (sort.key === 'name') return String(row.vendorName || '').toLowerCase();
      if (sort.key === 'orders') return row.summary.orders;
      if (sort.key === 'lastOrder') return row.summary.lastOrder?.getTime() ?? 0;
      return row.summary.local[sort.key] ?? 0;
    };
    return list.sort((a, b) => (value(a) < value(b) ? -direction : value(a) > value(b) ? direction : 0));
  }, [rows, filter, search, sort]);

  const openVendor = rows.find((row) => row._id === openVendorId) || null;
  const changeSort = (key) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc' }));

  // ---- Edit / delete ----
  const startEdit = (vendor) => setEditVendor({ ...vendor, address: { ...(vendor.address || {}) }, paymentTerms: mapVendorPaymentTerms(vendor.paymentTerms) });
  const editField = (event) => {
    const { name, value } = event.target;
    if (['street', 'city', 'state', 'country', 'postalCode'].includes(name)) setEditVendor((current) => ({ ...current, address: { ...current.address, [name]: value } }));
    else setEditVendor((current) => ({ ...current, [name]: value }));
  };
  const saveEdit = async () => {
    setSaving(true);
    try {
      const address = editVendor.address || {};
      const complete = [editVendor.companyName, editVendor.email, editVendor.phone, address.street, address.city, address.country].every((value) => String(value || '').trim());
      const payload = { ...editVendor };
      delete payload.orders;
      delete payload.summary;
      if (payload.notes?.includes(IMPORTED_VENDOR_NOTE) && complete) {
        payload.notes = payload.notes.replace(IMPORTED_VENDOR_NOTE, '')
          .replace('Created from product Excel import. Complete company, contact, email, phone, and address details in the Vendor list.', '').trim();
      }
      await API.put(`/vendors/${payload._id}`, payload);
      setEditVendor(null);
      setNotice({ severity: 'success', message: `${payload.vendorName} was updated.` });
      load();
    } catch (error) {
      setNotice({ severity: 'error', message: error.response?.data?.message || 'Could not update the vendor.' });
    } finally {
      setSaving(false);
    }
  };
  const confirmDelete = async () => {
    setSaving(true);
    try {
      await API.delete(`/vendors/${deleteTarget._id}`);
      setNotice({ severity: 'success', message: `${deleteTarget.vendorName} was deleted. Their purchase orders are kept.` });
      setDeleteTarget(null);
      load();
    } catch (error) {
      setNotice({ severity: 'error', message: error.response?.data?.message || 'Could not delete the vendor.' });
    } finally {
      setSaving(false);
    }
  };

  // ---- PDFs ----
  const downloadListPdf = () => downloadReportPdf({
    title: 'Vendors & Payables',
    subtitle: `${visible.length} vendors · ${FILTERS.find((item) => item.key === filter)?.label}`,
    fileName: 'vendors-payables',
    orientation: 'landscape',
    summary: [
      { label: 'Ordered', value: money('LOCAL', overall.local.ordered) },
      { label: 'Paid', value: money('LOCAL', overall.local.paid), tone: 'good' },
      { label: 'Still to pay', value: money('LOCAL', overall.local.remaining), tone: overall.local.remaining > 0 ? 'bad' : 'good' },
      { label: 'Overdue', value: money('LOCAL', overall.local.overdue), tone: overall.local.overdue > 0 ? 'bad' : 'good' },
    ],
    sections: [{
      head: ['Vendor', 'Contact', 'Orders', 'Ordered', 'Paid', 'Still to pay', 'Overdue', 'Last order'],
      body: visible.map((row) => [
        `${row.vendorName}${row.companyName ? ` (${row.companyName})` : ''}`, [row.phone, row.email].filter(Boolean).join(' · ') || '-', `${row.summary.open}/${row.summary.orders}`,
        money('LOCAL', row.summary.local.ordered), money('LOCAL', row.summary.local.paid), money('LOCAL', row.summary.local.remaining),
        row.summary.local.overdue ? money('LOCAL', row.summary.local.overdue) : '-', row.summary.lastOrder ? pdfDate(row.summary.lastOrder) : '-',
      ]),
      foot: ['Total', '', `${overall.open}/${overall.orders}`, money('LOCAL', overall.local.ordered), money('LOCAL', overall.local.paid), money('LOCAL', overall.local.remaining), money('LOCAL', overall.local.overdue), ''],
      money: [2, 3, 4, 5, 6],
    }],
    note: `Cancelled orders are not counted. Orders column shows open/total.${overall.currencies.some((key) => key !== 'LOCAL') ? ' Orders in dollars or yuan are not included in these totals.' : ''}`,
  });

  const downloadVendorPdf = (vendor) => downloadReportPdf({
    title: 'Vendor Statement',
    subtitle: `${vendor.vendorName}${vendor.phone ? ` · ${vendor.phone}` : ''}`,
    fileName: `vendor-${vendor.vendorName}`,
    orientation: 'landscape',
    summary: [
      { label: 'Ordered', value: money('LOCAL', vendor.summary.local.ordered) },
      { label: 'Paid', value: money('LOCAL', vendor.summary.local.paid), tone: 'good' },
      { label: 'Still to pay', value: money('LOCAL', vendor.summary.local.remaining), tone: vendor.summary.local.remaining > 0 ? 'bad' : 'good' },
      { label: 'Orders', value: `${vendor.summary.open} open of ${vendor.summary.orders}` },
    ],
    sections: [
      {
        heading: 'Purchase orders',
        head: ['PO', 'Date', 'Status', 'Terms', 'Total', 'Paid', 'Still to pay', 'Due'],
        body: vendor.orders.map((po) => [
          po.poNumber || '-', pdfDate(po.poDate ?? po.createdAt), po.orderStatus || 'Pending', po.paymentTerms || '-',
          money(currencyKeyOf(po), totalOf(po)), money(currencyKeyOf(po), paidOf(po)),
          isCancelled(po) ? (refundDueOf(po) ? `Refund due ${money(currencyKeyOf(po), refundDueOf(po))}` : 'Cancelled') : money(currencyKeyOf(po), remainingOf(po)),
          dueDateOf(po) ? pdfDate(dueDateOf(po)) : '-',
        ]),
        foot: ['Total', '', '', '', money('LOCAL', vendor.summary.local.ordered), money('LOCAL', vendor.summary.local.paid), money('LOCAL', vendor.summary.local.remaining), ''],
        money: [4, 5, 6],
      },
      {
        heading: 'Payments made',
        head: ['Date', 'PO', 'Payment', 'Amount'],
        body: vendor.orders.flatMap((po) => paymentsOf(po).map((payment) => [payment.date ? pdfDate(payment.date) : '-', po.poNumber || '-', payment.label, money(currencyKeyOf(po), payment.amount)])),
        money: [3],
      },
    ],
    note: 'Totals are in your own currency; cancelled orders are not owed.',
  });

  // ---- Render pieces ----
  const vendorCell = (row) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
      <Avatar sx={{ width: 36, height: 36, fontSize: '0.8rem', fontWeight: 700, color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.12) }}>{initials(row.vendorName)}</Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography sx={{ fontWeight: 700 }} noWrap>{row.vendorName || 'Unnamed vendor'}</Typography>
          {row.notes?.includes(IMPORTED_VENDOR_NOTE) && <Chip label="Needs details" size="small" color="warning" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />}
          {row.missing && <Tooltip title="This vendor was deleted; their orders are still here"><Chip label="Deleted vendor" size="small" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} /></Tooltip>}
          {row.status && row.status !== 'Active' && <Chip label={row.status} size="small" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />}
        </Box>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{[row.companyName, row.phone || row.email].filter(Boolean).join(' · ') || 'No contact details'}</Typography>
      </Box>
    </Box>
  );

  const remainingCell = (row) => {
    const foreign = foreignLines(row.summary, 'remaining');
    return (
      <>
        <Typography sx={{ fontWeight: 800, color: row.summary.local.remaining > 0 ? 'error.main' : 'text.disabled', whiteSpace: 'nowrap', fontSize: '0.9rem' }}>
          {row.summary.local.remaining > 0 ? money('LOCAL', row.summary.local.remaining) : '—'}
        </Typography>
        {foreign.map((text) => <Typography key={text} variant="caption" sx={{ display: 'block', color: 'error.main' }}>{text}</Typography>)}
        {row.summary.overdueCount > 0 && <Typography variant="caption" sx={{ display: 'block', color: 'error.main', fontWeight: 600 }}>{money('LOCAL', row.summary.local.overdue, 0)} overdue</Typography>}
        {row.summary.local.refundDue > 0 && <Typography variant="caption" sx={{ display: 'block', color: 'warning.main' }}>{money('LOCAL', row.summary.local.refundDue, 0)} refund due</Typography>}
      </>
    );
  };

  const actions = (row) => (
    <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
      <Button size="small" variant="outlined" onClick={() => { setOpenVendorId(row._id); setExpanded(null); }} disabled={row.summary.orders === 0}>Orders</Button>
      {!row.missing && (
        <>
          <Tooltip title="Edit vendor"><IconButton size="small" onClick={() => startEdit(row)} aria-label={`Edit ${row.vendorName}`}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>
          <Tooltip title="Delete vendor"><IconButton size="small" color="error" onClick={() => setDeleteTarget(row)} aria-label={`Delete ${row.vendorName}`}><DeleteOutlineIcon fontSize="small" /></IconButton></Tooltip>
        </>
      )}
    </Box>
  );

  const foreignTotals = overall.currencies.filter((key) => key !== 'LOCAL');

  return (
    <Box sx={{ width: '100%', pb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>Vendors</Typography>
          <Typography variant="body2" color="text.secondary">What you ordered from each supplier, what you paid, and what you still owe.</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Tooltip title="Refresh"><span><IconButton onClick={load} disabled={state.loading} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh"><RefreshIcon /></IconButton></span></Tooltip>
          <Button variant="outlined" component={RouterLink} to="/admin/vendors/add">Add vendor</Button>
          <Button variant="outlined" component={RouterLink} to="/admin/add-purchase">New purchase order</Button>
          <DownloadPdfButton onDownload={downloadListPdf} disabled={state.loading || visible.length === 0} />
        </Box>
      </Box>

      {state.error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{state.error}</Alert>}
      {state.warning && <Alert severity="warning" sx={{ mb: 2 }}>{state.warning}</Alert>}
      {notice && <Alert severity={notice.severity} sx={{ mb: 2 }} onClose={() => setNotice(null)}>{notice.message}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { label: 'Ordered', value: money('LOCAL', overall.local.ordered, 0), hint: `${overall.orders - overall.cancelled} orders (cancelled not counted)`, icon: <Inventory2OutlinedIcon />, tone: 'primary' },
          { label: 'Paid to vendors', value: money('LOCAL', overall.local.paid, 0), hint: `${overall.paidShare}% of ordered`, icon: <PaymentsOutlinedIcon />, tone: 'success' },
          { label: 'Still to pay', value: money('LOCAL', overall.local.remaining, 0), hint: overall.local.overdue > 0 ? `${money('LOCAL', overall.local.overdue, 0)} overdue` : `${overall.open} open orders`, icon: <AccountBalanceWalletOutlinedIcon />, tone: overall.local.overdue > 0 ? 'error' : overall.local.remaining > 0 ? 'warning' : 'success' },
          { label: 'Vendors', value: state.vendors.length, hint: `${counts.owe} you owe${overall.local.refundDue > 0 ? ` · ${money('LOCAL', overall.local.refundDue, 0)} refunds due` : ''}`, icon: <StorefrontOutlinedIcon />, tone: 'info' },
        ].map((card) => <Grid item xs={12} sm={6} lg={3} key={card.label}>{state.loading ? <Skeleton variant="rounded" height={92} /> : <StatCard {...card} />}</Grid>)}
      </Grid>

      {foreignTotals.length > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Orders in other currencies are kept separate: {foreignTotals.map((key) => `${money(key, overall.byCurrency[key].remaining)} still to pay of ${money(key, overall.byCurrency[key].ordered)}`).join(' · ')}.
        </Alert>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden' }}>
        <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <TextField size="small" placeholder="Search vendor, company, phone or email" value={search} onChange={(event) => setSearch(event.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {FILTERS.map((item) => (
              <Chip key={item.key} label={`${item.label} (${counts[item.key] ?? 0})`} onClick={() => setFilter(item.key)}
                color={filter === item.key ? 'primary' : 'default'} variant={filter === item.key ? 'filled' : 'outlined'} sx={{ fontWeight: 600 }} />
            ))}
          </Box>
        </Box>
        <Divider />
        {state.loading ? (
          <Box sx={{ p: 2 }}>{[0, 1, 2].map((key) => <Skeleton key={key} height={56} />)}</Box>
        ) : visible.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 4, textAlign: 'center' }}>{rows.length ? 'No vendor matches.' : 'No vendors yet. Add your first supplier.'}</Typography>
        ) : isPhone ? (
          <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {visible.map((row) => (
              <Paper key={row._id} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                {vendorCell(row)}
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mt: 1.25 }}>
                  <Box><Typography variant="caption" color="text.secondary">Ordered</Typography><Typography sx={{ fontWeight: 600, fontSize: '0.875rem' }}>{money('LOCAL', row.summary.local.ordered, 0)}</Typography></Box>
                  <Box><Typography variant="caption" color="text.secondary">Paid</Typography><Typography sx={{ fontWeight: 600, fontSize: '0.875rem', color: 'success.main' }}>{money('LOCAL', row.summary.local.paid, 0)}</Typography></Box>
                  <Box><Typography variant="caption" color="text.secondary">To pay</Typography>{remainingCell(row)}</Box>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1 }}>
                  <Typography variant="caption" color="text.secondary">{row.summary.orders} orders · last {shortDate(row.summary.lastOrder)}</Typography>
                  {actions(row)}
                </Box>
              </Paper>
            ))}
          </Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ '& td, & th': { py: 1.25 } }}>
              <TableHead>
                <TableRow>
                  {[['name', 'Vendor'], ['orders', 'Orders', 'right'], ['ordered', 'Ordered', 'right'], ['paid', 'Paid', 'right'], ['remaining', 'Still to pay', 'right'], ['lastOrder', 'Last order', 'right']].map(([key, label, align]) => (
                    <TableCell key={key} align={align} sx={{ fontWeight: 700, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                      <TableSortLabel active={sort.key === key} direction={sort.key === key ? sort.direction : 'desc'} onClick={() => changeSort(key)}>{label}</TableSortLabel>
                    </TableCell>
                  ))}
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.map((row) => (
                  <TableRow key={row._id} hover>
                    <TableCell sx={{ maxWidth: 340 }}>{vendorCell(row)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {row.summary.orders}
                      {row.summary.open > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{row.summary.open} open</Typography>}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{money('LOCAL', row.summary.local.ordered)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap', minWidth: 130 }}>
                      <Typography sx={{ color: 'success.main', fontSize: '0.875rem' }}>{money('LOCAL', row.summary.local.paid)}</Typography>
                      {row.summary.local.ordered > 0 && <LinearProgress variant="determinate" value={row.summary.paidShare} color={row.summary.paidShare >= 100 ? 'success' : 'primary'} sx={{ mt: 0.5, height: 4, borderRadius: 2, width: 100, ml: 'auto' }} />}
                    </TableCell>
                    <TableCell align="right">{remainingCell(row)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{shortDate(row.summary.lastOrder)}</TableCell>
                    <TableCell align="right">{actions(row)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', bgcolor: 'action.hover', whiteSpace: 'nowrap', borderBottom: 0 } }}>
                  <TableCell>All vendors</TableCell>
                  <TableCell align="right">{overall.orders}</TableCell>
                  <TableCell align="right">{money('LOCAL', overall.local.ordered)}</TableCell>
                  <TableCell align="right">{money('LOCAL', overall.local.paid)}</TableCell>
                  <TableCell align="right" sx={{ color: `${overall.local.remaining > 0 ? theme.palette.error.main : 'inherit'} !important` }}>{money('LOCAL', overall.local.remaining)}</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              </TableFooter>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {/* Vendor purchase orders */}
      <Dialog open={Boolean(openVendor)} onClose={() => setOpenVendorId(null)} maxWidth="xl" fullWidth fullScreen={isPhone}>
        {openVendor && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>{openVendor.vendorName}</Typography>
                <Typography variant="body2" color="text.secondary">{[openVendor.companyName, openVendor.phone, openVendor.email, openVendor.paymentTerms && `Usual terms: ${openVendor.paymentTerms}`].filter(Boolean).join(' · ')}</Typography>
              </Box>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <DownloadPdfButton onDownload={() => downloadVendorPdf(openVendor)} label="PDF" sx={{ py: 0.5 }} />
                <IconButton onClick={() => setOpenVendorId(null)} aria-label="Close"><CloseIcon /></IconButton>
              </Box>
            </DialogTitle>
            <DialogContent dividers sx={{ p: 0 }}>
              <Box sx={{ p: 2, display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }, gap: 1.5 }}>
                {[
                  ['Ordered', money('LOCAL', openVendor.summary.local.ordered), 'text.primary', `${openVendor.summary.orders - openVendor.summary.cancelled} orders`],
                  ['Paid', money('LOCAL', openVendor.summary.local.paid), 'success.main', `${openVendor.summary.paidShare}% of ordered`],
                  ['Still to pay', money('LOCAL', openVendor.summary.local.remaining), openVendor.summary.local.remaining > 0 ? 'error.main' : 'text.primary', `${openVendor.summary.open} open orders`],
                  ['Overdue', money('LOCAL', openVendor.summary.local.overdue), openVendor.summary.local.overdue > 0 ? 'error.main' : 'text.primary', openVendor.summary.nextDue ? `Next due ${shortDate(openVendor.summary.nextDue)}` : 'Net 30/60 orders only'],
                  [openVendor.summary.local.refundDue > 0 ? 'Refund due' : 'Overpaid', money('LOCAL', openVendor.summary.local.refundDue || openVendor.summary.local.overpaid), 'warning.main', openVendor.summary.local.refundDue > 0 ? 'Paid on cancelled orders' : 'Paid above order totals'],
                ].map(([label, value, color, hint]) => (
                  <Box key={label} sx={{ p: 1.25, borderRadius: 2, bgcolor: 'action.hover' }}>
                    <Typography variant="caption" color="text.secondary">{label}</Typography>
                    <Typography sx={{ fontWeight: 800, color }}>{value}</Typography>
                    <Typography variant="caption" color="text.secondary">{hint}</Typography>
                  </Box>
                ))}
              </Box>
              {foreignLines(openVendor.summary, 'ordered').length > 0 && (
                <Alert severity="info" sx={{ mx: 2, mb: 2 }}>
                  In other currencies: {openVendor.summary.currencies.filter((key) => key !== 'LOCAL').map((key) => `${money(key, openVendor.summary.byCurrency[key].ordered)} ordered, ${money(key, openVendor.summary.byCurrency[key].remaining)} still to pay`).join(' · ')}.
                </Alert>
              )}
              <Divider />
              <TableContainer>
                <Table size="small" sx={{ '& td, & th': { py: 1 } }}>
                  <TableHead>
                    <TableRow>
                      {['', 'PO', 'Date', 'Order', 'Terms', 'Total', 'Paid', 'Still to pay', 'Payment', 'Due'].map((label, index) => (
                        <TableCell key={index} align={index >= 5 && index <= 7 ? 'right' : 'left'} sx={{ fontWeight: 700, color: 'text.secondary', whiteSpace: 'nowrap' }}>{label}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {openVendor.orders.map((po) => {
                      const open = expanded === po._id;
                      const due = dueDateOf(po);
                      const overdue = isOverdue(po);
                      return (
                        <React.Fragment key={po._id}>
                          <TableRow hover sx={{ '& > td': { borderBottom: open ? 0 : undefined }, opacity: isCancelled(po) ? 0.7 : 1 }}>
                            <TableCell padding="checkbox">
                              <IconButton size="small" onClick={() => setExpanded(open ? null : po._id)} aria-label={open ? 'Hide details' : 'Show items and payments'}>
                                {open ? <KeyboardArrowUpIcon fontSize="small" /> : <KeyboardArrowDownIcon fontSize="small" />}
                              </IconButton>
                            </TableCell>
                            <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                              <Link component={RouterLink} to={`/admin/purchases-report?highlight=${encodeURIComponent(po.poNumber || '')}`} underline="hover">{po.poNumber || '—'}</Link>
                            </TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{shortDate(po.poDate ?? po.createdAt)}</TableCell>
                            <TableCell><OrderStatusChip po={po} /></TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{po.paymentTerms || '—'}</TableCell>
                            <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600, textDecoration: isCancelled(po) ? 'line-through' : 'none' }}>{money(currencyKeyOf(po), totalOf(po))}</TableCell>
                            <TableCell align="right" sx={{ whiteSpace: 'nowrap', color: 'success.main' }}>{money(currencyKeyOf(po), paidOf(po))}</TableCell>
                            <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 700, color: remainingOf(po) > 0 ? 'error.main' : 'text.disabled' }}>{remainingOf(po) > 0 ? money(currencyKeyOf(po), remainingOf(po)) : '—'}</TableCell>
                            <TableCell><PaymentChip po={po} /></TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              {due ? <Chip size="small" variant="outlined" color={overdue ? 'error' : 'default'} label={overdue ? `Overdue · ${shortDate(due)}` : shortDate(due)} /> : <Typography variant="caption" color="text.disabled">—</Typography>}
                            </TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell colSpan={10} sx={{ p: 0, bgcolor: 'action.hover' }}>
                              <Collapse in={open} unmountOnExit>
                                <Grid container spacing={2} sx={{ p: 2 }}>
                                  <Grid item xs={12} md={7}>
                                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Items</Typography>
                                    <Table size="small">
                                      <TableHead>
                                        <TableRow>{['Item', 'Qty', 'Unit price', 'Line total'].map((label, index) => <TableCell key={label} align={index ? 'right' : 'left'} sx={{ fontWeight: 700, color: 'text.secondary' }}>{label}</TableCell>)}</TableRow>
                                      </TableHead>
                                      <TableBody>
                                        {(po.items || []).map((item, index) => (
                                          <TableRow key={item._id || index}>
                                            <TableCell>{item.itemName || item.itemCode || 'Item'}{item.itemCode && item.itemName ? <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{item.itemCode}</Typography> : null}</TableCell>
                                            <TableCell align="right">{lineQty(item).toLocaleString()} {item.uom || ''}</TableCell>
                                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{money(currencyKeyOf(po), linePrice(item))}</TableCell>
                                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{money(currencyKeyOf(po), lineTotal(item))}</TableCell>
                                          </TableRow>
                                        ))}
                                        {!(po.items || []).length && <TableRow><TableCell colSpan={4} sx={{ color: 'text.secondary' }}>No items on this order.</TableCell></TableRow>}
                                      </TableBody>
                                    </Table>
                                    <Box sx={{ mt: 1, display: 'grid', gridTemplateColumns: 'auto auto', justifyContent: 'end', columnGap: 3, rowGap: 0.25 }}>
                                      {[['Subtotal', po.subtotal], ['Tax', po.taxTotal], ['Discount', po.discountTotal ? -toNumber(po.discountTotal) : 0], ['Shipping', po.shippingCharges]].filter(([, value]) => toNumber(value) !== 0).map(([label, value]) => (
                                        <React.Fragment key={label}>
                                          <Typography variant="body2" color="text.secondary">{label}</Typography>
                                          <Typography variant="body2" sx={{ textAlign: 'right' }}>{money(currencyKeyOf(po), value)}</Typography>
                                        </React.Fragment>
                                      ))}
                                      <Typography variant="body2" sx={{ fontWeight: 800 }}>Total</Typography>
                                      <Typography variant="body2" sx={{ fontWeight: 800, textAlign: 'right' }}>{money(currencyKeyOf(po), totalOf(po))}</Typography>
                                    </Box>
                                  </Grid>
                                  <Grid item xs={12} md={5}>
                                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Payments ({po.paymentMethod || 'method not set'})</Typography>
                                    {paymentsOf(po).length === 0 ? (
                                      <Typography variant="body2" color="text.secondary">Nothing paid yet.</Typography>
                                    ) : paymentsOf(po).map((payment) => (
                                      <Box key={payment.label} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5, borderBottom: 1, borderColor: 'divider' }}>
                                        <Box>
                                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{payment.label}</Typography>
                                          <Typography variant="caption" color="text.secondary">{payment.date ? shortDate(payment.date) : 'Date not recorded'}</Typography>
                                        </Box>
                                        <Typography variant="body2" sx={{ fontWeight: 700, color: 'success.main' }}>{money(currencyKeyOf(po), payment.amount)}</Typography>
                                      </Box>
                                    ))}
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
                                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{isCancelled(po) ? 'Refund due from vendor' : 'Still to pay'}</Typography>
                                      <Typography variant="body2" sx={{ fontWeight: 800, color: (isCancelled(po) ? refundDueOf(po) : remainingOf(po)) > 0 ? 'error.main' : 'success.main' }}>
                                        {money(currencyKeyOf(po), isCancelled(po) ? refundDueOf(po) : remainingOf(po))}
                                      </Typography>
                                    </Box>
                                    {overpaidOf(po) > 0 && <Alert severity="warning" sx={{ mt: 1, py: 0 }}>Paid {money(currencyKeyOf(po), overpaidOf(po))} more than the order total.</Alert>}
                                    <Button size="small" sx={{ mt: 1.5 }} component={RouterLink} to={`/admin/purchases-report?highlight=${encodeURIComponent(po.poNumber || '')}`}>Record a payment in Purchase Report</Button>
                                  </Grid>
                                </Grid>
                              </Collapse>
                            </TableCell>
                          </TableRow>
                        </React.Fragment>
                      );
                    })}
                  </TableBody>
                  <TableFooter>
                    <TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', bgcolor: 'action.hover', whiteSpace: 'nowrap', borderBottom: 0 } }}>
                      <TableCell colSpan={5}>Total ({poPrefix({}).trim()}, cancelled not counted)</TableCell>
                      <TableCell align="right">{money('LOCAL', openVendor.summary.local.ordered)}</TableCell>
                      <TableCell align="right">{money('LOCAL', openVendor.summary.local.paid)}</TableCell>
                      <TableCell align="right" sx={{ color: `${openVendor.summary.local.remaining > 0 ? theme.palette.error.main : 'inherit'} !important` }}>{money('LOCAL', openVendor.summary.local.remaining)}</TableCell>
                      <TableCell colSpan={2} />
                    </TableRow>
                  </TableFooter>
                </Table>
              </TableContainer>
            </DialogContent>
          </>
        )}
      </Dialog>

      {/* Edit vendor */}
      <Dialog open={Boolean(editVendor)} onClose={() => !saving && setEditVendor(null)} maxWidth="md" fullWidth fullScreen={isPhone}>
        <DialogTitle sx={{ fontWeight: 700 }}>Edit vendor</DialogTitle>
        <DialogContent dividers>
          {editVendor && (
            <Grid container spacing={2}>
              {[
                ['vendorName', 'Vendor name', 6], ['companyName', 'Company name', 6], ['email', 'Email', 6], ['phone', 'Phone', 6],
                ['website', 'Website', 6], ['taxNumber', 'Tax number', 6],
              ].map(([name, label, size]) => (
                <Grid item xs={12} sm={size} key={name}><TextField fullWidth size="small" label={label} name={name} value={editVendor[name] || ''} onChange={editField} /></Grid>
              ))}
              <Grid item xs={12} sm={4}>
                <TextField select fullWidth size="small" label="Payment terms" name="paymentTerms" value={editVendor.paymentTerms || ''} onChange={editField}>
                  <MenuItem value=""><em>None</em></MenuItem>
                  {PAYMENT_TERMS_OPTIONS.map((term) => <MenuItem key={term} value={term}>{term}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Preferred currency" name="preferredCurrency" value={editVendor.preferredCurrency || ''} onChange={editField} /></Grid>
              <Grid item xs={12} sm={4}>
                <TextField select fullWidth size="small" label="Status" name="status" value={editVendor.status || 'Active'} onChange={editField}>
                  {['Active', 'Inactive'].map((option) => <MenuItem key={option} value={option}>{option}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12}><Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Address</Typography></Grid>
              {[['street', 'Street', 12], ['city', 'City', 6], ['state', 'State', 6], ['country', 'Country', 6], ['postalCode', 'Postal code', 6]].map(([name, label, size]) => (
                <Grid item xs={12} sm={size} key={name}><TextField fullWidth size="small" label={label} name={name} value={editVendor.address?.[name] || ''} onChange={editField} /></Grid>
              ))}
              <Grid item xs={12}><TextField fullWidth size="small" label="Notes" name="notes" value={editVendor.notes || ''} onChange={editField} multiline minRows={2} /></Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditVendor(null)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={saveEdit} disabled={saving || !String(editVendor?.vendorName || '').trim()}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogActions>
      </Dialog>

      {/* Delete vendor */}
      <Dialog open={Boolean(deleteTarget)} onClose={() => !saving && setDeleteTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete {deleteTarget?.vendorName}?</DialogTitle>
        <DialogContent dividers>
          {deleteTarget?.summary.local.remaining > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>You still owe this vendor {money('LOCAL', deleteTarget.summary.local.remaining)}.</Alert>
          )}
          <Typography variant="body2">
            The vendor record is removed. {deleteTarget?.summary.orders ? `Their ${deleteTarget.summary.orders} purchase order(s) stay in the Purchase Report and will show here as a deleted vendor.` : ''}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={saving}>Cancel</Button>
          <Button color="error" variant="contained" onClick={confirmDelete} disabled={saving}>{saving ? 'Deleting…' : 'Delete'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ViewVendors;
