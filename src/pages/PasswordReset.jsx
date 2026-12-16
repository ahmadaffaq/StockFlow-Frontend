import React, { useState } from 'react';
import { Alert, Box, Button, CircularProgress, IconButton, InputAdornment, Link, Stack, TextField, Typography } from '@mui/material';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import MarkEmailReadOutlinedIcon from '@mui/icons-material/MarkEmailReadOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import API from '../api/api';
import AuthLayout from '../components/AuthLayout';

// /forgot-password asks for an email and sends a reset link.
// /reset-password?token=…&email=… (the link in that email) sets a new password.
const PasswordReset = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const initialEmail = searchParams.get('email') || '';
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const resetting = Boolean(token);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (resetting) await API.post('/auth/reset-password', { token, email, password });
      else await API.post('/auth/forgot-password', { email });
      setDone(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'We could not complete that request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const backToSignIn = (
    <Link component={RouterLink} to="/login" underline="hover" sx={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
      <ArrowBackIcon fontSize="small" /> Back to sign in
    </Link>
  );

  if (done) {
    return (
      <AuthLayout
        title={resetting ? 'Password updated' : 'Check your email'}
        panelTitle="Your account, kept secure"
        panelText="Reset links expire and can only be used once, and every session is protected with secure cookies."
      >
        <Box sx={{ textAlign: 'center', py: 2 }}>
          <Box sx={{ width: 72, height: 72, borderRadius: '50%', mx: 'auto', mb: 2, display: 'grid', placeItems: 'center', bgcolor: 'success.main', color: '#fff' }}>
            {resetting ? <TaskAltOutlinedIcon sx={{ fontSize: 38 }} /> : <MarkEmailReadOutlinedIcon sx={{ fontSize: 38 }} />}
          </Box>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            {resetting
              ? 'Your new password is set. You can sign in with it now.'
              : <>If an account exists for <strong>{email}</strong>, we have sent it a link to choose a new password. It may take a minute to arrive — check your spam folder too.</>}
          </Typography>
          {resetting ? (
            <Button component={RouterLink} to="/login" variant="contained" size="large" fullWidth sx={{ py: 1.4, fontWeight: 800, textTransform: 'none', borderRadius: 2.5 }}>Sign in</Button>
          ) : (
            <Stack spacing={2} alignItems="center">
              <Button variant="outlined" onClick={() => setDone(false)} sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2.5 }}>Use a different email</Button>
              {backToSignIn}
            </Stack>
          )}
        </Box>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={resetting ? 'Choose a new password' : 'Forgot your password?'}
      subtitle={resetting ? 'Enter your email and a new password for your account.' : 'Enter the email on your account and we’ll send you a link to reset it.'}
      panelTitle="Your account, kept secure"
      panelText="Reset links expire and can only be used once, and every session is protected with secure cookies."
      footer={backToSignIn}
    >
      <Box component="form" onSubmit={handleSubmit}>
        <Stack spacing={2.5}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Email" type="email" autoComplete="email" autoFocus={!initialEmail} fullWidth required
            value={email} onChange={(event) => setEmail(event.target.value)} disabled={loading}
            InputProps={{ startAdornment: <InputAdornment position="start"><EmailOutlinedIcon color="action" /></InputAdornment> }}
          />
          {resetting && (
            <TextField
              label="New password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" autoFocus={Boolean(initialEmail)} fullWidth required
              value={password} onChange={(event) => setPassword(event.target.value)} disabled={loading}
              inputProps={{ minLength: 12, maxLength: 72 }} helperText="Use at least 12 characters."
              InputProps={{
                startAdornment: <InputAdornment position="start"><LockOutlinedIcon color="action" /></InputAdornment>,
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)} edge="end">
                      {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
          )}
          <Button type="submit" variant="contained" size="large" fullWidth disabled={loading || !email || (resetting && password.length < 12)} sx={{ py: 1.4, fontWeight: 800, fontSize: '1rem', textTransform: 'none', borderRadius: 2.5 }}>
            {loading ? <><CircularProgress size={20} color="inherit" sx={{ mr: 1 }} />Please wait…</> : resetting ? 'Set new password' : 'Send reset link'}
          </Button>
        </Stack>
      </Box>
    </AuthLayout>
  );
};

export default PasswordReset;
