import React, { useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Divider, Grid, IconButton, InputAdornment, LinearProgress, ListItemIcon, Menu, MenuItem,
  Paper, Skeleton, Table, TableBody, TableCell, TableContainer, TableFooter, TableHead, TablePagination, TableRow,
  TableSortLabel, TextField, Tooltip, Typography, useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import AddCardOutlinedIcon from '@mui/icons-material/AddCardOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import MoneyOffIcon from '@mui/icons-material/MoneyOff';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import SavingsOutlinedIcon from '@mui/icons-material/SavingsOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import AddPaymentModal from '../components/AddPaymentModal';
import DownloadPdfButton from '../components/DownloadPdfButton';
import useReceivablesData from '../components/receivables/useReceivablesData';
import { WriteOffDialog, RegisterCustomerDialog } from '../components/receivables/ReceivableDialogs';
import { StatCard, CustomerCell, StatusChip } from '../components/receivables/ReceivableUi';
import { hasStaffPermission } from '../utils/staffPermissions';
import { buildReceivables, summarizeReceivables } from '../utils/receivables';
import { formatMoney } from '../utils/businessProfile';
import BalanceCheck from '../components/receivables/BalanceCheck';
import { downloadReportPdf, pdfMoney, pdfDate } from '../utils/reportPdf';

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'owing', label: 'Owes money' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'clear', label: 'Clear' },
  { key: 'advance', label: 'Advance' },
];

const matchesStatus = (row, filter) => {
  if (filter === 'owing') return row.receivable > 0;
  if (filter === 'overdue') return row.status === 'overdue';
  if (filter === 'clear') return row.status === 'clear';
  if (filter === 'advance') return row.status === 'advance';
  return true;
};

const COLUMNS = [
  { key: 'name', label: 'Customer' },
  { key: 'invoiceCount', label: 'Invoices', align: 'right' },
  { key: 'totalPurchases', label: 'Purchases', align: 'right' },
  { key: 'totalPaid', label: 'Paid', align: 'right' },
  { key: 'balance', label: 'Balance', align: 'right' },
  { key: 'status', label: 'Status', align: 'center', sortable: false },
  { key: 'lastSaleDate', label: 'Last sale', align: 'right' },
];

const sortValue = (row, key) => {
  if (key === 'name') return row.name.toLowerCase();
  if (key === 'lastSaleDate') return row.lastSaleDate ? row.lastSaleDate.getTime() : 0;
  return row[key] ?? 0;
};

