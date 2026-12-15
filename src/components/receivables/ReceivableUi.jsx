import React from 'react';
import { Avatar, Box, Chip, Paper, Tooltip, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { formatMoney } from '../../utils/businessProfile';
import { AGING_BUCKETS } from '../../utils/receivables';

// Colours come from the theme so every piece reads well in light and dark mode.
export const toneColor = (theme, tone) => {
  if (tone === 'neutral') return theme.palette.text.secondary;
  return theme.palette[tone]?.main || theme.palette.primary.main;
};

export function StatCard({ label, value, hint, icon, tone = 'primary' }) {
  const theme = useTheme();
  const color = toneColor(theme, tone);
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, height: '100%', display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
      <Box sx={{ width: 40, height: 40, borderRadius: 2, display: 'grid', placeItems: 'center', flexShrink: 0, color, bgcolor: alpha(color, 0.12) }}>
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>{label}</Typography>
        <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.25rem', md: '1.45rem' }, lineHeight: 1.25, wordBreak: 'break-word' }}>{value}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </Box>
    </Paper>
  );
}

const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

export function CustomerCell({ row }) {
  const theme = useTheme();
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
      <Avatar sx={{ width: 34, height: 34, fontSize: '0.8rem', fontWeight: 700, color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.12) }}>
        {initials(row.name)}
      </Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
          <Typography sx={{ fontWeight: 700, lineHeight: 1.3 }} noWrap>{row.name}</Typography>
          {!row.registered && (
            <Tooltip title="Not registered: sales were recorded with a name only">
              <Chip label="Walk-in" size="small" variant="outlined" sx={{ height: 20, fontSize: '0.68rem' }} />
            </Tooltip>
          )}
        </Box>
        <Typography variant="caption" color="text.secondary">{row.contact || 'No contact'}</Typography>
      </Box>
    </Box>
  );
}

const STATUS = {
  overdue: { label: 'Overdue', color: 'error' },
  due: { label: 'Due', color: 'warning' },
  clear: { label: 'Clear', color: 'success' },
  advance: { label: 'Advance', color: 'info' },
};

export function StatusChip({ row }) {
  const status = STATUS[row.status] || STATUS.clear;
  const label = row.status === 'overdue' && row.oldestDays ? `${status.label} · ${row.oldestDays}d` : status.label;
  return <Chip label={label} color={status.color} size="small" variant="outlined" sx={{ fontWeight: 700 }} />;
}

const RISK_COLOR = { High: 'error', Medium: 'warning', Low: 'success', Review: 'info' };
const RISK_HINT = {
  High: 'Oldest unpaid amount is more than 90 days past due',
  Medium: 'Oldest unpaid amount is 31–90 days past due',
  Low: 'Nothing more than 30 days past due',
  Review: 'Balance is an opening balance or adjustment with no invoice date',
};

export function RiskChip({ risk }) {
  if (!risk) return <Typography variant="body2" color="text.disabled">—</Typography>;
  return (
    <Tooltip title={RISK_HINT[risk]}>
      <Chip label={risk} color={RISK_COLOR[risk]} size="small" sx={{ fontWeight: 700, minWidth: 64 }} />
    </Tooltip>
  );
}

export const bucketColor = (theme, key) => ({
  current: theme.palette.success.main,
  d30: theme.palette.info.main,
  d60: theme.palette.mode === 'dark' ? '#fbc02d' : '#f2a900',
  d90: theme.palette.warning.dark,
  d90plus: theme.palette.error.main,
  other: theme.palette.grey[500],
}[key]);

// Horizontal stacked bar of the aging buckets with a clickable legend.
export function AgingBar({ aging, total, selected, onSelect }) {
  const theme = useTheme();
  const parts = AGING_BUCKETS.map((bucket) => ({ ...bucket, value: aging[bucket.key] || 0 }));
  return (
    <Box>
      <Box sx={{ display: 'flex', height: 14, borderRadius: 7, overflow: 'hidden', bgcolor: 'action.hover' }}>
        {total > 0 && parts.filter((part) => part.value > 0).map((part) => (
          <Tooltip key={part.key} title={`${part.label}: ${formatMoney(part.value)} (${Math.round((part.value / total) * 100)}%)`}>
            <Box sx={{ width: `${(part.value / total) * 100}%`, bgcolor: bucketColor(theme, part.key), opacity: selected && selected !== part.key ? 0.35 : 1, transition: 'opacity .2s' }} />
          </Tooltip>
        ))}
      </Box>
      {/* Fits the card it sits in: 6 across on a wide page, 2–3 in a narrow side card. */}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: 1, mt: 1.5 }}>
        {parts.map((part) => {
          const active = selected === part.key;
          return (
            <Box
              key={part.key}
              component="button"
              type="button"
              onClick={() => onSelect?.(active ? null : part.key)}
              sx={{
                textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit', p: 1, borderRadius: 1.5,
                border: '1px solid', borderColor: active ? bucketColor(theme, part.key) : 'divider',
                bgcolor: active ? alpha(bucketColor(theme, part.key), 0.1) : 'transparent',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: bucketColor(theme, part.key) }} />
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>{part.label}</Typography>
              </Box>
              <Typography sx={{ fontWeight: 700, fontSize: '0.95rem' }}>{formatMoney(part.value)}</Typography>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
