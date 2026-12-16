import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, MenuItem, Grid, Stack, Chip,
  Fade, Alert, Snackbar, InputAdornment, CircularProgress, Divider,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import API from '../api/api';
import { getCurrencyCode } from '../utils/businessProfile';

// Same payment terms as the Purchase Order form so a vendor's default terms
// pre-select correctly on new POs.
const paymentTermsOptions = ['Net 30', 'Net 60', 'COD', 'Advance Payment', 'Partial Payment', 'Cash Payment'];
const statusOptions = ['Active', 'Inactive'];
const BASE_CURRENCIES = ['USD', 'PKR', 'EUR', 'GBP', 'CNY'];

const businessCurrency = () => getCurrencyCode() || 'PKR';
const currencyOptions = () => {
  const code = businessCurrency();
  return BASE_CURRENCIES.includes(code) ? BASE_CURRENCIES : [code, ...BASE_CURRENCIES];
};

const emptyForm = () => ({
  vendorName: '',
  email: '',
  phone: '',
  companyName: '',
  address: { street: '', city: '', state: '', country: '', postalCode: '' },
  website: '',
  taxNumber: '',
  paymentTerms: '',
  preferredCurrency: businessCurrency(),
  notes: '',
  status: 'Active',
});

const Section = ({ number, title, subtitle, children }) => (
  <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3 }}>
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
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
    {children}
  </Paper>
);

const SummaryLine = ({ label, value }) => (
  <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ py: 0.6 }}>
    <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>{label}</Typography>
    <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>
      {value || <Box component="span" sx={{ color: 'text.disabled', fontWeight: 400 }}>Not set</Box>}
    </Typography>
  </Stack>
);