const shortDate = (date) => (date ? date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

const paidShare = (row) => (row.totalPurchases > 0 ? Math.min(100, Math.round((row.totalPaid / row.totalPurchases) * 100)) : 0);

const CustomerLedger = () => {
  const authUser = useSelector((state) => state.auth.user);
  const navigate = useNavigate();
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('md'));
  const canAddPayment = hasStaffPermission(authUser, 'customerLedger', 'create');
  const { customers, sales, sellers, loading, error, warning, reload, isAdmin } = useReceivablesData(authUser);

  const [sellerId, setSellerId] = useState('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'balance', direction: 'desc' });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [menu, setMenu] = useState(null);
  const [paymentFor, setPaymentFor] = useState(null);
  const [writeOffFor, setWriteOffFor] = useState(null);
  const [registerFor, setRegisterFor] = useState(null);
  const [notice, setNotice] = useState(null);

  const rows = useMemo(
    () => buildReceivables({ customers, sales, sellerId: isAdmin ? sellerId : 'all', onlyWithSales: !isAdmin }),
    [customers, sales, sellerId, isAdmin],
  );
  const summary = useMemo(() => summarizeReceivables(rows), [rows]);
  const counts = useMemo(
    () => Object.fromEntries(STATUS_FILTERS.map((filter) => [filter.key, rows.filter((row) => matchesStatus(row, filter.key)).length])),
    [rows],
  );

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = rows.filter((row) => matchesStatus(row, statusFilter)
      && (!query || row.name.toLowerCase().includes(query) || row.contact.toLowerCase().includes(query)));
    const direction = sort.direction === 'asc' ? 1 : -1;
    return filtered.sort((a, b) => {
      const left = sortValue(a, sort.key);
      const right = sortValue(b, sort.key);
      if (left < right) return -direction;
      if (left > right) return direction;
      return a.name.localeCompare(b.name);
    });
  }, [rows, search, statusFilter, sort]);

  const totals = useMemo(() => visible.reduce((sum, row) => ({
    purchases: sum.purchases + row.totalPurchases,
    paid: sum.paid + row.totalPaid,
    receivable: sum.receivable + row.receivable,
    advance: sum.advance + row.advance,
  }), { purchases: 0, paid: 0, receivable: 0, advance: 0 }), [visible]);

  const pageRows = visible.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  const sellerName = sellers.find((seller) => seller._id === sellerId);
  const scopeLabel = sellerId === 'all' ? 'All sellers' : (sellerName?.name || sellerName?.username || 'Selected seller');

  const changeSort = (key) => {
    setSort((current) => ({ key, direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc' }));
    setPage(0);
  };

  const finish = (message, severity = 'success') => {
    setWriteOffFor(null);
    setRegisterFor(null);
    setNotice({ message, severity });
    reload();
  };

  const openStatement = (row) => navigate(`../customer-statement/${encodeURIComponent(row._id)}`);

  const downloadPdf = () => downloadReportPdf({
    title: 'Customer Ledger',
    subtitle: `${isAdmin ? scopeLabel : 'My customers'} · ${STATUS_FILTERS.find((f) => f.key === statusFilter)?.label} · ${visible.length} customers`,
    fileName: 'customer-ledger',
    orientation: 'landscape',
    summary: [
      { label: 'Total receivable', value: pdfMoney(summary.receivable), tone: 'bad' },
      { label: 'Overdue', value: pdfMoney(summary.overdue), tone: summary.overdue > 0 ? 'bad' : 'good' },
      { label: 'Customer advances', value: pdfMoney(summary.advances) },
      { label: 'Customers owing', value: `${summary.outstanding} of ${summary.customers}` },
    ],
    sections: [{
      head: ['Customer', 'Contact', 'Invoices', 'Purchases', 'Paid', 'Balance', 'Status', 'Last sale'],
      body: visible.map((row) => [
        `${row.name}${row.registered ? '' : ' (walk-in)'}`,
        row.contact || '-',
        String(row.invoiceCount),
        pdfMoney(row.totalPurchases),
        pdfMoney(row.totalPaid),
        row.balance < 0 ? `${pdfMoney(-row.balance)} advance` : pdfMoney(row.balance),
        row.status === 'overdue' ? `Overdue ${row.oldestDays}d` : row.status[0].toUpperCase() + row.status.slice(1),
        row.lastSaleDate ? pdfDate(row.lastSaleDate) : '-',
      ]),
      foot: ['Total', '', '', pdfMoney(totals.purchases), pdfMoney(totals.paid), pdfMoney(totals.receivable), '', ''],
      money: [2, 3, 4, 5],
    }],
    note: 'Balance is what the customer owes after all sales, payments, refunds and write-offs. "Advance" means the customer has paid more than they owe.',
  });

  const actionsFor = (row) => (
    <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.5 }}>
      <Tooltip title="View statement">
        <IconButton size="small" color="primary" onClick={() => openStatement(row)} aria-label={`View statement for ${row.name}`}>
          <ReceiptLongOutlinedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      {canAddPayment && (
        <Tooltip title={row.receivable > 0 ? 'Receive payment' : 'Nothing to collect'}>
          <span>
            <IconButton size="small" color="success" disabled={row.receivable <= 0} onClick={() => setPaymentFor(row)} aria-label={`Receive payment from ${row.name}`}>
              <AddCardOutlinedIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      )}
      {isAdmin && (
        <IconButton size="small" onClick={(event) => setMenu({ anchor: event.currentTarget, row })} aria-label={`More actions for ${row.name}`}>
          <MoreVertIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );

  return (
    <Box sx={{ width: '100%', pb: 4 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>Customer ledger</Typography>
          <Typography variant="body2" color="text.secondary">What every customer has bought, paid and still owes.</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="Refresh">
            <span>
              <IconButton onClick={reload} disabled={loading} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh"><RefreshIcon /></IconButton>
            </span>
          </Tooltip>
          <DownloadPdfButton onDownload={downloadPdf} disabled={loading || visible.length === 0} />
        </Box>
      </Box>

      {notice && <Alert severity={notice.severity} sx={{ mb: 2 }} onClose={() => setNotice(null)}>{notice.message}</Alert>}
      {warning && <Alert severity="warning" sx={{ mb: 2 }}>{warning}</Alert>}
      <BalanceCheck rows={loading ? [] : rows} isAdmin={isAdmin} onDone={reload} />

      {/* Summary */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { label: 'Total receivable', value: formatMoney(summary.receivable), hint: `${summary.outstanding} customer${summary.outstanding === 1 ? '' : 's'} owe money`, icon: <AccountBalanceWalletOutlinedIcon />, tone: 'primary' },
          { label: 'Overdue', value: formatMoney(summary.overdue), hint: `${summary.overdueCustomers} customer${summary.overdueCustomers === 1 ? '' : 's'} past due date`, icon: <ScheduleOutlinedIcon />, tone: summary.overdue > 0 ? 'error' : 'success' },
          { label: 'Customer advances', value: formatMoney(summary.advances), hint: 'Paid in advance / credit held', icon: <SavingsOutlinedIcon />, tone: 'info' },
          { label: 'Customers', value: summary.customers, hint: `${rows.filter((row) => row.registered).length} registered · ${rows.filter((row) => !row.registered).length} walk-in`, icon: <GroupsOutlinedIcon />, tone: 'secondary' },
        ].map((card) => (
          <Grid item xs={12} sm={6} lg={3} key={card.label}>
            {loading ? <Skeleton variant="rounded" height={92} /> : <StatCard {...card} />}
          </Grid>
        ))}
      </Grid>

      <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden' }}>
        {/* Filters */}
        <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            <TextField
              size="small" placeholder="Search name or phone" value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(0); }}
              sx={{ flex: '1 1 260px' }}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
            />
            {isAdmin && sellers.length > 0 && (
              <TextField select size="small" label="Seller" value={sellerId} onChange={(event) => { setSellerId(event.target.value); setPage(0); }} sx={{ flex: '0 1 220px', minWidth: 160 }}>
                <MenuItem value="all">All sellers</MenuItem>
                {sellers.map((seller) => <MenuItem key={seller._id} value={seller._id}>{seller.name || seller.username || seller.email}</MenuItem>)}
              </TextField>
            )}
            {isPhone && (
              <TextField select size="small" label="Sort by" value={`${sort.key}:${sort.direction}`} onChange={(event) => { const [key, direction] = event.target.value.split(':'); setSort({ key, direction }); }} sx={{ flex: '0 1 200px', minWidth: 160 }}>
                <MenuItem value="balance:desc">Highest balance</MenuItem>
                <MenuItem value="name:asc">Name A–Z</MenuItem>
                <MenuItem value="lastSaleDate:desc">Latest sale</MenuItem>
                <MenuItem value="totalPurchases:desc">Most purchases</MenuItem>
              </TextField>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {STATUS_FILTERS.map((filter) => (
              <Chip
                key={filter.key}
                label={`${filter.label} (${counts[filter.key] ?? 0})`}
                onClick={() => { setStatusFilter(filter.key); setPage(0); }}
                color={statusFilter === filter.key ? 'primary' : 'default'}
                variant={statusFilter === filter.key ? 'filled' : 'outlined'}
                sx={{ fontWeight: 600 }}
              />
            ))}
          </Box>
          {isAdmin && sellerId !== 'all' && (
            <Typography variant="caption" color="text.secondary">
              Showing customers who bought from {scopeLabel}. Balances are each customer’s full balance across all sellers.
            </Typography>
          )}
        </Box>
        <Divider />

        {loading ? (
          <Box sx={{ p: 2 }}>{[0, 1, 2, 3, 4].map((key) => <Skeleton key={key} height={52} />)}</Box>
        ) : error ? (
          <Alert severity="error" sx={{ m: 2 }} action={<Button color="inherit" size="small" onClick={reload}>Retry</Button>}>{error}</Alert>
        ) : visible.length === 0 ? (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <Typography sx={{ fontWeight: 700 }}>No customers found</Typography>
            <Typography variant="body2" color="text.secondary">
              {rows.length ? 'Try another search or filter.' : 'Customers appear here after their first sale.'}
            </Typography>
          </Box>
        ) : isPhone ? (
          /* Phone: one card per customer */
          <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {pageRows.map((row) => (
              <Paper key={row._id} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}>
                  <CustomerCell row={row} />
                  <StatusChip row={row} />
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mt: 1.5 }}>
                  {[
                    ['Purchases', formatMoney(row.totalPurchases)],
                    ['Paid', formatMoney(row.totalPaid)],
                    [row.balance < 0 ? 'Advance' : 'Balance', formatMoney(row.balance < 0 ? row.advance : row.balance)],
                  ].map(([label, value], index) => (
                    <Box key={label}>
                      <Typography variant="caption" color="text.secondary">{label}</Typography>
                      <Typography sx={{ fontWeight: index === 2 ? 800 : 600, fontSize: '0.9rem', color: index === 2 ? (row.balance > 0 ? 'error.main' : row.balance < 0 ? 'info.main' : 'success.main') : 'text.primary' }}>
                        {value}
                      </Typography>
                    </Box>
                  ))}
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1 }}>
                  <Typography variant="caption" color="text.secondary">{row.invoiceCount} invoice{row.invoiceCount === 1 ? '' : 's'} · Last sale {shortDate(row.lastSaleDate)}</Typography>
                  {actionsFor(row)}
                </Box>
              </Paper>
            ))}
          </Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ '& td, & th': { py: 1.25 } }}>
              <TableHead>
                <TableRow>
                  {COLUMNS.map((column) => (
                    <TableCell key={column.key} align={column.align} sx={{ fontWeight: 700, whiteSpace: 'nowrap', color: 'text.secondary' }}>
                      {column.sortable === false ? column.label : (
                        <TableSortLabel active={sort.key === column.key} direction={sort.key === column.key ? sort.direction : 'desc'} onClick={() => changeSort(column.key)}>
                          {column.label}
                        </TableSortLabel>
                      )}
                    </TableCell>
                  ))}
                  <TableCell align="right" sx={{ fontWeight: 700, color: 'text.secondary' }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((row) => (
                  <TableRow key={row._id} hover>
                    <TableCell sx={{ maxWidth: 280 }}><CustomerCell row={row} /></TableCell>
                    <TableCell align="right">{row.invoiceCount}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(row.totalPurchases)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {formatMoney(row.totalPaid)}
                      {row.totalPurchases > 0 && (
                        <Tooltip title={`${paidShare(row)}% of purchases paid`}>
                          <LinearProgress variant="determinate" value={paidShare(row)} color={paidShare(row) >= 100 ? 'success' : 'primary'} sx={{ mt: 0.5, height: 4, borderRadius: 2, width: 90, ml: 'auto' }} />
                        </Tooltip>
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 800, color: row.balance > 0 ? 'error.main' : row.balance < 0 ? 'info.main' : 'success.main' }}>
                      {row.balance < 0 ? `${formatMoney(row.advance)} adv.` : formatMoney(row.balance)}
                    </TableCell>
                    <TableCell align="center"><StatusChip row={row} /></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{shortDate(row.lastSaleDate)}</TableCell>
                    <TableCell align="right">{actionsFor(row)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', borderBottom: 0, bgcolor: 'action.hover' } }}>
                  <TableCell>Total · {visible.length} customer{visible.length === 1 ? '' : 's'}</TableCell>
                  <TableCell />
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(totals.purchases)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(totals.paid)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', color: 'error.main !important' }}>
                    {formatMoney(totals.receivable)}
                    {totals.advance > 0 && <Typography variant="caption" display="block" color="info.main">{formatMoney(totals.advance)} advances</Typography>}
                  </TableCell>
                  <TableCell colSpan={3} />
                </TableRow>
              </TableFooter>
            </Table>
          </TableContainer>
        )}

        {!loading && !error && visible.length > 0 && (
          <TablePagination
            component="div" count={visible.length} page={page} rowsPerPage={rowsPerPage}
            onPageChange={(event, next) => setPage(next)}
            onRowsPerPageChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(0); }}
            rowsPerPageOptions={[25, 50, 100]}
            sx={{ borderTop: 1, borderColor: 'divider' }}
          />
        )}
      </Paper>

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {menu?.row.registered ? (
          <MenuItem disabled={menu.row.receivable <= 0} onClick={() => { setWriteOffFor(menu.row); setMenu(null); }}>
            <ListItemIcon><MoneyOffIcon fontSize="small" color="warning" /></ListItemIcon>
            Write off bad debt
          </MenuItem>
        ) : (
          <MenuItem onClick={() => { setRegisterFor(menu?.row); setMenu(null); }}>
            <ListItemIcon><PersonAddAltOutlinedIcon fontSize="small" /></ListItemIcon>
            Register customer
          </MenuItem>
        )}
      </Menu>

      <WriteOffDialog customer={writeOffFor} onClose={() => setWriteOffFor(null)} onDone={finish} />
      <RegisterCustomerDialog customer={registerFor} onClose={() => setRegisterFor(null)} onDone={finish} />
      {paymentFor && (
        <AddPaymentModal open customer={paymentFor} onClose={() => { setPaymentFor(null); reload(); }} />
      )}
    </Box>
  );
};

export default CustomerLedger;
