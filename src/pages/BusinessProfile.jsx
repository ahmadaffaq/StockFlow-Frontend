import React, { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import { clearAuth } from '../redux/authSlice';
import API from '../api/api';
import { CURRENCIES, DEFAULT_CURRENCY, saveBusinessProfileCache } from '../utils/businessProfile';

const emptyProfile = { name: '', email: '', phone: '', address: '', website: '', currency: DEFAULT_CURRENCY };

const BusinessProfile = () => {
  const [profile, setProfile] = useState(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(state => state.auth.user);
  const tenantId = user?.tenantId || user?.businessId || user?.organizationId;

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await API.get('/business/profile');
      const data = response.data?.profile || response.data?.businessProfile || response.data?.business || response.data || {};
      setProfile(Object.fromEntries(Object.keys(emptyProfile).map(key => [key, data[key] ?? emptyProfile[key]])));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load business profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const response = await API.put('/business/profile', profile);
      const data = response.data?.profile || response.data?.businessProfile || response.data?.business || response.data || {};
      setProfile(current => Object.fromEntries(Object.keys(emptyProfile).map(key => [key, data[key] ?? current[key]])));
      saveBusinessProfileCache(tenantId, data);
      setSuccess('Business and invoice details saved.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save business profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBusiness = async () => {
    if (deleteConfirmation.trim() !== profile.name.trim()) return;
    setDeleting(true);
    setError('');
    try {
      await API.delete('/business/account', {
        data: { businessName: profile.name, confirmation: 'DELETE BUSINESS ACCOUNT' },
      });
      dispatch(clearAuth());
      navigate('/login', { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not delete the business account.');
      setDeleteDialogOpen(false);
    } finally {
      setDeleting(false);
      setDeleteConfirmation('');
    }
  };

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto', py: 3 }}>
      <Typography variant="h4" component="h1" fontWeight={700} gutterBottom>Business profile</Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>These details identify your business and are available for business documents and invoices.</Typography>
      <Paper component="form" onSubmit={handleSave} sx={{ p: { xs: 2, sm: 4 } }}>
        <Stack spacing={2.5}>
          {error && <Alert severity="error">{error}</Alert>}
          {success && <Alert severity="success">{success}</Alert>}
          {loading ? <CircularProgress sx={{ alignSelf: 'center' }} /> : <>
            <TextField label="Business name" value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} required fullWidth />
            <TextField label="Business email" type="email" value={profile.email} onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} fullWidth />
            <TextField label="Phone" value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} fullWidth />
            <TextField label="Business address" value={profile.address} onChange={e => setProfile(p => ({ ...p, address: e.target.value }))} multiline minRows={2} fullWidth />
            <TextField label="Website" value={profile.website} onChange={e => setProfile(p => ({ ...p, website: e.target.value }))} fullWidth />
            <TextField select label="Currency" value={profile.currency} onChange={e => setProfile(p => ({ ...p, currency: e.target.value }))} fullWidth
              helperText="Shown on every price, invoice and report. Changing it does not convert amounts already recorded.">
              {!CURRENCIES.some(currency => currency.code === profile.currency) && <MenuItem value={profile.currency}>{profile.currency}</MenuItem>}
              {CURRENCIES.map(currency => <MenuItem key={currency.code} value={currency.code}>{currency.code} — {currency.name}</MenuItem>)}
            </TextField>
          </>}
          <Button type="submit" variant="contained" disabled={loading || saving || !profile.name.trim()}>
            {saving ? 'Saving…' : 'Save business profile'}
          </Button>
        </Stack>
      </Paper>
      <Paper sx={{ maxWidth: 900, mx: 'auto', mt: 4, p: { xs: 2, sm: 3 }, border: '1px solid', borderColor: 'error.main' }}>
        <Typography variant="h6" color="error.main" fontWeight={700}>Delete business account</Typography>
        <Typography color="text.secondary" sx={{ my: 1.5 }}>
          Permanently deletes this business, its staff accounts, products, sales, purchases, customers, accounting records, audit history, and uploaded files. This cannot be undone.
        </Typography>
        <Button color="error" variant="outlined" startIcon={<DeleteForeverIcon />} onClick={() => setDeleteDialogOpen(true)} disabled={loading || saving || deleting || !profile.name}>
          Delete business and all data
        </Button>
      </Paper>
      <Dialog open={deleteDialogOpen} onClose={() => !deleting && setDeleteDialogOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle color="error.main">Permanently delete this business?</DialogTitle>
        <DialogContent>
          <Alert severity="error" sx={{ mb: 2 }}>
            This permanently removes all business records, every staff account, and business uploads. All users will lose access immediately.
          </Alert>
          <Typography variant="body2" sx={{ mb: 1.5 }}>To confirm, type the business name exactly:</Typography>
          <Typography fontWeight={700} sx={{ mb: 1 }}>{profile.name}</Typography>
          <TextField autoFocus fullWidth value={deleteConfirmation} onChange={event => setDeleteConfirmation(event.target.value)} disabled={deleting} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)} disabled={deleting}>Cancel</Button>
          <Button color="error" variant="contained" startIcon={<DeleteForeverIcon />} onClick={handleDeleteBusiness} disabled={deleting || deleteConfirmation.trim() !== profile.name.trim()}>
            {deleting ? 'Deleting all data…' : 'Permanently delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default BusinessProfile;
