import React, { useState } from 'react';
import { Alert, Box, Button, CircularProgress, IconButton, InputAdornment, LinearProgress, Link, MenuItem, Stack, TextField, Typography } from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import { CURRENCIES, DEFAULT_CURRENCY, saveBusinessProfileCache } from '../utils/businessProfile';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import AuthLayout from '../components/AuthLayout';
import { loginUser } from '../redux/authSlice';
import API from '../api/api';

// Pre-select the currency from the browser's region (en-PK -> PKR, en-US -> USD, ...).
const REGION_CURRENCY = { PK: 'PKR', IN: 'INR', US: 'USD', GB: 'GBP', AE: 'AED', SA: 'SAR', QA: 'QAR', BD: 'BDT', LK: 'LKR', NP: 'NPR', AF: 'AFN', CA: 'CAD', AU: 'AUD', CN: 'CNY', TR: 'TRY', MY: 'MYR', ZA: 'ZAR', NG: 'NGN', KE: 'KES', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR', IE: 'EUR' };
const guessCurrency = () => {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region;
    return REGION_CURRENCY[region] || DEFAULT_CURRENCY;
  } catch {
    return DEFAULT_CURRENCY;
  }
};

const Signup = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [form, setForm] = useState({ businessName: '', username: '', email: '', password: '', currency: guessCurrency() });
  const [error, setError] = useState('');
  const [businessNameWarning, setBusinessNameWarning] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const updateField = (field) => (event) => {
    const value = event.target.value;
    setForm(current => ({ ...current, [field]: value }));
    if (field === 'businessName') setBusinessNameWarning('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setBusinessNameWarning('');
    setLoading(true);
    try {
      await API.post('/auth/signup', { ...form, businessName: form.businessName.trim() });
      const loginResult = await dispatch(loginUser({ username: form.username, password: form.password }));
      if (loginUser.fulfilled.match(loginResult)) {
        // Signup does not store the currency yet, so save it to the new
        // business profile straight away (it can be changed later in Business Profile).
        try {
          const response = await API.put('/business/profile', { currency: form.currency });
          const tenantId = loginResult.payload?.tenantId || loginResult.payload?.businessId || loginResult.payload?.organizationId;
          const profile = response.data?.profile || response.data?.businessProfile || response.data?.business || response.data;
          if (tenantId && profile) saveBusinessProfileCache(tenantId, profile);
        } catch (currencyError) {
          setError('Your account was created, but the currency could not be saved. Set it in Business Profile.');
        }
        navigate(loginResult.payload.role === 'admin' ? '/admin' : '/seller', { replace: true });
      } else {
        navigate('/login', { replace: true, state: { signupComplete: true } });
      }
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Account creation failed. Please try again.';
      if (requestError.response?.status === 409 && /business/i.test(message)) setBusinessNameWarning(message);
      else setError(message);
    } finally {
      setLoading(false);
    }
  };

  const strength = (() => {
    const value = form.password;
    let score = 0;
    if (value.length >= 12) score += 1;
    if (value.length >= 16) score += 1;
    if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
    if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
    if (!value) return null;
    if (value.length < 12) return { value: 20, label: 'Too short — use at least 12 characters', color: 'error' };
    return [null, { value: 45, label: 'Okay', color: 'warning' }, { value: 70, label: 'Good', color: 'info' }, { value: 85, label: 'Strong', color: 'success' }, { value: 100, label: 'Very strong', color: 'success' }][score] || { value: 45, label: 'Okay', color: 'warning' };
  })();

  const sectionLabel = (text) => <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800, letterSpacing: '.08em', display: 'block', mb: -0.5 }}>{text}</Typography>;

  return (
    <AuthLayout
      wide
      title="Create your account"
      subtitle="Start your free trial — no credit card needed. Setup takes about a minute."
      panelTitle="Everything your business needs, already connected"
      panelText="A sale updates your stock, the customer’s balance and your accounts at the same time."
      footer={(
        <Typography variant="body2" color="text.secondary">
          Already have an account?{' '}
          <Link component={RouterLink} to="/login" underline="hover" sx={{ fontWeight: 700 }}>Sign in</Link>
        </Typography>
      )}
    >
      <Box component="form" onSubmit={handleSubmit}>
        <Stack spacing={2.25}>
          {error && <Alert severity="error">{error}</Alert>}
          {businessNameWarning && <Alert severity="warning">{businessNameWarning}</Alert>}
          {sectionLabel('Your business')}
          <TextField label="Business name" autoComplete="organization" autoFocus value={form.businessName} onChange={updateField('businessName')} inputProps={{ maxLength: 120 }} required fullWidth
            helperText="Shown on your invoices and reports."
            InputProps={{ startAdornment: <InputAdornment position="start"><BusinessOutlinedIcon color="action" /></InputAdornment> }} />
          <TextField select label="Currency" value={form.currency} onChange={updateField('currency')} required fullWidth
            helperText="Used for prices, invoices and reports. You can change it later."
            InputProps={{ startAdornment: <InputAdornment position="start"><PaymentsOutlinedIcon color="action" /></InputAdornment> }}>
            {CURRENCIES.map(currency => (
              <MenuItem key={currency.code} value={currency.code}>{currency.code} — {currency.name}</MenuItem>
            ))}
          </TextField>
          {sectionLabel('Your login')}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2.25 }}>
            <TextField label="Username" autoComplete="username" value={form.username} onChange={updateField('username')} inputProps={{ minLength: 3, maxLength: 80 }} required fullWidth
              InputProps={{ startAdornment: <InputAdornment position="start"><PersonOutlineIcon color="action" /></InputAdornment> }} />
            <TextField label="Email" type="email" autoComplete="email" value={form.email} onChange={updateField('email')} required fullWidth
              InputProps={{ startAdornment: <InputAdornment position="start"><EmailOutlinedIcon color="action" /></InputAdornment> }} />
          </Box>
          <Box>
            <TextField label="Password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={updateField('password')} inputProps={{ minLength: 12, maxLength: 72 }} required fullWidth
              helperText={strength ? null : 'Use at least 12 characters.'}
              InputProps={{
                startAdornment: <InputAdornment position="start"><LockOutlinedIcon color="action" /></InputAdornment>,
                endAdornment: <InputAdornment position="end"><IconButton aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)} edge="end">{showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}</IconButton></InputAdornment>,
              }} />
            {strength && (
              <Box sx={{ mt: 1 }}>
                <LinearProgress variant="determinate" value={strength.value} color={strength.color} sx={{ height: 6, borderRadius: 3 }} />
                <Typography variant="caption" sx={{ color: `${strength.color}.main`, fontWeight: 700 }}>{strength.label}</Typography>
              </Box>
            )}
          </Box>
          <Button type="submit" variant="contained" size="large" fullWidth disabled={loading} sx={{ py: 1.4, fontWeight: 800, fontSize: '1rem', textTransform: 'none', borderRadius: 2.5 }}>
            {loading ? <><CircularProgress size={20} color="inherit" sx={{ mr: 1 }} />Creating your account…</> : 'Create account'}
          </Button>
          <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: 'action.hover', display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
            <CheckCircleOutlineIcon color="success" fontSize="small" sx={{ mt: 0.2 }} />
            <Typography variant="body2" color="text.secondary">Your free trial includes up to 2 staff accounts and 100 products, with every feature to try.</Typography>
          </Box>
        </Stack>
      </Box>
    </AuthLayout>
  );
};

export default Signup;
