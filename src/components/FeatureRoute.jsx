import React from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { Link } from 'react-router-dom';
import { getSubscription, hasFeature } from '../utils/businessProfile';

const FEATURE_NAMES = {
  purchases: 'Purchases & vendors',
  customerLedger: 'Customer ledger',
  accounting: 'Accounting',
  staff: 'Staff accounts',
  refunds: 'Refunds & warranty',
};

// Shows the page only when its module is switched on for this business's plan.
// The API refuses these modules too; this just explains it instead of a broken page.
export default function FeatureRoute({ feature, home = '/admin', children }) {
  if (hasFeature(feature)) return children;
  const { planLabel } = getSubscription();
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', py: 8, px: 2 }}>
      <Paper variant="outlined" sx={{ p: { xs: 3, sm: 5 }, maxWidth: 520, textAlign: 'center', borderRadius: 3 }}>
        <LockOutlinedIcon color="action" sx={{ fontSize: 44, mb: 1 }} />
        <Typography variant="h5" fontWeight={700} gutterBottom>{FEATURE_NAMES[feature] || 'This feature'} is not in your plan</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          {planLabel ? `Your current plan (${planLabel}) doesn't include this module. ` : ''}Contact StockFlow support to add it to your account.
        </Typography>
        <Button component={Link} to={home} variant="contained">Back to dashboard</Button>
      </Paper>
    </Box>
  );
}
