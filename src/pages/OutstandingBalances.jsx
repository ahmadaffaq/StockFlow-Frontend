import React, { useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Divider, Grid, IconButton, InputAdornment, Paper, Skeleton, Table, TableBody, TableCell,
  TableContainer, TableFooter, TableHead, TablePagination, TableRow, TableSortLabel, TextField, Tooltip, Typography,
  useMediaQuery, MenuItem,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import AddCardOutlinedIcon from '@mui/icons-material/AddCardOutlined';
import MoneyOffIcon from '@mui/icons-material/MoneyOff';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import FunctionsOutlinedIcon from '@mui/icons-material/FunctionsOutlined';
import AddPaymentModal from '../components/AddPaymentModal';
import DownloadPdfButton from '../components/DownloadPdfButton';
import useReceivablesData from '../components/receivables/useReceivablesData';
import { WriteOffDialog, RegisterCustomerDialog } from '../components/receivables/ReceivableDialogs';
import { StatCard, CustomerCell, RiskChip, AgingBar, bucketColor } from '../components/receivables/ReceivableUi';
import { hasStaffPermission } from '../utils/staffPermissions';
import { AGING_BUCKETS, buildReceivables, summarizeReceivables } from '../utils/receivables';
import { formatMoney } from '../utils/businessProfile';
import BalanceCheck from '../components/receivables/BalanceCheck';
import { localDateKey } from '../utils/money';
import { downloadReportPdf, pdfMoney } from '../utils/reportPdf';

const RISK_ORDER = { High: 4, Medium: 3, Review: 2, Low: 1 };

const sortValue = (row, key) => {
  if (key === 'name') return row.name.toLowerCase();
  if (key === 'risk') return RISK_ORDER[row.risk] || 0;
  if (key === 'oldestDays') return row.oldestDays ?? -1;
  if (key in row.aging) return row.aging[key];
  return row[key] ?? 0;
};

const daysText = (days) => (days === null ? '—' : days === 0 ? 'Not yet due' : `${days} day${days === 1 ? '' : 's'}`);

const OutstandingBalances = () => {
  const authUser = useSelector((state) => state.auth.user);
  const navigate = useNavigate();
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('md'));
  const canAddPayment = hasStaffPermission(authUser, 'customerLedger', 'create');
  const { customers, sales, sellers, loading, error, warning, reload, isAdmin } = useReceivablesData(authUser);

  const [sellerId, setSellerId] = useState('all');
  const [search, setSearch] = useState('');
  const [bucket, setBucket] = useState(null);
  const [sort, setSort] = useState({ key: 'receivable', direction: 'desc' });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [paymentFor, setPaymentFor] = useState(null);
  const [writeOffFor, setWriteOffFor] = useState(null);
  const [registerFor, setRegisterFor] = useState(null);
  const [notice, setNotice] = useState(null);

  const rows = useMemo(
    () => buildReceivables({ customers, sales, sellerId: isAdmin ? sellerId : 'all', onlyWithSales: !isAdmin })
      .filter((row) => row.receivable > 0),
    [customers, sales, sellerId, isAdmin],
  );
  const summary = useMemo(() => summarizeReceivables(rows), [rows]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = rows.filter((row) => (!bucket || row.aging[bucket] > 0)
      && (!query || row.name.toLowerCase().includes(query) || row.contact.toLowerCase().includes(query)));
    const direction = sort.direction === 'asc' ? 1 : -1;
    return filtered.sort((a, b) => {
      const left = sortValue(a, sort.key);
      const right = sortValue(b, sort.key);
      if (left < right) return -direction;
      if (left > right) return direction;
      return b.receivable - a.receivable;
    });
  }, [rows, search, bucket, sort]);

  const totals = useMemo(() => {
    const result = { receivable: 0, current: 0, d30: 0, d60: 0, d90: 0, d90plus: 0, other: 0 };
    visible.forEach((row) => {
      result.receivable += row.receivable;
      AGING_BUCKETS.forEach(({ key }) => { result[key] += row.aging[key]; });
    });
    return result;
  }, [visible]);

  const pageRows = visible.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  const highRisk = rows.filter((row) => row.risk === 'High');
  const highRiskAmount = highRisk.reduce((sum, row) => sum + row.receivable, 0);
  const sellerName = sellers.find((seller) => seller._id === sellerId);
  const scopeLabel = sellerId === 'all' ? 'All sellers' : (sellerName?.name || sellerName?.username || 'Selected seller');
  const bucketLabel = AGING_BUCKETS.find((item) => item.key === bucket)?.label;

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

  const reportRows = () => visible.map((row) => [
    `${row.name}${row.registered ? '' : ' (walk-in)'}`,
    row.contact || '-',
    pdfMoney(row.receivable),
    ...AGING_BUCKETS.map(({ key }) => (row.aging[key] ? pdfMoney(row.aging[key]) : '-')),
    daysText(row.oldestDays),
    row.risk || '-',
  ]);

  const downloadPdf = () => downloadReportPdf({
    title: 'Outstanding Balances',
    subtitle: `Receivables aging · ${isAdmin ? scopeLabel : 'My customers'}${bucketLabel ? ` · ${bucketLabel}` : ''}`,
    fileName: 'outstanding-balances',
    orientation: 'landscape',
    summary: [
      { label: 'Total outstanding', value: pdfMoney(summary.receivable), tone: 'bad' },
      { label: 'Overdue', value: pdfMoney(summary.overdue), tone: summary.overdue > 0 ? 'bad' : 'good' },
      { label: 'Over 90 days', value: pdfMoney(summary.aging.d90plus), tone: summary.aging.d90plus > 0 ? 'bad' : 'good' },
      { label: 'Customers owing', value: String(summary.outstanding) },
    ],
    sections: [{
      head: ['Customer', 'Contact', 'Balance', ...AGING_BUCKETS.map((item) => item.short), 'Oldest due', 'Risk'],
      body: reportRows(),
      foot: ['Total', '', pdfMoney(totals.receivable), ...AGING_BUCKETS.map(({ key }) => pdfMoney(totals[key])), '', ''],
      money: [2, 3, 4, 5, 6, 7, 8],
    }],
    note: 'Aging uses each invoice’s due date (or invoice date when there is none). Unapplied payments settle the oldest invoices first. "Other" is an opening balance or adjustment with no invoice date.',
  });

  const downloadCsv = () => {
    const head = ['Customer', 'Registered', 'Contact', 'Balance', ...AGING_BUCKETS.map((item) => item.label), 'Days overdue', 'Risk'];
    const body = visible.map((row) => [
      row.name, row.registered ? 'Yes' : 'No', row.contact || '', row.receivable.toFixed(2),
      ...AGING_BUCKETS.map(({ key }) => row.aging[key].toFixed(2)), row.oldestDays ?? '', row.risk || '',
    ]);
    const csv = [head, ...body].map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `outstanding-balances-${localDateKey(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const actionsFor = (row) => (
    <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
      <Tooltip title="View statement">
        <IconButton size="small" color="primary" onClick={() => navigate(`../customer-statement/${encodeURIComponent(row._id)}`)} aria-label={`View statement for ${row.name}`}>
          <ReceiptLongOutlinedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      {canAddPayment && (
        <Tooltip title="Receive payment">
          <IconButton size="small" color="success" onClick={() => setPaymentFor(row)} aria-label={`Receive payment from ${row.name}`}>
            <AddCardOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
      {isAdmin && (row.registered ? (
        <Tooltip title="Write off bad debt">
          <IconButton size="small" color="warning" onClick={() => setWriteOffFor(row)} aria-label={`Write off debt for ${row.name}`}>
            <MoneyOffIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ) : (
        <Tooltip title="Register customer">
          <IconButton size="small" onClick={() => setRegisterFor(row)} aria-label={`Register ${row.name}`}>
            <PersonAddAltOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ))}
    </Box>
  );

  const amountCell = (value, key) => (
    <TableCell key={key} align="right" sx={{ whiteSpace: 'nowrap', color: value ? 'text.primary' : 'text.disabled', fontWeight: value && key === 'd90plus' ? 700 : 400 }}>
      {value ? formatMoney(value) : '—'}
    </TableCell>
  );

  return (
    <Box sx={{ width: '100%', pb: 4 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>Outstanding balances</Typography>
          <Typography variant="body2" color="text.secondary">Who owes money, for how long, and where to follow up first.</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Tooltip title="Refresh">
            <span>
              <IconButton onClick={reload} disabled={loading} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh"><RefreshIcon /></IconButton>
            </span>
          </Tooltip>
          <Button variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={downloadCsv} disabled={loading || visible.length === 0}>CSV</Button>
          <DownloadPdfButton onDownload={downloadPdf} disabled={loading || visible.length === 0} />
        </Box>
      </Box>

      {notice && <Alert severity={notice.severity} sx={{ mb: 2 }} onClose={() => setNotice(null)}>{notice.message}</Alert>}
      {warning && <Alert severity="warning" sx={{ mb: 2 }}>{warning}</Alert>}
      <BalanceCheck rows={loading ? [] : rows} isAdmin={isAdmin} onDone={reload} />

      {/* Summary */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { label: 'Total outstanding', value: formatMoney(summary.receivable), hint: `${summary.outstanding} customer${summary.outstanding === 1 ? '' : 's'}`, icon: <AccountBalanceWalletOutlinedIcon />, tone: 'primary' },
          { label: 'Overdue', value: formatMoney(summary.overdue), hint: summary.receivable ? `${Math.round((summary.overdue / summary.receivable) * 100)}% of outstanding` : 'Nothing outstanding', icon: <ScheduleOutlinedIcon />, tone: summary.overdue > 0 ? 'warning' : 'success' },
          { label: 'High risk (90+ days)', value: formatMoney(highRiskAmount), hint: `${highRisk.length} customer${highRisk.length === 1 ? '' : 's'} to chase first`, icon: <ReportProblemOutlinedIcon />, tone: highRisk.length ? 'error' : 'success' },
          { label: 'Average balance', value: formatMoney(summary.average), hint: 'Per customer who owes money', icon: <FunctionsOutlinedIcon />, tone: 'info' },
        ].map((card) => (
          <Grid item xs={12} sm={6} lg={3} key={card.label}>
            {loading ? <Skeleton variant="rounded" height={92} /> : <StatCard {...card} />}
          </Grid>
        ))}
      </Grid>

      {/* Aging */}
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, mb: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
          <Typography sx={{ fontWeight: 700 }}>Receivables aging</Typography>
          <Typography variant="caption" color="text.secondary">Days past the due date. Click a period to filter the list.</Typography>
        </Box>
        {loading ? <Skeleton variant="rounded" height={90} /> : (
          <AgingBar aging={summary.aging} total={summary.receivable} selected={bucket} onSelect={(key) => { setBucket(key); setPage(0); }} />
        )}
      </Paper>

      <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden' }}>
        <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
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
              <MenuItem value="receivable:desc">Highest balance</MenuItem>
              <MenuItem value="oldestDays:desc">Most overdue</MenuItem>
              <MenuItem value="risk:desc">Highest risk</MenuItem>
              <MenuItem value="name:asc">Name A–Z</MenuItem>
            </TextField>
          )}
          {bucket && <Chip label={`Period: ${bucketLabel}`} onDelete={() => setBucket(null)} color="primary" variant="outlined" />}
        </Box>
        <Divider />

        {loading ? (
          <Box sx={{ p: 2 }}>{[0, 1, 2, 3, 4].map((key) => <Skeleton key={key} height={52} />)}</Box>
        ) : error ? (
          <Alert severity="error" sx={{ m: 2 }} action={<Button color="inherit" size="small" onClick={reload}>Retry</Button>}>{error}</Alert>
        ) : visible.length === 0 ? (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <Typography sx={{ fontWeight: 700 }}>{rows.length ? 'No customers match' : 'No outstanding balances'}</Typography>
            <Typography variant="body2" color="text.secondary">{rows.length ? 'Try another search or period.' : 'Every customer is fully paid.'}</Typography>
          </Box>
        ) : isPhone ? (
          <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {pageRows.map((row) => (
              <Paper key={row._id} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}>
                  <CustomerCell row={row} />
                  <RiskChip risk={row.risk} />
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', mt: 1.5 }}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Balance due</Typography>
                    <Typography sx={{ fontWeight: 800, color: 'error.main', fontSize: '1.1rem' }}>{formatMoney(row.receivable)}</Typography>
                  </Box>
                  <Box sx={{ textAlign: 'right' }}>
                    <Typography variant="caption" color="text.secondary">Oldest due</Typography>
                    <Typography sx={{ fontWeight: 600 }}>{daysText(row.oldestDays)}</Typography>
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', bgcolor: 'action.hover', mt: 1 }}>
                  {AGING_BUCKETS.filter(({ key }) => row.aging[key] > 0).map(({ key, label }) => (
                    <Tooltip key={key} title={`${label}: ${formatMoney(row.aging[key])}`}>
                      <Box sx={{ width: `${(row.aging[key] / row.receivable) * 100}%`, bgcolor: bucketColor(theme, key) }} />
                    </Tooltip>
                  ))}
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>{actionsFor(row)}</Box>
              </Paper>
            ))}
          </Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ '& td, & th': { py: 1.25 } }}>
              <TableHead>
                <TableRow>
                  {[
                    { key: 'name', label: 'Customer' },
                    { key: 'receivable', label: 'Balance due', align: 'right' },
                    ...AGING_BUCKETS.map((item) => ({ key: item.key, label: item.short, align: 'right', hint: item.label })),
                    { key: 'oldestDays', label: 'Oldest due', align: 'right' },
                    { key: 'risk', label: 'Risk', align: 'center' },
                  ].map((column) => (
                    <TableCell key={column.key} align={column.align} sx={{ fontWeight: 700, whiteSpace: 'nowrap', color: 'text.secondary' }}>
                      <Tooltip title={column.hint || ''} disableHoverListener={!column.hint}>
                        <TableSortLabel active={sort.key === column.key} direction={sort.key === column.key ? sort.direction : 'desc'} onClick={() => changeSort(column.key)}>
                          {column.label}
                        </TableSortLabel>
                      </Tooltip>
                    </TableCell>
                  ))}
                  <TableCell align="right" sx={{ fontWeight: 700, color: 'text.secondary' }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((row) => (
                  <TableRow key={row._id} hover>
                    <TableCell sx={{ maxWidth: 260 }}><CustomerCell row={row} /></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 800, color: 'error.main' }}>{formatMoney(row.receivable)}</TableCell>
                    {AGING_BUCKETS.map(({ key }) => amountCell(row.aging[key], key))}
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{daysText(row.oldestDays)}</TableCell>
                    <TableCell align="center"><RiskChip risk={row.risk} /></TableCell>
                    <TableCell align="right">{actionsFor(row)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', borderBottom: 0, bgcolor: 'action.hover', whiteSpace: 'nowrap' } }}>
                  <TableCell>Total · {visible.length}</TableCell>
                  <TableCell align="right" sx={{ color: 'error.main !important' }}>{formatMoney(totals.receivable)}</TableCell>
                  {AGING_BUCKETS.map(({ key }) => <TableCell key={key} align="right">{totals[key] ? formatMoney(totals[key]) : '—'}</TableCell>)}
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

      <WriteOffDialog customer={writeOffFor} onClose={() => setWriteOffFor(null)} onDone={finish} />
      <RegisterCustomerDialog customer={registerFor} onClose={() => setRegisterFor(null)} onDone={finish} />
      {paymentFor && <AddPaymentModal open customer={paymentFor} onClose={() => { setPaymentFor(null); reload(); }} />}
    </Box>
  );
};

export default OutstandingBalances;
