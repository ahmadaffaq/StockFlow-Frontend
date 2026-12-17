import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useSelector } from 'react-redux';
import API from '../api/api';
import { hasStaffPermission } from '../utils/staffPermissions';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableFooter,
  Button,
  TextField,
  MenuItem,
  Grid,
  Fade,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Chip,
  Tooltip,
  useTheme,
  useMediaQuery,
  InputAdornment,
  TablePagination,
  Stack,
  Collapse,
  LinearProgress,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import SearchIcon from '@mui/icons-material/Search';
import EditIcon from '@mui/icons-material/Edit';
import PrintIcon from '@mui/icons-material/Print';
import MoneyOffIcon from '@mui/icons-material/MoneyOff';
import CloseIcon from '@mui/icons-material/Close';
import RefreshIcon from '@mui/icons-material/Refresh';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import PointOfSaleOutlinedIcon from '@mui/icons-material/PointOfSaleOutlined';
import { generateInvoiceHTML, generateWarrantySlipHTML } from '../utils/invoiceUtils';
import { getNotificationTenantId, notificationSalesChannel, notificationStorageKey } from '../utils/tenantNotifications';
import { toNumber, toQuantity, roundMoney, saleNetAmount, salePaidAmount, saleDueAmount, startOfLocalDay, endOfLocalDay, localDateKey } from '../utils/money';
import { escapeHtml, formatMoney, getBusinessHeaderHtml } from '../utils/businessProfile';
import { itemsSummary, paymentsOf, refundsOf, warrantyOf } from '../utils/clientStats';
import { downloadReportPdf, pdfDate, pdfMoney } from '../utils/reportPdf';

const productKey = (id) => String(id?._id ?? id ?? '');

// Refunded quantity per sale line. Refunds are recorded by productId, so when the
// same product appears on several lines the refunded quantity is allocated across
// those lines in order instead of being subtracted from every one of them.
const lineRefundedQtys = (sale) => {
  const pending = new Map();
  (sale?.refunds || []).forEach(refund => (refund?.items || []).forEach(refundItem => {
    const key = productKey(refundItem.productId);
    pending.set(key, (pending.get(key) || 0) + toQuantity(refundItem.quantity));
  }));
  return (sale?.items || []).map(item => {
    const key = productKey(item.productId);
    const available = pending.get(key) || 0;
    const used = Math.min(available, toQuantity(item.quantity));
    pending.set(key, available - used);
    return used;
  });
};

const soldQtyAfterRefunds = (sale) => {
  const refunded = lineRefundedQtys(sale);
  return (sale?.items || []).reduce((sum, item, idx) => sum + Math.max(0, toQuantity(item.quantity) - refunded[idx]), 0);
};

// Refundable lines (remaining = sold - already refunded), grouped by product
// because the refund API identifies items by productId.
const buildRefundItems = (sale) => {
  const refunded = lineRefundedQtys(sale);
  const byProduct = new Map();
  (sale?.items || []).forEach((item, idx) => {
    const key = productKey(item.productId);
    if (!key) return;
    const remain = Math.max(0, toQuantity(item.quantity) - refunded[idx]);
    const existing = byProduct.get(key);
    if (existing) {
      existing.maxQty += remain;
    } else {
      byProduct.set(key, {
        productId: key,
        SKU: item.SKU || '',
        productName: item.productName || item.name || '',
        perPiecePrice: toNumber(item.perPiecePrice ?? item.price),
        maxQty: remain,
        qty: 0,
      });
    }
  });
  return Array.from(byProduct.values()).filter(item => item.maxQty > 0);
};

// ─── Sale figures (worked out from the amounts, not the stored status) ───────

const fmt = (value) => toNumber(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const invoiceNo = (sale = {}) => sale.invoiceNumber || (sale._id ? String(sale._id).slice(-6).toUpperCase() : '');
/** Money received on the invoice (never more than its total). */
const paidOnSale = (sale) => Math.min(salePaidAmount(sale), saleNetAmount(sale));
const saleState = (sale) => {
  if (saleDueAmount(sale) <= 0) return 'Paid';
  if (paidOnSale(sale) > 0) return 'Partial';
  return String(sale.paymentStatus || '').toLowerCase() === 'credit' ? 'Credit' : 'Unpaid';
};
const isOverdueSale = (sale, now = new Date()) => {
  if (!sale.dueDate || saleDueAmount(sale) <= 0) return false;
  const due = new Date(sale.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  due.setHours(23, 59, 59, 999);
  return due < now;
};
const STATE_COLOR = { Paid: 'success', Partial: 'warning', Unpaid: 'error', Credit: 'info' };

const SummaryCard = ({ label, value, hint, tone = 'primary', progress }) => (
  <Paper variant="outlined" sx={{ p: { xs: 1.75, sm: 2.25 }, borderRadius: 3, height: '100%', position: 'relative', overflow: 'hidden' }}>
    <Box sx={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, bgcolor: `${tone}.main` }} />
    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase' }}>{label}</Typography>
    <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.15rem', sm: '1.45rem' }, mt: 0.5, lineHeight: 1.2, wordBreak: 'break-word' }}>{value}</Typography>
    {progress !== undefined && <LinearProgress variant="determinate" value={progress} color={tone} sx={{ mt: 1.25, height: 6, borderRadius: 3 }} />}
    {hint && <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.75 }}>{hint}</Typography>}
  </Paper>
);

