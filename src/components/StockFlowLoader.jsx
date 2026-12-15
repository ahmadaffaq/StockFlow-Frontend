import React from 'react';
import { Box, Typography } from '@mui/material';
import { keyframes } from '@mui/system';

// Branded loading indicator: the StockFlow mark (rising stock bars with a
// trend arrow). The bars grow in turn and the arrow draws itself, on a loop.
// index.html shows the same design in plain CSS before the app has loaded.

const grow = keyframes`
  0%, 12% { transform: scaleY(0.15); opacity: .45; }
  38%, 78% { transform: scaleY(1); opacity: 1; }
  100% { transform: scaleY(0.15); opacity: .45; }
`;
const draw = keyframes`
  0%, 30% { stroke-dashoffset: 60; opacity: 0; }
  55%, 85% { stroke-dashoffset: 0; opacity: 1; }
  100% { stroke-dashoffset: 0; opacity: 0; }
`;
const pulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(25,118,210,.35); }
  50% { box-shadow: 0 0 0 14px rgba(25,118,210,0); }
`;

export function StockFlowMark({ size = 64, animated = true, inverted = false }) {
  const ink = inverted ? '#1565c0' : '#fff';
  const bar = (index) => ({
    transformOrigin: 'bottom',
    transformBox: 'fill-box',
    animation: animated ? `${grow} 1.8s ease-in-out ${index * 0.15}s infinite` : 'none',
  });
  return (
    <Box
      sx={{
        width: size, height: size, borderRadius: `${size * 0.24}px`, display: 'grid', placeItems: 'center',
        background: inverted ? '#fff' : 'linear-gradient(135deg, #1e88e5 0%, #1565c0 100%)',
        '@media (prefers-reduced-motion: reduce)': { animation: 'none', '& *': { animation: 'none !important' } },
        animation: animated ? `${pulse} 1.8s ease-out infinite` : 'none',
        flexShrink: 0,
      }}
    >
      <Box component="svg" viewBox="0 0 48 48" sx={{ width: size * 0.66, height: size * 0.66 }} aria-hidden="true">
        <Box component="rect" x="7" y="30" width="7" height="11" rx="1.5" fill={ink} sx={bar(0)} />
        <Box component="rect" x="17.5" y="24" width="7" height="17" rx="1.5" fill={ink} sx={bar(1)} />
        <Box component="rect" x="28" y="18" width="7" height="23" rx="1.5" fill={ink} sx={bar(2)} />
        <Box
          component="path"
          d="M7 24 L18 15 L26 20 L40 8 M33 8 H40 V15"
          fill="none" stroke={ink} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"
          sx={{ strokeDasharray: 60, animation: animated ? `${draw} 1.8s ease-in-out infinite` : 'none' }}
        />
      </Box>
    </Box>
  );
}

/**
 * Full-area loader.
 * @param {string} [label] short text under the mark, e.g. "Loading your dashboard"
 * @param {boolean} [fullScreen] fill the whole viewport (app start) instead of a section
 */
export default function StockFlowLoader({ label = 'Loading', fullScreen = false }) {
  return (
    <Box
      role="status"
      aria-live="polite"
      aria-label={label}
      sx={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
        minHeight: fullScreen ? '100vh' : '50vh', width: '100%',
      }}
    >
      <StockFlowMark size={68} />
      <Box sx={{ textAlign: 'center' }}>
        <Typography sx={{ fontWeight: 800, letterSpacing: '.02em', fontSize: '1.05rem' }}>
          Stock<Box component="span" sx={{ color: 'primary.main' }}>Flow</Box>
        </Typography>
        <Typography variant="caption" color="text.secondary">{label}…</Typography>
      </Box>
    </Box>
  );
}
