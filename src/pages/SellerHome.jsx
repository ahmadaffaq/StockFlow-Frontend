import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Grid, IconButton, Link, Paper, Skeleton, Tooltip, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useSelector } from 'react-redux';
import RefreshIcon from '@mui/icons-material/Refresh';
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import API from '../api/api';
import { StatCard } from '../components/receivables/ReceivableUi';
import { LatestSalesList, Panel, RankedList, SalesBars } from '../components/dashboard/DashboardParts';
import { latestSales, salesSummary, topCustomers } from '../utils/dashboardStats';
import { formatMoney } from '../utils/businessProfile';
import { hasStaffPermission } from '../utils/staffPermissions';

const growthText = (growth) => {
  if (growth === null) return 'No sales in the same days last month';
  if (growth === 0) return 'Same as the same days last month';
  return `${growth > 0 ? '▲' : '▼'} ${Math.abs(growth)}% vs same days last month`;
};

// Staff home: the server only returns this user's own sales.
const SellerHome = () => {
  const user = useSelector((state) => state.auth.user);
  const canSell = hasStaffPermission(user, 'sales', 'create');
  const [state, setState] = useState({ loading: true, error: '', sales: [] });

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const response = await API.get('/sales');
      setState({ loading: false, error: '', sales: Array.isArray(response.data) ? response.data : [] });
    } catch (error) {
      setState({ loading: false, error: error.response?.data?.message || 'Could not load your sales. Please try again.', sales: [] });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const summary = useMemo(() => salesSummary(state.sales), [state.sales]);
  const customers = useMemo(() => topCustomers(state.sales), [state.sales]);
  const latest = useMemo(() => latestSales(state.sales), [state.sales]);
  const { month } = summary;
  const name = user?.name || user?.username || '';

  const cards = [
    {
      label: 'My sales today', icon: <TodayOutlinedIcon />, tone: 'primary',
      value: formatMoney(summary.today.revenue),
      hint: `${summary.today.orders} order${summary.today.orders === 1 ? '' : 's'}${summary.today.refunds ? ` · ${formatMoney(summary.today.refunds)} refunded` : ''}`,
    },
    {
      label: 'This month', icon: <CalendarMonthOutlinedIcon />, tone: summary.growth !== null && summary.growth < 0 ? 'warning' : 'success',
      value: formatMoney(month.revenue), hint: growthText(summary.growth),
    },
    {
      label: 'Average order', icon: <ReceiptLongOutlinedIcon />, tone: 'info',
      value: formatMoney(month.averageOrder), hint: `${month.orders} order${month.orders === 1 ? '' : 's'} this month`,
    },
    {
      label: 'Unpaid on my invoices', icon: <AccountBalanceWalletOutlinedIcon />, tone: summary.outstanding > 0 ? 'warning' : 'success',
      value: formatMoney(summary.outstanding),
      hint: summary.unpaidInvoices ? `${summary.unpaidInvoices} invoice${summary.unpaidInvoices === 1 ? '' : 's'} to follow up` : 'Everything collected',
    },
  ];

  return (
    <Box sx={{ width: '100%', pb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{name ? `Welcome, ${name}` : 'My overview'}</Typography>
          <Typography variant="body2" color="text.secondary">
            Your own sales · {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Tooltip title="Refresh">
            <span><IconButton onClick={load} disabled={state.loading} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh"><RefreshIcon /></IconButton></span>
          </Tooltip>
          {canSell && <Button variant="contained" component={RouterLink} to="/seller/sale-entry">New sale</Button>}
        </Box>
      </Box>

      {state.error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{state.error}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {cards.map((card) => (
          <Grid item xs={12} sm={6} lg={3} key={card.label}>
            {state.loading ? <Skeleton variant="rounded" height={92} /> : <StatCard {...card} />}
          </Grid>
        ))}
      </Grid>

      <Paper variant="outlined" sx={{ borderRadius: 2.5, mb: 2, display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' } }}>
        {[
          ['Refunds this month', formatMoney(month.refunds)],
          ['All-time net sales', formatMoney(summary.all.revenue)],
          ['All-time orders', String(summary.all.orders)],
        ].map(([label, value], index) => (
          <Box key={label} sx={(theme) => ({ px: 2, py: 1.5, [theme.breakpoints.down('md')]: { borderLeft: index % 2 ? `1px solid ${theme.palette.divider}` : 'none', borderTop: index > 1 ? `1px solid ${theme.palette.divider}` : 'none' }, [theme.breakpoints.up('md')]: { borderLeft: index ? `1px solid ${theme.palette.divider}` : 'none' } })}>
            <Typography variant="caption" color="text.secondary">{label}</Typography>
            <Typography sx={{ fontWeight: 700 }}>{state.loading ? '…' : value}</Typography>
          </Box>
        ))}
      </Paper>

      <Grid container spacing={2}>
        <Grid item xs={12} lg={8}>
          <Panel title="My sales, last 7 days" action={<Typography variant="body2" color="text.secondary">{formatMoney(summary.last7Total)}</Typography>} sx={{ mb: 2 }}>
            {state.loading ? <Skeleton variant="rectangular" height={220} /> : <SalesBars days={summary.last7Days} />}
          </Panel>
          <Panel title="Top customers">
            <RankedList
              rows={customers}
              empty="No named customers yet."
              valueOf={(row) => row.spent}
              labelOf={(row) => row.name}
              hintOf={(row) => `${row.invoices} invoice${row.invoices === 1 ? '' : 's'}`}
            />
          </Panel>
        </Grid>
        <Grid item xs={12} lg={4}>
          <Panel title="My latest bills" action={<Link component={RouterLink} to="/seller/sales-report" underline="hover" variant="body2">View all</Link>}>
            {state.loading ? <Skeleton variant="rectangular" height={240} /> : <LatestSalesList sales={latest} reportPath="/seller/sales-report" />}
          </Panel>
        </Grid>
      </Grid>
    </Box>
  );
};

export default SellerHome;
