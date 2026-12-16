import React, { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, Fade, Grid, InputAdornment, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { clearAuth } from '../redux/authSlice';
import API from '../api/api';
import { CURRENCIES, DEFAULT_CURRENCY, getSubscription, saveBusinessProfileCache } from '../utils/businessProfile';

const emptyProfile = { name: '', email: '', phone: '', address: '', website: '', currency: DEFAULT_CURRENCY };

const Section = ({ number, title, subtitle, children, tone }) => (
  <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3, ...(tone ? { borderColor: `${tone}.main` } : {}) }}>
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
      <Box sx={{
        width: 28, height: 28, borderRadius: '50%', bgcolor: tone ? `${tone}.main` : 'primary.main', color: '#fff',
        display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0,
      }}>
        {number}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 800, lineHeight: 1.25, color: tone ? `${tone}.main` : 'text.primary' }}>{title}</Typography>
        {subtitle && <Typography variant="body2" sx={{ color: 'text.secondary' }}>{subtitle}</Typography>}
      </Box>
    </Stack>
    {children}
  </Paper>
);

const icon = (Icon) => ({ startAdornment: <InputAdornment position="start"><Icon fontSize="small" /></InputAdornment> });

const BusinessProfile = () => {
  const [profile, setProfile] = useState(emptyProfile);
  const [saved, setSaved] = useState(emptyProfile);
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
  const subscription = getSubscription();

  const pick = (data, fallback) => Object.fromEntries(Object.keys(emptyProfile).map(key => [key, data[key] ?? fallback[key]]));

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await API.get('/business/profile');
      const data = response.data?.profile || response.data?.businessProfile || response.data?.business || response.data || {};
      const next = Object.fromEntries(Object.keys(emptyProfile).map(key => [key, data[key] ?? emptyProfile[key]]));
      setProfile(next);
      setSaved(next);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load business profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  const set = (field) => (e) => { setProfile(p => ({ ...p, [field]: e.target.value })); setSuccess(''); };
  const dirty = Object.keys(emptyProfile).some(key => String(profile[key] ?? '') !== String(saved[key] ?? ''));
  const currency = CURRENCIES.find(c => c.code === profile.currency);

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const response = await API.put('/business/profile', profile);
      const data = response.data?.profile || response.data?.businessProfile || response.data?.business || response.data || {};
      const next = pick(data, profile);
      setProfile(next);
      setSaved(next);
      saveBusinessProfileCache(tenantId, data);
      setSuccess('Business and invoice details saved.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save business profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBusiness = async () => {
    if (deleteConfirmation.trim() !== saved.name.trim()) return;
    setDeleting(true);
    setError('');
    try {
      await API.delete('/business/account', {
        data: { businessName: saved.name, confirmation: 'DELETE BUSINESS ACCOUNT' },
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

  const sampleAmount = `${currency?.prefix || profile.currency}${/[A-Za-z.]$/.test(currency?.prefix || profile.currency) ? ' ' : ''}12,500.00`;

  return (
    <Fade in timeout={300}>
      <Box sx={{ width: '100%', px: { xs: 0.5, sm: 1, md: 2 }, py: { xs: 1, md: 2 } }}>
        {/* Header */}
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} sx={{ mb: 2.5 }}>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.2 }}>Business profile</Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>How your business appears on invoices, purchase orders, reports and PDFs.</Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
            {subscription.planLabel && <Chip label={subscription.planLabel} color="primary" variant="outlined" sx={{ fontWeight: 700 }} />}
            {dirty && !saving && <Chip label="Unsaved changes" color="warning" size="small" />}
          </Stack>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>{success}</Alert>}

        {loading ? (
          <Box sx={{ py: 10, textAlign: 'center' }}><CircularProgress /></Box>
        ) : (
          <Grid container spacing={2.5}>
            <Grid item xs={12} lg={8}>
              <Box component="form" onSubmit={handleSave}>
                <Stack spacing={2.5}>
                  <Section number={1} title="Business identity" subtitle="The name printed at the top of every document.">
                    <Grid container spacing={2}>
                      <Grid item xs={12} md={6}>
                        <TextField label="Business name" value={profile.name} onChange={set('name')} required fullWidth InputProps={icon(StorefrontOutlinedIcon)} />
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField label="Website" value={profile.website} onChange={set('website')} fullWidth placeholder="www.example.com" InputProps={icon(LanguageOutlinedIcon)} />
                      </Grid>
                    </Grid>
                  </Section>

                  <Section number={2} title="Contact & address" subtitle="Customers and vendors see these on invoices and purchase orders.">
                    <Grid container spacing={2}>
                      <Grid item xs={12} md={6}>
                        <TextField label="Business email" type="email" value={profile.email} onChange={set('email')} fullWidth InputProps={icon(EmailOutlinedIcon)} />
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField label="Phone" value={profile.phone} onChange={set('phone')} fullWidth InputProps={icon(PhoneOutlinedIcon)} />
                      </Grid>
                      <Grid item xs={12}>
                        <TextField label="Business address" value={profile.address} onChange={set('address')} multiline minRows={2} fullWidth />
                      </Grid>
                    </Grid>
                  </Section>

                  <Section number={3} title="Currency" subtitle="Used for every price, invoice and report.">
                    <TextField select label="Currency" value={profile.currency} onChange={set('currency')} fullWidth
                      helperText="Changing it does not convert amounts already recorded.">
                      {!CURRENCIES.some(c => c.code === profile.currency) && <MenuItem value={profile.currency}>{profile.currency}</MenuItem>}
                      {CURRENCIES.map(c => <MenuItem key={c.code} value={c.code}>{c.code} — {c.name} ({c.prefix})</MenuItem>)}
                    </TextField>
                    {profile.currency !== saved.currency && (
                      <Alert severity="warning" sx={{ mt: 1.5 }}>
                        Amounts already recorded stay as they are; only the symbol changes from {saved.currency} to {profile.currency}.
                      </Alert>
                    )}
                  </Section>

                  <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1.5} justifyContent="flex-end">
                    <Button color="inherit" onClick={() => { setProfile(saved); setSuccess(''); }} disabled={!dirty || saving}>Discard changes</Button>
                    <Button
                      type="submit" variant="contained" size="large"
                      disabled={saving || !profile.name.trim() || !dirty}
                      startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <SaveOutlinedIcon />}
                      sx={{ px: 4, fontWeight: 700 }}
                    >
                      {saving ? 'Saving…' : 'Save business profile'}
                    </Button>
                  </Stack>

                  <Section number={4} title="Danger zone" subtitle="Permanent actions for the whole business." tone="error">
                    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
                      <Typography variant="body2" sx={{ color: 'text.secondary', maxWidth: 680 }}>
                        Deleting the business permanently removes its staff accounts, products, sales, purchases, customers, accounting records, audit history and uploaded files. This cannot be undone.
                      </Typography>
                      <Button color="error" variant="outlined" startIcon={<DeleteForeverIcon />} onClick={() => setDeleteDialogOpen(true)} disabled={saving || deleting || !saved.name} sx={{ flexShrink: 0 }}>
                        Delete business and all data
                      </Button>
                    </Stack>
                  </Section>
                </Stack>
              </Box>
            </Grid>

            {/* Live preview */}
            <Grid item xs={12} lg={4}>
              <Box sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
                <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>Invoice preview</Typography>
                <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', bgcolor: '#fff', color: '#222' }}>
                  <Box sx={{ p: 2.5, bgcolor: '#0f256e', color: '#fff' }}>
                    <Stack direction="row" justifyContent="space-between" spacing={2}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 800, fontSize: '1.1rem', overflowWrap: 'anywhere' }}>{profile.name || 'Your business name'}</Typography>
                        {profile.address && <Typography variant="caption" sx={{ display: 'block', opacity: 0.85, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{profile.address}</Typography>}
                        <Typography variant="caption" sx={{ display: 'block', opacity: 0.85, overflowWrap: 'anywhere' }}>
                          {[profile.phone && `Phone: ${profile.phone}`, profile.email && `Email: ${profile.email}`].filter(Boolean).join(' | ') || 'Phone and email appear here'}
                        </Typography>
                        {profile.website && <Typography variant="caption" sx={{ display: 'block', opacity: 0.85, overflowWrap: 'anywhere' }}>{profile.website}</Typography>}
                      </Box>
                      <Typography sx={{ fontWeight: 800, fontSize: '0.8rem', letterSpacing: 1, flexShrink: 0 }}>INVOICE</Typography>
                    </Stack>
                  </Box>
                  <Box sx={{ p: 2.5 }}>
                    <Stack direction="row" justifyContent="space-between" sx={{ py: 0.75 }}>
                      <Typography variant="body2" sx={{ color: '#666' }}>LED Bulb 12W × 50</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{sampleAmount}</Typography>
                    </Stack>
                    <Divider sx={{ my: 1, borderColor: '#e5e7ee' }} />
                    <Stack direction="row" justifyContent="space-between" sx={{ py: 0.75, px: 1.5, bgcolor: '#0f256e', color: '#fff', borderRadius: 1.5 }}>
                      <Typography variant="body2" sx={{ fontWeight: 800 }}>TOTAL</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 800 }}>{sampleAmount}</Typography>
                    </Stack>
                  </Box>
                </Paper>
                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 1 }}>
                  Updates as you type. Saved details are used on new invoices, purchase orders, reports and PDFs.
                </Typography>
              </Box>
            </Grid>
          </Grid>
        )}

        <Dialog open={deleteDialogOpen} onClose={() => !deleting && setDeleteDialogOpen(false)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
          <DialogTitle color="error.main" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 800 }}>
            <WarningAmberOutlinedIcon /> Permanently delete this business?
          </DialogTitle>
          <DialogContent>
            <Alert severity="error" sx={{ mb: 2 }}>
              This permanently removes all business records, every staff account, and business uploads. All users will lose access immediately.
            </Alert>
            <Typography variant="body2" sx={{ mb: 1.5 }}>To confirm, type the business name exactly:</Typography>
            <Typography fontWeight={700} sx={{ mb: 1 }}>{saved.name}</Typography>
            <TextField autoFocus fullWidth value={deleteConfirmation} onChange={event => setDeleteConfirmation(event.target.value)} disabled={deleting} />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDeleteDialogOpen(false)} disabled={deleting} color="inherit">Cancel</Button>
            <Button color="error" variant="contained" startIcon={<DeleteForeverIcon />} onClick={handleDeleteBusiness} disabled={deleting || deleteConfirmation.trim() !== saved.name.trim()}>
              {deleting ? 'Deleting all data…' : 'Permanently delete'}
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Fade>
  );
};

export default BusinessProfile;
