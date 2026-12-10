import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import { PageTitle, StatCard, errorMessage, formatAmount, formatDate, platformApi } from './platformShared';

function Section({ title, action, children, sx }) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5, ...sx }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, gap: 1 }}>
        <Typography variant="h6" fontWeight={700} sx={{ fontSize: 17 }}>{title}</Typography>
        {action}
      </Box>
      {children}
    </Paper>
  );
}

const monthLabel = (key) => new Date(`${key}-01T00:00:00`).toLocaleDateString(undefined, { month: 'short' });

// Last 12 months, including months with no signups.
function lastTwelveMonths(rows) {
  const counts = Object.fromEntries(rows.map((row) => [row.month, row.count]));
  const now = new Date();
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    return { key, count: counts[key] || 0 };
  });
}

export default function PlatformOverview() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    platformApi.get('/overview').then(setData).catch((requestError) => setError(errorMessage(requestError, 'Could not load the overview.')));
  }, []);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}><CircularProgress /></Box>;

  const { businesses, users, sales30d, plans } = data;
  const months = lastTwelveMonths(data.signupsByMonth);
  const maxMonth = Math.max(1, ...months.map((month) => month.count));
  const newThisMonth = months[months.length - 1].count;
  const blocked = (businesses.byStatus.suspended || 0) + (businesses.byStatus.cancelled || 0);

  return (
    <>
      <PageTitle
        title="Overview"
        subtitle={`${businesses.total} businesses use StockFlow · ${newThisMonth} joined this month`}
        action={<Button variant="contained" component={Link} to="/platform/clients">Manage clients</Button>}
      />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0,1fr))', md: 'repeat(4, minmax(0,1fr))' }, gap: 2, mb: 3 }}>
        <StatCard label="Active businesses" value={businesses.byStatus.active || 0} hint="Paying or free, full access" tone="success.main" onClick={() => navigate('/platform/clients?status=active')} />
        <StatCard label="On trial" value={businesses.byStatus.trial || 0} hint="Time-limited trials" tone="info.main" onClick={() => navigate('/platform/clients?status=trial')} />
        <StatCard label="Suspended or closed" value={blocked} hint="No access right now" tone="error.main" onClick={() => navigate('/platform/clients?status=suspended')} />
        <StatCard label="Users" value={users.admins + users.staff} hint={`${users.admins} admins · ${users.staff} staff`} />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', lg: 'minmax(0,1.6fr) minmax(0,1fr)' }, gap: 2, mb: 2 }}>
        <Section title="New businesses per month">
          <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: { xs: 0.5, sm: 1 }, height: 180, pt: 3 }}>
            {months.map((month) => (
              <Box key={month.key} sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                <Typography variant="caption" fontWeight={700} sx={{ mb: 0.5, visibility: month.count ? 'visible' : 'hidden' }}>{month.count}</Typography>
                <Box title={`${month.count} in ${monthLabel(month.key)}`} sx={{ width: '100%', maxWidth: 34, borderRadius: '6px 6px 2px 2px', bgcolor: 'primary.main', opacity: month.count ? 1 : 0.15, height: `${Math.max(4, (month.count / maxMonth) * 100)}%` }} />
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75, fontSize: 11 }}>{monthLabel(month.key)}</Typography>
              </Box>
            ))}
          </Box>
        </Section>

        <Section title="Sales on StockFlow, last 30 days">
          {sales30d.length === 0 ? <Typography color="text.secondary">No sales recorded in the last 30 days.</Typography> : (
            <Stack spacing={1.5}>
              {sales30d.map((row) => (
                <Box key={row.currency} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2 }}>
                  <Box>
                    <Typography fontWeight={800} sx={{ fontSize: 22, whiteSpace: 'nowrap' }}>{formatAmount(row.total, row.currency)}</Typography>
                    <Typography variant="caption" color="text.secondary">{row.sales.toLocaleString()} sales by {row.currency} businesses</Typography>
                  </Box>
                </Box>
              ))}
            </Stack>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>Shown per currency; amounts in different currencies are not added together.</Typography>
        </Section>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'repeat(3, minmax(0,1fr))' }, gap: 2 }}>
        <Section title="Trials & subscriptions ending soon">
          {data.expiringSoon.length === 0 ? <Typography color="text.secondary">Nothing ends in the next 14 days.</Typography> : (
            <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
              {data.expiringSoon.map((business) => {
                const ended = new Date(business.subscriptionEndsAt) <= new Date();
                return (
                  <Box key={business.id} component={Link} to={`/platform/clients/${business.id}`} sx={{ py: 1.25, display: 'flex', justifyContent: 'space-between', gap: 1, color: 'inherit', textDecoration: 'none', '&:hover .name': { color: 'primary.main' } }}>
                    <Typography className="name" fontWeight={600} noWrap>{business.name}</Typography>
                    <Chip size="small" color={ended ? 'error' : 'warning'} variant="outlined" label={ended ? 'Ended' : formatDate(business.subscriptionEndsAt)} />
                  </Box>
                );
              })}
            </Stack>
          )}
        </Section>

        <Section title="Most active, last 30 days">
          {data.topBusinesses.length === 0 ? <Typography color="text.secondary">No sales yet.</Typography> : (
            <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
              {data.topBusinesses.map((business) => (
                <Box key={business.id} component={Link} to={`/platform/clients/${business.id}`} sx={{ py: 1.25, display: 'flex', justifyContent: 'space-between', gap: 1, color: 'inherit', textDecoration: 'none', '&:hover .name': { color: 'primary.main' } }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography className="name" fontWeight={600} noWrap>{business.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{business.sales} sales</Typography>
                  </Box>
                  <Typography fontWeight={700} sx={{ whiteSpace: 'nowrap' }}>{formatAmount(business.total, business.currency)}</Typography>
                </Box>
              ))}
            </Stack>
          )}
        </Section>

        <Section title="Plans" action={<Typography variant="caption" color="text.secondary">{businesses.total} total</Typography>}>
          <Stack spacing={1.5}>
            {plans.length === 0 && <Typography color="text.secondary">No businesses yet.</Typography>}
            {plans.map((plan) => (
              <Box key={plan.plan}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography fontWeight={600}>{plan.label}</Typography>
                  <Typography fontWeight={700}>{plan.count}</Typography>
                </Box>
                <Box sx={{ height: 8, borderRadius: 4, bgcolor: 'action.hover', overflow: 'hidden' }}>
                  <Box sx={{ height: '100%', width: `${(plan.count / Math.max(1, businesses.total)) * 100}%`, bgcolor: 'primary.main', borderRadius: 4 }} />
                </Box>
              </Box>
            ))}
          </Stack>
          <Typography variant="subtitle2" sx={{ mt: 2.5, mb: 1 }}>Recently joined</Typography>
          {data.recentBusinesses.map((business) => (
            <Box key={business.id} component={Link} to={`/platform/clients/${business.id}`} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5, color: 'inherit', textDecoration: 'none', '&:hover': { color: 'primary.main' } }}>
              <Typography noWrap sx={{ fontSize: 14 }}>{business.name}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap', ml: 1 }}>{formatDate(business.createdAt)}</Typography>
            </Box>
          ))}
        </Section>
      </Box>
    </>
  );
}
