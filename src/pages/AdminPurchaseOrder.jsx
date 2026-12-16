import React, { useState, useEffect } from 'react';
import {
  Box, Typography, TextField, Button, Paper, Grid, MenuItem,
  Fade, Select, InputLabel, FormControl, IconButton, Divider,
  Avatar, Card, CardContent,
  // Dialog imports
  Dialog, DialogTitle, DialogContent, DialogActions,
  InputAdornment, CircularProgress, Stack, Alert,
  Chip, Autocomplete, Tooltip, LinearProgress
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useSelector, useDispatch } from 'react-redux';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import ReceiptIcon from '@mui/icons-material/Receipt';
// AddProduct dialog icons
import CategoryIcon from '@mui/icons-material/Category';
import BrandingWatermarkIcon from '@mui/icons-material/BrandingWatermark';
import ColorLensIcon from '@mui/icons-material/ColorLens';
import InventoryIcon from '@mui/icons-material/Inventory';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import StorefrontIcon from '@mui/icons-material/Storefront';
import QrCodeIcon from '@mui/icons-material/QrCode';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import CloseIcon from '@mui/icons-material/Close';

import API from '../api/api';
import { toNumber, roundMoney, localDateKey } from '../utils/money';
import { useDarkMode } from '../context/DarkModeContext';
import { fetchProducts } from '../redux/productsSlice';
import { currencyPrefix, getCurrencyCode } from '../utils/businessProfile';
import { poPrefix } from '../utils/purchaseStats';

// ─── Constants ───────────────────────────────────────────────────────────────

const DEFAULT_UOM = ['pieces'];
const DEFAULT_STATUS = ['Pending', 'Approved', 'Received', 'Partially Received', 'Cancelled'];
const PAYMENT_METHOD_OPTIONS = ['Bank Transfer', 'Cheque', 'Cash Payment'];
const DEFAULT_DELIVERY_METHODS = ['Courier', 'In-house transport'];
const DEFAULT_PURCHASE_TYPES = ['Local', 'International'];
const DEFAULT_CURRENCY = ['PKR', 'DOLLAR', 'YAN'];
// "PKR" is the stored value for the business's own currency (see utils/purchaseStats.js).
const CURRENCY_LABELS = { PKR: () => `${getCurrencyCode()} (your currency)`, DOLLAR: () => 'US Dollar ($)', YAN: () => 'Chinese Yuan (¥)' };

const DEFAULT_CATEGORIES = [
  'Electronics', 'Clothing', 'Home Appliances', 'Books', 'Other',
];

const EMPTY_ITEM = {
  itemSource: 'AdminProductList',
  itemCode: '',
  itemName: '',
  description: '',
  cartonQuantity: '',
  losePieces: '',
  quantityOrdered: '',
  uom: 'pieces',
  perPiecePrice: '',
  unitPrice: '',
  tax: '',
  discount: '',
  totalLineAmount: 0,
};

const INITIAL_FORM = {
  poNumber: '',
  poDate: localDateKey(),
  dueDate: '',
  expectedDeliveryDate: '',
  orderStatus: 'Pending',
  paymentStatus: 'Unpaid',
  reference: '',
  vendorId: '',
  vendorName: '',
  vendorAddress: '',
  vendorPhone: '',
  vendorEmail: '',
  shipToName: '',
  shipToPhone: '',
  shipToEmail: '',
  shipToAddress: '',
  items: [{ ...EMPTY_ITEM }],
  subtotal: 0,
  taxTotal: 0,
  discountTotal: 0,
  shippingCharges: 0,
  grandTotal: 0,
  paymentMethod: '',
  deliveryMethod: '',
  deliveryLocation: '',
  paymentTerms: '',
  createdBy: '',
  approvedBy: '',
  attachments: [],
  purchaseType: 'Local',
  currency: 'PKR',
  advanceAmount: '',
  advancePaymentDateTime: '',
  advanceApprovedBy: '',
  finalPayment: '',
  finalPaymentDateTime: '',
  initialPayment: '',
  initialPaymentDateTime: '',
  creditAmount: '',
  bankReceipt: '',
  chequeReceipt: '',
  cashPaid: '',
  cashPaymentDateTime: '',
};

// ─── Empty Add-Product form state ─────────────────────────────────────────────

