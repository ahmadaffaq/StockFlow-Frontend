import React, { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Avatar, Box, Button, Chip, CircularProgress, Divider, LinearProgress, Link, Paper, Stack, Tab, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Tabs, Tooltip, Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingFlatIcon from '@mui/icons-material/TrendingFlat';
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined';
import ImageNotSupportedOutlinedIcon from '@mui/icons-material/ImageNotSupportedOutlined';
import API from '../api/api';
import { formatMoney } from '../utils/businessProfile';
import { roundMoney, toNumber } from '../utils/money';
import { chartMonthsOf, pricingOf, purchasesOf, salesStatsOf, stockOf } from '../utils/productStats';

// ---------------------------------------------------------------------------
// Presentation
// ---------------------------------------------------------------------------

const money = (value) => formatMoney(roundMoney(value));
const count = (value) => toNumber(value).toLocaleString();
const shortDate = (value) => (value && !Number.isNaN(new Date(value).getTime()) ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const percent = (value) => (value === null || value === undefined ? '—' : `${value.toFixed(1)}%`);

function Section({ title, action, children, sx }) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3, ...sx }}>
      {(title || action) && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
          <Typography fontWeight={700}>{title}</Typography>
          {action}
        </Box>
      )}
      {children}
    </Paper>
  );
}

function Fact({ label, value, strong, color }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.75 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body2" sx={{ fontWeight: strong ? 700 : 500, color, textAlign: 'right', whiteSpace: 'nowrap' }}>{value}</Typography>
    </Box>
  );
}

function Kpi({ label, value, hint, color }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary" noWrap>{label}</Typography>
      <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.25rem', md: '1.4rem' }, color: color || 'text.primary', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary" component="div" noWrap>{hint}</Typography>}
    </Paper>
  );
}

