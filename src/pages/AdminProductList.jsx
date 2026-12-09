import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchProducts } from '../redux/productsSlice';
import { Grid, Card, CardContent, Typography, CardHeader, CardMedia, Fade, Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem, InputAdornment, Paper, Divider, Tooltip, Chip, FormControl, InputLabel, Select, Autocomplete, Tabs, Tab } from '@mui/material';
import IconButton from '@mui/material/IconButton';
import DeleteIcon from '@mui/icons-material/Delete';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import ArchiveIcon from '@mui/icons-material/Archive';
import UnarchiveIcon from '@mui/icons-material/Unarchive';
import SearchIcon from '@mui/icons-material/Search';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import API from '../api/api';
import { useDarkMode } from '../context/DarkModeContext';
import { Alert } from '@mui/material';
import { currencyPrefix } from '../utils/businessProfile';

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
// (or <= 10 pcs when the product has no carton size).
const DEFAULT_LOW_STOCK_PIECES = 10;
const isLowStock = (totalPieces, piecesPerCarton, reorderLevel) => {
  if (reorderLevel > 0) return totalPieces <= reorderLevel;
  return piecesPerCarton > 0 ? totalPieces < piecesPerCarton : totalPieces <= DEFAULT_LOW_STOCK_PIECES;
};

const NUMERIC_PRODUCT_FIELDS = ['cartonQuantity', 'piecesPerCarton', 'losePieces', 'costPerPiece', 'sellingPerPiece', 'warrantyMonths', 'warrantyClaimedPieces'];

const categories = [
  'Electronics', 'Clothing', 'Home Appliances', 'Books', 'Other'
];

