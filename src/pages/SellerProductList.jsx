import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchProducts } from '../redux/productsSlice';
import {
  Grid, Typography, Box, TextField, InputAdornment, Paper, Stack, Chip, MenuItem, Button, Avatar, Tooltip,
  IconButton, Collapse, CircularProgress, TablePagination, Fade,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import { formatMoney } from '../utils/businessProfile';

// Available pieces: backend totalPieces whenever it is a real number (0 included),
// otherwise cartons × pieces per carton + loose pieces.
const resolveTotalPieces = (p) => {
  const backendTotal = p.totalPieces;
  if (backendTotal !== undefined && backendTotal !== null && backendTotal !== '' && Number.isFinite(Number(backendTotal))) {
    return Number(backendTotal);
  }
  return ((Number(p.cartonQuantity) || 0) * (Number(p.piecesPerCarton) || 0)) + (Number(p.losePieces) || 0);
};
// Same rule as the admin product list: at/below reorder level, otherwise under
// one carton (or 10 pcs without a carton size). Zero is "out of stock".
const stockStateOf = (p) => {
  const total = resolveTotalPieces(p);
  if (total <= 0) return 'out';
  const reorder = Number(p.reorderLevel) || 0;
  const perCarton = Number(p.piecesPerCarton) || 0;
  const low = reorder > 0 ? total <= reorder : (perCarton > 0 ? total < perCarton : total <= 10);
  return low ? 'low' : 'ok';
};
const STOCK_LABEL = { ok: 'In stock', low: 'Low stock', out: 'Out of stock' };
const STOCK_COLOR = { ok: 'success', low: 'warning', out: 'error' };
const warrantyLabel = (months) => {
  const m = Number(months || 0);
  if (m <= 0) return 'No warranty';
  return m >= 12 ? `${(m / 12).toFixed(1).replace(/\.0$/, '')} year${m === 12 ? '' : 's'}` : `${m} month${m === 1 ? '' : 's'}`;
};
const text = (value) => String(value ?? '').toLowerCase();
const formatNum = (n) => Number(n || 0).toLocaleString('en-IN');

const getBarcodeImageUrl = sku => {
  if (!sku) return '';
  const code = encodeURIComponent(String(sku).trim());
  return `https://barcode.tec-it.com/barcode.ashx?data=${code}&code=Code128&translate-esc=on&unit=Fit&width=220&height=60&dpi=96`;
};

const StatCard = ({ label, value, hint, tone = 'primary' }) => (
  <Paper variant="outlined" sx={{ p: { xs: 1.75, sm: 2.25 }, borderRadius: 3, height: '100%', position: 'relative', overflow: 'hidden' }}>
    <Box sx={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, bgcolor: `${tone}.main` }} />
    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase' }}>{label}</Typography>
    <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.15rem', sm: '1.45rem' }, mt: 0.5, lineHeight: 1.2 }}>{value}</Typography>
    {hint && <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.75 }}>{hint}</Typography>}
  </Paper>
);

