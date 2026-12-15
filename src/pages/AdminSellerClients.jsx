import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Avatar, Box, Button, Chip, Grid, IconButton, InputAdornment, Paper, Skeleton, Table, TableBody, TableCell,
  TableContainer, TableFooter, TableHead, TableRow, TableSortLabel, TextField, Tooltip, Typography, useMediaQuery,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import { useSelector } from 'react-redux';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import API from '../api/api';
import DownloadPdfButton from '../components/DownloadPdfButton';
import { StatCard } from '../components/receivables/ReceivableUi';
import { sellerSummary, clientKeyOf, totalsOf } from '../utils/clientStats';
import { formatMoney } from '../utils/businessProfile';
import { roundMoney } from '../utils/money';
import { downloadReportPdf, pdfDate, pdfMoney } from '../utils/reportPdf';

const shortDate = (date) => (date ? date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

const COLUMNS = [
  { key: 'name', label: 'Seller' },
  { key: 'clients', label: 'Clients', align: 'right' },
  { key: 'invoiceCount', label: 'Invoices', align: 'right' },
  { key: 'invoiced', label: 'Sales (net)', align: 'right' },
  { key: 'month', label: 'This month', align: 'right' },
  { key: 'due', label: 'Still due', align: 'right' },
  { key: 'lastSale', label: 'Last sale', align: 'right' },
];

// Staff & clients: one row per person who sells (the owner and each staff
// member), with figures from that person's own invoices.
const AdminSellerClients = () => {
  const authUser = useSelector((state) => state.auth.user);
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('md'));
  const [state, setState] = useState({ loading: true, error: '', sellers: [], sales: [] });
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: 'invoiced', direction: 'desc' });

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    const [sellersResult, salesResult] = await Promise.allSettled([API.get('/users/sellers'), API.get('/sales')]);
    if (sellersResult.status === 'rejected' && salesResult.status === 'rejected') {
      setState({ loading: false, error: sellersResult.reason?.response?.data?.message || 'Could not load staff and sales.', sellers: [], sales: [] });
      return;
    }
    const list = (result) => (result.status === 'fulfilled' && Array.isArray(result.value?.data) ? result.value.data : []);
    setState({
      loading: false,
      error: salesResult.status === 'rejected' ? 'Sales could not be loaded, so the figures below are empty.' : '',
      sellers: list(sellersResult),
      sales: list(salesResult),
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const bySeller = new Map();
    state.sales.forEach((sale) => {
      const id = String(sale.sellerId?._id ?? sale.sellerId ?? '');
      if (!bySeller.has(id)) bySeller.set(id, []);
      bySeller.get(id).push(sale);
    });
    const ownerId = String(authUser?._id ?? authUser?.id ?? '');
    const people = [
      { _id: ownerId, username: authUser?.username || 'Owner', email: authUser?.email, owner: true },
      ...state.sellers.filter((seller) => String(seller._id) !== ownerId),
    ];
    const known = new Set(people.map((person) => String(person._id)));
    // Sales by a staff account that no longer exists still count.
    bySeller.forEach((sales, id) => {
      if (id && !known.has(id)) people.push({ _id: id, username: sales[0]?.sellerName || 'Former staff', removed: true });
    });
    return people.map((person) => {
      const summary = sellerSummary(bySeller.get(String(person._id)) || []);
      return {
        ...person,
        ...summary,
        name: person.owner ? `${person.username} (you)` : person.username,
        detail: [person.sellingPoint || person.shopName, person.phone, person.email].filter(Boolean).join(' · '),
      };
    });
  }, [state.sales, state.sellers, authUser]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = rows.filter((row) => !query || row.name.toLowerCase().includes(query) || row.detail.toLowerCase().includes(query));
    const direction = sort.direction === 'asc' ? 1 : -1;
    const value = (row) => (sort.key === 'name' ? row.name.toLowerCase() : sort.key === 'lastSale' ? (row.lastSale?.getTime() ?? 0) : row[sort.key] ?? 0);
    return filtered.sort((a, b) => (value(a) < value(b) ? -direction : value(a) > value(b) ? direction : 0));
  }, [rows, search, sort]);

  const totals = useMemo(() => {
    const all = totalsOf(state.sales);
    return {
      ...all,
      clients: new Set(state.sales.map(clientKeyOf)).size,
      month: roundMoney(rows.reduce((sum, row) => sum + row.month, 0)),
      staff: state.sellers.length,
    };
  }, [state.sales, state.sellers, rows]);

  const changeSort = (key) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc' }));

  const downloadPdf = () => downloadReportPdf({
    title: 'Staff & Clients',
    subtitle: `${visible.length} sellers · all-time figures`,
    fileName: 'staff-and-clients',
    orientation: 'landscape',
    summary: [
      { label: 'Sales (net)', value: pdfMoney(totals.invoiced) },
      { label: 'This month', value: pdfMoney(totals.month) },
      { label: 'Still due', value: pdfMoney(totals.due), tone: totals.due > 0 ? 'bad' : 'good' },
      { label: 'Clients', value: String(totals.clients) },
    ],
    sections: [{
      head: ['Seller', 'Details', 'Clients', 'Invoices', 'Sales (net)', 'This month', 'Still due', 'Last sale'],
      body: visible.map((row) => [row.name, row.detail || '-', String(row.clients), String(row.invoiceCount), pdfMoney(row.invoiced), pdfMoney(row.month), pdfMoney(row.due), row.lastSale ? pdfDate(row.lastSale) : '-']),
      foot: ['Total', '', String(totals.clients), String(totals.invoiceCount), pdfMoney(totals.invoiced), pdfMoney(totals.month), pdfMoney(totals.due), ''],
      money: [2, 3, 4, 5, 6],
    }],
    note: 'Sales are net of discounts and refunds. A client who bought from two sellers is counted once in the total.',
  });

  const personCell = (row) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
      <Avatar sx={{ width: 36, height: 36, fontSize: '0.8rem', fontWeight: 700, color: row.owner ? 'secondary.main' : 'primary.main', bgcolor: alpha(row.owner ? theme.palette.secondary.main : theme.palette.primary.main, 0.12) }}>
        {initials(row.username)}
      </Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Typography sx={{ fontWeight: 700 }} noWrap>{row.name}</Typography>
          {row.owner && <Chip label="Owner" size="small" color="secondary" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />}
          {row.removed && <Chip label="Removed" size="small" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />}
        </Box>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{row.detail || 'No contact details'}</Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ width: '100%', pb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>Staff & clients</Typography>
          <Typography variant="body2" color="text.secondary">How much each person sold, to how many clients, and what is still to collect.</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="Refresh">
            <span><IconButton onClick={load} disabled={state.loading} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh"><RefreshIcon /></IconButton></span>
          </Tooltip>
          <DownloadPdfButton onDownload={downloadPdf} disabled={state.loading || visible.length === 0} />
        </Box>
      </Box>

      {state.error && <Alert severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{state.error}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { label: 'Sales (net)', value: formatMoney(totals.invoiced), hint: `${totals.invoiceCount} invoices, all sellers`, icon: <BadgeOutlinedIcon />, tone: 'primary' },
          { label: 'This month', value: formatMoney(totals.month), hint: new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), icon: <CalendarMonthOutlinedIcon />, tone: 'success' },
          { label: 'Still due', value: formatMoney(totals.due), hint: 'Open on invoices', icon: <AccountBalanceWalletOutlinedIcon />, tone: totals.due > 0 ? 'error' : 'success' },
          { label: 'Clients', value: totals.clients, hint: `${totals.staff} staff + you`, icon: <GroupsOutlinedIcon />, tone: 'info' },
        ].map((card) => <Grid item xs={12} sm={6} lg={3} key={card.label}>{state.loading ? <Skeleton variant="rounded" height={92} /> : <StatCard {...card} />}</Grid>)}
      </Grid>

      <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden' }}>
        <Box sx={{ p: 2 }}>
          <TextField
            size="small" fullWidth placeholder="Search by name, shop, phone or email" value={search} onChange={(event) => setSearch(event.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
          />
        </Box>
        {state.loading ? (
          <Box sx={{ px: 2, pb: 2 }}>{[0, 1, 2].map((key) => <Skeleton key={key} height={56} />)}</Box>
        ) : visible.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 4, textAlign: 'center', borderTop: 1, borderColor: 'divider' }}>No seller matches your search.</Typography>
        ) : isPhone ? (
          <Box sx={{ px: 1.5, pb: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {visible.map((row) => (
              <Paper key={row._id} variant="outlined" component={RouterLink} to={`/admin/seller-clients/${row._id}`} sx={{ p: 1.5, borderRadius: 2, textDecoration: 'none', color: 'inherit', display: 'block' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                  {personCell(row)}
                  <ChevronRightIcon color="action" />
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mt: 1.25 }}>
                  {[['Sales', formatMoney(row.invoiced)], ['This month', formatMoney(row.month)], ['Due', formatMoney(row.due)]].map(([label, value], index) => (
                    <Box key={label}>
                      <Typography variant="caption" color="text.secondary">{label}</Typography>
                      <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', color: index === 2 && row.due > 0 ? 'error.main' : 'text.primary' }}>{value}</Typography>
                    </Box>
                  ))}
                </Box>
                <Typography variant="caption" color="text.secondary">{row.clients} client{row.clients === 1 ? '' : 's'} · {row.invoiceCount} invoice{row.invoiceCount === 1 ? '' : 's'} · last sale {shortDate(row.lastSale)}</Typography>
              </Paper>
            ))}
          </Box>
        ) : (
          <TableContainer sx={{ borderTop: 1, borderColor: 'divider' }}>
            <Table size="small" sx={{ '& td, & th': { py: 1.25 } }}>
              <TableHead>
                <TableRow>
                  {COLUMNS.map((column) => (
                    <TableCell key={column.key} align={column.align} sx={{ fontWeight: 700, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                      <TableSortLabel active={sort.key === column.key} direction={sort.key === column.key ? sort.direction : 'desc'} onClick={() => changeSort(column.key)}>{column.label}</TableSortLabel>
                    </TableCell>
                  ))}
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.map((row) => (
                  <TableRow key={row._id} hover>
                    <TableCell sx={{ maxWidth: 320 }}>{personCell(row)}</TableCell>
                    <TableCell align="right">{row.clients}</TableCell>
                    <TableCell align="right">{row.invoiceCount}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatMoney(row.invoiced)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(row.month)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 700, color: row.due > 0 ? 'error.main' : 'text.disabled' }}>{row.due > 0 ? formatMoney(row.due) : '—'}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{shortDate(row.lastSale)}</TableCell>
                    <TableCell align="right">
                      <Button size="small" variant="outlined" component={RouterLink} to={`/admin/seller-clients/${row._id}`} endIcon={<ChevronRightIcon />}>Clients</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', bgcolor: 'action.hover', whiteSpace: 'nowrap', borderBottom: 0 } }}>
                  <TableCell>Total · {visible.length} sellers</TableCell>
                  <TableCell align="right">{totals.clients}</TableCell>
                  <TableCell align="right">{totals.invoiceCount}</TableCell>
                  <TableCell align="right">{formatMoney(totals.invoiced)}</TableCell>
                  <TableCell align="right">{formatMoney(totals.month)}</TableCell>
                  <TableCell align="right" sx={{ color: `${totals.due > 0 ? theme.palette.error.main : 'inherit'} !important` }}>{formatMoney(totals.due)}</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              </TableFooter>
            </Table>
          </TableContainer>
        )}
      </Paper>
      {search && visible.length !== rows.length && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>The totals row and cards include every seller, not only the ones matching your search.</Typography>
      )}
    </Box>
  );
};

export default AdminSellerClients;
