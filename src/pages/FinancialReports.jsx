import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Paper, Tabs, Tab, Grid, CircularProgress, Alert,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Divider, Button, TextField
} from '@mui/material';
import API from '../api/api';
import BarChartIcon from '@mui/icons-material/BarChart';
import { downloadReportPdf, pdfDate, pdfMoney } from '../utils/reportPdf';
import DownloadPdfButton from '../components/DownloadPdfButton';
import { roundMoney, startOfLocalDay, endOfLocalDay } from '../utils/money';
import { currencyPrefix } from '../utils/businessProfile';

// Debit-normal accounts (assets, expenses); accept singular/plural category names.
const isDebitNormal = (category) => /^(asset|expense)/i.test(String(category || '').trim());

const FinancialReports = () => {
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const fetchReport = useCallback(async (type, fromDate, toDate) => {
    setLoading(true);
    setError(null);
    try {
      let endpoint = '';
      if (type === 0) endpoint = '/accounting/trial-balance';
      else if (type === 1) endpoint = '/accounting/profit-loss';
      else if (type === 2) endpoint = '/accounting/balance-sheet';

      const params = new URLSearchParams();
      // Send both bounds as absolute instants of the user's local day so the
      // server can't interpret one as UTC and the other as server-local time.
      if (type === 1 && fromDate) params.set('startDate', startOfLocalDay(fromDate).toISOString());
      if (type === 1 && toDate) params.set('endDate', endOfLocalDay(toDate).toISOString());
      const query = params.toString();
      const res = await API.get(query ? `${endpoint}?${query}` : endpoint);
      setReportData(res.data);
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to fetch report data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport(tabValue, startDate, endDate);
  }, [tabValue, startDate, endDate, fetchReport]);

  const handleTabChange = (event, newValue) => {
    setTabValue(newValue);
  };

  // One professional PDF per tab (see utils/reportPdf.js).
  const exportReportPdf = () => {
    if (!reportData) return;
    const amount = (value) => Number(value) || 0;
    if (tabValue === 0) {
      const accounts = Array.isArray(reportData) ? reportData : reportData.accounts || [];
      let debitTotal = 0;
      let creditTotal = 0;
      const body = accounts.map((account) => {
        const balance = amount(account.balance);
        const normalDebit = isDebitNormal(account.category);
        const debit = normalDebit ? Math.max(balance, 0) : Math.max(-balance, 0);
        const credit = normalDebit ? Math.max(-balance, 0) : Math.max(balance, 0);
        debitTotal = roundMoney(debitTotal + debit);
        creditTotal = roundMoney(creditTotal + credit);
        return [account.code || '-', account.name || '-', account.category || '-', debit ? pdfMoney(debit) : '', credit ? pdfMoney(credit) : ''];
      });
      const balanced = roundMoney(debitTotal - creditTotal) === 0;
      downloadReportPdf({
        title: 'Trial Balance',
        subtitle: `As of ${pdfDate(new Date())}`,
        summary: [
          { label: 'Total debit', value: pdfMoney(debitTotal) },
          { label: 'Total credit', value: pdfMoney(creditTotal) },
          { label: balanced ? 'Status' : 'Difference', value: balanced ? 'Balanced' : pdfMoney(debitTotal - creditTotal), tone: balanced ? 'good' : 'bad' },
        ],
        sections: [{
          head: ['Code', 'Account', 'Category', 'Debit', 'Credit'],
          body,
          foot: ['', 'Total', '', pdfMoney(debitTotal), pdfMoney(creditTotal)],
          money: [3, 4],
          widths: { 0: 20, 2: 30 },
        }],
        fileName: 'trial-balance',
      });
    } else if (tabValue === 1) {
      const income = reportData.income || [];
      const expenses = reportData.expenses || [];
      const net = amount(reportData.netProfit);
      downloadReportPdf({
        title: 'Profit & Loss',
        subtitle: startDate || endDate
          ? `${startDate ? pdfDate(`${startDate}T00:00:00`) : 'Beginning'} to ${endDate ? pdfDate(`${endDate}T00:00:00`) : 'today'}`
          : `For the period ended ${pdfDate(new Date())}`,
        summary: [
          { label: 'Total income', value: pdfMoney(reportData.totalIncome) },
          { label: 'Total expenses', value: pdfMoney(reportData.totalExpenses) },
          { label: net >= 0 ? 'Net profit' : 'Net loss', value: pdfMoney(Math.abs(net)), tone: net >= 0 ? 'good' : 'bad' },
        ],
        sections: [
          { heading: 'Income', head: ['Account', 'Amount'], body: income.map((item) => [item.name || '-', pdfMoney(item.balance)]), foot: ['Total income', pdfMoney(reportData.totalIncome)], money: [1] },
          { heading: 'Expenses', head: ['Account', 'Amount'], body: expenses.map((item) => [item.name || '-', pdfMoney(item.balance)]), foot: ['Total expenses', pdfMoney(reportData.totalExpenses)], money: [1] },
          { heading: 'Result', head: ['', 'Amount'], body: [['Total income', pdfMoney(reportData.totalIncome)], ['Less: total expenses', pdfMoney(reportData.totalExpenses)]], foot: [net >= 0 ? 'Net profit' : 'Net loss', pdfMoney(Math.abs(net))], money: [1] },
        ],
        fileName: 'profit-and-loss',
      });
    } else {
      const totalAssets = amount(reportData.totalAssets);
      const liabilitiesAndEquity = roundMoney(amount(reportData.totalLiabilities) + amount(reportData.totalEquity));
      const balanced = reportData.isBalanced ?? roundMoney(totalAssets - liabilitiesAndEquity) === 0;
      const section = (heading, items, totalLabel, total) => ({
        heading, head: ['Account', 'Balance'], body: (items || []).map((item) => [item.name || '-', pdfMoney(item.balance)]), foot: [totalLabel, pdfMoney(total)], money: [1],
      });
      downloadReportPdf({
        title: 'Balance Sheet',
        subtitle: `As of ${pdfDate(new Date())}`,
        summary: [
          { label: 'Total assets', value: pdfMoney(totalAssets) },
          { label: 'Liabilities + equity', value: pdfMoney(liabilitiesAndEquity) },
          { label: 'Status', value: balanced ? 'Balanced' : 'Does not balance', tone: balanced ? 'good' : 'bad' },
        ],
        sections: [
          section('Assets', reportData.assets, 'Total assets', totalAssets),
          section('Liabilities', reportData.liabilities, 'Total liabilities', reportData.totalLiabilities),
          section('Equity', reportData.equity, 'Total equity', reportData.totalEquity),
          { heading: 'Check', head: ['', 'Amount'], body: [['Total liabilities', pdfMoney(reportData.totalLiabilities)], ['Total equity', pdfMoney(reportData.totalEquity)]], foot: ['Total liabilities and equity', pdfMoney(liabilitiesAndEquity)], money: [1] },
        ],
        fileName: 'balance-sheet',
      });
    }
  };

  const renderTrialBalance = () => {
    const accounts = Array.isArray(reportData) ? reportData : (reportData?.accounts || []);
    const totals = accounts.reduce((result, account) => {
      const balance = Number(account.balance) || 0;
      const normalDebit = isDebitNormal(account.category);
      result.debit = roundMoney(result.debit + (normalDebit ? Math.max(balance, 0) : Math.max(-balance, 0)));
      result.credit = roundMoney(result.credit + (normalDebit ? Math.max(-balance, 0) : Math.max(balance, 0)));
      return result;
    }, { debit: 0, credit: 0 });
    
    return (
      <TableContainer component={Paper} elevation={2} sx={{ borderRadius: 2 }}>
        <Table>
          <TableHead>
            <TableRow sx={{ bgcolor: 'primary.main' }}>
              <TableCell sx={{ color: 'white', fontWeight: 700 }}>Account Name</TableCell>
              <TableCell sx={{ color: 'white', fontWeight: 700 }} align="right">Debit</TableCell>
              <TableCell sx={{ color: 'white', fontWeight: 700 }} align="right">Credit</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {accounts.map((acc, i) => {
              const balance = Number(acc.balance) || 0;
              const normalDebit = isDebitNormal(acc.category);
              const isDebit = normalDebit ? balance >= 0 : balance < 0;
              return (
                <TableRow key={i} hover>
                  <TableCell>{acc.name} ({acc.code})</TableCell>
                  <TableCell align="right">{isDebit ? `${currencyPrefix()}${Math.abs(balance).toLocaleString()}` : '-'}</TableCell>
                  <TableCell align="right">{!isDebit ? `${currencyPrefix()}${Math.abs(balance).toLocaleString()}` : '-'}</TableCell>
                </TableRow>
              );
            })}
            <TableRow sx={{ bgcolor: 'action.hover', fontWeight: 700 }}>
              <TableCell sx={{ fontWeight: 700 }}>TOTAL</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700 }}>{currencyPrefix()}{totals.debit.toLocaleString()}</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700 }}>{currencyPrefix()}{totals.credit.toLocaleString()}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  const renderProfitLoss = () => (
    <Paper elevation={2} sx={{ p: 4, borderRadius: 2 }}>
      <Typography variant="h5" align="center" gutterBottom sx={{ fontWeight: 700 }}>Profit & Loss Statement</Typography>
      <Typography variant="body2" align="center" color="text.secondary" sx={{ mb: 4 }}>
        {startDate || endDate ? `Period: ${startDate || 'beginning'} to ${endDate || 'today'}` : `For the period ended ${new Date().toLocaleDateString()}`}
      </Typography>
      
      <Box sx={{ mb: 4 }}>
        <Typography variant="h6" color="primary" sx={{ fontWeight: 700, mb: 1 }}>Revenue / Income</Typography>
        <Divider sx={{ mb: 1 }} />
        {(reportData?.income || []).map((item, i) => (
          <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', py: 1 }}>
            <Typography>{item.name}</Typography>
            <Typography>{currencyPrefix()}{(Number(item.balance) || 0).toLocaleString()}</Typography>
          </Box>
        ))}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 1, fontWeight: 700, borderTop: '1px solid #eee' }}>
          <Typography sx={{ fontWeight: 700 }}>Total Revenue</Typography>
          <Typography sx={{ fontWeight: 700 }}>{currencyPrefix()}{(Number(reportData?.totalIncome) || 0).toLocaleString()}</Typography>
        </Box>
      </Box>

      <Box sx={{ mb: 4 }}>
        <Typography variant="h6" color="error" sx={{ fontWeight: 700, mb: 1 }}>Expenses</Typography>
        <Divider sx={{ mb: 1 }} />
        {(reportData?.expenses || []).map((item, i) => (
          <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', py: 1 }}>
            <Typography>{item.name}</Typography>
            <Typography>{currencyPrefix()}{(Number(item.balance) || 0).toLocaleString()}</Typography>
          </Box>
        ))}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 1, fontWeight: 700, borderTop: '1px solid #eee' }}>
          <Typography sx={{ fontWeight: 700 }}>Total Expenses</Typography>
          <Typography sx={{ fontWeight: 700 }}>{currencyPrefix()}{(Number(reportData?.totalExpenses) || 0).toLocaleString()}</Typography>
        </Box>
      </Box>

      <Box sx={{ p: 2, bgcolor: reportData?.netProfit >= 0 ? 'success.light' : 'error.light', borderRadius: 1, display: 'flex', justifyContent: 'space-between' }}>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>Net {reportData?.netProfit >= 0 ? 'Profit' : 'Loss'}</Typography>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>{currencyPrefix()}{Math.abs(reportData?.netProfit || 0).toLocaleString()}</Typography>
      </Box>
    </Paper>
  );

  const renderBalanceSheet = () => (
    <Grid container spacing={3}>
      <Grid item xs={12} md={6}>
        <Paper elevation={2} sx={{ p: 3, borderRadius: 2, height: '100%' }}>
          <Typography variant="h6" color="primary.main" sx={{ fontWeight: 700, mb: 2 }}>Assets</Typography>
          {(reportData?.assets || []).map((item, i) => (
            <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: '1px solid #f0f0f0' }}>
              <Typography variant="body2">{item.name}</Typography>
              <Typography variant="body2">{currencyPrefix()}{(Number(item.balance) || 0).toLocaleString()}</Typography>
            </Box>
          ))}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2, fontWeight: 700 }}>
            <Typography sx={{ fontWeight: 700 }}>Total Assets</Typography>
            <Typography sx={{ fontWeight: 700 }}>{currencyPrefix()}{(Number(reportData?.totalAssets) || 0).toLocaleString()}</Typography>
          </Box>
        </Paper>
      </Grid>
      <Grid item xs={12} md={6}>
        <Paper elevation={2} sx={{ p: 3, borderRadius: 2, mb: 3 }}>
          <Typography variant="h6" color="error.main" sx={{ fontWeight: 700, mb: 2 }}>Liabilities</Typography>
          {(reportData?.liabilities || []).map((item, i) => (
            <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: '1px solid #f0f0f0' }}>
              <Typography variant="body2">{item.name}</Typography>
              <Typography variant="body2">{currencyPrefix()}{(Number(item.balance) || 0).toLocaleString()}</Typography>
            </Box>
          ))}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2, fontWeight: 700 }}>
            <Typography sx={{ fontWeight: 700 }}>Total Liabilities</Typography>
            <Typography sx={{ fontWeight: 700 }}>{currencyPrefix()}{(Number(reportData?.totalLiabilities) || 0).toLocaleString()}</Typography>
          </Box>
        </Paper>
        <Paper elevation={2} sx={{ p: 3, borderRadius: 2 }}>
          <Typography variant="h6" color="warning.main" sx={{ fontWeight: 700, mb: 2 }}>Equity</Typography>
          {(reportData?.equity || []).map((item, i) => (
            <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: '1px solid #f0f0f0' }}>
              <Typography variant="body2">{item.name}</Typography>
              <Typography variant="body2">{currencyPrefix()}{(Number(item.balance) || 0).toLocaleString()}</Typography>
            </Box>
          ))}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2, fontWeight: 700 }}>
            <Typography sx={{ fontWeight: 700 }}>Total Equity & Liabilities</Typography>
            <Typography sx={{ fontWeight: 700 }}>{currencyPrefix()}{((Number(reportData?.totalEquity) || 0) + (Number(reportData?.totalLiabilities) || 0)).toLocaleString()}</Typography>
          </Box>
        </Paper>
      </Grid>
    </Grid>
  );

  return (
    <Box sx={{ p: { xs: 1, md: 3 } }}>
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'primary.main', display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <BarChartIcon sx={{ fontSize: 40 }} /> Financial Reports
          </Typography>
          <Typography variant="body2" color="text.secondary">Trial Balance, Profit & Loss, and Balance Sheet</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          {tabValue === 1 && <>
            <TextField type="date" size="small" label="From" value={startDate} onChange={event => setStartDate(event.target.value)} InputLabelProps={{ shrink: true }} />
            <TextField type="date" size="small" label="To" value={endDate} onChange={event => setEndDate(event.target.value)} InputLabelProps={{ shrink: true }} />
          </>}
          <DownloadPdfButton onDownload={exportReportPdf} disabled={loading || Boolean(error) || !reportData} />
        </Box>
      </Box>

      <Paper elevation={2} sx={{ mb: 4, borderRadius: 2 }}>
        <Tabs value={tabValue} onChange={handleTabChange} variant="fullWidth" indicatorColor="primary" textColor="primary">
          <Tab label="Trial Balance" />
          <Tab label="Profit & Loss" />
          <Tab label="Balance Sheet" />
        </Tabs>
      </Paper>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 10 }}><CircularProgress /></Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : (
        <Box>
          {tabValue === 0 && renderTrialBalance()}
          {tabValue === 1 && renderProfitLoss()}
          {tabValue === 2 && renderBalanceSheet()}
        </Box>
      )}
      {!loading && !error && tabValue === 2 && reportData && <Alert severity={reportData.isBalanced ? 'success' : 'warning'} sx={{ mt: 2 }}>
        {reportData.isBalanced ? 'Balance sheet balances.' : 'Balance sheet does not balance. Review journal entries and account balances.'}
      </Alert>}
    </Box>
  );
};

export default FinancialReports;
