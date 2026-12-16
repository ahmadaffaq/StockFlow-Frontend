import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  Fade,
  TableHead,
  TableRow,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  InputAdornment,
  MenuItem,
  Divider,
  Grid,
  Chip,
  Avatar,
  Card,
  CardContent,
  CircularProgress,
  Stack,
  Alert,
  Tooltip,
  Collapse,
  LinearProgress,
  Pagination,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useDarkMode } from '../context/DarkModeContext';
import { getBusinessDetails, currencyPrefix, escapeHtml, getBusinessHeaderHtml, getCurrencyCode } from '../utils/businessProfile';

// Icons
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import SearchIcon from '@mui/icons-material/Search';
import PrintIcon from '@mui/icons-material/Print';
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
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import API from '../api/api';
import { toNumber, roundMoney, localDateKey } from '../utils/money';
import { dueDateOf, isOverdue, money as moneyIn, overpaidOf, paidOf, paymentsOf, poPrefix, refundDueOf, remainingOf, summarize } from '../utils/purchaseStats';

// ─── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_UOM = ['pieces', 'boxes', 'kg', 'liters'];
const DEFAULT_STATUS = ['Pending', 'Approved', 'Received', 'Partially Received', 'Cancelled'];
const PAYMENT_TERMS_OPTIONS = ['Net 30', 'Net 60', 'COD', 'Advance Payment', 'Partial Payment', 'Cash Payment'];
const PAYMENT_METHOD_OPTIONS = ['Bank Transfer', 'Cheque', 'Cash Payment'];
const DEFAULT_DELIVERY_METHODS = ['Courier', 'In-house transport'];
const DEFAULT_PURCHASE_TYPES = ['Local', 'International'];
const DEFAULT_CURRENCY = ['PKR', 'DOLLAR', 'YAN'];
const CURRENCY_LABELS = { PKR: () => `${getCurrencyCode()} (your currency)`, DOLLAR: () => 'US Dollar ($)', YAN: () => 'Chinese Yuan (¥)' };

const DEFAULT_CATEGORIES = [
  'Electronics',
  'Clothing',
  'Home Appliances',
  'Books',
  'Other',
];

const ROWS_PER_PAGE = 10;

// ─── Helpers ──────────────────────────────────────────────────────────────────

const formatDateTimeForInput = (dateTime) => {
  if (!dateTime) return '';
  try {
    const date = new Date(dateTime);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  } catch {
    return '';
  }
};

const convertToISOString = (dateTimeStr) => {
  if (!dateTimeStr) return '';
  try {
    return new Date(dateTimeStr).toISOString();
  } catch {
    return '';
  }
};

