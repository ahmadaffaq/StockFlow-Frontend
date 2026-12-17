import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { fetchProducts } from '../redux/productsSlice';
import {
  Grid, Typography, Fade, Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem,
  InputAdornment, Paper, Tooltip, Chip, Autocomplete, Tabs, Tab, Stack, Avatar, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TablePagination, LinearProgress, CircularProgress, Alert, useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import IconButton from '@mui/material/IconButton';
import DeleteIcon from '@mui/icons-material/Delete';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import ArchiveIcon from '@mui/icons-material/Archive';
import UnarchiveIcon from '@mui/icons-material/Unarchive';
import SearchIcon from '@mui/icons-material/Search';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import RefreshIcon from '@mui/icons-material/Refresh';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import API from '../api/api';
import { formatMoney } from '../utils/businessProfile';

// Available pieces: trust the backend's totalPieces whenever it is a real number
// (including 0); only derive from cartons/loose when it is missing.
const resolveTotalPieces = (p) => {
  const backendTotal = p.totalPieces;
  if (backendTotal !== undefined && backendTotal !== null && backendTotal !== '' && Number.isFinite(Number(backendTotal))) {
    return Number(backendTotal);
  }
  return ((Number(p.cartonQuantity) || 0) * (Number(p.piecesPerCarton) || 0)) + (Number(p.losePieces) || 0);
};

// Low stock: at/below reorder level when set; otherwise less than one full carton
// (or <= 10 pcs when the product has no carton size). Zero is "out of stock".
const DEFAULT_LOW_STOCK_PIECES = 10;
const isLowStock = (totalPieces, piecesPerCarton, reorderLevel) => {
  if (reorderLevel > 0) return totalPieces <= reorderLevel;
  return piecesPerCarton > 0 ? totalPieces < piecesPerCarton : totalPieces <= DEFAULT_LOW_STOCK_PIECES;
};
const stockStateOf = (p) => {
  const total = resolveTotalPieces(p);
  if (total <= 0) return 'out';
  return isLowStock(total, Number(p.piecesPerCarton) || 0, Number(p.reorderLevel) || 0) ? 'low' : 'ok';
};
const STOCK_LABEL = { ok: 'In stock', low: 'Low stock', out: 'Out of stock' };
const STOCK_COLOR = { ok: 'success', low: 'warning', out: 'error' };

const EDITABLE_PRODUCT_FIELDS = [
  'name', 'SKU', 'category', 'subCategory', 'brand', 'color', 'vendor', 'image', 'warehouseAddress',
  'cartonQuantity', 'piecesPerCarton', 'losePieces', 'costPerPiece', 'sellingPerPiece',
  'warrantyMonths', 'warrantyClaimedPieces',
];
const NUMERIC_PRODUCT_FIELDS = ['cartonQuantity', 'piecesPerCarton', 'losePieces', 'costPerPiece', 'sellingPerPiece', 'warrantyMonths', 'warrantyClaimedPieces'];

const warrantyLabel = (months) => {
  const m = Number(months || 0);
  if (m <= 0) return 'No warranty';
  return m >= 12 ? `${(m / 12).toFixed(1).replace(/\.0$/, '')} year${m === 12 ? '' : 's'}` : `${m} month${m === 1 ? '' : 's'}`;
};
const text = (value) => String(value ?? '').toLowerCase();

const StatCard = ({ label, value, hint, tone = 'primary', progress }) => (
  <Paper variant="outlined" sx={{ p: { xs: 1.75, sm: 2.25 }, borderRadius: 3, height: '100%', position: 'relative', overflow: 'hidden' }}>
    <Box sx={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, bgcolor: `${tone}.main` }} />
    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase' }}>{label}</Typography>
    <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.15rem', sm: '1.45rem' }, mt: 0.5, lineHeight: 1.2, wordBreak: 'break-word' }}>{value}</Typography>
    {progress !== undefined && <LinearProgress variant="determinate" value={progress} color={tone} sx={{ mt: 1.25, height: 6, borderRadius: 3 }} />}
    {hint && <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.75 }}>{hint}</Typography>}
  </Paper>
);

const ProductThumb = ({ product, size = 44 }) => (
  <Avatar variant="rounded" src={product.image || undefined} alt={product.name} sx={{ width: size, height: size, bgcolor: 'action.hover', color: 'text.secondary', borderRadius: 2 }}>
    <Inventory2OutlinedIcon fontSize="small" />
  </Avatar>
);

