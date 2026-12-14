import React, { useState, useMemo, useCallback } from 'react';
import { Drawer, List, ListItem, ListItemIcon, ListItemText, Toolbar, Collapse, ListItemButton, Box, Typography, Tooltip, IconButton, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useLocation } from 'react-router-dom';
import DashboardIcon from '@mui/icons-material/Dashboard';
import InventoryIcon from '@mui/icons-material/Inventory';
import ReceiptIcon from '@mui/icons-material/Receipt';
import AssessmentIcon from '@mui/icons-material/Assessment';
import ListAltIcon from '@mui/icons-material/ListAlt';
import DescriptionIcon from '@mui/icons-material/Description';
import PersonIcon from '@mui/icons-material/Person';
import AddBoxIcon from '@mui/icons-material/AddBox';
import ExpandLess from '@mui/icons-material/ExpandLess';
import ExpandMore from '@mui/icons-material/ExpandMore';
import CloseIcon from '@mui/icons-material/Close';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { Link } from 'react-router-dom';
import ExitToAppIcon from '@mui/icons-material/ExitToApp';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import MoneyOffIcon from '@mui/icons-material/MoneyOff';
import { hasStaffPermission } from '../utils/staffPermissions';
import { hasFeature } from '../utils/businessProfile';

const drawerWidth = 220;
const closedWidth = 60;