const VendorForm = ({ onSuccess }) => {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showSnackbar, setShowSnackbar] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleChange = e => {
    const { name, value } = e.target;
    if (name in form.address) {
      setForm({ ...form, address: { ...form.address, [name]: value } });
    } else {
      setForm({ ...form, [name]: value });
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (!form.vendorName.trim()) {
      setError('Vendor name is required');
      setSuccess('');
      setShowSnackbar(true);
      return;
    }
    setSaving(true);
    try {
      await API.post('/vendors', form);
      setSuccess(`${form.companyName || form.vendorName} added to your vendors.`);
      setError('');
      setShowSnackbar(true);
      setForm(emptyForm());
      if (onSuccess) onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Error adding vendor');
      setSuccess('');
      setShowSnackbar(true);
    } finally {
      setSaving(false);
    }
  };

  const displayName = form.companyName || form.vendorName;
  const addressLine = [form.address.street, form.address.city, form.address.state, form.address.postalCode, form.address.country]
    .filter((part) => part && part.trim()).join(', ');
  const initials = (displayName || 'V').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

  return (
    <Fade in timeout={300}>
      <Box sx={{ width: '100%', px: { xs: 0.5, sm: 1, md: 2 }, py: { xs: 1, md: 2 } }}>
        {/* Header */}
        <Button component={RouterLink} to="/admin/vendors" startIcon={<ArrowBackIcon />} size="small" sx={{ mb: 1 }}>
          Vendors
        </Button>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} sx={{ mb: 2.5 }}>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.2 }}>
              Add vendor
            </Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>
              A supplier you buy stock from. Their details fill in automatically on new purchase orders.
            </Typography>
          </Box>
        </Stack>

        <form onSubmit={handleSubmit}>
          <Grid container spacing={2.5}>
            <Grid item xs={12} lg={8}>
              <Stack spacing={2.5}>
                <Section number={1} title="Vendor & contact" subtitle="Who you deal with and how to reach them.">
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Vendor name" name="vendorName" value={form.vendorName} onChange={handleChange} required fullWidth size="small"
                        helperText="The person or short name you know them by" autoFocus />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Company name" name="companyName" value={form.companyName} onChange={handleChange} fullWidth size="small"
                        helperText="Shown on purchase orders when set" />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Phone" name="phone" value={form.phone} onChange={handleChange} fullWidth size="small"
                        InputProps={{ startAdornment: <InputAdornment position="start"><PhoneOutlinedIcon fontSize="small" /></InputAdornment> }} />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Email" name="email" type="email" value={form.email} onChange={handleChange} fullWidth size="small"
                        InputProps={{ startAdornment: <InputAdornment position="start"><EmailOutlinedIcon fontSize="small" /></InputAdornment> }} />
                    </Grid>
                  </Grid>
                </Section>

                <Section number={2} title="Address" subtitle="Where they are based.">
                  <Grid container spacing={1.5}>
                    <Grid item xs={12}>
                      <TextField label="Street address" name="street" value={form.address.street} onChange={handleChange} fullWidth size="small" />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField label="City" name="city" value={form.address.city} onChange={handleChange} fullWidth size="small" />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField label="State / province" name="state" value={form.address.state} onChange={handleChange} fullWidth size="small" />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField label="Country" name="country" value={form.address.country} onChange={handleChange} fullWidth size="small" />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField label="Postal code" name="postalCode" value={form.address.postalCode} onChange={handleChange} fullWidth size="small" />
                    </Grid>
                  </Grid>
                </Section>

                <Section number={3} title="Business & payment" subtitle="Defaults used when you raise a purchase order.">
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={6}>
                      <TextField select label="Payment terms" name="paymentTerms" value={form.paymentTerms} onChange={handleChange} fullWidth size="small">
                        <MenuItem value=""><em>Not set</em></MenuItem>
                        {paymentTermsOptions.map(term => <MenuItem key={term} value={term}>{term}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                      <TextField select label="Currency" name="preferredCurrency" value={form.preferredCurrency} onChange={handleChange} fullWidth size="small">
                        {currencyOptions().map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                      <TextField select label="Status" name="status" value={form.status} onChange={handleChange} fullWidth size="small">
                        {statusOptions.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Tax / VAT / NTN number" name="taxNumber" value={form.taxNumber} onChange={handleChange} fullWidth size="small" />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Website" name="website" value={form.website} onChange={handleChange} fullWidth size="small"
                        InputProps={{ startAdornment: <InputAdornment position="start"><LanguageOutlinedIcon fontSize="small" /></InputAdornment> }} />
                    </Grid>
                  </Grid>
                </Section>

                <Section number={4} title="Notes" subtitle="Anything worth remembering about this vendor.">
                  <TextField label="Notes" name="notes" value={form.notes} onChange={handleChange} multiline minRows={3} fullWidth size="small"
                    placeholder="Delivery days, bank details, contact preferences…" />
                </Section>
              </Stack>
            </Grid>

            {/* Summary */}
            <Grid item xs={12} lg={4}>
              <Box sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
                <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
                  <Box sx={{ p: 2.5, color: '#fff', background: 'linear-gradient(135deg, #1565c0 0%, #4527a0 100%)' }}>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Box sx={{ width: 48, height: 48, borderRadius: 2, bgcolor: alpha('#fff', 0.18), display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '1.1rem', flexShrink: 0 }}>
                        {displayName ? initials : <StorefrontOutlinedIcon />}
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 800, fontSize: '1.15rem', lineHeight: 1.2 }} noWrap>
                          {displayName || 'New vendor'}
                        </Typography>
                        <Typography variant="body2" sx={{ opacity: 0.85 }} noWrap>
                          {form.companyName && form.vendorName ? form.vendorName : 'Preview of the vendor card'}
                        </Typography>
                      </Box>
                    </Stack>
                  </Box>
                  <Box sx={{ p: 2.5 }}>
                    <SummaryLine label="Phone" value={form.phone} />
                    <SummaryLine label="Email" value={form.email} />
                    <SummaryLine label="Address" value={addressLine} />
                    <SummaryLine label="Payment terms" value={form.paymentTerms} />
                    <SummaryLine label="Currency" value={form.preferredCurrency} />
                    <Stack direction="row" spacing={1} sx={{ mt: 1.25 }}>
                      <Chip size="small" label={form.status} color={form.status === 'Active' ? 'success' : 'default'} sx={{ fontWeight: 700 }} />
                      {form.taxNumber && <Chip size="small" variant="outlined" label={`Tax ${form.taxNumber}`} />}
                    </Stack>
                    <Divider sx={{ my: 2 }} />
                    <Button type="submit" variant="contained" fullWidth size="large" disabled={saving}
                      startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <CheckCircleOutlineIcon />}>
                      {saving ? 'Saving…' : 'Add vendor'}
                    </Button>
                    <Button component={RouterLink} to="/admin/vendors" fullWidth color="inherit" sx={{ mt: 1 }}>
                      Cancel
                    </Button>
                    <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 1.5 }}>
                      Only the vendor name is required. You can edit the rest later from the vendor list.
                    </Typography>
                  </Box>
                </Paper>
              </Box>
            </Grid>
          </Grid>
        </form>

        <Snackbar
          open={showSnackbar}
          autoHideDuration={6000}
          onClose={() => setShowSnackbar(false)}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <Alert onClose={() => setShowSnackbar(false)} severity={error ? 'error' : 'success'} sx={{ width: '100%' }}
            action={!error && success ? <Button color="inherit" size="small" component={RouterLink} to="/admin/vendors">View vendors</Button> : undefined}>
            {error || success}
          </Alert>
        </Snackbar>
      </Box>
    </Fade>
  );
};

export default VendorForm;
