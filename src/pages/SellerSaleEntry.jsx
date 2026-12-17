import React, { useEffect, useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchProducts } from '../redux/productsSlice';
import API from '../api/api';
import { useDarkMode } from '../context/DarkModeContext';
import { hasStaffPermission } from '../utils/staffPermissions';
import {
  Alert, Box, Paper, Typography, TextField, Button, MenuItem, FormControl, InputLabel, Select, Divider, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, Autocomplete, Chip, Grid, InputAdornment, Tooltip, Checkbox, FormControlLabel, Radio, RadioGroup, useTheme, useMediaQuery, Stack
} from '@mui/material';
import { alpha } from '@mui/material/styles';

import EditIcon from '@mui/icons-material/Edit';
import PrintIcon from '@mui/icons-material/Print';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import EmailIcon from '@mui/icons-material/Email';
import DeleteIcon from '@mui/icons-material/Delete';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import ClearAllIcon from '@mui/icons-material/ClearAll';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import PaymentsIcon from '@mui/icons-material/Payments';
import ShieldIcon from '@mui/icons-material/Shield';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import PersonIcon from '@mui/icons-material/Person';
import SaveIcon from '@mui/icons-material/Save';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import { getBusinessDetails, currencyPrefix } from '../utils/businessProfile';
import { toNumber, roundMoney, moneyEquals, toQuantity } from '../utils/money';
import { generateInvoiceHTML, generateWarrantySlipHTML } from '../utils/invoiceUtils';
import { getNotificationTenantId, notificationSalesChannel, notificationStorageKey } from '../utils/tenantNotifications';

// Hides the browser spinner arrows on number inputs.
const noSpinnerSx = {
  '& input[type=number]': {
    MozAppearance: 'textfield',
    '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
      WebkitAppearance: 'none',
      margin: 0,
    },
  },
};

// Pieces in stock for a product (same rule the cart uses for its stock line).
const productStockPieces = (p) => {
  if (!p) return 0;
  const ppc = Number(p.piecesPerCarton) || 0;
  const derived = ((Number(p.cartonQuantity) || 0) * ppc) + (Number(p.losePieces) || 0);
  return Number(p.totalPieces) || derived;
};

const IconTile = ({ icon, tone = 'primary', size = 34 }) => (
  <Box
    sx={(theme) => ({
      width: size, height: size, flexShrink: 0, borderRadius: 2, display: 'grid', placeItems: 'center',
      color: theme.palette[tone].main,
      bgcolor: alpha(theme.palette[tone].main, theme.palette.mode === 'dark' ? 0.2 : 0.1),
    })}
  >
    {icon}
  </Box>
);

const SectionHeading = ({ icon, title, subtitle, sx }) => (
  <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1.75, minWidth: 0, ...sx }}>
    <IconTile icon={icon} />
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontWeight: 700, lineHeight: 1.3 }}>{title}</Typography>
      {subtitle && <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.35 }}>{subtitle}</Typography>}
    </Box>
  </Stack>
);

const SummaryRow = ({ label, value, tone, strong, muted }) => (
  <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={2}>
    <Typography variant="body2" sx={{ color: strong ? 'text.primary' : 'text.secondary', fontWeight: strong ? 700 : 400 }}>{label}</Typography>
    <Typography
      sx={{
        fontWeight: strong ? 800 : 600,
        fontSize: strong ? '1.1rem' : '0.95rem',
        fontFeatureSettings: '"tnum"',
        textAlign: 'right',
        wordBreak: 'break-word',
        color: tone ? `${tone}.main` : muted ? 'text.secondary' : 'text.primary',
      }}
    >
      {value}
    </Typography>
  </Stack>
);

