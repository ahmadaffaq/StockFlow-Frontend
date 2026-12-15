import React from 'react';
import { Box, Chip, Divider, Link, Paper, Tooltip, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import { formatMoney } from '../../utils/businessProfile';
import { saleDueAmount, saleNetAmount } from '../../utils/money';

export function Panel({ title, action, children, sx }) {
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden', ...sx }}>
      <Box sx={{ px: 2, py: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
        <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
        {action}
      </Box>
      <Divider />
      {children}
    </Paper>
  );
}

// Vertical bars for the last 7 days of sales.
export function SalesBars({ days }) {
  const theme = useTheme();
  const max = Math.max(0, ...days.map((day) => day.value));
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: { xs: 1, sm: 2 }, height: 220, px: 2, pt: 3, pb: 1 }}>
      {days.map((day, index) => {
        const isToday = index === days.length - 1;
        const height = max > 0 ? Math.max(day.value > 0 ? 4 : 0, (day.value / max) * 100) : 0;
        return (
          <Tooltip key={day.key} title={`${day.date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}: ${formatMoney(day.value)}`}>
            <Box sx={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem', whiteSpace: 'nowrap' }}>
                {day.value > 0 ? formatMoney(Math.round(day.value)).replace(/\s/g, ' ') : ''}
              </Typography>
              <Box sx={{
                width: '100%', maxWidth: 46, height: `${height}%`, minHeight: day.value > 0 ? 4 : 2, borderRadius: '6px 6px 2px 2px',
                bgcolor: day.value > 0 ? (isToday ? 'primary.main' : alpha(theme.palette.primary.main, 0.45)) : 'action.hover',
              }} />
              <Typography variant="caption" sx={{ fontWeight: isToday ? 800 : 500, color: isToday ? 'primary.main' : 'text.secondary' }}>
                {isToday ? 'Today' : day.date.toLocaleDateString(undefined, { weekday: 'short' })}
              </Typography>
            </Box>
          </Tooltip>
        );
      })}
    </Box>
  );
}

const statusChip = (sale) => {
  const due = saleDueAmount(sale);
  const status = String(sale.paymentStatus || '').toLowerCase();
  if (status === 'paid' || due <= 0) return <Chip label="Paid" size="small" color="success" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />;
  if (status === 'credit') return <Chip label="Credit" size="small" color="info" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />;
  return <Chip label={`${formatMoney(due)} due`} size="small" color="warning" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />;
};

export function LatestSalesList({ sales, reportPath }) {
  if (!sales.length) return <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>No sales yet.</Typography>;
  return (
    <Box>
      {sales.map((sale) => {
        const date = new Date(sale.createdAt ?? sale.date);
        return (
          <Box key={sale._id} sx={{ px: 2, py: 1.1, display: 'flex', justifyContent: 'space-between', gap: 1, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
            <Box sx={{ minWidth: 0 }}>
              <Link component={RouterLink} to={`${reportPath}?highlight=${encodeURIComponent(sale._id)}`} underline="hover" sx={{ fontWeight: 700, fontSize: '0.875rem' }}>
                #{sale.invoiceNumber || String(sale._id).slice(-6).toUpperCase()}
              </Link>
              <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                {(sale.customerName || '').trim() || 'Walk-in'} · {Number.isNaN(date.getTime()) ? '' : date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </Typography>
            </Box>
            <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
              <Typography sx={{ fontWeight: 700, fontSize: '0.875rem' }}>{formatMoney(saleNetAmount(sale))}</Typography>
              {statusChip(sale)}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

export function RankedList({ rows, empty, valueOf, labelOf, hintOf }) {
  if (!rows.length) return <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>{empty}</Typography>;
  const max = Math.max(0, ...rows.map(valueOf));
  return (
    <Box sx={{ px: 2, py: 1 }}>
      {rows.map((row, index) => (
        <Box key={index} sx={{ py: 0.75 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{labelOf(row)}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatMoney(valueOf(row))}</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
            <Box sx={{ flex: 1, height: 5, borderRadius: 3, bgcolor: 'action.hover', overflow: 'hidden' }}>
              <Box sx={{ width: `${max > 0 ? (valueOf(row) / max) * 100 : 0}%`, height: '100%', bgcolor: 'primary.main', borderRadius: 3 }} />
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{hintOf(row)}</Typography>
          </Box>
        </Box>
      ))}
    </Box>
  );
}
