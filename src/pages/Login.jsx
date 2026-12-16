import React, { useState, useEffect } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Alert, Box, Button, CircularProgress, IconButton, InputAdornment, Link, Stack, TextField, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import { loginUser, selectAuthStatus, selectAuthError, clearAuthError } from '../redux/authSlice';
import { ACCESS_NOTICE_KEY } from '../api/api';
import AuthLayout from '../components/AuthLayout';

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const authStatus = useSelector(selectAuthStatus);
  const authError = useSelector(selectAuthError);
  const loading = authStatus === 'loading';
  // Set by the API client when a business is suspended or its plan has ended mid-session.
  // Kept until a successful sign-in: the redirect to /login reloads the page.
  const [accessNotice] = useState(() => {
    try { return sessionStorage.getItem(ACCESS_NOTICE_KEY) || ''; } catch { return ''; }
  });

  useEffect(() => () => { dispatch(clearAuthError()); }, [dispatch]);

  const handleLogin = async (event) => {
    event.preventDefault();
    const result = await dispatch(loginUser({ username, password }));
    if (loginUser.fulfilled.match(result)) {
      try { sessionStorage.removeItem(ACCESS_NOTICE_KEY); } catch { /* storage unavailable */ }
      navigate(result.payload.role === 'admin' ? '/admin' : '/seller');
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your StockFlow account."
      footer={(
        <Typography variant="body2" color="text.secondary">
          New to StockFlow?{' '}
          <Link component={RouterLink} to="/signup" underline="hover" sx={{ fontWeight: 700 }}>Create a free account</Link>
        </Typography>
      )}
    >
      <Box component="form" onSubmit={handleLogin} noValidate={false}>
        <Stack spacing={2.5}>
          {location.state?.signupComplete && <Alert severity="success">Business account created. Sign in to continue.</Alert>}
          {accessNotice && !authError && <Alert severity="warning">{accessNotice}</Alert>}
          {authError && <Alert severity="error">{authError}</Alert>}
          <TextField
            label="Username"
            autoComplete="username"
            autoFocus
            fullWidth
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={loading}
            required
            InputProps={{ startAdornment: <InputAdornment position="start"><PersonOutlineIcon color="action" /></InputAdornment> }}
          />
          <Box>
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              fullWidth
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={loading}
              required
              InputProps={{
                startAdornment: <InputAdornment position="start"><LockOutlinedIcon color="action" /></InputAdornment>,
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)} onMouseDown={(event) => event.preventDefault()} edge="end">
                      {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Box sx={{ textAlign: 'right', mt: 1 }}>
              <Link component={RouterLink} to="/forgot-password" variant="body2" underline="hover" sx={{ fontWeight: 600 }}>Forgot password?</Link>
            </Box>
          </Box>
          <Button
            type="submit"
            variant="contained"
            size="large"
            fullWidth
            disabled={loading || !username || !password}
            sx={{ py: 1.4, fontWeight: 800, fontSize: '1rem', textTransform: 'none', borderRadius: 2.5 }}
          >
            {loading ? <><CircularProgress size={20} color="inherit" sx={{ mr: 1 }} />Signing in…</> : 'Sign in'}
          </Button>
        </Stack>
      </Box>
    </AuthLayout>
  );
};

export default Login;
