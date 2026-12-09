import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Paper, Tabs, Tab, Grid, CircularProgress, Alert,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Divider, Button, TextField
} from '@mui/material';
import API from '../api/api';
import BarChartIcon from '@mui/icons-material/BarChart';
import PrintIcon from '@mui/icons-material/Print';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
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

  const exportReportPdf = () => {
    if (!reportData) return;
    const doc = new jsPDF();
    const title = ['Trial Balance', 'Profit and Loss', 'Balance Sheet'][tabValue];
    doc.setFontSize(16);
    doc.text(title, 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated ${new Date().toLocaleString()}`, 14, 23);
    if (tabValue === 0) {
      const accounts = Array.isArray(reportData) ? reportData : reportData.accounts || [];
      let debitTotal = 0;
      let creditTotal = 0;
      const body = accounts.map(account => {
        const balance = Number(account.balance) || 0;
        const normalDebit = isDebitNormal(account.category);
        const debit = normalDebit ? Math.max(balance, 0) : Math.max(-balance, 0);
        const credit = normalDebit ? Math.max(-balance, 0) : Math.max(balance, 0);
        debitTotal = roundMoney(debitTotal + debit);
        creditTotal = roundMoney(creditTotal + credit);
        return [account.code || '-', account.name || '-', account.category || '-',
          debit.toFixed(2), credit.toFixed(2)];
      });
      body.push(['', 'TOTAL', '', debitTotal.toFixed(2), creditTotal.toFixed(2)]);
      doc.autoTable({ startY: 30, head: [['Code', 'Account', 'Category', 'Debit', 'Credit']], body });
    } else if (tabValue === 1) {
      const body = [
        ...(reportData.income || []).map(item => [item.name, 'Income', (Number(item.balance) || 0).toFixed(2)]),
        ['Total Income', '', (Number(reportData.totalIncome) || 0).toFixed(2)],
        ...(reportData.expenses || []).map(item => [item.name, 'Expense', (Number(item.balance) || 0).toFixed(2)]),
        ['Total Expenses', '', (Number(reportData.totalExpenses) || 0).toFixed(2)],
        ['Net Profit / Loss', '', (Number(reportData.netProfit) || 0).toFixed(2)],
      ];
      doc.autoTable({ startY: 30, head: [['Account', 'Type', 'Amount']], body });
    } else {
      const body = [
        ...(reportData.assets || []).map(item => [item.name, 'Asset', (Number(item.balance) || 0).toFixed(2)]),
        ...(reportData.liabilities || []).map(item => [item.name, 'Liability', (Number(item.balance) || 0).toFixed(2)]),
        ...(reportData.equity || []).map(item => [item.name, 'Equity', (Number(item.balance) || 0).toFixed(2)]),
      ];
      doc.autoTable({ startY: 30, head: [['Account', 'Type', 'Balance']], body });
      const y = (doc.lastAutoTable?.finalY || 35) + 8;
      doc.text(`Assets: ${Number(reportData.totalAssets || 0).toFixed(2)} | Liabilities: ${Number(reportData.totalLiabilities || 0).toFixed(2)} | Equity & liabilities: ${(Number(reportData.totalEquity || 0) + Number(reportData.totalLiabilities || 0)).toFixed(2)}`, 14, y);
    }
    doc.save(`${title.toLowerCase().replaceAll(' ', '-')}.pdf`);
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
          <Button variant="outlined" startIcon={<PrintIcon />} onClick={() => window.print()}>Print</Button>
          <Button variant="outlined" startIcon={<FileDownloadIcon />} onClick={exportReportPdf} disabled={!reportData}>Export PDF</Button>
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
