import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, TextField, Typography,
} from '@mui/material';
import API from '../../api/api';
import { currencyPrefix, formatMoney } from '../../utils/businessProfile';
import { roundMoney } from '../../utils/money';

// Writes off part or all of a registered customer's balance as bad debt.
export function WriteOffDialog({ customer, onClose, onDone }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const balance = roundMoney(Math.max(0, customer?.receivable ?? customer?.balance ?? 0));

  useEffect(() => {
    if (!customer) return;
    setAmount(String(balance));
    setReason('');
    setError('');
  }, [customer, balance]);

  const value = roundMoney(amount);
  const invalid = !(value > 0) || value > balance + 0.001 || !reason.trim();

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      await API.post(`/customers/${customer._id}/bad-debt-writeoff`, { amount: value, reason: reason.trim() });
      onDone(`${formatMoney(value)} written off for ${customer.name}. Balance and accounts updated.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not write off this balance.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(customer)} onClose={() => !saving && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Write off bad debt</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Box sx={{ p: 1.5, mb: 2, borderRadius: 1.5, bgcolor: 'action.hover' }}>
          <Typography variant="body2" color="text.secondary">Customer</Typography>
          <Typography sx={{ fontWeight: 700 }}>{customer?.name}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Outstanding balance</Typography>
          <Typography sx={{ fontWeight: 700, color: 'error.main' }}>{formatMoney(balance)}</Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Records the amount as Bad Debt Expense and lowers Accounts Receivable. The original invoices and stock are not changed.
        </Typography>
        <TextField
          label="Amount to write off" type="number" value={amount} onChange={(event) => setAmount(event.target.value)}
          inputProps={{ min: 0.01, max: balance, step: '0.01' }} fullWidth required sx={{ mb: 2 }}
          error={value > balance + 0.001}
          helperText={value > balance + 0.001 ? 'Cannot be more than the outstanding balance' : ' '}
          InputProps={{ startAdornment: <InputAdornment position="start">{currencyPrefix().trim()}</InputAdornment> }}
        />
        <TextField
          label="Reason / collection notes" value={reason} onChange={(event) => setReason(event.target.value)}
          inputProps={{ maxLength: 500 }} multiline minRows={3} fullWidth required
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button color="warning" variant="contained" onClick={submit} disabled={saving || invalid}>
          {saving ? 'Saving…' : 'Write off'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// Creates a customer record for a walk-in customer and links their invoices to
// it, so the ledger, payments and statement all work for them from now on.
export function RegisterCustomerDialog({ customer, onClose, onDone }) {
  const [contact, setContact] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!customer) return;
    setContact(customer.contact || '');
    setError('');
  }, [customer]);

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      const created = await API.post('/customers', { name: customer.name, contact: contact.trim() });
      const saleIds = customer.unlinkedSaleIds || [];
      if (saleIds.length) {
        try {
          await API.post(`/customers/${created.data._id}/link-sales`, { saleIds });
        } catch (linkError) {
          onDone(`${customer.name} was registered, but their invoices could not be linked: ${linkError.response?.data?.message || 'please try again.'}`, 'warning');
          return;
        }
      }
      onDone(`${customer.name} is now a registered customer with ${saleIds.length} invoice${saleIds.length === 1 ? '' : 's'} on their ledger.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not register this customer.');
    } finally {
      setSaving(false);
    }
  };

  const count = customer?.unlinkedSaleIds?.length || 0;
  return (
    <Dialog open={Boolean(customer)} onClose={() => !saving && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Register customer</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Creates a customer ledger and links {count} existing invoice{count === 1 ? '' : 's'} to it
          (balance {formatMoney(customer?.balance || 0)}). Payments and statements then work for this customer.
        </Typography>
        <TextField label="Customer name" value={customer?.name || ''} fullWidth disabled sx={{ mb: 2 }} />
        <TextField label="Contact number" value={contact} onChange={(event) => setContact(event.target.value)} required fullWidth autoFocus />
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={saving || !contact.trim()}>
          {saving ? 'Registering…' : 'Register'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
