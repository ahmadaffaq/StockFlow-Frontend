import React, { useState } from 'react';
import { Alert, Button, Container, Paper, Stack, TextField, Toolbar, Typography } from '@mui/material';
import { Link, useSearchParams } from 'react-router-dom';
import API from '../api/api';
import Header from '../components/Header';
import { useDarkMode } from '../context/DarkModeContext';

const PasswordReset = () => {
  const { darkMode, setDarkMode } = useDarkMode();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const initialEmail = searchParams.get('email') || '';
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const resetting = Boolean(token);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      if (resetting) {
        await API.post('/auth/reset-password', { token, email, password });
        setMessage('Password updated. You can now sign in.');
      } else {
        await API.post('/auth/forgot-password', { email });
        setMessage('If an account exists for that email, a reset link has been sent.');
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'We could not complete that request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
    <Header darkMode={darkMode} setDarkMode={setDarkMode} user={null} handleLogout={() => {}} />
    <Toolbar />
    <Container maxWidth="sm" sx={{ py: 6 }}>
      <Paper component="form" onSubmit={handleSubmit} sx={{ p: { xs: 3, sm: 5 } }}>
        <Stack spacing={2.5}>
          <Typography variant="h4" component="h1" fontWeight={700}>{resetting ? 'Choose a new password' : 'Forgot password'}</Typography>
          {message && <Alert severity="success">{message}</Alert>}
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required fullWidth />
          {resetting && <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} inputProps={{ minLength: 12 }} helperText="Use at least 12 characters." required fullWidth />}
          <Button type="submit" variant="contained" disabled={loading}>{loading ? 'Please wait…' : resetting ? 'Reset password' : 'Send reset link'}</Button>
          <Typography variant="body2" textAlign="center"><Link to="/login">Back to sign in</Link></Typography>
        </Stack>
      </Paper>
    </Container>
    </>
  );
};

export default PasswordReset;