const DetailLine = ({ label, children }) => (
  <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ py: 0.5 }}>
    <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>{label}</Typography>
    <Typography variant="body2" component="div" sx={{ fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>{children}</Typography>
  </Stack>
);

const SellerSalesReport = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('lg'));
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [expandedId, setExpandedId] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [highlightId, setHighlightId] = useState('');
  const [highlightUntil, setHighlightUntil] = useState(0);
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundItems, setRefundItems] = useState([]);
  const [refundReason, setRefundReason] = useState('');
  const [refundMethod, setRefundMethod] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printPreviewHtml, setPrintPreviewHtml] = useState('');
  const products = useSelector(state => (state?.products?.items) ?? []);
  const isAdmin = useSelector((state) => state.auth.role === 'admin');
  const isSeller = useSelector((state) => state.auth.role === 'staff');
  const currentUser = useSelector((state) => state.auth.user);
  const notificationTenantId = getNotificationTenantId(currentUser);
  const canProcessRefund = hasStaffPermission(currentUser, 'refunds', ['create', 'update']);
  const canClaimWarranty = hasStaffPermission(currentUser, 'warrantyClaims', ['create', 'update']);
  const currentUserId = String(currentUser?._id || currentUser?.id || '');
  const canEditSale = useCallback((sale) => {
    if (isAdmin) return true;
    const saleOwnerId = String(sale?.sellerId?._id || sale?.sellerId?.id || sale?.sellerId || '');
    return isSeller && currentUserId !== '' && saleOwnerId === currentUserId && hasStaffPermission(currentUser, 'sales', 'update');
  }, [isAdmin, isSeller, currentUserId, currentUser]);
  const canManageSaleActions = useCallback((sale) => {
    if (canEditSale(sale)) return true;
    const saleOwnerId = String(sale?.sellerId?._id || sale?.sellerId?.id || sale?.sellerId || '');
    return isSeller && currentUserId !== '' && saleOwnerId === currentUserId && (canProcessRefund || canClaimWarranty);
  }, [canEditSale, isSeller, currentUserId, canProcessRefund, canClaimWarranty]);

  const fetchSales = useCallback(async () => {
    try {
      const res = await API.get('/sales', {  });
      setSales(res.data);
      // Handle deep-link highlight
      const params = new URLSearchParams(window.location.search);
      const highlight = params.get('highlight');
      if (highlight) {
        const match = res.data.find(s => s._id === highlight || String(s.invoiceNumber) === highlight);
        if (match) {
          setHighlightId(match._id);
          setHighlightUntil(Date.now() + 6000); // blink for 6s
          setTimeout(() => {
            const el = document.getElementById(`sale-${match._id}`);
            if (el && typeof el.scrollIntoView === 'function') {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 100);
          // Clear highlight after the blink period
          setTimeout(() => setHighlightId(''), 6000);
        }
      }
    } catch {
      setSales([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleIncomingNotif = useCallback((n) => {
    if (!n) return;
    const id = n.id || n;
    if (!id) return;
    // Refresh data and highlight the incoming sale
    fetchSales();
    setHighlightId(id);
    setHighlightUntil(Date.now() + 6000);
    setTimeout(() => {
      const el = document.getElementById(`sale-${id}`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);
    // clear after blink
    setTimeout(() => setHighlightId(''), 6000);
  }, [fetchSales]);

  const onCleared = useCallback(() => {
    fetchSales();
    setHighlightId('');
  }, [fetchSales]);

  const onChanged = useCallback((e) => {
    if (e?.detail?.tenantId && e.detail.tenantId !== notificationTenantId) return;
    // If the event carries an id, use it to highlight directly
    try { if (e?.detail?.id) handleIncomingNotif(e.detail.id); } catch { }
    fetchSales();
  }, [fetchSales, handleIncomingNotif, notificationTenantId]);

  const onStorage = useCallback((e) => {
    if (!notificationTenantId) return;
    const changedKey = notificationStorageKey(notificationTenantId, 'sales', 'changed');
    const latestKey = notificationStorageKey(notificationTenantId, 'sales', 'latest');
    if (e.key === changedKey) { fetchSales(); return; }
    if (e.key === latestKey) {
      try { const raw = localStorage.getItem(latestKey); if (raw) handleIncomingNotif(JSON.parse(raw)); } catch { }
    }
  }, [fetchSales, handleIncomingNotif, notificationTenantId]);

  const onLatest = useCallback((e) => { try { if (e?.detail && (!e.detail.tenantId || e.detail.tenantId === notificationTenantId)) handleIncomingNotif(e.detail); } catch { } }, [handleIncomingNotif, notificationTenantId]);

  useEffect(() => {
    fetchSales();

    // BroadcastChannel for fast cross-tab delivery
    let ch = null;
    try {
      if (window.BroadcastChannel) {
        if (!notificationTenantId) return;
        ch = new BroadcastChannel(notificationSalesChannel(notificationTenantId));
        ch.onmessage = (ev) => { if (ev?.data?.notif) handleIncomingNotif(ev.data.notif); };
      }
    } catch { }

    window.addEventListener('sales:changed', onChanged);
    window.addEventListener('sales:latest', onLatest);
    window.addEventListener('sales:cleared', onCleared);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', fetchSales);
    return () => {
      window.removeEventListener('sales:changed', onChanged);
      window.removeEventListener('sales:latest', onLatest);
      window.removeEventListener('sales:cleared', onCleared);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', fetchSales);
      try { if (ch) ch.close(); } catch { }
    };
  }, [fetchSales, handleIncomingNotif, onCleared, onChanged, onStorage, onLatest, notificationTenantId]);

  const productsById = useMemo(() => new Map(products.map((p) => [productKey(p._id), p])), [products]);

  const filteredSales = useMemo(() => {
    const q = (search || '').toString().trim().toLowerCase();
    return sales.filter(sale => {
      const matchesSearch = !q || (
        (sale.items || []).some(i => String(i.productName || '').toLowerCase().includes(q) || String(i.SKU || '').toLowerCase().includes(q)) ||
        (sale.cashierName || '').toLowerCase().includes(q) ||
        (sale.customerName || '').toLowerCase().includes(q) ||
        (sale.customerContact || '').toLowerCase().includes(q) ||
        String(sale.invoiceNumber || '').toLowerCase().includes(q) ||
        (sale._id || '').toLowerCase().includes(q) ||
        (sale.paymentStatus || '').toLowerCase().includes(q) ||
        saleState(sale).toLowerCase().includes(q)
      );
      const matchesStatus = !status || (status === 'Overdue' ? isOverdueSale(sale) : saleState(sale) === status);
      const created = new Date(sale.createdAt);
      const matchesStart = !startDate || created >= startOfLocalDay(startDate);
      const matchesEnd = !endDate || created <= endOfLocalDay(endDate);
      const hasActive = (Number(sale.totalQuantity) || Number(sale.netAmount) || 0) > 0;
      return hasActive && matchesSearch && matchesStatus && matchesStart && matchesEnd;
    });
  }, [sales, search, status, startDate, endDate]);

  useEffect(() => { setPage(0); setExpandedId(null); }, [search, status, startDate, endDate]);

  const totals = useMemo(() => {
    const t = { revenue: 0, collected: 0, due: 0, overdue: 0, qty: 0, discount: 0, invoices: filteredSales.length, dueInvoices: 0, refundedInvoices: 0, customers: new Set() };
    filteredSales.forEach((sale) => {
      t.revenue += saleNetAmount(sale);
      t.collected += paidOnSale(sale);
      const due = saleDueAmount(sale);
      t.due += due;
      if (due > 0) t.dueInvoices += 1;
      if (isOverdueSale(sale)) t.overdue += due;
      t.qty += soldQtyAfterRefunds(sale);
      t.discount += toNumber(sale.discountAmount);
      if ((sale.refunds || []).length) t.refundedInvoices += 1;
      t.customers.add(String(sale.customerId || sale.customerName || 'walk-in').trim().toLowerCase());
    });
    ['revenue', 'collected', 'due', 'overdue', 'discount'].forEach((k) => { t[k] = roundMoney(t[k]); });
    return t;
  }, [filteredSales]);
  const collectedShare = totals.revenue > 0 ? Math.min(100, Math.round((totals.collected / totals.revenue) * 100)) : 0;

  const periodLabel = startDate || endDate ? `${startDate || 'start'} to ${endDate || 'today'}` : 'All dates';

  const handlePrintReport = useCallback(() => {
    const rows = filteredSales;
    const cell = (value, cls = '') => `<td${cls ? ` class="${cls}"` : ''}>${escapeHtml(value)}</td>`;
    const rowsHtml = rows.map((r, idx) => `
      <tr>
        ${cell(idx + 1, 'c')}
        ${cell(invoiceNo(r), 'b')}
        ${cell(new Date(r.createdAt).toLocaleDateString())}
        ${cell(r.customerName || 'Walk-in')}
        ${cell(itemsSummary(r))}
        ${cell(soldQtyAfterRefunds(r), 'r')}
        ${cell(fmt(saleNetAmount(r)), 'r b')}
        ${cell(fmt(paidOnSale(r)), 'r')}
        ${cell(fmt(saleDueAmount(r)), 'r')}
        ${cell(fmt(r.discountAmount), 'r')}
        ${cell(saleState(r))}
      </tr>`).join('');
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>My sales report</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; color: #222; margin: 24px; font-size: 11.5px; }
        .head { display: flex; justify-content: space-between; border-bottom: 3px solid #1976d2; padding-bottom: 10px; margin-bottom: 12px; }
        .head h1 { font-size: 18px; margin: 0 0 4px; color: #0d47a1; }
        .head p { margin: 2px 0; color: #555; }
        .title { text-align: right; } .title h2 { margin: 0; color: #0d47a1; font-size: 18px; }
        .cards { display: flex; gap: 8px; margin-bottom: 12px; }
        .card { flex: 1; border: 1px solid #e3e6ee; border-radius: 6px; padding: 8px 10px; }
        .card span { display: block; color: #666; font-size: 10px; text-transform: uppercase; }
        .card b { font-size: 14px; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #1976d2; color: #fff; text-align: left; padding: 6px 7px; font-size: 10.5px; }
        td { padding: 5px 7px; border-bottom: 1px solid #e4e7ee; vertical-align: top; }
        tr:nth-child(even) td { background: #f8f9fc; }
        tfoot td { font-weight: bold; background: #e3f2fd; border-top: 2px solid #1976d2; }
        .r { text-align: right; } .c { text-align: center; } .b { font-weight: bold; }
        @media print { body { margin: 10mm; } tr { page-break-inside: avoid; } }
      </style></head><body>
      <div class="head"><div>${getBusinessHeaderHtml()}</div>
        <div class="title"><h2>MY SALES REPORT</h2><p>${escapeHtml(periodLabel)}${status ? ` · ${escapeHtml(status)}` : ''}</p><p>Generated ${escapeHtml(new Date().toLocaleString())}</p></div></div>
      <div class="cards">
        <div class="card"><span>Sales</span><b>${escapeHtml(formatMoney(totals.revenue))}</b><br/>${totals.invoices} invoices · ${totals.qty} pcs</div>
        <div class="card"><span>Collected</span><b>${escapeHtml(formatMoney(totals.collected))}</b><br/>${collectedShare}% of sales</div>
        <div class="card"><span>Still due</span><b>${escapeHtml(formatMoney(totals.due))}</b><br/>${totals.dueInvoices} invoices</div>
        <div class="card"><span>Discounts</span><b>${escapeHtml(formatMoney(totals.discount))}</b><br/>given on these invoices</div>
      </div>
      <table><thead><tr>
        <th class="c">#</th><th>Invoice</th><th>Date</th><th>Customer</th><th>Items</th>
        <th class="r">Qty</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Due</th><th class="r">Discount</th><th>Status</th>
      </tr></thead>
      <tbody>${rowsHtml || '<tr><td colspan="11" class="c">No sales match these filters.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="5" class="r">Total · ${rows.length} invoices</td>
        <td class="r">${totals.qty}</td><td class="r">${escapeHtml(fmt(totals.revenue))}</td><td class="r">${escapeHtml(fmt(totals.collected))}</td>
        <td class="r">${escapeHtml(fmt(totals.due))}</td><td class="r">${escapeHtml(fmt(totals.discount))}</td><td></td></tr></tfoot></table>
      </body></html>`;
    const w = window.open('', '_blank');
    if (!w || !w.document) { alert('Popup blocked. Allow popups to print.'); return; }
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 250);
  }, [filteredSales, totals, collectedShare, periodLabel, status]);

  const handleDownloadPdf = useCallback(() => {
    downloadReportPdf({
      title: 'My sales report',
      subtitle: `${periodLabel}${status ? ` · ${status}` : ''}`,
      orientation: 'landscape',
      fileName: 'my-sales-report',
      summary: [
        { label: 'Sales', value: pdfMoney(totals.revenue) },
        { label: 'Collected', value: pdfMoney(totals.collected), tone: 'good' },
        { label: 'Still due', value: pdfMoney(totals.due), tone: totals.due > 0 ? 'bad' : undefined },
        { label: 'Discounts', value: pdfMoney(totals.discount) },
      ],
      sections: [{
        head: ['Invoice', 'Date', 'Customer', 'Items', 'Qty', 'Total', 'Paid', 'Due', 'Discount', 'Status'],
        body: filteredSales.map((r) => [
          `#${invoiceNo(r)}`, pdfDate(r.createdAt), r.customerName || 'Walk-in', itemsSummary(r),
          String(soldQtyAfterRefunds(r)), pdfMoney(saleNetAmount(r)), pdfMoney(paidOnSale(r)), pdfMoney(saleDueAmount(r)),
          pdfMoney(r.discountAmount), saleState(r),
        ]),
        foot: [`Total · ${filteredSales.length}`, '', '', '', String(totals.qty), pdfMoney(totals.revenue), pdfMoney(totals.collected), pdfMoney(totals.due), pdfMoney(totals.discount), ''],
        money: [4, 5, 6, 7, 8],
      }],
      note: 'Totals are after discounts and refunds.',
    });
  }, [filteredSales, totals, periodLabel, status]);

  const handleViewInvoice = useCallback((sale) => {
    const html = generateInvoiceHTML(sale, products);
    setPrintPreviewHtml(html);
    setPrintPreviewOpen(true);
  }, [products]);

  const handleReprintWarrantySlip = useCallback(async (sale) => {
    const claim = (sale.warrantyClaims || []).slice(-1)[0];
    if (!claim) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) { window.alert('Popup blocked. Allow popups to print the warranty slip.'); return; }
    try {
      let businessProfile = {};
      try {
        const response = await API.get('/business/profile');
        businessProfile = response.data?.profile || response.data?.businessProfile || response.data?.business || response.data || {};
      } catch { /* use tenant profile cached in the browser */ }
      printWindow.document.open();
      printWindow.document.write(generateWarrantySlipHTML({ sale, claim, businessProfile }));
      printWindow.document.close();
      setTimeout(() => { printWindow.focus(); printWindow.print(); }, 300);
    } catch (error) {
      if (!printWindow.closed) printWindow.close();
      window.alert(error.message || 'Could not open the warranty slip.');
    }
  }, []);

  const handleRefundClick = useCallback((sale) => {
    const prepared = buildRefundItems(sale);
    if (prepared.length === 0) {
      alert('No refundable quantity remaining for this sale.');
      return;
    }
    setRefundItems(prepared);
    setRefundTarget(sale);
    setRefundMethod('');
    setRefundReason('');
    setRefundModalOpen(true);
  }, []);

  const handleProcessRefund = async () => {
    try {
      const payloadItems = (refundItems || []).filter(i => (Number(i.qty) || 0) > 0).map(i => ({ productId: i.productId, SKU: i.SKU, productName: i.productName, quantity: Number(i.qty) }));
      if (payloadItems.length === 0) { alert('Select at least one item to refund'); return; }
      if (!refundMethod) { alert('Select a refund method'); return; }
      const res = await API.post(`/sales/${refundTarget._id}/refund`, { items: payloadItems, reason: refundReason, refundMethod }, {  });
      if (res.data && res.data.success) {
        try { window.dispatchEvent(new CustomEvent('products:changed')); } catch { }
        try { window.dispatchEvent(new CustomEvent('sales:changed', { detail: { id: refundTarget._id } })); } catch { }
        setRefundModalOpen(false);
        await fetchSales();
      } else {
        alert(res.data?.message || 'Refund failed');
      }
    } catch (e) {
      alert(e.response?.data?.message || e.message || 'Refund failed');
    }
  };

  const setQuickRange = (key) => {
    const today = new Date();
    const key2 = localDateKey(today);
    if (key === 'all') { setStartDate(''); setEndDate(''); return; }
    if (key === 'today') { setStartDate(key2); setEndDate(key2); return; }
    if (key === '7d') { const d = new Date(today); d.setDate(d.getDate() - 6); setStartDate(localDateKey(d)); setEndDate(key2); return; }
    if (key === 'month') { setStartDate(localDateKey(new Date(today.getFullYear(), today.getMonth(), 1))); setEndDate(key2); }
  };
  const activeRange = (() => {
    const today = localDateKey(new Date());
    if (!startDate && !endDate) return 'all';
    if (endDate !== today) return '';
    if (startDate === today) return 'today';
    const d = new Date(); d.setDate(d.getDate() - 6);
    if (startDate === localDateKey(d)) return '7d';
    const now = new Date();
    if (startDate === localDateKey(new Date(now.getFullYear(), now.getMonth(), 1))) return 'month';
    return '';
  })();
  const hasFilters = Boolean(search || status || startDate || endDate);
  const clearFilters = () => { setSearch(''); setStatus(''); setStartDate(''); setEndDate(''); };

  const pageSales = filteredSales.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  // ── Pieces ──────────────────────────────────────────────────────────────

  const highlightSx = (sale) => (highlightId && sale._id === highlightId && Date.now() < highlightUntil ? {
    animation: 'saleBlink 1s linear 5',
    '@keyframes saleBlink': {
      '0%, 100%': { backgroundColor: 'transparent' },
      '50%': { backgroundColor: alpha(theme.palette.warning.main, 0.25) },
    },
  } : {});

  const editedChip = (sale) => (sale.edited ? (
    <Tooltip title={sale.editedAt || sale.updatedAt ? `Edited on ${new Date(sale.editedAt || sale.updatedAt).toLocaleString()}` : 'This sale has been edited'}>
      <Chip label="Edited" size="small" color="info" variant="outlined" sx={{ height: 18, fontSize: '0.65rem', ml: 0.75 }} />
    </Tooltip>
  ) : null);

  const stateChip = (sale) => {
    const state = saleState(sale);
    return (
      <Stack spacing={0.5} alignItems="flex-start">
        <Chip label={state} size="small" color={STATE_COLOR[state] || 'default'} sx={{ fontWeight: 700 }} />
        {isOverdueSale(sale) && <Typography variant="caption" sx={{ color: 'error.main', fontWeight: 700 }}>Overdue</Typography>}
        {(sale.refunds || []).length > 0 && <Typography variant="caption" sx={{ color: 'info.main', fontWeight: 700 }}>Refunded</Typography>}
      </Stack>
    );
  };

  const paidCell = (sale) => {
    const net = saleNetAmount(sale);
    const share = net > 0 ? Math.min(100, Math.round((paidOnSale(sale) / net) * 100)) : 100;
    return (
      <Box sx={{ minWidth: 92 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatMoney(paidOnSale(sale))}</Typography>
        <LinearProgress variant="determinate" value={share} color={share >= 100 ? 'success' : 'primary'} sx={{ mt: 0.5, height: 4, borderRadius: 2 }} />
      </Box>
    );
  };

  const actions = (sale) => (
    <Stack direction="row" spacing={0.25} justifyContent="flex-end">
      <Tooltip title="View invoice">
        <IconButton size="small" color="primary" onClick={(e) => { e.stopPropagation(); handleViewInvoice(sale); }} aria-label={`View invoice ${invoiceNo(sale)}`}>
          <ReceiptLongOutlinedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      {canManageSaleActions(sale) && (
        <Tooltip title={canEditSale(sale) ? 'Edit sale' : 'Manage refund / warranty'}>
          <IconButton
            size="small"
            onClick={(e) => { e.stopPropagation(); window.location.href = `/seller/sale-entry?edit=${encodeURIComponent(sale._id)}`; }}
            aria-label={`${canEditSale(sale) ? 'Edit sale' : 'Manage refund or warranty for'} ${invoiceNo(sale)}`}
          >
            <EditIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
      {canProcessRefund && (
        <Tooltip title="Refund items">
          <IconButton size="small" color="error" onClick={(e) => { e.stopPropagation(); handleRefundClick(sale); }} aria-label={`Refund ${invoiceNo(sale)}`}>
            <MoneyOffIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Stack>
  );

  const details = (sale) => {
    const refundedByLine = lineRefundedQtys(sale);
    const payments = paymentsOf([sale]);
    const refunds = refundsOf([sale]);
    const warranty = warrantyOf(sale, productsById);
    return (
      <Grid container spacing={2}>
        <Grid item xs={12} lg={6}>
          <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>Items</Typography>
          <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
            {(sale.items || []).map((item, i) => {
              const refunded = refundedByLine[i] || 0;
              const kept = Math.max(0, toQuantity(item.quantity) - refunded);
              return (
                <Stack key={`${productKey(item.productId)}-${i}`} direction="row" justifyContent="space-between" spacing={2} sx={{ px: 1.5, py: 1, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{item.productName || item.SKU || 'Item'}</Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {kept} × {formatMoney(item.perPiecePrice)}{refunded ? ` · ${refunded} refunded` : ''}{item.SKU ? ` · ${item.SKU}` : ''}
                    </Typography>
                  </Box>
                  <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatMoney(kept * toNumber(item.perPiecePrice))}</Typography>
                </Stack>
              );
            })}
          </Box>
          <Box sx={{ mt: 1, px: 0.5 }}>
            {toNumber(sale.discountAmount) > 0 && <DetailLine label="Discount">− {formatMoney(sale.discountAmount)}</DetailLine>}
            <DetailLine label={<b>Invoice total</b>}><b>{formatMoney(saleNetAmount(sale))}</b></DetailLine>
          </Box>
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>Payments</Typography>
          <DetailLine label="Method">{sale.paymentMethod || '-'}</DetailLine>
          {payments.map((payment, i) => (
            <DetailLine key={i} label={`${payment.kind} · ${payment.date ? payment.date.toLocaleDateString() : '-'}`}>{formatMoney(payment.amount)}</DetailLine>
          ))}
          {!payments.length && <Typography variant="body2" sx={{ color: 'text.secondary', py: 0.5 }}>Nothing paid yet.</Typography>}
          <DetailLine label="Still due"><Box component="span" sx={{ color: saleDueAmount(sale) > 0 ? 'error.main' : 'success.main' }}>{formatMoney(saleDueAmount(sale))}</Box></DetailLine>
          {sale.dueDate && <DetailLine label="Due date">{new Date(sale.dueDate).toLocaleDateString()}</DetailLine>}
          {refunds.map((refund, i) => (
            <DetailLine key={`r${i}`} label={`Refund · ${refund.date ? refund.date.toLocaleDateString() : '-'}`}>
              <Box component="span" sx={{ color: 'info.main' }}>{formatMoney(refund.amount)}</Box>
            </DetailLine>
          ))}
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>Sale</Typography>
          <DetailLine label="Customer">{sale.customerName || 'Walk-in'}</DetailLine>
          {sale.customerContact && <DetailLine label="Phone">{sale.customerContact}</DetailLine>}
          {sale.cashierName && <DetailLine label="Cashier">{sale.cashierName}</DetailLine>}
          <DetailLine label="Date">{new Date(sale.createdAt).toLocaleString()}</DetailLine>
          <DetailLine label="Warranty">
            {warranty?.until
              ? <Box component="span" sx={{ color: warranty.active ? 'success.main' : 'text.secondary' }}>{warranty.active ? 'Until' : 'Ended'} {warranty.until.toLocaleDateString()}</Box>
              : 'None'}
          </DetailLine>
          {warranty?.claims?.map((claim) => <DetailLine key={claim.name} label="Claimed">{claim.name} × {claim.quantity}</DetailLine>)}
          {(sale.warrantyClaims || []).length > 0 && (
            <Button size="small" startIcon={<PrintIcon />} onClick={() => handleReprintWarrantySlip(sale)} sx={{ mt: 0.5 }}>Reprint warranty slip</Button>
          )}
        </Grid>
      </Grid>
    );
  };

  const emptyState = (
    <Box sx={{ py: 7, textAlign: 'center', px: 2 }}>
      <PointOfSaleOutlinedIcon sx={{ fontSize: 44, color: 'text.disabled' }} />
      <Typography sx={{ fontWeight: 700, mt: 1 }}>{loading ? 'Loading sales…' : sales.length ? 'No sales match these filters' : 'No sales yet'}</Typography>
      {!loading && sales.length > 0 && <Button sx={{ mt: 1.5 }} onClick={clearFilters} startIcon={<FilterAltOffIcon />}>Clear filters</Button>}
    </Box>
  );

  return (
    <Fade in timeout={300}>
      <Box sx={{ width: '100%', minWidth: 0, boxSizing: 'border-box', px: { xs: 0.5, sm: 1, md: 2 }, py: { xs: 1, md: 2 } }}>

        {/* Header */}
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} sx={{ mb: 2.5 }}>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.2 }}>My sales</Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>Your invoices: what you sold, what was collected and what is still due.</Typography>
          </Box>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
            <Tooltip title="Refresh">
              <IconButton onClick={() => { setLoading(true); fetchSales(); }} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh">
                <RefreshIcon />
              </IconButton>
            </Tooltip>
            <Button variant="outlined" startIcon={<PrintIcon />} onClick={handlePrintReport} disabled={!filteredSales.length}>Print</Button>
            <Button variant="outlined" startIcon={<PictureAsPdfOutlinedIcon />} onClick={handleDownloadPdf} disabled={!filteredSales.length}>PDF</Button>
          </Stack>
        </Stack>

        {/* Summary */}
        <Grid container spacing={{ xs: 1.5, md: 2 }} sx={{ mb: 2.5 }}>
          <Grid item xs={6} lg={3}>
            <SummaryCard label="Sales" value={formatMoney(totals.revenue)} hint={`${totals.invoices} invoice${totals.invoices === 1 ? '' : 's'} · ${totals.qty} pcs · ${totals.customers.size} customer${totals.customers.size === 1 ? '' : 's'}`} />
          </Grid>
          <Grid item xs={6} lg={3}>
            <SummaryCard label="Collected" value={formatMoney(totals.collected)} progress={collectedShare} hint={`${collectedShare}% of sales`} tone="success" />
          </Grid>
          <Grid item xs={6} lg={3}>
            <SummaryCard
              label="Still due"
              value={formatMoney(totals.due)}
              hint={totals.overdue > 0 ? `${formatMoney(totals.overdue)} overdue` : `${totals.dueInvoices} invoice${totals.dueInvoices === 1 ? '' : 's'} open`}
              tone={totals.overdue > 0 ? 'error' : 'warning'}
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <SummaryCard
              label="Discounts"
              value={formatMoney(totals.discount)}
              hint={totals.refundedInvoices ? `${totals.refundedInvoices} invoice${totals.refundedInvoices === 1 ? '' : 's'} with refunds` : 'Given on these invoices'}
              tone="info"
            />
          </Grid>
        </Grid>

        {/* Filters */}
        <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 3, mb: 2 }}>
          <Grid container spacing={1.5} alignItems="center">
            <Grid item xs={12} md={6} lg={5}>
              <TextField
                fullWidth size="small" placeholder="Search invoice, customer, phone, product, cashier…" value={search}
                onChange={e => setSearch(e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
              />
            </Grid>
            <Grid item xs={12} sm={4} md={6} lg={2}>
              <TextField select fullWidth size="small" label="Payment" value={status} onChange={e => setStatus(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {['Paid', 'Partial', 'Unpaid', 'Credit', 'Overdue'].map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={4} md={5} lg={2}>
              <TextField fullWidth size="small" type="date" label="From" value={startDate} onChange={e => setStartDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={6} sm={4} md={5} lg={2}>
              <TextField fullWidth size="small" type="date" label="To" value={endDate} onChange={e => setEndDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} md={2} lg={1}>
              <Button fullWidth onClick={clearFilters} disabled={!hasFilters} startIcon={<FilterAltOffIcon />}>Clear</Button>
            </Grid>
            <Grid item xs={12}>
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                {[['today', 'Today'], ['7d', 'Last 7 days'], ['month', 'This month'], ['all', 'All time']].map(([key, label]) => (
                  <Chip key={key} label={label} size="small" clickable color={activeRange === key ? 'primary' : 'default'} variant={activeRange === key ? 'filled' : 'outlined'} onClick={() => setQuickRange(key)} />
                ))}
              </Stack>
            </Grid>
          </Grid>
        </Paper>

        {/* List */}
        {isMobile ? (
          <Stack spacing={1.5}>
            {pageSales.map((sale) => {
              const open = expandedId === sale._id;
              return (
                <Paper key={sale._id} id={`sale-${sale._id}`} variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', ...highlightSx(sale) }}>
                  <Box onClick={() => setExpandedId(open ? null : sale._id)} sx={{ p: 2, cursor: 'pointer' }}>
                    <Stack direction="row" justifyContent="space-between" spacing={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 800 }} noWrap>{sale.customerName || 'Walk-in'}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          #{invoiceNo(sale)} · {new Date(sale.createdAt).toLocaleDateString()}{sale.cashierName ? ` · ${sale.cashierName}` : ''}
                        </Typography>
                        {editedChip(sale)}
                      </Box>
                      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                        <Typography sx={{ fontWeight: 800 }}>{formatMoney(saleNetAmount(sale))}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{soldQtyAfterRefunds(sale)} pcs</Typography>
                      </Box>
                    </Stack>
                    <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }} noWrap>{itemsSummary(sale)}</Typography>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-end" spacing={2} sx={{ mt: 1.25 }}>
                      <Box sx={{ flexGrow: 1 }}>{paidCell(sale)}</Box>
                      <Box sx={{ textAlign: 'right' }}>
                        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Due</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: saleDueAmount(sale) > 0 ? 'error.main' : 'success.main' }}>{formatMoney(saleDueAmount(sale))}</Typography>
                      </Box>
                      {stateChip(sale)}
                    </Stack>
                  </Box>
                  <Collapse in={open} unmountOnExit><Box sx={{ px: 2, pb: 2 }}>{details(sale)}</Box></Collapse>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 1, py: 0.5, borderTop: 1, borderColor: 'divider' }}>
                    <Button size="small" onClick={() => setExpandedId(open ? null : sale._id)} endIcon={<KeyboardArrowDownIcon sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />}>
                      {open ? 'Hide details' : 'Details'}
                    </Button>
                    {actions(sale)}
                  </Stack>
                </Paper>
              );
            })}
            {!pageSales.length && <Paper variant="outlined" sx={{ borderRadius: 3 }}>{emptyState}</Paper>}
            {pageSales.length > 0 && (
              <Paper variant="outlined" sx={{ borderRadius: 3, px: 2, py: 1.25, bgcolor: 'action.hover' }}>
                <Typography variant="body2" sx={{ fontWeight: 800 }}>Total · {filteredSales.length} invoice{filteredSales.length === 1 ? '' : 's'} · {totals.qty} pcs</Typography>
                <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" sx={{ mt: 0.5 }}>
                  <Typography variant="body2">Sales <b>{formatMoney(totals.revenue)}</b></Typography>
                  <Typography variant="body2">Paid <b>{formatMoney(totals.collected)}</b></Typography>
                  <Typography variant="body2">Due <Box component="b" sx={{ color: totals.due > 0 ? 'error.main' : 'inherit' }}>{formatMoney(totals.due)}</Box></Typography>
                </Stack>
              </Paper>
            )}
          </Stack>
        ) : (
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
            <Table size="small" sx={{ '& td, & th': { px: 1.5 }, '& th': { fontWeight: 800, color: 'text.secondary', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: 0.3, whiteSpace: 'nowrap', py: 1.5 } }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" />
                  <TableCell>Invoice</TableCell>
                  <TableCell>Customer</TableCell>
                  <TableCell>Items</TableCell>
                  <TableCell>Cashier</TableCell>
                  <TableCell align="right">Total</TableCell>
                  <TableCell>Paid</TableCell>
                  <TableCell align="right">Due</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageSales.map((sale) => {
                  const open = expandedId === sale._id;
                  const due = saleDueAmount(sale);
                  const lines = sale.items || [];
                  return (
                    <React.Fragment key={sale._id}>
                      <TableRow
                        hover id={`sale-${sale._id}`}
                        onClick={() => setExpandedId(open ? null : sale._id)}
                        sx={{ cursor: 'pointer', '& > td': { borderBottom: open ? 0 : undefined, py: 1.25 }, ...highlightSx(sale) }}
                      >
                        <TableCell padding="checkbox">
                          <IconButton size="small" aria-label={open ? 'Hide details' : 'Show details'}>
                            <KeyboardArrowDownIcon fontSize="small" sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />
                          </IconButton>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" component="div" sx={{ fontWeight: 700 }}>#{invoiceNo(sale)}{editedChip(sale)}</Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {new Date(sale.createdAt).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}, {new Date(sale.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ maxWidth: 220 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{sale.customerName || 'Walk-in'}</Typography>
                          {sale.customerContact && <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap component="div">{sale.customerContact}</Typography>}
                        </TableCell>
                        <TableCell sx={{ maxWidth: 300 }}>
                          <Typography variant="body2" noWrap title={itemsSummary(sale)}>
                            {lines[0]?.productName || lines[0]?.SKU || '-'}{lines.length > 1 ? ` +${lines.length - 1} more` : ''}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>{soldQtyAfterRefunds(sale)} pcs</Typography>
                        </TableCell>
                        <TableCell sx={{ maxWidth: 160 }}>
                          <Typography variant="body2" noWrap>{sale.cashierName || '-'}</Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 800 }}>{formatMoney(saleNetAmount(sale))}</Typography>
                          {toNumber(sale.discountAmount) > 0 && <Typography variant="caption" sx={{ color: 'warning.main' }}>−{formatMoney(sale.discountAmount)}</Typography>}
                        </TableCell>
                        <TableCell>{paidCell(sale)}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, color: due > 0 ? 'error.main' : 'text.disabled' }}>{due > 0 ? formatMoney(due) : '—'}</Typography>
                        </TableCell>
                        <TableCell>{stateChip(sale)}</TableCell>
                        <TableCell align="right">{actions(sale)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={10} sx={{ py: 0, borderBottom: open ? undefined : 0 }}>
                          <Collapse in={open} unmountOnExit><Box sx={{ py: 2, px: { md: 1 } }}>{details(sale)}</Box></Collapse>
                        </TableCell>
                      </TableRow>
                    </React.Fragment>
                  );
                })}
                {!pageSales.length && <TableRow><TableCell colSpan={10} sx={{ borderBottom: 0 }}>{emptyState}</TableCell></TableRow>}
              </TableBody>
              {pageSales.length > 0 && (
                <TableFooter>
                  <TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', bgcolor: 'action.hover', whiteSpace: 'nowrap' } }}>
                    <TableCell colSpan={5}>Total · {filteredSales.length} invoice{filteredSales.length === 1 ? '' : 's'} · {totals.qty} pcs</TableCell>
                    <TableCell align="right">{formatMoney(totals.revenue)}</TableCell>
                    <TableCell>{formatMoney(totals.collected)}</TableCell>
                    <TableCell align="right">{formatMoney(totals.due)}</TableCell>
                    <TableCell colSpan={2} />
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </TableContainer>
        )}

        {filteredSales.length > 0 && (
          <TablePagination
            component="div"
            count={filteredSales.length}
            page={page}
            onPageChange={(e, newPage) => { setPage(newPage); setExpandedId(null); }}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(0); }}
            rowsPerPageOptions={[10, 25, 50]}
            labelRowsPerPage={isPhone ? 'Rows' : 'Rows per page'}
          />
        )}

        {/* Invoice preview */}
        <Dialog open={printPreviewOpen} onClose={() => setPrintPreviewOpen(false)} maxWidth="sm" fullWidth fullScreen={isPhone} PaperProps={{ sx: { borderRadius: isPhone ? 0 : 3 } }}>
          <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ReceiptLongOutlinedIcon color="primary" />
            <Box sx={{ flexGrow: 1, fontWeight: 800 }}>Invoice preview</Box>
            <IconButton onClick={() => setPrintPreviewOpen(false)} aria-label="Close"><CloseIcon /></IconButton>
          </DialogTitle>
          <DialogContent dividers sx={{ display: 'flex', justifyContent: 'center', bgcolor: 'action.hover', p: 2 }}>
            <iframe
              title="invoice-preview"
              srcDoc={printPreviewHtml}
              style={{ width: '100%', maxWidth: '520px', height: isPhone ? '75vh' : '62vh', border: 'none', background: '#fff', borderRadius: 8 }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={() => setPrintPreviewOpen(false)} color="inherit">Close</Button>
            <Button variant="contained" startIcon={<PrintIcon />} onClick={() => {
              const w = window.open('', '_blank');
              if (!w || !w.document) { alert('Popup blocked. Please allow popups to print.'); return; }
              w.document.write(printPreviewHtml);
              w.document.close();
              setTimeout(() => w.print(), 250);
            }}>Print</Button>
          </DialogActions>
        </Dialog>

        {/* Refund */}
        <Dialog open={refundModalOpen} onClose={() => setRefundModalOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
          <DialogTitle sx={{ fontWeight: 800 }}>
            Refund items
            {refundTarget && <Typography variant="body2" sx={{ color: 'text.secondary' }}>Invoice #{invoiceNo(refundTarget)} · {refundTarget.customerName || 'Walk-in'}</Typography>}
          </DialogTitle>
          <DialogContent dividers>
            <Stack spacing={1.25}>
              {refundItems.map((ri, idx) => (
                <Stack key={idx} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} sx={{ p: 1.25, border: 1, borderColor: 'divider', borderRadius: 2 }}>
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700 }} noWrap>{ri.productName}</Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>Up to {ri.maxQty} can be refunded</Typography>
                  </Box>
                  <TextField
                    size="small" type="number" label="Qty" value={ri.qty || ''} inputProps={{ min: 0, max: ri.maxQty }}
                    onChange={e => {
                      const v = Math.max(0, Math.min(Number(e.target.value) || 0, ri.maxQty));
                      const copy = [...refundItems]; copy[idx] = { ...ri, qty: v }; setRefundItems(copy);
                    }}
                    sx={{ width: { xs: '100%', sm: 110 } }}
                  />
                </Stack>
              ))}
            </Stack>
            <TextField select fullWidth required size="small" label="Refund method" value={refundMethod} onChange={event => setRefundMethod(event.target.value)} sx={{ mt: 2 }}
              helperText={refundMethod === 'Customer Credit' ? 'Lowers what the customer owes instead of returning money.' : undefined}>
              <MenuItem value="Cash">Cash</MenuItem>
              <MenuItem value="Bank">Bank</MenuItem>
              <MenuItem value="Customer Credit">Customer Credit</MenuItem>
            </TextField>
            <TextField fullWidth size="small" label="Reason (optional)" value={refundReason} onChange={e => setRefundReason(e.target.value)} multiline minRows={2} sx={{ mt: 2 }} />
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={() => setRefundModalOpen(false)} color="inherit">Cancel</Button>
            <Button variant="contained" color="error" onClick={handleProcessRefund}>Process refund</Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Fade>
  );
};

export default SellerSalesReport;