const EMPTY_PRODUCT_FORM = {
  name: '',
  category: '',
  subCategory: '',
  brand: '',
  vendor: '',
  color: '',
  costPerPiece: '',
  sellingPerPiece: '',
  piecesPerCarton: '',
  SKU: '',
  image: '',
  warrantyMonths: '12',
  warehouseAddress: '',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

const generatePONumber = () => `PO-${Date.now()}`;

const calculateDueDate = (paymentTerms, poDate) => {
  if (!poDate || !['Net 30', 'Net 60'].includes(paymentTerms)) return '';
  // Work purely in UTC so DST/timezone offsets cannot shift the day.
  const date = new Date(`${String(poDate).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  date.setUTCDate(date.getUTCDate() + (paymentTerms === 'Net 30' ? 30 : 60));
  return date.toISOString().split('T')[0];
};

// Canonical PO payment terms (shared with vendor forms). Legacy vendor terms are
// mapped onto these; unknown terms are not auto-selected.
const LEGACY_PAYMENT_TERMS_MAP = {
  Advance: 'Advance Payment',
  'Cash on Delivery': 'Cash Payment',
  Credit: 'Partial Payment',
};
const PO_PAYMENT_TERMS = ['Net 30', 'Net 60', 'COD', 'Advance Payment', 'Partial Payment', 'Cash Payment'];
const mapVendorPaymentTerms = (term) => {
  if (!term) return '';
  if (PO_PAYMENT_TERMS.includes(term)) return term;
  return LEGACY_PAYMENT_TERMS_MAP[term] || '';
};

// Payment fields that belong to each payment term; others are cleared on change.
const PAYMENT_FIELDS_BY_TERMS = {
  'Advance Payment': ['advanceAmount', 'advancePaymentDateTime', 'finalPayment', 'finalPaymentDateTime'],
  'Partial Payment': ['initialPayment', 'initialPaymentDateTime', 'finalPayment', 'finalPaymentDateTime'],
  'Cash Payment': ['cashPaid', 'cashPaymentDateTime'],
};
const ALL_PAYMENT_FIELDS = [
  'advanceAmount', 'advancePaymentDateTime', 'initialPayment', 'initialPaymentDateTime',
  'finalPayment', 'finalPaymentDateTime', 'cashPaid', 'cashPaymentDateTime',
];

// A numbered card for one part of the purchase order.
function POSection({ number, title, subtitle, action, children }) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2.5, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
          <Box sx={{ width: 32, height: 32, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'primary.main', color: '#fff', fontWeight: 800, fontSize: '0.9rem', flexShrink: 0 }}>{number}</Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, fontSize: '1.05rem', lineHeight: 1.3 }}>{title}</Typography>
            {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
          </Box>
        </Box>
        {action}
      </Box>
      {children}
    </Paper>
  );
}

const NUMBER_INPUT_SX = { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } };

const normalizeDateTime = (v) => {
  if (!v) return '';
  try { return new Date(v).toISOString(); } catch { return v; }
};

const uploadFile = async (file) => {
  const formData = new FormData();
  formData.append('image', file);
  try {
    const response = await fetch(`${API.defaults.baseURL}/upload`, {
      method: 'POST',
      body: formData,
      credentials: 'include',
    });
    if (!response.ok) throw new Error('Upload failed');
    const data = await response.json();
    return data.url;
  } catch (error) {
    console.error('File upload error:', error);
    return null;
  }
};

const generateSKU = (name = '') => {
  const prefix = (String(name).trim().slice(0, 3) || 'PRD').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const randomPart = Math.random().toString(36).slice(2, 7).toUpperCase();
  const timestamp = Date.now().toString().slice(-6);
  return `${prefix}-${randomPart}-${timestamp}`;
};

const getVendorName = (vendor) => {
  if (typeof vendor === 'string') return vendor.trim();
  return String(vendor?.companyName || vendor?.vendorName || vendor?.name || '').trim();
};

const normalizeVendorName = (vendor) => getVendorName(vendor).toLocaleLowerCase();

// ─── Add Product Dialog Component ─────────────────────────────────────────────

const AddProductDialog = ({ open, onClose, onProductAdded, vendorName, darkMode }) => {
  const [productForm, setProductForm] = useState({ ...EMPTY_PRODUCT_FORM });
  const [imageFile, setImageFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [categories, setCategories] = useState(() => {
    // Load categories from localStorage or use defaults
    const savedCategories = localStorage.getItem('productCategories');
    return savedCategories ? JSON.parse(savedCategories) : DEFAULT_CATEGORIES;
  });
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [vendors, setVendors] = useState([]);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  // Pre-fill vendor if one is selected in the PO
  useEffect(() => {
    if (open && vendorName) {
      setProductForm((prev) => ({ ...prev, vendor: vendorName }));
    }
  }, [open, vendorName]);

  // Reset form when dialog closes
  useEffect(() => {
    if (!open) {
      setProductForm({ ...EMPTY_PRODUCT_FORM });
      setImageFile(null);
      setSuccess('');
      setError('');
    }
  }, [open]);

  // Fetch vendors and categories for the dialog dropdown
  useEffect(() => {
    if (!open) return;
    const fetchData = async () => {
      try {
        // Fetch vendors
        const vendorsRes = await API.get('/vendors', {

        });
        setVendors(vendorsRes.data);

        // Fetch products to get existing categories
        const productsRes = await API.get('/products', {

        });
        const productCategories = Array.from(new Set(productsRes.data.map(p => p.category).filter(Boolean)));

        // Get saved categories from localStorage
        const savedCategories = localStorage.getItem('productCategories');
        const userAddedCategories = savedCategories ? JSON.parse(savedCategories) : [];

        // Combine all categories and remove duplicates
        const allCategories = Array.from(new Set([
          ...DEFAULT_CATEGORIES,
          ...productCategories,
          ...userAddedCategories
        ]));

        setCategories(allCategories);

      } catch (err) {
        console.error('Error fetching data:', err);
        setVendors([]);
      }
    };
    fetchData();
  }, [open]);

  const handleChange = (e) => {
    setProductForm({ ...productForm, [e.target.name]: e.target.value });
  };

  const handleImageChange = (e) => {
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
      setProductForm((prev) => ({ ...prev, image: res.data.url }));
      setUploading(false);
      setError('');
    } catch {
      setError('Image upload failed');
      setUploading(false);
    }
  };

  const handleAddCategory = () => {
    if (newCategory && !categories.includes(newCategory)) {
      const updatedCategories = [...categories, newCategory];
      setCategories(updatedCategories);
      localStorage.setItem('productCategories', JSON.stringify(updatedCategories));
      setNewCategory('');
      setAddCatOpen(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (imageFile && !productForm.image) {
      setError('Please upload the image first before submitting.');
      return;
    }
    try {
      // Saved with zero stock — quantity will be updated when PO order status becomes Received
      const cartonQty = 0;
      const losePieces = 0;
      const piecesPerCarton = Number(productForm.piecesPerCarton) || 0;
      const totalPieces = 0;
      const stockQuantity = 0;
      const costPerPiece = Number(productForm.costPerPiece) || 0;
      const costPerCarton = piecesPerCarton * costPerPiece || 0;
      const sellingPerPiece = Number(productForm.sellingPerPiece) || 0;
      const sellingPerCarton = piecesPerCarton * sellingPerPiece || 0;
      const perPieceProfit = sellingPerPiece - costPerPiece;
      const totalUnitProfit = 0;
      const totalUnitCost = 0;
      const skuValue = String(productForm.SKU || '').trim() || generateSKU(productForm.name);

      const res = await API.post(
        '/products',
        {
          name: productForm.name,
          category: productForm.category,
          subCategory: productForm.subCategory,
          brand: productForm.brand,
          vendor: productForm.vendor,
          color: productForm.color,
          costPerPiece,
          costPerCarton,
          sellingPerPiece,
          sellingPerCarton,
          cartonQuantity: cartonQty,
          piecesPerCarton,
          losePieces,
          stockQuantity,
          totalPieces,
          perPieceProfit,
          totalUnitProfit,
          totalUnitCost,
          SKU: skuValue,
          image: productForm.image,
          warrantyMonths: String(productForm.warrantyMonths ?? '').trim() === '' ? 12 : toNumber(productForm.warrantyMonths),
          warehouseAddress: productForm.warehouseAddress,
        },
        {  }
      );

      const createdProduct = res.data;
      setSuccess(`Product "${productForm.name}" added with zero stock! SKU: ${skuValue}`);
      setError('');

      // Notify parent with the created product so it can auto-fill item row
      if (onProductAdded) onProductAdded(createdProduct || { ...productForm, SKU: skuValue });

      // Auto-close after brief success display
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add product. Please try again.');
      setSuccess('');
    }
  };

  const fieldSx = { '& .MuiOutlinedInput-root': { borderRadius: 2 } };

  const sectionCardSx = {
    mb: 2,
    borderRadius: 2,
    boxShadow: darkMode ? '0 2px 8px rgba(0,0,0,0.3)' : '0 2px 8px rgba(0,0,0,0.06)',
    background: darkMode ? 'rgba(40,40,40,0.85)' : '#fafafa',
    border: darkMode ? '1px solid rgba(255,255,255,0.07)' : '1px solid rgba(0,0,0,0.06)',
  };

  return (
    <Box>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="md"
        fullWidth
        scroll="paper"
        PaperProps={{
          sx: {
            borderRadius: 3,
            background: darkMode ? 'rgba(24,24,24,0.98)' : '#fff',
            boxShadow: darkMode
              ? '0 24px 64px rgba(0,0,0,0.7)'
              : '0 24px 64px rgba(0,0,0,0.15)',
          },
        }}
      >
        {/* ── Dialog Title ── */}
        <DialogTitle
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            pb: 1,
            borderBottom: darkMode
              ? '1px solid rgba(255,255,255,0.08)'
              : '1px solid rgba(0,0,0,0.08)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Avatar sx={{ bgcolor: 'primary.main', width: 44, height: 44 }}>
              <InventoryIcon />
            </Avatar>
            <Box>
              <Typography variant="h6" fontWeight={700}>
                Add New Product
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Fill in the details — the product will be saved and auto-filled into your order
              </Typography>
            </Box>
          </Box>
          <IconButton onClick={onClose} size="small">
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        {/* ── Dialog Content ── */}
        <DialogContent sx={{ pt: 2 }}>
          {/* Vendor pre-fill notice */}
          {vendorName && (
            <Alert
              severity="info"
              icon={<StorefrontIcon fontSize="inherit" />}
              sx={{ mb: 2, borderRadius: 2 }}
            >
              Vendor pre-filled as <strong>{vendorName}</strong> from your purchase order.
            </Alert>
          )}

          {success && (
            <Alert
              severity="success"
              icon={<CheckCircleOutlineIcon fontSize="inherit" />}
              sx={{ mb: 2, borderRadius: 2 }}
            >
              {success}
            </Alert>
          )}
          {error && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
              {error}
            </Alert>
          )}

          <form id="add-product-dialog-form" onSubmit={handleSubmit}>
            <Grid container spacing={2}>

              {/* ── Product Details Card ── */}
              <Grid item xs={12}>
                <Card sx={sectionCardSx}>
                  <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <InventoryIcon color={darkMode ? 'secondary' : 'primary'} sx={{ mr: 1 }} />
                      <Typography variant="subtitle1" fontWeight={600}>
                        Product Details
                      </Typography>
                    </Box>
                    <Grid container spacing={2}>
                      <Grid item xs={12} md={6}>
                        <TextField
                          label="Product Name"
                          name="name"
                          fullWidth
                          value={productForm.name}
                          onChange={handleChange}
                          required
                          variant="outlined"
                          InputProps={{
                            startAdornment: (
                              <InputAdornment position="start">
                                <InventoryIcon fontSize="small" />
                              </InputAdornment>
                            ),
                          }}
                          sx={fieldSx}
                        />
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField
                          select
                          label="Category"
                          name="category"
                          fullWidth
                          value={productForm.category}
                          onChange={handleChange}
                          required
                          variant="outlined"
                          InputProps={{
                            startAdornment: (
                              <InputAdornment position="start">
                                <CategoryIcon fontSize="small" />
                              </InputAdornment>
                            ),
                          }}
                          sx={fieldSx}
                        >
                          {categories.map((cat) => (
                            <MenuItem key={cat} value={cat}>{cat}</MenuItem>
                          ))}
                          <MenuItem value="add-category" onClick={() => setAddCatOpen(true)}>
                            <strong>+ Add Category</strong>
                          </MenuItem>
                        </TextField>
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField
                          label="Sub-Category"
                          name="subCategory"
                          fullWidth
                          value={productForm.subCategory}
                          onChange={handleChange}
                          variant="outlined"
                          InputProps={{
                            startAdornment: (
                              <InputAdornment position="start">
                                <AccountTreeIcon fontSize="small" />
                              </InputAdornment>
                            ),
                          }}
                          sx={fieldSx}
                        />
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField
                          label="Brand / Company"
                          name="brand"
                          fullWidth
                          value={productForm.brand}
                          onChange={handleChange}
                          variant="outlined"
                          InputProps={{
                            startAdornment: (
                              <InputAdornment position="start">
                                <BrandingWatermarkIcon fontSize="small" />
                              </InputAdornment>
                            ),
                          }}
                          sx={fieldSx}
                        />
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField
                          select
                          label="Vendor"
                          name="vendor"
                          fullWidth
                          value={productForm.vendor}
                          onChange={handleChange}
                          required
                          variant="outlined"
                          InputProps={{
                            startAdornment: (
                              <InputAdornment position="start">
                                <StorefrontIcon fontSize="small" />
                              </InputAdornment>
                            ),
                          }}
                          sx={fieldSx}
                        >
                          {vendors.map((v) => (
                            <MenuItem key={v._id} value={v.vendorName}>
                              {v.vendorName}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField
                          label="Color"
                          name="color"
                          fullWidth
                          value={productForm.color}
                          onChange={handleChange}
                          variant="outlined"
                          InputProps={{
                            startAdornment: (
                              <InputAdornment position="start">
                                <ColorLensIcon fontSize="small" />
                              </InputAdornment>
                            ),
                          }}
                          sx={fieldSx}
                        />
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>
              </Grid>

              {/* ── Pricing & Stock Card ── */}
              <Grid item xs={12}>
                <Card sx={sectionCardSx}>
                  <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                      <AttachFileIcon color={darkMode ? 'secondary' : 'primary'} sx={{ mr: 1 }} />
                      <Typography variant="subtitle1" fontWeight={600}>
                        Pricing & Stock
                      </Typography>
                    </Box>
                    <Alert severity="info" sx={{ mb: 2, borderRadius: 2, py: 0.5 }}>
                      Product will be saved with <strong>zero stock</strong>. Carton Qty &amp; Loose Pieces are entered in the Items section below — stock updates automatically when order status is set to <strong>Received</strong>.
                    </Alert>
                    <Grid container spacing={2}>
                      <Grid item xs={12} md={4}>
                        <TextField
                          label="Cost Per Piece"
                          name="costPerPiece"
                          type="number"
                          fullWidth
                          value={productForm.costPerPiece}
                          onChange={handleChange}
                          required
                          variant="outlined"
                          InputProps={{ startAdornment: <InputAdornment position="start">{currencyPrefix().trim()}</InputAdornment> }}
                          inputProps={{ min: 0, step: 'any', sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                          sx={fieldSx}
                        />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField
                          label="Selling Per Piece"
                          name="sellingPerPiece"
                          type="number"
                          fullWidth
                          value={productForm.sellingPerPiece}
                          onChange={handleChange}
                          required
                          variant="outlined"
                          InputProps={{ startAdornment: <InputAdornment position="start">{currencyPrefix().trim()}</InputAdornment> }}
                          inputProps={{ min: 0, step: 'any', sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                          sx={fieldSx}
                        />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField
                          label="Pieces Per Carton"
                          name="piecesPerCarton"
                          type="number"
                          fullWidth
                          value={productForm.piecesPerCarton}
                          onChange={handleChange}
                          required
                          variant="outlined"
                          inputProps={{ min: 0, sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                          sx={fieldSx}
                        />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField
                          label="Warranty (months)"
                          name="warrantyMonths"
                          type="number"
                          fullWidth
                          value={productForm.warrantyMonths}
                          onChange={handleChange}
                          helperText="Default: 12 months"
                          variant="outlined"
                          inputProps={{ min: 0, sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                          sx={fieldSx}
                        />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField
                          label="SKU / Barcode"
                          name="SKU"
                          fullWidth
                          value={productForm.SKU}
                          onChange={handleChange}
                          required
                          variant="outlined"
                          InputProps={{
                            startAdornment: (
                              <InputAdornment position="start">
                                <QrCodeIcon fontSize="small" />
                              </InputAdornment>
                            ),
                          }}
                          sx={fieldSx}
                        />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField
                          label="Warehouse Address"
                          name="warehouseAddress"
                          fullWidth
                          value={productForm.warehouseAddress}
                          onChange={handleChange}
                          variant="outlined"
                          placeholder="Enter warehouse address"
                          sx={fieldSx}
                        />
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>
              </Grid>

              {/* ── Product Image Card ── */}
              <Grid item xs={12}>
                <Card sx={sectionCardSx}>
                  <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <AttachFileIcon color={darkMode ? 'secondary' : 'primary'} sx={{ mr: 1 }} />
                      <Typography variant="subtitle1" fontWeight={600}>
                        Product Image
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                        (optional)
                      </Typography>
                    </Box>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems="center">
                      <Button
                        variant="outlined"
                        component="label"
                        startIcon={<AttachFileIcon />}
                        sx={{ borderRadius: 2, py: 1.5, flex: 1, minWidth: 160 }}
                      >
                        {imageFile ? imageFile.name : 'Select Image'}
                        <input type="file" accept="image/*" hidden onChange={handleImageChange} />
                      </Button>
                      {imageFile && (
                        <Button
                          variant="contained"
                          color="primary"
                          onClick={handleImageUpload}
                          disabled={uploading}
                          sx={{ borderRadius: 2, py: 1.5, minWidth: 110 }}
                        >
                          {uploading ? <CircularProgress size={20} color="inherit" /> : 'Upload'}
                        </Button>
                      )}
                      {productForm.image && (
                        <Chip
                          label="Uploaded ✓"
                          color="success"
                          variant="outlined"
                          size="small"
                        />
                      )}
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>

            </Grid>
          </form>
        </DialogContent>

        {/* ── Dialog Actions ── */}
        <DialogActions
          sx={{
            px: 3,
            py: 2,
            borderTop: darkMode
              ? '1px solid rgba(255,255,255,0.08)'
              : '1px solid rgba(0,0,0,0.08)',
            gap: 1,
          }}
        >
          <Button
            onClick={onClose}
            variant="outlined"
            color="inherit"
            sx={{ borderRadius: 2 }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-product-dialog-form"
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            sx={{
              borderRadius: 2,
              fontWeight: 700,
              background: darkMode
                ? 'linear-gradient(45deg, #90caf9, #64b5f6)'
                : 'linear-gradient(45deg, #1976d2, #42a5f5)',
              '&:hover': {
                background: darkMode
                  ? 'linear-gradient(45deg, #64b5f6, #42a5f5)'
                  : 'linear-gradient(45deg, #1565c0, #2196f3)',
              },
            }}
          >
            Add Product
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Nested: Add Category Dialog ── */}
      <Dialog open={addCatOpen} onClose={() => setAddCatOpen(false)}>
        <DialogTitle>Add New Category</DialogTitle>
        <DialogContent>
          <TextField
            label="Category Name"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            fullWidth
            autoFocus
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddCatOpen(false)}>Cancel</Button>
          <Button onClick={handleAddCategory} variant="contained" color="primary">
            Add
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

const AdminPurchaseOrder = () => {
  const { darkMode } = useDarkMode();
  const dispatch = useDispatch();
  const products = useSelector((state) => Array.isArray(state.products.items) ? state.products.items : []);
  const theme = useTheme();

  const [form, setForm] = useState(INITIAL_FORM);
  const [vendors, setVendors] = useState([]);
  const [pastContacts, setPastContacts] = useState([]);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  // ── Add Product Dialog state ──
  const [addProductDialogOpen, setAddProductDialogOpen] = useState(false);
  const [addProductTargetIdx, setAddProductTargetIdx] = useState(null);

  // ─── Effects ───────────────────────────────────────────────────────────────

  useEffect(() => {
    API.get('/vendors', {  })
      .then((res) => setVendors(res.data))
      .catch(() => setVendors([]));

    API.get('/purchase-orders', {  })
      .then((res) => {
        const uniqueContactsMap = new Map();
        res.data.forEach(po => {
          if (po.shipToName && !uniqueContactsMap.has(po.shipToName)) {
            uniqueContactsMap.set(po.shipToName, {
              shipToName: po.shipToName,
              shipToPhone: po.shipToPhone || '',
              shipToEmail: po.shipToEmail || '',
              shipToAddress: po.shipToAddress || '',
            });
          }
        });
        setPastContacts(Array.from(uniqueContactsMap.values()));
      })
      .catch((err) => console.error('Failed to load past contacts', err));
  }, []);

  useEffect(() => {
    dispatch(fetchProducts());
  }, [dispatch]);

  // ─── Derived State ─────────────────────────────────────────────────────────

  const selectedVendorKey = normalizeVendorName(form.vendorName);
  const filteredProducts = form.vendorName
    ? products.filter((product) => {
        const productVendorKey = normalizeVendorName(product.vendorName || product.vendor);
        const productVendorId = product.vendorId || product.vendor?._id || product.vendor?.id;
        const sameVendorId = productVendorId && form.vendorId
          && String(productVendorId) === String(form.vendorId);
        return Boolean(selectedVendorKey && productVendorKey === selectedVendorKey) || Boolean(sameVendorId);
      })
    : products;

  // ─── Calculations ──────────────────────────────────────────────────────────

  const calculateTotals = () => {
    let subtotal = 0, taxTotal = 0, discountTotal = 0;
    form.items.forEach((item) => {
      subtotal += Number(item.unitPrice) || 0;
      taxTotal += Number(item.tax) || 0;
      discountTotal += Number(item.discount) || 0;
    });
    const shipping = Number(form.shippingCharges) || 0;
    subtotal = roundMoney(subtotal);
    taxTotal = roundMoney(taxTotal);
    discountTotal = roundMoney(discountTotal);
    const grandTotal = roundMoney(subtotal + taxTotal - discountTotal + shipping);
    return { subtotal, taxTotal, discountTotal, grandTotal, shipping: roundMoney(shipping) };
  };

  const getPaidAmount = () => {
    if (form.paymentTerms === 'Advance Payment') return Number(form.advanceAmount) || 0;
    if (form.paymentTerms === 'Partial Payment') return Number(form.initialPayment) || 0;
    if (form.paymentTerms === 'Cash Payment') return Number(form.cashPaid) || 0;
    return 0;
  };

  const getTotalPaidAmount = () => roundMoney(getPaidAmount() + (Number(form.finalPayment) || 0));

  const getRemainingPayment = () => {
    const { grandTotal } = calculateTotals();
    return Math.max(roundMoney(grandTotal - getTotalPaidAmount()), 0);
  };

  // Same derivation as the Purchase Report edit flow.
  const derivePaymentStatus = () => {
    const totalPaid = getTotalPaidAmount();
    if (totalPaid === 0) return 'Unpaid';
    if (getRemainingPayment() <= 0) return 'Paid';
    return 'Partially Paid';
  };

  const getPOStatus = () => {
    const { grandTotal } = calculateTotals();
    const paid = getTotalPaidAmount();
    if (paid >= grandTotal && grandTotal > 0) return 'Paid';
    return form.orderStatus;
  };

  const arePaymentsInsufficient = () => {
    const { grandTotal } = calculateTotals();
    if (!grandTotal) return false;
    return getTotalPaidAmount() < grandTotal;
  };

  const getPaymentOverage = () => Math.max(roundMoney(getTotalPaidAmount() - calculateTotals().grandTotal), 0);
  const remainingPaymentSx = {
    '& .MuiOutlinedInput-root': {
      color: arePaymentsInsufficient() ? 'error.main' : 'text.primary',
      fontWeight: arePaymentsInsufficient() ? 'bold' : 'normal',
      '& fieldset': { borderColor: arePaymentsInsufficient() ? 'error.main' : undefined },
    },
    '& .MuiInputLabel-root': { color: arePaymentsInsufficient() ? 'error.main' : undefined },
  };

  // Item section styles


  // ─── Handlers ──────────────────────────────────────────────────────────────

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === 'paymentTerms' || name === 'poDate') {
      const newForm = { ...form, [name]: value };
      if (name === 'paymentTerms') {
        // Clear payment amounts that do not belong to the new terms so stale
        // values are neither counted nor saved.
        const keep = PAYMENT_FIELDS_BY_TERMS[value] || [];
        ALL_PAYMENT_FIELDS.forEach((field) => {
          if (!keep.includes(field)) newForm[field] = '';
        });
      }
      newForm.dueDate = calculateDueDate(
        name === 'paymentTerms' ? value : form.paymentTerms,
        name === 'poDate' ? value : form.poDate
      );
      setForm(newForm);
      return;
    }

    if (name === 'vendorName') {
      const selectedVendor = vendors.find((v) => getVendorName(v) === value);
      if (selectedVendor) {
        const vendorName = getVendorName(selectedVendor);
        setForm({
          ...form,
          vendorId: selectedVendor._id,
          vendorName,
          vendorAddress: selectedVendor.address?.street || '',
          vendorPhone: selectedVendor.phone || '',
          vendorEmail: selectedVendor.email || '',
          poNumber: generatePONumber(),
          paymentTerms: mapVendorPaymentTerms(selectedVendor.paymentTerms),
          ...Object.fromEntries(ALL_PAYMENT_FIELDS.map((field) => [field, ''])),
          dueDate: calculateDueDate(mapVendorPaymentTerms(selectedVendor.paymentTerms), form.poDate),
          paymentMethod: selectedVendor.paymentMethod || '',
          items: [{ ...EMPTY_ITEM }],
        });
        return;
      }
    }

    setForm({ ...form, [name]: value });
  };

  const handleItemChange = (idx, e) => {
    const { name, value } = e.target;
    const items = [...form.items];
    items[idx] = { ...items[idx], [name]: value };

    if (name === 'itemCode') {
      const selected = products.find((p) => p.SKU === value);
      if (selected) {
        items[idx].itemName = selected.name;
        items[idx].perPiecePrice = selected.costPerPiece;
        items[idx].description = selected.category;
        items[idx].piecesPerCarton = selected.piecesPerCarton || '';
      }
    }

    // Recalculate quantityOrdered and unitPrice whenever relevant fields change
    if (['cartonQuantity', 'losePieces', 'piecesPerCarton', 'perPiecePrice', 'itemCode'].includes(name)) {
      const cartons = Number(items[idx].cartonQuantity) || 0;
      // No silent 1-piece-per-carton fallback; submit validation requires
      // Pcs/Carton when cartons are entered.
      const piecesPerCarton = Number(items[idx].piecesPerCarton) || 0;
      const loose = Number(items[idx].losePieces) || 0;
      const qty = cartons * piecesPerCarton + loose;
      items[idx].quantityOrdered = qty;
      const perPiece = Number(items[idx].perPiecePrice) || 0;
      items[idx].unitPrice = roundMoney(qty * perPiece).toFixed(2);
    }

    setForm({ ...form, items });
  };

  const handleItemSourceChange = (idx, value) => {
    const items = [...form.items];
    items[idx] = {
      ...items[idx],
      itemSource: value,
      ...(value === 'AdminProductList' && {
        itemCode: '',
        itemName: '',
        description: '',
        perPiecePrice: '',
      }),
    };
    setForm({ ...form, items });

    // Open Add Product dialog when user switches to "NewProduct"
    if (value === 'NewProduct') {
      setAddProductTargetIdx(idx);
      setAddProductDialogOpen(true);
    }
  };

  const addItem = () => {
    setForm({ ...form, items: [...form.items, { ...EMPTY_ITEM }] });
  };

  const removeItem = (idx) => {
    setForm({ ...form, items: form.items.filter((_, i) => i !== idx) });
  };

  const handleFileChange = async (e) => {
    const { name } = e.target;
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (name === 'bankReceipt' || name === 'chequeReceipt') {
      try {
        const url = await uploadFile(files[0]);
        if (url) {
          setForm((prev) => ({
            ...prev,
            [name]: url,
            attachments: [...(prev.attachments || []), url],
          }));
        }
      } catch (err) {
        console.error('Error uploading receipt:', err);
      }
      return;
    }

    try {
      const urls = await Promise.all(files.map(uploadFile));
      const validUrls = urls.filter(Boolean);
      setForm((prev) => ({
        ...prev,
        attachments: [...(prev.attachments || []), ...validUrls],
      }));
    } catch (err) {
      console.error('Error handling files:', err);
    }
  };

  // Called when a product is successfully created inside the dialog
  const handleProductAdded = (newProduct) => {
    dispatch(fetchProducts()); // refresh redux store

    if (addProductTargetIdx !== null) {
      const items = [...form.items];
      const piecesPerCarton = Number(newProduct.piecesPerCarton) || 0;
      const cartons = Number(items[addProductTargetIdx].cartonQuantity) || 0;
      const loose = Number(items[addProductTargetIdx].losePieces) || 0;
      const qty = cartons * piecesPerCarton + loose;
      const perPiece = Number(newProduct.costPerPiece) || 0;
      items[addProductTargetIdx] = {
        ...items[addProductTargetIdx],
        itemCode: newProduct.SKU || '',
        itemName: newProduct.name || '',
        description: newProduct.category || '',
        perPiecePrice: newProduct.costPerPiece || '',
        piecesPerCarton: newProduct.piecesPerCarton || '',
        quantityOrdered: qty,
        unitPrice: qty && perPiece ? roundMoney(qty * perPiece).toFixed(2) : '',
      };
      setForm({ ...form, items });
    }

    setAddProductTargetIdx(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccess('');
    setError('');

    const totals = calculateTotals();

    const sanitizedItems = form.items
      .map((item) =>
        Object.fromEntries(
          Object.entries({
            ...item,
            quantityOrdered: Number(item.quantityOrdered) || 0,
            perPiecePrice: Number(item.perPiecePrice) || 0,
            unitPrice: Number(item.unitPrice) || 0,
            tax: Number(item.tax) || 0,
            discount: Number(item.discount) || 0,
            shippingCharges: Number(form.shippingCharges) || 0,
            cartonQuantity: Number(item.cartonQuantity) || 0,
            losePieces: Number(item.losePieces) || 0,
            piecesPerCarton: Number(item.piecesPerCarton) || 0,
          }).filter(([, v]) => v !== '')
        )
      )
      .filter((item) => item.itemCode?.trim());

    if (!form.poNumber || !form.vendorName || !sanitizedItems.length) {
      setError('PO Number, Vendor Name, and at least one valid item are required.');
      return;
    }

    if (sanitizedItems.some(item => item.quantityOrdered <= 0)) {
      setError('All items must have a quantity greater than 0.');
      return;
    }

    if (sanitizedItems.some(item => item.cartonQuantity > 0 && item.piecesPerCarton <= 0)) {
      setError('Enter Pcs/Carton for every item that has a Carton Qty.');
      return;
    }

    if (sanitizedItems.some(item => item.perPiecePrice < 0 || item.tax < 0 || item.discount < 0)) {
      setError('Price, tax and discount cannot be negative.');
      return;
    }

    if (sanitizedItems.some(item => item.discount > item.unitPrice)) {
      setError('An item discount cannot exceed that item\'s line amount.');
      return;
    }

    if (totals.grandTotal < 0) {
      setError('Grand total cannot be negative.');
      return;
    }

    const paymentAmounts = [form.advanceAmount, form.initialPayment, form.finalPayment, form.cashPaid];
    if (paymentAmounts.some((value) => toNumber(value) < 0)) {
      setError('Payment amounts cannot be negative.');
      return;
    }

    if (getPaymentOverage() > 0) {
      setError(`Payments exceed the purchase order total by ${currencyPrefix()}${getPaymentOverage().toFixed(2)}. Reduce the paid amount.`);
      return;
    }

    const rawPayload = {
      ...form,
      ...totals,
      shippingCharges: totals.shipping,
      paymentStatus: derivePaymentStatus(),
      items: sanitizedItems,
      advanceAmount: Number(form.advanceAmount) || undefined,
      creditAmount: Number(form.creditAmount) || undefined,
      initialPayment: Number(form.initialPayment) || undefined,
      finalPayment: Number(form.finalPayment) || undefined,
      cashPaid: Number(form.cashPaid) || undefined,
      advancePaymentDateTime: normalizeDateTime(form.advancePaymentDateTime) || undefined,
      initialPaymentDateTime: normalizeDateTime(form.initialPaymentDateTime) || undefined,
      finalPaymentDateTime: normalizeDateTime(form.finalPaymentDateTime) || undefined,
      cashPaymentDateTime: normalizeDateTime(form.cashPaymentDateTime) || undefined,
    };

    const payload = Object.fromEntries(
      Object.entries(rawPayload).filter(([, v]) => v !== undefined && v !== '')
    );

    try {
      await API.post('/purchase-orders', payload);
      setSuccess('Purchase Order Submitted!');
      setForm({ ...INITIAL_FORM, poDate: localDateKey(), items: [{ ...EMPTY_ITEM }] });
    } catch (err) {
      console.error('Backend error:', err);
      const msg = err.response?.data?.message;
      setError(msg ? `Failed to submit order: ${msg}` : 'Failed to submit order');
    }
  };

  // ─── Styles ────────────────────────────────────────────────────────────────





  // ─── Sub-renders ───────────────────────────────────────────────────────────


  const renderAdvancePaymentFields = () => (
    <>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Advance Amount" name="advanceAmount" value={form.advanceAmount} onChange={handleChange} type="number" fullWidth required inputProps={{ min: 0, step: 'any', sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }} />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Advance Payment Date & Time" name="advancePaymentDateTime" value={form.advancePaymentDateTime} onChange={handleChange} type="datetime-local" fullWidth InputLabelProps={{ shrink: true }} required />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Final Payment" name="finalPayment" value={form.finalPayment} onChange={handleChange} type="number" fullWidth inputProps={{ min: 0, step: 'any', sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }} />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Final Payment Date & Time" name="finalPaymentDateTime" value={form.finalPaymentDateTime} onChange={handleChange} type="datetime-local" fullWidth InputLabelProps={{ shrink: true }} />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Remaining Payment" value={getRemainingPayment().toFixed(2)} fullWidth InputProps={{ readOnly: true }} sx={remainingPaymentSx} />
      </Grid>
    </>
  );

  const renderPartialPaymentFields = () => (
    <>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Initial Payment" name="initialPayment" value={form.initialPayment} onChange={handleChange} type="number" fullWidth required inputProps={{ min: 0, step: 'any', sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }} />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Initial Payment Date & Time" name="initialPaymentDateTime" value={form.initialPaymentDateTime} onChange={handleChange} type="datetime-local" fullWidth required InputLabelProps={{ shrink: true }} />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Final Payment" name="finalPayment" value={form.finalPayment} onChange={handleChange} type="number" fullWidth inputProps={{ min: 0, step: 'any', sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }} />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Final Payment Date & Time" name="finalPaymentDateTime" value={form.finalPaymentDateTime} onChange={handleChange} type="datetime-local" fullWidth InputLabelProps={{ shrink: true }} />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <TextField label="Remaining Payment" value={getRemainingPayment().toFixed(2)} fullWidth InputProps={{ readOnly: true }} sx={remainingPaymentSx} />
      </Grid>
    </>
  );

  const totals = calculateTotals();
  const money = (value) => `${poPrefix(form)}${(Number(value) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const totalPieces = form.items.reduce((sum, item) => sum + (Number(item.quantityOrdered) || 0), 0);
  const paidSoFar = getTotalPaidAmount();
  const remaining = getRemainingPayment();
  const paymentStatus = derivePaymentStatus();
  const statusColor = paymentStatus === 'Paid' ? 'success' : paymentStatus === 'Partially Paid' ? 'warning' : 'default';
  const paymentTermsWithFields = ['Advance Payment', 'Partial Payment', 'Cash Payment'];

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <Fade in timeout={400}>
      <Box sx={{ width: '100%', pb: 4 }}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2, flexWrap: 'wrap', mb: 3 }}>
          <Box>
            <Button component={RouterLink} to="/admin/purchases-report" startIcon={<ArrowBackIcon />} size="small" sx={{ ml: -0.5, mb: 0.5 }}>Purchase orders</Button>
            <Typography variant="h5" sx={{ fontWeight: 800 }}>New purchase order</Typography>
            <Typography variant="body2" color="text.secondary">Order stock from a vendor and record what you pay them.</Typography>
          </Box>
          <Box sx={{ textAlign: 'right' }}>
            <Typography variant="caption" color="text.secondary">Grand total</Typography>
            <Typography sx={{ fontWeight: 900, fontSize: '1.6rem', lineHeight: 1.2 }}>{money(totals.grandTotal)}</Typography>
          </Box>
        </Box>

        {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <form onSubmit={handleSubmit}>
          <Grid container spacing={3} alignItems="flex-start">
            {/* Left: the order */}
            <Grid item xs={12} lg={8}>
              <Stack spacing={3}>
                <POSection number={1} title="Vendor" subtitle="Who you are buying from.">
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <FormControl fullWidth required>
                        <InputLabel>Vendor</InputLabel>
                        <Select name="vendorName" value={form.vendorName} label="Vendor" onChange={handleChange}>
                          {vendors.map((v) => {
                            const vendorName = getVendorName(v);
                            return <MenuItem key={v._id || vendorName} value={vendorName}>{vendorName}</MenuItem>;
                          })}
                        </Select>
                      </FormControl>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField label="Phone" name="vendorPhone" value={form.vendorPhone} onChange={handleChange} fullWidth />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField label="Email" name="vendorEmail" value={form.vendorEmail} onChange={handleChange} fullWidth />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField label="Vendor address" name="vendorAddress" value={form.vendorAddress} onChange={handleChange} fullWidth />
                    </Grid>
                  </Grid>
                  {!vendors.length && (
                    <Alert severity="info" sx={{ mt: 2 }} action={<Button color="inherit" size="small" component={RouterLink} to="/admin/vendors/add">Add vendor</Button>}>
                      You have no vendors yet. Add one first.
                    </Alert>
                  )}
                </POSection>

                <POSection
                  number={2}
                  title="Items"
                  subtitle={form.vendorName ? `${filteredProducts.length} product${filteredProducts.length === 1 ? '' : 's'} from ${form.vendorName} to choose from, or add a new product.` : 'Choose a vendor first to see their products.'}
                  action={<Button startIcon={<AddIcon />} onClick={addItem} variant="outlined" size="small" sx={{ textTransform: 'none', fontWeight: 700 }}>Add item</Button>}
                >
                  <Stack spacing={2}>
                    {form.items.map((item, idx) => {
                      const lineTotal = roundMoney((Number(item.unitPrice) || 0) + (Number(item.tax) || 0) - (Number(item.discount) || 0));
                      return (
                        <Box key={idx} sx={{ p: { xs: 1.5, md: 2 }, borderRadius: 2.5, border: 1, borderColor: 'divider', bgcolor: alpha(theme.palette.primary.main, darkMode ? 0.04 : 0.02) }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                              <Box sx={{ width: 26, height: 26, borderRadius: '50%', bgcolor: 'primary.main', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '0.8rem', flexShrink: 0 }}>{idx + 1}</Box>
                              <Typography sx={{ fontWeight: 700 }} noWrap>{item.itemName || `Item ${idx + 1}`}</Typography>
                              {item.itemCode && <Chip label={item.itemCode} size="small" variant="outlined" color="primary" />}
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{money(lineTotal)}</Typography>
                              <Tooltip title={form.items.length === 1 ? 'An order needs at least one item' : 'Remove item'}>
                                <span>
                                  <IconButton onClick={() => removeItem(idx)} color="error" size="small" disabled={form.items.length === 1} aria-label={`Remove item ${idx + 1}`}><DeleteIcon fontSize="small" /></IconButton>
                                </span>
                              </Tooltip>
                            </Box>
                          </Box>

                          <Grid container spacing={1.5}>
                            <Grid item xs={12} sm={4} md={3}>
                              <FormControl fullWidth size="small">
                                <InputLabel>Product</InputLabel>
                                <Select name="itemSource" value={item.itemSource || 'AdminProductList'} label="Product" onChange={(e) => handleItemSourceChange(idx, e.target.value)}>
                                  <MenuItem value="AdminProductList">Existing product</MenuItem>
                                  <MenuItem value="NewProduct">New product</MenuItem>
                                </Select>
                              </FormControl>
                            </Grid>
                            <Grid item xs={12} sm={8} md={4}>
                              {item.itemSource !== 'NewProduct' ? (
                                <FormControl fullWidth size="small" required>
                                  <InputLabel>SKU / product</InputLabel>
                                  <Select name="itemCode" value={item.itemCode} label="SKU / product" onChange={(e) => handleItemChange(idx, e)}>
                                    {filteredProducts.map((p) => <MenuItem key={p.SKU} value={p.SKU}>{p.SKU} — {p.name}</MenuItem>)}
                                  </Select>
                                </FormControl>
                              ) : item.itemCode ? (
                                <TextField label="SKU" name="itemCode" value={item.itemCode} fullWidth size="small" required
                                  InputProps={{ readOnly: true, endAdornment: <InputAdornment position="end"><Chip label="New" size="small" color="success" variant="outlined" /></InputAdornment> }} />
                              ) : (
                                <Button variant="outlined" fullWidth startIcon={<AddIcon />} onClick={() => { setAddProductTargetIdx(idx); setAddProductDialogOpen(true); }}
                                  sx={{ height: 40, borderStyle: 'dashed', textTransform: 'none', fontWeight: 700 }}>
                                  Fill in new product details
                                </Button>
                              )}
                            </Grid>
                            <Grid item xs={12} md={5}>
                              <TextField label="Item name" name="itemName" value={item.itemName} onChange={(e) => handleItemChange(idx, e)} fullWidth size="small" required />
                            </Grid>

                            <Grid item xs={4} sm={2}>
                              <TextField label="Cartons" name="cartonQuantity" value={item.cartonQuantity} onChange={(e) => handleItemChange(idx, e)} type="number" fullWidth size="small" inputProps={{ min: 0, sx: NUMBER_INPUT_SX }} />
                            </Grid>
                            <Grid item xs={4} sm={2}>
                              <TextField label="Per carton" name="piecesPerCarton" value={item.piecesPerCarton || ''} onChange={(e) => handleItemChange(idx, e)} type="number" fullWidth size="small" inputProps={{ min: 0, sx: NUMBER_INPUT_SX }} />
                            </Grid>
                            <Grid item xs={4} sm={2}>
                              <TextField label="Loose" name="losePieces" value={item.losePieces} onChange={(e) => handleItemChange(idx, e)} type="number" fullWidth size="small" inputProps={{ min: 0, sx: NUMBER_INPUT_SX }} />
                            </Grid>
                            <Grid item xs={6} sm={3} md={2}>
                              <TextField label="Total qty" value={item.quantityOrdered} fullWidth size="small" InputProps={{ readOnly: true }}
                                sx={{ '& .MuiOutlinedInput-root': { bgcolor: 'action.hover', fontWeight: 700 } }} />
                            </Grid>
                            <Grid item xs={6} sm={3} md={2}>
                              <FormControl fullWidth size="small">
                                <InputLabel>Unit</InputLabel>
                                <Select name="uom" value={item.uom} label="Unit" onChange={(e) => handleItemChange(idx, e)}>
                                  {DEFAULT_UOM.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
                                </Select>
                              </FormControl>
                            </Grid>
                            <Grid item xs={12} sm={4} md={2}>
                              <TextField label="Price per piece" name="perPiecePrice" value={item.perPiecePrice} onChange={(e) => handleItemChange(idx, e)} type="number" fullWidth size="small" required
                                InputProps={{ startAdornment: <InputAdornment position="start">{poPrefix(form).trim()}</InputAdornment> }} inputProps={{ min: 0, step: 'any', sx: NUMBER_INPUT_SX }} />
                            </Grid>

                            <Grid item xs={12} sm={4} md={3}>
                              <TextField label="Amount (qty × price)" name="unitPrice" value={item.unitPrice} fullWidth size="small" required InputProps={{ readOnly: true }}
                                sx={{ '& .MuiOutlinedInput-root': { bgcolor: 'action.hover' } }} />
                            </Grid>
                            <Grid item xs={6} sm={2} md={2}>
                              <TextField label="Tax" name="tax" value={item.tax} onChange={(e) => handleItemChange(idx, e)} type="number" fullWidth size="small" inputProps={{ min: 0, step: 'any', sx: NUMBER_INPUT_SX }} />
                            </Grid>
                            <Grid item xs={6} sm={2} md={2}>
                              <TextField label="Discount" name="discount" value={item.discount} onChange={(e) => handleItemChange(idx, e)} type="number" fullWidth size="small" inputProps={{ min: 0, step: 'any', sx: NUMBER_INPUT_SX }} />
                            </Grid>
                            <Grid item xs={12} md={5}>
                              <TextField label="Description (optional)" name="description" value={item.description} onChange={(e) => handleItemChange(idx, e)} fullWidth size="small" />
                            </Grid>
                          </Grid>
                        </Box>
                      );
                    })}
                    <Button startIcon={<AddIcon />} onClick={addItem} variant="outlined" fullWidth sx={{ py: 1.25, borderStyle: 'dashed', textTransform: 'none', fontWeight: 700 }}>
                      Add another item
                    </Button>
                  </Stack>
                </POSection>

                <POSection number={3} title="Ship to" subtitle="Where the vendor should deliver. Past contacts appear as you type.">
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={4}>
                      <Autocomplete
                        freeSolo
                        options={pastContacts}
                        getOptionLabel={(option) => (typeof option === 'string' ? option : option.shipToName)}
                        value={form.shipToName}
                        onChange={(event, newValue) => {
                          if (typeof newValue === 'object' && newValue !== null) {
                            setForm((prev) => ({ ...prev, shipToName: newValue.shipToName, shipToPhone: newValue.shipToPhone, shipToEmail: newValue.shipToEmail, shipToAddress: newValue.shipToAddress }));
                          } else {
                            setForm((prev) => ({ ...prev, shipToName: newValue || '' }));
                          }
                        }}
                        onInputChange={(event, newInputValue) => setForm((prev) => ({ ...prev, shipToName: newInputValue }))}
                        renderInput={(params) => <TextField {...params} label="Contact person" name="shipToName" fullWidth required />}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField label="Contact number" name="shipToPhone" value={form.shipToPhone} onChange={handleChange} fullWidth required />
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField label="Email" name="shipToEmail" type="email" value={form.shipToEmail} onChange={handleChange} fullWidth required />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField label="Shipping address" name="shipToAddress" value={form.shipToAddress} onChange={handleChange} fullWidth multiline minRows={2} required />
                    </Grid>
                  </Grid>
                </POSection>

                <POSection number={4} title="Payment & delivery" subtitle="How and when you pay the vendor.">
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6} md={3}>
                      <FormControl fullWidth>
                        <InputLabel>Payment terms</InputLabel>
                        <Select name="paymentTerms" value={form.paymentTerms} label="Payment terms" onChange={handleChange}>
                          {PO_PAYMENT_TERMS.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                        </Select>
                      </FormControl>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <FormControl fullWidth required>
                        <InputLabel>Payment method</InputLabel>
                        <Select name="paymentMethod" value={form.paymentMethod} label="Payment method" onChange={handleChange}>
                          <MenuItem value=""><em>Select payment method</em></MenuItem>
                          {PAYMENT_METHOD_OPTIONS.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                        </Select>
                      </FormControl>
                    </Grid>
                    {['Net 30', 'Net 60'].includes(form.paymentTerms) && (
                      <Grid item xs={12} sm={6} md={3}>
                        <TextField label="Due date" name="dueDate" value={form.dueDate} type="date" fullWidth InputLabelProps={{ shrink: true }} InputProps={{ readOnly: true }} />
                      </Grid>
                    )}
                    {form.paymentMethod === 'Bank Transfer' && (
                      <Grid item xs={12} sm={6} md={3}>
                        <TextField name="bankReceipt" label="Bank receipt (PNG/JPG/PDF)" type="file" inputProps={{ accept: '.png,.jpg,.jpeg,.pdf' }} onChange={handleFileChange} fullWidth InputLabelProps={{ shrink: true }} />
                      </Grid>
                    )}
                    {form.paymentMethod === 'Cheque' && (
                      <Grid item xs={12} sm={6} md={3}>
                        <TextField name="chequeReceipt" label="Cheque image (PNG/JPG/PDF)" type="file" inputProps={{ accept: '.png,.jpg,.jpeg,.pdf' }} onChange={handleFileChange} fullWidth InputLabelProps={{ shrink: true }} />
                      </Grid>
                    )}

                    {paymentTermsWithFields.includes(form.paymentTerms) && (
                      <Grid item xs={12}><Divider textAlign="left"><Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>PAYMENTS</Typography></Divider></Grid>
                    )}
                    {form.paymentTerms === 'Advance Payment' && renderAdvancePaymentFields()}
                    {form.paymentTerms === 'Partial Payment' && renderPartialPaymentFields()}
                    {form.paymentTerms === 'Cash Payment' && (
                      <>
                        <Grid item xs={12} sm={6} md={3}>
                          <TextField label="Cash paid" name="cashPaid" value={form.cashPaid} onChange={handleChange} type="number" fullWidth required
                            error={arePaymentsInsufficient()} helperText={arePaymentsInsufficient() ? 'Less than the order total' : ' '}
                            inputProps={{ min: 0, step: 'any', sx: NUMBER_INPUT_SX }} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                          <TextField label="Cash payment date & time" name="cashPaymentDateTime" value={form.cashPaymentDateTime} onChange={handleChange} type="datetime-local" fullWidth InputLabelProps={{ shrink: true }} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                          <TextField label="Remaining payment" value={getRemainingPayment().toFixed(2)} fullWidth InputProps={{ readOnly: true }} error={arePaymentsInsufficient()} sx={remainingPaymentSx} />
                        </Grid>
                      </>
                    )}
                    {getPaymentOverage() > 0 && paymentTermsWithFields.includes(form.paymentTerms) && (
                      <Grid item xs={12}>
                        <Alert severity="warning">Payments are {money(getPaymentOverage())} more than the order total.</Alert>
                      </Grid>
                    )}

                    <Grid item xs={12}><Divider textAlign="left"><Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>DELIVERY</Typography></Divider></Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <FormControl fullWidth>
                        <InputLabel>Delivery method</InputLabel>
                        <Select name="deliveryMethod" value={form.deliveryMethod} label="Delivery method" onChange={handleChange}>
                          {DEFAULT_DELIVERY_METHODS.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                        </Select>
                      </FormControl>
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField label="Expected delivery date" name="expectedDeliveryDate" value={form.expectedDeliveryDate} onChange={handleChange} type="date" fullWidth InputLabelProps={{ shrink: true }} />
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <TextField label="Delivery location / warehouse" name="deliveryLocation" value={form.deliveryLocation} onChange={handleChange} fullWidth />
                    </Grid>
                  </Grid>
                </POSection>

                <POSection number={5} title="Order details" subtitle="Reference number, dates and who prepared it.">
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField label="PO number" name="poNumber" value={form.poNumber} onChange={handleChange} fullWidth placeholder="Leave blank for automatic" InputLabelProps={{ shrink: true }} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField label="PO date" name="poDate" value={form.poDate} onChange={handleChange} type="date" fullWidth InputLabelProps={{ shrink: true }} required />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <FormControl fullWidth>
                        <InputLabel>Order status</InputLabel>
                        <Select name="orderStatus" value={form.orderStatus} label="Order status" onChange={handleChange}>
                          {DEFAULT_STATUS.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                        </Select>
                      </FormControl>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <FormControl fullWidth>
                        <InputLabel>Currency</InputLabel>
                        <Select name="currency" value={form.currency} label="Currency" onChange={handleChange}>
                          {DEFAULT_CURRENCY.map((c) => <MenuItem key={c} value={c}>{CURRENCY_LABELS[c] ? CURRENCY_LABELS[c]() : c}</MenuItem>)}
                        </Select>
                      </FormControl>
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <FormControl fullWidth>
                        <InputLabel>Purchase type</InputLabel>
                        <Select name="purchaseType" value={form.purchaseType} label="Purchase type" onChange={handleChange}>
                          {DEFAULT_PURCHASE_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                        </Select>
                      </FormControl>
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField label="Created by" name="createdBy" value={form.createdBy} onChange={handleChange} fullWidth />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField label="Approved by" name="approvedBy" value={form.approvedBy} onChange={handleChange} fullWidth />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField label="Reference / notes" name="reference" value={form.reference} onChange={handleChange} fullWidth multiline minRows={2} placeholder="Optional notes for this purchase order" />
                    </Grid>
                  </Grid>
                </POSection>
              </Stack>
            </Grid>

            {/* Right: order summary (stays in view on wide screens) */}
            <Grid item xs={12} lg={4} sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
              <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
                <Box sx={{ p: 2.5, color: '#fff', background: 'linear-gradient(135deg, #1565c0 0%, #1976d2 60%, #5e35b1 100%)' }}>
                  <Typography variant="caption" sx={{ opacity: 0.85 }}>Order total</Typography>
                  <Typography sx={{ fontWeight: 900, fontSize: '2rem', lineHeight: 1.15 }}>{money(totals.grandTotal)}</Typography>
                  <Typography variant="body2" sx={{ opacity: 0.85 }}>
                    {form.vendorName || 'No vendor selected'} · {form.items.length} item{form.items.length === 1 ? '' : 's'} · {totalPieces.toLocaleString()} pcs
                  </Typography>
                </Box>
                <Box sx={{ p: 2.5 }}>
                  {[
                    ['Subtotal', money(totals.subtotal)],
                    ['Tax', money(totals.taxTotal)],
                    ['Discount', totals.discountTotal ? `− ${money(totals.discountTotal)}` : money(0)],
                  ].map(([label, value]) => (
                    <Box key={label} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.75 }}>
                      <Typography variant="body2" color="text.secondary">{label}</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{value}</Typography>
                    </Box>
                  ))}
                  <TextField label="Shipping charges" name="shippingCharges" type="number" value={form.shippingCharges} onChange={handleChange} fullWidth size="small" sx={{ my: 1 }}
                    InputProps={{ startAdornment: <InputAdornment position="start">{poPrefix(form).trim()}</InputAdornment> }}
                    inputProps={{ min: 0, step: '0.01', sx: NUMBER_INPUT_SX }} />
                  <Divider sx={{ my: 1 }} />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                    <Typography sx={{ fontWeight: 800 }}>Grand total</Typography>
                    <Typography sx={{ fontWeight: 900 }}>{money(totals.grandTotal)}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                    <Typography variant="body2" color="text.secondary">Paid now</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: 'success.main' }}>{money(paidSoFar)}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                    <Typography variant="body2" color="text.secondary">Still to pay</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 800, color: remaining > 0 ? 'error.main' : 'text.primary' }}>{money(remaining)}</Typography>
                  </Box>
                  {totals.grandTotal > 0 && (
                    <LinearProgress variant="determinate" value={Math.min(100, (paidSoFar / totals.grandTotal) * 100)} color={paymentStatus === 'Paid' ? 'success' : 'primary'} sx={{ mt: 1, height: 6, borderRadius: 3 }} />
                  )}
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1.5 }}>
                    <Chip size="small" label={paymentStatus} color={statusColor} variant="outlined" />
                    <Chip size="small" label={getPOStatus()} variant="outlined" />
                    <Chip size="small" label={form.paymentTerms || 'No terms'} variant="outlined" />
                  </Box>
                  <Button type="submit" variant="contained" size="large" fullWidth startIcon={<ReceiptIcon />} sx={{ mt: 2.5, py: 1.4, fontWeight: 800, fontSize: '1rem', textTransform: 'none', borderRadius: 2.5 }}>
                    Create purchase order
                  </Button>
                  <Button variant="text" color="inherit" fullWidth onClick={() => window.history.back()} sx={{ mt: 1, textTransform: 'none' }}>
                    Cancel
                  </Button>
                </Box>
              </Paper>
            </Grid>
          </Grid>
        </form>

        {/* ── Add Product Dialog ── */}
        <AddProductDialog
          open={addProductDialogOpen}
          onClose={() => setAddProductDialogOpen(false)}
          onProductAdded={handleProductAdded}
          vendorName={form.vendorName}
          darkMode={darkMode}
        />
      </Box>
    </Fade>
  );
};

export default AdminPurchaseOrder;
