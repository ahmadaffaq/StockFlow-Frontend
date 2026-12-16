import React, { useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Typography, Table, TableBody, TableCell, TableContainer, TableHead, TableFooter, Fade, TableRow, Button,
  TextField, Grid, Chip, Dialog, DialogTitle, DialogContent, DialogActions, IconButton, useTheme, useMediaQuery,
  InputAdornment, TablePagination, MenuItem, Stack, Collapse, Tooltip, Divider,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import SearchIcon from '@mui/icons-material/Search';
import PrintIcon from '@mui/icons-material/Print';
import CloseIcon from '@mui/icons-material/Close';
import RefreshIcon from '@mui/icons-material/Refresh';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import AssignmentReturnOutlinedIcon from '@mui/icons-material/AssignmentReturnOutlined';
import API from '../api/api';
import { useSearchParams } from 'react-router-dom';
import { getBusinessHeaderHtml, currencyPrefix, escapeHtml, formatMoney } from '../utils/businessProfile';
import { toNumber, roundMoney, moneyEquals, startOfLocalDay, endOfLocalDay, saleNetAmount, localDateKey } from '../utils/money';
import { downloadReportPdf, pdfDate, pdfMoney } from '../utils/reportPdf';

// ── Refund money helpers (same logic as SellerRefunds) ──────────────────────
// Date of a refund event (falls back to the sale date for old records without one).
const refundDateOf = (refund, sale) => new Date(refund?.createdAt || refund?.date || refund?.refundedAt || sale?.createdAt);

// Net price per piece actually charged for a product: line discount spread over the
// line's pieces, then the invoice-level discount spread over the item subtotal.
const saleUnitNetPrice = (sale, refundItem) => {
  const key = String(refundItem.productId || '');
  const lines = (sale?.items || []).filter(l => (key && String(l.productId || l._id || '') === key) || (!key && refundItem.SKU && l.SKU === refundItem.SKU));
  const qty = lines.reduce((s, l) => s + toNumber(l.quantity), 0);
  if (!qty) return toNumber(refundItem.perPiecePrice || refundItem.price);
  const lineNet = lines.reduce((s, l) => s + toNumber(l.perPiecePrice) * toNumber(l.quantity) - toNumber(l.discount), 0);
  const itemsNet = (sale.items || []).reduce((s, l) => s + toNumber(l.perPiecePrice) * toNumber(l.quantity) - toNumber(l.discount), 0);
  const invoiceDiscountRatio = itemsNet > 0 ? Math.min(1, toNumber(sale.discountAmount) / itemsNet) : 0;
  return Math.max(0, (lineNet / qty) * (1 - invoiceDiscountRatio));
};

// Per-line refund amounts. Uses the amount stored by the server when present; otherwise the
// discounted unit price. When the refund has a stored total, lines are scaled to sum to it.
const refundLineAmounts = (refund, sale) => {
  const items = refund?.items || [];
  const raw = items.map(item => {
    const stored = item.refundAmount ?? item.lineRefundAmount ?? item.amount;
    if (stored !== undefined && stored !== null) return roundMoney(stored);
    return roundMoney(saleUnitNetPrice(sale, item) * toNumber(item.quantity));
  });
  if (refund?.totalRefundAmount === undefined || refund?.totalRefundAmount === null) return raw;
  const total = roundMoney(refund.totalRefundAmount);
  const rawSum = roundMoney(raw.reduce((s, v) => s + v, 0));
  if (rawSum <= 0 || moneyEquals(rawSum, total)) return raw;
  const scaled = raw.map(v => roundMoney(v * total / rawSum));
  scaled[scaled.length - 1] = roundMoney(scaled[scaled.length - 1] + total - scaled.reduce((s, v) => s + v, 0));
  return scaled;
};

// Total of one refund: the stored total when present (even 0), else the sum of its lines.
const refundTotalOf = (refund, sale) => (
  refund?.totalRefundAmount !== undefined && refund?.totalRefundAmount !== null
    ? roundMoney(refund.totalRefundAmount)
    : roundMoney(refundLineAmounts(refund, sale).reduce((s, v) => s + v, 0))
);
const refundQtyOf = (refund) => toNumber(refund?.totalRefundQty) || (refund?.items || []).reduce((s, i) => s + toNumber(i.quantity), 0);
const methodOf = (refund) => refund?.settlementMethod || refund?.refundMethod || 'Not recorded';
const METHOD_COLOR = { Cash: 'success', Bank: 'info', 'Customer Credit': 'secondary' };
const invoiceNo = (sale) => sale?.invoiceNumber || String(sale?._id || '').slice(-6).toUpperCase();
const itemsText = (refunds) => refunds.flatMap(r => (r.items || []).map(i => `${i.productName || i.SKU || 'Item'} × ${toNumber(i.quantity)}`)).join(', ');
const latestRefundDate = (sale) => (sale.refunds || []).reduce((latest, r) => {
  const d = refundDateOf(r, sale);
  return !Number.isNaN(d.getTime()) && (!latest || d > latest) ? d : latest;
}, null);
const shortDate = (date) => (date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

const StatCard = ({ label, value, hint, tone = 'primary' }) => (
  <Paper variant="outlined" sx={{ p: { xs: 1.75, sm: 2.25 }, borderRadius: 3, height: '100%', position: 'relative', overflow: 'hidden' }}>
    <Box sx={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, bgcolor: `${tone}.main` }} />
    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase' }}>{label}</Typography>
    <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.15rem', sm: '1.45rem' }, mt: 0.5, lineHeight: 1.2, wordBreak: 'break-word' }}>{value}</Typography>
    {hint && <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.75 }}>{hint}</Typography>}
  </Paper>
);