const SellerSidebar = ({ user, handleLogout }) => {
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  // helpers - memoized
  const isActive = useCallback((path) => location.pathname === path, [location.pathname]);
  const startsWith = useCallback((prefix) => location.pathname.startsWith(prefix), [location.pathname]);

  const activeSx = useMemo(() => ({
    '&.Mui-selected': {
      backgroundColor: '#1976d2',
      color: '#fff',
      '& .MuiListItemIcon-root': { color: '#fff' },
    },
    '&.Mui-selected:hover': {
      backgroundColor: '#1976d2',
    },
  }), []);

  const hoverSx = useMemo(() => ({
    '&:hover': {
      backgroundColor: '#1565c0',
    },
  }), []);

  const [openProducts, setOpenProducts] = useState(
    startsWith('/seller/product-list') || startsWith('/seller/product-report')
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileVisible, setMobileVisible] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);

  React.useEffect(() => {
    setOpenProducts(startsWith('/seller/product-list') || startsWith('/seller/product-report'));
  }, [location]);

  // Custom style for icon and text spacing - memoized
  const iconTextStyle = useMemo(() => ({
    minWidth: 32,
  }), []);

  const handleMouseEnter = useCallback(() => {
    if (!isMobile) setSidebarOpen(true);
  }, [isMobile]);

  const handleMouseLeave = useCallback(() => {
    if (!isMobile) setSidebarOpen(false);
  }, [isMobile]);

  const handleDrawerToggle = useCallback(() => {
    if (isMobile) {
      setMobileVisible(v => {
        const next = !v;
        setMobileExpanded(false);
        return next;
      });
    }
  }, [isMobile]);

  const linkProps = useMemo(() => isMobile ? { onClick: handleDrawerToggle } : {}, [isMobile, handleDrawerToggle]);
  const showLabels = useMemo(() => sidebarOpen || (isMobile && mobileVisible), [sidebarOpen, isMobile, mobileVisible]);
  const canReadClients = hasStaffPermission(user, 'customers', 'read');
  // Staff permission AND the module being on in the business's plan.
  const canReadLedger = hasFeature('customerLedger') && hasStaffPermission(user, 'customerLedger', 'read');
  const canReadProducts = hasStaffPermission(user, 'products', 'read');
  const canCreateSales = hasStaffPermission(user, 'sales', 'create');
  const canReadSales = hasStaffPermission(user, 'sales', ['read', 'update']) || hasStaffPermission(user, 'refunds', ['create', 'update']) || hasStaffPermission(user, 'warrantyClaims', ['create', 'update']);
  const canOpenSaleEntry = canCreateSales || hasStaffPermission(user, 'sales', 'update') || hasStaffPermission(user, 'refunds', ['create', 'update']) || hasStaffPermission(user, 'warrantyClaims', ['create', 'update']);
  const canReadRefunds = hasFeature('refunds') && hasStaffPermission(user, 'refunds', 'read');

  React.useEffect(() => {
    const handler = () => {
      if (isMobile) setMobileVisible(v => { setMobileExpanded(false); return !v; });
    };
    window.addEventListener('toggleSidebar', handler);
    return () => window.removeEventListener('toggleSidebar', handler);
  }, [isMobile]);

  const handleLogoutClick = useCallback(() => {
    if (isMobile) handleDrawerToggle();
    try { if (typeof handleLogout === 'function') handleLogout(); } catch (e) {}
  }, [isMobile, handleDrawerToggle]);

  const handleToggleClick = useCallback(() => {
    if (isMobile) {
      if (!mobileVisible) {
        handleDrawerToggle();
      } else {
        setMobileExpanded(e => !e);
      }
    } else {
      setSidebarOpen(s => !s);
    }
  }, [isMobile, mobileVisible, handleDrawerToggle]);

  const handleProductsToggle = useCallback(() => setOpenProducts(p => !p), []);

  return (
    <Box
      sx={{
        display: 'flex',
        position: 'relative',
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <Drawer
        variant={isMobile ? 'temporary' : 'permanent'}
        open={isMobile ? mobileVisible : true}
        onClose={handleDrawerToggle}
        ModalProps={{ keepMounted: true }}
        sx={{
          width: isMobile ? drawerWidth : (sidebarOpen ? drawerWidth : closedWidth),
          flexShrink: 0,
          transition: 'width 0.3s ease',
          [`& .MuiDrawer-paper`]: {
            width: isMobile ? drawerWidth : (sidebarOpen ? drawerWidth : closedWidth),
            boxSizing: 'border-box',
            transition: 'width 0.3s ease',
            overflowX: 'hidden',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            scrollbarWidth: 'thin',
            '&::-webkit-scrollbar': { width: 6 },
            '&::-webkit-scrollbar-thumb': { backgroundColor: 'rgba(128,128,128,0.4)', borderRadius: 3 },
          },
        }}
      >
      <Toolbar />
      <List>
        {/* Menu header: title + close on phones, collapse/expand arrow on desktop */}
        {isMobile ? (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1, mb: 0.5, borderBottom: 1, borderColor: 'divider' }}>
            <Typography variant="subtitle1" fontWeight={700}>Menu</Typography>
            <IconButton onClick={handleDrawerToggle} aria-label="Close menu" size="small" sx={{ bgcolor: 'action.hover' }}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', justifyContent: sidebarOpen ? 'flex-end' : 'center', px: 1, py: 0.75 }}>
            <Tooltip title={sidebarOpen ? 'Collapse menu' : 'Expand menu'} placement="right">
              <IconButton onClick={handleToggleClick} aria-label={sidebarOpen ? 'Collapse menu' : 'Expand menu'} size="small" sx={{ border: 1, borderColor: 'divider', width: 32, height: 32 }}>
                {sidebarOpen ? <ChevronLeftIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          </Box>
        )}

        <Tooltip title={!sidebarOpen ? "Seller Dashboard" : ""} placement="right">
          <ListItem disablePadding>
            <ListItemButton
              component={Link} {...linkProps}
              to="/seller"
              key="SellerDashboard"
              selected={isActive('/seller')}
              sx={{ ...activeSx, ...hoverSx }}
            >
              <ListItemIcon sx={iconTextStyle}><DashboardIcon /></ListItemIcon>
              <ListItemText primary="Seller Dashboard" sx={{ display: showLabels ? 'block' : 'none' }} />
            </ListItemButton>
          </ListItem>
        </Tooltip>
        
        {canReadClients && <Tooltip title={!sidebarOpen ? "Client Detail" : ""} placement="right">
          <ListItem disablePadding>
            <ListItemButton
              component={Link} {...linkProps}
              to="/seller/clients"
              key="ClientDetail"
              selected={isActive('/seller/clients')}
              sx={{ ...activeSx, ...hoverSx }}
            >
              <ListItemIcon sx={iconTextStyle}><PersonIcon /></ListItemIcon>
              <ListItemText primary="Client Detail" sx={{ display: showLabels ? 'block' : 'none' }} />
            </ListItemButton>
          </ListItem>
        </Tooltip>}

        {canReadLedger && <Tooltip title={!sidebarOpen ? "Customer Ledger" : ""} placement="right">
          <ListItem disablePadding>
            <ListItemButton
              component={Link} {...linkProps}
              to="/seller/customer-ledger"
              key="CustomerLedger"
              selected={isActive('/seller/customer-ledger')}
              sx={{ ...activeSx, ...hoverSx }}
            >
              <ListItemIcon sx={iconTextStyle}><AccountBalanceWalletIcon /></ListItemIcon>
              <ListItemText primary="Customer Ledger" sx={{ display: showLabels ? 'block' : 'none' }} />
            </ListItemButton>
          </ListItem>
        </Tooltip>}
        {/* Products Section */}
        {canReadProducts && <Tooltip title={!sidebarOpen ? "Products" : ""} placement="right">
          <ListItem disablePadding>
            <ListItemButton onClick={handleProductsToggle}>
              <ListItemIcon sx={iconTextStyle}><InventoryIcon /></ListItemIcon>
              <ListItemText primary="Products" sx={{ display: showLabels ? 'block' : 'none' }} />
              {sidebarOpen && (openProducts ? <ExpandLess /> : <ExpandMore />)}
            </ListItemButton>
          </ListItem>
        </Tooltip>}
        {canReadProducts && <Collapse in={openProducts} timeout="auto" unmountOnExit>
          <List component="div" disablePadding>
            <ListItem disablePadding>
              <ListItemButton
                component={Link} {...linkProps}
                to="/seller/product-list"
                selected={isActive('/seller/product-list')}
                sx={{
                  ...activeSx,
                  ...hoverSx,
                  pl: sidebarOpen ? 4 : 1.5,
                  justifyContent: sidebarOpen ? 'flex-start' : 'center',
                }}
              >
                <ListItemIcon sx={iconTextStyle}><ListAltIcon /></ListItemIcon>
                <ListItemText primary="Product List" sx={{ display: showLabels ? 'block' : 'none' }} />
              </ListItemButton>
            </ListItem>
            <ListItem disablePadding>
              
            </ListItem>
          </List>
        </Collapse>}
        {canOpenSaleEntry && <Tooltip title={!sidebarOpen ? "Point Of Sale" : ""} placement="right">
          <ListItem disablePadding>
            <ListItemButton
              component={Link} {...linkProps}
              to="/seller/sale-entry"
              key="SaleEntry"
              selected={isActive('/seller/sale-entry')}
              sx={{ ...activeSx, ...hoverSx }}
            >
              <ListItemIcon sx={iconTextStyle}><ReceiptIcon /></ListItemIcon>
              <ListItemText primary="Point Of Sale" sx={{ display: showLabels ? 'block' : 'none' }} />
            </ListItemButton>
          </ListItem>
        </Tooltip>}
        
        {canReadSales && <Tooltip title={!sidebarOpen ? "Sales Report" : ""} placement="right">
          <ListItem disablePadding>
            <ListItemButton
              component={Link} {...linkProps}
              to="/seller/sales-report"
              key="SalesReport"
              selected={isActive('/seller/sales-report')}
              sx={{ ...activeSx, ...hoverSx }}
            >
              <ListItemIcon sx={iconTextStyle}><AssessmentIcon /></ListItemIcon>
              <ListItemText primary="Sales Report" sx={{ display: showLabels ? 'block' : 'none' }} />
            </ListItemButton>
          </ListItem>
        </Tooltip>}

        {canReadRefunds && <Tooltip title={!sidebarOpen ? "Refunds" : ""} placement="right">
          <ListItem disablePadding>
            <ListItemButton component={Link} {...linkProps} to="/seller/refunds" selected={isActive('/seller/refunds')} sx={{ ...activeSx, ...hoverSx }}>
              <ListItemIcon sx={iconTextStyle}><MoneyOffIcon /></ListItemIcon>
              <ListItemText primary="Refunds" sx={{ display: showLabels ? 'block' : 'none' }} />
            </ListItemButton>
          </ListItem>
        </Tooltip>}
        {/* Logout */}
        {typeof handleLogout === 'function' && (
          <Tooltip title={!sidebarOpen ? "Logout" : ""} placement="right">
            <ListItem disablePadding>
              <ListItemButton onClick={handleLogoutClick} sx={{ ...hoverSx }}>
                <ListItemIcon sx={iconTextStyle}><ExitToAppIcon /></ListItemIcon>
                <ListItemText primary="Logout" sx={{ display: showLabels ? 'block' : 'none' }} />
              </ListItemButton>
            </ListItem>
          </Tooltip>
        )}
      </List>
    </Drawer>
    </Box>
  );
};

export default React.memo(SellerSidebar);
