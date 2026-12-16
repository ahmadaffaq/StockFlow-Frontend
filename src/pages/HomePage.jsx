import React, { useEffect, useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, AppBar, Avatar, Box, Button, Chip, Container, Divider, Drawer, Grid,
  IconButton, List, ListItemButton, ListItemText, Paper, Stack, Toolbar, Tooltip, Typography, useScrollTrigger,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { keyframes } from '@mui/system';
import { Link as RouterLink } from 'react-router-dom';
import MenuIcon from '@mui/icons-material/Menu';
import CloseIcon from '@mui/icons-material/Close';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import PointOfSaleOutlinedIcon from '@mui/icons-material/PointOfSaleOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import CalculateOutlinedIcon from '@mui/icons-material/CalculateOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import AssignmentReturnOutlinedIcon from '@mui/icons-material/AssignmentReturnOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import WarehouseOutlinedIcon from '@mui/icons-material/WarehouseOutlined';
import ElectricalServicesOutlinedIcon from '@mui/icons-material/ElectricalServicesOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import { useDarkMode } from '../context/DarkModeContext';
import { StockFlowMark } from '../components/StockFlowLoader';

// Public landing page: explains StockFlow to a business owner deciding whether
// to sign up. Every claim here matches what the product actually does.

const NAV = [
  { id: 'features', label: 'Features' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'who-its-for', label: 'Who it’s for' },
  { id: 'faq', label: 'FAQ' },
];

const FEATURES = [
  { icon: <Inventory2OutlinedIcon />, title: 'Inventory & stock', text: 'Track stock in cartons and loose pieces, cost and selling prices, warranty and barcodes. Low-stock alerts tell you what to reorder.' },
  { icon: <PointOfSaleOutlinedIcon />, title: 'Point of sale', text: 'Search or scan products, apply discounts, take cash, partial or credit payments, then print or email the invoice in seconds.' },
  { icon: <AccountBalanceWalletOutlinedIcon />, title: 'Customer ledger', text: 'See who owes you, for how long and how much is overdue. Receive payments and share clear customer statements.' },
  { icon: <LocalShippingOutlinedIcon />, title: 'Purchases & vendors', text: 'Create purchase orders, receive stock, and see what you have paid and still owe every supplier.' },
  { icon: <CalculateOutlinedIcon />, title: 'Built-in accounting', text: 'Every sale, payment and purchase posts to the books automatically: journal, trial balance, profit & loss and balance sheet.' },
  { icon: <GroupsOutlinedIcon />, title: 'Staff & permissions', text: 'Give each staff member their own login and choose exactly what they can see and do. Track each person’s sales.' },
  { icon: <AssignmentReturnOutlinedIcon />, title: 'Refunds & warranty', text: 'Handle returns as cash or customer credit with stock put back, and keep track of warranty claims.' },
  { icon: <PictureAsPdfOutlinedIcon />, title: 'Reports & PDFs', text: 'Dashboards for today and this month, profit, top customers and staff, plus one-click PDF and CSV reports.' },
  { icon: <PublicOutlinedIcon />, title: 'Your business, your currency', text: 'Choose your currency at sign-up. Your name, address and logo appear on invoices and reports.' },
];

const STEPS = [
  { title: 'Create your account', text: 'Sign up with your business name and currency. It takes about a minute.' },
  { title: 'Add products and staff', text: 'Add products one by one or import them from Excel, then invite your team.' },
  { title: 'Sell and stay in control', text: 'Ring up sales, collect payments and watch stock, dues and profit update live.' },
];

const AUDIENCE = [
  { icon: <StorefrontOutlinedIcon />, title: 'Retail shops', text: 'Fast counter sales, receipts and daily takings.' },
  { icon: <WarehouseOutlinedIcon />, title: 'Wholesalers & distributors', text: 'Carton stock, credit customers and supplier orders.' },
  { icon: <ElectricalServicesOutlinedIcon />, title: 'Electrical, hardware & more', text: 'Warranty tracking and many products with barcodes.' },
];

const SECURITY = [
  { icon: <LockOutlinedIcon />, title: 'Secure sign-in', text: 'Encrypted connection and secure, HttpOnly session cookies.' },
  { icon: <ShieldOutlinedIcon />, title: 'Your data stays yours', text: 'Each business’s data is kept separate from every other business.' },
  { icon: <AdminPanelSettingsOutlinedIcon />, title: 'Role-based access', text: 'Owners see everything; staff see only what you allow.' },
  { icon: <HistoryOutlinedIcon />, title: 'Audit history', text: 'See who changed what, and when, across your business.' },
];

const FAQS = [
  { q: 'How do I get started?', a: 'Click “Start free”, enter your business name, currency and your login details. You can start adding products and making sales straight away.' },
  { q: 'Do I need a credit card to try it?', a: 'No. Your account starts on a free trial plan, with no card required.' },
  { q: 'Can my staff use it?', a: 'Yes. Create a login for each staff member and choose what they can do, such as making sales, viewing customers or handling refunds. Each person’s sales are tracked.' },
  { q: 'Which currencies are supported?', a: 'You choose your currency when you sign up (for example PKR, USD, AED, SAR, GBP or EUR). Prices, invoices and reports all use it, and you can change it later in your business profile.' },
  { q: 'Does it work on a phone or tablet?', a: 'Yes. StockFlow runs in the browser on computers, tablets and phones, with nothing to install.' },
  { q: 'Can I get my data out?', a: 'Yes. Reports, statements and lists can be downloaded as PDF or CSV, and products can be imported from Excel.' },
];

const float = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
`;

// ---- Small building blocks ----

function SectionTitle({ eyebrow, title, subtitle }) {
  return (
    <Box sx={{ textAlign: 'center', maxWidth: 720, mx: 'auto', mb: { xs: 4, md: 6 } }}>
      <Typography variant="overline" sx={{ color: 'primary.main', fontWeight: 800, letterSpacing: '.12em' }}>{eyebrow}</Typography>
      <Typography component="h2" sx={{ fontWeight: 800, fontSize: { xs: '1.75rem', md: '2.4rem' }, lineHeight: 1.2, mt: 0.5 }}>{title}</Typography>
      {subtitle && <Typography color="text.secondary" sx={{ mt: 1.5, fontSize: { xs: '1rem', md: '1.1rem' } }}>{subtitle}</Typography>}
    </Box>
  );
}

function IconTile({ icon, color = 'primary' }) {
  const theme = useTheme();
  const main = theme.palette[color].main;
  return (
    <Box sx={{ width: 48, height: 48, borderRadius: 2.5, display: 'grid', placeItems: 'center', color: main, bgcolor: alpha(main, 0.12), flexShrink: 0 }}>
      {icon}
    </Box>
  );
}

// A product preview drawn with real UI pieces (not a screenshot), so it
// always matches the theme and stays sharp on every screen.
function DashboardPreview() {
  const theme = useTheme();
  const bars = [38, 52, 44, 66, 58, 80, 92];
  const card = { p: 1.5, borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' };
  return (
    <Box sx={{ position: 'relative', animation: `${float} 6s ease-in-out infinite`, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>
      <Paper elevation={0} sx={{ borderRadius: 4, overflow: 'hidden', border: 1, borderColor: 'divider', boxShadow: `0 30px 80px ${alpha(theme.palette.primary.main, 0.25)}` }}>
        <Box sx={{ px: 2, py: 1.25, display: 'flex', alignItems: 'center', gap: 1, bgcolor: 'primary.main', color: '#fff' }}>
          <StockFlowMark size={22} animated={false} />
          <Typography sx={{ fontWeight: 700, fontSize: '0.85rem' }}>Overview</Typography>
          <Box sx={{ ml: 'auto', display: 'flex', gap: 0.5 }}>
            {[0, 1, 2].map((dot) => <Box key={dot} sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: alpha('#fff', 0.6) }} />)}
          </Box>
        </Box>
        <Box sx={{ p: 2, bgcolor: theme.palette.mode === 'dark' ? '#161b22' : '#f5f8fc', display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
            {[
              ['Today’s sales', '48,250', '+12%', 'success.main'],
              ['Customers owe', '126,400', '18 overdue', 'error.main'],
              ['Gross profit', '312,900', '27% margin', 'success.main'],
            ].map(([label, value, hint, color]) => (
              <Box key={label} sx={card}>
                <Typography sx={{ fontSize: '0.65rem', color: 'text.secondary' }}>{label}</Typography>
                <Typography sx={{ fontWeight: 800, fontSize: { xs: '0.85rem', sm: '1rem' } }}>{value}</Typography>
                <Typography sx={{ fontSize: '0.6rem', color, fontWeight: 700 }}>{hint}</Typography>
              </Box>
            ))}
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1.6fr 1fr' }, gap: 1.5 }}>
            <Box sx={card}>
              <Typography sx={{ fontSize: '0.7rem', fontWeight: 700, mb: 1 }}>Sales, last 7 days</Typography>
              <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: 92 }}>
                {bars.map((height, index) => (
                  <Box key={index} sx={{ flex: 1, height: `${height}%`, borderRadius: '4px 4px 1px 1px', bgcolor: index === bars.length - 1 ? 'primary.main' : alpha(theme.palette.primary.main, 0.35) }} />
                ))}
              </Box>
            </Box>
            <Box sx={{ ...card, display: { xs: 'none', sm: 'block' } }}>
              <Typography sx={{ fontSize: '0.7rem', fontWeight: 700, mb: 1 }}>Low stock</Typography>
              {[['LED Bulb 12W', '8 pcs'], ['Ceiling Fan', 'Out'], ['Switch 2-way', '14 pcs']].map(([name, qty]) => (
                <Box key={name} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.4 }}>
                  <Typography sx={{ fontSize: '0.65rem' }}>{name}</Typography>
                  <Typography sx={{ fontSize: '0.65rem', fontWeight: 700, color: qty === 'Out' ? 'error.main' : 'warning.main' }}>{qty}</Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </Paper>
      {/* Floating detail cards */}
      <Paper elevation={6} sx={{ position: 'absolute', left: { xs: -6, md: -28 }, bottom: { xs: -22, md: -26 }, px: 1.5, py: 1, borderRadius: 2.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <CheckCircleIcon color="success" fontSize="small" />
        <Box>
          <Typography sx={{ fontSize: '0.7rem', fontWeight: 800 }}>Invoice #A1043 paid</Typography>
          <Typography sx={{ fontSize: '0.62rem', color: 'text.secondary' }}>Stock and ledger updated</Typography>
        </Box>
      </Paper>
      <Paper elevation={6} sx={{ position: 'absolute', right: { xs: -6, md: -24 }, top: { xs: -22, md: -28 }, px: 1.5, py: 1, borderRadius: 2.5, display: { xs: 'none', sm: 'block' } }}>
        <Typography sx={{ fontSize: '0.62rem', color: 'text.secondary' }}>Receivables aging</Typography>
        <Box sx={{ display: 'flex', height: 6, width: 120, borderRadius: 3, overflow: 'hidden', mt: 0.5 }}>
          {[['success.main', 45], ['info.main', 25], ['warning.main', 20], ['error.main', 10]].map(([color, width]) => <Box key={color} sx={{ width: `${width}%`, bgcolor: color }} />)}
        </Box>
      </Paper>
    </Box>
  );
}

// ---- Page ----

const HomePage = () => {
  const theme = useTheme();
  const { darkMode, setDarkMode } = useDarkMode();
  const [menuOpen, setMenuOpen] = useState(false);
  const scrolled = useScrollTrigger({ disableHysteresis: true, threshold: 8 });
  const dark = theme.palette.mode === 'dark';

  useEffect(() => {
    const previous = document.title;
    document.title = 'StockFlow — Inventory, Sales & Accounting Software';
    return () => { document.title = previous; };
  }, []);

  const goTo = (id) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const sectionSx = { py: { xs: 8, md: 12 } };
  const softBg = dark ? alpha(theme.palette.primary.main, 0.06) : '#f5f8fc';

  return (
    // The app shell adds padding around every page; the landing page runs edge to edge.
    <Box sx={{ mx: { xs: -1, md: -2 }, mt: { xs: -1, md: -2 }, bgcolor: 'background.default', overflowX: 'hidden' }}>
      {/* ---------- Top bar ---------- */}
      <AppBar
        position="fixed"
        elevation={scrolled ? 3 : 0}
        sx={{
          bgcolor: scrolled ? alpha(theme.palette.background.paper, 0.92) : 'transparent',
          backdropFilter: scrolled ? 'blur(10px)' : 'none',
          color: 'text.primary',
          borderBottom: scrolled ? 1 : 0,
          borderColor: 'divider',
          transition: 'background-color .2s, box-shadow .2s',
        }}
      >
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, lg: 6 } }}>
          <Toolbar disableGutters sx={{ gap: 1, minHeight: { xs: 64, md: 72 } }}>
            <Box component={RouterLink} to="/" sx={{ display: 'flex', alignItems: 'center', gap: 1, textDecoration: 'none', color: 'inherit', mr: 2 }}>
              <StockFlowMark size={34} animated={false} />
              <Typography sx={{ fontWeight: 800, fontSize: '1.2rem', letterSpacing: '.01em' }}>
                Stock<Box component="span" sx={{ color: 'primary.main' }}>Flow</Box>
              </Typography>
            </Box>
            <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 0.5 }}>
              {NAV.map((item) => (
                <Button key={item.id} color="inherit" onClick={() => goTo(item.id)} sx={{ textTransform: 'none', fontWeight: 600, color: 'text.secondary', '&:hover': { color: 'text.primary' } }}>
                  {item.label}
                </Button>
              ))}
            </Box>
            <Box sx={{ flex: 1 }} />
            <Tooltip title={darkMode ? 'Light mode' : 'Dark mode'}>
              <IconButton onClick={() => setDarkMode(!darkMode)} aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
                {darkMode ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
              </IconButton>
            </Tooltip>
            <Button component={RouterLink} to="/login" color="inherit" sx={{ display: { xs: 'none', sm: 'inline-flex' }, textTransform: 'none', fontWeight: 700 }}>Sign in</Button>
            <Button component={RouterLink} to="/signup" variant="contained" disableElevation sx={{ display: { xs: 'none', sm: 'inline-flex' }, textTransform: 'none', fontWeight: 700, borderRadius: 2.5, px: 2.5 }}>Start free</Button>
            <IconButton sx={{ display: { md: 'none' } }} onClick={() => setMenuOpen(true)} aria-label="Open menu"><MenuIcon /></IconButton>
          </Toolbar>
        </Container>
      </AppBar>

      <Drawer anchor="right" open={menuOpen} onClose={() => setMenuOpen(false)} PaperProps={{ sx: { width: 280 } }}>
        <Box sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography sx={{ fontWeight: 800 }}>Menu</Typography>
          <IconButton onClick={() => setMenuOpen(false)} aria-label="Close menu"><CloseIcon /></IconButton>
        </Box>
        <Divider />
        <List>
          {NAV.map((item) => (
            <ListItemButton key={item.id} onClick={() => goTo(item.id)}><ListItemText primary={item.label} /></ListItemButton>
          ))}
        </List>
        <Box sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Button component={RouterLink} to="/signup" variant="contained" size="large" sx={{ textTransform: 'none', fontWeight: 700 }}>Start free</Button>
          <Button component={RouterLink} to="/login" variant="outlined" size="large" sx={{ textTransform: 'none', fontWeight: 700 }}>Sign in</Button>
        </Box>
      </Drawer>

      {/* ---------- Hero ---------- */}
      <Box
        sx={{
          pt: { xs: 14, md: 18 }, pb: { xs: 10, md: 14 }, position: 'relative',
          background: dark
            ? `radial-gradient(900px 500px at 85% 10%, ${alpha(theme.palette.primary.main, 0.22)}, transparent 60%), radial-gradient(700px 400px at 0% 100%, ${alpha('#7c4dff', 0.14)}, transparent 60%)`
            : `radial-gradient(900px 500px at 85% 10%, ${alpha(theme.palette.primary.main, 0.16)}, transparent 60%), radial-gradient(700px 400px at 0% 100%, ${alpha('#7c4dff', 0.10)}, transparent 60%), linear-gradient(180deg, #f7faff 0%, #ffffff 100%)`,
        }}
      >
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, lg: 6 } }}>
          <Grid container spacing={{ xs: 8, md: 6 }} alignItems="center">
            <Grid item xs={12} md={6}>
              <Chip
                label="Inventory · Sales · Accounting"
                sx={{ mb: 2.5, fontWeight: 700, color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.1), border: 1, borderColor: alpha(theme.palette.primary.main, 0.25) }}
              />
              <Typography component="h1" sx={{ fontWeight: 900, fontSize: { xs: '2.3rem', sm: '3rem', md: '3.6rem' }, lineHeight: 1.08, letterSpacing: '-.02em' }}>
                Run your whole shop from{' '}
                <Box component="span" sx={{ background: 'linear-gradient(90deg, #1976d2, #7c4dff)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
                  one simple dashboard
                </Box>
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 2.5, fontSize: { xs: '1.05rem', md: '1.2rem' }, maxWidth: 560, lineHeight: 1.6 }}>
                StockFlow keeps your stock, sales, customer dues, supplier payments and accounts in one place, so you always know what you have, what you’re owed and what you’ve earned.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 4 }}>
                <Button component={RouterLink} to="/signup" variant="contained" size="large" endIcon={<ArrowForwardIcon />} sx={{ textTransform: 'none', fontWeight: 800, fontSize: '1.05rem', px: 3.5, py: 1.4, borderRadius: 3, boxShadow: `0 10px 24px ${alpha(theme.palette.primary.main, 0.35)}` }}>
                  Start your free trial
                </Button>
                <Button onClick={() => goTo('features')} variant="outlined" size="large" sx={{ textTransform: 'none', fontWeight: 700, fontSize: '1.05rem', px: 3, py: 1.4, borderRadius: 3 }}>
                  See what it does
                </Button>
              </Stack>
              <Stack direction="row" spacing={2.5} sx={{ mt: 3, flexWrap: 'wrap', rowGap: 1 }}>
                {['Free trial', 'No credit card', 'Works on any device'].map((text) => (
                  <Box key={text} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <CheckCircleIcon sx={{ fontSize: 18, color: 'success.main' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.secondary' }}>{text}</Typography>
                  </Box>
                ))}
              </Stack>
            </Grid>
            <Grid item xs={12} md={6}>
              <Box sx={{ px: { xs: 1, md: 0 } }}><DashboardPreview /></Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* ---------- What you can do ---------- */}
      <Box sx={{ borderTop: 1, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, lg: 6 } }}>
          <Grid container>
            {[
              ['Sell', 'at the counter, on credit or in parts'],
              ['Track', 'stock in cartons and pieces'],
              ['Collect', 'what customers owe you'],
              ['Know', 'your profit every day'],
            ].map(([verb, text], index) => (
              <Grid item xs={6} md={3} key={verb} sx={{ py: 3, px: 2, textAlign: 'center', borderLeft: { md: index ? 1 : 0 }, borderColor: 'divider' }}>
                <Typography sx={{ fontWeight: 900, fontSize: { xs: '1.3rem', md: '1.6rem' }, color: 'primary.main' }}>{verb}</Typography>
                <Typography variant="body2" color="text.secondary">{text}</Typography>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* ---------- Features ---------- */}
      <Box id="features" sx={{ ...sectionSx, scrollMarginTop: 72 }}>
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, lg: 6 } }}>
          <SectionTitle eyebrow="Features" title="Everything your business needs, already connected" subtitle="A sale updates your stock, the customer’s balance and your accounts at the same time. No spreadsheets, no double entry." />
          <Grid container spacing={3}>
            {FEATURES.map((feature) => (
              <Grid item xs={12} sm={6} md={4} key={feature.title}>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 3, height: '100%', borderRadius: 3, transition: 'transform .2s, box-shadow .2s, border-color .2s',
                    '&:hover': { transform: 'translateY(-4px)', boxShadow: `0 16px 40px ${alpha(theme.palette.primary.main, 0.14)}`, borderColor: alpha(theme.palette.primary.main, 0.4) },
                  }}
                >
                  <IconTile icon={feature.icon} />
                  <Typography sx={{ fontWeight: 800, fontSize: '1.1rem', mt: 2 }}>{feature.title}</Typography>
                  <Typography color="text.secondary" sx={{ mt: 1, lineHeight: 1.6 }}>{feature.text}</Typography>
                </Paper>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* ---------- How it works ---------- */}
      <Box id="how-it-works" sx={{ ...sectionSx, bgcolor: softBg, scrollMarginTop: 72 }}>
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, lg: 6 } }}>
          <SectionTitle eyebrow="How it works" title="Up and running in three steps" subtitle="No installation and no training course. If you can use a phone, you can use StockFlow." />
          <Grid container spacing={3}>
            {STEPS.map((step, index) => (
              <Grid item xs={12} md={4} key={step.title}>
                <Paper variant="outlined" sx={{ p: 3.5, height: '100%', borderRadius: 3, position: 'relative', overflow: 'hidden' }}>
                  <Typography sx={{ position: 'absolute', right: 16, top: -8, fontSize: '5.5rem', fontWeight: 900, color: alpha(theme.palette.primary.main, dark ? 0.12 : 0.08), lineHeight: 1 }}>{index + 1}</Typography>
                  <Avatar sx={{ bgcolor: 'primary.main', fontWeight: 800, width: 40, height: 40 }}>{index + 1}</Avatar>
                  <Typography sx={{ fontWeight: 800, fontSize: '1.15rem', mt: 2 }}>{step.title}</Typography>
                  <Typography color="text.secondary" sx={{ mt: 1, lineHeight: 1.6 }}>{step.text}</Typography>
                </Paper>
              </Grid>
            ))}
          </Grid>
          <Box sx={{ textAlign: 'center', mt: 5 }}>
            <Button component={RouterLink} to="/signup" variant="contained" size="large" endIcon={<ArrowForwardIcon />} sx={{ textTransform: 'none', fontWeight: 800, px: 3.5, py: 1.3, borderRadius: 3 }}>
              Create your free account
            </Button>
          </Box>
        </Container>
      </Box>

      {/* ---------- Who it's for ---------- */}
      <Box id="who-its-for" sx={{ ...sectionSx, scrollMarginTop: 72 }}>
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, lg: 6 } }}>
          <SectionTitle eyebrow="Who it’s for" title="Made for businesses that buy, stock and sell" />
          <Grid container spacing={3}>
            {AUDIENCE.map((item) => (
              <Grid item xs={12} md={4} key={item.title}>
                <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', p: 1 }}>
                  <IconTile icon={item.icon} color="secondary" />
                  <Box>
                    <Typography sx={{ fontWeight: 800, fontSize: '1.1rem' }}>{item.title}</Typography>
                    <Typography color="text.secondary" sx={{ mt: 0.5 }}>{item.text}</Typography>
                  </Box>
                </Box>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* ---------- Security ---------- */}
      <Box sx={{ ...sectionSx, bgcolor: softBg }}>
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, lg: 6 } }}>
          <Grid container spacing={{ xs: 4, md: 8 }} alignItems="center">
            <Grid item xs={12} md={5}>
              <Typography variant="overline" sx={{ color: 'primary.main', fontWeight: 800, letterSpacing: '.12em' }}>Security</Typography>
              <Typography component="h2" sx={{ fontWeight: 800, fontSize: { xs: '1.75rem', md: '2.4rem' }, lineHeight: 1.2, mt: 0.5 }}>
                Your numbers are safe with us
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 2, fontSize: '1.05rem', lineHeight: 1.6 }}>
                Business data is sensitive. StockFlow is built so that only the right people in your business can see it, and every change leaves a trace.
              </Typography>
            </Grid>
            <Grid item xs={12} md={7}>
              <Grid container spacing={2}>
                {SECURITY.map((item) => (
                  <Grid item xs={12} sm={6} key={item.title}>
                    <Paper variant="outlined" sx={{ p: 2.5, height: '100%', borderRadius: 3 }}>
                      <IconTile icon={item.icon} color="success" />
                      <Typography sx={{ fontWeight: 800, mt: 1.5 }}>{item.title}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.6 }}>{item.text}</Typography>
                    </Paper>
                  </Grid>
                ))}
              </Grid>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* ---------- FAQ ---------- */}
      <Box id="faq" sx={{ ...sectionSx, scrollMarginTop: 72 }}>
        <Container maxWidth="md">
          <SectionTitle eyebrow="FAQ" title="Questions, answered" />
          {FAQS.map((item, index) => (
            <Accordion key={item.q} disableGutters elevation={0} defaultExpanded={index === 0} sx={{ border: 1, borderColor: 'divider', borderRadius: '12px !important', mb: 1.5, '&:before': { display: 'none' }, overflow: 'hidden' }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 2.5 }}>
                <Typography sx={{ fontWeight: 700 }}>{item.q}</Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: 2.5, pt: 0 }}>
                <Typography color="text.secondary" sx={{ lineHeight: 1.7 }}>{item.a}</Typography>
              </AccordionDetails>
            </Accordion>
          ))}
        </Container>
      </Box>

      {/* ---------- Final call to action ---------- */}
      <Box sx={{ pb: { xs: 8, md: 12 } }}>
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, lg: 6 } }}>
          <Box
            sx={{
              borderRadius: 5, px: { xs: 3, md: 8 }, py: { xs: 6, md: 8 }, textAlign: 'center', color: '#fff', position: 'relative', overflow: 'hidden',
              background: 'linear-gradient(135deg, #1565c0 0%, #1976d2 45%, #5e35b1 100%)',
              boxShadow: `0 30px 60px ${alpha(theme.palette.primary.main, 0.3)}`,
            }}
          >
            <Box sx={{ position: 'absolute', width: 320, height: 320, borderRadius: '50%', bgcolor: alpha('#fff', 0.08), top: -120, right: -80 }} />
            <Box sx={{ position: 'absolute', width: 220, height: 220, borderRadius: '50%', bgcolor: alpha('#fff', 0.06), bottom: -100, left: -60 }} />
            <Box sx={{ position: 'relative' }}>
              <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2 }}><StockFlowMark size={56} inverted /></Box>
              <Typography component="h2" sx={{ fontWeight: 900, fontSize: { xs: '1.8rem', md: '2.6rem' }, lineHeight: 1.15 }}>
                Ready to take control of your stock?
              </Typography>
              <Typography sx={{ mt: 1.5, opacity: 0.9, fontSize: { xs: '1rem', md: '1.15rem' } }}>
                Start your free trial today. Setup takes about a minute.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="center" sx={{ mt: 4 }}>
                <Button component={RouterLink} to="/signup" size="large" variant="contained" endIcon={<ArrowForwardIcon />} sx={{ bgcolor: '#fff', color: 'primary.main', textTransform: 'none', fontWeight: 800, px: 3.5, py: 1.3, borderRadius: 3, '&:hover': { bgcolor: alpha('#fff', 0.9) } }}>
                  Start free
                </Button>
                <Button component={RouterLink} to="/login" size="large" variant="outlined" sx={{ color: '#fff', borderColor: alpha('#fff', 0.6), textTransform: 'none', fontWeight: 700, px: 3.5, py: 1.3, borderRadius: 3, '&:hover': { borderColor: '#fff', bgcolor: alpha('#fff', 0.08) } }}>
                  I already have an account
                </Button>
              </Stack>
            </Box>
          </Box>
        </Container>
      </Box>

      {/* ---------- Footer ---------- */}
      <Box component="footer" sx={{ borderTop: 1, borderColor: 'divider', py: 5, bgcolor: 'background.paper' }}>
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, lg: 6 } }}>
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'flex-start', md: 'center' }, gap: 3 }}>
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <StockFlowMark size={28} animated={false} />
                <Typography sx={{ fontWeight: 800 }}>Stock<Box component="span" sx={{ color: 'primary.main' }}>Flow</Box></Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1, maxWidth: 360 }}>
                Inventory, sales, customer dues, purchasing and accounting for growing businesses.
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: { xs: 1, sm: 3 }, flexWrap: 'wrap' }}>
              {NAV.map((item) => (
                <Button key={item.id} color="inherit" size="small" onClick={() => goTo(item.id)} sx={{ textTransform: 'none', color: 'text.secondary' }}>{item.label}</Button>
              ))}
              <Button color="inherit" size="small" component={RouterLink} to="/login" sx={{ textTransform: 'none', color: 'text.secondary' }}>Sign in</Button>
              <Button color="inherit" size="small" component={RouterLink} to="/signup" sx={{ textTransform: 'none', color: 'text.secondary' }}>Start free</Button>
            </Box>
          </Box>
          <Divider sx={{ my: 3 }} />
          <Typography variant="caption" color="text.secondary">© {new Date().getFullYear()} StockFlow. All rights reserved.</Typography>
        </Container>
      </Box>
    </Box>
  );
};

export default HomePage;