function TrendChart({ months }) {
  const theme = useTheme();
  const max = Math.max(1, ...months.map((m) => Math.max(Math.abs(m.revenue), m.purchases)));
  const salesColor = theme.palette.primary.main;
  const poColor = theme.palette.warning.main;
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: salesColor }} /><Typography variant="caption" color="text.secondary">Net sales</Typography></Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: poColor }} /><Typography variant="caption" color="text.secondary">Purchases</Typography></Box>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))`, gap: { xs: 0.75, sm: 1.5 }, alignItems: 'end', height: 170 }}>
        {months.map((month) => (
          <Box key={month.key} sx={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '3px', flex: 1 }}>
              <Tooltip title={`Net sales: ${money(month.revenue)}`} arrow>
                <Box sx={{ width: '42%', maxWidth: 22, borderRadius: '4px 4px 0 0', bgcolor: salesColor, height: `${Math.max(month.revenue > 0 ? 3 : 0, (Math.max(month.revenue, 0) / max) * 100)}%` }} />
              </Tooltip>
              <Tooltip title={`Purchases: ${money(month.purchases)}`} arrow>
                <Box sx={{ width: '42%', maxWidth: 22, borderRadius: '4px 4px 0 0', bgcolor: poColor, height: `${Math.max(month.purchases > 0 ? 3 : 0, (month.purchases / max) * 100)}%` }} />
              </Tooltip>
            </Box>
            <Typography variant="caption" color="text.secondary" textAlign="center" sx={{ mt: 0.75, borderTop: 1, borderColor: 'divider', pt: 0.5 }}>{month.label}</Typography>
          </Box>
        ))}
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Hover a bar for the amount. Highest month: {money(max)}.</Typography>
    </Box>
  );
}

function EmptyRow({ colSpan, text }) {
  return <TableRow><TableCell colSpan={colSpan} align="center" sx={{ py: 4, color: 'text.secondary' }}>{text}</TableCell></TableRow>;
}

const AdminProductProfile = () => {
  const { productId } = useParams();
  const navigate = useNavigate();
  const theme = useTheme();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sales, setSales] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState('');
  const [tab, setTab] = useState('sales');
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setImageFailed(false);
    API.get(`/products/${productId}`)
      .then((res) => { if (active) setProduct(res.data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Could not load this product.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [productId]);

  useEffect(() => {
    if (!product) return undefined;
    let active = true;
    setActivityLoading(true);
    setActivityError('');
    Promise.allSettled([API.get('/sales'), API.get('/purchase-orders')]).then(([salesResult, poResult]) => {
      if (!active) return;
      setSales(salesResult.status === 'fulfilled' && Array.isArray(salesResult.value.data) ? salesResult.value.data : []);
      setPurchaseOrders(poResult.status === 'fulfilled' && Array.isArray(poResult.value.data) ? poResult.value.data : []);
      if (salesResult.status === 'rejected' || poResult.status === 'rejected') setActivityError('Some sales or purchase history could not be loaded, so figures may be incomplete.');
      setActivityLoading(false);
    });
    return () => { active = false; };
  }, [product]);

  // Refresh stock when sales or products change elsewhere in the app.
  useEffect(() => {
    const refresh = () => API.get(`/products/${productId}`).then((res) => setProduct(res.data)).catch(() => {});
    window.addEventListener('sales:changed', refresh);
    window.addEventListener('products:changed', refresh);
    return () => { window.removeEventListener('sales:changed', refresh); window.removeEventListener('products:changed', refresh); };
  }, [productId]);

  const stock = useMemo(() => (product ? stockOf(product) : null), [product]);
  const pricing = useMemo(() => (product && stock ? pricingOf(product, stock) : null), [product, stock]);
  const stats = useMemo(() => (product ? salesStatsOf(sales, product, productId) : null), [sales, product, productId]);
  const purchases = useMemo(() => (product ? purchasesOf(purchaseOrders, product, productId) : []), [purchaseOrders, product, productId]);
  const chartMonths = useMemo(() => (stats ? chartMonthsOf(stats, purchases) : []), [stats, purchases]);

  const insights = useMemo(() => {
    if (!stats || !stock || !pricing) return [];
    const list = [];
    if (stock.isOut) list.push({ tone: 'error', text: 'Out of stock. Create a purchase order to restock before the next sale.' });
    else if (stock.isLow) list.push({ tone: 'warning', text: `Low stock: ${count(stock.total)} pcs left${stock.reorderLevel ? ` (reorder level ${count(stock.reorderLevel)})` : ''}.` });
    else if (stock.isWatch) list.push({ tone: 'info', text: 'Stock is getting close to the low-stock level. Keep an eye on it.' });
    if (pricing.profit < 0) list.push({ tone: 'error', text: 'Selling price is below cost: every sale loses money.' });
    else if (pricing.margin !== null && pricing.margin < 10) list.push({ tone: 'warning', text: `Thin margin of ${percent(pricing.margin)}. Consider reviewing the selling price.` });
    if (stats.growth !== null) {
      if (stats.growth >= 50) list.push({ tone: 'success', text: `Strong month: net sales up ${percent(stats.growth)} on last month.` });
      else if (stats.growth <= -20) list.push({ tone: 'warning', text: `Net sales down ${percent(Math.abs(stats.growth))} on last month. Review pricing, promotions or stock.` });
    } else if (stats.thisMonthRevenue > 0) list.push({ tone: 'success', text: 'First sales recorded this month.' });
    if (stats.unitsSold === 0) list.push({ tone: 'info', text: 'No sales recorded for this product yet.' });
    if (stats.refundRate >= 5) list.push({ tone: 'warning', text: `High refund rate: ${percent(stats.refundRate)} of units sold were refunded.` });
    if (stats.warrantyRate >= 5) list.push({ tone: 'warning', text: `High warranty claim rate: ${percent(stats.warrantyRate)} of units sold.` });
    if (stats.unitsSold > 0 && purchases.length === 0) list.push({ tone: 'info', text: 'No purchase orders found for this product.' });
    return list;
  }, [stats, stock, pricing, purchases]);

  if (loading) return <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}><CircularProgress /></Box>;
  if (error || !product) {
    return (
      <Box sx={{ maxWidth: 560, mx: 'auto', py: 6 }}>
        <Alert severity="error" action={<Button color="inherit" onClick={() => navigate('/admin/products')}>Back</Button>}>{error || 'Product not found.'}</Alert>
      </Box>
    );
  }

  const stockColor = stock.isOut ? 'error' : stock.isLow ? 'warning' : 'success';
  const stockLabel = stock.isOut ? 'Out of stock' : stock.isLow ? 'Low stock' : 'In stock';
  const stockRatio = Math.min(100, (Math.max(stock.total, 0) / Math.max(stock.threshold * 3, 1)) * 100);
  const growthIcon = stats.growth === null ? null : stats.growth > 0 ? <TrendingUpIcon fontSize="inherit" /> : stats.growth < 0 ? <TrendingDownIcon fontSize="inherit" /> : <TrendingFlatIcon fontSize="inherit" />;
  const sku = String(product.SKU || '').trim();
  const toneColor = { error: 'error.main', warning: 'warning.main', success: 'success.main', info: 'info.main' };

  return (
    <Box sx={{ maxWidth: 1240, mx: 'auto', py: { xs: 1, md: 2 } }}>
      {/* Header */}
      <Button component={RouterLink} to="/admin/products" startIcon={<ArrowBackIcon />} sx={{ mb: 1.5, textTransform: 'none' }}>Products</Button>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', md: 'center' }, gap: 2, mb: 3, flexDirection: { xs: 'column', md: 'row' } }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h4" component="h1" fontWeight={800} sx={{ letterSpacing: '-0.02em', fontSize: { xs: '1.6rem', sm: '2rem' }, overflowWrap: 'anywhere' }}>{product.name}</Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 1 }}>
            <Chip size="small" color={stockColor} label={stockLabel} />
            {product.category && <Chip size="small" variant="outlined" label={product.category} />}
            {product.subCategory && <Chip size="small" variant="outlined" label={product.subCategory} />}
            {product.color && <Chip size="small" variant="outlined" label={product.color} />}
            {product.status && product.status !== 'active' && <Chip size="small" color="default" label={product.status === 'draft' ? 'Draft' : 'In trash'} />}
          </Stack>
        </Box>
        <Button variant="contained" startIcon={<PointOfSaleIcon />} onClick={() => navigate('/admin/sale-entry')} sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 2, flexShrink: 0 }}>New sale</Button>
      </Box>

      {activityError && <Alert severity="warning" sx={{ mb: 2 }}>{activityError}</Alert>}

      {/* Overview: image + details | stock | pricing */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1.1fr) minmax(0,1fr)', lg: 'minmax(0,1.25fr) minmax(0,1fr) minmax(0,1fr)' }, gap: 2, mb: 2 }}>
        <Section>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: '160px minmax(0,1fr)' }, gap: 2 }}>
            <Box sx={{ borderRadius: 2, overflow: 'hidden', bgcolor: alpha(theme.palette.text.primary, 0.04), aspectRatio: '1 / 1', display: 'grid', placeItems: 'center', border: 1, borderColor: 'divider', maxWidth: { xs: 220, sm: 'none' } }}>
              {product.image && !imageFailed
                ? <Box component="img" src={product.image} alt={product.name} onError={() => setImageFailed(true)} sx={{ width: '100%', height: '100%', objectFit: 'contain', bgcolor: '#fff' }} />
                : <Stack alignItems="center" spacing={0.5} sx={{ color: 'text.disabled' }}><ImageNotSupportedOutlinedIcon /><Typography variant="caption">No image</Typography></Stack>}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Fact label="SKU" value={sku || '—'} strong />
              <Fact label="Brand" value={product.brand || '—'} />
              <Fact label="Vendor" value={product.vendor || '—'} />
              <Fact label="Warranty" value={toNumber(product.warrantyMonths) ? `${product.warrantyMonths} months` : 'None'} />
              <Fact label="Added" value={shortDate(product.dateAdded || product.createdAt)} />
            </Box>
          </Box>
          {product.warehouseAddress && <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.5 }}>Warehouse: {product.warehouseAddress}</Typography>}
          {sku && (
            <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
              <Box component="img" alt={`Barcode for ${sku}`}
                src={`https://barcode.tec-it.com/barcode.ashx?data=${encodeURIComponent(sku)}&code=Code128&translate-esc=on&unit=Fit&width=220&height=60&dpi=96`}
                sx={{ display: 'block', maxWidth: 220, width: '100%', bgcolor: '#fff', p: 0.5, borderRadius: 1 }} />
              <Typography variant="caption" color="text.secondary">Scan at the point of sale to add this product</Typography>
            </Box>
          )}
        </Section>

        <Section title="Stock" action={<Chip size="small" color={stockColor} variant="outlined" label={stockLabel} />}>
          <Typography sx={{ fontWeight: 800, fontSize: '2.1rem', lineHeight: 1.1 }}>{count(stock.total)}<Typography component="span" color="text.secondary" sx={{ fontWeight: 600, fontSize: '1rem' }}> pcs</Typography></Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {stock.piecesPerCarton > 0 ? `${count(stock.cartons)} cartons + ${count(stock.loose)} loose` : 'Sold by the piece'}
          </Typography>
          <LinearProgress variant="determinate" value={stockRatio} color={stockColor} sx={{ height: 8, borderRadius: 4, mb: 0.5 }} />
          <Typography variant="caption" color="text.secondary">Low-stock level: {count(stock.threshold)} pcs{stock.reorderLevel ? ' (reorder level)' : stock.piecesPerCarton ? ' (one carton)' : ''}</Typography>
          <Divider sx={{ my: 1.5 }} />
          <Fact label="Pieces per carton" value={stock.piecesPerCarton ? count(stock.piecesPerCarton) : '—'} />
          <Fact label="Stock value at cost" value={money(pricing.stockAtCost)} />
          <Fact label="Stock value at selling price" value={money(pricing.stockAtPrice)} />
          <Fact label="Potential profit on stock" value={money(pricing.potentialProfit)} strong color={pricing.potentialProfit >= 0 ? 'success.main' : 'error.main'} />
        </Section>

        <Section title="Pricing" sx={{ gridColumn: { md: '1 / -1', lg: 'auto' } }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 1.5, mb: 1.5 }}>
            <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: alpha(theme.palette.text.primary, 0.04) }}>
              <Typography variant="caption" color="text.secondary">Cost / piece</Typography>
              <Typography fontWeight={800} sx={{ whiteSpace: 'nowrap' }}>{money(pricing.cost)}</Typography>
            </Box>
            <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: alpha(theme.palette.primary.main, 0.08) }}>
              <Typography variant="caption" color="text.secondary">Selling / piece</Typography>
              <Typography fontWeight={800} color="primary.main" sx={{ whiteSpace: 'nowrap' }}>{money(pricing.price)}</Typography>
            </Box>
          </Box>
          <Fact label="Profit / piece" value={money(pricing.profit)} strong color={pricing.profit >= 0 ? 'success.main' : 'error.main'} />
          <Fact label="Margin (of selling price)" value={percent(pricing.margin)} />
          <Fact label="Markup (on cost)" value={percent(pricing.markup)} />
          {stock.piecesPerCarton > 0 && <>
            <Divider sx={{ my: 1 }} />
            <Fact label="Cost / carton" value={money(pricing.costPerCarton)} />
            <Fact label="Selling / carton" value={money(pricing.pricePerCarton)} />
          </>}
        </Section>
      </Box>

      {/* Sales performance */}
      <Typography variant="h6" fontWeight={700} sx={{ mt: 3, mb: 1.5 }}>Sales performance</Typography>
      {activityLoading ? <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}><CircularProgress size={28} /></Box> : (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0,1fr))', md: 'repeat(3, minmax(0,1fr))', lg: 'repeat(6, minmax(0,1fr))' }, gap: 1.5, mb: 2 }}>
            <Kpi label="Net revenue" value={money(stats.netRevenue)} hint={stats.refundedAmount ? `${money(stats.refundedAmount)} refunded` : 'After discounts'} />
            <Kpi label="Units sold (net)" value={count(stats.netUnits)} hint={stats.refundedUnits ? `${count(stats.unitsSold)} sold − ${count(stats.refundedUnits)} refunded` : 'No refunds'} />
            <Kpi label="This month" value={money(stats.thisMonthRevenue)} hint={`Last month ${money(stats.prevMonthRevenue)}`} />
            <Kpi
              label="vs last month"
              value={<Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>{growthIcon}{stats.growth === null ? (stats.thisMonthRevenue > 0 ? 'New' : '—') : `${stats.growth > 0 ? '+' : ''}${stats.growth.toFixed(1)}%`}</Box>}
              color={stats.growth === null ? 'text.primary' : stats.growth > 0 ? 'success.main' : stats.growth < 0 ? 'error.main' : 'text.primary'}
              hint="Net sales growth"
            />
            <Kpi label="Avg. selling price" value={stats.averagePrice === null ? '—' : money(stats.averagePrice)} hint={`List price ${money(pricing.price)}`} />
            <Kpi label="Refunds / warranty" value={`${count(stats.refundedUnits)} / ${count(stats.warrantyUnits)}`} hint={stats.unitsSold ? `${percent(stats.refundRate)} refunded` : 'pcs'} color={stats.refundRate >= 5 ? 'warning.main' : 'text.primary'} />
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1.6fr) minmax(0,1fr)' }, gap: 2, mb: 2 }}>
            <Section title="Last 6 months">
              <TrendChart months={chartMonths} />
            </Section>
            <Section title="Top customers">
              {stats.topCustomers.length === 0 ? <Typography variant="body2" color="text.secondary">No customer sales yet.</Typography> : (
                <Stack spacing={1.5}>
                  {stats.topCustomers.map((customer) => (
                    <Box key={customer.name}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'center' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                          <Avatar sx={{ width: 28, height: 28, fontSize: 13, bgcolor: alpha(theme.palette.primary.main, 0.15), color: 'primary.main' }}>{customer.name[0]?.toUpperCase()}</Avatar>
                          <Typography variant="body2" fontWeight={600} noWrap>{customer.name}</Typography>
                        </Box>
                        <Typography variant="body2" fontWeight={700} sx={{ whiteSpace: 'nowrap' }}>{money(customer.revenue)}</Typography>
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ pl: 4.5 }}>{count(customer.quantity)} pcs · {customer.orders} {customer.orders === 1 ? 'order' : 'orders'}</Typography>
                    </Box>
                  ))}
                </Stack>
              )}
            </Section>
          </Box>

          {insights.length > 0 && (
            <Section title={<Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}><LightbulbOutlinedIcon fontSize="small" color="warning" />Insights</Box>} sx={{ mb: 2 }}>
              <Stack spacing={1}>
                {insights.map((insight) => (
                  <Box key={insight.text} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: toneColor[insight.tone], mt: '7px', flexShrink: 0 }} />
                    <Typography variant="body2">{insight.text}</Typography>
                  </Box>
                ))}
              </Stack>
            </Section>
          )}

          {/* Activity */}
          <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
            <Tabs value={tab} onChange={(_event, value) => setTab(value)} variant="scrollable" allowScrollButtonsMobile sx={{ borderBottom: 1, borderColor: 'divider', px: 1 }}>
              <Tab value="sales" label={`Sales (${stats.recent.length})`} sx={{ textTransform: 'none', fontWeight: 600 }} />
              <Tab value="purchases" label={`Purchases (${purchases.length})`} sx={{ textTransform: 'none', fontWeight: 600 }} />
              <Tab value="returns" label={`Refunds & warranty (${stats.refunds.length + stats.warranty.length})`} sx={{ textTransform: 'none', fontWeight: 600 }} />
            </Tabs>
            <TableContainer sx={{ maxHeight: 440 }}>
              {tab === 'sales' && (
                <Table size="small" stickyHeader sx={{ minWidth: 560 }}>
                  <TableHead><TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', bgcolor: 'background.paper' } }}>
                    <TableCell>Date</TableCell><TableCell>Invoice</TableCell><TableCell>Customer</TableCell><TableCell align="right">Qty</TableCell><TableCell align="right">Amount (this product)</TableCell>
                  </TableRow></TableHead>
                  <TableBody>
                    {stats.recent.slice(0, 50).map((sale) => (
                      <TableRow key={sale.id} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{shortDate(sale.date)}</TableCell>
                        <TableCell><Link component={RouterLink} to={`/admin/sales-report?highlight=${encodeURIComponent(sale.id)}`} underline="hover" fontWeight={600}>#{String(sale.invoice).slice(-8)}</Link></TableCell>
                        <TableCell>{sale.customer}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{count(sale.qty)}{sale.refundedQty ? <Typography component="span" variant="caption" color="error.main"> (−{count(sale.refundedQty)})</Typography> : null}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{money(sale.amount)}</TableCell>
                      </TableRow>
                    ))}
                    {stats.recent.length === 0 && <EmptyRow colSpan={5} text="No sales of this product yet." />}
                  </TableBody>
                </Table>
              )}
              {tab === 'purchases' && (
                <Table size="small" stickyHeader sx={{ minWidth: 560 }}>
                  <TableHead><TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', bgcolor: 'background.paper' } }}>
                    <TableCell>Date</TableCell><TableCell>PO</TableCell><TableCell>Status</TableCell><TableCell align="right">Qty</TableCell><TableCell align="right">Amount</TableCell>
                  </TableRow></TableHead>
                  <TableBody>
                    {purchases.slice(0, 50).map((po, index) => (
                      <TableRow key={`${po.id}-${index}`} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{shortDate(po.date)}</TableCell>
                        <TableCell><Link component={RouterLink} to={`/admin/purchases-report?highlight=${encodeURIComponent(po.poNumber || '')}`} underline="hover" fontWeight={600}>{po.poNumber || '—'}</Link></TableCell>
                        <TableCell><Chip size="small" variant="outlined" label={po.status} color={po.status === 'Received' ? 'success' : 'default'} /></TableCell>
                        <TableCell align="right">{count(po.qty)}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{money(po.amount)}</TableCell>
                      </TableRow>
                    ))}
                    {purchases.length === 0 && <EmptyRow colSpan={5} text="No purchase orders for this product." />}
                  </TableBody>
                </Table>
              )}
              {tab === 'returns' && (
                <Table size="small" stickyHeader sx={{ minWidth: 560 }}>
                  <TableHead><TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', bgcolor: 'background.paper' } }}>
                    <TableCell>Date</TableCell><TableCell>Type</TableCell><TableCell>Invoice</TableCell><TableCell align="right">Qty</TableCell><TableCell align="right">Amount</TableCell><TableCell>Reason</TableCell>
                  </TableRow></TableHead>
                  <TableBody>
                    {[...stats.refunds.map((r) => ({ ...r, type: 'Refund' })), ...stats.warranty.map((w) => ({ ...w, type: 'Warranty' }))]
                      .sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 50).map((event, index) => (
                        <TableRow key={`${event.type}-${event.saleId}-${index}`} hover>
                          <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{shortDate(event.date)}</TableCell>
                          <TableCell><Chip size="small" label={event.type} color={event.type === 'Refund' ? 'error' : 'warning'} variant="outlined" /></TableCell>
                          <TableCell>#{String(event.invoice).slice(-8)}</TableCell>
                          <TableCell align="right">{count(event.qty)}</TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{event.type === 'Refund' ? money(event.amount) : '—'}</TableCell>
                          <TableCell sx={{ color: 'text.secondary' }}>{event.reason || '—'}</TableCell>
                        </TableRow>
                      ))}
                    {stats.refunds.length + stats.warranty.length === 0 && <EmptyRow colSpan={6} text="No refunds or warranty claims for this product." />}
                  </TableBody>
                </Table>
              )}
            </TableContainer>
            {((tab === 'sales' && stats.recent.length > 50) || (tab === 'purchases' && purchases.length > 50)) && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', p: 1.5, borderTop: 1, borderColor: 'divider' }}>
                Showing the latest 50. Totals above include all of them.
              </Typography>
            )}
          </Paper>
        </>
      )}

      {!product.image && !sku && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 2, color: 'text.secondary' }}>
          <Inventory2OutlinedIcon fontSize="small" />
          <Typography variant="caption">Add an image and SKU to this product to show its picture and barcode here.</Typography>
        </Box>
      )}
    </Box>
  );
};

export default AdminProductProfile;