const InfoLine = ({ label, children }) => (
  <Stack direction="row" justifyContent="space-between" spacing={1.5} sx={{ py: 0.35 }}>
    <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>{label}</Typography>
    <Typography variant="body2" component="div" sx={{ fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>{children}</Typography>
  </Stack>
);

const SellerProductList = () => {
  const dispatch = useDispatch();
  const { items: rawItems, status } = useSelector(state => state.products);
  const items = useMemo(() => (Array.isArray(rawItems) ? rawItems : []), [rawItems]);
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [stock, setStock] = useState('');
  const [barcodeFor, setBarcodeFor] = useState(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(24);

  useEffect(() => {
    dispatch(fetchProducts());
  }, [dispatch]);

  useEffect(() => {
    const onChanged = () => dispatch(fetchProducts());
    const onStorage = (e) => { if (e.key === 'products:changed' || e.key === 'sales:changed') dispatch(fetchProducts()); };
    window.addEventListener('products:changed', onChanged);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener('products:changed', onChanged); window.removeEventListener('storage', onStorage); };
  }, [dispatch]);

  const categories = useMemo(() => Array.from(new Set(items.map(p => p.category).filter(Boolean))).sort(), [items]);
  const brands = useMemo(() => Array.from(new Set(items.map(p => p.brand).filter(Boolean))).sort(), [items]);

  const filteredProducts = useMemo(() => {
    const q = text(searchQuery).trim();
    return items.filter(product => {
      const matchesSearch = !q || [product.name, product.SKU, product.brand, product.category, product.subCategory, product.vendor].some(v => text(v).includes(q));
      return matchesSearch
        && (!category || product.category === category)
        && (!brand || product.brand === brand)
        && (!stock || stockStateOf(product) === stock);
    });
  }, [items, searchQuery, category, brand, stock]);

  useEffect(() => { setPage(0); }, [searchQuery, category, brand, stock]);

  const stats = useMemo(() => {
    let pieces = 0; let low = 0; let out = 0;
    filteredProducts.forEach(p => {
      pieces += Math.max(0, resolveTotalPieces(p));
      const state = stockStateOf(p);
      if (state === 'low') low += 1;
      if (state === 'out') out += 1;
    });
    return { pieces, low, out };
  }, [filteredProducts]);

  const hasFilters = Boolean(searchQuery || category || brand || stock);
  const clearFilters = () => { setSearchQuery(''); setCategory(''); setBrand(''); setStock(''); };
  const pageItems = filteredProducts.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  const loadingFirst = status === 'loading' && items.length === 0;

  return (
    <Fade in timeout={300}>
      <Box sx={{ width: '100%', px: { xs: 0.5, sm: 1, md: 2 }, py: { xs: 1, md: 2 } }}>

        {/* Header */}
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'flex-end' }} spacing={2} sx={{ mb: 2.5 }}>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.2 }}>Products</Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>What you can sell, its price and how much is in stock.</Typography>
          </Box>
          <Tooltip title="Refresh">
            <IconButton onClick={() => dispatch(fetchProducts())} sx={{ border: 1, borderColor: 'divider', alignSelf: { xs: 'flex-start', sm: 'auto' } }} aria-label="Refresh">
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </Stack>

        {/* Summary */}
        <Grid container spacing={{ xs: 1.5, md: 2 }} sx={{ mb: 2.5 }}>
          <Grid item xs={6} md={3}><StatCard label="Products" value={formatNum(filteredProducts.length)} hint={`${categories.length} categories`} /></Grid>
          <Grid item xs={6} md={3}><StatCard label="Pieces in stock" value={formatNum(stats.pieces)} tone="info" /></Grid>
          <Grid item xs={6} md={3}><StatCard label="Low stock" value={formatNum(stats.low)} hint="Running low" tone="warning" /></Grid>
          <Grid item xs={6} md={3}><StatCard label="Out of stock" value={formatNum(stats.out)} hint="Cannot be sold now" tone="error" /></Grid>
        </Grid>

        {/* Filters */}
        <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 3, mb: 2 }}>
          <Grid container spacing={1.5} alignItems="center">
            <Grid item xs={12} md={5}>
              <TextField
                fullWidth size="small" placeholder="Search name, SKU, brand, category or vendor…" value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
                inputProps={{ 'aria-label': 'Search products' }}
              />
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField select fullWidth size="small" label="Category" value={category} onChange={e => setCategory(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {categories.map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField select fullWidth size="small" label="Brand" value={brand} onChange={e => setBrand(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {brands.map(b => <MenuItem key={b} value={b}>{b}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField select fullWidth size="small" label="Stock" value={stock} onChange={e => setStock(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                <MenuItem value="ok">In stock</MenuItem>
                <MenuItem value="low">Low stock</MenuItem>
                <MenuItem value="out">Out of stock</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={6} sm={12} md={1}>
              <Button fullWidth onClick={clearFilters} disabled={!hasFilters} startIcon={<FilterAltOffIcon />}>Clear</Button>
            </Grid>
          </Grid>
        </Paper>

        {/* Products */}
        {pageItems.length === 0 ? (
          <Paper variant="outlined" sx={{ borderRadius: 3, py: 7, textAlign: 'center', px: 2 }}>
            {loadingFirst ? <CircularProgress size={32} /> : <Inventory2OutlinedIcon sx={{ fontSize: 44, color: 'text.disabled' }} />}
            <Typography sx={{ fontWeight: 700, mt: 1 }}>
              {loadingFirst ? 'Loading products…' : hasFilters ? 'No products match these filters' : 'No products available'}
            </Typography>
            {!loadingFirst && hasFilters && <Button sx={{ mt: 1.5 }} onClick={clearFilters} startIcon={<FilterAltOffIcon />}>Clear filters</Button>}
          </Paper>
        ) : (
          <Grid container spacing={{ xs: 1.5, md: 2 }}>
            {pageItems.map(product => {
              const piecesPerCarton = Number(product.piecesPerCarton) || 0;
              const totalPieces = resolveTotalPieces(product);
              const cartons = piecesPerCarton > 0 ? Math.floor(Math.max(0, totalPieces) / piecesPerCarton) : Number(product.cartonQuantity) || 0;
              const loose = piecesPerCarton > 0 ? Math.max(0, totalPieces) % piecesPerCarton : Number(product.losePieces) || 0;
              const state = stockStateOf(product);
              const claimed = Number(product.warrantyClaimedPieces) || 0;
              const showBarcode = barcodeFor === product._id;
              return (
                <Grid item xs={12} sm={6} md={4} xl={3} key={product._id}>
                  <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', height: '100%', display: 'flex', flexDirection: 'column', transition: 'box-shadow .2s', '&:hover': { boxShadow: 4 } }}>
                    <Stack direction="row" spacing={1.5} sx={{ p: 2 }}>
                      <Avatar variant="rounded" src={product.image || undefined} alt={product.name} sx={{ width: 64, height: 64, bgcolor: 'action.hover', color: 'text.secondary', borderRadius: 2 }}>
                        <Inventory2OutlinedIcon />
                      </Avatar>
                      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                        <Typography sx={{ fontWeight: 800, lineHeight: 1.25 }} noWrap title={product.name}>{product.name}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} noWrap>SKU {product.SKU}</Typography>
                        <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mt: 0.75 }}>
                          <Chip size="small" label={STOCK_LABEL[state]} color={STOCK_COLOR[state]} variant={state === 'ok' ? 'outlined' : 'filled'} sx={{ fontWeight: 700 }} />
                          {claimed > 0 && <Chip size="small" variant="outlined" color="warning" label={`${formatNum(claimed)} claimed`} />}
                        </Stack>
                      </Box>
                    </Stack>

                    <Stack direction="row" justifyContent="space-between" alignItems="flex-end" sx={{ px: 2, pb: 1 }}>
                      <Box>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>Price per piece</Typography>
                        <Typography sx={{ fontWeight: 800, fontSize: '1.2rem', color: 'success.main', lineHeight: 1.2 }}>{formatMoney(product.sellingPerPiece)}</Typography>
                      </Box>
                      <Box sx={{ textAlign: 'right' }}>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>In stock</Typography>
                        <Typography sx={{ fontWeight: 800, lineHeight: 1.2 }}>{formatNum(totalPieces)} pcs</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {piecesPerCarton > 0 ? `${formatNum(cartons)} ctn × ${piecesPerCarton} + ${formatNum(loose)}` : 'Loose only'}
                        </Typography>
                      </Box>
                    </Stack>

                    <Box sx={{ px: 2, pb: 1.5, borderTop: 1, borderColor: 'divider', pt: 1 }}>
                      <InfoLine label="Category">{[product.category, product.subCategory].filter(Boolean).join(' › ') || '—'}</InfoLine>
                      {product.brand && <InfoLine label="Brand">{product.brand}</InfoLine>}
                      {product.vendor && <InfoLine label="Vendor">{product.vendor}</InfoLine>}
                      <InfoLine label="Warranty">{warrantyLabel(product.warrantyMonths)}</InfoLine>
                      {product.warehouseAddress && <InfoLine label="Warehouse">{product.warehouseAddress}</InfoLine>}
                    </Box>

                    {product.SKU && (
                      <Box sx={{ mt: 'auto', borderTop: 1, borderColor: 'divider' }}>
                        <Button fullWidth size="small" startIcon={<QrCode2Icon />} onClick={() => setBarcodeFor(showBarcode ? null : product._id)} sx={{ borderRadius: 0, py: 0.75 }}>
                          {showBarcode ? 'Hide barcode' : 'Show barcode'}
                        </Button>
                        <Collapse in={showBarcode} unmountOnExit>
                          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, pb: 1.5 }}>
                            <img
                              src={getBarcodeImageUrl(product.SKU)}
                              alt={`Barcode for ${product.SKU}`}
                              style={{ width: '100%', maxWidth: '210px', height: 'auto', background: '#fff', padding: '2px', borderRadius: 4 }}
                            />
                            <Typography variant="caption" color="text.secondary">{product.SKU}</Typography>
                          </Box>
                        </Collapse>
                      </Box>
                    )}
                  </Paper>
                </Grid>
              );
            })}
          </Grid>
        )}

        {filteredProducts.length > 0 && (
          <TablePagination
            component="div"
            count={filteredProducts.length}
            page={page}
            onPageChange={(e, newPage) => setPage(newPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(0); }}
            rowsPerPageOptions={[12, 24, 48, 96]}
            labelRowsPerPage="Rows"
            sx={{ "& .MuiTablePagination-toolbar": { flexWrap: "wrap", justifyContent: "flex-end", pl: 0 }, "& .MuiTablePagination-spacer": { display: "none" } }}
          />
        )}
      </Box>
    </Fade>
  );
};

export default SellerProductList;
