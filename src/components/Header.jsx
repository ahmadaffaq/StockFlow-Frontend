import React, { useEffect, useState } from 'react';
import API from '../api/api';
import { AppBar, Toolbar, IconButton, Box, Button, Badge, Menu, MenuItem, ListItemText, Typography, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import Brightness4Icon from '@mui/icons-material/Brightness4';
import Brightness7Icon from '@mui/icons-material/Brightness7';
import NotificationsIcon from '@mui/icons-material/Notifications';
import MenuIcon from '@mui/icons-material/Menu';
import { useNavigate } from 'react-router-dom';
import { getNotificationTenantId, notificationSalesChannel, notificationStorageKey } from '../utils/tenantNotifications';

const dedupeNotifications = (items, type) => {
  const seen = new Set();
  return (Array.isArray(items) ? items : []).filter((item) => {
    if (!item || item.id == null || item.id === '') return false;
    const key = `${type}:${String(item.id)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const Header = ({ darkMode = false, setDarkMode = () => {}, user, handleLogout }) => {
  const navigate = useNavigate();
  const theme = useTheme();
  // treat small and tablet screens as mobile to collapse controls
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const tenantId = getNotificationTenantId(user);
  const keys = {
    salesLatest: notificationStorageKey(tenantId, 'sales', 'latest'),
    salesHistory: notificationStorageKey(tenantId, 'sales', 'history'),
    salesLastSeen: notificationStorageKey(tenantId, 'sales', 'lastSeen'),
    salesLastTimestamp: notificationStorageKey(tenantId, 'sales', 'lastTimestamp'),
    salesChanged: notificationStorageKey(tenantId, 'sales', 'changed'),
    warrantyLatest: notificationStorageKey(tenantId, 'warranty', 'latest'),
    warrantyHistory: notificationStorageKey(tenantId, 'warranty', 'history'),
    warrantyLastSeen: notificationStorageKey(tenantId, 'warranty', 'lastSeen'),
    refundLatest: notificationStorageKey(tenantId, 'refunds', 'latest'),
    refundHistory: notificationStorageKey(tenantId, 'refunds', 'history'),
    refundLastSeen: notificationStorageKey(tenantId, 'refunds', 'lastSeen'),
  };

  const [notif, setNotif] = useState(null);
  const [history, setHistory] = useState([]);
  const [lastSeen, setLastSeen] = useState(0);
  const [notificationTenantId, setNotificationTenantId] = useState('');
  const [anchorEl, setAnchorEl] = useState(null);
  const [lastSaleTimestamp, setLastSaleTimestamp] = useState(0);

  // Warranty and refund notification states
  const [warrantyNotif, setWarrantyNotif] = useState(null);
  const [warrantyHistory, setWarrantyHistory] = useState([]);
  const [refundNotif, setRefundNotif] = useState(null);
  const [refundHistory, setRefundHistory] = useState([]);
  const [warrantyLastSeen, setWarrantyLastSeen] = useState(0);
  const [refundLastSeen, setRefundLastSeen] = useState(0);

  useEffect(() => {
    const resetMemory = () => {
      setNotif(null); setHistory([]); setLastSeen(0); setLastSaleTimestamp(0);
      setWarrantyNotif(null); setWarrantyHistory([]); setWarrantyLastSeen(0);
      setRefundNotif(null); setRefundHistory([]); setRefundLastSeen(0); setAnchorEl(null);
    };
    resetMemory();
    if (!user || !tenantId) { setNotificationTenantId(''); return undefined; }
    // Must run before the effect returns its cleanup; the bell and desktop
    // notifications only show once this matches the signed-in tenant.
    setNotificationTenantId(tenantId);
    const readAll = () => {
      try {
        const raw = localStorage.getItem(keys.salesLatest);
        setNotif(raw ? JSON.parse(raw) : null);
      } catch (e) { setNotif(null); }
      try {
        const rawHist = localStorage.getItem(keys.salesHistory);
        const h = rawHist ? JSON.parse(rawHist) : [];
        setHistory(Array.isArray(h) ? h : []);
      } catch (e) { setHistory([]); }
      try {
        setLastSeen(Number(localStorage.getItem(keys.salesLastSeen) || 0));
      } catch (e) { setLastSeen(0); }
      // Read warranty notifications
      try {
        const rawWarranty = localStorage.getItem(keys.warrantyLatest);
        setWarrantyNotif(rawWarranty ? JSON.parse(rawWarranty) : null);
      } catch (e) { setWarrantyNotif(null); }
      try {
        const rawWarrantyHist = localStorage.getItem(keys.warrantyHistory);
        const wh = rawWarrantyHist ? JSON.parse(rawWarrantyHist) : [];
        setWarrantyHistory(Array.isArray(wh) ? wh : []);
      } catch (e) { setWarrantyHistory([]); }
      try {
        setWarrantyLastSeen(Number(localStorage.getItem(keys.warrantyLastSeen) || 0));
      } catch (e) { setWarrantyLastSeen(0); }
      // Read refund notifications
      try {
        const rawRefund = localStorage.getItem(keys.refundLatest);
        setRefundNotif(rawRefund ? JSON.parse(rawRefund) : null);
      } catch (e) { setRefundNotif(null); }
      try {
        const rawRefundHist = localStorage.getItem(keys.refundHistory);
        const rh = rawRefundHist ? JSON.parse(rawRefundHist) : [];
        setRefundHistory(Array.isArray(rh) ? rh : []);
      } catch (e) { setRefundHistory([]); }
      try {
        setRefundLastSeen(Number(localStorage.getItem(keys.refundLastSeen) || 0));
      } catch (e) { setRefundLastSeen(0); }
      try { setLastSaleTimestamp(Number(localStorage.getItem(keys.salesLastTimestamp) || 0)); } catch (e) { setLastSaleTimestamp(0); }
    };

    // Initial load
    readAll();

    // Storage listener for other tabs
    const onStorage = (e) => {
      if (Object.values(keys).includes(e.key)) {
        readAll();
        if (e.key === keys.salesLatest) {
          try { const raw = localStorage.getItem(keys.salesLatest); if (raw) showDesktopNotification(JSON.parse(raw)); } catch (err) {}
        }
        if (e.key === keys.warrantyLatest) {
          try { const raw = localStorage.getItem(keys.warrantyLatest); if (raw) handleWarrantyNotification(JSON.parse(raw)); } catch (err) {}
        }
        if (e.key === keys.refundLatest) {
          try { const raw = localStorage.getItem(keys.refundLatest); if (raw) handleRefundNotification(JSON.parse(raw)); } catch (err) {}
        }
      }
      if (e.key === 'app:theme') {}
    };
    window.addEventListener('storage', onStorage);

    // Custom event listener for in-page updates
    const onChanged = (e) => {
      if (e?.detail?.tenantId && e.detail.tenantId !== tenantId) return;
      try { if (e?.detail?.id) showDesktopNotification({ id: e.detail.id }); } catch (err) {}
      readAll();
    };
    window.addEventListener('sales:changed', onChanged);

    // Warranty claim event listener
    const onWarranty = (e) => {
      if (e?.detail?.tenantId && e.detail.tenantId !== tenantId) return;
      try { if (e?.detail) { readAll(); handleWarrantyNotification(e.detail); } else readAll(); } catch (err) {}
    };
    window.addEventListener('warranty:latest', onWarranty);

    // Refund event listener
    const onRefund = (e) => {
      if (e?.detail?.tenantId && e.detail.tenantId !== tenantId) return;
      try { if (e?.detail) { readAll(); handleRefundNotification(e.detail); } else readAll(); } catch (err) {}
    };
    window.addEventListener('refunds:latest', onRefund);

    // BroadcastChannel for immediate cross-tab messaging
    let ch;
    try {
      if (window.BroadcastChannel) {
        ch = new BroadcastChannel(notificationSalesChannel(tenantId));
        ch.onmessage = (ev) => {
          if (ev?.data?.notif) {
            readAll();
            showDesktopNotification(ev.data.notif);
          }
        };
      }
    } catch (e) {}

    // Also listen for in-page 'sales:latest' for immediate updates within same tab
    const onLatest = (e) => {
      if (e?.detail?.tenantId && e.detail.tenantId !== tenantId) return;
      try { if (e?.detail) { readAll(); showDesktopNotification(e.detail); } else readAll(); } catch (err) {}
    };
    window.addEventListener('sales:latest', onLatest);

    // Listen for cleared notifications (from other tabs or this tab)
    const onCleared = () => { readAll(); };
    window.addEventListener('sales:cleared', onCleared);

    // Polling mechanism for admin users
    let pollingInterval;
    let warrantyPollingInterval;
    let refundPollingInterval;
    if (user && user.role === 'admin') {
      const fetchNewSales = async () => {
        try {
          // Read current timestamp from localStorage to avoid stale closure
          const currentLastTimestamp = Number(localStorage.getItem(keys.salesLastTimestamp) || 0);
          
          const response = await API.get('/sales', {
            params: { limit: 10 }
          });
          
          const sales = response.data;
          
          if (sales && sales.length > 0) {
            // Get the most recent sale
            const latestSale = sales[0];
            const latestSaleTimestamp = new Date(latestSale.createdAt).getTime();
            
            // Check if this is a new sale since last check
            if (latestSaleTimestamp > currentLastTimestamp) {
              const newNotif = {
                id: latestSale._id,
                invoiceNumber: latestSale.invoiceNumber,
                sellerName: latestSale.sellerName,
                cashierName: latestSale.cashierName,
                totalItems: latestSale.totalQuantity,
                netAmount: latestSale.netAmount,
                createdAt: latestSale.createdAt,
                ts: Date.now()
              };
              
              // Update latest notification
              localStorage.setItem(keys.salesLatest, JSON.stringify(newNotif));
              setNotif(newNotif);
              
              // Update history - prevent duplicates by filtering out existing sale ID
              const currentHistory = JSON.parse(localStorage.getItem(keys.salesHistory) || '[]');
              const filteredHistory = currentHistory.filter(item => item.id !== latestSale._id);
              const updatedHistory = [newNotif, ...filteredHistory].slice(0, 50);
              localStorage.setItem(keys.salesHistory, JSON.stringify(updatedHistory));
              setHistory(updatedHistory);
              
              // Update last timestamp
              localStorage.setItem(keys.salesLastTimestamp, String(latestSaleTimestamp));
              setLastSaleTimestamp(latestSaleTimestamp);
              
              // Show desktop notification
              showDesktopNotification(newNotif);
            }
          }
        } catch (e) {
          console.error('Error fetching new sales:', e);
          // Stop polling if 401 error (token expired)
          if (e.response?.status === 401) {
            clearInterval(pollingInterval);
          }
        }
      };
      
      // Poll every 30 seconds
      pollingInterval = setInterval(fetchNewSales, 30000);
      // Initial fetch
      fetchNewSales();
    }

    // Polling for warranty notifications (for admins only)
    if (user && user.role === 'admin') {
      const fetchWarrantyClaims = async () => {
        try {
          const response = await API.get('/sales/warranty/recent', {
            params: { limit: 10 }
          });
          const claims = response.data;
          
          if (claims && claims.length > 0) {
            const latestClaim = claims[0];
            
            if (latestClaim.ts > (warrantyLastSeen || 0)) {
              const newNotif = {
                type: 'warranty',
                id: latestClaim.id,
                saleId: latestClaim.saleId,
                invoiceNumber: latestClaim.invoiceNumber,
                customerName: latestClaim.customerName,
                items: latestClaim.items,
                reason: latestClaim.reason,
                createdAt: latestClaim.createdAt,
                ts: latestClaim.ts
              };
              handleWarrantyNotification(newNotif);
            }
          }
        } catch (e) {
          console.error('Error fetching warranty claims:', e);
          // Stop polling if 401 error (token expired)
          if (e.response?.status === 401) {
            clearInterval(warrantyPollingInterval);
          }
        }
      };
      warrantyPollingInterval = setInterval(fetchWarrantyClaims, 30000);
      fetchWarrantyClaims();
    }

    // Polling for refund notifications (for admins only)
    if (user && user.role === 'admin') {
      const fetchRefunds = async () => {
        try {
          const response = await API.get('/sales/refunds/recent', {
            params: { limit: 10 }
          });
          const refunds = response.data;
          
          if (refunds && refunds.length > 0) {
            const latestRefund = refunds[0];
            
            if (latestRefund.ts > (refundLastSeen || 0)) {
              const newNotif = {
                type: 'refund',
                id: latestRefund.id,
                saleId: latestRefund.saleId,
                invoiceNumber: latestRefund.invoiceNumber,
                customerName: latestRefund.customerName,
                items: latestRefund.items,
                reason: latestRefund.reason,
                createdAt: latestRefund.createdAt,
                ts: latestRefund.ts
              };
              handleRefundNotification(newNotif);
            }
          }
        } catch (e) {
          console.error('Error fetching refunds:', e);
          // Stop polling if 401 error (token expired)
          if (e.response?.status === 401) {
            clearInterval(refundPollingInterval);
          }
        }
      };
      refundPollingInterval = setInterval(fetchRefunds, 30000);
      fetchRefunds();
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('sales:changed', onChanged);
      window.removeEventListener('sales:latest', onLatest);
      window.removeEventListener('sales:cleared', onCleared);
      window.removeEventListener('warranty:latest', onWarranty);
      window.removeEventListener('refunds:latest', onRefund);
      if (ch) ch.close();
      if (pollingInterval) clearInterval(pollingInterval);
      if (warrantyPollingInterval) clearInterval(warrantyPollingInterval);
      if (refundPollingInterval) clearInterval(refundPollingInterval);
    };
  }, [user, tenantId]);

  const uniqueSalesHistory = dedupeNotifications(history, 'sale');
  const uniqueWarrantyHistory = dedupeNotifications(warrantyHistory, 'warranty');
  const uniqueRefundHistory = dedupeNotifications(refundHistory, 'refund');
  const unreadCount = uniqueSalesHistory.filter(h => (h.ts || 0) > (lastSeen || 0)).length;
  const warrantyUnreadCount = uniqueWarrantyHistory.filter(h => (h.ts || 0) > (warrantyLastSeen || 0)).length;
  const refundUnreadCount = uniqueRefundHistory.filter(h => (h.ts || 0) > (refundLastSeen || 0)).length;
  const totalUnreadCount = unreadCount + warrantyUnreadCount + refundUnreadCount;

  const handleWarrantyNotification = (n) => {
    if (!n || !n.id || !tenantId || !user) return;
    try {
      setWarrantyNotif(n);
      const currentHistory = JSON.parse(localStorage.getItem(keys.warrantyHistory) || '[]');
      const filteredHistory = currentHistory.filter(item => item.id !== n.id);
      const updatedHistory = [n, ...filteredHistory].slice(0, 50);
      localStorage.setItem(keys.warrantyHistory, JSON.stringify(updatedHistory));
      setWarrantyHistory(updatedHistory);
      if (Notification && Notification.permission === 'granted' && user && user.role === 'admin') {
        const title = 'Warranty Claim';
        const itemsText = n.items ? ` • Items: ${n.items.length}` : '';
        const body = `Invoice: ${n.invoiceNumber || ''}${itemsText}`;
        const nt = new Notification(title, { body });
        nt.onclick = () => {
          try { window.focus(); } catch (e) {}
          try { window.location.href = `/admin/products?highlight=${encodeURIComponent(n.items[0]?.productId || '')}&type=warranty`; } catch (e) {}
          nt.close();
        };
      }
    } catch (e) { }
  };

  const handleRefundNotification = (n) => {
    if (!n || !n.id || !tenantId || !user) return;
    try {
      setRefundNotif(n);
      const currentHistory = JSON.parse(localStorage.getItem(keys.refundHistory) || '[]');
      const filteredHistory = currentHistory.filter(item => item.id !== n.id);
      const updatedHistory = [n, ...filteredHistory].slice(0, 50);
      localStorage.setItem(keys.refundHistory, JSON.stringify(updatedHistory));
      setRefundHistory(updatedHistory);
      if (Notification && Notification.permission === 'granted' && user && user.role === 'admin') {
        const title = 'Refund Processed';
        const itemsText = n.items ? ` • Items: ${n.items.length}` : '';
        const body = `Invoice: ${n.invoiceNumber || ''}${itemsText}`;
        const nt = new Notification(title, { body });
        nt.onclick = () => {
          try { window.focus(); } catch (e) {}
          try { window.location.href = `/admin/refunds?highlight=${encodeURIComponent(n.saleId || '')}&type=refund`; } catch (e) {}
          nt.close();
        };
      }
    } catch (e) { }
  };

  const handleOpenNotif = (e) => {
    setAnchorEl(e.currentTarget);
  };
  const handleCloseNotif = () => setAnchorEl(null);

  // toggles sidebar on mobile
  const handleSidebarToggle = () => {
    window.dispatchEvent(new Event('toggleSidebar'));
  };

  const markAllSeen = () => {
    if (!tenantId || notificationTenantId !== tenantId) return;
    const timestamp = Date.now();
    try { localStorage.setItem(keys.salesLastSeen, String(timestamp)); setLastSeen(timestamp); } catch (e) {}
    try { localStorage.setItem(keys.warrantyLastSeen, String(timestamp)); setWarrantyLastSeen(timestamp); } catch (e) {}
    try { localStorage.setItem(keys.refundLastSeen, String(timestamp)); setRefundLastSeen(timestamp); } catch (e) {}
  };

  const clearNotifications = () => {
    if (!tenantId || notificationTenantId !== tenantId) return;
    try {
      localStorage.removeItem(keys.salesLatest);
      localStorage.removeItem(keys.salesHistory);
      localStorage.setItem(keys.salesLastSeen, String(Date.now()));
      localStorage.removeItem(keys.warrantyLatest);
      localStorage.removeItem(keys.warrantyHistory);
      localStorage.setItem(keys.warrantyLastSeen, String(Date.now()));
      localStorage.removeItem(keys.refundLatest);
      localStorage.removeItem(keys.refundHistory);
      localStorage.setItem(keys.refundLastSeen, String(Date.now()));
    } catch (e) {}
    setHistory([]);
    setNotif(null);
    setWarrantyHistory([]);
    setWarrantyNotif(null);
    setRefundHistory([]);
    setRefundNotif(null);
    setAnchorEl(null);
    try { window.dispatchEvent(new CustomEvent('sales:cleared', { detail: { tenantId } })); window.dispatchEvent(new CustomEvent('sales:changed', { detail: { tenantId } })); } catch (e) {}
  };

  const handleViewSale = (item) => {
    const target = item || notif;
    if (!target || !target.id) return;
    markAllSeen();
    setAnchorEl(null);
    // navigate to admin sales report with highlight query
    navigate(`/admin/sales-report?highlight=${encodeURIComponent(target.id)}`);
    // Notify report if already open
    try { window.dispatchEvent(new CustomEvent('sales:changed', { detail: { id: target.id, tenantId } })); } catch (e) {}
  };

  const handleViewWarranty = (item) => {
    const target = item || warrantyNotif;
    if (!target || !target.saleId) return;
    markAllSeen();
    setAnchorEl(null);
    // navigate to admin sales report with highlight query for the sale with warranty claim
    navigate(`/admin/sales-report?highlight=${encodeURIComponent(target.saleId)}&type=warranty`);
  };

  const handleViewRefund = (item) => {
    const target = item || refundNotif;
    if (!target || !target.saleId) return;
    markAllSeen();
    setAnchorEl(null);
    // navigate to admin refunds with highlight query
    navigate(`/admin/refunds?highlight=${encodeURIComponent(target.saleId)}&type=refund`);
  };

  const requestNotificationPermission = async () => {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
    } catch (e) {}
  };

  const showDesktopNotification = (n) => {
    if (!n || !(n.id) || !tenantId || notificationTenantId !== tenantId) return;
    try {
      if (Notification && Notification.permission === 'granted' && user && user.role === 'admin') {
        const title = 'New Sale Recorded';
        const by = n.cashierName || n.sellerName || 'Seller';
        const itemsText = n.totalItems ? ` • Items: ${n.totalItems}` : '';
        const body = `By ${by} • Inv: ${n.invoiceNumber || ''}${itemsText}`;
        const nt = new Notification(title, { body });
        nt.onclick = () => {
          try { window.focus(); } catch (e) {}
          try { window.location.href = `/admin/sales-report?highlight=${encodeURIComponent(n.id)}`; } catch (e) {}
          nt.close();
        };
      }
    } catch (e) { }
  };

  return (
    <AppBar position="fixed" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}>
      <Toolbar>
        <Box sx={{ flexGrow: 1, display: 'flex', alignItems: 'center' }}>
          {isMobile && (
            <IconButton color="inherit" onClick={handleSidebarToggle} sx={{ mr: 1 }}>
              <MenuIcon />
            </IconButton>
          )}
          <Button onClick={() => navigate('/')} sx={{ p: 0, minWidth: 0 }}>
            <img
              src={`/logo192.png`}
              alt="Logo"
              style={{ height: isMobile ? 32 : 40, marginRight: 10 }}
              onError={(e) => { e.target.onerror = null; e.target.src = '/logo192.png'; }}
            />
          </Button>
        </Box>

        {/* Notification bell for admin */}
        {user && user.role === 'admin' && notificationTenantId === tenantId && tenantId && (
          <>
            <IconButton color="inherit" onClick={(e) => { handleOpenNotif(e); requestNotificationPermission(); }}>
              <Badge color="error" badgeContent={totalUnreadCount > 0 ? totalUnreadCount : 0} showZero={false} overlap="circular">
                <NotificationsIcon />
              </Badge>
            </IconButton>
            <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => { handleCloseNotif(); markAllSeen(); }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1 }}>
                <ListItemText primary="Notifications" />
                <Box>
                  <Button size="small" onClick={(e) => { e.stopPropagation(); markAllSeen(); }} sx={{ mr: 1 }}>Mark all read</Button>
                  <Button size="small" color="error" onClick={(e) => { e.stopPropagation(); clearNotifications(); }}>Clear</Button>
                </Box>
              </Box>
              {uniqueSalesHistory.length === 0 && uniqueWarrantyHistory.length === 0 && uniqueRefundHistory.length === 0 && <MenuItem disabled><ListItemText primary="No notifications" /></MenuItem>}
              {(() => {
                const allNotifications = [
                  ...uniqueWarrantyHistory.map(item => ({ ...item, type: 'warranty', lastSeen: warrantyLastSeen })),
                  ...uniqueRefundHistory.map(item => ({ ...item, type: 'refund', lastSeen: refundLastSeen })),
                  ...uniqueSalesHistory.map(item => ({ ...item, type: 'sale', lastSeen }))
                ].filter((item, index, all) => all.findIndex(candidate => candidate.type === item.type && String(candidate.id) === String(item.id)) === index)
                  .sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 10);
                return allNotifications.map((item) => {
                  if (item.type === 'warranty') {
                    const itemsText = (item.items || []).map(it => `${it.productName || it.productId}: ${it.quantity}`).join(', ');
                    return (
                      <MenuItem key={`warranty:${String(item.id)}`} onClick={() => handleViewWarranty(item)} sx={{ backgroundColor: (item.ts || 0) > (item.lastSeen || 0) ? 'rgba(255,193,7,0.12)' : 'inherit' }}>
                        <ListItemText primary={`Warranty Claim • Invoice: ${item.invoiceNumber || ''}`} secondary={`Items: ${itemsText || 'None'} • ${new Date(item.createdAt).toLocaleString()}`} />
                      </MenuItem>
                    );
                  } else if (item.type === 'refund') {
                    const itemsText = (item.items || []).map(it => `${it.productName || it.productId}: ${it.quantity}`).join(', ');
                    return (
                      <MenuItem key={`refund:${String(item.id)}`} onClick={() => handleViewRefund(item)} sx={{ backgroundColor: (item.ts || 0) > (item.lastSeen || 0) ? 'rgba(244,67,54,0.12)' : 'inherit' }}>
                        <ListItemText primary={`Refund Processed • Invoice: ${item.invoiceNumber || ''}`} secondary={`Items: ${itemsText || 'None'} • ${new Date(item.createdAt).toLocaleString()}`} />
                      </MenuItem>
                    );
                  } else {
                    return (
                      <MenuItem key={`sale:${String(item.id)}`} onClick={() => handleViewSale(item)} sx={{ backgroundColor: (item.ts || 0) > (item.lastSeen || 0) ? 'rgba(255,235,59,0.12)' : 'inherit' }}>
                        <ListItemText primary={`Sale • Invoice: ${item.invoiceNumber || ''}`} secondary={`By ${item.cashierName || item.sellerName || 'Unknown'} • Items: ${item.totalItems || 0} • ${new Date(item.createdAt).toLocaleString()}`} />
                      </MenuItem>
                    );
                  }
                });
              })()}
            </Menu>
          </>
        )}

        <IconButton
          color="inherit"
          onClick={() => setDarkMode(!darkMode)}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          title={darkMode ? 'Light mode' : 'Dark mode'}
        >
          {darkMode ? <Brightness7Icon /> : <Brightness4Icon />}
        </IconButton>
      </Toolbar>
    </AppBar>
  );
};

export default Header;
