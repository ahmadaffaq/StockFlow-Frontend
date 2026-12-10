import React from 'react';
import { Alert } from '@mui/material';
import { getSubscription } from '../utils/businessProfile';

const DAY = 24 * 60 * 60 * 1000;

// Warns the business admin when their trial or subscription ends within 14 days.
export default function SubscriptionBanner() {
  const { status, subscriptionEndsAt } = getSubscription();
  if (!subscriptionEndsAt) return null;
  const ends = new Date(subscriptionEndsAt);
  if (Number.isNaN(ends.getTime())) return null;
  const daysLeft = Math.ceil((ends.getTime() - Date.now()) / DAY);
  if (daysLeft > 14 || daysLeft < 0) return null;
  const what = status === 'trial' ? 'Your free trial' : 'Your subscription';
  const when = daysLeft <= 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days (${ends.toLocaleDateString()})`;
  return (
    <Alert severity={daysLeft <= 3 ? 'warning' : 'info'} sx={{ mb: 2, borderRadius: 2 }}>
      {what} ends {when}. Contact StockFlow support to keep your account running without interruption.
    </Alert>
  );
}
