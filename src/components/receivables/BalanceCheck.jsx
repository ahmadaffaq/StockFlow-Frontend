import React, { useState } from 'react';
import { Alert, Button, CircularProgress } from '@mui/material';
import API from '../../api/api';
import { formatMoney } from '../../utils/businessProfile';

const DISMISS_KEY = 'stockflow:balance-check-clean';

// A registered customer's balance comes from their ledger. When part of it is
// not on any open invoice ("Opening / other"), it is either a real opening
// balance or an invoice change that never reached the ledger. Admins can ask the
// server to recheck every customer against their invoices; only invoice gaps
// are corrected, real opening balances and adjustments stay.
export default function BalanceCheck({ rows = [], isAdmin, onDone }) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const flagged = rows.filter((row) => row.registered && row.aging?.other > 0.005);
  const flaggedKey = flagged.map((row) => `${row._id}:${row.aging.other}`).join('|');
  const dismissed = typeof window !== 'undefined' && sessionStorage.getItem(DISMISS_KEY) === flaggedKey;

  if (!isAdmin) return null;

  if (result) {
    const corrected = result.corrected || [];
    return (
      <Alert severity={corrected.length ? 'success' : 'info'} sx={{ mb: 2 }} onClose={() => setResult(null)}>
        {corrected.length
          ? `Balances corrected: ${corrected.map((c) => `${c.name} (${formatMoney(Math.abs(c.fixed))} on invoice${c.invoices.length === 1 ? '' : 's'} ${c.invoices.map((i) => `#${i}`).join(', ')})`).join('; ')}.`
          : `All ${result.checked} customer balances match their invoices. Any amount under "Opening / other" is an opening balance or a manual adjustment.`}
      </Alert>
    );
  }
  if (!flagged.length || dismissed) return null;

  const total = flagged.reduce((sum, row) => sum + row.aging.other, 0);
  const run = async () => {
    setRunning(true);
    setError('');
    try {
      const { data } = await API.post('/customers/reconcile');
      if (!(data.corrected || []).length) sessionStorage.setItem(DISMISS_KEY, flaggedKey);
      setResult(data);
      onDone?.();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not recheck balances. Please try again.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <Alert
      severity={error ? 'error' : 'warning'}
      sx={{ mb: 2 }}
      action={(
        <Button color="inherit" size="small" onClick={run} disabled={running} startIcon={running ? <CircularProgress size={14} color="inherit" /> : null}>
          {running ? 'Checking…' : 'Recheck balances'}
        </Button>
      )}
    >
      {error || (
        <>
          {formatMoney(total)} owed by {flagged.length === 1 ? flagged[0].name : `${flagged.length} customers`} is not on any open invoice.
          {' '}It is either an opening balance or an invoice payment that did not reach the ledger. Recheck to bring balances in line with the invoices.
        </>
      )}
    </Alert>
  );
}