const calculateDueDate = (paymentTerms, poDate) => {
  if (!poDate || !['Net 30', 'Net 60'].includes(paymentTerms)) return '';
  // Work purely in UTC so DST/timezone offsets cannot shift the day.
  const date = new Date(`${String(poDate).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  date.setUTCDate(date.getUTCDate() + (paymentTerms === 'Net 30' ? 30 : 60));
  return date.toISOString().split('T')[0];
};

/** Calendar date (YYYY-MM-DD) of a PO as stored (date-only, UTC midnight). */
const getPODateKey = (poDate) => {
  if (!poDate) return '';
  if (typeof poDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(poDate)) return poDate.slice(0, 10);
  const date = new Date(poDate);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

const isCancelledOrder = (order = {}) => String(order.orderStatus || '').toLowerCase() === 'cancelled';

const getStatusColor = (status) => {
  switch (status?.toLowerCase()) {
    case 'approved':           return '#2e7d32';
    case 'pending':            return '#fb8c00';
    case 'cancelled':          return '#c62828';
    case 'received':           return '#2e7d32';
    case 'partially received': return '#ff9800';
    default:                   return '#1e88e5';
  }
};

const hexToRgb = (hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

const getPurchaseOrderEditedAt = (order = {}) => {
  if (order.lastEditedAt || order.editedAt) return order.lastEditedAt || order.editedAt;

  if (order.createdAt && order.updatedAt) {
    const createdAt = new Date(order.createdAt).getTime();
    const updatedAt = new Date(order.updatedAt).getTime();
    if (Number.isFinite(createdAt) && Number.isFinite(updatedAt) && updatedAt - createdAt > 1000) {
      return order.updatedAt;
    }
  }

  return null;
};

/** Sort list so the most recently dated PO appears first. */
const sortByMostRecent = (list) =>
  [...list].sort((a, b) => {
    const da = a.poDate ? new Date(a.poDate).getTime() : 0;
    const db = b.poDate ? new Date(b.poDate).getTime() : 0;
    if (db !== da) return db - da;
    // Tie-break by _id (MongoDB ObjectId encodes creation time)
    return (b._id || '').localeCompare(a._id || '');
  });

// Paid / remaining / overpaid come from utils/purchaseStats.js so the Vendors
// page and this report always agree.
const getOrderPaidAmount = paidOf;
const getOrderRemainingAmount = remainingOf;
const getOrderPaymentOverage = overpaidOf;

/** Cash amount for display: falls back to legacy cashAmount when cashPaid is 0/empty (matches getOrderPaidAmount). */
const getOrderCashAmount = (order = {}) =>
  toNumber(Number(order.cashPaid) > 0 ? order.cashPaid : order.cashAmount);

// ─── Empty form state for Add Product dialog ──────────────────────────────────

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

// ─── Additional Helpers ───────────────────────────────────────────────────────

const generateSKU = (name = '') => {
  const prefix = (String(name).trim().slice(0, 3) || 'PRD')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const randomPart = Math.random().toString(36).slice(2, 7).toUpperCase();
  const timestamp = Date.now().toString().slice(-6);
  return `${prefix}-${randomPart}-${timestamp}`;
};

// ─── Shared formatting ────────────────────────────────────────────────────────

const NAVY = [15, 37, 110];
const fmtAmount = (value) => toNumber(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Amount in the order's own currency (Dollar/Yuan orders keep their symbol). */
const poMoney = (order, value) => `${poPrefix(order)}${fmtAmount(value)}`;
/** qty × price for a line (older orders may only have the stored amount). */
const lineAmount = (item = {}) => {
  const stored = toNumber(item.unitPrice);
  return stored || roundMoney(toNumber(item.quantityOrdered) * toNumber(item.perPiecePrice));
};
const shortDate = (value) => {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
};
const poDateLabel = (order = {}) => {
  const key = getPODateKey(order.poDate);
  return key ? shortDate(`${key}T00:00:00`) : '-';
};
const totalPieces = (order = {}) => (order.items || []).reduce((sum, item) => sum + toNumber(item.quantityOrdered), 0);

/** Vendors are saved on orders by company name when they have one. */
const getVendorName = (vendor) => {
  if (typeof vendor === 'string') return vendor.trim();
  return String(vendor?.companyName || vendor?.vendorName || vendor?.name || '').trim();
};
const vendorMatches = (vendor, order = {}) => {
  if (!vendor) return true;
  if (order.vendorId && String(order.vendorId) === String(vendor._id)) return true;
  const name = String(order.vendorName || '').trim().toLowerCase();
  return [vendor.companyName, vendor.vendorName, vendor.name].some((value) => value && String(value).trim().toLowerCase() === name);
};

/** Payment state worked out from the amounts, so it always agrees with them. */
const paymentStateOf = (order = {}) => {
  if (isCancelledOrder(order)) return toNumber(paidOf(order)) > 0 ? 'Refund due' : 'Cancelled';
  const paid = paidOf(order);
  if (paid <= 0) return 'Unpaid';
  return remainingOf(order) <= 0 ? 'Paid' : 'Partially Paid';
};
const PAYMENT_STATE_COLOR = { Paid: 'success', 'Partially Paid': 'warning', Unpaid: 'error', Cancelled: 'default', 'Refund due': 'info' };
const ORDER_STATUS_COLOR = { Pending: 'warning', Approved: 'info', Received: 'success', 'Partially Received': 'secondary', Cancelled: 'default' };

// ─── PDF: single purchase order ──────────────────────────────────────────────

const generatePDF = (order) => {
  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const business = getBusinessDetails();
  const money = (value) => poMoney(order, value);

  // Header band: business on the left, document title on the right.
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(doc.splitTextToSize(String(business.name || 'Your business'), W / 2 - M)[0], M, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const addressLine = [business.address, business.city].filter(Boolean).join(', ');
  const contactLine = [business.phone, business.email].filter(Boolean).join('  |  ');
  if (addressLine) doc.text(doc.splitTextToSize(addressLine, W / 2 - M)[0], M, 18.5);
  if (contactLine) doc.text(doc.splitTextToSize(contactLine, W / 2 - M)[0], M, addressLine ? 23.5 : 18.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('PURCHASE ORDER', W - M, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(String(order.poNumber || ''), W - M, 20, { align: 'right' });

  // Key facts row.
  let y = 37;
  const due = dueDateOf(order);
  const facts = [
    ['PO DATE', poDateLabel(order)],
    ['EXPECTED DELIVERY', shortDate(order.expectedDeliveryDate)],
    ['ORDER STATUS', order.orderStatus || 'Pending'],
    ['PAYMENT TERMS', `${order.paymentTerms || '-'}${due ? ` (due ${shortDate(due)})` : ''}`],
  ];
  const factW = (W - 2 * M - 9) / 4;
  facts.forEach(([label, value], index) => {
    const x = M + index * (factW + 3);
    doc.setFillColor(244, 246, 251);
    doc.roundedRect(x, y, factW, 14, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(110, 116, 130);
    doc.text(label, x + 3, y + 5);
    doc.setFontSize(8.5);
    if (index === 2) doc.setTextColor(...hexToRgb(getStatusColor(order.orderStatus)));
    else doc.setTextColor(25, 25, 25);
    doc.setFont('helvetica', index === 2 ? 'bold' : 'normal');
    doc.text(doc.splitTextToSize(String(value), factW - 6)[0], x + 3, y + 11);
  });

  // Vendor and ship-to blocks.
  y += 22;
  const colW = (W - 2 * M - 8) / 2;
  const party = (x, title, lines) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...NAVY);
    doc.text(title, x, y);
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.4);
    doc.line(x, y + 1.8, x + colW, y + 1.8);
    let lineY = y + 7;
    lines.filter(Boolean).forEach((line, index) => {
      doc.setFont('helvetica', index === 0 ? 'bold' : 'normal');
      doc.setFontSize(index === 0 ? 9.5 : 8);
      if (index === 0) doc.setTextColor(20, 20, 20); else doc.setTextColor(85, 85, 85);
      const wrapped = doc.splitTextToSize(String(line), colW).slice(0, 2);
      doc.text(wrapped, x, lineY);
      lineY += wrapped.length * 4.2;
    });
    return lineY;
  };
  const vendorEnd = party(M, 'VENDOR', [
    order.vendorName || '-',
    order.vendorAddress,
    order.vendorPhone && `Phone: ${order.vendorPhone}`,
    order.vendorEmail && `Email: ${order.vendorEmail}`,
  ]);
  const shipEnd = party(M + colW + 8, 'SHIP TO', [
    order.shipToName || '-',
    order.shipToAddress,
    order.shipToPhone && `Phone: ${order.shipToPhone}`,
    order.shipToEmail && `Email: ${order.shipToEmail}`,
    (order.deliveryMethod || order.deliveryLocation) && `Delivery: ${[order.deliveryMethod, order.deliveryLocation].filter(Boolean).join(' to ')}`,
  ]);
  y = Math.max(vendorEnd, shipEnd) + 2;

  // Items.
  const items = order.items || [];
  const body = items.length ? items.map((item, index) => {
    const name = item.itemName || item.itemCode || '-';
    const sub = [item.itemName && item.itemCode ? `SKU ${item.itemCode}` : '', item.description].filter(Boolean).join(' | ');
    const breakdown = [
      toNumber(item.cartonQuantity) > 0 ? `${toNumber(item.cartonQuantity)} ctn x ${toNumber(item.piecesPerCarton)}` : '',
      toNumber(item.losePieces) > 0 ? `${toNumber(item.losePieces)} loose` : '',
    ].filter(Boolean).join(' + ');
    return [
      index + 1,
      sub ? `${name}\n${sub}` : name,
      `${toNumber(item.quantityOrdered)} ${item.uom || 'pieces'}${breakdown ? `\n${breakdown}` : ''}`,
      fmtAmount(item.perPiecePrice),
      toNumber(item.tax) ? fmtAmount(item.tax) : '-',
      toNumber(item.discount) ? fmtAmount(item.discount) : '-',
      fmtAmount(lineAmount(item)),
    ];
  }) : [[{ content: 'No items on this order', colSpan: 7, styles: { halign: 'center', textColor: 150 } }]];

  autoTable(doc, {
    startY: y,
    head: [['#', 'Item', 'Quantity', 'Price / pc', 'Tax', 'Discount', 'Amount']],
    body,
    theme: 'plain',
    margin: { left: M, right: M, bottom: 22 },
    styles: { fontSize: 8, cellPadding: 2.4, valign: 'middle', textColor: [35, 35, 35], lineColor: [226, 230, 238], lineWidth: { bottom: 0.2 } },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: [248, 249, 252] },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      2: { cellWidth: 32 },
      3: { cellWidth: 22, halign: 'right' },
      4: { cellWidth: 18, halign: 'right' },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index >= 3) data.cell.styles.halign = 'right';
      if (data.section === 'head' && data.column.index === 0) data.cell.styles.halign = 'center';
    },
  });
  y = doc.lastAutoTable.finalY + 8;

  // Payments (left) and totals (right).
  const payments = paymentsOf(order);
  const blockHeight = Math.max(62, 26 + payments.length * 6);
  if (y + blockHeight > H - 26) {
    doc.addPage();
    y = 20;
  }
  const leftW = (W - 2 * M) * 0.5;
  const rightX = M + leftW + 8;
  const rightW = W - M - rightX;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text('PAYMENTS', M, y);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.4);
  doc.line(M, y + 1.8, M + leftW, y + 1.8);
  let payY = y + 7.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(85, 85, 85);
  doc.text(`Method: ${order.paymentMethod || '-'}`, M, payY);
  payY += 6;
  if (payments.length) {
    payments.forEach((payment) => {
      doc.setTextColor(60, 60, 60);
      doc.text(`${payment.label}${payment.date ? `  (${shortDate(payment.date)})` : ''}`, M, payY);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(25, 25, 25);
      doc.text(money(payment.amount), M + leftW, payY, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      payY += 6;
    });
  } else {
    doc.setTextColor(140, 140, 140);
    doc.text('No payments recorded yet.', M, payY);
    payY += 6;
  }

  const cancelled = isCancelledOrder(order);
  const totalRow = (label, value, rowY, { bold = false, color = [35, 35, 35] } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9 : 8.5);
    doc.setTextColor(95, 95, 95);
    doc.text(label, rightX, rowY);
    doc.setTextColor(...color);
    doc.text(value, W - M, rowY, { align: 'right' });
  };
  let totY = y + 1;
  totalRow('Subtotal', money(order.subtotal), totY); totY += 6;
  totalRow('Tax', money(order.taxTotal), totY); totY += 6;
  totalRow('Discount', `- ${money(order.discountTotal)}`, totY); totY += 6;
  totalRow('Shipping', money(order.shippingCharges), totY); totY += 3;
  doc.setFillColor(...NAVY);
  doc.roundedRect(rightX - 3, totY, rightW + 3, 11, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('GRAND TOTAL', rightX, totY + 7.3);
  doc.text(money(order.grandTotal), W - M - 2, totY + 7.3, { align: 'right' });
  totY += 18;
  totalRow('Paid', money(paidOf(order)), totY, { color: [46, 125, 50] }); totY += 6.5;
  if (cancelled) {
    totalRow('Order cancelled - refund due', money(refundDueOf(order)), totY, { bold: true, color: [21, 101, 192] });
  } else if (overpaidOf(order) > 0) {
    totalRow('Overpaid', money(overpaidOf(order)), totY, { bold: true, color: [21, 101, 192] });
  } else {
    const balance = remainingOf(order);
    totalRow('Balance due', money(balance), totY, { bold: true, color: balance > 0 ? [198, 40, 40] : [46, 125, 50] });
  }
  totY += 6;

  y = Math.max(payY, totY) + 6;

  // Notes and sign-off.
  if (order.reference) {
    if (y + 20 > H - 26) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...NAVY);
    doc.text('NOTES', M, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(70, 70, 70);
    const notes = doc.splitTextToSize(String(order.reference), W - 2 * M).slice(0, 5);
    doc.text(notes, M, y + 5.5);
    y += 8 + notes.length * 4;
  }
  if (y + 22 <= H - 26) {
    const signY = Math.max(y + 14, H - 44);
    const signW = 60;
    [[M, 'Prepared by', order.createdBy], [W - M - signW, 'Approved by', order.approvedBy]].forEach(([x, label, name]) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(40, 40, 40);
      if (name) doc.text(String(name), x, signY - 2);
      doc.setDrawColor(170, 170, 170);
      doc.setLineWidth(0.3);
      doc.line(x, signY, x + signW, signY);
      doc.setFontSize(7.5);
      doc.setTextColor(120, 120, 120);
      doc.text(label, x, signY + 4.5);
    });
  }

  // Footer on every page.
  const pageCount = doc.internal.getNumberOfPages();
  const generated = new Date().toLocaleString();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(222, 222, 222);
    doc.setLineWidth(0.3);
    doc.line(M, H - 15, W - M, H - 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(140, 140, 140);
    doc.text(`${order.poNumber || 'Purchase order'}  |  Generated ${generated}`, M, H - 9);
    doc.text(`Page ${page} of ${pageCount}`, W - M, H - 9, { align: 'right' });
  }

  doc.save(`PO_${order.poNumber || 'order'}.pdf`);
};

// ─── Report totals and PDF: list of purchase orders ─────────────────────────

/** One row per currency: ordered (cancelled left out), paid, still due. */
const currencyTotalsOf = (orders = []) => {
  const summary = summarize(orders);
  return [...summary.currencies]
    .sort((x, y) => (x === 'LOCAL' ? -1 : y === 'LOCAL' ? 1 : 0))
    .map((key) => ({ key, ...summary.byCurrency[key] }));
};

const describeFilters = ({ startDate, endDate, vendorLabel, statusFilter, paymentFilter }) => [
  startDate || endDate ? `Period: ${startDate || 'start'} to ${endDate || 'today'}` : 'Period: all dates',
  `Vendor: ${vendorLabel || 'All vendors'}`,
  `Order status: ${statusFilter || 'All'}`,
  `Payment: ${paymentFilter || 'All'}`,
];

const generatePOListPDF = (orders, filters) => {
  const doc = new jsPDF('landscape');
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const business = getBusinessDetails();

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(String(business.name || 'Your business'), M, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text([business.address, business.city, business.phone].filter(Boolean).join('  |  '), M, 17.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('PURCHASE ORDERS REPORT', W - M, 11, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Generated ${new Date().toLocaleString()}`, W - M, 17.5, { align: 'right' });

  doc.setTextColor(90, 90, 90);
  doc.setFontSize(8.5);
  doc.text(describeFilters(filters).join('     '), M, 32);

  autoTable(doc, {
    startY: 37,
    head: [['#', 'PO number', 'Date', 'Vendor', 'Items', 'Qty', 'Order status', 'Payment', 'Total', 'Paid', 'Balance']],
    body: orders.map((order, index) => [
      index + 1,
      order.poNumber || '-',
      poDateLabel(order),
      order.vendorName || '-',
      (order.items || []).length,
      totalPieces(order),
      order.orderStatus || 'Pending',
      paymentStateOf(order),
      poMoney(order, order.grandTotal),
      poMoney(order, paidOf(order)),
      isCancelledOrder(order) ? '-' : poMoney(order, remainingOf(order)),
    ]),
    theme: 'plain',
    margin: { left: M, right: M, bottom: 18 },
    styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [35, 35, 35], lineColor: [226, 230, 238], lineWidth: { bottom: 0.2 } },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 249, 252] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      8: { halign: 'right', fontStyle: 'bold' },
      9: { halign: 'right' },
      10: { halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && [4, 5, 8, 9, 10].includes(data.column.index)) data.cell.styles.halign = 'right';
      if (data.section === 'body' && isCancelledOrder(orders[data.row.index])) data.cell.styles.textColor = [150, 150, 150];
    },
  });

  const totals = currencyTotalsOf(orders);
  let y = doc.lastAutoTable.finalY + 8;
  if (y + 12 + totals.length * 7 > H - 18) { doc.addPage(); y = 20; }
  const cancelledCount = orders.filter(isCancelledOrder).length;
  autoTable(doc, {
    startY: y,
    head: [[`Totals (${orders.length} order${orders.length === 1 ? '' : 's'}${cancelledCount ? `, ${cancelledCount} cancelled not counted` : ''})`, 'Ordered', 'Paid', 'Balance due', 'Overdue']],
    body: totals.length ? totals.map((row) => [
      row.key === 'LOCAL' ? 'Orders in your currency' : `Orders in ${row.key === 'DOLLAR' ? 'US dollars' : 'Chinese yuan'}`,
      moneyIn(row.key, row.ordered), moneyIn(row.key, row.paid), moneyIn(row.key, row.remaining), moneyIn(row.key, row.overdue),
    ]) : [['No orders', '-', '-', '-', '-']],
    theme: 'plain',
    margin: { left: W / 2 - 10, right: M },
    styles: { fontSize: 8.5, cellPadding: 2.2, fontStyle: 'bold', textColor: [30, 30, 30] },
    headStyles: { fillColor: [236, 240, 250], textColor: NAVY },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    didParseCell: (data) => { if (data.section === 'head' && data.column.index > 0) data.cell.styles.halign = 'right'; },
  });

  const pageCount = doc.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFontSize(7.5);
    doc.setTextColor(140, 140, 140);
    doc.text(`Page ${page} of ${pageCount}`, W - M, H - 8, { align: 'right' });
  }

  doc.save(`Purchase_orders_${localDateKey()}.pdf`);
};

// ─── Small UI pieces ──────────────────────────────────────────────────────────

const NO_SPIN_SX = {
  '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': { display: 'none' },
  '& input[type=number]': { MozAppearance: 'textfield' },
};

const StatCard = ({ label, value, hint, tone = 'primary', progress }) => (
  <Paper variant="outlined" sx={{ p: { xs: 1.75, sm: 2.25 }, borderRadius: 3, height: '100%', position: 'relative', overflow: 'hidden' }}>
    <Box sx={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, bgcolor: `${tone}.main` }} />
    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase' }}>
      {label}
    </Typography>
    <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.15rem', sm: '1.45rem' }, mt: 0.5, lineHeight: 1.2, wordBreak: 'break-word' }}>
      {value}
    </Typography>
    {progress !== undefined && (
      <LinearProgress variant="determinate" value={progress} color={tone} sx={{ mt: 1.25, height: 6, borderRadius: 3 }} />
    )}
    {hint && <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.75 }}>{hint}</Typography>}
  </Paper>
);

const EditSection = ({ number, title, subtitle, action, children }) => (
  <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3 }}>
    <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1.5} sx={{ mb: 2 }}>
      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
        <Box sx={{
          width: 28, height: 28, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText',
          display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0,
        }}>
          {number}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 800, lineHeight: 1.25 }}>{title}</Typography>
          {subtitle && <Typography variant="body2" sx={{ color: 'text.secondary' }}>{subtitle}</Typography>}
        </Box>
      </Stack>
      {action}
    </Stack>
    {children}
  </Paper>
);

