import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Provider, useDispatch, useSelector } from 'react-redux';
import store from './redux/store';
import { CssBaseline, Box, CircularProgress } from '@mui/material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { fetchProducts } from './redux/productsSlice';
import { logoutUser, restoreSession, selectUser, selectIsAdmin, selectIsSeller, selectIsAuthenticated, selectAuthStatus } from './redux/authSlice';
import './App.css';
import { DarkModeProvider, useDarkMode } from './context/DarkModeContext';
import { hasStaffPermission } from './utils/staffPermissions';
import API from './api/api';
import { BUSINESS_PROFILE_EVENT, saveBusinessProfileCache } from './utils/businessProfile';
import FeatureRoute from './components/FeatureRoute';

const HomePage = lazy(() => import('./pages/HomePage'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const SellerDashboard = lazy(() => import('./pages/SellerDashboard'));
const AdminHome = lazy(() => import('./pages/AdminHome'));
const SellerHome = lazy(() => import('./pages/SellerHome'));
const Login = lazy(() => import('./pages/Login'));
const CustomerLedger = lazy(() => import('./pages/CustomerLedger'));
const PlatformApp = lazy(() => import('./platform/PlatformApp'));

function StaffPermissionRoute({ user, module, action = 'read', anyOf = [], children }) {
  const allowed = hasStaffPermission(user, module, action) || anyOf.some(([otherModule, otherAction]) => hasStaffPermission(user, otherModule, otherAction));
  return allowed ? children : <Navigate to="/seller" replace />;
}
const Signup = lazy(() => import('./pages/Signup'));
const PasswordReset = lazy(() => import('./pages/PasswordReset'));
const BusinessProfile = lazy(() => import('./pages/BusinessProfile'));
const BusinessAuditLogs = lazy(() => import('./pages/BusinessAuditLogs'));
const AddProduct = lazy(() => import('./pages/AddProduct'));
const AdminProductList = lazy(() => import('./pages/AdminProductList'));
const AdminProductProfile = lazy(() => import('./pages/AdminProductProfile'));
const AdminPurchaseOrder = lazy(() => import('./pages/AdminPurchaseOrder'));
const AdminPurchaseReport = lazy(() => import('./pages/AdminPurchaseReport'));
const AdminSellerClients = lazy(() => import('./pages/AdminSellerClients'));
const VendorForm = lazy(() => import('./pages/VendorForm'));
const ViewVendors = lazy(() => import('./pages/ViewVendors'));
const AdminSellers = lazy(() => import('./pages/AdminSellers'));
const CreateSeller = lazy(() => import('./pages/CreateSeller'));
const SellerProductList = lazy(() => import('./pages/SellerProductList'));
const SellerSaleEntry = lazy(() => import('./pages/SellerSaleEntry'));
const SellerSalesReport = lazy(() => import('./pages/SellerSalesReport'));
const SellerRefunds = lazy(() => import('./pages/SellerRefunds'));
const SellerClientDetail = lazy(() => import('./pages/SellerClientDetail'));
const AdminSalesReport = lazy(() => import('./pages/AdminSalesReport'));
const AdminRefunds = lazy(() => import('./pages/AdminRefunds'));
const CustomerStatement = lazy(() => import('./pages/CustomerStatement'));
const OutstandingBalances = lazy(() => import('./pages/OutstandingBalances'));
const ChartOfAccounts = lazy(() => import('./pages/ChartOfAccounts'));
const JournalEntries = lazy(() => import('./pages/JournalEntries'));
const FinancialReports = lazy(() => import('./pages/FinancialReports'));

function AppContent() {
  const { darkMode, setDarkMode } = useDarkMode();
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const isAdmin = useSelector(selectIsAdmin);
  const isSeller = useSelector(selectIsSeller);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const authStatus = useSelector(selectAuthStatus);

  const theme = createTheme({
    palette: {
      mode: darkMode ? 'dark' : 'light',
      primary: { main: '#1976d2' },
      background: {
        default: darkMode ? '#121212' : '#fafafa',
        paper: darkMode ? '#1e1e1e' : '#fff',
      },
    },
    typography: {
      fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    },
  });

  const navigate = useNavigate();
  const location = useLocation();
  const handleLogout = () => {
    dispatch(logoutUser());
    navigate('/login');
  };

  useEffect(() => {
    dispatch(restoreSession());
  }, [dispatch]);

  useEffect(() => {
    if (isAuthenticated) dispatch(fetchProducts()).catch(e => console.error('Failed to load products:', e));
  }, [dispatch, isAuthenticated]);

  useEffect(() => {
    const tenantId = user?.tenantId || user?.businessId || user?.organizationId;
    if (!isAuthenticated || !tenantId) return;
    let active = true;
    API.get('/business/profile').then((response) => {
      if (!active) return;
      const profile = response.data?.profile || response.data?.businessProfile || response.data?.business || response.data;
      saveBusinessProfileCache(tenantId, profile);
    }).catch(() => { /* profile settings are optional for the app to run */ });
    return () => { active = false; };
  }, [isAuthenticated, user?.tenantId, user?.businessId, user?.organizationId]);

  // Re-render every screen when the business profile (name, currency) changes,
  // so amounts switch to the new currency without a page reload.
  const [, setProfileVersion] = useState(0);
  useEffect(() => {
    const onProfileChanged = () => setProfileVersion(version => version + 1);
    window.addEventListener(BUSINESS_PROFILE_EVENT, onProfileChanged);
    return () => window.removeEventListener(BUSINESS_PROFILE_EVENT, onProfileChanged);
  }, []);

  // Platform (SaaS owner) console: its own full-screen layout, sign-in and session.
  if (location.pathname === '/platform' || location.pathname.startsWith('/platform/')) {
    return (
      <Suspense fallback={<Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}><CircularProgress aria-label="Loading" /></Box>}>
        <Routes><Route path="/platform/*" element={<PlatformApp />} /></Routes>
      </Suspense>
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* Each page/layout renders its own <Header>; rendering one here too stacked
          two fixed app bars and doubled the admin notification polling. */}
      <Box sx={{ width: '100%', p: { xs: 1, md: 2 } }}>
        <Suspense
          fallback={
            <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '50vh' }}>
              <CircularProgress aria-label="Loading page" />
            </Box>
          }
        >
          {authStatus === 'checking' ? (
            <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '50vh' }}><CircularProgress aria-label="Checking session" /></Box>
          ) : <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<PasswordReset />} />
          <Route path="/reset-password" element={<PasswordReset />} />
          <Route path="/admin/*" element={isAdmin ? <AdminDashboard darkMode={darkMode} setDarkMode={setDarkMode} user={user} handleLogout={handleLogout} /> : <Login /> }>
            <Route index element={<AdminHome />} />
            <Route path="products" element={<AdminProductList />} />
            <Route path="product/:productId" element={<AdminProductProfile />} />
            <Route path="add-product" element={<AddProduct />} />
            <Route path="add-purchase" element={<FeatureRoute feature="purchases" home="/admin"><AdminPurchaseOrder /></FeatureRoute>} />
            <Route path="purchases-report" element={<FeatureRoute feature="purchases" home="/admin"><AdminPurchaseReport /></FeatureRoute>} />
            <Route path="sellers" element={<AdminSellers />} />
            <Route path="seller-clients" element={<AdminSellerClients />} />
            <Route path="seller-clients/:sellerId" element={<SellerClientDetailWrapper />} />
            <Route path="vendors/add" element={<FeatureRoute feature="purchases" home="/admin"><VendorForm /></FeatureRoute>} />
            <Route path="vendors" element={<FeatureRoute feature="purchases" home="/admin"><ViewVendors /></FeatureRoute>} />
            <Route path="create-seller" element={<FeatureRoute feature="staff" home="/admin"><CreateSeller /></FeatureRoute>} />
            <Route path="sales-report" element={<AdminSalesReport />} />
            <Route path="refunds" element={<FeatureRoute feature="refunds" home="/admin"><AdminRefunds /></FeatureRoute>} />
            <Route path="sale-entry" element={<SellerSaleEntry />} />
            
            {/* Customer Ledger Routes */}
            <Route path="customer-ledger" element={<FeatureRoute feature="customerLedger" home="/admin"><CustomerLedger /></FeatureRoute>} />
            <Route path="customer-statement/:customerId" element={<FeatureRoute feature="customerLedger" home="/admin"><CustomerStatement /></FeatureRoute>} />
            <Route path="outstanding-balances" element={<FeatureRoute feature="customerLedger" home="/admin"><OutstandingBalances /></FeatureRoute>} />

            {/* General Ledger Routes */}
            <Route path="general-ledger/accounts" element={<FeatureRoute feature="accounting" home="/admin"><ChartOfAccounts /></FeatureRoute>} />
            <Route path="general-ledger/journal" element={<FeatureRoute feature="accounting" home="/admin"><JournalEntries /></FeatureRoute>} />
            <Route path="general-ledger/reports" element={<FeatureRoute feature="accounting" home="/admin"><FinancialReports /></FeatureRoute>} />
            <Route path="business/profile" element={<BusinessProfile />} />
            <Route path="business/audit-logs" element={<BusinessAuditLogs />} />
            {/* Unknown admin address: back to the overview instead of a blank page. */}
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>
          <Route path="/seller/*" element={isSeller ? <SellerDashboard darkMode={darkMode} setDarkMode={setDarkMode} user={user} handleLogout={handleLogout} /> : <Login /> }>
            <Route index element={<SellerHome />} />
            <Route path="product-list" element={<StaffPermissionRoute user={user} module="products"><SellerProductList /></StaffPermissionRoute>} />
            <Route path="sale-entry" element={<StaffPermissionRoute user={user} module="sales" action="create" anyOf={[["sales", "update"], ["refunds", "create"], ["refunds", "update"], ["warrantyClaims", "create"], ["warrantyClaims", "update"]]}><SellerSaleEntry /></StaffPermissionRoute>} />
            <Route path="sales-report" element={<StaffPermissionRoute user={user} module="sales" action="read" anyOf={[["sales", "update"], ["refunds", "create"], ["refunds", "update"], ["warrantyClaims", "create"], ["warrantyClaims", "update"]]}><SellerSalesReport /></StaffPermissionRoute>} />
            <Route path="clients" element={<StaffPermissionRoute user={user} module="customers"><SellerClientDetail sellerId={user?._id} /></StaffPermissionRoute>} />
            <Route path="customer-ledger" element={<FeatureRoute feature="customerLedger" home="/seller"><StaffPermissionRoute user={user} module="customerLedger"><CustomerLedger /></StaffPermissionRoute></FeatureRoute>} />
            <Route path="customer-statement/:customerId" element={<FeatureRoute feature="customerLedger" home="/seller"><StaffPermissionRoute user={user} module="customerLedger"><CustomerStatement /></StaffPermissionRoute></FeatureRoute>} />
            <Route path="outstanding-balances" element={<FeatureRoute feature="customerLedger" home="/seller"><StaffPermissionRoute user={user} module="customerLedger"><OutstandingBalances /></StaffPermissionRoute></FeatureRoute>} />
            <Route path="refunds" element={<FeatureRoute feature="refunds" home="/seller"><StaffPermissionRoute user={user} module="refunds"><SellerRefunds /></StaffPermissionRoute></FeatureRoute>} />
            <Route path="*" element={<SellerHome />} />
          </Route>
          <Route path="*" element={<Login />} />
          </Routes>}
        </Suspense>
      </Box>
    </ThemeProvider>
  );
}

function SellerClientDetailWrapper() {
  const { sellerId } = useParams();
  return <SellerClientDetail sellerId={sellerId} />;
}

function App() {
  return (
    <Provider store={store}>
      <DarkModeProvider>
        <AppContent />
      </DarkModeProvider>
    </Provider>
  );
}

export default App;
