import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Grid, IconButton, Link, Paper, Skeleton, Tooltip, Typography,
} from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import RefreshIcon from '@mui/icons-material/Refresh';
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import SavingsOutlinedIcon from '@mui/icons-material/SavingsOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import API from '../api/api';
import { StatCard } from '../components/receivables/ReceivableUi';
import { LatestSalesList, Panel, RankedList, SalesBars } from '../components/dashboard/DashboardParts';
import { activeProductCount, latestSales, lowStock, salesSummary, topSellers } from '../utils/dashboardStats';
import { buildReceivables, summarizeReceivables } from '../utils/receivables';
import { formatMoney, hasFeature } from '../utils/businessProfile';

const growthText = (growth) => {
  if (growth === null) return 'No sales in the same days last month';
  if (growth === 0) return 'Same as the same days last month';
  return `${growth > 0 ? '▲' : '▼'} ${Math.abs(growth)}% vs same days last month`;
};

const AdminHome = () => {
  const [data, setData] = useState({ loading: true, error: '', warning: '', sales: [], products: [], sellers: [], customers: [] });
  const showReceivables = hasFeature('customerLedger');

  const load = useCallback(async () => {
    setData((current) => ({ ...current, loading: true, error: '', warning: '' }));
    const [sales, products, sellers, customers] = await Promise.allSettled([
      API.get('/sales'),
      API.get('/products'),
      API.get('/users/sellers'),
      showReceivables ? API.get('/customers') : Promise.resolve({ data: [] }),
    ]);
    const list = (result) => (result.status === 'fulfilled' && Array.isArray(result.value?.data) ? result.value.data : []);
    const failed = [['sales', sales], ['products', products], ['staff', sellers], ['customers', customers]]
      .filter(([, result]) => result.status === 'rejected').map(([name]) => name);
    setData({
      loading: false,
      error: sales.status === 'rejected' ? (sales.reason?.response?.data?.message || 'Could not load sales. Please try again.') : '',
      warning: failed.length && sales.status !== 'rejected' ? `Some figures are missing: could not load ${failed.join(', ')}.` : '',
      sales: list(sales), products: list(products), sellers: list(sellers), customers: list(customers),
    });
  }, [showReceivables]);

  useEffect(() => { load(); }, [load]);

  const summary = useMemo(() => salesSummary(data.sales), [data.sales]);
  const receivables = useMemo(
    () => (showReceivables ? summarizeReceivables(buildReceivables({ customers: data.customers, sales: data.sales })) : null),
    [showReceivables, data.customers, data.sales],
  );
  const low = useMemo(() => lowStock(data.products), [data.products]);
  const sellersThisMonth = useMemo(() => topSellers(data.sales, data.sellers), [data.sales, data.sellers]);
  const latest = useMemo(() => latestSales(data.sales), [data.sales]);

  const today = new Date();
  const { month } = summary;

  const cards = [
    {
      label: 'Today’s sales', icon: <TodayOutlinedIcon />, tone: 'primary',
      value: formatMoney(summary.today.revenue),
      hint: `${summary.today.orders} order${summary.today.orders === 1 ? '' : 's'}${summary.today.refunds ? ` · ${formatMoney(summary.today.refunds)} refunded` : ''}`,
    },
    {
      label: 'This month', icon: <CalendarMonthOutlinedIcon />, tone: summary.growth !== null && summary.growth < 0 ? 'warning' : 'success',
      value: formatMoney(month.revenue),
      hint: growthText(summary.growth),
    },
    {
      label: 'Gross profit this month', icon: <SavingsOutlinedIcon />, tone: month.profit !== null && month.profit < 0 ? 'error' : 'success',
      value: month.profit === null ? '—' : formatMoney(month.profit),
      hint: month.profit === null ? 'Some sold items have no cost recorded' : month.margin === null ? 'No sales yet this month' : `${month.margin}% margin`,
    },
    receivables ? {
      label: 'Customers owe', icon: <AccountBalanceWalletOutlinedIcon />, tone: receivables.overdue > 0 ? 'error' : 'info',
      value: formatMoney(receivables.receivable),
      hint: receivables.overdue > 0 ? `${formatMoney(receivables.overdue)} overdue` : `${receivables.outstanding} customer${receivables.outstanding === 1 ? '' : 's'}, nothing overdue`,
    } : {
      label: 'Unpaid on invoices', icon: <AccountBalanceWalletOutlinedIcon />, tone: 'info',
      value: formatMoney(summary.outstanding),
      hint: `${summary.unpaidInvoices} invoice${summary.unpaidInvoices === 1 ? '' : 's'}`,
    },
  ];

  const secondary = [
    ['Orders this month', String(month.orders)],
    ['Average order', formatMoney(month.averageOrder)],
    ['Refunds this month', formatMoney(month.refunds)],
    ['All-time net sales', formatMoney(summary.all.revenue)],
  ];

  return (
    <Box sx={{ width: '100%', pb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>Overview</Typography>
          <Typography variant="body2" color="text.secondary">
            {today.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Chip label={`${activeProductCount(data.products)} products`} variant="outlined" />
          <Chip label={`${data.sellers.length} staff`} variant="outlined" />
          <Tooltip title="Refresh">
            <span><IconButton onClick={load} disabled={data.loading} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh"><RefreshIcon /></IconButton></span>
          </Tooltip>
          <Button variant="contained" component={RouterLink} to="/admin/sale-entry">New sale</Button>
        </Box>
      </Box>

      {data.error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{data.error}</Alert>}
      {data.warning && <Alert severity="warning" sx={{ mb: 2 }}>{data.warning}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {cards.map((card) => (
          <Grid item xs={12} sm={6} lg={3} key={card.label}>
            {data.loading ? <Skeleton variant="rounded" height={92} /> : <StatCard {...card} />}
          </Grid>
        ))}
      </Grid>

      <Paper variant="outlined" sx={{ borderRadius: 2.5, mb: 2, display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
        {secondary.map(([label, value], index) => (
          <Box key={label} sx={(theme) => ({ px: 2, py: 1.5, [theme.breakpoints.down('md')]: { borderLeft: index % 2 ? `1px solid ${theme.palette.divider}` : 'none', borderTop: index > 1 ? `1px solid ${theme.palette.divider}` : 'none' }, [theme.breakpoints.up('md')]: { borderLeft: index ? `1px solid ${theme.palette.divider}` : 'none' } })}>
            <Typography variant="caption" color="text.secondary">{label}</Typography>
            <Typography sx={{ fontWeight: 700 }}>{data.loading ? '…' : value}</Typography>
          </Box>
        ))}
      </Paper>

      <Grid container spacing={2}>
        <Grid item xs={12} lg={8}>
          <Panel title="Sales, last 7 days" action={<Typography variant="body2" color="text.secondary">{formatMoney(summary.last7Total)}</Typography>} sx={{ mb: 2 }}>
            {data.loading ? <Skeleton variant="rectangular" height={220} /> : <SalesBars days={summary.last7Days} />}
          </Panel>
          <Panel title="Top staff this month" action={<Link component={RouterLink} to="/admin/sales-report" underline="hover" variant="body2">Sales report</Link>}>
            <RankedList
              rows={sellersThisMonth}
              empty="No sales yet this month."
              valueOf={(row) => row.revenue}
              labelOf={(row) => row.name}
              hintOf={(row) => `${row.orders} order${row.orders === 1 ? '' : 's'}`}
            />
          </Panel>
        </Grid>

        <Grid item xs={12} lg={4}>
          <Panel title="Latest sales" action={<Link component={RouterLink} to="/admin/sales-report" underline="hover" variant="body2">View all</Link>} sx={{ mb: 2 }}>
            {data.loading ? <Skeleton variant="rectangular" height={240} /> : <LatestSalesList sales={latest} reportPath="/admin/sales-report" />}
          </Panel>
          <Panel
            title="Low stock"
            action={<Chip size="small" label={low.length} color={low.length ? 'warning' : 'default'} />}
          >
            {low.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>All active products are above their low-stock level.</Typography>
            ) : (
              <Box>
                {low.slice(0, 6).map(({ product, stock }) => (
                  <Box key={product._id || product.id} sx={{ px: 2, py: 1, display: 'flex', justifyContent: 'space-between', gap: 1, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Link component={RouterLink} to={`/admin/product/${product._id || product.id}`} underline="hover" sx={{ fontWeight: 600, fontSize: '0.875rem' }} noWrap>{product.name || product.productName}</Link>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {stock.reorderLevel > 0 ? `Reorder at ${stock.reorderLevel} pcs` : stock.piecesPerCarton > 0 ? `Below one carton (${stock.piecesPerCarton} pcs)` : 'Low stock'}
                      </Typography>
                    </Box>
                    <Chip size="small" label={stock.isOut ? 'Out of stock' : `${stock.total} pcs`} color={stock.isOut ? 'error' : 'warning'} variant="outlined" sx={{ flexShrink: 0 }} />
                  </Box>
                ))}
                {low.length > 6 && (
                  <Box sx={{ px: 2, py: 1 }}>
                    <Link component={RouterLink} to="/admin/products" underline="hover" variant="body2">+{low.length - 6} more in products</Link>
                  </Box>
                )}
              </Box>
            )}
          </Panel>
        </Grid>
      </Grid>
    </Box>
  );
};

export default AdminHome;
