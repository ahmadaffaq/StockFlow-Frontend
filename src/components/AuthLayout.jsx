import React from 'react';
import { Box, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { StockFlowMark } from './StockFlowLoader';
import { useDarkMode } from '../context/DarkModeContext';

const DEFAULT_POINTS = [
  'Stock, sales and customer dues in one place',
  'Point of sale with printed and emailed invoices',
  'Accounting that keeps itself up to date',
  'Works on computers, tablets and phones',
];

/**
 * Shared layout for sign in, sign up and password pages: a brand panel on
 * wide screens and the form on the right (the whole screen on phones).
 */
export default function AuthLayout({ title, subtitle, children, footer, panelTitle, panelText, points = DEFAULT_POINTS, wide = false }) {
  const theme = useTheme();
  const { darkMode, setDarkMode } = useDarkMode();
  const dark = theme.palette.mode === 'dark';

  const brand = (size = 34) => (
    <Box component={RouterLink} to="/" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, textDecoration: 'none', color: 'inherit' }}>
      <StockFlowMark size={size} animated={false} />
      <Typography sx={{ fontWeight: 800, fontSize: '1.2rem' }}>Stock<Box component="span" sx={{ color: 'primary.main' }}>Flow</Box></Typography>
    </Box>
  );

  return (
    // The app shell pads every page; auth screens fill the window edge to edge.
    <Box sx={{ mx: { xs: -1, md: -2 }, my: { xs: -1, md: -2 }, minHeight: '100vh', display: 'flex', bgcolor: 'background.default' }}>
      {/* Brand panel */}
      <Box
        sx={{
          display: { xs: 'none', md: 'flex' }, flexDirection: 'column', justifyContent: 'space-between',
          width: { md: '44%', lg: '42%' }, maxWidth: 680, p: { md: 5, lg: 7 }, color: '#fff', position: 'relative', overflow: 'hidden',
          background: 'linear-gradient(150deg, #0d47a1 0%, #1565c0 40%, #1976d2 65%, #5e35b1 100%)',
        }}
      >
        <Box sx={{ position: 'absolute', width: 420, height: 420, borderRadius: '50%', bgcolor: alpha('#fff', 0.07), top: -160, right: -140 }} />
        <Box sx={{ position: 'absolute', width: 300, height: 300, borderRadius: '50%', bgcolor: alpha('#fff', 0.05), bottom: -120, left: -100 }} />
        <Box sx={{ position: 'relative' }}>
          <Box component={RouterLink} to="/" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, textDecoration: 'none', color: '#fff' }}>
            <StockFlowMark size={40} animated={false} inverted />
            <Typography sx={{ fontWeight: 800, fontSize: '1.35rem' }}>StockFlow</Typography>
          </Box>
        </Box>
        <Box sx={{ position: 'relative', my: 6 }}>
          <Typography sx={{ fontWeight: 900, fontSize: { md: '2.1rem', lg: '2.6rem' }, lineHeight: 1.15, letterSpacing: '-.01em' }}>
            {panelTitle || 'Run your whole shop from one simple dashboard'}
          </Typography>
          <Typography sx={{ mt: 2, opacity: 0.88, fontSize: '1.05rem', lineHeight: 1.6, maxWidth: 460 }}>
            {panelText || 'Inventory, sales, customer dues, purchasing and accounting — always in sync.'}
          </Typography>
          <Stack spacing={1.5} sx={{ mt: 4 }}>
            {points.map((point) => (
              <Box key={point} sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                <CheckCircleRoundedIcon sx={{ color: '#a5d6a7' }} />
                <Typography sx={{ fontWeight: 600 }}>{point}</Typography>
              </Box>
            ))}
          </Stack>
        </Box>
        {/* Small live-looking figure card */}
        <Box sx={{ position: 'relative', p: 2.5, borderRadius: 3, bgcolor: alpha('#fff', 0.12), border: `1px solid ${alpha('#fff', 0.2)}`, backdropFilter: 'blur(6px)', maxWidth: 420 }}>
          <Typography sx={{ fontSize: '0.8rem', opacity: 0.8 }}>This month</Typography>
          <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2 }}>
            <Box>
              <Typography sx={{ fontWeight: 900, fontSize: '1.6rem' }}>Sales up 18%</Typography>
              <Typography sx={{ fontSize: '0.8rem', opacity: 0.8 }}>vs the same days last month</Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 0.75, height: 54 }}>
              {[40, 55, 48, 70, 62, 85, 100].map((height, index) => (
                <Box key={index} sx={{ width: 9, height: `${height}%`, borderRadius: '3px 3px 1px 1px', bgcolor: index === 6 ? '#fff' : alpha('#fff', 0.45) }} />
              ))}
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Form side */}
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Box sx={{ px: { xs: 2, sm: 4 }, py: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box sx={{ display: { xs: 'block', md: 'none' } }}>{brand(32)}</Box>
          <Box
            component={RouterLink}
            to="/"
            sx={{ display: { xs: 'none', md: 'inline-flex' }, alignItems: 'center', gap: 0.75, color: 'text.secondary', textDecoration: 'none', fontWeight: 600, fontSize: '0.9rem', '&:hover': { color: 'primary.main' } }}
          >
            <ArrowBackIcon fontSize="small" /> Back to home
          </Box>
          <Tooltip title={darkMode ? 'Light mode' : 'Dark mode'}>
            <IconButton onClick={() => setDarkMode(!darkMode)} aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
              {darkMode ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
            </IconButton>
          </Tooltip>
        </Box>
        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', px: { xs: 2, sm: 4 }, py: { xs: 3, md: 5 } }}>
          <Box sx={{ width: '100%', maxWidth: wide ? 520 : 440 }}>
            <Typography component="h1" sx={{ fontWeight: 900, fontSize: { xs: '1.75rem', sm: '2.1rem' }, letterSpacing: '-.01em' }}>{title}</Typography>
            {subtitle && <Typography color="text.secondary" sx={{ mt: 1, mb: 3.5 }}>{subtitle}</Typography>}
            <Box
              sx={{
                '& .MuiOutlinedInput-root': { borderRadius: 2.5, bgcolor: dark ? alpha('#fff', 0.03) : '#fff' },
                '& .MuiButton-containedPrimary': { boxShadow: `0 8px 20px ${alpha(theme.palette.primary.main, 0.3)}` },
              }}
            >
              {children}
            </Box>
            {footer && <Box sx={{ mt: 3, textAlign: 'center' }}>{footer}</Box>}
          </Box>
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', pb: 2 }}>
          © {new Date().getFullYear()} StockFlow. All rights reserved.
        </Typography>
      </Box>
    </Box>
  );
}