const AdminProductList = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('lg'));
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const navigate = useNavigate();
  const formatNum = n => Number(n || 0).toLocaleString('en-IN');

  const dispatch = useDispatch();
  const productState = useSelector(state => state.products);
  const items = useMemo(() => (Array.isArray(productState.items) ? productState.items : []), [productState.items]);
  const status = productState.status;
  const [open, setOpen] = useState(false);
  const [editProduct, setEditProduct] = useState(null);
  const [form, setForm] = useState({});
  const [imageFile, setImageFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterBrand, setFilterBrand] = useState('');
  const [filterVendor, setFilterVendor] = useState('');
  const [filterStock, setFilterStock] = useState('');
  const [vendors, setVendors] = useState([]);
  const [pendingWarrantyByProduct, setPendingWarrantyByProduct] = useState({});
  const [productView, setProductView] = useState('active');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);

  const allCategories = useMemo(() => Array.from(new Set(items.map(p => p.category).filter(Boolean))).sort(), [items]);
  const allBrands = useMemo(() => Array.from(new Set(items.map(p => p.brand).filter(Boolean))).sort(), [items]);
  const allVendors = useMemo(() => Array.from(new Set(items.map(p => p.vendor).filter(Boolean))).sort(), [items]);

  useEffect(() => {
    const loadPendingWarrantyClaims = async () => {
      try {
        const response = await API.get('/sales/warranty/pending');
        const totals = {};
        (Array.isArray(response.data) ? response.data : []).forEach(claim => {
          const productKey = String(claim.productId || claim.SKU || '').trim();
          if (productKey) totals[productKey] = (totals[productKey] || 0) + (Number(claim.quantity) || 0);
        });
        setPendingWarrantyByProduct(totals);
      } catch {
        setPendingWarrantyByProduct({});
      }
    };
    const refreshProducts = () => {
      dispatch(fetchProducts('all'));
      loadPendingWarrantyClaims();
    };
    refreshProducts();
    const onChanged = refreshProducts;
    const onStorage = (e) => { if (e.key === 'products:changed' || e.key === 'sales:changed') refreshProducts(); };
    window.addEventListener('products:changed', onChanged);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener('products:changed', onChanged); window.removeEventListener('storage', onStorage); };
  }, [dispatch]);

  useEffect(() => {
    const fetchVendors = async () => {
      try {
        const res = await API.get('/vendors');
        setVendors(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.error('Error fetching vendors:', err);
        setVendors([]);
      }
    };
    fetchVendors();
  }, []);

  const countByStatus = useMemo(() => ({
    active: items.filter(p => (p.status || 'active') === 'active').length,
    draft: items.filter(p => p.status === 'draft').length,
    trashed: items.filter(p => p.status === 'trashed').length,
  }), [items]);

  // Filtering (products without a SKU or category no longer break the search).
  const filteredItems = useMemo(() => {
    const q = text(search).trim();
    return items.filter(product => {
      if ((product.status || 'active') !== productView) return false;
      const matchesSearch = !q || [product.name, product.SKU, product.category, product.brand, product.vendor, product.subCategory].some(v => text(v).includes(q));
      const matchesCategory = !filterCategory || product.category === filterCategory;
      const matchesBrand = !filterBrand || product.brand === filterBrand;
      const matchesVendor = !filterVendor || product.vendor === filterVendor;
      const matchesStock = !filterStock || stockStateOf(product) === filterStock;
      return matchesSearch && matchesCategory && matchesBrand && matchesVendor && matchesStock;
    });
  }, [items, search, productView, filterCategory, filterBrand, filterVendor, filterStock]);

  useEffect(() => { setPage(0); }, [search, productView, filterCategory, filterBrand, filterVendor, filterStock]);

  // Analytics for the products currently shown (current tab + filters).
  const stats = useMemo(() => {
    let value = 0; let retail = 0; let pieces = 0; let low = 0; let out = 0;
    filteredItems.forEach(p => {
      const total = Math.max(0, resolveTotalPieces(p));
      pieces += total;
      value += (Number(p.costPerPiece) || 0) * total;
      retail += (Number(p.sellingPerPiece) || 0) * total;
      const state = stockStateOf(p);
      if (state === 'low') low += 1;
      if (state === 'out') out += 1;
    });
    return { value, retail, profit: retail - value, pieces, low, out };
  }, [filteredItems]);
  const margin = stats.retail > 0 ? Math.round((stats.profit / stats.retail) * 1000) / 10 : 0;

  const hasFilters = Boolean(search || filterCategory || filterBrand || filterVendor || filterStock);
  const clearFilters = () => { setSearch(''); setFilterCategory(''); setFilterBrand(''); setFilterVendor(''); setFilterStock(''); };

  const handleEditClick = (product) => {
    setEditProduct(product);
    setForm({ ...product });
    setOpen(true);
    setImageFile(null);
    setError('');
  };

  const handleClose = () => {
    setOpen(false);
    setEditProduct(null);
    setError('');
    setImageFile(null);
  };

  const handleChange = e => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleImageChange = e => {
    setImageFile(e.target.files[0]);
  };

  const handleImageUpload = async () => {
    if (!imageFile) return;
    setUploading(true);
    const formData = new FormData();
    formData.append('image', imageFile);
    try {
      const res = await API.post('/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      setForm(prev => ({ ...prev, image: res.data.url }));
      setUploading(false);
      setError('');
    } catch {
      setError('Image upload failed');
      setUploading(false);
    }
  };

  const handleUpdate = async () => {
    try {
      // The API derives available stock from carton quantity, loose pieces, and
      // warranty claimed pieces. Preserve the entered quantities and let it
      // recalculate; adjusting totalPieces here would reduce stock twice.
      // Send only the fields this dialog edits. Ids, tenant, status and the
      // stock/profit totals are owned by the server and recalculated there.
      const payload = {};
      for (const field of EDITABLE_PRODUCT_FIELDS) {
        if (form[field] !== undefined) payload[field] = form[field];
      }
      for (const field of ['name', 'SKU', 'category']) {
        payload[field] = String(payload[field] ?? '').trim();
      }
      const missing = [['name', 'Product name'], ['SKU', 'SKU / Barcode'], ['category', 'Category']]
        .filter(([field]) => !payload[field])
        .map(([, label]) => label);
      if (missing.length) {
        setError(`Please fill in: ${missing.join(', ')}.`);
        return;
      }
      for (const field of NUMERIC_PRODUCT_FIELDS) {
        const raw = payload[field];
        if (raw === undefined) continue;
        if (raw === '' || raw === null) {
          payload[field] = field === 'warrantyMonths' ? 12 : 0;
          continue;
        }
        const value = Number(raw);
        if (!Number.isFinite(value) || value < 0) {
          setError(`${field} must be a non-negative number.`);
          return;
        }
        payload[field] = value;
      }
      await API.put(`/products/${editProduct._id}`, payload);
      setOpen(false);
      setEditProduct(null);
      setError('');
      setImageFile(null);
      dispatch(fetchProducts('all'));
<<<<<<< HEAD
    } catch (err) {
      const data = err?.response?.data || {};
      const reason = data.error || data.message;
      setError(reason && reason !== 'Failed to update product'
        ? `Could not save: ${reason.replace(/^Product validation failed:\s*/, '')}`
        : 'Failed to update product. Please try again.');
=======
    } catch {
      setError('Failed to update product');
>>>>>>> 7bf7f5b5f66f2a08141d211caa05b6d375456240
    }
  };

  const changeProductStatus = async (product, nextStatus) => {
    const quantity = Math.max(0, Number(product.totalPieces) || 0);
    const warrantyQuantity = Math.max(0, Number(product.warrantyClaimedPieces) || 0);
    if (nextStatus === 'trashed' && !window.confirm(
      `Move "${product.name}" to Trash? This will not change accounting. It still has ${formatNum(quantity)} available pieces and ${formatNum(warrantyQuantity)} warranty-claimed pieces. Permanent deletion is allowed only after both quantities are zero.`
    )) return;
    try {
      await API.patch(`/products/${product._id}/status`, { status: nextStatus });
      dispatch(fetchProducts('all'));
    } catch (err) {
      alert(err.response?.data?.message || 'Could not update product status.');
    }
  };

  const permanentlyDeleteProduct = async (product) => {
    const quantity = Math.max(0, Number(product.totalPieces) || 0);
    const warrantyQuantity = Math.max(0, Number(product.warrantyClaimedPieces) || 0);
    if (quantity > 0 || warrantyQuantity > 0) {
      alert(`Empty the product's available stock and resolve its ${formatNum(warrantyQuantity)} warranty-claimed pieces before permanent deletion. Restore the product first if you need to sell or adjust its stock.`);
      return;
    }
    if (!window.confirm(`Permanently delete "${product.name}"? Its stock is zero, so this will not change inventory accounting. This cannot be undone.`)) return;
    try {
      await API.delete(`/products/${product._id}/permanent`);
      dispatch(fetchProducts('all'));
    } catch (err) {
      alert(err.response?.data?.message || 'Could not permanently delete product.');
    }
  };

  // ── Per-product figures ───────────────────────────────────────────────────
  const figuresOf = (product) => {
    const piecesPerCarton = Number(product.piecesPerCarton) || 0;
    const totalPieces = resolveTotalPieces(product);
    const cost = Number(product.costPerPiece) || 0;
    const price = Number(product.sellingPerPiece) || 0;
    const pending = pendingWarrantyByProduct[String(product._id)] || pendingWarrantyByProduct[String(product.SKU || '').trim()] || 0;
    return {
      piecesPerCarton,
      totalPieces,
      cartons: piecesPerCarton > 0 ? Math.floor(Math.max(0, totalPieces) / piecesPerCarton) : Number(product.cartonQuantity) || 0,
      loose: piecesPerCarton > 0 ? Math.max(0, totalPieces) % piecesPerCarton : Number(product.losePieces) || 0,
      cost,
      price,
      unitProfit: price - cost,
      margin: price > 0 ? Math.round(((price - cost) / price) * 1000) / 10 : 0,
      stockValue: cost * Math.max(0, totalPieces),
      stockState: stockStateOf(product),
      claimed: Number(product.warrantyClaimedPieces) || 0,
      pending,
      reorderLevel: Number(product.reorderLevel) || 0,
    };
  };

  const actionsFor = (product, f) => (
    <Stack direction="row" spacing={0.25} justifyContent="flex-end">
      {productView !== 'trashed' && <Tooltip title="View product">
        <IconButton color="primary" onClick={() => navigate(`/admin/product/${product._id}`)} size="small" aria-label={`View ${product.name}`}>
          <VisibilityIcon fontSize="small" />
        </IconButton>
      </Tooltip>}
      {productView !== 'trashed' && <Tooltip title="Edit product">
        <IconButton onClick={e => { e.stopPropagation(); handleEditClick(product); }} size="small" aria-label={`Edit ${product.name}`}>
          <EditIcon fontSize="small" />
        </IconButton>
      </Tooltip>}
      {productView === 'active' && <Tooltip title="Save as draft">
        <IconButton color="warning" onClick={e => { e.stopPropagation(); changeProductStatus(product, 'draft'); }} size="small" aria-label={`Save ${product.name} as draft`}>
          <ArchiveIcon fontSize="small" />
        </IconButton>
      </Tooltip>}
      {productView === 'draft' && <Tooltip title="Move to active products">
        <IconButton color="success" onClick={e => { e.stopPropagation(); changeProductStatus(product, 'active'); }} size="small" aria-label={`Activate ${product.name}`}>
          <UnarchiveIcon fontSize="small" />
        </IconButton>
      </Tooltip>}
      {productView !== 'trashed' && <Tooltip title="Move to Trash">
        <IconButton color="error" onClick={e => { e.stopPropagation(); changeProductStatus(product, 'trashed'); }} size="small" aria-label={`Move ${product.name} to trash`}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Tooltip>}
      {productView === 'trashed' && <Tooltip title="Restore product">
        <IconButton color="success" onClick={e => { e.stopPropagation(); changeProductStatus(product, 'active'); }} size="small" aria-label={`Restore ${product.name}`}>
          <UnarchiveIcon fontSize="small" />
        </IconButton>
      </Tooltip>}
      {productView === 'trashed' && <Tooltip title={f.totalPieces > 0 || f.claimed > 0 ? 'Stock and warranty quantities must be zero before permanent deletion' : 'Permanently delete'}>
        <span><IconButton color="error" disabled={f.totalPieces > 0 || f.claimed > 0} onClick={e => { e.stopPropagation(); permanentlyDeleteProduct(product); }} size="small" aria-label={`Permanently delete ${product.name}`}>
          <DeleteForeverIcon fontSize="small" />
        </IconButton></span>
      </Tooltip>}
    </Stack>
  );

  const stockCell = (f) => (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 800 }}>{formatNum(f.totalPieces)} pcs</Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {f.piecesPerCarton > 0 ? `${formatNum(f.cartons)} ctn × ${f.piecesPerCarton} + ${formatNum(f.loose)} loose` : 'No carton size'}
      </Typography>
    </Box>
  );

  const flagsFor = (product, f) => (
    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
      <Chip size="small" label={STOCK_LABEL[f.stockState]} color={STOCK_COLOR[f.stockState]} variant={f.stockState === 'ok' ? 'outlined' : 'filled'} sx={{ fontWeight: 700 }} />
      {f.claimed > 0 && <Chip size="small" variant="outlined" color="warning" label={`${formatNum(f.claimed)} claimed`} />}
      {f.pending > 0 && <Chip size="small" variant="outlined" color="warning" label={`${formatNum(f.pending)} pending claim`} />}
    </Stack>
  );

  const pageItems = filteredItems.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  const loadingFirst = status === 'loading' && items.length === 0;

  const emptyState = (
    <Box sx={{ py: 7, textAlign: 'center', px: 2 }}>
      {loadingFirst ? <CircularProgress size={32} /> : <Inventory2OutlinedIcon sx={{ fontSize: 44, color: 'text.disabled' }} />}
      <Typography sx={{ fontWeight: 700, mt: 1 }}>
        {loadingFirst ? 'Loading products…' : hasFilters ? 'No products match these filters' : productView === 'active' ? 'No products yet' : productView === 'draft' ? 'No drafts' : 'Trash is empty'}
      </Typography>
      {!loadingFirst && (hasFilters
        ? <Button sx={{ mt: 1.5 }} onClick={clearFilters} startIcon={<FilterAltOffIcon />}>Clear filters</Button>
        : productView === 'active' && <Button sx={{ mt: 1.5 }} variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/admin/add-product')}>Add product</Button>)}
    </Box>
  );

  return (
    <Fade in timeout={300}>
      <Box sx={{ width: '100%', px: { xs: 0.5, sm: 1, md: 2 }, py: { xs: 1, md: 2 } }}>

        {/* Header */}
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} sx={{ mb: 2.5 }}>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.2 }}>Products</Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>Your catalogue, stock on hand and what it is worth.</Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Tooltip title="Refresh">
              <IconButton onClick={() => dispatch(fetchProducts('all'))} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh">
                <RefreshIcon />
              </IconButton>
            </Tooltip>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/admin/add-product')}>Add product</Button>
          </Stack>
        </Stack>

        {/* Summary */}
        <Grid container spacing={{ xs: 1.5, md: 2 }} sx={{ mb: 2.5 }}>
          <Grid item xs={6} lg={3}>
            <StatCard label="Products" value={formatNum(filteredItems.length)} hint={`${formatNum(stats.pieces)} pcs in stock`} />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard label="Stock value (cost)" value={formatMoney(stats.value)} hint={`${formatMoney(stats.retail)} at selling price`} tone="info" />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard label="Potential profit" value={formatMoney(stats.profit)} hint={`${margin}% margin on stock`} tone={stats.profit < 0 ? 'error' : 'success'} />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Needs restock"
              value={formatNum(stats.low + stats.out)}
              hint={`${formatNum(stats.out)} out of stock · ${formatNum(stats.low)} low`}
              tone={stats.out ? 'error' : stats.low ? 'warning' : 'success'}
            />
          </Grid>
        </Grid>

        {/* Tabs and filters */}
        <Paper variant="outlined" sx={{ borderRadius: 3, mb: 2, overflow: 'hidden' }}>
          <Tabs value={productView} onChange={(_event, value) => setProductView(value)} variant="scrollable" allowScrollButtonsMobile sx={{ px: 1, borderBottom: 1, borderColor: 'divider' }}>
            <Tab value="active" label={`Products (${countByStatus.active})`} />
            <Tab value="draft" label={`Drafts (${countByStatus.draft})`} />
            <Tab value="trashed" label={`Trash (${countByStatus.trashed})`} />
          </Tabs>
          <Grid container spacing={1.5} alignItems="center" sx={{ p: { xs: 1.5, sm: 2 } }}>
            <Grid item xs={12} md={4}>
              <TextField
                fullWidth size="small" placeholder="Search name, SKU, category, brand…" value={search}
                onChange={e => setSearch(e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
                inputProps={{ 'aria-label': 'Search products' }}
              />
            </Grid>
            <Grid item xs={6} sm={3} md={2}>
              <TextField select fullWidth size="small" label="Category" value={filterCategory} onChange={e => setFilterCategory(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {allCategories.map(cat => <MenuItem key={cat} value={cat}>{cat}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={3} md={1.5}>
              <TextField select fullWidth size="small" label="Brand" value={filterBrand} onChange={e => setFilterBrand(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {allBrands.map(brand => <MenuItem key={brand} value={brand}>{brand}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={3} md={1.5}>
              <TextField select fullWidth size="small" label="Vendor" value={filterVendor} onChange={e => setFilterVendor(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {allVendors.map(v => <MenuItem key={v} value={v}>{v}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={3} md={1.5}>
              <TextField select fullWidth size="small" label="Stock" value={filterStock} onChange={e => setFilterStock(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                <MenuItem value="ok">In stock</MenuItem>
                <MenuItem value="low">Low stock</MenuItem>
                <MenuItem value="out">Out of stock</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} md={1.5}>
              <Button fullWidth onClick={clearFilters} disabled={!hasFilters} startIcon={<FilterAltOffIcon />}>Clear</Button>
            </Grid>
          </Grid>
        </Paper>

        {/* List */}
        {isMobile ? (
          <Grid container spacing={1.5}>
            {pageItems.map(product => {
              const f = figuresOf(product);
              return (
                <Grid item xs={12} sm={6} key={product._id}>
                  <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', height: '100%', display: 'flex', flexDirection: 'column' }}>
                    <Stack direction="row" spacing={1.5} sx={{ p: 2, cursor: productView !== 'trashed' ? 'pointer' : 'default' }} onClick={() => productView !== 'trashed' && navigate(`/admin/product/${product._id}`)}>
                      <ProductThumb product={product} size={56} />
                      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                        <Typography sx={{ fontWeight: 800 }} noWrap>{product.name}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} noWrap>
                          {product.SKU} · {product.category}{product.brand ? ` · ${product.brand}` : ''}
                        </Typography>
                        <Box sx={{ mt: 0.75 }}>{flagsFor(product, f)}</Box>
                      </Box>
                    </Stack>
                    <Grid container sx={{ px: 2, pb: 1.5 }} spacing={1}>
                      <Grid item xs={4}>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>Stock</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 800 }}>{formatNum(f.totalPieces)} pcs</Typography>
                      </Grid>
                      <Grid item xs={4}>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>Cost</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatMoney(f.cost)}</Typography>
                      </Grid>
                      <Grid item xs={4}>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>Price</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatMoney(f.price)}</Typography>
                      </Grid>
                    </Grid>
                    {productView === 'trashed' && (f.totalPieces > 0 || f.claimed > 0) && (
                      <Alert severity="warning" sx={{ mx: 2, mb: 1.5, py: 0 }}>Restore it or clear its stock before deleting permanently.</Alert>
                    )}
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 'auto', px: 1.5, py: 0.5, borderTop: 1, borderColor: 'divider' }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>Value {formatMoney(f.stockValue)}</Typography>
                      {actionsFor(product, f)}
                    </Stack>
                  </Paper>
                </Grid>
              );
            })}
            {!pageItems.length && <Grid item xs={12}><Paper variant="outlined" sx={{ borderRadius: 3 }}>{emptyState}</Paper></Grid>}
          </Grid>
        ) : (
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
            <Table size="small" sx={{ '& td, & th': { px: 1.5 }, '& th': { fontWeight: 800, color: 'text.secondary', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: 0.3, whiteSpace: 'nowrap', py: 1.5 } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Product</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Vendor</TableCell>
                  <TableCell align="right">Cost</TableCell>
                  <TableCell align="right">Price</TableCell>
                  <TableCell>Stock</TableCell>
                  <TableCell align="right">Stock value</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Warranty</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageItems.map(product => {
                  const f = figuresOf(product);
                  return (
                    <TableRow key={product._id} hover sx={{ '& > td': { py: 1.25 } }}>
                      <TableCell sx={{ maxWidth: 320 }}>
                        <Stack direction="row" spacing={1.5} alignItems="center">
                          <ProductThumb product={product} />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography
                              variant="body2"
                              sx={{ fontWeight: 700, cursor: productView !== 'trashed' ? 'pointer' : 'default', '&:hover': productView !== 'trashed' ? { color: 'primary.main' } : {} }}
                              noWrap
                              title={product.name}
                              onClick={() => productView !== 'trashed' && navigate(`/admin/product/${product._id}`)}
                            >
                              {product.name}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap component="div">
                              {product.SKU}{product.color ? ` · ${product.color}` : ''}
                            </Typography>
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ maxWidth: 180 }}>
                        <Typography variant="body2" noWrap>{product.category || '—'}</Typography>
                        {(product.subCategory || product.brand) && (
                          <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap component="div">
                            {[product.subCategory, product.brand].filter(Boolean).join(' · ')}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 180 }}>
                        <Typography variant="body2" noWrap title={product.vendor}>{product.vendor || '—'}</Typography>
                        {product.warehouseAddress && <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap component="div" title={product.warehouseAddress}>{product.warehouseAddress}</Typography>}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="body2">{formatMoney(f.cost)}</Typography>
                        {f.piecesPerCarton > 0 && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{formatMoney(f.cost * f.piecesPerCarton)} / ctn</Typography>}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatMoney(f.price)}</Typography>
                        <Typography variant="caption" sx={{ color: f.unitProfit < 0 ? 'error.main' : 'success.main' }}>
                          {f.unitProfit < 0 ? '' : '+'}{formatMoney(f.unitProfit)} ({f.margin}%)
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{stockCell(f)}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatMoney(f.stockValue)}</Typography>
                      </TableCell>
                      <TableCell>{flagsFor(product, f)}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="body2">{warrantyLabel(product.warrantyMonths)}</Typography>
                      </TableCell>
                      <TableCell align="right">{actionsFor(product, f)}</TableCell>
                    </TableRow>
                  );
                })}
                {!pageItems.length && <TableRow><TableCell colSpan={10} sx={{ borderBottom: 0 }}>{emptyState}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {filteredItems.length > 0 && (
          <TablePagination
            component="div"
            count={filteredItems.length}
            page={page}
            onPageChange={(e, newPage) => setPage(newPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(0); }}
            rowsPerPageOptions={[10, 25, 50, 100]}
            labelRowsPerPage="Rows"
            sx={{ "& .MuiTablePagination-toolbar": { flexWrap: "wrap", justifyContent: "flex-end", pl: 0 }, "& .MuiTablePagination-spacer": { display: "none" } }}
          />
        )}

        {/* Edit dialog */}
        <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth fullScreen={isPhone} PaperProps={{ sx: { borderRadius: { sm: 3 } } }}>
          <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, borderBottom: 1, borderColor: 'divider' }}>
            <ProductThumb product={form} size={40} />
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 800, lineHeight: 1.2 }}>Edit product</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }} noWrap>{editProduct?.name} · {editProduct?.SKU}</Typography>
            </Box>
            <IconButton onClick={handleClose} aria-label="Close"><CloseIcon /></IconButton>
          </DialogTitle>
          <DialogContent sx={{ pt: '20px !important' }}>
            <Grid container spacing={2}>
              <Grid item xs={12}><Typography variant="overline" sx={{ fontWeight: 800, color: 'text.secondary' }}>Details</Typography></Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Product name" name="name" fullWidth size="small" value={form.name || ''} onChange={handleChange} required />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="SKU / Barcode" name="SKU" fullWidth size="small" value={form.SKU || ''} onChange={handleChange} required />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select label="Category" name="category" fullWidth size="small" value={form.category || ''} onChange={handleChange} required>
                  {allCategories.map(cat => <MenuItem key={cat} value={cat}>{cat}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Sub-category" name="subCategory" fullWidth size="small" value={form.subCategory || ''} onChange={handleChange} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <Autocomplete
                  freeSolo
                  options={allBrands}
                  inputValue={form.brand || ''}
                  onInputChange={(event, newInputValue) => setForm({ ...form, brand: newInputValue })}
                  renderInput={(params) => <TextField {...params} size="small" label="Brand / company" />}
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField label="Color" name="color" fullWidth size="small" value={form.color || ''} onChange={handleChange} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField select label="Vendor" name="vendor" fullWidth size="small" value={form.vendor || ''} onChange={handleChange}>
                  {form.vendor && !vendors.some(v => (v.companyName || v.vendorName) === form.vendor) && <MenuItem value={form.vendor}>{form.vendor}</MenuItem>}
                  {vendors.map(vendor => <MenuItem key={vendor._id} value={vendor.companyName || vendor.vendorName}>{vendor.companyName || vendor.vendorName}</MenuItem>)}
                </TextField>
              </Grid>

              <Grid item xs={12}><Typography variant="overline" sx={{ fontWeight: 800, color: 'text.secondary' }}>Stock & pricing</Typography></Grid>
              <Grid item xs={4}>
                <TextField label="Cartons" name="cartonQuantity" type="number" fullWidth size="small" inputProps={{ min: 0, step: 1 }} value={form.cartonQuantity ?? ''} onChange={handleChange} required />
              </Grid>
              <Grid item xs={4}>
                <TextField label="Per carton" name="piecesPerCarton" type="number" fullWidth size="small" inputProps={{ min: 0, step: 1 }} value={form.piecesPerCarton ?? ''} onChange={handleChange} required />
              </Grid>
              <Grid item xs={4}>
                <TextField label="Loose" name="losePieces" type="number" fullWidth size="small" inputProps={{ min: 0, step: 1 }} value={form.losePieces ?? ''} onChange={handleChange} required />
              </Grid>
              <Grid item xs={6}>
                <TextField label="Cost per piece" name="costPerPiece" type="number" fullWidth size="small" inputProps={{ min: 0, step: 'any' }} value={form.costPerPiece ?? ''} onChange={handleChange} required />
              </Grid>
              <Grid item xs={6}>
                <TextField label="Selling per piece" name="sellingPerPiece" type="number" fullWidth size="small" inputProps={{ min: 0, step: 'any' }} value={form.sellingPerPiece ?? ''} onChange={handleChange} required />
              </Grid>
              <Grid item xs={12}>
                <Typography variant="caption" color="text.secondary">
                  Stock quantity or cost changes update the Inventory account. Selling price changes apply to future sales only.
                </Typography>
              </Grid>

              <Grid item xs={12}><Typography variant="overline" sx={{ fontWeight: 800, color: 'text.secondary' }}>Warranty & storage</Typography></Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Warranty (months)" name="warrantyMonths" inputProps={{ min: 0, step: 1 }} type="number" fullWidth size="small" value={form.warrantyMonths ?? ''} onChange={handleChange} helperText="Default 12 = 1 year" />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Warranty claimed pieces" name="warrantyClaimedPieces" type="number" fullWidth size="small" inputProps={{ min: 0, step: 1 }} value={form.warrantyClaimedPieces ?? ''} onChange={handleChange} helperText="Lower this when a vendor replacement arrives; the replacement is added to stock." />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Warehouse address" name="warehouseAddress" fullWidth size="small" value={form.warehouseAddress || ''} onChange={handleChange} />
              </Grid>
              <Grid item xs={12}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                  <Button variant="outlined" component="label" startIcon={<AddPhotoAlternateOutlinedIcon />}>
                    {imageFile ? imageFile.name : 'Choose new image'}
                    <input type="file" accept="image/*" hidden onChange={handleImageChange} />
                  </Button>
                  {imageFile && (
                    <Button variant="contained" onClick={handleImageUpload} disabled={uploading}>
                      {uploading ? 'Uploading…' : 'Upload image'}
                    </Button>
                  )}
                  {imageFile && form.image && form.image !== editProduct?.image && <Typography variant="body2" color="success.main">Image uploaded</Typography>}
                </Stack>
              </Grid>
              {error && <Grid item xs={12}><Alert severity="error">{error}</Alert></Grid>}
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
            <Button onClick={handleClose} color="inherit">Cancel</Button>
            <Button onClick={handleUpdate} variant="contained">Save changes</Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Fade>
  );
};

export default AdminProductList;
