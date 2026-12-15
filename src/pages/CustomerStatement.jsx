import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Divider, Grid, Link, Paper, Skeleton, Table, TableBody, TableCell, TableContainer,
  TableFooter, TableHead, TableRow, TextField, Tooltip, Typography, useMediaQuery,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddCardOutlinedIcon from '@mui/icons-material/AddCardOutlined';
import PointOfSaleOutlinedIcon from '@mui/icons-material/PointOfSaleOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import API from '../api/api';
import AddPaymentModal from '../components/AddPaymentModal';
import DownloadPdfButton from '../components/DownloadPdfButton';
import { StatCard, StatusChip, RiskChip, AgingBar } from '../components/receivables/ReceivableUi';
import { hasStaffPermission } from '../utils/staffPermissions';
import { buildReceivables, buildStatement, invoiceLabel, isRecordId, walkInEntries } from '../utils/receivables';
import { formatMoney } from '../utils/businessProfile';
import { endOfLocalDay, localDateKey, startOfLocalDay } from '../utils/money';
import { downloadReportPdf, pdfDate, pdfMoney } from '../utils/reportPdf';

const TYPE_TONE = {
  Invoice: 'primary',
  Payment: 'success',
  Refund: 'info',
  'Write-off': 'warning',
  Adjustment: 'secondary',
};