const AdminProductList = () => {
  // Consistent close handler for Product Detail Dialog
  const handleDetailClose = () => {
    setDetailProduct(null);
    setError('');
    setImageFile(null);
  };

  // Helper for thousands separator
  const formatNum = n => n?.toLocaleString('en-IN');

  const getBarcodeImageUrl = (sku) => {
    if (!sku) return '';
    const code = encodeURIComponent(String(sku).trim());
    return `https://barcode.tec-it.com/barcode.ashx?data=${code}&code=Code128&translate-esc=on&unit=Fit&width=220&height=60&dpi=96`;
  };
  // Detail dialog state
  const [detailProduct, setDetailProduct] = useState(null);
  const dispatch = useDispatch();
  const productState = useSelector(state => state.products);
  const items = Array.isArray(productState.items) ? productState.items : [];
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
  const [vendors, setVendors] = useState([]);
  const [pendingWarrantyByProduct, setPendingWarrantyByProduct] = useState({});
  const { darkMode } = useDarkMode();
  const [brands, setBrands] = useState([]);
  const [productView, setProductView] = useState('active');

  // Get all unique categories from products
  const allCategories = Array.from(new Set(items.map(p => p.category).filter(Boolean)));
  // Get all unique brands from products
  const allBrands = Array.from(new Set(items.map(p => p.brand).filter(Boolean)));
  // If you want to include the static categories as well:
  // const allCategories = Array.from(new Set([...categories, ...items.map(p => p.category).filter(Boolean)]));

  useEffect(() => {
    dispatch(fetchProducts('all'));
  }, [dispatch]);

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
      } catch (requestError) {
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

  // Fetch vendors
  useEffect(() => {
    const fetchVendors = async () => {
      try {
        const res = await API.get('/vendors');
        setVendors(res.data);
      } catch (err) {
        console.error('Error fetching vendors:', err);
        setVendors([]);
      }
    };
    fetchVendors();
  }, []);


  // Filtering
  const filteredItems = items.filter(product => {
    const currentStatus = product.status || 'active';
    if (currentStatus !== productView) return false;
    const matchesSearch =
      product.name.toLowerCase().includes(search.toLowerCase()) ||
      product.SKU.toLowerCase().includes(search.toLowerCase()) ||
      product.category.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = filterCategory ? product.category === filterCategory : true;
    const matchesBrand = filterBrand ? product.brand === filterBrand : true;
    return matchesSearch && matchesCategory && matchesBrand;
  });

  // Analytics: computed from the products currently shown (current tab + search/filters),
  // so trashed/draft or filtered-out products are not included.
  const totalProducts = filteredItems.length;
  const totalInventoryValue = filteredItems.reduce((sum, p) => {
    const costPerPiece = Number(p.costPerPiece) || 0;
    return sum + (costPerPiece * resolveTotalPieces(p));
  }, 0);
  const totalProfit = filteredItems.reduce((sum, p) => {
    const costPerPiece = Number(p.costPerPiece) || 0;
    const sellingPerPiece = Number(p.sellingPerPiece) || 0;
    return sum + ((sellingPerPiece - costPerPiece) * resolveTotalPieces(p));
  }, 0);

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
      const res = await API.post('/upload', formData, {
        headers: {
'Content-Type': 'multipart/form-data',
        },
      });
      setForm(prev => ({ ...prev, image: res.data.url }));
      setUploading(false);
      setError('');
    } catch (err) {
      setError('Image upload failed');
      setUploading(false);
    }
  };

  const handleUpdate = async () => {
    try {
      // The API derives available stock from carton quantity, loose pieces, and
      // warranty claimed pieces. Preserve the entered quantities and let it
      // recalculate; adjusting totalPieces here would reduce stock twice.
      const payload = { ...form };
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
    } catch (err) {
      setError('Failed to update product');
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

  if (status === 'loading') return <Typography>Loading...</Typography>;

  return (
    <Fade in timeout={500}>
      <Box sx={{ mt: 2, width: '100%' }}>
        <Typography variant="h4" gutterBottom fontWeight={700}>Product List</Typography>
        {/* Analytics */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(3, minmax(0,1fr))' }, gap: 2, mb: 3 }}>
          {[
            { label: 'Products', value: formatNum(totalProducts), color: 'primary.main' },
            { label: 'Inventory value (at cost)', value: `${currencyPrefix()}${formatNum(Number(totalInventoryValue.toFixed(2)))}`, color: 'success.main' },
            { label: 'Potential profit on stock', value: `${currencyPrefix()}${formatNum(Number(totalProfit.toFixed(2)))}`, color: 'info.main' },
          ].map(card => (
            <Paper key={card.label} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="body2" color="text.secondary">{card.label}</Typography>
              <Typography variant="h5" sx={{ color: card.color, fontWeight: 700, whiteSpace: 'nowrap', fontSize: { xs: '1.35rem', md: '1.5rem' } }}>{card.value}</Typography>
            </Paper>
          ))}
        </Box>
        <Divider sx={{ mb: 3 }} />
        <Tabs value={productView} onChange={(_event, value) => setProductView(value)} sx={{ mb: 2 }}>
          <Tab value="active" label={`Products (${items.filter(p => (p.status || 'active') === 'active').length})`} />
          <Tab value="draft" label={`Drafts (${items.filter(p => p.status === 'draft').length})`} />
          <Tab value="trashed" label={`Trash (${items.filter(p => p.status === 'trashed').length})`} />
        </Tabs>
        {/* Filtering */}
        <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap', justifyContent: 'left' }}>
          <TextField
            placeholder="Search name, category or SKU"
            value={search}
            onChange={e => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }}
            inputProps={{ 'aria-label': 'Search products' }}
            sx={{ flex: '1 1 260px', minWidth: { xs: '100%', sm: 260 } }}
          />
          <TextField
            select
            label="Filter by Category"
            value={filterCategory}
            onChange={e => setFilterCategory(e.target.value)}
            sx={{ minWidth: { xs: '100%', sm: 180 } }}
          >
            <MenuItem value="">All</MenuItem>
            {allCategories.map(cat => (
              <MenuItem key={cat} value={cat}>{cat}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Filter by Brand"
            value={filterBrand}
            onChange={e => setFilterBrand(e.target.value)}
            sx={{ minWidth: { xs: '100%', sm: 180 } }}
          >
            <MenuItem value="">All</MenuItem>
            {allBrands.map(brand => (
              <MenuItem key={brand} value={brand}>{brand}</MenuItem>
            ))}
          </TextField>
        </Box>
        <Grid container spacing={4} sx={{ justifyContent: 'center' }}>
          {filteredItems.map(product => {
            // Wholesale calculations
            const cartonQuantity = Number(product.cartonQuantity) || 0;
            const piecesPerCarton = Number(product.piecesPerCarton) || 0;
            const losePieces = Number(product.losePieces) || 0;
            const costPerPiece = Number(product.costPerPiece) || 0;
            const costPerCarton = (piecesPerCarton * costPerPiece) || 0; // per-carton
            const sellingPerPiece = Number(product.sellingPerPiece) || 0;
            const totalPieces = resolveTotalPieces(product);
            const displayCartons = piecesPerCarton > 0 ? Math.floor(totalPieces / piecesPerCarton) : cartonQuantity;
            const displayLosePieces = piecesPerCarton > 0 ? (totalPieces % piecesPerCarton) : losePieces;
            const perPieceProfit = sellingPerPiece - costPerPiece;
            const totalUnitProfit = perPieceProfit * totalPieces;
            const totalUnitCost = costPerPiece * totalPieces;
            const reorderLevel = Number(product.reorderLevel) || 0;
            const isLow = isLowStock(totalPieces, piecesPerCarton, reorderLevel);
            return (
              <Grid item xs={12} sm={6} md={4} lg={3} key={product._id} sx={{ display: 'flex', justifyContent: 'center' }}>
                <Card elevation={6} sx={{ borderRadius: 3, overflow: 'hidden', position: 'relative', width: { xs: '100%', sm: 360, md: 385 }, minHeight: 420, boxShadow: 6 }}>
                  {isLow && (
                    <Box sx={{ position: 'absolute', top: 8, left: 8, zIndex: 1 }}>
                      <Chip color="error" size="small" label="Low Stock" />
                    </Box>
                  )}
                  {product.image && (
                    <CardMedia
                      component="img"
                      height="180"
                      image={product.image}
                      alt={product.name}
                      sx={{ objectFit: 'cover' }}
                    />
                  )}
                  <CardHeader
                    title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="h6" fontWeight={600}>{product.name}</Typography>
                      <Chip label={product.category} color="primary" size="small" />
                      {product.color && <Chip label={product.color} color="secondary" size="small" />}
                    </Box>}
                    subheader={`SKU: ${product.SKU}`}
                  />
                  <CardContent>
                    {product.status && product.status !== 'active' && <Chip size="small" sx={{ mb: 1 }} label={product.status === 'trashed' ? 'In Trash' : 'Draft'} color={product.status === 'trashed' ? 'default' : 'warning'} />}
                    {productView === 'trashed' && (totalPieces > 0 || Number(product.warrantyClaimedPieces) > 0) && (
                      <Alert severity="warning" sx={{ mb: 1 }}>
                        Permanent delete is locked. Available stock: {formatNum(totalPieces)} pcs; warranty-claimed: {formatNum(Number(product.warrantyClaimedPieces) || 0)} pcs. Restore it to sell or resolve the quantities first.
                      </Alert>
                    )}
                    {isLow && (
                      <Alert severity="warning" sx={{ mb: 1 }}>
                        Stock low: {formatNum(totalPieces)} pcs. {reorderLevel ? `Reorder level: ${formatNum(reorderLevel)}.` : ''}
                      </Alert>
                    )}
                    <Typography variant="body1" color="primary"><b>Total Pieces: {formatNum(totalPieces)}</b></Typography>
                    <Typography variant="body1" color="info.main"><b>Stock Quantity: (Cartons: {formatNum(displayCartons)}, Loose: {formatNum(displayLosePieces)})</b></Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {product.subCategory && (
                        <Chip
                          label={product.subCategory}
                          color="info"
                          size="small"
                          sx={{ mr: 0.5 }}
                        />
                      )}

                      <Typography variant="body2" color="text.secondary" component="span">
                        Brand: {product.brand}
                      </Typography>
                    </Box>
                    <Typography variant="body2">Vendor: {product.vendor}</Typography>
                    {product.warehouseAddress && <Typography variant="body2">Warehouse Address: {product.warehouseAddress}</Typography>}
                    <Typography variant="body2">Carton Quantity: {formatNum(displayCartons)}</Typography>
                    <Typography variant="body2">Pieces Per Carton: {formatNum(piecesPerCarton)}</Typography>
                    <Typography variant="body2">Loose Pieces: {formatNum(displayLosePieces)}</Typography>
                    <Typography variant="body2">Cost Per Piece: {currencyPrefix()}{formatNum(costPerPiece)}</Typography>
                    <Typography variant="body2">Cost Per Carton: {currencyPrefix()}{formatNum(costPerCarton)}</Typography>
                    <Typography variant="body2">Selling Per Piece: {currencyPrefix()}{formatNum(sellingPerPiece)}</Typography>
                    <Typography variant="body2">
                      Warranty coverage:{' '}
                      {Number(product.warrantyMonths || 0) > 0
                        ? (Number(product.warrantyMonths) >= 12
                          ? `${(Number(product.warrantyMonths) / 12).toFixed(1).replace(/\.0$/, '')} Year(s)`
                          : `${Number(product.warrantyMonths)} Month(s)`)
                        : 'No Warranty'}
                    </Typography>
                    {(pendingWarrantyByProduct[String(product._id)] || pendingWarrantyByProduct[String(product.SKU || '').trim()]) > 0 && (
                      <Typography variant="body2" color="warning.main" fontWeight={700}>
                        Pending company warranty claim: {formatNum(pendingWarrantyByProduct[String(product._id)] || pendingWarrantyByProduct[String(product.SKU || '').trim()])} pcs
                      </Typography>
                    )}
                    {/* Selling Per Carton removed */}

                    {Number(product.warrantyClaimedPieces || 0) > 0 && (
                      <Typography variant="body2" color="warning.main">
                        Warranty claimed: {formatNum(Number(product.warrantyClaimedPieces || 0))} pcs
                      </Typography>
                    )}
                    <Typography variant="body2">Date Added: {new Date(product.dateAdded).toLocaleString()}</Typography>
                    <Divider sx={{ my: 1 }} />
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                      <Typography variant="body2" color="success.main" fontWeight={600}>
                        Per Piece Profit: {currencyPrefix()}{formatNum(perPieceProfit)}
                      </Typography>
                      <Typography variant="body2" color="success.main" fontWeight={600}>
                        Total Unit Profit: {currencyPrefix()}{formatNum(totalUnitProfit)}
                      </Typography>
                      <Typography variant="body2" color="info.main" fontWeight={600}>
                        Total Unit Cost: {currencyPrefix()}{formatNum(totalUnitCost)}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1, mt: 2, justifyContent: 'flex-end' }}>
                      {productView !== 'trashed' && <Tooltip title="View Product">
                        <IconButton color="primary" onClick={() => window.location.href = `/admin/product/${product._id}`} size="small">
                          <VisibilityIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>}
                      {productView !== 'trashed' && <Tooltip title="Edit Product">
                        <IconButton color="primary" onClick={e => { e.stopPropagation(); handleEditClick(product); }} size="small">
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>}
                      {productView === 'active' && <Tooltip title="Save as draft">
                        <IconButton color="warning" onClick={e => { e.stopPropagation(); changeProductStatus(product, 'draft'); }} size="small">
                          <ArchiveIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>}
                      {productView === 'draft' && <Tooltip title="Move to active products">
                        <IconButton color="success" onClick={e => { e.stopPropagation(); changeProductStatus(product, 'active'); }} size="small">
                          <UnarchiveIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>}
                      {productView !== 'trashed' && <Tooltip title="Move to Trash">
                        <IconButton color="error" onClick={e => { e.stopPropagation(); changeProductStatus(product, 'trashed'); }} size="small">
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>}
                      {productView === 'trashed' && <Tooltip title="Restore product">
                        <IconButton color="success" onClick={e => { e.stopPropagation(); changeProductStatus(product, 'active'); }} size="small">
                          <UnarchiveIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>}
                      {productView === 'trashed' && <Tooltip title={totalPieces > 0 || Number(product.warrantyClaimedPieces) > 0 ? 'Stock and warranty quantities must be zero before permanent deletion' : 'Permanently delete'}>
                        <span><IconButton color="error" disabled={totalPieces > 0 || Number(product.warrantyClaimedPieces) > 0} onClick={e => { e.stopPropagation(); permanentlyDeleteProduct(product); }} size="small">
                          <DeleteForeverIcon fontSize="small" />
                        </IconButton></span>
                      </Tooltip>}
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
        <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
          <DialogTitle sx={{ fontWeight: 700, color: 'primary.main', bgcolor: darkMode ? '#2a2a2a' : '#f4f6fa', borderTopLeftRadius: 12, borderTopRightRadius: 12 }}>Edit Product</DialogTitle>
          <DialogContent sx={{ bgcolor: darkMode ? '#1e1e1e' : '#f7f7fa', borderBottomLeftRadius: 12, borderBottomRightRadius: 12, boxShadow: 3 }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, py: 1 }}>
              <TextField label="Product Name" name="name" fullWidth margin="normal" value={form.name || ''} onChange={handleChange} required variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              <TextField select label="Category" name="category" fullWidth margin="normal" value={form.category || ''} onChange={handleChange} required variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }}>
                {allCategories.map(cat => (
                  <MenuItem key={cat} value={cat} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{cat}</span>
                    <IconButton
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        // Note: This would require backend support to delete categories globally
                        // For now, just remove from local state
                        alert('Category deletion requires backend changes');
                      }}
                      sx={{ ml: 1, color: 'error.main' }}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </MenuItem>
                ))}
              </TextField>
              <TextField label="Sub-Category" name="subCategory" fullWidth margin="normal" value={form.subCategory || ''} onChange={handleChange} variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              <Autocomplete
                freeSolo
                options={allBrands}
                inputValue={form.brand || ''}
                onInputChange={(event, newInputValue) => {
                  setForm({ ...form, brand: newInputValue });
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Brand / Company"
                    margin="normal"
                    variant="outlined"
                    sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }}
                  />
                )}
              />
              <TextField label="Color" name="color" fullWidth margin="normal" value={form.color || ''} onChange={handleChange} variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              <FormControl fullWidth margin="normal" variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }}>
                <InputLabel>Vendor</InputLabel>
                <Select name="vendor" value={form.vendor || ''} label="Vendor" onChange={handleChange}>
                  {vendors.map(vendor => <MenuItem key={vendor._id} value={vendor.companyName || vendor.vendorName}>{vendor.companyName || vendor.vendorName}</MenuItem>)}
                </Select>
              </FormControl>
              <Box sx={{ display: 'flex', gap: 2 }}>
                <TextField label="Carton Quantity" name="cartonQuantity" type="number" fullWidth margin="normal" inputProps={{ min: 0, step: 1 }} value={form.cartonQuantity ?? ''} onChange={handleChange} required variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
                <TextField label="Pieces Per Carton" name="piecesPerCarton" type="number" fullWidth margin="normal" inputProps={{ min: 0, step: 1 }} value={form.piecesPerCarton ?? ''} onChange={handleChange} required variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              </Box>
              <TextField label="Loose Pieces" name="losePieces" type="number" fullWidth margin="normal" inputProps={{ min: 0, step: 1 }} value={form.losePieces ?? ''} onChange={handleChange} required variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              <TextField label="Cost Per Piece" name="costPerPiece" type="number" fullWidth margin="normal" inputProps={{ min: 0, step: 'any' }} value={form.costPerPiece ?? ''} onChange={handleChange} required variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              <TextField label="Selling Per Piece" name="sellingPerPiece" type="number" fullWidth margin="normal" inputProps={{ min: 0, step: 'any' }} value={form.sellingPerPiece ?? ''} onChange={handleChange} required variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: -0.5, mb: 1 }}>
                Stock quantity or cost changes update the Inventory account. Selling price changes apply to future sales only.
              </Typography>
              <TextField
                label="Warranty (months)"
                name="warrantyMonths" inputProps={{ min: 0, step: 1 }}
                type="number"
                fullWidth
                margin="normal"
                value={form.warrantyMonths ?? ''}
                onChange={handleChange}
                helperText="Default 12 = 1 year"
                variant="outlined"
                sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }}
              />
              <TextField label="SKU / Barcode" name="SKU" fullWidth margin="normal" value={form.SKU || ''} onChange={handleChange} required variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              <TextField label="Warehouse Address" name="warehouseAddress" fullWidth margin="normal" value={form.warehouseAddress || ''} onChange={handleChange} variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              <TextField label="Warranty Claimed Pieces" name="warrantyClaimedPieces" type="number" fullWidth margin="normal" inputProps={{ min: 0, step: 1 }} value={form.warrantyClaimedPieces ?? ''} onChange={handleChange} helperText="When a vendor replacement is received, reduce this quantity to add the replacement stock and reverse the linked warranty expense." variant="outlined" sx={{ '& .MuiOutlinedInput-root': { bgcolor: darkMode ? '#333' : 'white' } }} />
              <Button variant="outlined" component="label" fullWidth sx={{ mt: 1, borderRadius: 2 }}>
                Change Product Image
                <input type="file" accept="image/*" hidden onChange={handleImageChange} />
              </Button>
              {imageFile && (
                <Box sx={{ mt: 1, mb: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                  <Button variant="contained" color="primary" onClick={handleImageUpload} disabled={uploading} fullWidth sx={{ borderRadius: 2 }}>
                    {uploading ? 'Uploading...' : 'Upload Image'}
                  </Button>
                  {form.image && <Typography variant="body2" color="success.main">Image uploaded!</Typography>}
                </Box>
              )}
              {error && <Typography color="error" variant="body2" align="center">{error}</Typography>}
            </Box>
          </DialogContent>
          <DialogActions sx={{ bgcolor: darkMode ? '#2a2a2a' : '#f4f6fa', borderBottomLeftRadius: 12, borderBottomRightRadius: 12 }}>
            <Button onClick={handleClose} sx={{ fontWeight: 600 }}>Cancel</Button>
            <Button onClick={handleUpdate} variant="contained" color="primary" sx={{ fontWeight: 600 }}>Update</Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Fade>
  );
};

export default AdminProductList;
