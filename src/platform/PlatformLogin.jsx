import React, { useState } from 'react';
import { Alert, Box, Button, IconButton, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import { useLocation, useNavigate } from 'react-router-dom';
import { errorMessage, platformApi, usePlatformSession } from './platformShared';

export default function PlatformLogin() {
  const { setAdmin } = usePlatformSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await platformApi.post('/auth/login', { username: username.trim(), password });
      setAdmin(data.admin);
      const from = location.state?.from;
      navigate(from && from.startsWith('/platform') && from !== '/platform/login' ? from : '/platform', { replace: true });
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not sign in. Check your details and try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', px: 2, py: 6, background: (theme) => theme.palette.mode === 'dark' ? 'linear-gradient(160deg, #0d1020 0%, #1a2150 100%)' : 'linear-gradient(160deg, #e8ebff 0%, #f5f6fb 60%)' }}>
      <Paper component="form" onSubmit={handleSubmit} variant="outlined" sx={{ width: '100%', maxWidth: 420, p: { xs: 3, sm: 4.5 }, borderRadius: 3 }}>
        <Stack spacing={2.5}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box sx={{ width: 48, height: 48, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: 'primary.main', color: 'primary.contrastText' }}>
              <AdminPanelSettingsOutlinedIcon />
            </Box>
            <Box>
              <Typography variant="h5" fontWeight={800} sx={{ letterSpacing: '-0.02em' }}>StockFlow Console</Typography>
              <Typography variant="body2" color="text.secondary">For the StockFlow platform team</Typography>
            </Box>
          </Box>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required fullWidth autoFocus />
          <TextField
            label="Password" type={showPassword ? 'text' : 'password'} autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} required fullWidth
            InputProps={{ endAdornment: (
              <InputAdornment position="end">
                <IconButton aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)} edge="end">
                  {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                </IconButton>
              </InputAdornment>
            ) }}
          />
          <Button type="submit" variant="contained" size="large" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</Button>
          <Typography variant="caption" color="text.secondary" textAlign="center">
            Business owners and staff sign in at the regular StockFlow login, not here.
          </Typography>
        </Stack>
      </Paper>
    </Box>
  );
}
