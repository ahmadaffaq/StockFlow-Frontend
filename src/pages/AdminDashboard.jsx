import React from 'react';
import { Box, Toolbar } from '@mui/material';
import Header from '../components/Header';
import AdminSidebar from '../components/AdminSidebar';
import { Outlet } from 'react-router-dom';
import SubscriptionBanner from '../components/SubscriptionBanner';

const AdminDashboard = ({ darkMode, setDarkMode, user, handleLogout }) => {
  return (
    <Box sx={{ display: 'flex' }}>
      <Header darkMode={darkMode} setDarkMode={setDarkMode} user={user} handleLogout={handleLogout} />
      <AdminSidebar user={user} handleLogout={handleLogout} />
      {/* minWidth: 0 keeps wide tables scrolling inside their own container
          instead of stretching the whole page sideways. */}
      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 1.5, sm: 3 } }}>
        <Toolbar />
        <SubscriptionBanner />
        <Outlet />
      </Box>
    </Box>
  );
};

export default AdminDashboard;
