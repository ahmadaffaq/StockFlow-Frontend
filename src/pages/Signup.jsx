import React, { useState } from 'react';
import { Alert, Box, Button, Container, IconButton, InputAdornment, MenuItem, Paper, Stack, TextField, Toolbar, Typography } from '@mui/material';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import { CURRENCIES, DEFAULT_CURRENCY, saveBusinessProfileCache } from '../utils/businessProfile';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import Header from '../components/Header';
import { useDarkMode } from '../context/DarkModeContext';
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
  const { darkMode, setDarkMode } = useDarkMode();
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

  const iconSx = { color: darkMode ? 'rgba(255,255,255,.55)' : '#1976d2' };
  const fieldSx = {
    '& .MuiOutlinedInput-root': {
      borderRadius: '12px',
      backgroundColor: darkMode ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.8)',
      '&:hover': { backgroundColor: darkMode ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.95)' },
    },
  };

  return (
    <>
      <Header darkMode={darkMode} setDarkMode={setDarkMode} user={null} handleLogout={() => {}} />
      <Toolbar />
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 'calc(100vh - 64px)', px: 2, py: 4,
        background: darkMode ? 'linear-gradient(135deg, #1e1e1e 0%, #2d2d2d 100%)' : 'linear-gradient(135deg, #fff 0%, #f4f7ff 100%)' }}>
        <Container maxWidth="sm">
          <Paper component="form" onSubmit={handleSubmit} elevation={0} sx={{ p: { xs: 3, sm: 4 }, textAlign: 'center', borderRadius: '16px',
            backdropFilter: 'blur(10px)', backgroundColor: darkMode ? 'rgba(45,45,45,.96)' : 'rgba(255,255,255,.98)',
            border: darkMode ? '1px solid rgba(255,255,255,.1)' : '1px solid rgba(25,118,210,.12)',
            boxShadow: darkMode ? '0 8px 32px rgba(0,0,0,.3)' : '0 8px 32px rgba(102,126,234,.18)' }}>
            <Stack spacing={2.25}>
              <Box sx={{ display: 'flex', justifyContent: 'center', mb: .5 }}>
                <Box sx={{ display: 'grid', placeItems: 'center', width: 68, height: 68, borderRadius: '50%', color: '#fff', background: 'linear-gradient(135deg, #667eea 0%, #1976d2 100%)' }}>
                  <BusinessOutlinedIcon sx={{ fontSize: 36 }} />
                </Box>
              </Box>
              <Box>
                <Typography variant="h4" component="h1" fontWeight={700} sx={{ background: 'linear-gradient(135deg, #667eea 0%, #1976d2 100%)', backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                  Create your account
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Set up your business and its administrator account.</Typography>
              </Box>
              {error && <Alert severity="error" sx={{ textAlign: 'left', borderRadius: '12px' }}>{error}</Alert>}
              {businessNameWarning && <Alert severity="warning" sx={{ textAlign: 'left', borderRadius: '12px' }}>{businessNameWarning}</Alert>}
              <TextField label="Business name" autoComplete="organization" value={form.businessName} onChange={updateField('businessName')} inputProps={{ maxLength: 120 }} required fullWidth sx={fieldSx}
                InputProps={{ startAdornment: <InputAdornment position="start"><BusinessOutlinedIcon sx={iconSx} /></InputAdornment> }} />
              <TextField label="Username" autoComplete="username" value={form.username} onChange={updateField('username')} inputProps={{ minLength: 3, maxLength: 80 }} required fullWidth sx={fieldSx}
                InputProps={{ startAdornment: <InputAdornment position="start"><PersonOutlineIcon sx={iconSx} /></InputAdornment> }} />
              <TextField label="Email" type="email" autoComplete="email" value={form.email} onChange={updateField('email')} required fullWidth sx={fieldSx}
                InputProps={{ startAdornment: <InputAdornment position="start"><EmailOutlinedIcon sx={iconSx} /></InputAdornment> }} />
              <TextField select label="Currency" value={form.currency} onChange={updateField('currency')} required fullWidth sx={{ ...fieldSx, textAlign: 'left' }}
                helperText="Used for prices, invoices and reports. You can change it later in Business Profile."
                InputProps={{ startAdornment: <InputAdornment position="start"><PaymentsOutlinedIcon sx={iconSx} /></InputAdornment> }}>
                {CURRENCIES.map(currency => (
                  <MenuItem key={currency.code} value={currency.code}>{currency.code} — {currency.name}</MenuItem>
                ))}
              </TextField>
              <TextField label="Password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={updateField('password')} inputProps={{ minLength: 12, maxLength: 72 }} helperText="Use at least 12 characters." required fullWidth sx={fieldSx}
                InputProps={{
                  startAdornment: <InputAdornment position="start"><LockOutlinedIcon sx={iconSx} /></InputAdornment>,
                  endAdornment: <InputAdornment position="end"><IconButton aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)} edge="end">{showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}</IconButton></InputAdornment>,
                }} />
              <Button type="submit" variant="contained" fullWidth disabled={loading} sx={{ py: 1.5, borderRadius: '12px', fontSize: '1rem', fontWeight: 600, textTransform: 'none', background: 'linear-gradient(135deg, #667eea 0%, #1976d2 100%)', boxShadow: '0 4px 15px rgba(102,126,234,.35)' }}>
                {loading ? 'Creating account…' : 'Create account'}
              </Button>
              <Typography variant="body2">Already have an account? <Link to="/login">Sign in</Link></Typography>
            </Stack>
          </Paper>
        </Container>
      </Box>
    </>
  );
};

export default Signup;