const DetailLine = ({ label, children }) => (
  <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ py: 0.5 }}>
    <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>{label}</Typography>
    <Typography variant="body2" component="div" sx={{ fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>{children}</Typography>
  </Stack>
);

const AdminRefunds = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('lg'));
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const [searchParams] = useSearchParams();
  const [refundSales, setRefundSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sellersById, setSellersById] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [sellerFilter, setSellerFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [selectedRefund, setSelectedRefund] = useState(null);
  const [highlightId, setHighlightId] = useState('');
  const [highlightUntil, setHighlightUntil] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await API.get('/sales');
        const list = Array.isArray(res.data) ? res.data : [];
        setRefundSales(list.filter(s => Array.isArray(s.refunds) && s.refunds.length > 0));
      } catch (e) {
        console.error('Error fetching refunds:', e);
        setRefundSales([]);
      } finally {
        setLoading(false);
      }
    };
    load();
    const fetchSellers = async () => {
      try {
        const res = await API.get('/users/sellers');
        const list = Array.isArray(res.data) ? res.data : [];
        const map = {};
        list.forEach(u => { const key = u?._id || u?.id; if (key) map[key] = u; });
        setSellersById(map);
      } catch { setSellersById({}); }
    };
    fetchSellers();
    const onChanged = () => load();
    window.addEventListener('sales:changed', onChanged);
    return () => window.removeEventListener('sales:changed', onChanged);
  }, [reloadKey]);

  // Handle highlight from URL query parameter
  useEffect(() => {
    const highlight = searchParams.get('highlight');
    const type = searchParams.get('type');
    if (highlight && type === 'refund') {
      setHighlightId(highlight);
      setHighlightUntil(Date.now() + 6000);
      setTimeout(() => {
        const el = document.getElementById(`refund-${highlight}`);
        if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 300);
      setTimeout(() => setHighlightId(''), 6000);
    }
  }, [searchParams]);

  const sellerName = (sale) => sellersById[sale.sellerId]?.username || sale.sellerName || sale.cashierName || '-';

  const sellerOptions = useMemo(() => {
    const map = new Map();
    refundSales.forEach((s) => {
      const id = String(s.sellerId || '');
      if (id && !map.has(id)) map.set(id, sellersById[id]?.username || s.sellerName || 'Seller');
    });
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [refundSales, sellersById]);

  // Filter by search, seller, refund method and REFUND date (local day bounds). Each
  // sale keeps only the refunds that match, so per-row and report totals cover them only.
  const filteredRefunds = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const start = startDate ? startOfLocalDay(startDate) : null;
    const end = endDate ? endOfLocalDay(endDate) : null;
    return refundSales
      .filter((s) => !sellerFilter || String(s.sellerId || '') === sellerFilter)
      .filter((s) => {
        if (!term) return true;
        return [s.invoiceNumber, s._id, s.sellerName, s.cashierName, s.customerName, s.customerContact]
          .some((v) => String(v || '').toLowerCase().includes(term))
          || (s.refunds || []).some(r => (r.items || []).some(i => String(i.productName || i.SKU || '').toLowerCase().includes(term))
            || String(r.reason || '').toLowerCase().includes(term));
      })
      .map((s) => {
        const refunds = (s.refunds || []).filter((r) => {
          const d = refundDateOf(r, s);
          return (!start || d >= start) && (!end || d <= end) && (!methodFilter || methodOf(r) === methodFilter);
        });
        if (!refunds.length) return null;
        return refunds.length === (s.refunds || []).length ? s : { ...s, refunds, _sourceSale: s };
      })
      .filter(Boolean)
      .sort((a, b) => (latestRefundDate(b)?.getTime() ?? 0) - (latestRefundDate(a)?.getTime() ?? 0));
  }, [refundSales, searchTerm, sellerFilter, methodFilter, startDate, endDate]);

  useEffect(() => { setPage(0); setExpandedId(null); }, [searchTerm, startDate, endDate, methodFilter, sellerFilter]);

  // Refund total of the refunds shown on a row (only those inside the filters).
  const calculateTotalRefund = (sale) => roundMoney((sale.refunds || []).reduce((total, refund) => total + refundTotalOf(refund, sale._sourceSale || sale), 0));
  // Invoice value before ANY refund: the server lowers netAmount by each refund.
  const calculateOriginalTotal = (sale) => {
    const full = sale._sourceSale || sale;
    return roundMoney(saleNetAmount(full) + (full.refunds || []).reduce((t, r) => t + refundTotalOf(r, full), 0));
  };

  const totals = useMemo(() => {
    const t = { amount: 0, events: 0, invoices: filteredRefunds.length, qty: 0, cashBank: 0, credit: 0, byMethod: {} };
    filteredRefunds.forEach((s) => (s.refunds || []).forEach((r) => {
      const amount = refundTotalOf(r, s._sourceSale || s);
      const method = methodOf(r);
      t.amount += amount;
      t.events += 1;
      t.qty += refundQtyOf(r);
      if (method === 'Cash' || method === 'Bank') t.cashBank += amount;
      if (method === 'Customer Credit') t.credit += amount;
      t.byMethod[method] = roundMoney((t.byMethod[method] || 0) + amount);
    }));
    t.amount = roundMoney(t.amount); t.cashBank = roundMoney(t.cashBank); t.credit = roundMoney(t.credit);
    return t;
  }, [filteredRefunds]);

  const periodLabel = startDate || endDate ? `${startDate || 'start'} to ${endDate || 'today'}` : 'All dates';
  const filterLabel = [
    periodLabel,
    sellerFilter ? (sellerOptions.find(([id]) => id === sellerFilter)?.[1] || 'Seller') : 'All sellers',
    methodFilter || 'All methods',
  ].join(' · ');

  const handleViewRefund = (refund) => {
    setSelectedRefund(refund?._sourceSale || refund);
    setViewDialogOpen(true);
  };

  // Print refund invoice (all refunds on the sale, 80mm receipt).
  const handlePrintRefund = (rowSale) => {
    const sale = rowSale?._sourceSale || rowSale;
    const totalRefund = calculateTotalRefund(sale);
    const originalTotal = calculateOriginalTotal(sale);
    let sn = 0;
    const rowsHtml = (sale.refunds || []).map((refund) => {
      const lineAmounts = refundLineAmounts(refund, sale);
      return (refund.items || []).map((item, itemIdx) => {
        sn += 1;
        return `<tr>
          <td>${sn}</td>
          <td>${escapeHtml(item.productName || '-')}</td>
          <td class="text-right">${toNumber(item.quantity)}</td>
          <td class="text-right">${toNumber(item.perPiecePrice || item.price).toLocaleString()}</td>
          <td class="text-right">${toNumber(lineAmounts[itemIdx]).toLocaleString()}</td>
          <td class="text-right" style="font-size:7px;">${escapeHtml(refund.reason || '-')}</td>
        </tr>`;
      }).join('');
    }).join('');
    const methods = [...new Set((sale.refunds || []).map(methodOf))].join(', ');
    const lastDate = latestRefundDate(sale) || new Date();

    const printContent = `<!DOCTYPE html><html><head><meta charset="utf-8" />
      <title>Refund invoice #${escapeHtml(invoiceNo(sale))}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        html { display: flex; justify-content: center; background: #f0f0f0; }
        body { font-family: 'Courier New', monospace; padding: 8px; color: #333; background: white; }
        .header { text-align: center; margin-bottom: 12px; border-bottom: 2px solid #000; padding-bottom: 8px; }
        .header h1 { margin: 0 0 4px 0; font-size: 14px; }
        .header p { margin: 2px 0; font-size: 9px; }
        .invoice-info { margin: 8px 0; font-size: 9px; } .invoice-info div { margin: 2px 0; }
        table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 9px; }
        th { background: #f5f5f5; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 4px 2px; text-align: left; font-size: 8px; }
        td { padding: 4px 2px; border-bottom: 1px solid #eee; font-size: 8px; }
        .text-right { text-align: right !important; }
        .total-row { border-top: 2px solid #000; font-weight: bold; background: #f9f9f9; }
        .footer { text-align: center; margin-top: 12px; font-size: 10px; font-weight: bold; }
        @media print {
          @page { size: 80mm auto; margin: 0mm; }
          html { background: white; display: block; }
          body { width: 80mm; padding: 3px 2px; font-size: 10px; }
          th, td { padding: 3px 1px; font-size: 7px; }
        }
      </style></head><body>
      <div class="header">${getBusinessHeaderHtml(sale)}</div>
      <div class="invoice-info">
        <div><strong>REFUND · Invoice #</strong>${escapeHtml(invoiceNo(sale))}</div>
        <div><strong>Sold:</strong> ${escapeHtml(new Date(sale.createdAt || Date.now()).toLocaleString())}</div>
        <div><strong>Refunded:</strong> ${escapeHtml(lastDate.toLocaleString())} · ${escapeHtml(methods)}</div>
        <div><strong>Seller:</strong> ${escapeHtml(sellerName(sale))}</div>
        <div><strong>Customer:</strong> ${escapeHtml(sale.customerName || '-')} | <strong>Contact:</strong> ${escapeHtml(sale.customerContact || '-')}</div>
      </div>
      <table>
        <thead><tr><th>S/N</th><th>Item</th><th class="text-right">Qty</th><th class="text-right">Rate</th><th class="text-right">Amount</th><th class="text-right">Reason</th></tr></thead>
        <tbody>
          ${rowsHtml}
          <tr class="total-row"><td colspan="4">Original total</td><td class="text-right">${escapeHtml(currencyPrefix())}${originalTotal.toLocaleString()}</td><td></td></tr>
          <tr class="total-row"><td colspan="4">Total refund</td><td class="text-right" style="color:#d32f2f;">${escapeHtml(currencyPrefix())}${totalRefund.toLocaleString()}</td><td></td></tr>
          <tr class="total-row"><td colspan="4">Final total</td><td class="text-right">${escapeHtml(currencyPrefix())}${roundMoney(originalTotal - totalRefund).toLocaleString()}</td><td></td></tr>
        </tbody>
      </table>
      <div class="footer">Thank you for your business!</div>
      </body></html>`;

    const w = window.open('', '_blank');
    if (!w || !w.document) { alert('Please allow popups for printing'); return; }
    w.document.write(printContent);
    w.document.close();
    setTimeout(() => w.print(), 250);
  };

  // Print the filtered list
  const handlePrintList = () => {
    if (filteredRefunds.length === 0) { alert('No refunds to print'); return; }
    const cell = (v, cls = '') => `<td${cls ? ` class="${cls}"` : ''}>${escapeHtml(v)}</td>`;
    const rowsHtml = filteredRefunds.map((s, idx) => `<tr>
      ${cell(idx + 1, 'c')}${cell(`#${invoiceNo(s)}`, 'b')}${cell(shortDate(latestRefundDate(s)))}
      ${cell(s.customerName || 'Walk-in')}${cell(sellerName(s))}${cell(itemsText(s.refunds || []))}
      ${cell([...new Set((s.refunds || []).map(methodOf))].join(', '))}
      ${cell((s.refunds || []).reduce((n, r) => n + refundQtyOf(r), 0), 'r')}
      ${cell(formatMoney(calculateTotalRefund(s)), 'r b red')}
    </tr>`).join('');
    const methodRows = Object.entries(totals.byMethod).map(([m, v]) => `<span>${escapeHtml(m)}: <b>${escapeHtml(formatMoney(v))}</b></span>`).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>Refunds report</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; color: #222; margin: 24px; font-size: 11.5px; }
        .head { display: flex; justify-content: space-between; border-bottom: 3px solid #d32f2f; padding-bottom: 10px; margin-bottom: 12px; }
        .head h1 { font-size: 18px; margin: 0 0 4px; } .head p { margin: 2px 0; color: #555; }
        .title { text-align: right; } .title h2 { margin: 0; color: #c62828; font-size: 18px; }
        .cards { display: flex; gap: 8px; margin-bottom: 12px; }
        .card { flex: 1; border: 1px solid #e3e6ee; border-radius: 6px; padding: 8px 10px; }
        .card span { display: block; color: #666; font-size: 10px; text-transform: uppercase; } .card b { font-size: 14px; }
        .methods { margin-bottom: 10px; color: #555; } .methods span { margin-right: 18px; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #c62828; color: #fff; text-align: left; padding: 6px 7px; font-size: 10.5px; }
        td { padding: 5px 7px; border-bottom: 1px solid #eee; vertical-align: top; }
        tr:nth-child(even) td { background: #fafafa; }
        tfoot td { font-weight: bold; background: #ffebee; border-top: 2px solid #c62828; }
        .r { text-align: right; } .c { text-align: center; } .b { font-weight: bold; } .red { color: #c62828; }
        @media print { body { margin: 10mm; } tr { page-break-inside: avoid; } }
      </style></head><body>
      <div class="head"><div>${getBusinessHeaderHtml()}</div>
        <div class="title"><h2>REFUNDS REPORT</h2><p>${escapeHtml(filterLabel)}</p><p>Generated ${escapeHtml(new Date().toLocaleString())}</p></div></div>
      <div class="cards">
        <div class="card"><span>Refunded</span><b>${escapeHtml(formatMoney(totals.amount))}</b><br/>${totals.events} refunds on ${totals.invoices} invoices</div>
        <div class="card"><span>Paid back (cash / bank)</span><b>${escapeHtml(formatMoney(totals.cashBank))}</b></div>
        <div class="card"><span>As customer credit</span><b>${escapeHtml(formatMoney(totals.credit))}</b></div>
        <div class="card"><span>Items returned</span><b>${totals.qty}</b> pcs</div>
      </div>
      <div class="methods">${methodRows}</div>
      <table><thead><tr>
        <th class="c">#</th><th>Invoice</th><th>Refunded on</th><th>Customer</th><th>Seller</th><th>Items returned</th><th>Method</th><th class="r">Qty</th><th class="r">Amount</th>
      </tr></thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot><tr><td colspan="7" class="r">Total · ${totals.invoices} invoices</td><td class="r">${totals.qty}</td><td class="r">${escapeHtml(formatMoney(totals.amount))}</td></tr></tfoot>
      </table></body></html>`;
    const printWindow = window.open('', '_blank');
    if (!printWindow || !printWindow.document) { alert('Please allow popups for printing'); return; }
    printWindow.document.write(html);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 250);
  };

  const handleDownloadPdf = () => {
    downloadReportPdf({
      title: 'Refunds report',
      subtitle: filterLabel,
      orientation: 'landscape',
      fileName: 'refunds-report',
      summary: [
        { label: 'Refunded', value: pdfMoney(totals.amount), tone: 'bad' },
        { label: 'Paid back (cash / bank)', value: pdfMoney(totals.cashBank) },
        { label: 'As customer credit', value: pdfMoney(totals.credit) },
        { label: 'Items returned', value: `${totals.qty} pcs` },
      ],
      sections: [{
        head: ['Invoice', 'Refunded on', 'Customer', 'Seller', 'Items returned', 'Method', 'Qty', 'Amount'],
        body: filteredRefunds.map((s) => [
          `#${invoiceNo(s)}`, pdfDate(latestRefundDate(s)), s.customerName || 'Walk-in', sellerName(s), itemsText(s.refunds || []),
          [...new Set((s.refunds || []).map(methodOf))].join(', '), String((s.refunds || []).reduce((n, r) => n + refundQtyOf(r), 0)), pdfMoney(calculateTotalRefund(s)),
        ]),
        foot: [`Total · ${totals.invoices}`, '', '', '', '', '', String(totals.qty), pdfMoney(totals.amount)],
        money: [6, 7],
      }],
      note: 'Only refunds inside the chosen dates and method are counted. Cash and bank refunds were paid back; customer credit lowered what the customer owes.',
    });
  };

  // ── Quick date ranges ──
  const setQuickRange = (key) => {
    const today = new Date();
    const todayKey = localDateKey(today);
    if (key === 'all') { setStartDate(''); setEndDate(''); return; }
    if (key === 'today') { setStartDate(todayKey); setEndDate(todayKey); return; }
    if (key === '7d') { const d = new Date(today); d.setDate(d.getDate() - 6); setStartDate(localDateKey(d)); setEndDate(todayKey); return; }
    if (key === 'month') { setStartDate(localDateKey(new Date(today.getFullYear(), today.getMonth(), 1))); setEndDate(todayKey); }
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
  const hasFilters = Boolean(searchTerm || methodFilter || sellerFilter || startDate || endDate);
  const clearFilters = () => { setSearchTerm(''); setMethodFilter(''); setSellerFilter(''); setStartDate(''); setEndDate(''); };

  const pageRows = filteredRefunds.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  const highlightSx = (sale) => (highlightId && sale._id === highlightId && Date.now() < highlightUntil ? {
    animation: 'refundBlink 1s linear 5',
    '@keyframes refundBlink': {
      '0%, 100%': { backgroundColor: 'transparent' },
      '50%': { backgroundColor: alpha(theme.palette.error.main, 0.2) },
    },
  } : {});

  const methodChips = (sale) => (
    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
      {[...new Set((sale.refunds || []).map(methodOf))].map((m) => (
        <Chip key={m} label={m} size="small" variant="outlined" color={METHOD_COLOR[m] || 'default'} sx={{ fontWeight: 700 }} />
      ))}
    </Stack>
  );

  const actions = (sale) => (
    <Stack direction="row" spacing={0.25} justifyContent="flex-end">
      <Tooltip title="View refund">
        <IconButton size="small" color="primary" onClick={(e) => { e.stopPropagation(); handleViewRefund(sale); }} aria-label={`View refund ${invoiceNo(sale)}`}>
          <VisibilityOutlinedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title="Print refund invoice">
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); handlePrintRefund(sale); }} aria-label={`Print refund ${invoiceNo(sale)}`}>
          <PrintIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Stack>
  );

  const details = (sale) => {
    const full = sale._sourceSale || sale;
    return (
      <Grid container spacing={2}>
        <Grid item xs={12} lg={8}>
          <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>Refunds</Typography>
          <Stack spacing={1}>
            {(sale.refunds || []).map((refund, idx) => {
              const lines = refundLineAmounts(refund, full);
              return (
                <Box key={refund._id || idx} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}
                    sx={{ px: 1.5, py: 1, bgcolor: 'action.hover' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {refundDateOf(refund, full).toLocaleString()}
                    </Typography>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Chip label={methodOf(refund)} size="small" color={METHOD_COLOR[methodOf(refund)] || 'default'} variant="outlined" />
                      <Typography variant="body2" sx={{ fontWeight: 800, color: 'error.main' }}>{formatMoney(refundTotalOf(refund, full))}</Typography>
                    </Stack>
                  </Stack>
                  {(refund.items || []).map((item, i) => (
                    <Stack key={i} direction="row" justifyContent="space-between" spacing={2} sx={{ px: 1.5, py: 0.75, borderTop: 1, borderColor: 'divider' }}>
                      <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>
                        {item.productName || item.SKU || 'Item'} <Box component="span" sx={{ color: 'text.secondary' }}>× {toNumber(item.quantity)} @ {formatMoney(item.perPiecePrice || item.price)}</Box>
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(lines[i])}</Typography>
                    </Stack>
                  ))}
                  {refund.reason && (
                    <Typography variant="caption" sx={{ display: 'block', px: 1.5, py: 0.75, borderTop: 1, borderColor: 'divider', color: 'text.secondary' }}>
                      Reason: {refund.reason}
                    </Typography>
                  )}
                </Box>
              );
            })}
          </Stack>
        </Grid>
        <Grid item xs={12} lg={4}>
          <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>Invoice</Typography>
          <DetailLine label="Sold on">{new Date(full.createdAt).toLocaleString()}</DetailLine>
          <DetailLine label="Customer">{full.customerName || 'Walk-in'}</DetailLine>
          {full.customerContact && <DetailLine label="Phone">{full.customerContact}</DetailLine>}
          <DetailLine label="Seller">{sellerName(full)}</DetailLine>
          {full.cashierName && <DetailLine label="Cashier">{full.cashierName}</DetailLine>}
          <Divider sx={{ my: 1 }} />
          <DetailLine label="Original total">{formatMoney(calculateOriginalTotal(full))}</DetailLine>
          <DetailLine label="All refunds"><Box component="span" sx={{ color: 'error.main' }}>− {formatMoney(calculateTotalRefund(full))}</Box></DetailLine>
          <DetailLine label={<b>Invoice now</b>}><b>{formatMoney(saleNetAmount(full))}</b></DetailLine>
        </Grid>
      </Grid>
    );
  };

  const emptyState = (
    <Box sx={{ py: 7, textAlign: 'center', px: 2 }}>
      <AssignmentReturnOutlinedIcon sx={{ fontSize: 44, color: 'text.disabled' }} />
      <Typography sx={{ fontWeight: 700, mt: 1 }}>
        {loading ? 'Loading refunds…' : refundSales.length ? 'No refunds match these filters' : 'No refunds yet'}
      </Typography>
      {!loading && refundSales.length > 0 && <Button sx={{ mt: 1.5 }} onClick={clearFilters} startIcon={<FilterAltOffIcon />}>Clear filters</Button>}
    </Box>
  );

  const selectedTotal = selectedRefund ? calculateTotalRefund(selectedRefund) : 0;
  const selectedOriginal = selectedRefund ? calculateOriginalTotal(selectedRefund) : 0;

  return (
    <Fade in timeout={300}>
      <Box sx={{ width: '100%', px: { xs: 0.5, sm: 1, md: 2 }, py: { xs: 1, md: 2 } }}>

        {/* Header */}
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} sx={{ mb: 2.5 }}>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.2 }}>Refunds</Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>Items customers returned, how much was refunded and how it was paid back.</Typography>
          </Box>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
            <Tooltip title="Refresh">
              <IconButton onClick={() => { setLoading(true); setReloadKey((k) => k + 1); }} sx={{ border: 1, borderColor: 'divider' }} aria-label="Refresh">
                <RefreshIcon />
              </IconButton>
            </Tooltip>
            <Button variant="outlined" startIcon={<PrintIcon />} onClick={handlePrintList} disabled={!filteredRefunds.length}>Print</Button>
            <Button variant="contained" startIcon={<PictureAsPdfOutlinedIcon />} onClick={handleDownloadPdf} disabled={!filteredRefunds.length}>PDF</Button>
          </Stack>
        </Stack>

        {/* Summary */}
        <Grid container spacing={{ xs: 1.5, md: 2 }} sx={{ mb: 2.5 }}>
          <Grid item xs={6} lg={3}>
            <StatCard label="Refunded" value={formatMoney(totals.amount)} tone="error"
              hint={`${totals.events} refund${totals.events === 1 ? '' : 's'} on ${totals.invoices} invoice${totals.invoices === 1 ? '' : 's'}`} />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard label="Paid back" value={formatMoney(totals.cashBank)} tone="success"
              hint={`Cash ${formatMoney(totals.byMethod.Cash || 0)} · Bank ${formatMoney(totals.byMethod.Bank || 0)}`} />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard label="Customer credit" value={formatMoney(totals.credit)} tone="secondary" hint="Taken off what customers owe" />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard label="Items returned" value={`${totals.qty.toLocaleString()} pcs`} tone="info"
              hint={totals.byMethod['Not recorded'] ? `${formatMoney(totals.byMethod['Not recorded'])} with no method recorded` : 'Back in stock'} />
          </Grid>
        </Grid>

        {/* Filters */}
        <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 3, mb: 2 }}>
          <Grid container spacing={1.5} alignItems="center">
            <Grid item xs={12} md={5} lg={4}>
              <TextField
                fullWidth size="small" placeholder="Search invoice, customer, seller, product, reason…" value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
              />
            </Grid>
            <Grid item xs={6} md={3} lg={2}>
              <TextField select fullWidth size="small" label="Seller" value={sellerFilter} onChange={(e) => setSellerFilter(e.target.value)}>
                <MenuItem value="">All sellers</MenuItem>
                {sellerOptions.map(([id, name]) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} md={4} lg={2}>
              <TextField select fullWidth size="small" label="Method" value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
                <MenuItem value="">All methods</MenuItem>
                {['Cash', 'Bank', 'Customer Credit', 'Not recorded'].map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={4} md={3} lg={1.5}>
              <TextField fullWidth size="small" type="date" label="From" value={startDate} onChange={(e) => setStartDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={6} sm={4} md={3} lg={1.5}>
              <TextField fullWidth size="small" type="date" label="To" value={endDate} onChange={(e) => setEndDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={4} md={2} lg={1}>
              <Button fullWidth onClick={clearFilters} disabled={!hasFilters} startIcon={<FilterAltOffIcon />}>Clear</Button>
            </Grid>
            <Grid item xs={12}>
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center">
                {[['today', 'Today'], ['7d', 'Last 7 days'], ['month', 'This month'], ['all', 'All time']].map(([key, label]) => (
                  <Chip key={key} label={label} size="small" clickable color={activeRange === key ? 'primary' : 'default'} variant={activeRange === key ? 'filled' : 'outlined'} onClick={() => setQuickRange(key)} />
                ))}
                <Typography variant="caption" sx={{ color: 'text.secondary', ml: { sm: 1 } }}>Dates filter by the day of the refund.</Typography>
              </Stack>
            </Grid>
          </Grid>
        </Paper>

        {/* List */}
        {isMobile ? (
          <Stack spacing={1.5}>
            {pageRows.map((sale) => {
              const open = expandedId === sale._id;
              return (
                <Paper key={sale._id} id={`refund-${sale._id}`} variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', ...highlightSx(sale) }}>
                  <Box onClick={() => setExpandedId(open ? null : sale._id)} sx={{ p: 2, cursor: 'pointer' }}>
                    <Stack direction="row" justifyContent="space-between" spacing={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 800 }} noWrap>{sale.customerName || 'Walk-in'}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>#{invoiceNo(sale)} · {shortDate(latestRefundDate(sale))} · {sellerName(sale)}</Typography>
                      </Box>
                      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                        <Typography sx={{ fontWeight: 800, color: 'error.main' }}>{formatMoney(calculateTotalRefund(sale))}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{(sale.refunds || []).reduce((n, r) => n + refundQtyOf(r), 0)} pcs</Typography>
                      </Box>
                    </Stack>
                    <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }} noWrap>{itemsText(sale.refunds || [])}</Typography>
                    <Box sx={{ mt: 1.25 }}>{methodChips(sale)}</Box>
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
            {!pageRows.length && <Paper variant="outlined" sx={{ borderRadius: 3 }}>{emptyState}</Paper>}
          </Stack>
        ) : (
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
            <Table size="small" sx={{ '& td, & th': { px: 1.5 }, '& th': { fontWeight: 800, color: 'text.secondary', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: 0.3, whiteSpace: 'nowrap', py: 1.5 } }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" />
                  <TableCell>Invoice</TableCell>
                  <TableCell>Customer</TableCell>
                  <TableCell>Items returned</TableCell>
                  <TableCell>Seller</TableCell>
                  <TableCell>Method</TableCell>
                  <TableCell align="right">Qty</TableCell>
                  <TableCell align="right">Refunded</TableCell>
                  <TableCell align="right">Invoice now</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((sale) => {
                  const open = expandedId === sale._id;
                  const full = sale._sourceSale || sale;
                  const last = latestRefundDate(sale);
                  return (
                    <React.Fragment key={sale._id}>
                      <TableRow hover id={`refund-${sale._id}`} onClick={() => setExpandedId(open ? null : sale._id)}
                        sx={{ cursor: 'pointer', '& > td': { borderBottom: open ? 0 : undefined, py: 1.25 }, ...highlightSx(sale) }}>
                        <TableCell padding="checkbox">
                          <IconButton size="small" aria-label={open ? 'Hide details' : 'Show details'}>
                            <KeyboardArrowDownIcon fontSize="small" sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />
                          </IconButton>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>#{invoiceNo(sale)}</Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            Refunded {shortDate(last)}{(sale.refunds || []).length > 1 ? ` · ${sale.refunds.length} refunds` : ''}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ maxWidth: 200 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{sale.customerName || 'Walk-in'}</Typography>
                          {sale.customerContact && <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap component="div">{sale.customerContact}</Typography>}
                        </TableCell>
                        <TableCell sx={{ maxWidth: 300 }}>
                          <Typography variant="body2" noWrap title={itemsText(sale.refunds || [])}>{itemsText(sale.refunds || [])}</Typography>
                          {(sale.refunds || []).some((r) => r.reason) && (
                            <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap component="div">
                              {(sale.refunds || []).map((r) => r.reason).filter(Boolean).join(' · ')}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ maxWidth: 160 }}><Typography variant="body2" noWrap>{sellerName(sale)}</Typography></TableCell>
                        <TableCell>{methodChips(sale)}</TableCell>
                        <TableCell align="right">{(sale.refunds || []).reduce((n, r) => n + refundQtyOf(r), 0)}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 800, color: 'error.main' }}>{formatMoney(calculateTotalRefund(sale))}</Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2">{formatMoney(saleNetAmount(full))}</Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>of {formatMoney(calculateOriginalTotal(full))}</Typography>
                        </TableCell>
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
                {!pageRows.length && <TableRow><TableCell colSpan={10} sx={{ borderBottom: 0 }}>{emptyState}</TableCell></TableRow>}
              </TableBody>
              {pageRows.length > 0 && (
                <TableFooter>
                  <TableRow sx={{ '& td': { fontWeight: 800, color: 'text.primary', fontSize: '0.875rem', bgcolor: 'action.hover', whiteSpace: 'nowrap' } }}>
                    <TableCell colSpan={6}>Total · {totals.events} refund{totals.events === 1 ? '' : 's'} on {totals.invoices} invoice{totals.invoices === 1 ? '' : 's'}</TableCell>
                    <TableCell align="right">{totals.qty}</TableCell>
                    <TableCell align="right" sx={{ color: 'error.main !important' }}>{formatMoney(totals.amount)}</TableCell>
                    <TableCell colSpan={2} />
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </TableContainer>
        )}

        {filteredRefunds.length > 0 && (
          <TablePagination
            component="div"
            count={filteredRefunds.length}
            page={page}
            onPageChange={(e, newPage) => { setPage(newPage); setExpandedId(null); }}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(0); }}
            rowsPerPageOptions={[10, 25, 50]}
            labelRowsPerPage={isPhone ? 'Rows' : 'Rows per page'}
          />
        )}

        {/* View refund */}
        <Dialog open={viewDialogOpen} onClose={() => setViewDialogOpen(false)} maxWidth="sm" fullWidth fullScreen={isPhone}
          PaperProps={{ sx: { borderRadius: isPhone ? 0 : 3 } }}>
          <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <AssignmentReturnOutlinedIcon color="error" />
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 800, lineHeight: 1.2 }}>Refund · invoice #{invoiceNo(selectedRefund)}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }} noWrap>
                {selectedRefund?.customerName || 'Walk-in'} · {selectedRefund ? sellerName(selectedRefund) : ''}
              </Typography>
            </Box>
            <IconButton onClick={() => setViewDialogOpen(false)} size="small" aria-label="Close"><CloseIcon /></IconButton>
          </DialogTitle>
          <DialogContent dividers>
            {selectedRefund && (
              <>
                <DetailLine label="Sold on">{new Date(selectedRefund.createdAt).toLocaleString()}</DetailLine>
                {selectedRefund.cashierName && <DetailLine label="Cashier">{selectedRefund.cashierName}</DetailLine>}
                <Stack spacing={1.25} sx={{ my: 2 }}>
                  {(selectedRefund.refunds || []).map((refund, idx) => {
                    const lines = refundLineAmounts(refund, selectedRefund);
                    return (
                      <Box key={refund._id || idx} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>{refundDateOf(refund, selectedRefund).toLocaleString()}</Typography>
                          <Chip label={methodOf(refund)} size="small" variant="outlined" color={METHOD_COLOR[methodOf(refund)] || 'default'} />
                        </Stack>
                        {(refund.items || []).map((item, itemIdx) => (
                          <Stack key={itemIdx} direction="row" justifyContent="space-between" spacing={2} sx={{ py: 0.25 }}>
                            <Typography variant="body2" sx={{ minWidth: 0 }}>
                              <b>{item.productName}</b> × {toNumber(item.quantity)} <Box component="span" sx={{ color: 'text.secondary' }}>@ {formatMoney(item.perPiecePrice || item.price)}</Box>
                            </Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(lines[itemIdx])}</Typography>
                          </Stack>
                        ))}
                        <Divider sx={{ my: 0.75 }} />
                        <DetailLine label="Refund total"><Box component="span" sx={{ color: 'error.main' }}>{formatMoney(refundTotalOf(refund, selectedRefund))}</Box></DetailLine>
                        {refund.reason && <Typography variant="caption" sx={{ color: 'text.secondary' }}>Reason: {refund.reason}</Typography>}
                      </Box>
                    );
                  })}
                </Stack>
                <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: (t) => alpha(t.palette.error.main, 0.08) }}>
                  <DetailLine label="Original total">{formatMoney(selectedOriginal)}</DetailLine>
                  <DetailLine label="Total refunded"><Box component="span" sx={{ color: 'error.main' }}>− {formatMoney(selectedTotal)}</Box></DetailLine>
                  <DetailLine label={<b>Final total</b>}><b>{formatMoney(roundMoney(selectedOriginal - selectedTotal))}</b></DetailLine>
                </Box>
              </>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={() => setViewDialogOpen(false)} color="inherit">Close</Button>
            <Button variant="contained" startIcon={<PrintIcon />} onClick={() => { handlePrintRefund(selectedRefund); setViewDialogOpen(false); }}>
              Print refund invoice
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Fade>
  );
};

export default AdminRefunds;