const SellerSaleEntry = () => {
  const isAdmin = useSelector((state) => state.auth.role === 'admin');
  const isSeller = useSelector((state) => state.auth.role === 'staff');
  const storeUser = useSelector((state) => state.auth.user);
  const notificationTenantId = getNotificationTenantId(storeUser);
  const canCreateSale = hasStaffPermission(storeUser, 'sales', 'create');
  const canClaimWarranty = hasStaffPermission(storeUser, 'warrantyClaims', ['create', 'update']);
  const canProcessRefund = hasStaffPermission(storeUser, 'refunds', ['create', 'update']);
  const currentUserId = String(storeUser?._id || storeUser?.id || '');
  const canEditSale = (sale) => {
    if (isAdmin) return true;
    const saleOwnerId = String(sale?.sellerId?._id || sale?.sellerId?.id || sale?.sellerId || '');
    return isSeller && currentUserId !== '' && saleOwnerId === currentUserId && hasStaffPermission(storeUser, 'sales', 'update');
  };
  const canOpenSaleActions = (sale) => canEditSale(sale) || (
    isSeller && String(sale?.sellerId?._id || sale?.sellerId?.id || sale?.sellerId || '') === currentUserId &&
    (canProcessRefund || canClaimWarranty)
  );
  const theme = useTheme();
  const isTablet = useMediaQuery(theme.breakpoints.between('sm', 'md'));
  const [products, setProducts] = useState([]);
  const [items, setItems] = useState([
    { productId: '', productName: '', SKU: '', brand: '', quantity: 0, perPiecePrice: 0, discount: 0, subtotal: 0 }
  ]);

  const [customerName, setCustomerName] = useState('');
  const [customerContact, setCustomerContact] = useState('');
  const [customerEmail, setCustomerEmail] = useState(''); // New state for customer email
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cashierName, setCashierName] = useState('');
  const [recentSales, setRecentSales] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [cashiers, setCashiers] = useState([]);
  const [editSale, setEditSale] = useState(null);
  const [editForm, setEditForm] = useState({
    cashierName: '',
    customerName: '',
    customerContact: '',
    paymentMethod: 'Cash',
    paymentStatus: 'Unpaid',
    paidAmount: 0,
    customerEmail: '',
    dueDate: '',
    discountAmount: 0,
    paymentParts: [],
    items: []
  });
  const [editPaymentProofFile, setEditPaymentProofFile] = useState(null);
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState(null);
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [refundItems, setRefundItems] = useState([]);
  const [refundReason, setRefundReason] = useState('');
  const [refundMethod, setRefundMethod] = useState('');
  const [warrantyModalOpen, setWarrantyModalOpen] = useState(false);
  const [warrantyError, setWarrantyError] = useState('');
  const [warrantyItems, setWarrantyItems] = useState([]);
  const [warrantyReason, setWarrantyReason] = useState('');
  const [warrantyExpectedDate, setWarrantyExpectedDate] = useState('');
  const [warrantyFulfillmentMode, setWarrantyFulfillmentMode] = useState('wait-company');
  const [warrantyExternalShopName, setWarrantyExternalShopName] = useState('');
  const [warrantySlipHtml, setWarrantySlipHtml] = useState('');
  const [receivedAmount, setReceivedAmount] = useState(0);
  const [paymentParts, setPaymentParts] = useState([{ amount: '', date: new Date().toISOString().split('T')[0] }]);
  const [dueDate, setDueDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [paymentStatus, setPaymentStatus] = useState('Unpaid');
  const [paidAmount, setPaidAmount] = useState(0);
  const [changeAmount, setChangeAmount] = useState(0);
  const [paymentProofFile, setPaymentProofFile] = useState(null);
  const [paymentProofUrl, setPaymentProofUrl] = useState('');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printPreviewHtml, setPrintPreviewHtml] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const { darkMode } = useDarkMode();
  const previewRef = useRef(null);

  const dispatch = useDispatch();

  // Helper to notify other windows/tabs and in-page listeners about a sale
  const notifySale = (notif) => {
    if (!notif || !notificationTenantId) return;
    const historyKey = notificationStorageKey(notificationTenantId, 'sales', 'history');
    const latestKey = notificationStorageKey(notificationTenantId, 'sales', 'latest');
    const changedKey = notificationStorageKey(notificationTenantId, 'sales', 'changed');
    const tenantNotif = { ...notif, tenantId: notificationTenantId };
    try {
      // history
      try {
        const raw = localStorage.getItem(historyKey);
        const hist = raw ? JSON.parse(raw) : [];
        hist.unshift(notif);
        localStorage.setItem(historyKey, JSON.stringify(hist.slice(0, 50)));
      } catch (e) { try { localStorage.setItem(historyKey, JSON.stringify([tenantNotif])); } catch (e) { } }

      // latest pointer
      localStorage.setItem(latestKey, JSON.stringify(tenantNotif));

      // BroadcastChannel for same-origin quick delivery
      if (window.BroadcastChannel) {
        try { const ch = new BroadcastChannel(notificationSalesChannel(notificationTenantId)); ch.postMessage({ notif: tenantNotif }); ch.close(); } catch (e) { }
      }

      // Fire both a specialized event and the general change event
      try { window.dispatchEvent(new CustomEvent('sales:latest', { detail: tenantNotif })); } catch (e) { }
      try { window.dispatchEvent(new CustomEvent('sales:changed', { detail: { id: notif.id, tenantId: notificationTenantId } })); } catch (e) { }

      // storage flag for other tabs
      try { localStorage.setItem(changedKey, String(Date.now())); } catch (e) { }
    } catch (e) { }
  };

  // Load products from API
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const res = await API.get('/products', {  });
        setProducts(res.data);
      } catch (e) {
        setProducts([]);
      }
    };
    const fetchSales = async () => {
      try {
        const res = await API.get('/sales?limit=10', {  });
        setRecentSales(Array.isArray(res.data) ? (res.data.filter(s => (Number(s.totalQuantity) || Number(s.netAmount) || 0) > 0).slice(0, 10)) : []);
      } catch {
        setRecentSales([]);
      }
    };
    const fetchCustomers = async () => {
      try {
        // fetch recent sales (up to 200) and derive unique customers
        const res = await API.get('/sales?limit=200', {  });
        const sales = Array.isArray(res.data) ? res.data : [];
        const map = new Map();
        sales.forEach(s => {
          const name = (s.customerName || '').trim();
          if (!name) return;
          const key = name.toLowerCase();
          if (!map.has(key)) map.set(key, { name, contact: s.customerContact || '', email: s.customerEmail || '' });
        });
        setCustomers(Array.from(map.values()));
      } catch (e) {
        setCustomers([]);
      }
    };
    const fetchCashiers = async () => {
      try {
        // fetch recent sales (up to 200) and derive unique cashiers
        const res = await API.get('/sales?limit=200', {  });
        const sales = Array.isArray(res.data) ? res.data : [];
        const setC = new Set();
        sales.forEach(s => {
          const name = (s.cashierName || '').trim();
          if (name) setC.add(name);
        });
        setCashiers(Array.from(setC).sort());
      } catch (e) {
        setCashiers([]);
      }
    };
    fetchProducts();
    fetchSales();
    fetchCustomers();
    fetchCashiers();
    const onChanged = () => { fetchSales(); fetchCustomers(); fetchCashiers(); };
    window.addEventListener('sales:changed', onChanged);
    return () => window.removeEventListener('sales:changed', onChanged);
  }, []);

  // derive distinct brands for brand filter
  const brands = React.useMemo(() => {
    const setB = new Set();
    products.forEach(p => { if (p?.brand) setB.add(p.brand); });
    return Array.from(setB).sort();
  }, [products]);

  const sortedProductsByBrandFor = React.useCallback((brand, list) => {
    if (!brand) return list;
    const matches = [];
    const others = [];
    list.forEach(p => {
      if (p?.brand === brand) matches.push(p);
      else others.push(p);
    });
    return [...matches, ...others];
  }, []);

  // Handle item change (product, qty, price, disc)
  const findProductBySKU = (sku) => {
    if (!sku || !products.length) return null;
    const normalized = String(sku).trim().toLowerCase();
    return products.find(p => p?.SKU && String(p.SKU).trim().toLowerCase() === normalized);
  };

  const handleItemChange = (idx, name, value) => {
    const newItems = [...items];
    if (name === 'brand') {
      // selecting a brand for this line: clear product selection
      newItems[idx] = {
        ...newItems[idx],
        brand: value,
        productId: '',
        productName: '',
        SKU: '',
        perPiecePrice: 0,
        quantity: 0,
        discount: 0,
        subtotal: 0
      };
    } else if (name === 'productId') {
      const prod = products.find(p => p._id === value);
      if (!prod) {
        // If product not found (e.g., when cleared), reset to empty state
        newItems[idx] = {
          ...newItems[idx],
          productId: '',
          productName: '',
          SKU: '',
          perPiecePrice: 0,
          quantity: 0,
          discount: 0,
          subtotal: 0
        };
      } else {
        newItems[idx] = {
          ...newItems[idx],
          productId: prod._id,
          productName: prod.name,
          brand: prod.brand || newItems[idx].brand || '',
          SKU: prod.SKU,
          perPiecePrice: Number(prod.sellingPerPiece) || 0,
          quantity: 0,
          discount: 0,
          subtotal: 0
        };
      }
    } else if (name === 'SKU') {
      const enteredSKU = String(value || '').trim();
      const prod = findProductBySKU(enteredSKU);
      if (prod) {
        newItems[idx] = {
          ...newItems[idx],
          productId: prod._id,
          productName: prod.name,
          SKU: prod.SKU,
          brand: prod.brand || newItems[idx].brand || '',
          perPiecePrice: Number(prod.sellingPerPiece) || 0,
          quantity: Number(newItems[idx].quantity) || 1,
          discount: Number(newItems[idx].discount) || 0,
          subtotal: ((Number(prod.sellingPerPiece) || 0) * (Number(newItems[idx].quantity) || 1)) - (Number(newItems[idx].discount) || 0)
        };
      } else {
        newItems[idx] = {
          ...newItems[idx],
          SKU: enteredSKU
        };
      }
    } else {
      if (name === 'quantity') {
        // Prevent selling more than available stock in pieces
        const prod = products.find(p => p._id === newItems[idx].productId);
        const piecesPerCarton = prod ? (Number(prod.piecesPerCarton) || 0) : 0;
        const derivedTotal = prod ? ((Number(prod.cartonQuantity) || 0) * piecesPerCarton) + (Number(prod.losePieces) || 0) : 0;
        const availablePieces = prod ? (Number(prod.totalPieces) || derivedTotal) : 0;
        // Stock already used by other lines of the same product in this cart
        const usedElsewhere = newItems.reduce((sum, it, i) => (
          i !== idx && prod && it.productId === prod._id ? sum + toQuantity(it.quantity) : sum
        ), 0);
        const safeQty = Math.min(toQuantity(value), Math.max(0, availablePieces - usedElsewhere));
        newItems[idx][name] = safeQty;
      } else if (name === 'perPiecePrice') {
        newItems[idx][name] = Math.max(0, Number(value) || 0);
      } else {
        newItems[idx][name] = value;
      }
      const price = Number(newItems[idx].perPiecePrice) || 0;
      const qty = Number(newItems[idx].quantity) || 0;
      const disc = Number(newItems[idx].discount) || 0;
      newItems[idx].subtotal = roundMoney(price * qty - disc);
    }
    setItems(newItems);
  };

  const addItem = () => {
    setItems([...items, { productId: '', productName: '', SKU: '', brand: '', quantity: 0, perPiecePrice: 0, discount: 0, subtotal: 0 }]);
  };

  const removeItem = idx => {
    if (items.length === 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const totalAmount = roundMoney(items.reduce((sum, i) => sum + ((Number(i.perPiecePrice) * Number(i.quantity)) || 0), 0));
  const discountTotal = roundMoney(items.reduce((sum, i) => sum + (Number(i.discount) || 0), 0));
  const netAmount = Math.max(0, roundMoney(totalAmount - discountTotal - Math.max(0, toNumber(discountAmount))));
  const totalQuantity = items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);

  // Compute receivedAmount from paymentParts
  useEffect(() => {
    if (paymentStatus === 'Partial Paid') {
      const total = roundMoney(paymentParts.reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
      setReceivedAmount(total);
    }
  }, [paymentParts, paymentStatus]);

  useEffect(() => {
    const effectivePaid = paymentStatus === 'Partial Paid' ? (Number(receivedAmount) || 0) : (Number(paidAmount) || 0);
    setChangeAmount(Math.max(0, roundMoney(effectivePaid - netAmount)));
  }, [paidAmount, receivedAmount, paymentStatus, netAmount]);

  // Automatically update paymentStatus based on amounts entered
  useEffect(() => {
    if (netAmount <= 0) return;
    let newStatus = paymentStatus;
    const paidVal = paymentStatus === 'Partial Paid' ? (Number(receivedAmount) || 0) : (Number(paidAmount) || 0);

    if (paymentStatus === 'Partial Paid') {
      if (paidVal >= netAmount) {
        newStatus = 'Paid';
      }
    } else if (paymentStatus === 'Unpaid') {
      if (paidVal >= netAmount) {
        newStatus = 'Paid';
      }
    } else if (paymentStatus === 'Paid') {
      if (paidVal < netAmount) {
        // If method is Cash, revert to Unpaid. For other methods, use Partial Paid.
        newStatus = (paymentMethod === 'Cash' || paidVal <= 0) ? 'Unpaid' : 'Partial Paid';
      }
    }

    if (newStatus !== paymentStatus) {
      setPaymentStatus(newStatus);
      if (newStatus === 'Paid') {
        // ensure paidAmount represents the full
        if (paymentStatus === 'Partial Paid') {
          setPaidAmount(paidVal);
        }
      }
    }
  }, [paidAmount, receivedAmount, paymentStatus, netAmount, paymentMethod]);

  const uploadPaymentProof = async (fileToUpload = null) => {
    const file = fileToUpload || paymentProofFile;
    if (!file) return '';
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await API.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        withCredentials: true,
      });
      return res.data.url;
    } catch {
      return '';
    }
  };

  // Helper function to check if any items have discounts
  const hasDiscounts = (itemsArray) => {
    return itemsArray && itemsArray.length > 0 && itemsArray.some(i => Number(i.discount) > 0);
  };



  const saveSale = async () => {
    setError(''); setSuccess('');

    if (!items.length || items.some(item => !item.productId || Number(item.quantity) <= 0)) {
      setError('Select a product and enter a quantity greater than zero for every item.');
      return null;
    }
    if (items.some(item => !Number.isFinite(Number(item.perPiecePrice)) || Number(item.perPiecePrice) <= 0)) {
      setError('A valid selling price is required for every item. Check the product selling price or enter it manually.');
      return null;
    }
    const lineGross = items.map(item => Number(item.perPiecePrice) * Number(item.quantity));
    if (items.some((item, idx) => Number(item.discount || 0) < 0 || Number(item.discount || 0) > lineGross[idx])) {
      setError('An item discount cannot be greater than that item’s subtotal.');
      return null;
    }
    const subtotalAfterItemDiscounts = lineGross.reduce((sum, value, idx) => sum + value - Number(items[idx].discount || 0), 0);
    const invoiceDiscount = Number(discountAmount) || 0;
    if (!Number.isFinite(invoiceDiscount) || invoiceDiscount < 0 || invoiceDiscount > subtotalAfterItemDiscounts) {
      setError('Invoice discount cannot be greater than the subtotal after item discounts.');
      return null;
    }
    if (netAmount <= 0) {
      setError('Sale total must be greater than zero.');
      return null;
    }
    if (paymentParts.some(part => toNumber(part.amount) < 0)) {
      setError('Payment amounts cannot be negative.');
      return null;
    }
    // An Unpaid sale records no payment. If a smaller amount was typed for a
    // non-cash method, don't drop it silently: ask for Partial Paid instead.
    if (paymentStatus === 'Unpaid' && paymentMethod !== 'Cash') {
      const typed = roundMoney(paidAmount);
      if (typed > 0 && typed < netAmount && !moneyEquals(typed, netAmount)) {
        setError(`You entered ${currencyPrefix()}${typed.toLocaleString()} as paid, but the status is Unpaid, so it would not be recorded. Choose "Partial Paid" to record this part-payment, or clear the amount.`);
        return null;
      }
    }

    const amountReceived = roundMoney(paymentStatus === 'Partial Paid'
      ? paymentParts.reduce((sum, part) => sum + toNumber(part.amount), 0)
      : paymentStatus === 'Paid' ? toNumber(paidAmount) : 0);
    const coversNet = amountReceived > netAmount || moneyEquals(amountReceived, netAmount);
    if (!coversNet && (!customerName.trim() || !customerContact.trim())) {
      setError('Enter the customer name and contact number before saving an unpaid, credit, or partial-paid sale.');
      return null;
    }
    if (paymentStatus === 'Paid' && !coversNet) {
      setError('For a Paid sale, the received amount must cover the net sale total.');
      return null;
    }
    if (paymentStatus === 'Partial Paid' && (amountReceived <= 0 || coversNet)) {
      setError('Partial payment must be greater than zero and less than the net sale total.');
      return null;
    }

    // Validate Cash Amount if payment method is Cash: empty, or at least the net amount
    // (any excess is returned as change).
    if (paymentMethod === 'Cash' && paymentStatus !== 'Partial Paid') {
      const cashVal = roundMoney(paidAmount);
      if (cashVal !== 0 && cashVal < netAmount && !moneyEquals(cashVal, netAmount)) {
        const errMsg = `Cash Amount (${currencyPrefix()}${cashVal.toLocaleString()}) must be at least the Net Amount (${currencyPrefix()}${netAmount.toLocaleString()}), or be left empty.`;
        alert(errMsg);
        setError(errMsg);
        return null;
      }
    }

    setSubmitting(true);
    try {
      // If payment proof file is selected, upload it; otherwise use existing URL
      let proofUrl = '';
      if (paymentMethod !== 'Cash') {
        if (paymentProofFile) {
          proofUrl = await uploadPaymentProof();
        } else if (paymentProofUrl && !paymentProofUrl.startsWith('data:')) {
          // Use existing URL if it's not a data URL (preview)
          proofUrl = paymentProofUrl;
        }
      }
      const currentUser = storeUser;
      // Money applied to the sale never exceeds the net; any excess tendered is change.
      const amountTendered = paymentStatus === 'Partial Paid' || paymentStatus === 'Paid' ? amountReceived : 0;
      const effectivePaid = Math.min(amountTendered, netAmount);
      const saleChangeAmount = Math.max(0, roundMoney(amountTendered - netAmount));
      const adminEmail = getBusinessDetails().email; // tenant's own business email from Business Profile
      const res = await API.post('/sales', {
        items,
        sellerId: currentUser?._id || currentUser?.id,
        sellerName: currentUser?.username,
        cashierName,
        customerName,
        customerContact,
        customerEmail: customerEmail || '',
        emailFallbackToAdmin: !customerEmail,
        adminEmail: !customerEmail ? adminEmail : '',
        discountAmount: invoiceDiscount,
        paidAmount: effectivePaid,
        dueDate: dueDate || '',
        paymentMethod,
        paymentStatus,
        paymentProofUrl: proofUrl,
        cashAmount: paymentMethod === 'Cash' ? amountTendered : 0,
        changeAmount: saleChangeAmount,
        paymentParts: paymentStatus === 'Partial Paid' ? paymentParts.filter(p => Number(p.amount) > 0).map(p => ({ amount: roundMoney(p.amount), date: p.date })) : []
      }, {  });
      const saved = res.data;
      setSuccess('Sale recorded!');

      // Reset form immediately
      window.dispatchEvent(new CustomEvent('products:changed'));
      setItems([{ productId: '', productName: '', SKU: '', brand: '', quantity: 0, perPiecePrice: 0, discount: 0, subtotal: 0 }]);
      setCustomerName(''); setCustomerContact(''); setCustomerEmail(''); setCashierName('');
      setPaymentMethod('Cash'); setPaymentStatus('Unpaid'); setPaidAmount(0); setChangeAmount(0); setPaymentProofFile(null); setPaymentProofUrl('');
      setReceivedAmount(0); setDueDate(''); setDiscountAmount(0); setPaymentParts([{ amount: '', date: new Date().toISOString().split('T')[0] }]);

      // Run background operations without awaiting them
      // 1. Refresh products
      dispatch(fetchProducts()).catch(e => console.error('Failed to refresh products:', e));

      // 2. Notify other tabs and in-page listeners
      try {
        const notif = { id: saved._id, sellerName: storeUser?.username || '', cashierName: cashierName || storeUser?.username || '', invoiceNumber: saved._id?.substr(-6), createdAt: saved.createdAt || Date.now(), ts: Date.now(), type: 'created', totalItems: Number(totalQuantity) || 0 };
        try { notifySale(notif); } catch (e) { /* continue */ }
      } catch (e) { }

      // 3. Dispatch custom events
      window.dispatchEvent(new CustomEvent('sales:changed', { detail: { id: saved._id, tenantId: notificationTenantId } }));
      try { localStorage.setItem(notificationStorageKey(notificationTenantId, 'sales', 'changed'), String(Date.now())); } catch (e) { }

      // 4. Refresh recent sales in background (non-blocking)
      (async () => {
        try {
          const recentRes = await API.get('/sales?limit=10', {  });
          setRecentSales(Array.isArray(recentRes.data) ? recentRes.data.filter(s => (Number(s.totalQuantity) || Number(s.netAmount) || 0) > 0).slice(0, 10) : []);
        } catch (e) { console.error('Failed to refresh recent sales:', e); }
      })();

      return saved;
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to record sale');
      return null;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    const saved = await saveSale();
    if (saved) {
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    }
  };

  const handleSaveAndPrint = async () => {
    const saved = await saveSale();
    if (!saved) return;
    const invoice = saved;
    const printContent = generateInvoiceHTML(invoice, products);

    const w = window.open('', '_blank');
    if (!w || !w.document) {
      // Popup blocked — open in-app print preview
      setPrintPreviewHtml(printContent);

      setPrintPreviewOpen(true);
      // refresh the page after 5 seconds
      setTimeout(() => {
        window.location.reload();
      }, 5000);
      return;
    }
    // output generated HTML directly (it already includes its own styles)
    w.document.write(printContent);
    w.document.close();
    setTimeout(() => {
      w.print();
      // refresh the current page after 5 seconds
      setTimeout(() => {
        window.location.reload();
      }, 5000);
    }, 250);
  };

  const openEdit = sale => {
    if (!canOpenSaleActions(sale)) {
      setError('You do not have permission to manage this sale.');
      return;
    }
    setEditSale(sale);
    // normalize items and populate brand from current products list when possible
    const mappedItems = sale.items ? sale.items.map(item => {
      const prod = products.find(p => p._id === (item.productId || item._id)) || null;
      return {
        productId: item.productId || item._id || '',
        productName: item.productName || item.name || '',
        SKU: item.SKU || '',
        brand: prod?.brand || item.brand || '',
        quantity: Number(item.quantity) || 0,
        perPiecePrice: Number(item.perPiecePrice) || 0,
        discount: Number(item.discount) || 0,
        subtotal: Number(item.subtotal) || 0
      };
    }) : [];

    setEditForm({
      cashierName: sale.cashierName || '',
      customerName: sale.customerName || '',
      customerContact: sale.customerContact || '',
      customerEmail: sale.customerEmail || '',
      dueDate: sale.dueDate ? new Date(sale.dueDate).toISOString().split('T')[0] : '',
      paymentMethod: sale.paymentMethod || 'Cash',
      paymentStatus: sale.paymentStatus || 'Unpaid',
      paidAmount: sale.paidAmount ?? 0,
      discountAmount: sale.discountAmount ?? 0,
      paymentParts: Array.isArray(sale.paymentParts) && sale.paymentParts.length > 0
        ? sale.paymentParts.map(p => ({ amount: p.amount || '', date: p.date ? new Date(p.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0] }))
        : sale.paymentStatus === 'Partial Paid' ? [{ amount: sale.paidAmount ?? '', date: sale.createdAt ? new Date(sale.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0] }] : [],
      items: mappedItems
    });
    setEditPaymentProofFile(null);
  };


  // Pieces of a product already deducted from stock by the sale being edited. Editing can
  // reuse those pieces, so they are added back to current stock when capping quantities.
  const editOriginalQtyFor = (productId) => (editSale?.items || []).reduce((sum, it) => (
    productId && String(it.productId || it._id || '') === String(productId) ? sum + toQuantity(it.quantity) : sum
  ), 0);

  const handleEditItemChange = (idx, name, value) => {
    const newItems = [...editForm.items];
    if (name === 'brand') {
      newItems[idx] = {
        ...newItems[idx],
        brand: value,
        productId: '',
        productName: '',
        SKU: '',
        perPiecePrice: 0,
        quantity: 0,
        discount: 0,
        subtotal: 0
      };
    } else if (name === 'productId') {
      const prod = products.find(p => p._id === value);
      if (!prod) {
        newItems[idx] = {
          ...newItems[idx],
          productId: '',
          productName: '',
          SKU: '',
          perPiecePrice: 0,
          quantity: 0,
          discount: 0,
          subtotal: 0
        };
      } else {
        const isSameProduct = String(newItems[idx].productId || '') === String(prod._id);
        const existingPrice = Number(newItems[idx].perPiecePrice) || 0;
        const selectedPrice = isSameProduct && existingPrice > 0 ? existingPrice : (Number(prod.sellingPerPiece) || 0);
        newItems[idx] = {
          ...newItems[idx],
          productId: prod._id,
          productName: prod.name,
          brand: prod.brand || newItems[idx].brand || '',
          SKU: prod.SKU,
          perPiecePrice: selectedPrice,
          quantity: newItems[idx].quantity || 0,
          discount: newItems[idx].discount || 0,
          subtotal: selectedPrice * (newItems[idx].quantity || 0) - (newItems[idx].discount || 0)
        };
      }
    } else if (name === 'SKU') {
      const enteredSKU = String(value || '').trim();
      const prod = findProductBySKU(enteredSKU);
      if (prod) {
        const isSameProduct = String(newItems[idx].productId || '') === String(prod._id);
        const existingPrice = Number(newItems[idx].perPiecePrice) || 0;
        const selectedPrice = isSameProduct && existingPrice > 0 ? existingPrice : (Number(prod.sellingPerPiece) || 0);
        const selectedQty = Number(newItems[idx].quantity) || 1;
        newItems[idx] = {
          ...newItems[idx],
          productId: prod._id,
          productName: prod.name,
          SKU: prod.SKU,
          brand: prod.brand || newItems[idx].brand || '',
          perPiecePrice: selectedPrice,
          quantity: selectedQty,
          discount: Number(newItems[idx].discount) || 0,
          subtotal: (selectedPrice * selectedQty) - (Number(newItems[idx].discount) || 0)
        };
      } else {
        newItems[idx] = {
          ...newItems[idx],
          SKU: enteredSKU
        };
      }
    } else {
      if (name === 'quantity') {
        const prod = products.find(p => p._id === newItems[idx].productId);
        const piecesPerCarton = prod ? (Number(prod.piecesPerCarton) || 0) : 0;
        const derivedTotal = prod ? ((Number(prod.cartonQuantity) || 0) * piecesPerCarton) + (Number(prod.losePieces) || 0) : 0;
        const stockPieces = prod ? (Number(prod.totalPieces) || derivedTotal) : 0;
        const productId = newItems[idx].productId;
        const usedElsewhere = newItems.reduce((sum, it, i) => (
          i !== idx && productId && String(it.productId) === String(productId) ? sum + toQuantity(it.quantity) : sum
        ), 0);
        const availablePieces = Math.max(0, stockPieces + editOriginalQtyFor(productId) - usedElsewhere);
        const safeQty = Math.min(toQuantity(value), availablePieces);
        newItems[idx][name] = safeQty;
      } else if (name === 'perPiecePrice') {
        newItems[idx][name] = Math.max(0, Number(value) || 0);
      } else {
        newItems[idx][name] = value;
      }
      const price = Number(newItems[idx].perPiecePrice) || 0;
      const qty = Number(newItems[idx].quantity) || 0;
      const disc = Number(newItems[idx].discount) || 0;
      newItems[idx].subtotal = roundMoney(price * qty - disc);
    }
    setEditForm({ ...editForm, items: newItems });
  };

  const addEditItem = () => {
    setEditForm({
      ...editForm,
      items: [...editForm.items, { productId: '', productName: '', SKU: '', brand: '', quantity: 0, perPiecePrice: 0, discount: 0, subtotal: 0 }]
    });
  };

  const removeEditItem = idx => {
    if (editForm.items.length === 1) return;
    setEditForm({ ...editForm, items: editForm.items.filter((_, i) => i !== idx) });
  };

  const saveEdit = async ({ closeDialog = true } = {}) => {
    if (!editSale) return;
    setError(''); setSuccess('');
    try {
      // If new payment proof file is selected, upload it; otherwise keep existing URL
      let proofUrl = editSale.paymentProofUrl || '';
      if (editForm.paymentMethod !== 'Cash' && editPaymentProofFile) {
        proofUrl = await uploadPaymentProof(editPaymentProofFile);
      } else if (editForm.paymentMethod === 'Cash') {
        proofUrl = ''; // Clear proof URL if changing to Cash
      }
      const globalDiscount = toNumber(editForm.discountAmount);
      const editNetAmount = roundMoney(editForm.items.reduce((sum, i) => sum + ((Number(i.perPiecePrice) * Number(i.quantity)) - (Number(i.discount) || 0)), 0) - globalDiscount);

      if (!editForm.items.length || editForm.items.some(item => !item.productId || Number(item.quantity) <= 0 || Number(item.perPiecePrice) <= 0)) {
        setError('Every edited item needs a selected product, quantity, and selling price greater than zero.');
        return;
      }
      if (editForm.items.some(item => Number(item.discount || 0) < 0 || Number(item.discount || 0) > Number(item.perPiecePrice) * Number(item.quantity))) {
        setError('An item discount cannot be greater than that item’s subtotal.');
        return;
      }
      const editSubtotalAfterItemDiscounts = editForm.items.reduce((sum, item) => sum + (Number(item.perPiecePrice) * Number(item.quantity)) - (Number(item.discount) || 0), 0);
      if (globalDiscount < 0 || globalDiscount > editSubtotalAfterItemDiscounts || editNetAmount <= 0) {
        setError('Invoice discount cannot exceed the subtotal after item discounts, and the sale total must remain above zero.');
        return;
      }
      
      if ((editForm.paymentParts || []).some(part => toNumber(part.amount) < 0) || toNumber(editForm.paidAmount) < 0) {
        setError('Payment amounts cannot be negative.');
        return null;
      }
      const partialTotal = roundMoney((editForm.paymentParts || []).reduce((sum, part) => sum + toNumber(part.amount), 0));
      const amountTendered = editForm.paymentStatus === 'Partial Paid'
        ? partialTotal
        : ['Paid'].includes(editForm.paymentStatus) ? roundMoney(editForm.paidAmount) : 0;
      const coversNet = amountTendered > editNetAmount || moneyEquals(amountTendered, editNetAmount);
      let effectiveStatus = editForm.paymentStatus;
      if (effectiveStatus === 'Partial Paid') {
        if (amountTendered <= 0) { setError('Enter at least one payment amount for a partial-paid sale.'); return null; }
        if (coversNet) effectiveStatus = 'Paid';
      }
      if (effectiveStatus === 'Paid' && !coversNet) {
        setError('For a Paid sale, the total received must cover the net sale amount. Use Partial Paid if a balance remains.');
        return null;
      }
      // Money applied to the sale never exceeds the net; any excess tendered is change.
      const effectivePaid = Math.min(amountTendered, editNetAmount);
      const effectivePaymentParts = effectiveStatus === 'Unpaid' || effectiveStatus === 'Credit'
        ? []
        : (editForm.paymentParts || []).filter(part => Number(part.amount) > 0);
      const editChangeAmount = Math.max(0, roundMoney(amountTendered - editNetAmount));
      // Stock adjustments for edited items are handled on the server when updating the sale.

      const updateResponse = await API.put(`/sales/${editSale._id}`, {
        ...editForm,
        paymentStatus: effectiveStatus,
        paidAmount: effectivePaid,
        paymentParts: effectivePaymentParts,
        discountAmount: globalDiscount,
        netAmount: editNetAmount,
        cashAmount: editForm.paymentMethod === 'Cash' ? amountTendered : 0,
        changeAmount: editChangeAmount,
        paymentProofUrl: proofUrl,
        totalQuantity: editForm.items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0),
        edited: true
      }, {  });
      const updatedSale = updateResponse.data?.sale || updateResponse.data;
      if (closeDialog) setEditSale(null);
      setEditForm({ cashierName: '', customerName: '', customerContact: '', paymentMethod: 'Cash', paymentStatus: 'Unpaid', paidAmount: 0, discountAmount: 0, paymentParts: [], items: [] });
      setEditPaymentProofFile(null);
      // notify other windows and the admin header about the update
      try {
        const totalEdited = (editForm.items || []).reduce((s, i) => s + (Number(i.quantity) || 0), 0);
        const notif = { id: editSale._id, sellerName: editSale.sellerName || '', cashierName: editForm.cashierName || editSale.sellerName || '', invoiceNumber: editSale._id?.substr(-6), updated: true, ts: Date.now(), type: 'updated', totalItems: Number(totalEdited) || 0 };
        try { notifySale(notif); } catch (e) { /* continue */ }
      } catch (e) { }
      window.dispatchEvent(new CustomEvent('sales:changed', { detail: { id: editSale._id, tenantId: notificationTenantId } }));
      try { localStorage.setItem(notificationStorageKey(notificationTenantId, 'sales', 'changed'), String(Date.now())); } catch (e) { }
      dispatch(fetchProducts());
      setSuccess('Sale updated successfully!');
      // Refresh recent sales with proper filtering
      const res = await API.get('/sales?limit=10', {  });
      const refreshedSales = Array.isArray(res.data) ? res.data : [];
      setRecentSales(refreshedSales.filter(s => (Number(s.totalQuantity) || Number(s.netAmount) || 0) > 0).slice(0, 10));
      if (updatedSale?._id && !refreshedSales.some((sale) => sale._id === updatedSale._id)) {
        setRecentSales((current) => [updatedSale, ...current].slice(0, 10));
      }
      return updatedSale;
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to update sale');
      return null;
    }
  };

  // Live stock preview for first selected item
  const first = items[0];
  const selectedProduct = first?.productId ? products.find(p => p._id === first.productId) : null;
  const piecesPerCarton = selectedProduct ? (Number(selectedProduct.piecesPerCarton) || 0) : 0;
  const cartonQuantity = selectedProduct ? (Number(selectedProduct.cartonQuantity) || 0) : 0;
  const losePieces = selectedProduct ? (Number(selectedProduct.losePieces) || 0) : 0;
  const derivedTotalPieces = selectedProduct ? ((cartonQuantity * piecesPerCarton) + losePieces) : 0;
  const totalPieces = selectedProduct ? (Number(selectedProduct.totalPieces) || derivedTotalPieces) : 0;
  const qtyReq = Number(first?.quantity) || 0;
  const remainingPieces = Math.max(0, totalPieces - qtyReq);

  // Open edit from external link like /seller/sale-entry?edit=<saleId>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const editId = params.get('edit');
    if (!editId) return;
    if (!isAdmin && !isSeller) {
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }
    (async () => {
      try {
        const res = await API.get(`/sales/${editId}`, {  });
        if (res?.data && canOpenSaleActions(res.data)) {
          openEdit(res.data);
          // remove edit param from URL so it doesn't re-open on reload
          try { window.history.replaceState({}, document.title, window.location.pathname); } catch (e) { }
        }
      } catch (e) {
        setError(e.response?.data?.message || 'You can only edit your own sales.');
      }
    })();
  }, [isAdmin, isSeller, currentUserId, storeUser]);

  // auto-adjust payment status in edit form based on paidAmount and net value
  useEffect(() => {
    const editNetAmount = editForm.items.reduce((sum, i) => sum + ((Number(i.perPiecePrice) * Number(i.quantity)) - (Number(i.discount) || 0)), 0) - (Number(editForm.discountAmount) || 0);
    const partialTotal = (editForm.paymentParts || []).reduce((sum, part) => sum + (Number(part.amount) || 0), 0);
    const paidVal = editForm.paymentStatus === 'Partial Paid' ? partialTotal : Number(editForm.paidAmount || 0);
    let newStatus = editForm.paymentStatus;

    if (editNetAmount > 0) {
      if (editForm.paymentStatus === 'Partial Paid') {
        if (paidVal >= editNetAmount) newStatus = 'Paid';
      } else if (editForm.paymentStatus === 'Unpaid') {
        if (paidVal >= editNetAmount) newStatus = 'Paid';
        else if (paidVal > 0) newStatus = 'Partial Paid';
      } else if (editForm.paymentStatus === 'Paid') {
        if (paidVal < editNetAmount) {
          newStatus = paidVal > 0 ? 'Partial Paid' : 'Unpaid';
        }
      }
    }

    if (newStatus !== editForm.paymentStatus) {
      setEditForm(prev => {
        let parts = prev.paymentParts || [];
        if (newStatus === 'Partial Paid' && parts.length === 0) {
          const priorPaid = Number(prev.paidAmount) || 0;
          parts = [{ amount: priorPaid > 0 ? String(priorPaid) : '', date: new Date().toISOString().split('T')[0] }];
        }
        return { ...prev, paymentStatus: newStatus, paymentParts: parts };
      });
    }
  }, [editForm.paidAmount, editForm.paymentParts, editForm.items, editForm.paymentStatus, editForm.discountAmount]);
  const handleResendEmail = async (sale) => {
    try {
      // Check if customer email exists, if not use admin email
      const customerEmail = sale.customerEmail || sale.customer?.email || '';
      const adminEmail = getBusinessDetails().email; // tenant's own business email from Business Profile

      // Send admin email as fallback if customer email is empty
      const emailPayload = customerEmail ? {} : {
        fallbackToAdmin: true,
        adminEmail: adminEmail,
        reason: 'Customer email not provided'
      };

      const emailRes = await API.post(`/sales/${sale._id}/resend-email`, emailPayload, {
        timeout: 90000 // 90 seconds timeout for email operations
      });
      const returnedSale = emailRes.data.sale || {};
      const paid = returnedSale.paymentMethod === 'Cash' ? (returnedSale.cashAmount || 0) : (returnedSale.paidAmount || 0);
      const change = returnedSale.changeAmount || 0;

      // Show appropriate success message based on who received the email
      const emailRecipient = customerEmail ? 'customer' : 'admin';
      setSuccess(`Email resent successfully to ${emailRecipient} (Paid: ${currencyPrefix()}${paid.toLocaleString()}, Change: ${currencyPrefix()}${change.toLocaleString()})${!customerEmail ? ' - Admin email used as fallback' : ''}`);
      // refresh recent sales
      const res = await API.get('/sales?limit=10', {  });
      setRecentSales(Array.isArray(res.data) ? res.data.slice(0, 10) : []);
    } catch (e) {
      if (e.code === 'ECONNABORTED') {
        setError('Email operation timed out. Please try again.');
      } else {
        const errorMessage = e.response?.data?.error || e.message || 'Failed to resend email';
        console.error('Email resend error:', errorMessage);
        setError(`Failed to resend email: ${errorMessage}`);
      }
    }
  };

  const money = (value) => `${currencyPrefix()}${(Number(value) || 0).toLocaleString()}`;
  const filledLines = items.filter(i => i.productId).length;
  // Display only: mirrors how saveSale() works out the amount received for the current status.
  const summaryReceived = roundMoney(paymentStatus === 'Partial Paid'
    ? paymentParts.reduce((sum, part) => sum + toNumber(part.amount), 0)
    : paymentStatus === 'Paid' ? toNumber(paidAmount) : 0);
  const summaryDue = Math.max(0, roundMoney(netAmount - Math.min(summaryReceived, netAmount)));
  const paymentStatusColor = { Paid: 'success', 'Partial Paid': 'warning', Unpaid: 'error', Credit: 'info' }[paymentStatus] || 'default';
  const emptyLine = { productId: '', productName: '', SKU: '', brand: '', quantity: 0, perPiecePrice: 0, discount: 0, subtotal: 0 };

  const printRecentSale = (e, s) => {
    e.stopPropagation();
    const printContent = generateInvoiceHTML(s, products);
    const w = window.open('', '_blank');
    if (!w || !w.document) {
      setError('Popup blocked. Please allow popups for this site to print the invoice.');
      return;
    }
    w.document.write(printContent);
    w.document.close();
    setTimeout(() => w.print(), 250);
  };

  return (
    <Box sx={{ width: '100%', px: { xs: 0.5, sm: 1, md: 2 }, py: { xs: 1, md: 2 }, mb: 4 }}>
      {/* Header */}
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={2} sx={{ mb: 2.5 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
          <IconTile icon={<PointOfSaleIcon />} tone="primary" size={48} />
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.2 }}>Point of sale</Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.25 }}>Stock updates instantly after saving. Recent sales show below.</Typography>
          </Box>
        </Stack>
        <Paper
          variant="outlined"
          sx={{
            display: { xs: 'flex', lg: 'none' }, alignItems: 'center', justifyContent: 'space-between', gap: 2,
            px: 2, py: 1.25, borderRadius: 3, flexShrink: 0,
            bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.16 : 0.06),
            borderColor: alpha(theme.palette.primary.main, 0.3),
          }}
        >
          <Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', display: 'block' }}>Total amount</Typography>
            <Typography sx={{ fontWeight: 800, fontSize: '1.4rem', color: 'primary.main', fontFeatureSettings: '"tnum"', lineHeight: 1.2 }}>{money(netAmount)}</Typography>
          </Box>
          <Chip size="small" label={`${totalQuantity} pcs`} />
        </Paper>
      </Stack>

      {error && (
        <Alert severity="error" variant="outlined" onClose={() => setError('')} sx={{ mb: 2, borderRadius: 2, fontWeight: 500 }}>{error}</Alert>
      )}
      {success && (
        <Alert severity="success" variant="outlined" onClose={() => setSuccess('')} sx={{ mb: 2, borderRadius: 2, fontWeight: 500 }}>{success}</Alert>
      )}

      <form onSubmit={handleSubmit}>
        <Grid container spacing={{ xs: 1.5, md: 2 }}>
          {/* LEFT COLUMN - customer, product search and cart */}
          <Grid item xs={12} lg={8} sx={{ minWidth: 0 }}>
            <Stack spacing={{ xs: 1.5, md: 2 }}>
              {/* Customer */}
              <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 3 }}>
                <SectionHeading icon={<PersonIcon fontSize="small" />} title="Customer" subtitle="Name and contact are needed for unpaid, credit or partial-paid sales." />
                <Grid container spacing={1.5}>
                  <Grid item xs={12} sm={6} md={3}>
                    <Autocomplete
                      freeSolo
                      options={cashiers}
                      value={cashierName || ''}
                      onChange={(_, val) => setCashierName(val || '')}
                      onInputChange={(_, val) => setCashierName(val || '')}
                      renderInput={(params) => <TextField {...params} label="Cashier Name" fullWidth required size="small" />}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <Autocomplete
                      freeSolo
                      options={customers.map(c => c.name)}
                      value={customerName || ''}
                      onChange={(_, val) => {
                        const name = val || '';
                        setCustomerName(name);
                        if (!name) {
                          setCustomerContact(''); setCustomerEmail('');
                          return;
                        }
                        const found = customers.find(c => c.name.toLowerCase() === name.toLowerCase());
                        if (found) {
                          setCustomerContact(found.contact || '');
                          setCustomerEmail(found.email || '');
                        }
                      }}
                      onInputChange={(_, val, reason) => {
                        setCustomerName(val || '');
                        if (!val) { setCustomerContact(''); setCustomerEmail(''); return; }
                        const found = customers.find(c => c.name.toLowerCase() === val.toLowerCase());
                        if (found) { setCustomerContact(found.contact || ''); setCustomerEmail(found.email || ''); }
                      }}
                      renderInput={(params) => <TextField {...params} label="Customer Name" placeholder="Walk-in customer" fullWidth size="small" />}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <TextField
                      label="Customer Contact"
                      value={customerContact ?? ''}
                      onChange={e => setCustomerContact(e.target.value)}
                      fullWidth
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <TextField
                      label="Customer Email"
                      type="email"
                      value={customerEmail ?? ''}
                      onChange={e => setCustomerEmail(e.target.value)}
                      fullWidth
                      size="small"
                    />
                  </Grid>
                </Grid>
              </Paper>

              {/* Cart */}
              <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 3 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1} sx={{ mb: 1.5 }}>
                  <SectionHeading
                    icon={<ShoppingCartIcon fontSize="small" />}
                    title="Sale items"
                    subtitle={filledLines ? `${filledLines} product${filledLines === 1 ? '' : 's'} · ${totalQuantity} pcs` : 'Search, scan or pick products below.'}
                    sx={{ mb: 0 }}
                  />
                  <Tooltip title="Clear Cart">
                    <span>
                      <IconButton size="small" onClick={() => setItems([{ ...emptyLine }])} disabled={items.length <= 1} sx={{ border: 1, borderColor: 'divider' }} aria-label="Clear cart">
                        <ClearAllIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                </Stack>

                {/* Quick product search */}
                <Autocomplete
                  options={products}
                  getOptionLabel={(option) => option?.name ? `${option.name} (${option.SKU})` : ''}
                  onChange={(_, val) => {
                    if (val) {
                      const emptyIdx = items.findIndex(i => !i.productId);
                      if (emptyIdx !== -1) {
                        handleItemChange(emptyIdx, 'productId', val._id);
                      } else {
                        // Every line already has a product: add a new line with this
                        // product in one update (same fields as choosing it in a line).
                        setItems(prev => [...prev, {
                          ...emptyLine,
                          productId: val._id,
                          productName: val.name,
                          brand: val.brand || '',
                          SKU: val.SKU,
                          perPiecePrice: Number(val.sellingPerPiece) || 0,
                        }]);
                      }
                    }
                  }}
                  noOptionsText={products.length ? 'No matching products' : 'No products found'}
                  renderOption={(props, option) => {
                    const { key, ...optionProps } = props;
                    const stock = productStockPieces(option);
                    const tone = stock === 0 ? 'error' : stock <= 10 ? 'warning' : 'success';
                    return (
                      <Box component="li" key={key || option._id} {...optionProps} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{option.name}</Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap>
                            {option.SKU}{option.brand ? ` · ${option.brand}` : ''} · {money(option.sellingPerPiece)}
                          </Typography>
                        </Box>
                        <Chip size="small" variant="outlined" color={tone} label={stock === 0 ? 'Out of stock' : `${stock} pcs`} sx={{ flexShrink: 0 }} />
                      </Box>
                    );
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      placeholder="Quick search — type product name or scan barcode..."
                      fullWidth
                      InputProps={{
                        ...params.InputProps,
                        startAdornment: (
                          <>
                            <InputAdornment position="start"><SearchIcon sx={{ color: 'text.secondary' }} /></InputAdornment>
                            {params.InputProps.startAdornment}
                          </>
                        ),
                      }}
                    />
                  )}
                  sx={{ mb: 2 }}
                />

                <Stack spacing={1.5}>
                  {items.map((item, idx) => {
                    const prod = item.productId ? products.find(p => p._id === item.productId) : null;
                    const ppc = prod ? (Number(prod.piecesPerCarton) || 0) : 0;
                    const derived = prod ? ((Number(prod.cartonQuantity) || 0) * ppc) + (Number(prod.losePieces) || 0) : 0;
                    const totalPcs = prod ? (Number(prod.totalPieces) || derived) : 0;
                    const qty = Number(item.quantity) || 0;
                    const remaining = Math.max(0, totalPcs - qty);
                    const itemSubtotal = (Number(item.perPiecePrice) * Number(item.quantity)) - Number(item.discount || 0);
                    const rawWarranty = prod ? prod.warrantyMonths : null;
                    const warrantyMonths = rawWarranty == null ? 0 : Number(rawWarranty);
                    let warrantyExpiry = null;
                    if (warrantyMonths > 0) {
                      const d = new Date();
                      d.setMonth(d.getMonth() + warrantyMonths);
                      warrantyExpiry = d;
                    }
                    const stockTone = totalPcs === 0 ? 'error' : totalPcs <= 10 ? 'warning' : 'success';
                    const suggested = prod ? (Number(prod.sellingPerPiece) || 0) : 0;
                    const priceVal = Number(item.perPiecePrice) || 0;
                    const isBelow = prod && priceVal > 0 && suggested > 0 && priceVal < suggested;
                    return (
                      <Paper
                        key={idx}
                        variant="outlined"
                        sx={{
                          p: { xs: 1.25, sm: 1.5 },
                          borderRadius: 2.5,
                          borderLeft: 4,
                          borderLeftColor: prod ? `${stockTone}.main` : 'divider',
                          transition: 'border-color .2s, box-shadow .2s',
                          '&:focus-within': { boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.12)}` },
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.25, minWidth: 0 }}>
                          <Box sx={{ width: 26, height: 26, flexShrink: 0, borderRadius: 1.5, display: 'grid', placeItems: 'center', fontSize: '0.8rem', fontWeight: 800, color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.12) }}>
                            {idx + 1}
                          </Box>
                          <Box sx={{ minWidth: 0, flex: 1 }}>
                            <Typography noWrap sx={{ fontWeight: 700, color: prod ? 'text.primary' : 'text.secondary', lineHeight: 1.3 }}>
                              {prod ? prod.name : 'Choose a product'}
                            </Typography>
                            {prod && (
                              <Typography variant="caption" noWrap component="div" sx={{ color: 'text.secondary' }}>
                                {prod.SKU}{prod.brand ? ` · ${prod.brand}` : ''}
                              </Typography>
                            )}
                          </Box>
                          {prod && warrantyMonths > 0 && warrantyExpiry && (
                            <Chip icon={<ShieldIcon sx={{ fontSize: 14 }} />} label={warrantyMonths >= 12 ? `${(warrantyMonths / 12).toFixed(1).replace(/\.0$/, '')}Y` : `${warrantyMonths}M`} size="small" color="success" variant="outlined" sx={{ height: 22, fontSize: '0.7rem', flexShrink: 0, display: { xs: 'none', sm: 'inline-flex' } }} />
                          )}
                          {itemSubtotal > 0 && (
                            <Typography sx={{ fontWeight: 800, fontFeatureSettings: '"tnum"', whiteSpace: 'nowrap', flexShrink: 0 }}>
                              {currencyPrefix()}{itemSubtotal.toLocaleString()}
                            </Typography>
                          )}
                          <Tooltip title="Remove line">
                            <span>
                              <IconButton size="small" color="error" onClick={() => removeItem(idx)} disabled={items.length === 1} aria-label={`Remove line ${idx + 1}`}>
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Stack>

                        <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(6, minmax(0, 1fr))', sm: 'repeat(24, minmax(0, 1fr))' } }}>
                          <Box sx={{ gridColumn: { xs: 'span 3', sm: 'span 6', xl: 'span 4' } }}>
                            <Tooltip title="Enter SKU or scan barcode to auto-populate product" arrow>
                              <TextField
                                label="SKU / Barcode"
                                value={item.SKU || ''}
                                onChange={e => handleItemChange(idx, 'SKU', e.target.value)}
                                onBlur={e => handleItemChange(idx, 'SKU', e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleItemChange(idx, 'SKU', e.target.value);
                                  }
                                }}
                                fullWidth
                                size="small"
                              />
                            </Tooltip>
                          </Box>
                          <Box sx={{ gridColumn: { xs: 'span 3', sm: 'span 6', xl: 'span 3' } }}>
                            <FormControl fullWidth size="small">
                              <InputLabel>Brand</InputLabel>
                              <Select
                                value={item.brand || ''}
                                label="Brand"
                                onChange={e => handleItemChange(idx, 'brand', e.target.value)}
                              >
                                <MenuItem value="">All Brands</MenuItem>
                                {brands.map(b => <MenuItem key={b} value={b}>{b}</MenuItem>)}
                              </Select>
                            </FormControl>
                          </Box>
                          <Box sx={{ gridColumn: { xs: 'span 6', sm: 'span 12', xl: 'span 7' } }}>
                            <Autocomplete
                              options={sortedProductsByBrandFor(item.brand, products)}
                              getOptionLabel={(option) => option?.name ? `${option.name} (${option.SKU})` : ''}
                              value={products.find(p => p._id === item.productId) || null}
                              onChange={(_, val) => handleItemChange(idx, 'productId', val?._id || '')}
                              renderInput={(params) => <TextField {...params} label="Search Product" placeholder="Type name or SKU" fullWidth size="small" />}
                              fullWidth
                            />
                          </Box>
                          <Box sx={{ gridColumn: { xs: 'span 2', sm: 'span 8', xl: 'span 3' } }}>
                            <TextField
                              label="Quantity"
                              type="number"
                              value={item.quantity || ''}
                              onChange={e =>
                                handleItemChange(
                                  idx,
                                  'quantity',
                                  Math.max(0, Number(e.target.value))
                                )
                              }
                              onWheel={(e) => e.target.blur()}
                              fullWidth
                              required
                              size="small"
                              sx={noSpinnerSx}
                            />
                          </Box>
                          <Box sx={{ gridColumn: { xs: 'span 2', sm: 'span 8', xl: 'span 4' } }}>
                            <TextField
                              label="Price per Piece"
                              type="number"
                              value={item.perPiecePrice || ''}
                              onChange={e =>
                                handleItemChange(idx, 'perPiecePrice', e.target.value)
                              }
                              onWheel={(e) => e.target.blur()}
                              fullWidth
                              required
                              size="small"
                              error={isBelow}
                              helperText={
                                isBelow ? `Below suggested selling price ${currencyPrefix()}${suggested}` : ''
                              }
                              InputProps={{
                                inputProps: {
                                  onWheel: (e) => e.target.blur(),
                                  min: 0,
                                },
                                endAdornment: isBelow ? (
                                  <InputAdornment position="end">
                                    <Tooltip
                                      title={`Below suggested selling price ${currencyPrefix()}${suggested}`}
                                      arrow
                                    >
                                      <WarningAmberIcon color="error" fontSize="small" />
                                    </Tooltip>
                                  </InputAdornment>
                                ) : null,
                              }}
                              sx={noSpinnerSx}
                            />
                          </Box>
                          <Box sx={{ gridColumn: { xs: 'span 2', sm: 'span 8', xl: 'span 3' } }}>
                            <TextField
                              label="Discount"
                              type="number"
                              value={item.discount || ''}
                              onChange={e =>
                                handleItemChange(
                                  idx,
                                  'discount',
                                  Math.max(0, Number(e.target.value))
                                )
                              }
                              fullWidth
                              size="small"
                              InputProps={{
                                inputProps: {
                                  onWheel: (e) => e.target.blur(),
                                  min: 0,
                                },
                              }}
                              sx={noSpinnerSx}
                            />
                          </Box>
                        </Box>

                        {prod && (
                          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 1.25 }}>
                            <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'text.secondary', minWidth: 0 }}>
                              <Inventory2Icon sx={{ fontSize: 16, color: `${stockTone}.main` }} />
                              Stock: <Box component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>{totalPcs} pcs</Box>
                              (Cartons: {ppc > 0 ? Math.floor(totalPcs / ppc) : 0}, Loose: {ppc > 0 ? (totalPcs % ppc) : totalPcs})
                            </Typography>
                            {qty > 0 && (
                              <Chip size="small" variant="outlined" color={remaining === 0 ? 'warning' : 'default'} label={`After Sale: ${remaining} pcs`} sx={{ height: 22 }} />
                            )}
                            {warrantyMonths > 0 && warrantyExpiry && (
                              <Typography variant="body2" sx={{ color: 'success.main', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <ShieldIcon sx={{ fontSize: 16 }} /> Warranty: {warrantyMonths >= 12 ? `${(warrantyMonths / 12).toFixed(1).replace(/\.0$/, '')} Year(s)` : `${warrantyMonths} Month(s)`} (until {warrantyExpiry.toLocaleDateString()})
                              </Typography>
                            )}
                          </Stack>
                        )}
                      </Paper>
                    );
                  })}
                </Stack>

                <Button
                  variant="outlined"
                  onClick={addItem}
                  startIcon={<AddIcon />}
                  sx={{ mt: 1.5, width: '100%', py: 1.25, borderRadius: 2.5, borderStyle: 'dashed', '&:hover': { borderStyle: 'dashed' } }}
                  color="primary"
                >
                  Add Product
                </Button>
              </Paper>
            </Stack>
          </Grid>

          {/* RIGHT COLUMN - order summary and payment */}
          <Grid item xs={12} lg={4} sx={{ minWidth: 0 }}>
            <Paper
              variant="outlined"
              sx={{
                borderRadius: 3,
                overflow: 'hidden',
                position: { lg: 'sticky' },
                top: { lg: 80 },
                maxHeight: { lg: 'calc(100vh - 210px)' },
                minHeight: { lg: 420 },
                overflowY: { lg: 'auto' },
              }}
            >
              {/* Amount payable */}
              <Box sx={{ p: { xs: 1.75, sm: 2.25 }, bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.16 : 0.06), borderBottom: 1, borderColor: 'divider' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase' }}>Net amount</Typography>
                    <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.75rem', sm: '2.1rem' }, lineHeight: 1.15, color: 'primary.main', fontFeatureSettings: '"tnum"', wordBreak: 'break-word' }}>
                      {money(netAmount)}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {totalQuantity} pcs · {filledLines} line{filledLines === 1 ? '' : 's'}
                    </Typography>
                  </Box>
                  <Chip size="small" color={paymentStatusColor} label={paymentStatus} sx={{ fontWeight: 700 }} />
                </Stack>
              </Box>

              {/* Totals */}
              <Box sx={{ p: { xs: 1.75, sm: 2.25 } }}>
                <SectionHeading icon={<PointOfSaleIcon fontSize="small" />} title="Order summary" />
                <Stack spacing={0.75}>
                  <SummaryRow label="Total Items" value={totalQuantity} />
                  <SummaryRow label="Subtotal" value={money(totalAmount)} />
                  <SummaryRow label="Item discounts" value={money(discountTotal)} muted />
                  <Box sx={{ pt: 0.75 }}>
                    <TextField
                      label="Discount Amount"
                      helperText="Discount on the whole invoice"
                      type="number"
                      value={discountAmount || ''}
                      onChange={(e) => setDiscountAmount(Number(e.target.value) < 0 ? '' : e.target.value)}
                      fullWidth
                      size="small"
                      InputProps={{
                        startAdornment: <InputAdornment position="start"><LocalOfferIcon sx={{ fontSize: 16 }} /></InputAdornment>,
                        inputProps: {
                          onWheel: (e) => e.target.blur(),
                          min: 0,
                        },
                      }}
                      sx={noSpinnerSx}
                    />
                  </Box>
                  <SummaryRow label="Total Discount" value={`${currencyPrefix()}${(discountTotal + Number(discountAmount || 0)).toLocaleString()}`} tone="warning" />
                  <Divider sx={{ my: 0.5 }} />
                  <SummaryRow label="Net Amount" value={money(netAmount)} strong />
                </Stack>
              </Box>

              <Divider />

              {/* Payment */}
              <Box sx={{ p: { xs: 1.75, sm: 2.25 } }}>
                <SectionHeading icon={<PaymentsIcon fontSize="small" />} title="Payment" />
                <Grid container spacing={1.5}>
                  <Grid item xs={12} sm={6} lg={6}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Payment Method</InputLabel>
                      <Select
                        value={paymentMethod}
                        onChange={e => setPaymentMethod(e.target.value)}
                        label="Payment Method"
                      >
                        <MenuItem value="Cash">Cash</MenuItem>
                        <MenuItem value="Jazzcash">Jazzcash</MenuItem>
                        <MenuItem value="Bank transfer">Bank transfer</MenuItem>
                        <MenuItem value="Easypaisa">Easypaisa</MenuItem>
                        <MenuItem value="Cheque">Cheque</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6} lg={6}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Payment Status</InputLabel>
                      <Select
                        value={paymentStatus}
                        onChange={e => {
                          const nextStatus = e.target.value;
                          setPaymentStatus(nextStatus);
                          if (nextStatus === 'Credit' || nextStatus === 'Unpaid') {
                            setPaidAmount(0);
                            setPaymentParts([]);
                          } else if (nextStatus === 'Partial Paid') {
                            setPaidAmount(0);
                            setPaymentParts([{ amount: '', date: new Date().toISOString().split('T')[0] }]);
                          }
                        }}
                        label="Payment Status"
                      >
                        <MenuItem value="Paid">Paid</MenuItem>
                        <MenuItem value="Credit">Credit</MenuItem>
                        <MenuItem value="Partial Paid">Partial Paid</MenuItem>
                        <MenuItem value="Unpaid">Unpaid</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>

                  {paymentStatus === 'Partial Paid' ? (
                    <>
                      {paymentParts.map((part, idx) => (
                        <Grid item xs={12} key={idx}>
                          <Stack direction="row" spacing={1} alignItems="flex-start">
                            <TextField
                              label={`Payment ${idx + 1} Amount`}
                              type="number"
                              value={part.amount || ''}
                              onChange={(e) => {
                                const copy = [...paymentParts];
                                copy[idx] = { ...copy[idx], amount: Number(e.target.value) < 0 ? '' : e.target.value };
                                setPaymentParts(copy);
                              }}
                              fullWidth
                              size="small"
                              InputProps={{
                                inputProps: {
                                  onWheel: (e) => e.target.blur(),
                                  min: 0,
                                },
                              }}
                              sx={noSpinnerSx}
                            />
                            <TextField
                              label={`Payment ${idx + 1} Date`}
                              type="date"
                              value={part.date}
                              onChange={(e) => {
                                const copy = [...paymentParts];
                                copy[idx] = { ...copy[idx], date: e.target.value };
                                setPaymentParts(copy);
                              }}
                              fullWidth
                              size="small"
                              InputLabelProps={{ shrink: true }}
                            />
                            {paymentParts.length > 1 && (
                              <Tooltip title="Remove Payment">
                                <IconButton
                                  color="error"
                                  size="small"
                                  onClick={() => setPaymentParts(paymentParts.filter((_, i) => i !== idx))}
                                  sx={{ mt: 0.5 }}
                                  aria-label={`Remove payment ${idx + 1}`}
                                >
                                  <RemoveIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Stack>
                          {idx === paymentParts.length - 1 && (
                            <Button
                              type="button"
                              size="small"
                              startIcon={<AddIcon />}
                              onClick={() => setPaymentParts([...paymentParts, { amount: '', date: new Date().toISOString().split('T')[0] }])}
                              sx={{ mt: 0.75 }}
                            >
                              Add Another Payment
                            </Button>
                          )}
                        </Grid>
                      ))}
                      <Grid item xs={12}>
                        <Stack spacing={0.75} sx={{ p: 1.25, borderRadius: 2, bgcolor: alpha(theme.palette.warning.main, theme.palette.mode === 'dark' ? 0.14 : 0.08) }}>
                          <SummaryRow label="Total Received" value={`${currencyPrefix()}${(paymentParts.reduce((s, p) => s + (Number(p.amount) || 0), 0)).toLocaleString()}`} />
                          <SummaryRow label="Remaining Payment" value={`${currencyPrefix()}${(Math.max(0, roundMoney(netAmount - paymentParts.reduce((s, p) => s + (Number(p.amount) || 0), 0)))).toLocaleString()}`} tone="warning" strong />
                        </Stack>
                      </Grid>
                    </>
                  ) : paymentStatus === 'Credit' ? (
                    <Grid item xs={12}>
                      <TextField
                        label="Due Date"
                        type="date"
                        value={dueDate}
                        onChange={e => setDueDate(e.target.value)}
                        fullWidth
                        size="small"
                        InputLabelProps={{ shrink: true }}
                      />
                    </Grid>
                  ) : (
                    <Grid item xs={12}>
                      {(() => {
                        const paid = Number(paidAmount || 0);
                        const total = Number(netAmount || 0);
                        const showInsufficient = paid > 0 && paid < total;
                        const helper = !showInsufficient ? ''
                          : paymentMethod === 'Cash'
                            ? `Remaining: ${currencyPrefix()}${(total - paid).toFixed(2)}`
                            : `Less than the total (${currencyPrefix()}${(total - paid).toFixed(2)} remaining). Choose "Partial Paid" to record a part-payment.`;
                        return (
                          <TextField
                            label={paymentMethod === 'Cash' ? 'Cash Amount' : 'Paid Amount'}
                            type="number"
                            value={paidAmount || ''}
                            onChange={(e) => setPaidAmount(e.target.value)}
                            fullWidth
                            required={paymentStatus === 'Paid'}
                            error={showInsufficient}
                            helperText={helper}
                            InputProps={{
                              startAdornment: <InputAdornment position="start">{currencyPrefix().trim()}</InputAdornment>,
                              inputProps: {
                                onWheel: (e) => e.target.blur(),
                                min: 0,
                              },
                            }}
                            sx={{ ...noSpinnerSx, '& input': { fontWeight: 700, fontSize: '1.1rem' } }}
                          />
                        );
                      })()}
                    </Grid>
                  )}

                  {paymentMethod !== 'Cash' && (
                    <Grid item xs={12}>
                      <Button
                        variant="outlined"
                        component="label"
                        fullWidth
                        startIcon={<CloudUploadIcon />}
                        size="small"
                        sx={{ height: 40, borderRadius: 2, borderStyle: 'dashed', '&:hover': { borderStyle: 'dashed' } }}
                      >
                        {paymentProofFile ? 'Change Payment Proof' : 'Upload Payment Proof'}
                        <input
                          type="file"
                          accept="image/*,.pdf,.doc,.docx"
                          hidden
                          onChange={e => {
                            const file = e.target.files[0];
                            if (file) {
                              setPaymentProofFile(file);
                              if (file.type.startsWith('image/')) {
                                const reader = new FileReader();
                                reader.onloadend = () => {
                                  setPaymentProofUrl(reader.result);
                                };
                                reader.readAsDataURL(file);
                              } else {
                                setPaymentProofUrl('');
                              }
                            }
                          }}
                        />
                      </Button>
                      {paymentProofFile && (
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block', wordBreak: 'break-all' }}>
                          Selected: {paymentProofFile.name}
                        </Typography>
                      )}
                      {paymentProofUrl && paymentProofFile && paymentProofFile.type.startsWith('image/') && (
                        <Box sx={{ mt: 1, p: 1, border: 1, borderColor: 'divider', borderRadius: 2 }}>
                          <img
                            src={paymentProofUrl}
                            alt="Payment Proof Preview"
                            style={{ maxWidth: '100%', maxHeight: 100, borderRadius: 4 }}
                          />
                        </Box>
                      )}
                    </Grid>
                  )}
                </Grid>

                <Stack spacing={0.75} sx={{ mt: 2 }}>
                  <SummaryRow label="Received" value={money(Math.min(summaryReceived, netAmount))} tone="success" />
                  <SummaryRow label="Balance due" value={money(summaryDue)} tone={summaryDue > 0 ? 'error' : undefined} />
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    sx={{
                      px: 1.25, py: 1, borderRadius: 2,
                      bgcolor: changeAmount > 0 ? alpha(theme.palette.warning.main, theme.palette.mode === 'dark' ? 0.18 : 0.1) : 'action.hover',
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>Change</Typography>
                    <Typography sx={{ fontWeight: 800, fontFeatureSettings: '"tnum"', color: changeAmount > 0 ? 'warning.main' : 'text.primary' }}>
                      {currencyPrefix()}{changeAmount.toLocaleString()}
                    </Typography>
                  </Stack>
                </Stack>
              </Box>

              {/* Actions (stay visible at the bottom of the sticky summary on large screens) */}
              <Box
                sx={{
                  p: { xs: 1.75, sm: 2.25 },
                  pt: { xs: 0, lg: 1.5 },
                  position: { lg: 'sticky' },
                  bottom: { lg: 0 },
                  zIndex: 1,
                  bgcolor: 'background.paper',
                  borderTop: { lg: 1 },
                  borderColor: { lg: 'divider' },
                }}
              >
                <Stack spacing={1}>
                  <Button
                    type="submit"
                    variant="contained"
                    color="primary"
                    size="large"
                    disabled={submitting}
                    startIcon={<SaveIcon />}
                    fullWidth
                    sx={{ py: 1.5, borderRadius: 2.5, fontWeight: 700, fontSize: '1rem' }}
                  >
                    {submitting ? 'Saving...' : canCreateSale ? 'Save Sale' : 'Sale creation not permitted'}
                  </Button>
                  <Button
                    onClick={handleSaveAndPrint}
                    variant="outlined"
                    color="secondary"
                    size="large"
                    disabled={submitting || !canCreateSale}
                    startIcon={<PrintIcon />}
                    fullWidth
                    sx={{ py: 1.1, borderRadius: 2.5, fontWeight: 600 }}
                  >
                    {submitting ? 'Saving...' : 'Save & Print'}
                  </Button>
                </Stack>
              </Box>
            </Paper>
          </Grid>
        </Grid>
      </form>

      {/* Recent sales */}
      <Paper variant="outlined" sx={{ mt: { xs: 2.5, md: 3 }, borderRadius: 3, overflow: 'hidden' }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: { xs: 1.5, sm: 2 }, py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
          <SectionHeading icon={<ReceiptLongIcon fontSize="small" />} title="Recent Sales" subtitle="Your latest invoices. Click a date to open it in the sales report." sx={{ mb: 0 }} />
          <Chip size="small" label={recentSales.length} />
        </Stack>
        {recentSales.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <ReceiptLongIcon sx={{ fontSize: 40, color: 'text.disabled' }} />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>No recent sales.</Typography>
          </Box>
        ) : (
          <Box>
            {recentSales.map((s, sIdx) => (
              <Stack
                key={s._id}
                direction={{ xs: 'column', sm: 'row' }}
                spacing={{ xs: 1, sm: 2 }}
                alignItems={{ sm: 'center' }}
                sx={{
                  px: { xs: 1.5, sm: 2 },
                  py: 1.5,
                  borderTop: sIdx === 0 ? 0 : 1,
                  borderColor: 'divider',
                  transition: 'background-color .15s',
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    <Typography
                      variant="subtitle2"
                      sx={{
                        cursor: 'pointer',
                        fontWeight: 700,
                        color: 'primary.main',
                        '&:hover': { textDecoration: 'underline' }
                      }}
                      onClick={() => { window.location.href = `/seller/sales-report?highlight=${encodeURIComponent(s._id)}`; }}
                    >
                      {new Date(s.createdAt).toLocaleString()}
                    </Typography>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800, color: 'success.main', fontFeatureSettings: '"tnum"' }}>
                      {currencyPrefix()}{s.netAmount?.toLocaleString()}
                    </Typography>
                    {s.paymentStatus && (
                      <Chip
                        label={s.paymentStatus}
                        size="small"
                        variant="outlined"
                        color={{ Paid: 'success', 'Partial Paid': 'warning', Unpaid: 'error', Credit: 'info' }[s.paymentStatus] || 'default'}
                        sx={{ height: 22 }}
                      />
                    )}
                    {Array.isArray(s.warrantyClaims) && s.warrantyClaims.length > 0 && (() => {
                      const perProduct = new Map();
                      let firstClaimDate = null;
                      (s.warrantyClaims || []).forEach(wc => {
                        const claimDate = wc.createdAt ? new Date(wc.createdAt) : null;
                        (wc.items || []).forEach(ci => {
                          const key = String(ci.productName || ci.SKU || ci.productId || '');
                          const prev = perProduct.get(key) || { qty: 0, firstDate: null };
                          const qty = Number(ci.quantity) || 0;
                          prev.qty += qty;
                          if (claimDate && (!prev.firstDate || claimDate < prev.firstDate)) {
                            prev.firstDate = claimDate;
                          }
                          perProduct.set(key, prev);
                          if (claimDate && (!firstClaimDate || claimDate < firstClaimDate)) {
                            firstClaimDate = claimDate;
                          }
                        });
                      });
                      let totalQty = 0;
                      perProduct.forEach(v => { totalQty += v.qty; });
                      const tooltipContent = (
                        <Box sx={{ p: 0.5 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            Warranty claims on this invoice
                          </Typography>
                          {firstClaimDate && (
                            <Typography variant="caption" display="block">
                              First claim: {firstClaimDate.toLocaleString()}
                            </Typography>
                          )}
                          {Array.from(perProduct.entries()).map(([name, info]) => (
                            <Typography key={name} variant="caption" display="block">
                              {name}: {info.qty} pcs
                              {info.firstDate
                                ? ` (first: ${info.firstDate.toLocaleString()})`
                                : ''}
                            </Typography>
                          ))}
                          <Typography variant="caption" sx={{ mt: 0.5, fontWeight: 600 }} display="block">
                            Total claimed: {totalQty} pcs
                          </Typography>
                        </Box>
                      );
                      return (
                        <Tooltip title={tooltipContent} arrow>
                          <Chip
                            label="Warranty Claimed"
                            size="small"
                            color="warning"
                            sx={{ height: 22 }}
                          />
                        </Tooltip>
                      );
                    })()}
                    {/* Check if sale has refunds or warranty claims */}
                    {(() => {
                      const hasRefunds = (s.refunds || []).length > 0;
                      const hasWarrantyClaims = (s.warrantyClaims || []).length > 0;
                      const isEdited = s.edited || hasRefunds || hasWarrantyClaims;
                      if (!isEdited) return null;
                      const editedAt = s.editedAt || s.updatedAt;
                      const tooltipText = s.edited && editedAt
                        ? `Sale edited on ${new Date(editedAt).toLocaleString()}`
                        : s.edited ? 'This sale has been edited' : 'Refund or warranty activity exists for this sale';
                      return (
                        <Tooltip title={tooltipText}>
                          <Chip label="Edited" size="small" color="primary" variant="outlined" sx={{ height: 22 }} />
                        </Tooltip>
                      );
                    })()}
                    {/* Email status indicator */}
                    {s.emailStatus === 'sent' && (
                      <Chip label="✉ Sent" size="small" color="success" sx={{ height: 22 }} />
                    )}
                    {s.emailStatus === 'failed' && (
                      <Chip label="✉ Failed" size="small" color="error" sx={{ height: 22 }} />
                    )}
                    {s.emailStatus === 'pending' && (
                      <Chip label="⧐ Email Pending" size="small" sx={{ height: 22 }} />
                    )}
                  </Box>
                  <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.5 }}>
                    {s.customerName || 'Walk-in customer'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                    {s.items.map(i => {
                      const origQty = Number(i.quantity) || 0;
                      let refunded = 0;
                      (s.refunds || []).forEach(r => {
                        (r.items || []).forEach(it => {
                          if (String(it.productId) === String(i.productId)) {
                            refunded += Number(it.quantity) || 0;
                          }
                        });
                      });
                      const remaining = origQty - refunded;
                      return `${i.productName} x${remaining}${refunded ? ` (-${refunded} ref)` : ''}`;
                    }).join(', ')}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0, alignSelf: { xs: 'flex-end', sm: 'center' } }}>
                  <Tooltip title="Print invoice">
                    <IconButton aria-label="print" size="small" color="primary" onClick={(e) => printRecentSale(e, s)} sx={{ border: 1, borderColor: 'divider' }}>
                      <PrintIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  {canOpenSaleActions(s) && (
                    <Tooltip title="Edit sale">
                      <IconButton aria-label="edit" size="small" color="primary" onClick={(e) => { e.stopPropagation(); e.currentTarget.blur(); openEdit(s); }} sx={{ border: 1, borderColor: 'divider' }}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="Resend email">
                    <IconButton aria-label="resend-email" size="small" color="primary" onClick={(e) => { e.stopPropagation(); handleResendEmail(s); }} sx={{ border: 1, borderColor: 'divider' }}>
                      <EmailIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </Stack>
            ))}
          </Box>
        )}
      </Paper>

        <Box>
          <Dialog open={!!editSale} onClose={() => setEditSale(null)} maxWidth="xl" fullWidth>
            <DialogTitle sx={{ bgcolor: 'primary.main', color: 'white', display: 'flex', alignItems: 'center' }}>
              <Typography variant="h5" component="div" sx={{ flexGrow: 1 }}>Edit Sale</Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Tooltip title="Print Invoice">
                  <IconButton
                    onClick={async () => {
                      if (!editSale) return;
                      const w = window.open('', '_blank');
                      const updatedSale = await saveEdit();
                      if (!updatedSale) {
                        if (w && !w.closed) w.close();
                        return;
                      }
                      const html = generateInvoiceHTML(updatedSale, products);
                      if (!w || !w.document) {
                        setPrintPreviewHtml(html);
                        setPrintPreviewOpen(true);
                        return;
                      }
                      w.document.write(html);
                      w.document.close();
                      setTimeout(() => w.print(), 250);
                    }}
                    sx={{ color: 'white' }}
                  >
                    <PrintIcon />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Send Email">
                  <IconButton
                    onClick={async () => {
                      if (!editSale) return;
                      // First save the changes
                      const updatedSale = await saveEdit();
                      if (!updatedSale) return;
                      // Then send the email
                      handleResendEmail(updatedSale);
                    }}
                    sx={{ color: 'white' }}
                  >
                    <EmailIcon />
                  </IconButton>
                </Tooltip>
              </Box>
            </DialogTitle>
            <DialogContent sx={{ p: 3 }}>
              <Grid container spacing={1}>
                {/* Basic Information Section */}
                <Grid sx={{ width: { xs: '100%' }, mt: '20px' }}>
                  <Paper elevation={3} sx={{ p: 2, mb: 2, bgcolor: darkMode ? '#1e1e1e' : '#f8f9fa' }}>
                    <Typography variant="h6" sx={{ mb: 2, color: 'primary.main' }}>Basic Information</Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6} md={3}>
                        <Autocomplete
                          freeSolo
                          options={cashiers}
                          value={editForm.cashierName || ''}
                          onChange={(_, val) => setEditForm({ ...editForm, cashierName: val || '' })}
                          onInputChange={(_, val) => setEditForm({ ...editForm, cashierName: val || '' })}
                          renderInput={(params) => <TextField {...params} label="Cashier Name" fullWidth />}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={3}>
                        <Autocomplete
                          freeSolo
                          options={customers.map(c => c.name)}
                          value={editForm.customerName || ''}
                          onChange={(_, val) => {
                            const name = val || '';
                            const updated = { ...editForm, customerName: name };
                            if (!name) { updated.customerContact = ''; updated.customerEmail = ''; setEditForm(updated); return; }
                            const found = customers.find(c => c.name.toLowerCase() === name.toLowerCase());
                            if (found) { updated.customerContact = found.contact || ''; updated.customerEmail = found.email || ''; }
                            setEditForm(updated);
                          }}
                          onInputChange={(_, val) => {
                            const updated = { ...editForm, customerName: val || '' };
                            if (!val) { updated.customerContact = ''; updated.customerEmail = ''; setEditForm(updated); return; }
                            const found = customers.find(c => c.name.toLowerCase() === val.toLowerCase());
                            if (found) { updated.customerContact = found.contact || ''; updated.customerEmail = found.email || ''; }
                            setEditForm(updated);
                          }}
                          renderInput={(params) => <TextField {...params} label="Customer Name" fullWidth />}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={3}>
                        <TextField
                          fullWidth
                          label="Customer Contact"
                          value={editForm.customerContact || ''}
                          onChange={e => setEditForm({ ...editForm, customerContact: e.target.value })}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={3}>
                        <TextField
                          fullWidth
                          label="Customer Email"
                          type="email"
                          value={editForm.customerEmail || ''}
                          onChange={e => setEditForm({ ...editForm, customerEmail: e.target.value })}
                        />
                      </Grid>
                    </Grid>
                  </Paper>
                </Grid>

                {/* Payment Information Section */}
                <Grid sx={{ width: { xs: '100%' } }}>
                  <Paper elevation={3} sx={{ p: 2, mb: 2, bgcolor: darkMode ? '#1e1e1e' : '#f8f9fa' }}>
                    <Typography variant="h6" sx={{ mb: 2, color: 'primary.main' }}>Payment Information</Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6} md={3}>
                        <FormControl fullWidth>
                          <InputLabel>Payment Method</InputLabel>
                          <Select
                            value={editForm.paymentMethod || 'Cash'}
                            onChange={e => setEditForm({ ...editForm, paymentMethod: e.target.value })}
                            label="Payment Method"
                          >
                            <MenuItem value="Cash">Cash</MenuItem>
                            <MenuItem value="Jazzcash">Jazzcash</MenuItem>
                            <MenuItem value="Bank transfer">Bank transfer</MenuItem>
                            <MenuItem value="Easypaisa">Easypaisa</MenuItem>
                            <MenuItem value="Cheque">Cheque</MenuItem>
                          </Select>
                        </FormControl>
                      </Grid>
                      <Grid item xs={12} sm={6} md={3}>
                        <FormControl fullWidth>
                          <InputLabel>Payment Status</InputLabel>
                          <Select
                            value={editForm.paymentStatus || 'Unpaid'}
                            onChange={e => {
                              const newStatus = e.target.value;
                              setEditForm(prev => {
                                if (newStatus === 'Credit' || newStatus === 'Unpaid') {
                                  return { ...prev, paymentStatus: newStatus, paidAmount: 0, paymentParts: [] };
                                }
                                if (newStatus === 'Partial Paid') {
                                  const parts = (prev.paymentParts || []).length
                                    ? prev.paymentParts
                                    : [{ amount: Number(prev.paidAmount) > 0 ? String(prev.paidAmount) : '', date: new Date().toISOString().split('T')[0] }];
                                  return { ...prev, paymentStatus: newStatus, paymentParts: parts, paidAmount: parts.reduce((sum, part) => sum + (Number(part.amount) || 0), 0) };
                                }
                                return { ...prev, paymentStatus: newStatus };
                              });
                            }}
                            label="Payment Status"
                          >
                            <MenuItem value="Paid">Paid</MenuItem>
                            <MenuItem value="Credit">Credit</MenuItem>
                            <MenuItem value="Partial Paid">Partial Paid</MenuItem>
                            <MenuItem value="Unpaid">Unpaid</MenuItem>
                          </Select>
                        </FormControl>
                      </Grid>
                      {editForm.paymentStatus === 'Partial Paid' ? (
                        <>
                          {(editForm.paymentParts || []).map((part, idx) => (
                            <React.Fragment key={idx}>
                              <Grid item xs={12} sm={4} md={3}>
                                <TextField
                                  fullWidth
                                  label={`Payment ${idx + 1} Amount`}
                                  type="number"
                                  value={part.amount || ''}
                                  onChange={(e) => {
                                    const copy = [...(editForm.paymentParts || [])];
                                    copy[idx] = { ...copy[idx], amount: Number(e.target.value) < 0 ? '' : e.target.value };
                                    setEditForm(prev => ({ ...prev, paymentParts: copy, paidAmount: copy.reduce((s, p) => s + (Number(p.amount) || 0), 0) }));
                                  }}
                                  InputProps={{
                                    inputProps: {
                                      onWheel: (e) => e.target.blur(),
                                      min: 0,
                                    },
                                  }}
                                  sx={{
                                    '& input[type=number]': {
                                      MozAppearance: 'textfield',
                                      '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                        WebkitAppearance: 'none',
                                        margin: 0,
                                      },
                                    },
                                  }}
                                />
                              </Grid>
                              <Grid item xs={12} sm={4} md={3}>
                                <TextField
                                  fullWidth
                                  label={`Payment ${idx + 1} Date`}
                                  type="date"
                                  value={part.date || ''}
                                  onChange={(e) => {
                                    const copy = [...(editForm.paymentParts || [])];
                                    copy[idx] = { ...copy[idx], date: e.target.value };
                                    setEditForm(prev => ({ ...prev, paymentParts: copy }));
                                  }}
                                  InputLabelProps={{ shrink: true }}
                                />
                              </Grid>
                              <Grid item xs={12} sm={4} md={3} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                {(editForm.paymentParts || []).length > 1 && (
                                  <Tooltip title="Remove Payment">
                                    <IconButton
                                      color="error"
                                      size="small"
                                      onClick={() => {
                                        const copy = (editForm.paymentParts || []).filter((_, i) => i !== idx);
                                        setEditForm(prev => ({ ...prev, paymentParts: copy, paidAmount: copy.reduce((s, p) => s + (Number(p.amount) || 0), 0) }));
                                      }}
                                    >
                                      <RemoveIcon />
                                    </IconButton>
                                  </Tooltip>
                                )}
                                {idx === (editForm.paymentParts || []).length - 1 && (
                                  <Tooltip title="Add Another Payment">
                                    <IconButton
                                      type="button"
                                      color="primary"
                                      size="small"
                                      onClick={() => {
                                        setEditForm(prev => ({
                                          ...prev,
                                          paymentParts: [...(prev.paymentParts || []), { amount: '', date: new Date().toISOString().split('T')[0] }]
                                        }));
                                      }}
                                    >
                                      <AddIcon />
                                    </IconButton>
                                  </Tooltip>
                                )}
                              </Grid>
                            </React.Fragment>
                          ))}
                          <Grid item xs={12} sm={6} md={3}>
                            <TextField
                              fullWidth
                              label="Total Received"
                              value={`${currencyPrefix()}${(editForm.paymentParts || []).reduce((s, p) => s + (Number(p.amount) || 0), 0).toLocaleString()}`}
                              InputProps={{ readOnly: true }}
                            />
                          </Grid>
                          <Grid item xs={12} sm={6} md={3}>
                            <TextField
                              fullWidth
                              label="Remaining Payment"
                              value={(() => {
                                const editNetAmount = editForm.items.reduce((sum, i) => sum + ((Number(i.perPiecePrice) * Number(i.quantity)) - (Number(i.discount) || 0)), 0) - Number(editForm.discountAmount || 0);
                                const totalPaid = (editForm.paymentParts || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
                                return `${currencyPrefix()}${Math.max(0, roundMoney(editNetAmount - totalPaid)).toLocaleString()}`;
                              })()}
                              InputProps={{ readOnly: true }}
                            />
                          </Grid>
                          <Grid item xs={12} sm={6} md={3}>
                            <TextField
                              fullWidth
                              label="Discount Amount"
                              type="number"
                              value={editForm.discountAmount || ''}
                              onChange={(e) =>
                                setEditForm({ ...editForm, discountAmount: Number(e.target.value) < 0 ? '' : e.target.value })
                              }
                              InputProps={{
                                inputProps: {
                                  onWheel: (e) => e.target.blur(),
                                  min: 0,
                                },
                              }}
                              sx={{
                                '& input[type=number]': {
                                  MozAppearance: 'textfield',
                                  '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                },
                              }}
                            />
                          </Grid>
                        </>
                      ) : editForm.paymentStatus === 'Credit' ? (
                        <>
                          <Grid item xs={12} sm={6} md={3}>
                            <TextField
                              fullWidth
                              label="Due Date"
                              type="date"
                              value={editForm.dueDate || ''}
                              onChange={e => setEditForm({ ...editForm, dueDate: e.target.value })}
                              InputLabelProps={{ shrink: true }}
                            />
                          </Grid>
                          <Grid item xs={12} sm={6} md={3}>
                            <TextField
                              fullWidth
                              label="Discount Amount"
                              type="number"
                              value={editForm.discountAmount || ''}
                              onChange={(e) =>
                                setEditForm({ ...editForm, discountAmount: Number(e.target.value) < 0 ? '' : e.target.value })
                              }
                              InputProps={{
                                inputProps: {
                                  onWheel: (e) => e.target.blur(),
                                  min: 0,
                                },
                              }}
                              sx={{
                                '& input[type=number]': {
                                  MozAppearance: 'textfield',
                                  '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                },
                              }}
                            />
                          </Grid>
                          <Grid item xs={12} sm={6} md={3}>
                            {(() => {
                              const editNetAmount = editForm.items.reduce((sum, i) => sum + ((Number(i.perPiecePrice) * Number(i.quantity)) - (Number(i.discount) || 0)), 0) - Number(editForm.discountAmount || 0);
                              const editChangeAmount = Math.max(0, roundMoney((Number(editForm.paidAmount) || 0) - editNetAmount));
                              return (
                                <TextField
                                  fullWidth
                                  label="Change"
                                  type="number"
                                  value={editChangeAmount}
                                  InputProps={{ readOnly: true }}
                                />
                              );
                            })()}
                          </Grid>
                        </>
                      ) : (
                        <>
                          <Grid item xs={12} sm={6} md={3}>
                            <TextField
                              fullWidth
                              label={
                                editForm.paymentMethod === 'Cash'
                                  ? 'Cash Amount'
                                  : 'Paid Amount'
                              }
                              type="number"
                              value={editForm.paidAmount || ''}
                              onChange={(e) =>
                                setEditForm({ ...editForm, paidAmount: e.target.value })
                              }
                              InputProps={{
                                inputProps: {
                                  onWheel: (e) => e.target.blur(), // 👈 stops scroll value change
                                  min: 0,
                                },
                              }}
                              sx={{
                                '& input[type=number]': {
                                  MozAppearance: 'textfield',
                                  '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                },
                              }}
                            />

                          </Grid>
                          <Grid item xs={12} sm={6} md={3}>
                            {(() => {
                              const editNetAmount = editForm.items.reduce((sum, i) => sum + ((Number(i.perPiecePrice) * Number(i.quantity)) - (Number(i.discount) || 0)), 0) - Number(editForm.discountAmount || 0);
                              const editChangeAmount = Math.max(0, roundMoney((Number(editForm.paidAmount) || 0) - editNetAmount));
                              return (
                                <TextField
                                  fullWidth
                                  label="Change"
                                  type="number"
                                  value={editChangeAmount}
                                  InputProps={{ readOnly: true }}
                                />
                              );
                            })()}
                          </Grid>
                          <Grid item xs={12} sm={6} md={3}>
                            <TextField
                              fullWidth
                              label="Discount Amount"
                              type="number"
                              value={editForm.discountAmount || ''}
                              onChange={(e) =>
                                setEditForm({ ...editForm, discountAmount: Number(e.target.value) < 0 ? '' : e.target.value })
                              }
                              InputProps={{
                                inputProps: {
                                  onWheel: (e) => e.target.blur(),
                                  min: 0,
                                },
                              }}
                              sx={{
                                '& input[type=number]': {
                                  MozAppearance: 'textfield',
                                  '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                },
                              }}
                            />
                          </Grid>
                        </>
                      )}
                      {editForm.paymentMethod !== 'Cash' && (
                        <>
                          <Grid sx={{ width: { xs: '45%', md: '15%' } }}>
                            <Button variant="outlined" component="label" fullWidth startIcon={<CloudUploadIcon />}>
                              {editPaymentProofFile ? 'Change Payment Proof' : editSale?.paymentProofUrl ? 'Change Payment Proof' : 'Upload Payment Proof'}
                              <input type="file" accept="image/*,.pdf,.doc,.docx" hidden onChange={e => {
                                const file = e.target.files[0];
                                if (file) {
                                  setEditPaymentProofFile(file);
                                }
                              }} />
                            </Button>
                            {editPaymentProofFile && (
                              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                                Selected: {editPaymentProofFile.name}
                              </Typography>
                            )}
                          </Grid>
                          {editSale?.paymentProofUrl && !editPaymentProofFile && (
                            <Grid sx={{ width: { xs: '100%', md: '50%' } }}>
                              <Box sx={{ mt: 1 }}>
                                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Current Payment Proof:</Typography>
                                {editSale.paymentProofUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                                  <img src={editSale.paymentProofUrl} alt="Payment Proof" style={{ maxWidth: '100%', maxHeight: 200, borderRadius: 4, border: `1px solid ${darkMode ? '#3a3a3a' : '#e0e0e0'}` }} />
                                ) : (
                                  <Button variant="outlined" href={editSale.paymentProofUrl} target="_blank" rel="noopener noreferrer">
                                    View Payment Proof Document
                                  </Button>
                                )}
                              </Box>
                            </Grid>
                          )}
                        </>
                      )}
                    </Grid>
                  </Paper>
                </Grid>

                {/* Items Section */}
                <Grid sx={{ width: { xs: '100%' } }}>
                  <Paper elevation={3} sx={{ p: 2, mb: 2, bgcolor: darkMode ? '#1e1e1e' : '#f8f9fa' }}>
                    <Typography variant="h6" sx={{ mb: 2, color: 'primary.main' }}>Line Items</Typography>
                    {editForm.items.map((item, idx) => {
                      const prod = item.productId ? products.find(p => p._id === item.productId) : null;
                      const ppc = prod ? (Number(prod.piecesPerCarton) || 0) : 0;
                      const derived = prod ? ((Number(prod.cartonQuantity) || 0) * ppc) + (Number(prod.losePieces) || 0) : 0;
                      const totalPcs = prod ? (Number(prod.totalPieces) || derived) : 0;
                      const qty = Number(item.quantity) || 0;
                      // Current stock already excludes this sale's original pieces: add them back,
                      // then take every edited line of the same product.
                      const editedQtyForProduct = editForm.items.reduce((sum, it) => (
                        item.productId && String(it.productId) === String(item.productId) ? sum + (Number(it.quantity) || 0) : sum
                      ), 0);
                      const remaining = Math.max(0, totalPcs + editOriginalQtyFor(item.productId) - editedQtyForProduct);
                      const lineSubtotal = roundMoney((Number(item.perPiecePrice) * Number(item.quantity || 0)) - (Number(item.discount) || 0));
                      const rawWarranty = prod ? prod.warrantyMonths : null;
                      const warrantyMonths = rawWarranty == null ? 0 : Number(rawWarranty);
                      let warrantyUntil = null;
                      let isUnderWarranty = false;
                      if (prod && warrantyMonths > 0 && editSale?.createdAt) {
                        const baseDate = new Date(editSale.createdAt);
                        const w = new Date(baseDate);
                        w.setMonth(w.getMonth() + warrantyMonths);
                        warrantyUntil = w;
                        isUnderWarranty = new Date() <= w;
                      }

                      // compute warranty claim info for this item (quantity and first claim date)
                      let claimedQty = 0;
                      let firstClaimDate = null;
                      if (Array.isArray(editSale?.warrantyClaims)) {
                        const claimRecords = editSale.warrantyClaims;
                        claimRecords.forEach(wc => {
                          const claimDate = wc.createdAt ? new Date(wc.createdAt) : null;
                          (wc.items || []).forEach(ci => {
                            const sameProduct =
                              (ci.productId && item.productId && String(ci.productId) === String(item.productId)) ||
                              (!ci.productId && ci.SKU && item.SKU && ci.SKU === item.SKU);
                            if (sameProduct) {
                              claimedQty += Number(ci.quantity) || 0;
                              if (claimDate) {
                                if (!firstClaimDate || claimDate < firstClaimDate) {
                                  firstClaimDate = claimDate;
                                }
                              }
                            }
                          });
                        });
                      }
                      const hasWarrantyClaim = claimedQty > 0;
                      return (
                        <Paper key={idx} elevation={4} sx={{ mb: 3, p: 2, borderRadius: 2, bgcolor: darkMode ? '#2a2a2a' : '#fafafa' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Chip label={`Item ${idx + 1}`} size="small" sx={{ bgcolor: 'primary.main', color: 'white' }} />
                              {hasWarrantyClaim && firstClaimDate && (
                                <Tooltip
                                  title={`First warranty claim: ${firstClaimDate.toLocaleString()}`}
                                  arrow
                                >
                                  <Chip
                                    label="Warranty Claimed"
                                    size="small"
                                    color="warning"
                                    sx={{ height: 22 }}
                                  />
                                </Tooltip>
                              )}
                            </Box>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                              <Chip label={item.brand ? item.brand : 'Brand: -'} size="small" color={item.brand ? 'primary' : 'default'} />
                              {prod && (
                                <Typography variant="caption" color="text.secondary">
                                  📦 Total: {totalPcs} {(qty > 0) ? `→ After Edit: ${remaining}` : ''}
                                </Typography>
                              )}
                            </Box>
                          </Box>
                          <Grid container spacing={2}>
                            <Grid item xs={12} sm={6} md={3}>
                              <FormControl fullWidth>
                                <InputLabel>Brand</InputLabel>
                                <Select
                                  value={item.brand || ''}
                                  label="Brand"
                                  onChange={e => handleEditItemChange(idx, 'brand', e.target.value)}
                                >
                                  <MenuItem value="">All Brands</MenuItem>
                                  {brands.map(b => <MenuItem key={b} value={b}>{b}</MenuItem>)}
                                </Select>
                              </FormControl>
                            </Grid>
                            <Grid item xs={12} sm={6} md={3}>
                              <Autocomplete
                                options={sortedProductsByBrandFor(item.brand, products)}
                                getOptionLabel={(option) => option?.name ? `${option.name} (${option.SKU})` : ''}
                                value={products.find(p => p._id === item.productId) || null}
                                onChange={(_, val) => handleEditItemChange(idx, 'productId', val?._id || '')}
                                renderInput={(params) => <TextField {...params} label="Product" fullWidth />}
                                fullWidth
                              />
                            </Grid>
                            <Grid item xs={12} sm={6} md={3}>
                              <TextField
                                fullWidth
                                label="Quantity"
                                type="number"
                                value={item.quantity || ''}
                                onChange={(e) =>
                                  handleEditItemChange(
                                    idx,
                                    'quantity',
                                    Math.max(0, Number(e.target.value))
                                  )
                                }
                                InputProps={{
                                  inputProps: {
                                    onWheel: (e) => e.target.blur(), // 👈 prevents scroll value change
                                    min: 0,
                                  },
                                }}
                                sx={{
                                  '& input[type=number]': {
                                    MozAppearance: 'textfield',
                                    '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                      WebkitAppearance: 'none',
                                      margin: 0,
                                    },
                                  },
                                }}
                              />
                            </Grid>
                            <Grid item xs={12} sm={6} md={3}>
                              {(() => {
                                const suggested = prod ? (Number(prod.sellingPerPiece) || 0) : 0;
                                const priceVal = Number(item.perPiecePrice) || 0;
                                const isBelow = prod && priceVal > 0 && suggested > 0 && priceVal < suggested;
                                return (
                                  <TextField
                                    fullWidth
                                    label="Price"
                                    type="number"
                                    value={item.perPiecePrice || ''}
                                    onChange={(e) =>
                                      handleEditItemChange(idx, 'perPiecePrice', e.target.value)
                                    }
                                    required
                                    error={isBelow}
                                    helperText={
                                      isBelow ? `Below suggested selling price ${currencyPrefix()}${suggested}` : ''
                                    }
                                    InputProps={{
                                      inputProps: {
                                        onWheel: (e) => e.target.blur(), // 👈 stops scroll changing value
                                        min: 0,
                                        step: "0.01",
                                      },
                                      endAdornment: isBelow ? (
                                        <InputAdornment position="end">
                                          <Tooltip
                                            title={`Below suggested selling price ${currencyPrefix()}${suggested}`}
                                            arrow
                                          >
                                            <WarningAmberIcon color="error" />
                                          </Tooltip>
                                        </InputAdornment>
                                      ) : null,
                                    }}
                                    sx={{
                                      '& input[type=number]': {
                                        MozAppearance: 'textfield',
                                        '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                          WebkitAppearance: 'none',
                                          margin: 0,
                                        },
                                      },
                                    }}
                                  />
                                );
                              })()}
                            </Grid>
                            <Grid item xs={12} sm={6} md={3}>
                              <TextField
                                fullWidth
                                label="Discount"
                                type="number"
                                value={item.discount || ''}
                                onChange={(e) =>
                                  handleEditItemChange(idx, 'discount', Math.max(0, Number(e.target.value)))
                                }
                                InputProps={{
                                  inputProps: {
                                    onWheel: (e) => e.target.blur(), // 👈 disables scroll changing value
                                    min: 0,
                                  },
                                }}
                                sx={{
                                  '& input[type=number]': {
                                    MozAppearance: 'textfield',
                                    '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                      WebkitAppearance: 'none',
                                      margin: 0,
                                    },
                                  },
                                }}
                              />
                            </Grid>
                            <Grid sx={{ width: { xs: '100%', md: '8.3333%' }, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Tooltip title={editForm.items.length === 1 ? "Cannot delete last item" : "Delete item"} arrow>
                                <span>
                                  <IconButton color="error" onClick={() => setConfirmDeleteIndex(idx)} disabled={editForm.items.length === 1}>
                                    <DeleteIcon />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            </Grid>
                            <Grid sx={{ width: { xs: '100%' }, mt: 1 }}>
                              <Typography variant="body2" sx={{ textAlign: 'right', fontWeight: 600 }}>
                                Subtotal: {currencyPrefix()}{lineSubtotal.toLocaleString()}
                              </Typography>
                            </Grid>
                            {prod && (
                              <Grid item xs={12} sm={6} md={6}>
                                <Typography variant="body2" color="text.secondary">
                                  📦 Total Pieces: {totalPcs} (Cartons: {ppc > 0 ? Math.floor(totalPcs / ppc) : 0}, Loose: {ppc > 0 ? (totalPcs % ppc) : totalPcs}){qty > 0 && ` → After Edit: Remaining ${remaining} (Cartons: ${ppc > 0 ? Math.floor(remaining / ppc) : 0}, Loose: ${ppc > 0 ? (remaining % ppc) : remaining})`}
                                </Typography>
                                {warrantyUntil && (
                                  <Typography
                                    variant="body2"
                                    color={isUnderWarranty ? 'success.main' : 'error.main'}
                                    sx={{ mt: 0.5 }}
                                  >
                                    🛡 Warranty:{' '}
                                    {isUnderWarranty
                                      ? `Valid until ${warrantyUntil.toLocaleDateString()}`
                                      : `Expired on ${warrantyUntil.toLocaleDateString()}`}
                                  </Typography>
                                )}
                              </Grid>
                            )}
                          </Grid>
                        </Paper>
                      );
                    })}
                    <Button variant="outlined" onClick={addEditItem} sx={{ mt: 2 }}>Add Item</Button>
                  </Paper>
                </Grid>

                {/* Summary Section */}
                <Grid item xs={12} my={3}>
                  <Paper elevation={3} sx={{ p: 3, width: '100%', display: 'flex', flexDirection: 'column' }}>
                    <Typography variant="h6" sx={{ mb: 3, color: 'primary.main', fontWeight: 600 }}>
                      Sale Summary
                    </Typography>
                    {(() => {
                      const totalQuantity = editForm.items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
                      const totalBeforeDiscount = editForm.items.reduce((sum, i) => sum + (Number(i.perPiecePrice) * Number(i.quantity)), 0);
                      const itemDiscounts = editForm.items.reduce((sum, i) => sum + (Number(i.discount) || 0), 0);
                      const globalDiscount = Number(editForm.discountAmount || 0);
                      const totalDiscount = itemDiscounts + globalDiscount;
                      const netAmount = roundMoney(totalBeforeDiscount - totalDiscount);

                      return (
                        <Grid container spacing={3}>
                          {/* Total Quantity */}
                          <Grid item xs={12} md={3} px={1}>
                            <Box sx={{ p: 2, ml: 2, bgcolor: darkMode ? '#1a3a52' : '#e3f2fd', borderRadius: 2, textAlign: 'center' }}>
                              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Total Quantity
                              </Typography>
                              <Typography variant="h5" sx={{ fontWeight: 700, color: 'primary.main' }}>
                                {totalQuantity}
                              </Typography>
                            </Box>
                          </Grid>

                          {/* Total Amount */}
                          <Grid item xs={12} md={3} px={1}>
                            <Box sx={{ p: 2, bgcolor: darkMode ? '#1a3a52' : '#e3f2fd', borderRadius: 2, textAlign: 'center' }}>
                              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Total Amount
                              </Typography>
                              <Typography variant="h5" sx={{ fontWeight: 700, color: 'primary.main' }}>
                                {currencyPrefix()}{totalBeforeDiscount.toLocaleString()}
                              </Typography>
                            </Box>
                          </Grid>

                          {/* Total Discount */}
                          <Grid item xs={12} md={3} px={1}>
                            <Box sx={{ p: 2, bgcolor: darkMode ? '#4a3728' : '#fff3e0', borderRadius: 2, textAlign: 'center' }}>
                              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Total Discount
                              </Typography>
                              <Typography variant="h5" sx={{ fontWeight: 700, color: 'warning.main' }}>
                                {currencyPrefix()}{totalDiscount.toLocaleString()}
                              </Typography>
                            </Box>
                          </Grid>

                          {/* Net Amount */}
                          <Grid item xs={12} md={3} px={1}>
                            <Box sx={{ p: 2, bgcolor: darkMode ? '#1b5e20' : '#e8f5e9', borderRadius: 2, textAlign: 'center' }}>
                              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Net Amount
                              </Typography>
                              <Typography variant="h5" sx={{ fontWeight: 700, color: 'success.main' }}>
                                {currencyPrefix()}{netAmount.toLocaleString()}
                              </Typography>
                            </Box>
                          </Grid>
                        </Grid>
                      );
                    })()}
                  </Paper>
                </Grid>
              </Grid>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
              <Button onClick={() => setEditSale(null)}>Cancel</Button>
              {canClaimWarranty && <Button
                color="warning"
                onClick={() => {
                  if (!editSale) return;
                  const saleDate = editSale.createdAt ? new Date(editSale.createdAt) : null;
                  const prepared = (editSale.items || []).map(i => {
                    const prod = i.productId ? products.find(p => p._id === i.productId) : null;
                    const rawWarranty = prod ? prod.warrantyMonths : null;
                    const warrantyMonths = rawWarranty == null ? 0 : Number(rawWarranty);
                    let warrantyUntil = null;
                    let underWarranty = false;
                    if (saleDate && warrantyMonths > 0) {
                      const d = new Date(saleDate);
                      d.setMonth(d.getMonth() + warrantyMonths);
                      warrantyUntil = d;
                      underWarranty = new Date() <= d;
                    }
                    return {
                      productId: i.productId,
                      SKU: i.SKU || '',
                      productName: i.productName,
                      maxQty: Number(i.quantity) || 0,
                      availableStock: Math.max(0, Number(prod?.totalPieces) || 0),
                      qty: 0,
                      externalUnitCost: '',
                      warrantyUntil,
                      underWarranty
                    };
                  }).filter(i => i.underWarranty && i.maxQty > 0);
                  if (!prepared.length) {
                    alert('No items are currently under warranty for this sale.');
                    return;
                  }
                  setWarrantyItems(prepared);
                  setWarrantyReason('');
                  setWarrantyExpectedDate('');
                  setWarrantyFulfillmentMode('wait-company');
                  setWarrantyExternalShopName('');
                  setWarrantySlipHtml('');
                  setWarrantyError('');
                  setWarrantyModalOpen(true);
                }}
              >
                Claim Warranty
              </Button>}
              {canProcessRefund && <Button
                color="error"
                onClick={() => {
                  // prepare refund items from editSale (account for previous refunds)
                  if (!editSale) return;
                  // Sum per product: the same product may appear on more than one line.
                  const origMap = new Map();
                  const lineNetMap = new Map();
                  (editSale.items || []).forEach(i => {
                    const k = String(i.productId || i._id || '');
                    const q = toQuantity(i.quantity);
                    origMap.set(k, (origMap.get(k) || 0) + q);
                    lineNetMap.set(k, (lineNetMap.get(k) || 0) + toNumber(i.perPiecePrice || i.price) * q - toNumber(i.discount));
                  });
                  // Share of the invoice-level discount, spread over the item subtotal.
                  const itemsNetTotal = Array.from(lineNetMap.values()).reduce((s, v) => s + v, 0);
                  const invoiceDiscountRatio = itemsNetTotal > 0 ? Math.min(1, toNumber(editSale.discountAmount) / itemsNetTotal) : 0;
                  const refundedMap = new Map();
                  (editSale.refunds || []).forEach(r => {
                    (r.items || []).forEach(it => {
                      const k = String(it.productId || '');
                      refundedMap.set(k, (refundedMap.get(k) || 0) + (Number(it.quantity) || 0));
                    });
                  });
                  const prepared = [];
                  origMap.forEach((origQty, pid) => {
                    const already = Number(refundedMap.get(pid) || 0);
                    const remain = Math.max(0, origQty - already);
                    if (remain > 0) {
                      const info = (editSale.items || []).find(i => String(i.productId || i._id || '') === pid) || {};
                      prepared.push({
                        productId: pid,
                        SKU: info.SKU || '',
                        productName: info.productName || info.name || '',
                        perPiecePrice: Number(info.perPiecePrice || info.price || 0) || 0,
                        // Estimated refund per piece after line and invoice discounts (the server decides the final amount)
                        netUnitPrice: origQty > 0 ? Math.max(0, (lineNetMap.get(pid) || 0) / origQty * (1 - invoiceDiscountRatio)) : 0,
                        maxQty: remain,
                        qty: 0,
                        full: false
                      });
                    }
                  });
                  if (prepared.length === 0) {
                    alert('No refundable quantity remaining for this sale.');
                    return;
                  }
                  setRefundItems(prepared);
                  setRefundReason('');
                  setRefundMethod('');
                  setRefundModalOpen(true);
                }}
              >
                Refund
              </Button>}
              {canEditSale(editSale) && <Button variant="contained" onClick={saveEdit} color="primary">Save Changes</Button>}
            </DialogActions>
          </Dialog>

          <Dialog open={refundModalOpen} onClose={() => setRefundModalOpen(false)} maxWidth="md" fullWidth>
            <DialogTitle sx={{ bgcolor: 'error.main', color: 'white' }}>Process Refund</DialogTitle>
            <DialogContent sx={{ p: 3 }}>
              <Typography variant="body1" sx={{ mb: 2, fontWeight: 600 }}>
                Select quantities to refund for each item. You may refund partially or fully.
              </Typography>
              <Button
                size="small"
                variant="outlined"
                color="error"
                onClick={() => {
                  const copy = refundItems.map(i => ({ ...i, qty: i.maxQty, full: true }));
                  setRefundItems(copy);
                }}
                sx={{ mb: 3 }}
              >
                Refund All Items
              </Button>

              {refundItems.map((ri, idx) => (
                <Paper key={idx} elevation={2} sx={{ p: 2, mb: 2, borderRadius: 2, border: `1px solid ${darkMode ? '#444' : '#e0e0e0'}` }}>
                  <Grid container spacing={2} alignItems="center">
                    <Grid item xs={12} sm={4}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{ri.productName}</Typography>
                      <Typography variant="body2" color="text.secondary">Max: {ri.maxQty} | Price: {currencyPrefix()}{ri.perPiecePrice.toLocaleString()}</Typography>
                    </Grid>
                    <Grid item xs={6} sm={2}>
                      <TextField
                        fullWidth
                        type="number"
                        label="Refund Qty"
                        value={ri.qty === 0 ? '' : ri.qty}
                        onChange={e => {
                          let v = toQuantity(e.target.value);
                          if (v > ri.maxQty) v = ri.maxQty;
                          const copy = [...refundItems];
                          copy[idx] = { ...ri, qty: v, full: v === ri.maxQty };
                          setRefundItems(copy);
                        }}
                        InputProps={{
                          inputProps: { min: 0, max: ri.maxQty, onWheel: e => e.target.blur() },
                        }}
                        sx={{
                          '& input[type=number]::-webkit-inner-spin-button, & input[type=number]::-webkit-outer-spin-button': {
                            WebkitAppearance: 'none',
                            margin: 0
                          },
                          '& input[type=number]': {
                            MozAppearance: 'textfield'
                          }
                        }}
                        size="small"
                      />
                    </Grid>
                    <Grid item xs={6} sm={2}>
                      <Typography variant="body1" sx={{ fontWeight: 600, textAlign: 'center' }}>
                        {currencyPrefix()}{roundMoney((ri.netUnitPrice ?? ri.perPiecePrice) * ri.qty).toLocaleString()}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center' }}>
                        est. after discounts
                      </Typography>
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <FormControlLabel
                        control={
                          <Checkbox
                            size="small"
                            checked={ri.full}
                            onChange={e => {
                              const copy = [...refundItems];
                              copy[idx] = { ...ri, full: e.target.checked, qty: e.target.checked ? ri.maxQty : 0 };
                              setRefundItems(copy);
                            }}
                          />
                        }
                        label="Refund All Quantity"
                      />
                    </Grid>
                  </Grid>
                </Paper>
              ))}

              <TextField
                select
                required
                fullWidth
                label="Refund method"
                value={refundMethod}
                onChange={e => setRefundMethod(e.target.value)}
                helperText="Cash/Bank refunds are limited to what the customer paid. Customer Credit reduces any amount due first; extra credit is tracked as a liability."
                sx={{ mt: 2 }}
              >
                <MenuItem value="Cash">Cash</MenuItem>
                <MenuItem value="Bank">Bank</MenuItem>
                <MenuItem value="Customer Credit">Customer Credit</MenuItem>
              </TextField>
              <TextField
                fullWidth
                label="Reason (optional)"
                value={refundReason || ''}
                onChange={e => setRefundReason(e.target.value)}
                multiline
                rows={3}
                variant="outlined"
                sx={{ mt: 2 }}
              />
            </DialogContent>
            <DialogActions sx={{ p: 2, bgcolor: darkMode ? '#1e1e1e' : '#f5f5f5' }}>
              <Button onClick={() => { setRefundModalOpen(false); setRefundItems([]); }}>Cancel</Button>
              <Button
                variant="contained"
                color="error"
                onClick={async () => {
                  try {
                    if (!editSale) { alert('No sale selected'); return; }
                    const saleRes = await API.get(`/sales/${editSale._id}`, {  });
                    const dbSale = saleRes.data;
                    const origMap = new Map();
                    (dbSale.items || []).forEach(it => { const k = String(it.productId || it._id || ''); origMap.set(k, (origMap.get(k) || 0) + toQuantity(it.quantity)); });
                    const refundedSoFar = new Map();
                    (dbSale.refunds || []).forEach(r => {
                      (r.items || []).forEach(it => {
                        const k = String(it.productId || '');
                        refundedSoFar.set(k, (refundedSoFar.get(k) || 0) + (Number(it.quantity) || 0));
                      });
                    });
                    const payloadItems = [];
                    refundItems.forEach(ri => {
                      const maxRemain = Math.max(0, (origMap.get(String(ri.productId)) || 0) - (refundedSoFar.get(String(ri.productId)) || 0));
                      const qty = Math.min(toQuantity(ri.qty), maxRemain);
                      if (qty > 0) {
                        payloadItems.push({ productId: ri.productId, SKU: ri.SKU, productName: ri.productName, quantity: qty });
                      }
                    });
                    if (payloadItems.length === 0) {
                      alert('No refundable quantity selected');
                      return;
                    }
                    if (!refundMethod) {
                      alert('Select a refund method');
                      return;
                    }
                    const res = await API.post(`/sales/${editSale._id}/refund`, { items: payloadItems, reason: refundReason || 'Refund by seller', refundMethod }, {  });
                    if (res.data && res.data.success) {
                      try { window.dispatchEvent(new CustomEvent('products:changed')); } catch (e) { }
                      try { window.dispatchEvent(new CustomEvent('sales:changed', { detail: { id: editSale._id, tenantId: notificationTenantId } })); } catch (e) { }
                      setRefundModalOpen(false);
                      setRefundItems([]);
                      setEditSale(null);
                      // refresh recent sales
                      try {
                        const r = await API.get('/sales?limit=10', {  });
                        setRecentSales(Array.isArray(r.data) ? (r.data.filter(s => (Number(s.totalQuantity) || Number(s.netAmount) || 0) > 0).slice(0, 10)) : []);
                      } catch (e) { }
                    } else {
                      alert(res.data?.message || 'Refund failed');
                    }
                  } catch (e) {
                    alert(e.response?.data?.message || e.message || 'Refund failed');
                  }
                }}
              >
                Process Refund
              </Button>
            </DialogActions>
          </Dialog>

          <Dialog open={warrantyModalOpen} onClose={() => setWarrantyModalOpen(false)} maxWidth="md" fullWidth>
            <DialogTitle sx={{ bgcolor: 'warning.main', color: 'white' }}>Claim Warranty</DialogTitle>
            <DialogContent sx={{ p: 3 }}>
              {warrantyError && (
                <Box role="alert" sx={{ mb: 2, p: 1.5, bgcolor: darkMode ? '#3d2423' : '#ffebee', borderRadius: 1, borderLeft: '4px solid #d32f2f' }}>
                  <Typography color="error" sx={{ fontWeight: 500 }}>{warrantyError}</Typography>
                </Box>
              )}
              {warrantySlipHtml ? (
                <Alert severity="success">Warranty claim recorded. The slip explains whether the replacement is waiting, issued from StockFlow inventory, or sourced from another shop.</Alert>
              ) : <>
              <Typography variant="body1" sx={{ mb: 2, fontWeight: 600 }}>
                Choose how the customer will receive the replacement. The company warranty request will be recorded for all three options.
              </Typography>
              <RadioGroup value={warrantyFulfillmentMode} onChange={event => setWarrantyFulfillmentMode(event.target.value)} sx={{ mb: 2 }}>
                <FormControlLabel value="own-stock" control={<Radio />} label="Give the customer a replacement from our stock now" />
                <FormControlLabel value="wait-company" control={<Radio />} label="Wait for the company's replacement; give the customer a dated slip" />
                <FormControlLabel value="external-shop" control={<Radio />} label="Buy from another shop and give it to the customer now" />
              </RadioGroup>
              {warrantyFulfillmentMode === 'wait-company' && <TextField
                fullWidth type="date" label="Expected customer collection date" required value={warrantyExpectedDate}
                onChange={e => setWarrantyExpectedDate(e.target.value)}
                InputLabelProps={{ shrink: true }} sx={{ mb: 2 }}
              />}
              {warrantyFulfillmentMode === 'external-shop' && <TextField
                fullWidth required label="Other shop name" value={warrantyExternalShopName}
                onChange={e => setWarrantyExternalShopName(e.target.value)} inputProps={{ maxLength: 160 }} sx={{ mb: 2 }}
              />}
              <TextField fullWidth label="Reason (optional)" value={warrantyReason || ''} onChange={e => setWarrantyReason(e.target.value)} multiline rows={2} variant="outlined" sx={{ mb: 3 }} />
              {warrantyItems.map((it, idx) => (
                <Paper
                  key={`${it.productId || it.SKU || idx}`}
                  elevation={2}
                  sx={{ mb: 2, p: 2, borderRadius: 2, border: `1px solid ${darkMode ? '#444' : '#e0e0e0'}` }}
                >
                  <Grid container spacing={2} alignItems="center">
                    <Grid item xs={12} sm={6}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{it.productName || it.SKU || 'Product'}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        Max Claimable: {it.maxQty}
                        {warrantyFulfillmentMode === 'own-stock' && ` | Available now: ${it.availableStock} pcs`}
                        {it.warrantyUntil && ` | Valid until: ${new Date(it.warrantyUntil).toLocaleDateString()}`}
                      </Typography>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        fullWidth
                        label="Claim Quantity"
                        type="number"
                        value={it.qty || ''}
                        onChange={e => {
                          const val = Math.min(toQuantity(e.target.value), it.maxQty);
                          setWarrantyItems(prev =>
                            prev.map((row, i) => (i === idx ? { ...row, qty: val } : row))
                          );
                        }}
                        InputProps={{
                          inputProps: {
                            onWheel: (e) => e.target.blur(),
                            min: 0,
                            max: it.maxQty
                          }
                        }}
                        sx={{
                          '& input[type=number]::-webkit-inner-spin-button, & input[type=number]::-webkit-outer-spin-button': {
                            WebkitAppearance: 'none',
                            margin: 0
                          },
                          '& input[type=number]': {
                            MozAppearance: 'textfield'
                          }
                        }}
                        size="small"
                      />
                    </Grid>
                    {warrantyFulfillmentMode === 'external-shop' && <Grid item xs={12}>
                      <TextField
                        fullWidth type="number" label={`Price paid per piece at other shop (${currencyPrefix().trim()})`}
                        value={it.externalUnitCost || ''}
                        onChange={event => setWarrantyItems(previous => previous.map((row, rowIndex) => rowIndex === idx ? { ...row, externalUnitCost: event.target.value } : row))}
                        inputProps={{ min: 0.01, step: '0.01' }}
                      />
                    </Grid>}
                  </Grid>
                </Paper>
              ))}
              </>}
            </DialogContent>
            <DialogActions sx={{ p: 2, bgcolor: darkMode ? '#1e1e1e' : '#f5f5f5' }}>
              <Button onClick={() => setWarrantyModalOpen(false)}>{warrantySlipHtml ? 'Done' : 'Cancel'}</Button>
              {warrantySlipHtml ? <Button variant="contained" onClick={() => {
                const printWindow = window.open('', '_blank');
                if (!printWindow) { setWarrantyError('Popup blocked. Allow popups to print the warranty slip.'); return; }
                printWindow.document.write(warrantySlipHtml);
                printWindow.document.close();
                printWindow.onload = () => { printWindow.focus(); printWindow.print(); };
              }}>Print warranty slip</Button> : <Button
                variant="contained"
                color="warning"
                disabled={
                  (warrantyFulfillmentMode === 'wait-company' && !warrantyExpectedDate) ||
                  (warrantyFulfillmentMode === 'external-shop' && (!warrantyExternalShopName.trim() || warrantyItems.some(item => Number(item.qty) > 0 && !(Number(item.externalUnitCost) > 0))))
                }
                onClick={async () => {
                  let slipWindow = null;
                  try {
                    if (!editSale) {
                      alert('No sale selected');
                      return;
                    }
                    const toSend = warrantyItems
                      .filter(i => Number(i.qty) > 0)
                      .map(i => ({
                        productId: i.productId,
                        SKU: i.SKU,
                        quantity: Number(i.qty),
                        externalUnitCost: Number(i.externalUnitCost) || 0
                      }));
                    if (!toSend.length) {
                      setWarrantyError('Please enter at least one quantity to claim.');
                      return;
                    }
                    setWarrantyError('');
                    // Open synchronously during the click gesture so browsers
                    // do not block the print window after the API request.
                    slipWindow = window.open('', '_blank');
                    const result = await API.post(
                      `/sales/${editSale._id}/warranty-claim`,
                      {
                        items: toSend,
                        reason: warrantyReason,
                        fulfillmentMethod: warrantyFulfillmentMode,
                        expectedPickupAt: warrantyExpectedDate || undefined,
                        externalShopName: warrantyExternalShopName.trim() || undefined
                      }
                    );
                    let businessProfile = {};
                    try {
                      const profileResponse = await API.get('/business/profile');
                      businessProfile = profileResponse.data?.profile || profileResponse.data?.businessProfile || profileResponse.data?.business || profileResponse.data || {};
                    } catch { /* cached business details are used if the profile request is unavailable */ }
                    const updatedSale = result.data?.sale || editSale;
                    const savedClaim = updatedSale.warrantyClaims?.[updatedSale.warrantyClaims.length - 1] || {};
                    const slipHtml = generateWarrantySlipHTML({ sale: updatedSale, claim: savedClaim, businessProfile });
                    setWarrantySlipHtml(slipHtml);
                    if (slipWindow && !slipWindow.closed) {
                      slipWindow.document.open();
                      slipWindow.document.write(slipHtml);
                      slipWindow.document.close();
                      setTimeout(() => { slipWindow.focus(); slipWindow.print(); }, 300);
                    } else {
                      setWarrantyError('Claim saved. Your browser blocked automatic printing; use Print warranty slip in this window.');
                    }
                    window.dispatchEvent(new CustomEvent('sales:changed'));
                    if (slipWindow && !slipWindow.closed) setWarrantyError('');
                    setSuccess(warrantyFulfillmentMode === 'wait-company'
                      ? 'Warranty claim recorded. The customer is waiting for the company replacement.'
                      : 'Warranty claim recorded and replacement issued to the customer.');
                  } catch (e) {
                    if (slipWindow && !slipWindow.closed) slipWindow.close();
                    setWarrantyError(e.response?.data?.message || e.response?.data?.error || e.message || 'Failed to process warranty claim');
                  }
                }}
              >
                Process Claim
              </Button>}
            </DialogActions>
          </Dialog>

          {/* Confirm Delete Dialog for edit items */}
          <Dialog open={confirmDeleteIndex !== null} onClose={() => setConfirmDeleteIndex(null)}>
            <DialogTitle>Confirm Delete</DialogTitle>
            <DialogContent>
              <Typography>Are you sure you want to remove Item {confirmDeleteIndex !== null ? confirmDeleteIndex + 1 : ''}?</Typography>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setConfirmDeleteIndex(null)}>Cancel</Button>
              <Button color="error" variant="contained" onClick={() => { removeEditItem(confirmDeleteIndex); setConfirmDeleteIndex(null); }}>Delete</Button>
            </DialogActions>
          </Dialog>

          <Dialog open={printPreviewOpen} onClose={() => setPrintPreviewOpen(false)} maxWidth="sm" fullWidth>
            <DialogTitle>Print Preview</DialogTitle>
            <DialogContent dividers>
              <div ref={previewRef} dangerouslySetInnerHTML={{ __html: printPreviewHtml }} />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setPrintPreviewOpen(false)}>Close</Button>
              <Button onClick={() => {
                const w = window.open('', '_blank');
                if (!w || !w.document) { alert('Popup blocked. Please allow popups or use the browser print.'); return; }
                w.document.write(printPreviewHtml);
                w.document.close();
                setTimeout(() => w.print(), 250);
              }} variant="contained">Print</Button>
            </DialogActions>
          </Dialog>
        </Box>
    </Box>
  );
};

export default SellerSaleEntry;
