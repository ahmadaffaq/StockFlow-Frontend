import React, { useState } from 'react';
import { AppBar, Avatar, Box, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Toolbar, Tooltip, Typography, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { NavLink, useLocation } from 'react-router-dom';
import MenuIcon from '@mui/icons-material/Menu';
import SpaceDashboardOutlinedIcon from '@mui/icons-material/SpaceDashboardOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import Brightness4Icon from '@mui/icons-material/Brightness4';
import Brightness7Icon from '@mui/icons-material/Brightness7';
import { useDarkMode } from '../context/DarkModeContext';
import { isOwner, usePlatformSession } from './platformShared';

const WIDTH = 248;
const SIDEBAR_BG = '#111633';

export default function PlatformLayout({ children }) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const { darkMode, setDarkMode } = useDarkMode();
  const { admin, signOut } = usePlatformSession();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const items = [
    { to: '/platform', label: 'Overview', icon: <SpaceDashboardOutlinedIcon />, end: true },
    { to: '/platform/clients', label: 'Clients', icon: <StorefrontOutlinedIcon /> },
    ...(isOwner(admin) ? [{ to: '/platform/team', label: 'Platform team', icon: <GroupsOutlinedIcon /> }] : []),
    { to: '/platform/activity', label: 'Activity log', icon: <HistoryOutlinedIcon /> },
    { to: '/platform/account', label: 'My account', icon: <ManageAccountsOutlinedIcon /> },
  ];
  const isActive = (item) => (item.end ? location.pathname === item.to || location.pathname === `${item.to}/` : location.pathname.startsWith(item.to));

  const sidebar = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: SIDEBAR_BG, color: '#e6e9ff' }}>
      <Box sx={{ px: 2.5, py: 2.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Box component="img" src="/logo192.png" alt="" sx={{ width: 34, height: 34, borderRadius: 1 }} />
        <Box>
          <Typography fontWeight={800} sx={{ lineHeight: 1.1, letterSpacing: '-0.01em' }}>StockFlow</Typography>
          <Typography variant="caption" sx={{ color: '#9aa3d6' }}>Platform console</Typography>
        </Box>
      </Box>
      <Divider sx={{ borderColor: 'rgba(255,255,255,.08)' }} />
      <List sx={{ px: 1.25, py: 1.5, flex: 1 }}>
        {items.map((item) => (
          <ListItemButton
            key={item.to} component={NavLink} to={item.to} end={item.end} onClick={() => setMobileOpen(false)}
            sx={{
              borderRadius: 2, mb: 0.5, color: '#c9cff5', minHeight: 44,
              ...(isActive(item) && { bgcolor: 'rgba(139,156,255,.18)', color: '#ffffff', '& .MuiListItemIcon-root': { color: '#a9b6ff' } }),
              '&:hover': { bgcolor: 'rgba(255,255,255,.06)' },
            }}
          >
            <ListItemIcon sx={{ minWidth: 38, color: '#8f98cc' }}>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label} primaryTypographyProps={{ fontWeight: 600, fontSize: 15 }} />
          </ListItemButton>
        ))}
      </List>
      <Divider sx={{ borderColor: 'rgba(255,255,255,.08)' }} />
      <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Avatar sx={{ bgcolor: '#3949ab', width: 36, height: 36, fontSize: 15 }}>{admin?.username?.[0]?.toUpperCase()}</Avatar>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography fontWeight={700} noWrap sx={{ fontSize: 14 }}>{admin?.username}</Typography>
          <Typography variant="caption" sx={{ color: '#9aa3d6' }}>{admin?.role === 'owner' ? 'Owner' : 'Support'}</Typography>
        </Box>
        <Tooltip title="Sign out">
          <IconButton onClick={signOut} sx={{ color: '#c9cff5' }} aria-label="Sign out"><LogoutOutlinedIcon fontSize="small" /></IconButton>
        </Tooltip>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {isDesktop ? (
        <Drawer variant="permanent" sx={{ width: WIDTH, flexShrink: 0, '& .MuiDrawer-paper': { width: WIDTH, border: 0 } }}>{sidebar}</Drawer>
      ) : (
        <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }} sx={{ '& .MuiDrawer-paper': { width: WIDTH, border: 0 } }}>{sidebar}</Drawer>
      )}
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <AppBar position="sticky" elevation={0} color="inherit" sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Toolbar sx={{ gap: 1 }}>
            {!isDesktop && <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Open menu"><MenuIcon /></IconButton>}
            <Typography fontWeight={700} sx={{ flex: 1 }} noWrap>{!isDesktop ? 'StockFlow console' : ''}</Typography>
            <Tooltip title={darkMode ? 'Light mode' : 'Dark mode'}>
              <IconButton onClick={() => setDarkMode(!darkMode)} aria-label="Toggle dark mode">{darkMode ? <Brightness7Icon /> : <Brightness4Icon />}</IconButton>
            </Tooltip>
          </Toolbar>
        </AppBar>
        <Box component="main" sx={{ flex: 1, p: { xs: 2, sm: 3, lg: 4 }, maxWidth: 1400, width: '100%', mx: 'auto' }}>{children}</Box>
      </Box>
    </Box>
  );
}