const DetailLine = ({ label, children }) => (
  <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ py: 0.5 }}>
    <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>{label}</Typography>
    <Typography variant="body2" component="div" sx={{ fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>{children}</Typography>
  </Stack>
);

// ─── AddProductDialog Component ───────────────────────────────────────────────

const AddProductDialog = ({ open, onClose, onProductAdded, vendorName, darkMode }) => {
  const [productForm, setProductForm]   = useState({ ...EMPTY_PRODUCT_FORM });
  const [imageFile, setImageFile]       = useState(null);
  const [uploading, setUploading]       = useState(false);
  const [categories, setCategories]     = useState(() => {
    const saved = localStorage.getItem('productCategories');
    return saved ? JSON.parse(saved) : DEFAULT_CATEGORIES;
  });
  const [addCatOpen, setAddCatOpen]     = useState(false);
  const [newCategory, setNewCategory]   = useState('');
  const [vendors, setVendors]           = useState([]);
  const [success, setSuccess]           = useState('');
  const [error, setError]               = useState('');

  // Pre-fill vendor from the parent PO
  useEffect(() => {
    if (open && vendorName) {
      setProductForm((prev) => ({ ...prev, vendor: vendorName }));
    }
  }, [open, vendorName]);

  // Reset form on close
  useEffect(() => {
    if (!open) {
      setProductForm({ ...EMPTY_PRODUCT_FORM });
      setImageFile(null);
      setSuccess('');
      setError('');
    }
  }, [open]);

  // Fetch vendors + existing product categories
  useEffect(() => {
    if (!open) return;
    const fetchData = async () => {
      try {
        const vendorsRes = await API.get('/vendors', {
        });
        setVendors(vendorsRes.data);

        const productsRes = await API.get('/products', {
        });
        const productCategories = Array.from(
          new Set(productsRes.data.map((p) => p.category).filter(Boolean))
        );

        const savedCategories   = localStorage.getItem('productCategories');
        const userAdded         = savedCategories ? JSON.parse(savedCategories) : [];
        const allCategories     = Array.from(
          new Set([...DEFAULT_CATEGORIES, ...productCategories, ...userAdded])
        );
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
    const formData  = new FormData();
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
      const updated = [...categories, newCategory];
      setCategories(updated);
      localStorage.setItem('productCategories', JSON.stringify(updated));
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
      const piecesPerCarton = Number(productForm.piecesPerCarton) || 0;
      const costPerPiece    = Number(productForm.costPerPiece) || 0;
      const sellingPerPiece = Number(productForm.sellingPerPiece) || 0;
      const sellingPerCarton = piecesPerCarton * sellingPerPiece || 0;
      const perPieceProfit   = sellingPerPiece - costPerPiece;
      const skuValue         = String(productForm.SKU || '').trim() || generateSKU(productForm.name);

      const res = await API.post(
        '/products',
        {
          name:            productForm.name,
          category:        productForm.category,
          subCategory:     productForm.subCategory,
          brand:           productForm.brand,
          vendor:          productForm.vendor,
          color:           productForm.color,
          costPerPiece,
          costPerCarton:   piecesPerCarton * costPerPiece || 0,
          sellingPerPiece,
          sellingPerCarton,
          cartonQuantity:  0,
          piecesPerCarton,
          losePieces:      0,
          stockQuantity:   0,
          totalPieces:     0,
          perPieceProfit,
          totalUnitProfit: 0,
          totalUnitCost:   0,
          SKU:             skuValue,
          image:           productForm.image,
          warrantyMonths:  String(productForm.warrantyMonths ?? '').trim() === '' ? 12 : toNumber(productForm.warrantyMonths),
          warehouseAddress: productForm.warehouseAddress,
        },
        {  }
      );

      const createdProduct = res.data;
      setSuccess(`Product "${productForm.name}" added with zero stock! SKU: ${skuValue}`);
      setError('');

      if (onProductAdded) onProductAdded(createdProduct || { ...productForm, SKU: skuValue });

      // Auto-close after brief success display
      setTimeout(() => onClose(), 1800);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add product. Please try again.');
      setSuccess('');
    }
  };

  // ── Shared styles ──
  const fieldSx = { '& .MuiOutlinedInput-root': { borderRadius: 2 } };

  const sectionCardSx = {
    mb: 2,
    borderRadius: 2,
    boxShadow: darkMode ? '0 2px 8px rgba(0,0,0,0.3)' : '0 2px 8px rgba(0,0,0,0.06)',
    background: darkMode ? 'rgba(40,40,40,0.85)' : '#fafafa',
    border:     darkMode ? '1px solid rgba(255,255,255,0.07)' : '1px solid rgba(0,0,0,0.06)',
  };

  return (
    <Box>
      {/* ── Main Add Product Dialog ── */}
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
        {/* Title */}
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

        {/* Content */}
        <DialogContent sx={{ pt: 2 }}>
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

              {/* Product Details */}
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

              {/* Pricing & Stock */}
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
                      Product will be saved with <strong>zero stock</strong>. Carton Qty &amp; Loose
                      Pieces are entered in the Items section below — stock updates automatically
                      when order status is set to <strong>Received</strong>.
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
                          inputProps={{
                            min: 0,
                            step: 'any',
                            sx: {
                              '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' },
                              '&[type=number]': { appearance: 'textfield' },
                            },
                          }}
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
                          inputProps={{
                            min: 0,
                            step: 'any',
                            sx: {
                              '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' },
                              '&[type=number]': { appearance: 'textfield' },
                            },
                          }}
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
                          inputProps={{
                            min: 0,
                            sx: {
                              '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' },
                              '&[type=number]': { appearance: 'textfield' },
                            },
                          }}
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
                          inputProps={{
                            min: 0,
                            sx: {
                              '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' },
                              '&[type=number]': { appearance: 'textfield' },
                            },
                          }}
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

              {/* Product Image */}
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
                        <Chip label="Uploaded ✓" color="success" variant="outlined" size="small" />
                      )}
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>

            </Grid>
          </form>
        </DialogContent>

        {/* Actions */}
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
          <Button onClick={onClose} variant="outlined" color="inherit" sx={{ borderRadius: 2 }}>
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

// ─── AdminPurchaseReport Component ───────────────────────────────────────────

