// Platform (SaaS owner) console: manage every business on StockFlow.
// Separate sign-in and session from business accounts (see backend routes/platform.js).
import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Box, CircularProgress, CssBaseline } from '@mui/material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useDarkMode } from '../context/DarkModeContext';
import PlatformLayout from './PlatformLayout';
import PlatformLogin from './PlatformLogin';
import { PlatformSessionContext, isOwner, platformApi } from './platformShared';

const Overview = lazy(() => import('./PlatformOverview'));
const Clients = lazy(() => import('./PlatformClients'));
const ClientDetail = lazy(() => import('./PlatformClientDetail'));
const Team = lazy(() => import('./PlatformTeam'));
const Activity = lazy(() => import('./PlatformActivity'));
const Account = lazy(() => import('./PlatformAccount'));

const Loading = () => <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}><CircularProgress aria-label="Loading" /></Box>;

export default function PlatformApp() {
  const { darkMode } = useDarkMode();
  const location = useLocation();
  const [admin, setAdmin] = useState(null);
  const [meta, setMeta] = useState(null);
  const [checking, setChecking] = useState(true);

  const theme = useMemo(() => createTheme({
    palette: {
      mode: darkMode ? 'dark' : 'light',
      primary: { main: darkMode ? '#8b9cff' : '#3949ab' },
      background: { default: darkMode ? '#0d1020' : '#f5f6fb', paper: darkMode ? '#151a30' : '#ffffff' },
    },
    shape: { borderRadius: 10 },
    typography: { fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif', button: { textTransform: 'none', fontWeight: 600 } },
  }), [darkMode]);

  useEffect(() => {
    let active = true;
    platformApi.get('/auth/session')
      .then((data) => { if (active) setAdmin(data.admin); })
      .catch(() => { if (active) setAdmin(null); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!admin) return;
    platformApi.get('/meta').then(setMeta).catch(() => setMeta(null));
  }, [admin]);

  const signOut = useCallback(async () => {
    try { await platformApi.post('/auth/logout'); } catch { /* session is cleared either way */ }
    setAdmin(null);
  }, []);

  const session = useMemo(() => ({ admin, setAdmin, meta, signOut }), [admin, meta, signOut]);

  let content;
  if (checking) content = <Loading />;
  else if (!admin) {
    content = (
      <Routes>
        <Route path="login" element={<PlatformLogin />} />
        <Route path="*" element={<Navigate to="/platform/login" replace state={{ from: location.pathname }} />} />
      </Routes>
    );
  } else {
    content = (
      <PlatformLayout>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route index element={<Overview />} />
            <Route path="clients" element={<Clients />} />
            <Route path="clients/:businessId" element={<ClientDetail />} />
            <Route path="team" element={isOwner(admin) ? <Team /> : <Navigate to="/platform" replace />} />
            <Route path="activity" element={<Activity />} />
            <Route path="account" element={<Account />} />
            <Route path="login" element={<Navigate to="/platform" replace />} />
            <Route path="*" element={<Navigate to="/platform" replace />} />
          </Routes>
        </Suspense>
      </PlatformLayout>
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <PlatformSessionContext.Provider value={session}>
        {content}
      </PlatformSessionContext.Provider>
    </ThemeProvider>
  );
}
