import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { loginUser, selectAuthStatus, selectAuthError, clearAuthError } from '../redux/authSlice';
import { 
  Box, 
  Button, 
  TextField, 
  Typography, 
  Paper, 
  InputAdornment,
  Alert,
  CircularProgress,
  Container,
  Stack,
  Toolbar
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import Header from '../components/Header';
import { useDarkMode } from '../context/DarkModeContext';
import { ACCESS_NOTICE_KEY } from '../api/api';

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { darkMode, setDarkMode } = useDarkMode();
  const authStatus = useSelector(selectAuthStatus);
  const authError = useSelector(selectAuthError);
  const loading = authStatus === 'loading';
  // Set by the API client when a business is suspended or its plan has ended mid-session.
  // Kept until a successful sign-in: the redirect to /login reloads the page.
  const [accessNotice] = useState(() => {
    try { return sessionStorage.getItem(ACCESS_NOTICE_KEY) || ''; } catch { return ''; }
  });

  useEffect(() => {
    return () => {
      dispatch(clearAuthError());
    };
  }, [dispatch]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const result = await dispatch(loginUser({ username, password }));
    if (loginUser.fulfilled.match(result)) {
      try { sessionStorage.removeItem(ACCESS_NOTICE_KEY); } catch { /* storage unavailable */ }
      const role = result.payload.role;
      if (role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/seller');
      }
    }
  };

  const handleClickShowPassword = () => {
    setShowPassword(!showPassword);
  };

  const handleMouseDownPassword = (event) => {
    event.preventDefault();
  };

  return (
    <>
      <Header darkMode={darkMode} setDarkMode={setDarkMode} user={null} handleLogout={() => {}} />
      <Toolbar />
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: 'calc(100vh - 64px)',
          background: darkMode
            ? 'linear-gradient(135deg, #1e1e1e 0%, #2d2d2d 100%)'
            : 'linear-gradient(135deg, #ffffff 0%, #ffffff 100%)',
          px: 2,
          py: 4,
        }}
      >
        <Container maxWidth="sm">
          <Paper
            elevation={0}
            sx={{
              backdropFilter: 'blur(10px)',
              backgroundColor: darkMode ? 'rgba(45, 45, 45, 0.95)' : 'rgba(255, 255, 255, 0.98)',
              borderRadius: '16px',
              border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgba(255, 255, 255, 0.3)',
              boxShadow: darkMode
                ? '0 8px 32px rgba(0, 0, 0, 0.3)'
                : '0 8px 32px rgba(102, 126, 234, 0.2)',
              padding: { xs: 3, sm: 4 },
              textAlign: 'center',
            }}
          >
            {/* Logo/Icon Section */}
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'center',
                mb: 3,
              }}
            >
              <Box
                sx={{
                  background: 'linear-gradient(135deg, #667eea 0%, #1976d2 100%)',
                  borderRadius: '50%',
                  p: 2,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <LockOutlinedIcon sx={{ fontSize: 40, color: 'white' }} />
              </Box>
            </Box>

            {/* Title Section */}
            <Typography
              variant="h4"
              sx={{
                fontWeight: 700,
                mb: 1,
                background: 'linear-gradient(135deg, #667eea 0%, #1976d2 100%)',
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                color: darkMode ? '#8b9fd9' : 'inherit',
              }}
            >
              Welcome Back
            </Typography>
            <Typography
              variant="body2"
              sx={{
                color: darkMode ? 'rgba(255, 255, 255, 0.6)' : 'rgba(0, 0, 0, 0.6)',
                mb: 3,
              }}
            >
              Sign in to your account to continue
            </Typography>

            {accessNotice && !authError && (
              <Alert severity="warning" sx={{ mb: 3, borderRadius: '12px', fontSize: '0.875rem' }}>{accessNotice}</Alert>
            )}

            {/* Error Alert */}
            {authError && (
              <Alert
                severity="error"
                sx={{
                  mb: 3,
                  borderRadius: '12px',
                  fontSize: '0.875rem',
                  '& .MuiAlert-icon': {
                    fontSize: '20px',
                  },
                }}
              >
                {authError}
              </Alert>
            )}

            {/* Login Form */}
            <form onSubmit={handleLogin}>
              {location.state?.signupComplete && <Alert severity="success" sx={{ mb: 2 }}>Business account created. Sign in to continue.</Alert>}
              <Stack spacing={2.5}>
                {/* Username Field */}
                <TextField
                  label="Username"
                  fullWidth
                  variant="outlined"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loading}
                  required
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonOutlineIcon
                          sx={{
                            color: darkMode ? 'rgba(255, 255, 255, 0.5)' : '#1976d2',
                          }}
                        />
                      </InputAdornment>
                    ),
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '12px',
                      backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.8)',
                      transition: 'all 0.3s ease',
                      '&:hover': {
                        backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.9)',
                      },
                      '&.Mui-focused': {
                        backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.95)',
                      },
                    },
                    '& .MuiInputBase-input': {
                      color: darkMode ? 'rgba(255, 255, 255, 0.9)' : 'rgba(0, 0, 0, 0.87)',
                    },
                    '& .MuiInputBase-input::placeholder': {
                      color: darkMode ? 'rgba(255, 255, 255, 0.4)' : 'rgba(0, 0, 0, 0.4)',
                      opacity: 1,
                    },
                  }}
                  placeholder="Enter your username"
                />

                {/* Password Field */}
                <TextField
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  fullWidth
                  variant="outlined"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  required
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockOutlinedIcon
                          sx={{
                            color: darkMode ? 'rgba(255, 255, 255, 0.5)' : '#1976d2',
                          }}
                        />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <Button
                          onClick={handleClickShowPassword}
                          onMouseDown={handleMouseDownPassword}
                          edge="end"
                          sx={{
                            minWidth: 'auto',
                            px: 1,
                            color: darkMode ? 'rgba(255, 255, 255, 0.5)' : '#1976d2',
                            '&:hover': {
                              backgroundColor: 'transparent',
                            },
                          }}
                        >
                          {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                        </Button>
                      </InputAdornment>
                    ),
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '12px',
                      backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.8)',
                      transition: 'all 0.3s ease',
                      '&:hover': {
                        backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.9)',
                      },
                      '&.Mui-focused': {
                        backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.95)',
                      },
                    },
                    '& .MuiInputBase-input': {
                      color: darkMode ? 'rgba(255, 255, 255, 0.9)' : 'rgba(0, 0, 0, 0.87)',
                    },
                    '& .MuiInputBase-input::placeholder': {
                      color: darkMode ? 'rgba(255, 255, 255, 0.4)' : 'rgba(0, 0, 0, 0.4)',
                      opacity: 1,
                    },
                  }}
                  placeholder="Enter your password"
                />

                {/* Login Button */}
                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  disabled={loading || !username || !password}
                  sx={{
                    background: 'linear-gradient(135deg, #667eea 0%, #1976d2 100%)',
                    color: '#ffffff',
                    fontWeight: 600,
                    fontSize: '1rem',
                    py: 1.5,
                    borderRadius: '12px',
                    textTransform: 'none',
                    transition: 'all 0.3s ease',
                    boxShadow: '0 4px 15px rgba(102, 126, 234, 0.4)',
                    '&:hover:not(:disabled)': {
                      transform: 'translateY(-2px)',
                      boxShadow: '0 6px 20px rgba(102, 126, 234, 0.6)',
                    },
                    '&:active:not(:disabled)': {
                      transform: 'translateY(0)',
                    },
                    '&:disabled': {
                      opacity: 0.7,
                    },
                  }}
                >
                  {loading ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <CircularProgress size={20} color="inherit" />
                      <span>Signing In...</span>
                    </Box>
                  ) : (
                    'Sign In'
                  )}
                </Button>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                  <Typography variant="body2"><Link to="/forgot-password">Forgot password?</Link></Typography>
                  <Typography variant="body2"><Link to="/signup">Create a business account</Link></Typography>
                </Box>
              </Stack>
            </form>

            {/* Footer Text */}
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                mt: 3,
                color: darkMode ? 'rgba(255, 255, 255, 0.5)' : 'rgba(0, 0, 0, 0.5)',
              }}
            >
              © {new Date().getFullYear()} StockFlow. All rights reserved.
            </Typography>
          </Paper>
        </Container>
      </Box>
    </>
  );
};

export default Login;