const AdminPurchaseReport = () => {
  const { darkMode } = useDarkMode();
  const theme        = useTheme();
  const isMobile     = useMediaQuery(theme.breakpoints.down('lg'));
  const isPhone      = useMediaQuery(theme.breakpoints.down('sm'));

  // ── State ──
  const [orders, setOrders]               = useState([]);
  const [loading, setLoading]             = useState(true);
  const [filteredOrders, setFilteredOrders] = useState([]);
  const [page, setPage]                   = useState(0);
  const [vendors, setVendors]             = useState([]);
  const [products, setProducts]           = useState([]);
  const [search, setSearch]               = useState('');
  const [vendorFilter, setVendorFilter]   = useState('');
  const [statusFilter, setStatusFilter]   = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [startDate, setStartDate]         = useState('');
  const [endDate, setEndDate]             = useState('');
  const [expandedId, setExpandedId]       = useState(null);

  const [editOpen, setEditOpen]                   = useState(false);
  const [editOrder, setEditOrder]                 = useState(null);
  const [originalOrderStatus, setOriginalOrderStatus] = useState('');
  const [saving, setSaving]                       = useState(false);

  // Highlight a PO row via URL ?highlight= param
  const [highlightPo, setHighlightPo]       = useState('');
  const [highlightUntil, setHighlightUntil] = useState(0);
  const rowRefs = useRef({});

  // Add Product dialog
  const [addProductDialogOpen, setAddProductDialogOpen] = useState(false);
  const [addProductTargetIdx, setAddProductTargetIdx]   = useState(null);

  // ── Helpers ──

  const getEditPaymentOverage = () => getOrderPaymentOverage(editOrder || {});

  // ─── Effects ─────────────────────────────────────────────────────────────

  // Read ?highlight= param from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const h      = params.get('highlight');
    if (h) {
      setHighlightPo(h);
      setHighlightUntil(Date.now() + 6000);
      const url = new URL(window.location.href);
      url.searchParams.delete('highlight');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  // Scroll highlighted row into view
  useEffect(() => {
    if (!highlightPo || !orders?.length) return;
    const idx        = orders.findIndex((o) => o.poNumber === highlightPo);
    if (idx === -1) return;
    const targetPage = Math.floor(idx / ROWS_PER_PAGE);
    if (page !== targetPage) {
      setPage(targetPage);
      setTimeout(() => {
        rowRefs.current[highlightPo]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    } else {
      rowRefs.current[highlightPo]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [orders, highlightPo]);

  // Fetch vendors
  useEffect(() => {
    API.get('/vendors', {  })
      .then((res) => setVendors(res.data))
      .catch(() => setVendors([]));
  }, []);

  // Fetch purchase orders and products
  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const res    = await API.get('/purchase-orders');
        const list   = Array.isArray(res.data) ? res.data : [];
        const sorted = sortByMostRecent(list);
        setOrders(sorted);
        setFilteredOrders(sorted);
        setLoading(false); // list is usable; per-order detail keeps loading below

        // Fetch products for SKU dropdown
        try {
          const productsRes = await API.get('/products');
          setProducts(Array.isArray(productsRes.data) ? productsRes.data : []);
        } catch (err) {
          console.error('Error fetching products:', err);
          setProducts([]);
        }

        // Hydrate each order with full detail
        const detailed = await Promise.all(
          list.map(async (o) => {
            try {
              const r = await API.get(`/purchase-orders/${o._id}`);
              return r.data || o;
            } catch {
              return o;
            }
          })
        );
        const sortedDetailed = sortByMostRecent(detailed);
        setOrders(sortedDetailed);
        setFilteredOrders(sortedDetailed);
      } catch {
        setOrders([]);
        setFilteredOrders([]);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

  // Filter orders whenever filter state changes
  useEffect(() => {
    let f = Array.isArray(orders) ? [...orders] : [];

    if (search) {
      const q = search.toLowerCase().trim();
      f = f.filter((o) =>
        [o.poNumber, o.vendorName, o.orderStatus, o.poDate, o.shipToName, o.reference]
          .some((value) => String(value || '').toLowerCase().includes(q))
        || (o.items || []).some((item) => [item.itemName, item.itemCode].some((value) => String(value || '').toLowerCase().includes(q)))
      );
    }
    if (vendorFilter) {
      const vendor = vendors.find((v) => v._id === vendorFilter);
      f = f.filter((o) => vendorMatches(vendor, o));
    }
    if (statusFilter) f = f.filter((o) => (o.orderStatus || 'Pending').toLowerCase() === statusFilter.toLowerCase());
    if (paymentFilter) f = f.filter((o) => (paymentFilter === 'Overdue' ? isOverdue(o) : paymentStateOf(o) === paymentFilter));
    // poDate is a calendar date; compare YYYY-MM-DD keys so no timezone can
    // shift a PO into the neighbouring day and the end date is fully inclusive.
    if (startDate)    f = f.filter((o) => getPODateKey(o.poDate) && getPODateKey(o.poDate) >= startDate);
    if (endDate)      f = f.filter((o) => getPODateKey(o.poDate) && getPODateKey(o.poDate) <= endDate);

    setFilteredOrders(sortByMostRecent(f));
    setPage(0);
  }, [search, orders, vendors, vendorFilter, statusFilter, paymentFilter, startDate, endDate]);

  // ─── Calculations ─────────────────────────────────────────────────────────

  const calculateDialogTotals = () => {
    let subtotal = 0, taxTotal = 0, discountTotal = 0;
    editOrder?.items?.forEach((item) => {
      subtotal      += Number(item.unitPrice) || 0;
      taxTotal      += Number(item.tax)       || 0;
      discountTotal += Number(item.discount)  || 0;
    });
    const shipping = Number(editOrder?.shippingCharges) || 0;
    return {
      subtotal: roundMoney(subtotal),
      taxTotal: roundMoney(taxTotal),
      discountTotal: roundMoney(discountTotal),
      shipping: roundMoney(shipping),
      grandTotal: roundMoney(subtotal + taxTotal - discountTotal + shipping),
    };
  };

  /** Products that belong to the vendor on the order being edited. */
  const vendorProducts = () => {
    if (!editOrder?.vendorName) return products;
    const key = String(editOrder.vendorName).trim().toLowerCase();
    return products.filter((product) => {
      const productVendor = String(product.vendorName || product.vendor || '').trim().toLowerCase();
      const productVendorId = product.vendorId || product.vendor?._id;
      return productVendor === key || (productVendorId && editOrder.vendorId && String(productVendorId) === String(editOrder.vendorId));
    });
  };

  // ─── Handlers ─────────────────────────────────────────────────────────────

  const handleDelete = async (order) => {
    if (!window.confirm(`Delete purchase order ${order.poNumber || ''}? This cannot be undone.`)) return;
    try {
      await API.delete(`/purchase-orders/${order._id}`);
      setOrders((prev)         => prev.filter((o) => o._id !== order._id));
      setFilteredOrders((prev) => prev.filter((o) => o._id !== order._id));
    } catch (error) {
      alert(error.response?.data?.message || 'Could not delete this purchase order. Please try again.');
    }
  };

  const handleEdit = (order) => {
    const fullOrder = order;
    setOriginalOrderStatus(String(fullOrder.orderStatus || '').toLowerCase());
    setEditOrder({
      ...fullOrder,
      poDate:               fullOrder.poDate               ? fullOrder.poDate.split('T')[0]               : localDateKey(),
      expectedDeliveryDate: fullOrder.expectedDeliveryDate ? fullOrder.expectedDeliveryDate.split('T')[0] : '',
      orderStatus:          fullOrder.orderStatus   || 'Pending',
      paymentStatus:        fullOrder.paymentStatus || 'Unpaid',
      paymentTerms:         fullOrder.paymentTerms  || 'Net 30',
      paymentMethod:        fullOrder.paymentMethod || 'Bank Transfer',
      purchaseType:         fullOrder.purchaseType  || 'Local',
      currency:             fullOrder.currency      || 'PKR',
      items: fullOrder.items?.map((item) => {
        const product = products.find((p) => p.SKU === item.itemCode);
        // Older orders may have a line amount but no price per piece. Keep that
        // amount until the quantity or price of the line is changed.
        const legacyAmount = !(toNumber(item.perPiecePrice) > 0) && toNumber(item.unitPrice) > 0;
        return {
          ...item,
          itemSource:      item.itemSource  || 'AdminProductList',
          cartonQuantity:  item.cartonQuantity  ?? '',
          // Keep the PO's own pcs/carton; only fall back to the product's current value when the PO has none.
          piecesPerCarton: Number(item.piecesPerCarton) > 0 ? item.piecesPerCarton : (product?.piecesPerCarton ?? ''),
          losePieces:      item.losePieces  ?? '',
          quantityOrdered: item.quantityOrdered || 0,
          perPiecePrice:   legacyAmount ? '' : (item.perPiecePrice || 0),
          unitPrice:       item.unitPrice        || 0,
          tax:             item.tax              || 0,
          discount:        item.discount         || 0,
          uom:             item.uom              || 'pieces',
          description:     item.description      || '',
          legacyAmount,
        };
      }) || [],
      vendorName:       fullOrder.vendorName    || '',
      vendorId:         fullOrder.vendorId      || '',
      vendorAddress:    fullOrder.vendorAddress || '',
      vendorPhone:      fullOrder.vendorPhone   || '',
      vendorEmail:      fullOrder.vendorEmail   || '',
      shipToName:       fullOrder.shipToName    || '',
      shipToPhone:      fullOrder.shipToPhone   || '',
      shipToEmail:      fullOrder.shipToEmail   || '',
      shipToAddress:    fullOrder.shipToAddress || '',
      deliveryMethod:   fullOrder.deliveryMethod  || '',
      deliveryLocation: fullOrder.deliveryLocation || '',
      reference:        fullOrder.reference        || '',
      subtotal:         fullOrder.subtotal         || 0,
      taxTotal:         fullOrder.taxTotal         || 0,
      discountTotal:    fullOrder.discountTotal    || 0,
      shippingCharges:  fullOrder.shippingCharges  || 0,
      grandTotal:       fullOrder.grandTotal       || 0,
      advanceAmount:    fullOrder.advanceAmount    || 0,
      advanceDateTime:  formatDateTimeForInput(fullOrder.advancePaymentDateTime || fullOrder.advanceDateTime),
      initialPayment:   fullOrder.initialPayment   || 0,
      initialPaymentDateTime: formatDateTimeForInput(fullOrder.initialPaymentDateTime),
      finalPayment:     fullOrder.finalPayment     || 0,
      finalPaymentDateTime: formatDateTimeForInput(fullOrder.finalPaymentDateTime),
      cashPaid:         getOrderCashAmount(fullOrder),
      remainingPayment: getOrderRemainingAmount(fullOrder).toFixed(2),
      cashPaymentDateTime: formatDateTimeForInput(fullOrder.cashPaymentDateTime),
      attachments:      fullOrder.attachments      || [],
      creditAmount:     fullOrder.creditAmount     || 0,
      advanceApprovedBy: fullOrder.advanceApprovedBy || '',
    });

    setEditOpen(true);
  };

  const handleEditChange = (e) => {
    const { name, value }   = e.target;
    const updatedOrder      = { ...editOrder, [name]: value };

    // Choosing another vendor brings their contact details with it.
    if (name === 'vendorName') {
      const vendor = vendors.find((v) => getVendorName(v) === value);
      if (vendor) {
        updatedOrder.vendorId      = vendor._id;
        updatedOrder.vendorPhone   = vendor.phone || '';
        updatedOrder.vendorEmail   = vendor.email || '';
        updatedOrder.vendorAddress = typeof vendor.address === 'string' ? vendor.address : (vendor.address?.street || updatedOrder.vendorAddress || '');
      }
    }

    // Recalculate totals when items change
    if (name === 'items') {
      let subtotal = 0, taxTotal = 0, discountTotal = 0;
      const items = value.map((item) => {
        const qty      = Number(item.quantityOrdered) || 0;
        const perPiece = Number(item.perPiecePrice)   || 0;
        const amount   = item.legacyAmount ? toNumber(item.unitPrice) : roundMoney(qty * perPiece);
        subtotal      += amount;
        taxTotal      += Number(item.tax)      || 0;
        discountTotal += Number(item.discount) || 0;
        return { ...item, unitPrice: amount };
      });
      const shipping          = Number(updatedOrder.shippingCharges) || 0;
      updatedOrder.items          = items;
      updatedOrder.subtotal       = roundMoney(subtotal);
      updatedOrder.taxTotal       = roundMoney(taxTotal);
      updatedOrder.discountTotal  = roundMoney(discountTotal);
      updatedOrder.grandTotal     = roundMoney(subtotal + taxTotal - discountTotal + shipping);
    }

    // Shipping changes the grand total, so apply it BEFORE recalculating the balance.
    if (name === 'shippingCharges') {
      const sub  = parseFloat(updatedOrder.subtotal)      || 0;
      const tax  = parseFloat(updatedOrder.taxTotal)      || 0;
      const disc = parseFloat(updatedOrder.discountTotal) || 0;
      updatedOrder.grandTotal = roundMoney(sub + tax - disc + (parseFloat(value) || 0));
    }

    // Recalculate remaining payment & auto-set payment status
    if (['advanceAmount', 'initialPayment', 'finalPayment', 'cashPaid', 'paymentTerms', 'grandTotal', 'items', 'shippingCharges'].includes(name)) {
      const grandTotal     = Number(updatedOrder.grandTotal || 0);
      const totalPaid      = getOrderPaidAmount(updatedOrder);
      const remaining      = Math.max(0, roundMoney(grandTotal - totalPaid));
      updatedOrder.remainingPayment = remaining;

      // Auto-stamp datetime for first-time payment entry (local time, as the
      // datetime-local inputs and convertToISOString expect).
      const now = formatDateTimeForInput(new Date());
      if (name === 'advanceAmount'  && value > 0 && !updatedOrder.advanceDateTime)        updatedOrder.advanceDateTime        = now;
      if (name === 'initialPayment' && value > 0 && !updatedOrder.initialPaymentDateTime) updatedOrder.initialPaymentDateTime = now;
      if (name === 'finalPayment'   && value > 0 && !updatedOrder.finalPaymentDateTime)   updatedOrder.finalPaymentDateTime   = now;
      if (name === 'cashPaid'       && value > 0 && !updatedOrder.cashPaymentDateTime)    updatedOrder.cashPaymentDateTime    = now;

      if      (totalPaid === 0)    updatedOrder.paymentStatus = 'Unpaid';
      else if (remaining <= 0)     updatedOrder.paymentStatus = 'Paid';
      else                         updatedOrder.paymentStatus = 'Partially Paid';
    }

    setEditOrder(updatedOrder);
  };

  const QTY_FIELDS = ['cartonQuantity', 'losePieces', 'piecesPerCarton'];

  const handleEditItemFieldChange = (idx, field, value) => {
    const items = [...editOrder.items];
    const item  = { ...items[idx], [field]: value };

    if (QTY_FIELDS.includes(field)) {
      item.quantityOrdered = toNumber(item.cartonQuantity) * toNumber(item.piecesPerCarton) + toNumber(item.losePieces);
    }
    // Once the quantity or price is touched the amount is qty × price again.
    if (QTY_FIELDS.includes(field) || field === 'perPiecePrice') item.legacyAmount = false;

    items[idx] = item;
    handleEditChange({ target: { name: 'items', value: items } });
  };

  const handleItemProductPick = (idx, sku) => {
    const product = products.find((p) => p.SKU === sku);
    const items   = [...editOrder.items];
    const item    = {
      ...items[idx],
      itemCode: sku,
      ...(product ? {
        itemName:        product.name || '',
        description:     product.category || '',
        perPiecePrice:   product.costPerPiece || '',
        piecesPerCarton: product.piecesPerCarton || items[idx].piecesPerCarton || '',
      } : {}),
      legacyAmount: false,
    };
    if (toNumber(item.cartonQuantity) > 0 || toNumber(item.losePieces) > 0) {
      item.quantityOrdered = toNumber(item.cartonQuantity) * toNumber(item.piecesPerCarton) + toNumber(item.losePieces);
    }
    items[idx] = item;
    handleEditChange({ target: { name: 'items', value: items } });
  };

  const handleItemSourceChange = (idx, value) => {
    const items = [...editOrder.items];
    items[idx]  = {
      ...items[idx],
      itemSource: value,
      ...(value === 'AdminProductList' && {
        itemCode:    '',
        itemName:    '',
        description: '',
        perPiecePrice: '',
        legacyAmount: false,
      }),
    };
    handleEditChange({ target: { name: 'items', value: items } });

    // Open Add Product dialog when switching to NewProduct
    if (value === 'NewProduct') {
      setAddProductTargetIdx(idx);
      setAddProductDialogOpen(true);
    }
  };

  const removeEditItem = (idx) => {
    handleEditChange({ target: { name: 'items', value: editOrder.items.filter((_, i) => i !== idx) } });
  };

  /** Called when a product is successfully created in AddProductDialog. */
  const handleProductAdded = (newProduct) => {
    if (addProductTargetIdx !== null) {
      const items        = [...editOrder.items];
      const piecesPerCarton = Number(newProduct.piecesPerCarton) || 0;
      const cartons      = Number(items[addProductTargetIdx].cartonQuantity) || 0;
      const loose        = Number(items[addProductTargetIdx].losePieces)     || 0;

      items[addProductTargetIdx] = {
        ...items[addProductTargetIdx],
        itemCode:       newProduct.SKU          || '',
        itemName:       newProduct.name         || '',
        description:    newProduct.category     || '',
        perPiecePrice:  newProduct.costPerPiece || '',
        piecesPerCarton: newProduct.piecesPerCarton || '',
        quantityOrdered: cartons * piecesPerCarton + loose,
        legacyAmount:   false,
      };
      handleEditChange({ target: { name: 'items', value: items } });
    }
    setAddProductTargetIdx(null);
  };

  const addEditItem = () => {
    setEditOrder((prev) => ({
      ...prev,
      items: [
        ...(prev?.items || []),
        {
          itemSource:     'AdminProductList',
          itemCode:       '',
          itemName:       '',
          description:    '',
          cartonQuantity: '',
          piecesPerCarton:'',
          losePieces:     '',
          quantityOrdered: 0,
          uom:            'pieces',
          perPiecePrice:  '',
          unitPrice:      '',
          tax:            '',
          discount:       '',
          isNew:          true,
          legacyAmount:   false,
        },
      ],
    }));
  };

  const handleEditSave = async () => {
    setSaving(true);
    try {
      await saveEdit();
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async () => {
    try {
      const isReceivedStatus = String(editOrder.orderStatus || '').toLowerCase() === 'received';
      const isReReceivingPreviouslyReceivedItems = Boolean(editOrder.inventoryReceived)
        && originalOrderStatus !== 'received'
        && isReceivedStatus;

      if (isReReceivingPreviouslyReceivedItems) {
        const confirmed = window.confirm(
          'These purchase order items were already received and their stock was added before. Update the PO status to Received without adding the item quantities again?'
        );
        if (!confirmed) return;
      }

      const currentItems = editOrder.items || [];

      const itemError = currentItems.find((item) =>
        (Number(item.cartonQuantity) > 0 && !(Number(item.piecesPerCarton) > 0))
      ) ? 'Enter Pcs/Carton for every item that has a Carton Qty.'
        : currentItems.some((item) => toNumber(item.perPiecePrice) < 0 || toNumber(item.tax) < 0 || toNumber(item.discount) < 0)
          ? 'Price, tax and discount cannot be negative.'
          : currentItems.some((item) => toNumber(item.discount) > toNumber(item.unitPrice))
            ? 'An item discount cannot exceed that item\'s line amount.'
            : null;
      if (itemError) { alert(itemError); return; }

      const dialogTotals = calculateDialogTotals();
      if (dialogTotals.grandTotal < 0) { alert('Grand total cannot be negative.'); return; }
      const overage = getOrderPaymentOverage({ ...editOrder, grandTotal: dialogTotals.grandTotal });
      if (overage > 0) {
        alert(`Payments exceed the purchase order total by ${currencyPrefix()}${overage.toFixed(2)}. Reduce the paid amount.`);
        return;
      }

      // Rows added in this dialog are tagged isNew (index-based slicing missed
      // new rows when an existing row was deleted in the same edit).
      const newItems = currentItems.filter((item) => item.isNew);

      const { inventoryReceived, ...orderPayload } = editOrder;
      const dataToSend = {
        ...orderPayload,
        subtotal:         roundMoney(dialogTotals.subtotal),
        taxTotal:         roundMoney(dialogTotals.taxTotal),
        discountTotal:    roundMoney(dialogTotals.discountTotal),
        shippingCharges:  roundMoney(editOrder.shippingCharges),
        grandTotal:       roundMoney(dialogTotals.grandTotal),
        remainingPayment: getOrderRemainingAmount({ ...editOrder, grandTotal: dialogTotals.grandTotal }),
        paymentStatus: (() => {
          const paid = getOrderPaidAmount(editOrder);
          if (paid === 0) return 'Unpaid';
          return getOrderRemainingAmount({ ...editOrder, grandTotal: dialogTotals.grandTotal }) <= 0 ? 'Paid' : 'Partially Paid';
        })(),
        finalPayment:     roundMoney(editOrder.finalPayment),
        cashPaid:         roundMoney(editOrder.cashPaid),
        items: currentItems.map(({ legacyAmount, ...item }) => ({
          ...item,
          unitPrice: roundMoney(item.unitPrice),
          tax:       roundMoney(item.tax),
          discount:  roundMoney(item.discount),
        })),
        advancePaymentDateTime: convertToISOString(editOrder.advanceDateTime),
        initialPaymentDateTime: convertToISOString(editOrder.initialPaymentDateTime),
        finalPaymentDateTime:   convertToISOString(editOrder.finalPaymentDateTime),
        cashPaymentDateTime:    convertToISOString(editOrder.cashPaymentDateTime),
        // Only restock newly added items when order is already Received
        newItems: isReceivedStatus && !isReReceivingPreviouslyReceivedItems ? newItems : [],
        skipInventoryUpdate: isReReceivingPreviouslyReceivedItems,
      };

      const response = await API.put(`/purchase-orders/${editOrder._id}`, dataToSend, {
        headers: {  'Content-Type': 'application/json' },
      });

      if (response.data) {
        const updatedOrder = {
          ...response.data,
          inventoryReceived: response.data.inventoryReceived ?? Boolean(inventoryReceived || isReceivedStatus),
          lastEditedAt: response.data.lastEditedAt || response.data.updatedAt || new Date().toISOString(),
        };
        const updater      = (list) =>
          sortByMostRecent(list.map((o) => (o._id === updatedOrder._id ? updatedOrder : o)));
        setOrders(updater);
        setFilteredOrders(updater);
        setEditOpen(false);
        alert('Purchase Order updated successfully');
      }
    } catch (error) {
      console.error('Error updating order:', error);
      alert(error.response?.data?.message || 'Error updating purchase order. Please try again.');
    }
  };

  const handleEditFileUpload = async (e, type) => {
    const file = e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('image', file);
    try {
      const response = await fetch(`${API.defaults.baseURL}/upload`, {
        method:  'POST',
        body:    formData,
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Upload failed');
      const data = await response.json();
      setEditOrder((prev) => ({
        ...prev,
        [type]:      data.url,
        attachments: prev.attachments
          ? prev.attachments.filter((url) => !url.includes(type))
          : [],
      }));
    } catch (error) {
      console.error('File upload error:', error);
    }
  };

  const handleDownloadPDF = async (order) => {
    try {
      const response = await API.get(`/purchase-orders/${order._id}`);
      generatePDF(response.data);
    } catch (error) {
      console.error('Error fetching fresh order data:', error);
      generatePDF(order);
    }
  };

  const selectedVendor = vendors.find((v) => v._id === vendorFilter);
  const reportFilters  = {
    startDate, endDate, statusFilter, paymentFilter,
    vendorLabel: selectedVendor ? getVendorName(selectedVendor) : '',
  };

  const handlePrintReport = () => {
    const rows   = filteredOrders || [];
    const totals = currencyTotalsOf(rows);
    const cell   = (value, extra = '') => `<td${extra}>${escapeHtml(value)}</td>`;

    const rowsHtml = rows.map((order, index) => `
      <tr class="${isCancelledOrder(order) ? 'muted' : ''}">
        ${cell(index + 1, ' class="c"')}
        ${cell(order.poNumber || '-', ' class="b"')}
        ${cell(poDateLabel(order))}
        ${cell(order.vendorName || '-')}
        ${cell(`${(order.items || []).length} / ${totalPieces(order)}`, ' class="r"')}
        ${cell(order.orderStatus || 'Pending')}
        ${cell(paymentStateOf(order))}
        ${cell(poMoney(order, order.grandTotal), ' class="r b"')}
        ${cell(poMoney(order, paidOf(order)), ' class="r"')}
        ${cell(isCancelledOrder(order) ? '-' : poMoney(order, remainingOf(order)), ' class="r"')}
      </tr>`).join('');

    const totalsHtml = totals.map((row) => `
      <tr>
        ${cell(row.key === 'LOCAL' ? 'Orders in your currency' : `Orders in ${row.key === 'DOLLAR' ? 'US dollars' : 'Chinese yuan'}`)}
        ${cell(moneyIn(row.key, row.ordered), ' class="r"')}
        ${cell(moneyIn(row.key, row.paid), ' class="r"')}
        ${cell(moneyIn(row.key, row.remaining), ' class="r"')}
        ${cell(moneyIn(row.key, row.overdue), ' class="r"')}
      </tr>`).join('');
    const cancelledCount = rows.filter(isCancelledOrder).length;

    const html = `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Purchase orders report</title>
          <style>
            * { box-sizing: border-box; }
            body { font-family: Arial, sans-serif; color: #222; margin: 24px; font-size: 12px; }
            .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0f256e; padding-bottom: 12px; margin-bottom: 14px; }
            .head h1 { font-size: 18px; margin: 0 0 4px; color: #0f256e; }
            .head p { margin: 2px 0; color: #555; }
            .title { text-align: right; }
            .title h2 { margin: 0; font-size: 18px; color: #0f256e; letter-spacing: .5px; }
            .filters { color: #555; margin-bottom: 12px; }
            .filters span { margin-right: 18px; }
            table { width: 100%; border-collapse: collapse; }
            th { background: #0f256e; color: #fff; text-align: left; padding: 7px 8px; font-size: 11px; }
            td { padding: 6px 8px; border-bottom: 1px solid #e4e7ee; }
            tr:nth-child(even) td { background: #f8f9fc; }
            .r { text-align: right; } .c { text-align: center; } .b { font-weight: bold; }
            .muted td { color: #999; }
            .totals { width: 60%; margin: 18px 0 0 auto; }
            .totals th { background: #eef1fa; color: #0f256e; }
            .totals td { font-weight: bold; }
            .foot { margin-top: 24px; color: #999; font-size: 10px; text-align: center; }
            @media print { body { margin: 10mm; } }
          </style>
        </head>
        <body>
          <div class="head">
            <div>${getBusinessHeaderHtml()}</div>
            <div class="title"><h2>PURCHASE ORDERS REPORT</h2><p>Generated ${escapeHtml(new Date().toLocaleString())}</p></div>
          </div>
          <div class="filters">${describeFilters(reportFilters).map((line) => `<span>${escapeHtml(line)}</span>`).join('')}</div>
          <table>
            <thead><tr>
              <th class="c">#</th><th>PO number</th><th>Date</th><th>Vendor</th><th class="r">Items / qty</th>
              <th>Order status</th><th>Payment</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Balance</th>
            </tr></thead>
            <tbody>${rowsHtml || '<tr><td colspan="10" class="c">No purchase orders match these filters.</td></tr>'}</tbody>
          </table>
          <table class="totals">
            <thead><tr>
              <th>${escapeHtml(`Totals (${rows.length} order${rows.length === 1 ? '' : 's'}${cancelledCount ? `, ${cancelledCount} cancelled not counted` : ''})`)}</th>
              <th class="r">Ordered</th><th class="r">Paid</th><th class="r">Balance due</th><th class="r">Overdue</th>
            </tr></thead>
            <tbody>${totalsHtml || '<tr><td colspan="5">No orders</td></tr>'}</tbody>
          </table>
          <div class="foot">Cancelled orders are listed but not added to the totals.</div>
        </body>
      </html>`;

    const w = window.open('', '_blank');
    if (!w?.document) { alert('Popup blocked. Allow popups to print.'); return; }
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 250);
  };

  // ── Order details (expanded row / phone card) ─────────────────────────────

  const renderOrderDetails = (order) => {
    const payments = paymentsOf(order);
    const due      = dueDateOf(order);
    const files    = [
      order.bankReceipt && { label: 'Bank receipt', url: order.bankReceipt },
      order.chequeReceipt && { label: 'Cheque', url: order.chequeReceipt },
      ...(order.attachments || [])
        .filter((url) => url && url !== order.bankReceipt && url !== order.chequeReceipt)
        .map((url, i) => ({ label: `File ${i + 1}`, url })),
    ].filter(Boolean);

    return (
      <Grid container spacing={2}>
        <Grid item xs={12} lg={6}>
          <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>Items</Typography>
          <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
            {(order.items || []).map((item, i) => (
              <Stack
                key={i}
                direction="row"
                justifyContent="space-between"
                spacing={2}
                sx={{ px: 1.5, py: 1, borderTop: i ? 1 : 0, borderColor: 'divider' }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{item.itemName || item.itemCode || '-'}</Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {toNumber(item.quantityOrdered)} {item.uom || 'pcs'} × {poMoney(order, item.perPiecePrice)}
                    {toNumber(item.tax) > 0 && ` · tax ${fmtAmount(item.tax)}`}
                    {toNumber(item.discount) > 0 && ` · disc ${fmtAmount(item.discount)}`}
                  </Typography>
                </Box>
                <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{poMoney(order, lineAmount(item))}</Typography>
              </Stack>
            ))}
            {!(order.items || []).length && <Typography variant="body2" sx={{ p: 1.5, color: 'text.secondary' }}>No items</Typography>}
          </Box>
          <Box sx={{ mt: 1, px: 0.5 }}>
            <DetailLine label="Subtotal">{poMoney(order, order.subtotal)}</DetailLine>
            {toNumber(order.taxTotal) > 0 && <DetailLine label="Tax">{poMoney(order, order.taxTotal)}</DetailLine>}
            {toNumber(order.discountTotal) > 0 && <DetailLine label="Discount">− {poMoney(order, order.discountTotal)}</DetailLine>}
            {toNumber(order.shippingCharges) > 0 && <DetailLine label="Shipping">{poMoney(order, order.shippingCharges)}</DetailLine>}
            <DetailLine label={<b>Grand total</b>}>{poMoney(order, order.grandTotal)}</DetailLine>
          </Box>
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>Payments</Typography>
          <DetailLine label="Terms">{order.paymentTerms || '-'}</DetailLine>
          <DetailLine label="Method">{order.paymentMethod || '-'}</DetailLine>
          {due && <DetailLine label="Due">{shortDate(due)}{isOverdue(order) && <Chip label="Overdue" size="small" color="error" sx={{ ml: 1, height: 20 }} />}</DetailLine>}
          {payments.map((payment) => (
            <DetailLine key={payment.label} label={`${payment.label}${payment.date ? ` · ${shortDate(payment.date)}` : ''}`}>
              {poMoney(order, payment.amount)}
            </DetailLine>
          ))}
          {!payments.length && <Typography variant="body2" sx={{ color: 'text.secondary', py: 0.5 }}>No payments recorded yet.</Typography>}
          {files.length > 0 && (
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>
              {files.map((file) => (
                <Button key={file.url} size="small" variant="outlined" startIcon={<AttachFileIcon />} href={file.url} target="_blank" rel="noopener noreferrer">
                  {file.label}
                </Button>
              ))}
            </Stack>
          )}
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>Delivery</Typography>
          <DetailLine label="Ship to">{order.shipToName || '-'}</DetailLine>
          {order.shipToPhone && <DetailLine label="Phone">{order.shipToPhone}</DetailLine>}
          {order.shipToAddress && <DetailLine label="Address">{order.shipToAddress}</DetailLine>}
          {order.deliveryMethod && <DetailLine label="Method">{order.deliveryMethod}</DetailLine>}
          {order.deliveryLocation && <DetailLine label="Location">{order.deliveryLocation}</DetailLine>}
          {order.expectedDeliveryDate && <DetailLine label="Expected">{shortDate(order.expectedDeliveryDate)}</DetailLine>}
          {order.createdBy && <DetailLine label="Created by">{order.createdBy}</DetailLine>}
          {order.approvedBy && <DetailLine label="Approved by">{order.approvedBy}</DetailLine>}
          {order.reference && <DetailLine label="Notes">{order.reference}</DetailLine>}
        </Grid>
      </Grid>
    );
  };

  const renderActions = (order) => (
    <Stack direction="row" spacing={0.25} justifyContent="flex-end">
      <Tooltip title="Edit">
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); handleEdit(order); }} aria-label={`Edit ${order.poNumber}`}>
          <EditIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title="Download PDF">
        <IconButton size="small" color="primary" onClick={(e) => { e.stopPropagation(); handleDownloadPDF(order); }} aria-label={`PDF for ${order.poNumber}`}>
          <PictureAsPdfIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title="Delete">
        <IconButton size="small" color="error" onClick={(e) => { e.stopPropagation(); handleDelete(order); }} aria-label={`Delete ${order.poNumber}`}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Stack>
  );

  const renderPaidCell = (order) => {
    const total = toNumber(order.grandTotal);
    const share = total > 0 ? Math.min(100, Math.round((paidOf(order) / total) * 100)) : 0;
    return (
      <Box sx={{ minWidth: 96 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{poMoney(order, paidOf(order))}</Typography>
        <LinearProgress
          variant="determinate"
          value={isCancelledOrder(order) ? 0 : share}
          color={share >= 100 ? 'success' : 'primary'}
          sx={{ mt: 0.5, height: 4, borderRadius: 2 }}
        />
      </Box>
    );
  };

  const renderBalance = (order) => {
    if (isCancelledOrder(order)) {
      const refund = refundDueOf(order);
      return refund > 0
        ? <Typography variant="body2" sx={{ color: 'info.main', fontWeight: 700 }}>Refund {poMoney(order, refund)}</Typography>
        : <Typography variant="body2" sx={{ color: 'text.disabled' }}>—</Typography>;
    }
    const remaining = remainingOf(order);
    return (
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: remaining > 0 ? 'error.main' : 'success.main' }}>
          {poMoney(order, remaining)}
        </Typography>
        {isOverdue(order) && <Typography variant="caption" sx={{ color: 'error.main', fontWeight: 700 }}>Overdue</Typography>}
        {overpaidOf(order) > 0 && <Typography variant="caption" sx={{ color: 'info.main', display: 'block' }}>Overpaid {poMoney(order, overpaidOf(order))}</Typography>}
      </Box>
    );
  };

  const statusChip = (order) => (
    <Chip
      label={order.orderStatus || 'Pending'}
      size="small"
      color={ORDER_STATUS_COLOR[order.orderStatus || 'Pending'] || 'default'}
      variant="outlined"
      sx={{ fontWeight: 700 }}
    />
  );

  const paymentChip = (order) => {
    const state = paymentStateOf(order);
    return <Chip label={state} size="small" color={PAYMENT_STATE_COLOR[state] || 'default'} sx={{ fontWeight: 700 }} />;
  };

  // ── Edit Dialog ────────────────────────────────────────────────────────────

  const renderEditDialog = () => {
    if (!editOrder) return null;
    const totals   = calculateDialogTotals();
    const editMoney = (value) => poMoney(editOrder, value);
    const paid     = getOrderPaidAmount(editOrder);
    const balance  = Math.max(0, roundMoney(totals.grandTotal - paid));
    const overage  = getEditPaymentOverage();
    const terms    = editOrder.paymentTerms;
    const dueKey   = calculateDueDate(terms, editOrder.poDate);
    const pieces   = (editOrder.items || []).reduce((sum, item) => sum + toNumber(item.quantityOrdered), 0);
    const share    = totals.grandTotal > 0 ? Math.min(100, Math.round((paid / totals.grandTotal) * 100)) : 0;
    const prefix   = poPrefix(editOrder).trim();
    const moneyField = { InputProps: { startAdornment: <InputAdornment position="start">{prefix}</InputAdornment> } };
    const vendorOptions = vendors.map(getVendorName).filter(Boolean);
    if (editOrder.vendorName && !vendorOptions.includes(editOrder.vendorName)) vendorOptions.unshift(editOrder.vendorName);
    const productOptions = vendorProducts();

    const paymentField = (label, name, dateName, required = false) => (
      <>
        <Grid item xs={12} sm={6}>
          <TextField
            fullWidth size="small" type="number" label={label} name={name} required={required}
            value={editOrder[name] || ''} onChange={handleEditChange}
            inputProps={{ min: 0, step: 'any' }} {...moneyField}
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            fullWidth size="small" type="datetime-local" label={`${label} date & time`} name={dateName}
            value={editOrder[dateName] || ''} onChange={handleEditChange} InputLabelProps={{ shrink: true }}
          />
        </Grid>
      </>
    );

    return (
      <Dialog
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        maxWidth="xl"
        fullWidth
        fullScreen={isPhone}
        PaperProps={{ sx: { borderRadius: isPhone ? 0 : 3, bgcolor: 'background.default' } }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
          <ReceiptLongOutlinedIcon color="primary" />
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, fontSize: '1.15rem', lineHeight: 1.2 }}>Edit purchase order</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }} noWrap>
              {editOrder.poNumber} · {editOrder.vendorName || 'No vendor'}
            </Typography>
          </Box>
          <IconButton onClick={() => setEditOpen(false)} disabled={saving} aria-label="Close">
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ p: { xs: 1.5, sm: 3 }, pt: { xs: 2, sm: 3 }, ...NO_SPIN_SX }}>
          <Grid container spacing={2.5} sx={{ pt: 2 }}>
            <Grid item xs={12} lg={8}>
              <Stack spacing={2.5}>

                {/* 1. Items */}
                <EditSection
                  number={1}
                  title="Items"
                  subtitle={`${editOrder.items.length} item${editOrder.items.length === 1 ? '' : 's'} · ${pieces} pcs`}
                  action={<Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={addEditItem}>Add item</Button>}
                >
                  <Stack spacing={1.5}>
                    {editOrder.items.map((item, idx) => (
                      <Box
                        key={idx}
                        sx={{
                          border: 1, borderColor: 'divider', borderRadius: 2.5, p: { xs: 1.5, sm: 2 },
                          bgcolor: (t) => alpha(t.palette.primary.main, darkMode ? 0.05 : 0.025),
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
                          <Box sx={{ width: 24, height: 24, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText', display: 'grid', placeItems: 'center', fontSize: '0.75rem', fontWeight: 800, flexShrink: 0 }}>
                            {idx + 1}
                          </Box>
                          <Typography sx={{ fontWeight: 700, flexGrow: 1, minWidth: 0 }} noWrap>
                            {item.itemName || `Item ${idx + 1}`}
                          </Typography>
                          {item.itemCode && <Chip label={item.itemCode} size="small" variant="outlined" color="primary" sx={{ display: { xs: 'none', sm: 'flex' } }} />}
                          <Typography sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                            {editMoney(toNumber(item.unitPrice) + toNumber(item.tax) - toNumber(item.discount))}
                          </Typography>
                          <Tooltip title={editOrder.items.length === 1 ? 'An order needs at least one item' : 'Remove item'}>
                            <span>
                              <IconButton size="small" color="error" onClick={() => removeEditItem(idx)} disabled={editOrder.items.length === 1} aria-label="Remove item">
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Stack>

                        <Grid container spacing={1.5}>
                          <Grid item xs={12} sm={4} md={3}>
                            <TextField select fullWidth size="small" label="Product" value={item.itemSource || 'AdminProductList'} onChange={(e) => handleItemSourceChange(idx, e.target.value)}>
                              <MenuItem value="AdminProductList">Existing product</MenuItem>
                              <MenuItem value="NewProduct">New product</MenuItem>
                            </TextField>
                          </Grid>
                          <Grid item xs={12} sm={8} md={5}>
                            {item.itemSource === 'AdminProductList' ? (
                              <TextField
                                select fullWidth size="small" required label="SKU / product"
                                value={productOptions.some((p) => p.SKU === item.itemCode) ? item.itemCode : (item.itemCode ? '__current' : '')}
                                onChange={(e) => e.target.value !== '__current' && handleItemProductPick(idx, e.target.value)}
                              >
                                {item.itemCode && !productOptions.some((p) => p.SKU === item.itemCode) && (
                                  <MenuItem value="__current">{item.itemCode} — {item.itemName}</MenuItem>
                                )}
                                {productOptions.map((product) => (
                                  <MenuItem key={product._id || product.SKU} value={product.SKU}>{product.SKU} — {product.name}</MenuItem>
                                ))}
                                {!productOptions.length && !item.itemCode && <MenuItem disabled value="">No products for this vendor</MenuItem>}
                              </TextField>
                            ) : (
                              <Stack direction="row" spacing={1}>
                                <TextField fullWidth size="small" required label="SKU" value={item.itemCode || ''} onChange={(e) => handleEditItemFieldChange(idx, 'itemCode', e.target.value)} />
                                {!item.itemCode && (
                                  <Button variant="outlined" size="small" onClick={() => { setAddProductTargetIdx(idx); setAddProductDialogOpen(true); }} sx={{ whiteSpace: 'nowrap', borderStyle: 'dashed' }}>
                                    Fill details
                                  </Button>
                                )}
                              </Stack>
                            )}
                          </Grid>
                          <Grid item xs={12} md={4}>
                            <TextField fullWidth size="small" required label="Item name" value={item.itemName || ''} onChange={(e) => handleEditItemFieldChange(idx, 'itemName', e.target.value)} />
                          </Grid>

                          <Grid item xs={6} sm={2}>
                            <TextField fullWidth size="small" type="number" label="Cartons" value={item.cartonQuantity ?? ''} inputProps={{ min: 0 }} onChange={(e) => handleEditItemFieldChange(idx, 'cartonQuantity', e.target.value)} />
                          </Grid>
                          <Grid item xs={6} sm={2}>
                            <TextField fullWidth size="small" type="number" label="Per carton" value={item.piecesPerCarton ?? ''} inputProps={{ min: 0 }} onChange={(e) => handleEditItemFieldChange(idx, 'piecesPerCarton', e.target.value)} />
                          </Grid>
                          <Grid item xs={6} sm={2}>
                            <TextField fullWidth size="small" type="number" label="Loose" value={item.losePieces ?? ''} inputProps={{ min: 0 }} onChange={(e) => handleEditItemFieldChange(idx, 'losePieces', e.target.value)} />
                          </Grid>
                          <Grid item xs={6} sm={2}>
                            <TextField
                              fullWidth size="small" label="Total qty" value={item.quantityOrdered ?? 0}
                              InputProps={{ readOnly: true }}
                              sx={{ '& .MuiInputBase-root': { bgcolor: 'action.hover', fontWeight: 800 } }}
                            />
                          </Grid>
                          <Grid item xs={12} sm={4}>
                            <TextField select fullWidth size="small" label="Unit" value={item.uom || 'pieces'} onChange={(e) => handleEditItemFieldChange(idx, 'uom', e.target.value)}>
                              {DEFAULT_UOM.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
                            </TextField>
                          </Grid>

                          <Grid item xs={6} sm={3}>
                            <TextField
                              fullWidth size="small" type="number" required label="Price per piece"
                              value={item.perPiecePrice ?? ''} inputProps={{ min: 0, step: 'any' }}
                              helperText={item.legacyAmount ? 'Not saved on this older order' : undefined}
                              onChange={(e) => handleEditItemFieldChange(idx, 'perPiecePrice', e.target.value)}
                              {...moneyField}
                            />
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <TextField
                              fullWidth size="small" label="Amount (qty × price)" value={fmtAmount(item.unitPrice)}
                              InputProps={{ readOnly: true, startAdornment: <InputAdornment position="start">{prefix}</InputAdornment> }}
                              sx={{ '& .MuiInputBase-root': { bgcolor: 'action.hover', fontWeight: 700 } }}
                            />
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <TextField fullWidth size="small" type="number" label="Tax" value={item.tax ?? ''} inputProps={{ min: 0, step: 'any' }} onChange={(e) => handleEditItemFieldChange(idx, 'tax', e.target.value)} {...moneyField} />
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <TextField fullWidth size="small" type="number" label="Discount" value={item.discount ?? ''} inputProps={{ min: 0, step: 'any' }} onChange={(e) => handleEditItemFieldChange(idx, 'discount', e.target.value)} {...moneyField} />
                          </Grid>
                          <Grid item xs={12}>
                            <TextField fullWidth size="small" label="Description (optional)" value={item.description || ''} onChange={(e) => handleEditItemFieldChange(idx, 'description', e.target.value)} />
                          </Grid>
                        </Grid>
                      </Box>
                    ))}
                    <Button
                      fullWidth variant="text" startIcon={<AddIcon />} onClick={addEditItem}
                      sx={{ border: 1, borderStyle: 'dashed', borderColor: 'divider', borderRadius: 2.5, py: 1.25 }}
                    >
                      Add another item
                    </Button>
                  </Stack>
                </EditSection>

                {/* 2. Payment */}
                <EditSection number={2} title="Payment" subtitle="Terms, payments made so far and receipts.">
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={6}>
                      <TextField select fullWidth size="small" label="Payment terms" name="paymentTerms" value={terms || ''} onChange={handleEditChange}>
                        {PAYMENT_TERMS_OPTIONS.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField select fullWidth size="small" label="Payment method" name="paymentMethod" value={editOrder.paymentMethod || ''} onChange={handleEditChange}>
                        <MenuItem value=""><em>Not set</em></MenuItem>
                        {PAYMENT_METHOD_OPTIONS.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                      </TextField>
                    </Grid>

                    {dueKey && (
                      <Grid item xs={12}>
                        <Alert severity={balance > 0 && new Date(`${dueKey}T23:59:59`) < new Date() ? 'error' : 'info'} sx={{ py: 0.25 }}>
                          Payment due on <b>{shortDate(`${dueKey}T00:00:00`)}</b> ({terms} from the PO date).
                        </Alert>
                      </Grid>
                    )}

                    {terms === 'Advance Payment' && (
                      <>
                        {paymentField('Advance', 'advanceAmount', 'advanceDateTime', true)}
                        {paymentField('Final payment', 'finalPayment', 'finalPaymentDateTime')}
                      </>
                    )}
                    {terms === 'Partial Payment' && (
                      <>
                        {paymentField('Initial payment', 'initialPayment', 'initialPaymentDateTime', true)}
                        {paymentField('Final payment', 'finalPayment', 'finalPaymentDateTime')}
                      </>
                    )}
                    {terms === 'Cash Payment' && paymentField('Cash paid', 'cashPaid', 'cashPaymentDateTime', true)}
                    {['Net 30', 'Net 60', 'COD'].includes(terms) && (
                      <>
                        {paymentField('Payment', 'cashPaid', 'cashPaymentDateTime')}
                        <Grid item xs={12}>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            Record the amount once you pay the vendor.
                          </Typography>
                        </Grid>
                      </>
                    )}

                    {overage > 0 && (
                      <Grid item xs={12}>
                        <Alert severity="warning" sx={{ py: 0.25 }}>
                          Payments are {editMoney(overage)} more than the order total. Reduce a payment before saving.
                        </Alert>
                      </Grid>
                    )}

                    {['Bank Transfer', 'Cheque'].includes(editOrder.paymentMethod) && (
                      <Grid item xs={12}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                          <Button component="label" variant="outlined" size="small" startIcon={<AttachFileIcon />}>
                            Upload {editOrder.paymentMethod === 'Cheque' ? 'cheque' : 'bank receipt'}
                            <input
                              hidden type="file" accept=".png,.jpg,.jpeg,.pdf"
                              onChange={(e) => handleEditFileUpload(e, editOrder.paymentMethod === 'Cheque' ? 'chequeReceipt' : 'bankReceipt')}
                            />
                          </Button>
                          {(editOrder.paymentMethod === 'Cheque' ? editOrder.chequeReceipt : editOrder.bankReceipt) && (
                            <Button
                              size="small"
                              href={editOrder.paymentMethod === 'Cheque' ? editOrder.chequeReceipt : editOrder.bankReceipt}
                              target="_blank" rel="noopener noreferrer"
                              startIcon={<CheckCircleOutlineIcon color="success" />}
                            >
                              View current file
                            </Button>
                          )}
                        </Stack>
                      </Grid>
                    )}
                  </Grid>
                </EditSection>

                {/* 3. Vendor & delivery */}
                <EditSection number={3} title="Vendor & delivery" subtitle="Who you buy from and where the goods go.">
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} md={6}>
                      <TextField select fullWidth size="small" required label="Vendor" name="vendorName" value={editOrder.vendorName || ''} onChange={handleEditChange}>
                        {vendorOptions.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField fullWidth size="small" label="Vendor phone" name="vendorPhone" value={editOrder.vendorPhone || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField fullWidth size="small" label="Vendor email" name="vendorEmail" value={editOrder.vendorEmail || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField fullWidth size="small" label="Vendor address" name="vendorAddress" value={editOrder.vendorAddress || ''} onChange={handleEditChange} />
                    </Grid>

                    <Grid item xs={12}><Divider textAlign="left"><Typography variant="caption" sx={{ fontWeight: 800, color: 'text.secondary' }}>SHIP TO</Typography></Divider></Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth size="small" required label="Contact person" name="shipToName" value={editOrder.shipToName || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth size="small" required label="Contact number" name="shipToPhone" value={editOrder.shipToPhone || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth size="small" required type="email" label="Contact email" name="shipToEmail" value={editOrder.shipToEmail || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField fullWidth size="small" required multiline minRows={2} label="Shipping address" name="shipToAddress" value={editOrder.shipToAddress || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField select fullWidth size="small" label="Delivery method" name="deliveryMethod" value={editOrder.deliveryMethod || ''} onChange={handleEditChange}>
                        <MenuItem value=""><em>Not set</em></MenuItem>
                        {DEFAULT_DELIVERY_METHODS.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth size="small" type="date" label="Expected delivery" name="expectedDeliveryDate" value={editOrder.expectedDeliveryDate || ''} onChange={handleEditChange} InputLabelProps={{ shrink: true }} />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth size="small" label="Delivery location / warehouse" name="deliveryLocation" value={editOrder.deliveryLocation || ''} onChange={handleEditChange} />
                    </Grid>
                  </Grid>
                </EditSection>

                {/* 4. Order details */}
                <EditSection number={4} title="Order details">
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField fullWidth size="small" label="PO number" name="poNumber" value={editOrder.poNumber || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField fullWidth size="small" required type="date" label="PO date" name="poDate" value={editOrder.poDate || ''} onChange={handleEditChange} InputLabelProps={{ shrink: true }} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField
                        select fullWidth size="small" label="Order status" name="orderStatus" value={editOrder.orderStatus || 'Pending'} onChange={handleEditChange}
                        helperText={editOrder.orderStatus === 'Received' && originalOrderStatus !== 'received' ? 'Stock is added for the items when you save.' : undefined}
                      >
                        {DEFAULT_STATUS.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField select fullWidth size="small" label="Currency" name="currency" value={editOrder.currency || 'PKR'} onChange={handleEditChange}>
                        {DEFAULT_CURRENCY.map((c) => <MenuItem key={c} value={c}>{CURRENCY_LABELS[c]()}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField select fullWidth size="small" label="Purchase type" name="purchaseType" value={editOrder.purchaseType || 'Local'} onChange={handleEditChange}>
                        {DEFAULT_PURCHASE_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField fullWidth size="small" type="number" label="Credit amount" name="creditAmount" value={editOrder.creditAmount || ''} onChange={handleEditChange} {...moneyField} />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth size="small" label="Created by" name="createdBy" value={editOrder.createdBy || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth size="small" label="Approved by" name="approvedBy" value={editOrder.approvedBy || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth size="small" label="Advance approved by" name="advanceApprovedBy" value={editOrder.advanceApprovedBy || ''} onChange={handleEditChange} />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField fullWidth size="small" multiline minRows={2} label="Notes" name="reference" value={editOrder.reference || ''} onChange={handleEditChange} placeholder="Optional notes for this order" />
                    </Grid>
                  </Grid>
                </EditSection>
              </Stack>
            </Grid>

            {/* Summary */}
            <Grid item xs={12} lg={4}>
              <Box sx={{ position: { lg: 'sticky' }, top: { lg: 0 } }}>
                <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
                  <Box sx={{ p: 2.5, color: '#fff', background: 'linear-gradient(135deg, #1565c0 0%, #4527a0 100%)' }}>
                    <Typography variant="caption" sx={{ opacity: 0.85, fontWeight: 700 }}>Order total</Typography>
                    <Typography sx={{ fontWeight: 800, fontSize: '1.9rem', lineHeight: 1.15 }}>{editMoney(totals.grandTotal)}</Typography>
                    <Typography variant="body2" sx={{ opacity: 0.85 }}>
                      {editOrder.items.length} item{editOrder.items.length === 1 ? '' : 's'} · {pieces} pcs
                    </Typography>
                  </Box>
                  <Box sx={{ p: 2.5 }}>
                    <DetailLine label="Subtotal">{editMoney(totals.subtotal)}</DetailLine>
                    <DetailLine label="Tax">{editMoney(totals.taxTotal)}</DetailLine>
                    <DetailLine label="Discount">− {editMoney(totals.discountTotal)}</DetailLine>
                    <TextField
                      fullWidth size="small" type="number" label="Shipping charges" name="shippingCharges"
                      value={editOrder.shippingCharges ?? ''} onChange={handleEditChange}
                      inputProps={{ min: 0, step: 'any' }} sx={{ my: 1.25 }} {...moneyField}
                    />
                    <Divider sx={{ my: 1 }} />
                    <DetailLine label={<b>Grand total</b>}><b>{editMoney(totals.grandTotal)}</b></DetailLine>
                    <DetailLine label="Paid"><Box component="span" sx={{ color: 'success.main' }}>{editMoney(paid)}</Box></DetailLine>
                    <DetailLine label="Still to pay"><Box component="span" sx={{ color: balance > 0 ? 'error.main' : 'success.main' }}>{editMoney(balance)}</Box></DetailLine>
                    <LinearProgress variant="determinate" value={share} color={share >= 100 ? 'success' : 'primary'} sx={{ mt: 1.25, height: 6, borderRadius: 3 }} />
                    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1.5 }}>
                      {paymentChip({ ...editOrder, grandTotal: totals.grandTotal })}
                      {statusChip(editOrder)}
                      {terms && <Chip label={terms} size="small" variant="outlined" />}
                    </Stack>
                  </Box>
                </Paper>
              </Box>
            </Grid>
          </Grid>
        </DialogContent>

        <DialogActions sx={{ px: { xs: 2, sm: 3 }, py: 1.5, borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography sx={{ flexGrow: 1, fontWeight: 800, display: { xs: 'none', sm: 'block' } }}>
            Total {editMoney(totals.grandTotal)}
            <Typography component="span" variant="body2" sx={{ color: 'text.secondary', ml: 1.5 }}>
              still to pay {editMoney(balance)}
            </Typography>
          </Typography>
          <Button onClick={() => setEditOpen(false)} color="inherit" disabled={saving}>Cancel</Button>
          <Button onClick={handleEditSave} variant="contained" disabled={saving} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </DialogActions>
      </Dialog>
    );
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  const totalPages      = Math.max(1, Math.ceil(filteredOrders.length / ROWS_PER_PAGE));
  const paginatedOrders = filteredOrders.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
  const summary         = summarize(filteredOrders);
  const local           = summary.local;
  const foreign         = summary.currencies.filter((key) => key !== 'LOCAL');
  const hasFilters      = Boolean(search || vendorFilter || statusFilter || paymentFilter || startDate || endDate);
  const clearFilters    = () => {
    setSearch(''); setVendorFilter(''); setStatusFilter(''); setPaymentFilter(''); setStartDate(''); setEndDate('');
  };
  const highlightSx = (order) => (highlightPo && order.poNumber === highlightPo && Date.now() < highlightUntil ? {
    animation: 'poBlink 1s linear 4',
    '@keyframes poBlink': {
      '0%, 100%': { backgroundColor: 'transparent' },
      '50%': { backgroundColor: alpha(theme.palette.warning.main, 0.25) },
    },
  } : {});

  const emptyState = (
    <Box sx={{ py: 7, textAlign: 'center', px: 2 }}>
      <ReceiptLongOutlinedIcon sx={{ fontSize: 44, color: 'text.disabled' }} />
      <Typography sx={{ fontWeight: 700, mt: 1 }}>
        {loading ? 'Loading purchase orders…' : orders.length ? 'No purchase orders match these filters' : 'No purchase orders yet'}
      </Typography>
      {!loading && (
        orders.length
          ? <Button sx={{ mt: 1.5 }} onClick={clearFilters} startIcon={<FilterAltOffIcon />}>Clear filters</Button>
          : <Button sx={{ mt: 1.5 }} variant="contained" component={RouterLink} to="/admin/add-purchase" startIcon={<AddIcon />}>New purchase order</Button>
      )}
    </Box>
  );

  return (
    <Fade in timeout={300}>
      <Box sx={{ maxWidth: 1600, mx: 'auto', px: { xs: 0.5, sm: 1, md: 2 }, py: { xs: 1, md: 2 } }}>

        {/* ── Header ── */}
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} sx={{ mb: 2.5 }}>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.2 }}>
              Purchase orders
            </Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>
              Everything you have ordered from vendors, what you have paid and what is still due.
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
            <Button variant="outlined" startIcon={<PrintIcon />} onClick={handlePrintReport} disabled={!filteredOrders.length}>Print</Button>
            <Button variant="outlined" startIcon={<PictureAsPdfIcon />} onClick={() => generatePOListPDF(filteredOrders, reportFilters)} disabled={!filteredOrders.length}>PDF</Button>
            <Button variant="contained" startIcon={<AddIcon />} component={RouterLink} to="/admin/add-purchase">New purchase order</Button>
          </Stack>
        </Stack>

        {/* ── Summary ── */}
        <Grid container spacing={{ xs: 1.5, md: 2 }} sx={{ mb: 2.5 }}>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Purchase orders"
              value={summary.orders.toLocaleString()}
              hint={`${summary.open} open · ${summary.received} received${summary.cancelled ? ` · ${summary.cancelled} cancelled` : ''}`}
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard label="Total ordered" value={moneyIn('LOCAL', local.ordered)} hint={summary.cancelled ? 'Cancelled orders not counted' : 'All orders shown'} tone="info" />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard label="Paid to vendors" value={moneyIn('LOCAL', local.paid)} progress={summary.paidShare} hint={`${summary.paidShare}% of the total`} tone="success" />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Still to pay"
              value={moneyIn('LOCAL', local.remaining)}
              hint={summary.overdueCount ? `${moneyIn('LOCAL', local.overdue)} overdue on ${summary.overdueCount} order${summary.overdueCount === 1 ? '' : 's'}` : 'Nothing overdue'}
              tone={summary.overdueCount ? 'error' : 'warning'}
            />
          </Grid>
          {foreign.length > 0 && (
            <Grid item xs={12}>
              <Alert severity="info" variant="outlined" sx={{ py: 0.25 }}>
                Orders in other currencies are totalled on their own:{' '}
                {foreign.map((key) => `${moneyIn(key, summary.byCurrency[key].ordered)} ordered, ${moneyIn(key, summary.byCurrency[key].remaining)} still to pay`).join(' · ')}
              </Alert>
            </Grid>
          )}
        </Grid>

        {/* ── Filters ── */}
        <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 3, mb: 2 }}>
          <Grid container spacing={1.5} alignItems="center">
            <Grid item xs={12} md={4} lg={3}>
              <TextField
                fullWidth size="small" placeholder="Search PO number, vendor, item…" value={search}
                onChange={(e) => setSearch(e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4} lg={2}>
              <TextField select fullWidth size="small" label="Vendor" value={vendorFilter} onChange={(e) => setVendorFilter(e.target.value)}>
                <MenuItem value="">All vendors</MenuItem>
                {vendors.map((v) => <MenuItem key={v._id} value={v._id}>{getVendorName(v)}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={3} md={2} lg={1.5}>
              <TextField select fullWidth size="small" label="Order status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {DEFAULT_STATUS.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={3} md={2} lg={1.5}>
              <TextField select fullWidth size="small" label="Payment" value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {['Unpaid', 'Partially Paid', 'Paid', 'Overdue'].map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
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
          </Grid>
        </Paper>

        {/* ── List ── */}
        {isMobile ? (
          <Stack spacing={1.5}>
            {paginatedOrders.map((order) => {
              const open = expandedId === order._id;
              return (
                <Paper
                  key={order._id}
                  variant="outlined"
                  ref={(el) => { if (order.poNumber) rowRefs.current[order.poNumber] = el; }}
                  sx={{ borderRadius: 3, overflow: 'hidden', ...highlightSx(order) }}
                >
                  <Box onClick={() => setExpandedId(open ? null : order._id)} sx={{ p: 2, cursor: 'pointer' }}>
                    <Stack direction="row" justifyContent="space-between" spacing={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 800 }} noWrap>{order.vendorName || 'No vendor'}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {order.poNumber} · {poDateLabel(order)}
                        </Typography>
                      </Box>
                      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                        <Typography sx={{ fontWeight: 800 }}>{poMoney(order, order.grandTotal)}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{(order.items || []).length} item{(order.items || []).length === 1 ? '' : 's'} · {totalPieces(order)} pcs</Typography>
                      </Box>
                    </Stack>
                    <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
                      {statusChip(order)}
                      {paymentChip(order)}
                      {getPurchaseOrderEditedAt(order) && <Chip label="Edited" size="small" variant="outlined" color="info" />}
                    </Stack>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-end" sx={{ mt: 1.25 }}>
                      <Box sx={{ flexGrow: 1, mr: 2 }}>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>Paid</Typography>
                        {renderPaidCell(order)}
                      </Box>
                      <Box sx={{ textAlign: 'right' }}>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>Balance</Typography>
                        {renderBalance(order)}
                      </Box>
                    </Stack>
                  </Box>
                  <Collapse in={open} unmountOnExit>
                    <Box sx={{ px: 2, pb: 2 }}>{renderOrderDetails(order)}</Box>
                  </Collapse>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 1, py: 0.5, borderTop: 1, borderColor: 'divider' }}>
                    <Button size="small" onClick={() => setExpandedId(open ? null : order._id)} endIcon={<KeyboardArrowDownIcon sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />}>
                      {open ? 'Hide details' : 'Details'}
                    </Button>
                    {renderActions(order)}
                  </Stack>
                </Paper>
              );
            })}
            {!paginatedOrders.length && <Paper variant="outlined" sx={{ borderRadius: 3 }}>{emptyState}</Paper>}
          </Stack>
        ) : (
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
            <Table size="small" sx={{ '& td, & th': { px: 1.5 }, '& th': { fontWeight: 800, color: 'text.secondary', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: 0.3, whiteSpace: 'nowrap', py: 1.5 } }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" />
                  <TableCell>PO number</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Vendor</TableCell>
                  <TableCell align="right">Items</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Total</TableCell>
                  <TableCell>Paid</TableCell>
                  <TableCell align="right">Balance</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {paginatedOrders.map((order) => {
                  const open = expandedId === order._id;
                  const muted = isCancelledOrder(order);
                  return (
                    <React.Fragment key={order._id}>
                      <TableRow
                        hover
                        ref={(el) => { if (order.poNumber) rowRefs.current[order.poNumber] = el; }}
                        onClick={() => setExpandedId(open ? null : order._id)}
                        sx={{ cursor: 'pointer', '& > td': { borderBottom: open ? 0 : undefined, py: 1.25, opacity: muted ? 0.6 : 1 }, ...highlightSx(order) }}
                      >
                        <TableCell padding="checkbox">
                          <IconButton size="small" aria-label={open ? 'Hide details' : 'Show details'}>
                            <KeyboardArrowDownIcon fontSize="small" sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />
                          </IconButton>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>{order.poNumber}</Typography>
                          {getPurchaseOrderEditedAt(order) && (
                            <Tooltip title={`Edited on ${new Date(getPurchaseOrderEditedAt(order)).toLocaleString()}`}>
                              <Typography variant="caption" sx={{ color: 'info.main', fontWeight: 700 }}>Edited</Typography>
                            </Tooltip>
                          )}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{poDateLabel(order)}</TableCell>
                        <TableCell sx={{ maxWidth: 240 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap title={order.vendorName}>{order.vendorName || '—'}</Typography>
                          {order.shipToName && <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap component="div">Ship to {order.shipToName}</Typography>}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2">{(order.items || []).length}</Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>{totalPieces(order)} pcs</Typography>
                        </TableCell>
                        <TableCell>
                          <Stack spacing={0.5} alignItems="flex-start">{statusChip(order)}{paymentChip(order)}</Stack>
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 800 }}>{poMoney(order, order.grandTotal)}</Typography>
                        </TableCell>
                        <TableCell>{renderPaidCell(order)}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{renderBalance(order)}</TableCell>
                        <TableCell align="right">{renderActions(order)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={10} sx={{ py: 0, borderBottom: open ? undefined : 0 }}>
                          <Collapse in={open} unmountOnExit>
                            <Box sx={{ py: 2, px: { md: 1 } }}>{renderOrderDetails(order)}</Box>
                          </Collapse>
                        </TableCell>
                      </TableRow>
                    </React.Fragment>
                  );
                })}
                {!paginatedOrders.length && (
                  <TableRow><TableCell colSpan={10} sx={{ borderBottom: 0 }}>{emptyState}</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {/* ── Pagination ── */}
        {filteredOrders.length > ROWS_PER_PAGE && (
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems="center" spacing={1} sx={{ mt: 2 }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              Showing {page * ROWS_PER_PAGE + 1}–{Math.min((page + 1) * ROWS_PER_PAGE, filteredOrders.length)} of {filteredOrders.length}
            </Typography>
            <Pagination count={totalPages} page={page + 1} onChange={(_, value) => setPage(value - 1)} color="primary" shape="rounded" size={isPhone ? 'small' : 'medium'} />
          </Stack>
        )}

        {/* Dialogs */}
        {renderEditDialog()}

        <AddProductDialog
          open={addProductDialogOpen}
          onClose={() => setAddProductDialogOpen(false)}
          onProductAdded={handleProductAdded}
          vendorName={editOrder?.vendorName}
          darkMode={darkMode}
        />
      </Box>
    </Fade>
  );
};

export default AdminPurchaseReport;