const shortDate = (date) => (date ? date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

const periods = () => {
  const today = new Date();
  const ymd = (date) => localDateKey(date);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const threeMonths = new Date(today.getFullYear(), today.getMonth() - 2, 1);
  const yearStart = new Date(today.getFullYear(), 0, 1);
  return [
    { key: 'all', label: 'All time', from: '', to: '' },
    { key: 'month', label: 'This month', from: ymd(monthStart), to: ymd(today) },
    { key: 'quarter', label: 'Last 3 months', from: ymd(threeMonths), to: ymd(today) },
    { key: 'year', label: 'This year', from: ymd(yearStart), to: ymd(today) },
  ];
};

const balanceText = (value) => (value < 0 ? `${formatMoney(-value)} advance` : formatMoney(value));

const CustomerStatement = () => {
  const { customerId = '' } = useParams();
  const authUser = useSelector((state) => state.auth.user);
  const canAddPayment = hasStaffPermission(authUser, 'customerLedger', 'create');
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('md'));

  const [state, setState] = useState({ loading: true, error: '', customers: [], sales: [], ledger: [] });
  const [range, setRange] = useState({ from: '', to: '' });
  const [paymentOpen, setPaymentOpen] = useState(false);

  const registered = isRecordId(customerId);

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    const [customersResult, salesResult, ledgerResult] = await Promise.allSettled([
      API.get('/customers'),
      API.get('/sales'),
      registered ? API.get(`/customers/ledger/${customerId}`) : Promise.resolve({ data: [] }),
    ]);
    const list = (result) => (result.status === 'fulfilled' && Array.isArray(result.value?.data) ? result.value.data : []);
    if (registered && ledgerResult.status === 'rejected') {
      setState({ loading: false, error: ledgerResult.reason?.response?.data?.message || 'Could not load this customer’s ledger.', customers: [], sales: [], ledger: [] });
      return;
    }
    setState({ loading: false, error: '', customers: list(customersResult), sales: list(salesResult), ledger: list(ledgerResult) });
  }, [customerId, registered]);

  useEffect(() => { load(); }, [load]);

  // The customer's row (balance, aging, open invoices) uses the same maths as
  // the Ledger List and Outstanding Balances pages.
  const row = useMemo(
    () => buildReceivables({ customers: state.customers, sales: state.sales }).find((item) => item._id === customerId) || null,
    [state.customers, state.sales, customerId],
  );
  const customer = registered ? state.customers.find((item) => String(item._id) === customerId) : null;

  const statement = useMemo(() => {
    if (!row) return null;
    const from = range.from ? startOfLocalDay(range.from) : null;
    const to = range.to ? endOfLocalDay(range.to) : null;
    if (row.registered) {
      return buildStatement({ entries: state.ledger, balance: row.balance, sales: state.sales, from, to });
    }
    const ids = new Set(row.unlinkedSaleIds);
    const ownSales = state.sales.filter((sale) => ids.has(String(sale._id)));
    return buildStatement({ entries: walkInEntries(ownSales), sales: ownSales, from, to });
  }, [row, state.ledger, state.sales, range]);

  const periodLabel = range.from || range.to
    ? `${range.from ? shortDate(startOfLocalDay(range.from)) : 'Start'} – ${range.to ? shortDate(startOfLocalDay(range.to)) : 'Today'}`
    : 'All time';
  const activePeriod = periods().find((period) => period.from === range.from && period.to === range.to)?.key;

  const downloadCsv = () => {
    const head = ['Date', 'Type', 'Reference', 'Description', 'Debit', 'Credit', 'Balance'];
    const body = [
      ['', 'Opening balance', '', '', '', '', statement.opening],
      ...statement.lines.map((line) => [line.date ? localDateKey(line.date) : '', line.type, line.reference, line.description, line.debit || '', line.credit || '', line.balance]),
      ['', 'Closing balance', '', '', statement.debit, statement.credit, statement.closing],
    ];
    const csv = [head, ...body].map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `statement-${row.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${localDateKey(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const downloadPdf = () => downloadReportPdf({
    title: 'Customer Statement',
    subtitle: `${row.name}${row.contact ? ` · ${row.contact}` : ''} · ${periodLabel}`,
    fileName: `statement-${row.name}`,
    summary: [
      { label: 'Opening balance', value: pdfMoney(statement.opening) },
      { label: 'Invoiced', value: pdfMoney(statement.debit) },
      { label: 'Received / credited', value: pdfMoney(statement.credit), tone: 'good' },
      { label: statement.closing < 0 ? 'Advance held' : 'Balance due', value: pdfMoney(Math.abs(statement.closing)), tone: statement.closing > 0 ? 'bad' : 'good' },
    ],
    sections: [
      {
        heading: 'Transactions',
        head: ['Date', 'Type', 'Reference', 'Description', 'Debit', 'Credit', 'Balance'],
        body: [
          ['', 'Opening balance', '', '', '', '', pdfMoney(statement.opening)],
          ...statement.lines.map((line) => [
            line.date ? pdfDate(line.date) : '-', line.type, line.reference || '-', line.description || '-',
            line.debit ? pdfMoney(line.debit) : '-', line.credit ? pdfMoney(line.credit) : '-', pdfMoney(line.balance),
          ]),
        ],
        foot: ['', 'Closing balance', '', '', pdfMoney(statement.debit), pdfMoney(statement.credit), pdfMoney(statement.closing)],
        money: [4, 5, 6],
        widths: { 0: 24, 1: 24, 2: 24 },
      },
      ...(row.openInvoices.length ? [{
        heading: 'Open invoices (as of today)',
        head: ['Invoice', 'Invoice date', 'Due', 'Days overdue', 'Amount owed'],
        body: row.openInvoices.map((invoice) => [
          invoiceLabel(invoice.sale), pdfDate(invoice.sale.date ?? invoice.sale.createdAt), invoice.dueDate ? pdfDate(invoice.dueDate) : '-',
          invoice.days ? String(invoice.days) : 'Not yet due', pdfMoney(invoice.owed),
        ]),
        money: [4],
      }] : []),
    ],
    note: 'Debits increase what the customer owes (invoices); credits reduce it (payments, refunds, write-offs). A negative balance is an advance held for the customer.',
  });

  // ---- Render ----
  const header = (
    <Button component={RouterLink} to="../customer-ledger" startIcon={<ArrowBackIcon />} size="small" sx={{ mb: 1.5, ml: -0.5 }}>
      Customer ledger
    </Button>
  );

  if (state.loading) {
    return (
      <Box sx={{ width: '100%', pb: 4 }}>
        {header}
        <Skeleton width={260} height={44} />
        <Grid container spacing={2} sx={{ my: 1 }}>
          {[0, 1, 2, 3].map((key) => <Grid item xs={12} sm={6} lg={3} key={key}><Skeleton variant="rounded" height={92} /></Grid>)}
        </Grid>
        <Skeleton variant="rounded" height={320} />
      </Box>
    );
  }
  if (state.error || !row || !statement) {
    return (
      <Box sx={{ width: '100%', pb: 4 }}>
        {header}
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>
          {state.error || 'This customer could not be found. They may have been deleted.'}
        </Alert>
      </Box>
    );
  }

  const amountSx = (value, tone) => ({ whiteSpace: 'nowrap', color: value ? `${tone}.main` : 'text.disabled' });

  return (
    <Box sx={{ width: '100%', pb: 4 }}>
      {header}

      {/* Title */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="h5" sx={{ fontWeight: 800 }}>{row.name}</Typography>
            <StatusChip row={row} />
            {!row.registered && <Chip label="Walk-in" size="small" variant="outlined" />}
          </Box>
          <Typography variant="body2" color="text.secondary">
            {[row.contact || 'No contact', customer?.email, customer?.address].filter(Boolean).join(' · ')}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {canAddPayment && row.receivable > 0 && (
            <Button variant="contained" color="success" startIcon={<AddCardOutlinedIcon />} onClick={() => setPaymentOpen(true)}>Receive payment</Button>
          )}
          <Button variant="outlined" startIcon={<PointOfSaleOutlinedIcon />} component={RouterLink} to="../sale-entry">New sale</Button>
          <Button variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={downloadCsv}>CSV</Button>
          <DownloadPdfButton onDownload={downloadPdf} />
        </Box>
      </Box>

      {!row.registered && (
        <Alert severity="info" sx={{ mb: 2 }}>
          This walk-in customer has no ledger, so the statement is built from their invoices. Register them from the Customer ledger to record payments on account.
        </Alert>
      )}

      {/* Period */}
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, mb: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography sx={{ fontWeight: 700, mr: 1 }}>Statement period</Typography>
        {periods().map((period) => (
          <Chip
            key={period.key}
            label={period.label}
            onClick={() => setRange({ from: period.from, to: period.to })}
            color={activePeriod === period.key ? 'primary' : 'default'}
            variant={activePeriod === period.key ? 'filled' : 'outlined'}
            sx={{ fontWeight: 600 }}
          />
        ))}
        <Box sx={{ display: 'flex', gap: 1, ml: { md: 'auto' }, flexWrap: 'wrap' }}>
          <TextField size="small" type="date" label="From" value={range.from} onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))} InputLabelProps={{ shrink: true }} inputProps={{ max: range.to || undefined }} />
          <TextField size="small" type="date" label="To" value={range.to} onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))} InputLabelProps={{ shrink: true }} inputProps={{ min: range.from || undefined }} />
        </Box>
      </Paper>

      {/* Summary */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { label: 'Opening balance', value: balanceText(statement.opening), hint: range.from ? `On ${shortDate(startOfLocalDay(range.from))}` : 'Before the first entry', icon: <FlagOutlinedIcon />, tone: 'neutral' },
          { label: 'Invoiced', value: formatMoney(statement.debit), hint: (() => { const count = statement.lines.filter((line) => line.debit > 0).length; return `${count} debit entr${count === 1 ? 'y' : 'ies'}`; })(), icon: <ReceiptLongOutlinedIcon />, tone: 'primary' },
          { label: 'Received / credited', value: formatMoney(statement.credit), hint: 'Payments, refunds, write-offs', icon: <PaymentsOutlinedIcon />, tone: 'success' },
          { label: statement.closing < 0 ? 'Advance held' : 'Closing balance', value: formatMoney(Math.abs(statement.closing)), hint: range.to ? `On ${shortDate(startOfLocalDay(range.to))}` : 'As of today', icon: <AccountBalanceWalletOutlinedIcon />, tone: statement.closing > 0 ? 'error' : statement.closing < 0 ? 'info' : 'success' },
        ].map((card) => <Grid item xs={12} sm={6} lg={3} key={card.label}><StatCard {...card} /></Grid>)}
      </Grid>

      <Grid container spacing={2}>
        {/* Transactions */}
        <Grid item xs={12} lg={8}>
          <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden' }}>
            <Box sx={{ px: 2, py: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
              <Typography sx={{ fontWeight: 700 }}>Transactions</Typography>
              <Typography variant="caption" color="text.secondary">{periodLabel} · {statement.lines.length} entries</Typography>
            </Box>
            <Divider />
            {isPhone ? (
              <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', px: 0.5 }}>
                  <Typography variant="body2" color="text.secondary">Opening balance</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{balanceText(statement.opening)}</Typography>
                </Box>
                {statement.lines.map((line, index) => (
                  <Paper key={index} variant="outlined" sx={{ p: 1.25, borderRadius: 2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}>
                          <Chip label={line.type} size="small" color={TYPE_TONE[line.type] || 'default'} variant="outlined" sx={{ height: 22 }} />
                          {line.reference && <Typography variant="body2" sx={{ fontWeight: 700 }}>{line.reference}</Typography>}
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{shortDate(line.date)}{line.description ? ` · ${line.description}` : ''}</Typography>
                      </Box>
                      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                        {line.debit > 0 && <Typography sx={{ fontWeight: 700, color: 'error.main' }}>+{formatMoney(line.debit)}</Typography>}
                        {line.credit > 0 && <Typography sx={{ fontWeight: 700, color: 'success.main' }}>−{formatMoney(line.credit)}</Typography>}
                        <Typography variant="caption" color="text.secondary">Bal. {balanceText(line.balance)}</Typography>
                      </Box>
                    </Box>
                  </Paper>
                ))}
                {statement.lines.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>No transactions in this period.</Typography>}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', px: 0.5, pt: 0.5 }}>
                  <Typography sx={{ fontWeight: 700 }}>Closing balance</Typography>
                  <Typography sx={{ fontWeight: 800, color: statement.closing > 0 ? 'error.main' : 'success.main' }}>{balanceText(statement.closing)}</Typography>
                </Box>
              </Box>
            ) : (
              <TableContainer sx={{ maxHeight: 620 }}>
                <Table size="small" stickyHeader sx={{ '& td, & th': { py: 1.1 } }}>
                  <TableHead>
                    <TableRow>
                      {['Date', 'Type', 'Reference', 'Description', 'Debit', 'Credit', 'Balance'].map((label, index) => (
                        <TableCell key={label} align={index >= 4 ? 'right' : 'left'} sx={{ fontWeight: 700, color: 'text.secondary', whiteSpace: 'nowrap' }}>{label}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow sx={{ bgcolor: 'action.hover' }}>
                      <TableCell colSpan={6} sx={{ fontWeight: 600 }}>Opening balance{range.from ? ` on ${shortDate(startOfLocalDay(range.from))}` : ''}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{balanceText(statement.opening)}</TableCell>
                    </TableRow>
                    {statement.lines.map((line, index) => (
                      <TableRow key={index} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{shortDate(line.date)}</TableCell>
                        <TableCell><Chip label={line.type} size="small" color={TYPE_TONE[line.type] || 'default'} variant="outlined" sx={{ fontWeight: 600 }} /></TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {line.saleId ? (
                            <Tooltip title="Open in sales report">
                              <Link component={RouterLink} to={`../sales-report?highlight=${encodeURIComponent(line.saleId)}`} underline="hover" sx={{ fontWeight: 700 }}>{line.reference}</Link>
                            </Tooltip>
                          ) : '—'}
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', maxWidth: 280 }}>{line.description || '—'}</TableCell>
                        <TableCell align="right" sx={amountSx(line.debit, 'error')}>{line.debit ? formatMoney(line.debit) : '—'}</TableCell>
                        <TableCell align="right" sx={amountSx(line.credit, 'success')}>{line.credit ? formatMoney(line.credit) : '—'}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{balanceText(line.balance)}</TableCell>
                      </TableRow>
                    ))}
                    {statement.lines.length === 0 && (
                      <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>No transactions in this period.</TableCell></TableRow>
                    )}
                  </TableBody>
                  <TableFooter>
                    <TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', bgcolor: alpha(theme.palette.primary.main, 0.06), whiteSpace: 'nowrap', borderBottom: 0, position: 'sticky', bottom: 0 } }}>
                      <TableCell colSpan={4}>Closing balance{range.to ? ` on ${shortDate(startOfLocalDay(range.to))}` : ''}</TableCell>
                      <TableCell align="right">{formatMoney(statement.debit)}</TableCell>
                      <TableCell align="right">{formatMoney(statement.credit)}</TableCell>
                      <TableCell align="right" sx={{ color: `${statement.closing > 0 ? theme.palette.error.main : theme.palette.success.main} !important` }}>{balanceText(statement.closing)}</TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </TableContainer>
            )}
          </Paper>
        </Grid>

        {/* Open invoices & aging */}
        <Grid item xs={12} lg={4}>
          <Paper variant="outlined" sx={{ borderRadius: 2.5, p: 2, mb: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
              <Typography sx={{ fontWeight: 700 }}>What is owed today</Typography>
              <RiskChip risk={row.risk} />
            </Box>
            <Typography sx={{ fontWeight: 800, fontSize: '1.6rem', color: row.balance > 0 ? 'error.main' : row.balance < 0 ? 'info.main' : 'success.main' }}>
              {balanceText(row.balance)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {row.overdue > 0 ? `${formatMoney(row.overdue)} overdue · oldest ${row.oldestDays} days` : row.receivable > 0 ? 'Nothing overdue yet' : 'Nothing to collect'}
            </Typography>
            {row.receivable > 0 && <Box sx={{ mt: 2 }}><AgingBar aging={row.aging} total={row.receivable} /></Box>}
          </Paper>

          <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden' }}>
            <Box sx={{ px: 2, py: 1.5 }}>
              <Typography sx={{ fontWeight: 700 }}>Open invoices</Typography>
              <Typography variant="caption" color="text.secondary">Oldest first. Unapplied payments settle the oldest invoices.</Typography>
            </Box>
            <Divider />
            {row.openInvoices.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                {row.aging.other > 0 ? `No open invoices. ${formatMoney(row.aging.other)} is an opening balance or adjustment.` : 'No open invoices.'}
              </Typography>
            ) : (
              <Box>
                {row.openInvoices.map((invoice) => (
                  <Box key={invoice.sale._id} sx={{ px: 2, py: 1.25, display: 'flex', justifyContent: 'space-between', gap: 1, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Link component={RouterLink} to={`../sales-report?highlight=${encodeURIComponent(invoice.sale._id)}`} underline="hover" sx={{ fontWeight: 700 }}>{invoiceLabel(invoice.sale)}</Link>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {shortDate(new Date(invoice.sale.date ?? invoice.sale.createdAt))}
                        {invoice.sale.dueDate ? ` · due ${shortDate(new Date(invoice.sale.dueDate))}` : ''}
                      </Typography>
                    </Box>
                    <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                      <Typography sx={{ fontWeight: 700 }}>{formatMoney(invoice.owed)}</Typography>
                      <Chip
                        size="small"
                        label={invoice.days ? `${invoice.days}d overdue` : 'Not yet due'}
                        color={invoice.days > 90 ? 'error' : invoice.days > 30 ? 'warning' : invoice.days > 0 ? 'info' : 'success'}
                        variant="outlined"
                        sx={{ height: 20, fontSize: '0.68rem', mt: 0.25 }}
                      />
                    </Box>
                  </Box>
                ))}
                {row.aging.other > 0 && (
                  <Box sx={{ px: 2, py: 1.25, display: 'flex', justifyContent: 'space-between', bgcolor: 'action.hover' }}>
                    <Typography variant="body2" color="text.secondary">Opening balance / other</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatMoney(row.aging.other)}</Typography>
                  </Box>
                )}
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>

      {paymentOpen && (
        <AddPaymentModal open customer={row} onClose={() => { setPaymentOpen(false); load(); }} />
      )}
    </Box>
  );
};

export default CustomerStatement;
