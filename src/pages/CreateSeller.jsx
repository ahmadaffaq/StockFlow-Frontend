import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Fade,
  Grid,
  IconButton,
  InputAdornment,
  LinearProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import API from '../api/api';
import { getSubscription } from '../utils/businessProfile';

const EMPTY = { username: '', email: '', password: '', shopName: '', sellingPoint: '', address: '', phone: '', productCategory: '' };

/** 0–4 score with a label, for the password meter. */
const passwordStrength = (value = '') => {
  let score = 0;
  if (value.length >= 12) score += 1;
  if (value.length >= 16) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  if (value.length < 12) score = Math.min(score, 1);
  return { score, label: ['Too short', 'Weak', 'Fair', 'Strong', 'Very strong'][score], color: ['error', 'error', 'warning', 'success', 'success'][score] };
};

const Section = ({ number, title, subtitle, children }) => (
  <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3 }}>
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
      <Box sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0 }}>
        {number}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 800, lineHeight: 1.25 }}>{title}</Typography>
        {subtitle && <Typography variant="body2" sx={{ color: 'text.secondary' }}>{subtitle}</Typography>}
      </Box>
    </Stack>
    {children}
  </Paper>
);

const CreateSeller = () => {
  const [form, setForm] = useState(EMPTY);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [staff, setStaff] = useState([]);
  const [staffLoading, setStaffLoading] = useState(true);

  const maxStaff = getSubscription().limits?.maxStaff;
  const limit = Number(maxStaff) > 0 ? Number(maxStaff) : null;
  const atLimit = limit !== null && staff.length >= limit;
  const strength = useMemo(() => passwordStrength(form.password), [form.password]);

  const loadStaff = useCallback(async () => {
    setStaffLoading(true);
    try {
      const res = await API.get('/users/sellers');
      setStaff(Array.isArray(res.data) ? res.data : []);
    } catch {
      setStaff([]);
    } finally {
      setStaffLoading(false);
    }
  }, []);

  useEffect(() => { loadStaff(); }, [loadStaff]);

  const set = (field) => (e) => setForm((current) => ({ ...current, [field]: e.target.value }));

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await API.post('/users/staff', {
        username: form.username,
        email: form.email,
        password: form.password,
        shopName: form.shopName,
        sellingPoint: form.sellingPoint,
        address: form.address,
        phone: form.phone,
        productCategory: form.productCategory,
      });
      setSuccess(`Staff account "${form.username}" created. They can now sign in with this username and password.`);
      setForm(EMPTY);
      setShowPassword(false);
      loadStaff();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create staff account.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Fade in timeout={300}>
      <Box sx={{ width: '100%', px: { xs: 0.5, sm: 1, md: 2 }, py: { xs: 1, md: 2 } }}>
        {/* Header */}
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} sx={{ mb: 2.5 }}>
          <Box>
            <Button component={RouterLink} to="/admin/sellers" size="small" startIcon={<ArrowBackIcon />} sx={{ mb: 1, ml: -1 }}>Staff</Button>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.9rem' }, lineHeight: 1.2 }}>Create staff account</Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>Give a seller their own login. Their sales, invoices and clients are tracked under their name.</Typography>
          </Box>
          {limit !== null && (
            <Chip
              icon={<GroupsOutlinedIcon />}
              label={`${staff.length} of ${limit} staff accounts used`}
              color={atLimit ? 'error' : 'default'}
              variant="outlined"
              sx={{ fontWeight: 700, alignSelf: { xs: 'flex-start', md: 'auto' } }}
            />
          )}
        </Stack>

        <Grid container spacing={2.5}>
          <Grid item xs={12} lg={8}>
            <Box component="form" onSubmit={handleCreate}>
              <Stack spacing={2.5}>
                {success && <Alert severity="success" onClose={() => setSuccess('')}>{success}</Alert>}
                {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
                {atLimit && (
                  <Alert severity="warning">
                    Your plan allows {limit} staff account{limit === 1 ? '' : 's'} and all are in use. Upgrade your plan to add more.
                  </Alert>
                )}

                <Section number={1} title="Login" subtitle="What this person signs in with.">
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Username" fullWidth required value={form.username} onChange={set('username')} autoComplete="off" />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Email" type="email" fullWidth required value={form.email} onChange={set('email')} autoComplete="off" />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField
                        label="Password"
                        type={showPassword ? 'text' : 'password'}
                        fullWidth
                        required
                        value={form.password}
                        onChange={set('password')}
                        autoComplete="new-password"
                        inputProps={{ minLength: 12, maxLength: 72 }}
                        helperText="At least 12 characters. Share it with the staff member privately."
                        InputProps={{
                          endAdornment: (
                            <InputAdornment position="end">
                              <IconButton aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)} edge="end">
                                {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                              </IconButton>
                            </InputAdornment>
                          ),
                        }}
                      />
                      {form.password && (
                        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 1 }}>
                          <LinearProgress variant="determinate" value={(strength.score / 4) * 100} color={strength.color} sx={{ flexGrow: 1, height: 6, borderRadius: 3 }} />
                          <Typography variant="caption" sx={{ fontWeight: 700, color: `${strength.color}.main`, minWidth: 80, textAlign: 'right' }}>{strength.label}</Typography>
                        </Stack>
                      )}
                    </Grid>
                  </Grid>
                </Section>

                <Section number={2} title="Shop & selling point" subtitle="Where this person sells and what.">
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Shop name" fullWidth required value={form.shopName} onChange={set('shopName')} />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Selling point" fullWidth required value={form.sellingPoint} onChange={set('sellingPoint')} placeholder="e.g. Main counter, Branch 2" />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Product selling category" fullWidth required value={form.productCategory} onChange={set('productCategory')} placeholder="e.g. Lighting" />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField label="Contact number" type="tel" fullWidth value={form.phone} onChange={set('phone')} helperText="Optional. Printed on this seller's invoices." />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField label="Seller / store address" fullWidth multiline minRows={2} value={form.address} onChange={set('address')} helperText="Optional. Printed on invoices for sales made by this seller." />
                    </Grid>
                  </Grid>
                </Section>

                <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1.5} justifyContent="flex-end">
                  <Button color="inherit" onClick={() => { setForm(EMPTY); setError(''); setSuccess(''); }} disabled={saving}>Clear form</Button>
                  <Button
                    type="submit"
                    variant="contained"
                    size="large"
                    disabled={saving || atLimit}
                    startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <PersonAddAlt1OutlinedIcon />}
                    sx={{ px: 4, fontWeight: 700 }}
                  >
                    {saving ? 'Creating…' : 'Create staff account'}
                  </Button>
                </Stack>
              </Stack>
            </Box>
          </Grid>

          {/* Existing staff */}
          <Grid item xs={12} lg={4}>
            <Box sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
              <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
                <Box sx={{ p: 2.5, color: '#fff', background: 'linear-gradient(135deg, #1565c0 0%, #4527a0 100%)' }}>
                  <Typography variant="caption" sx={{ opacity: 0.85, fontWeight: 700 }}>Your team</Typography>
                  <Typography sx={{ fontWeight: 800, fontSize: '1.9rem', lineHeight: 1.15 }}>
                    {staffLoading ? '…' : staff.length}{limit !== null ? ` / ${limit}` : ''}
                  </Typography>
                  <Typography variant="body2" sx={{ opacity: 0.85 }}>
                    {limit !== null ? `staff accounts on your ${getSubscription().planLabel || 'plan'}` : 'staff accounts'}
                  </Typography>
                  {limit !== null && (
                    <LinearProgress
                      variant="determinate"
                      value={Math.min(100, (staff.length / limit) * 100)}
                      sx={{ mt: 1.5, height: 6, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.25)', '& .MuiLinearProgress-bar': { bgcolor: '#fff' } }}
                    />
                  )}
                </Box>
                <Box sx={{ p: 1 }}>
                  {staffLoading && <Box sx={{ p: 2, textAlign: 'center' }}><CircularProgress size={24} /></Box>}
                  {!staffLoading && staff.length === 0 && (
                    <Typography variant="body2" sx={{ p: 2, color: 'text.secondary' }}>No staff yet. The first account you create appears here.</Typography>
                  )}
                  {!staffLoading && staff.map((member) => (
                    <Stack key={member._id || member.id} direction="row" spacing={1.5} alignItems="center" sx={{ p: 1.25, borderRadius: 2, '&:hover': { bgcolor: 'action.hover' } }}>
                      <Avatar sx={{ width: 36, height: 36, bgcolor: 'primary.main', fontSize: '0.95rem', fontWeight: 700 }}>
                        {String(member.username || '?').charAt(0).toUpperCase()}
                      </Avatar>
                      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                        <Typography sx={{ fontWeight: 700 }} noWrap>{member.username}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap component="div">
                          {[member.shopName, member.sellingPoint].filter(Boolean).join(' · ') || member.email || 'Staff'}
                        </Typography>
                      </Box>
                      {member.status && member.status !== 'active' && <Chip label={member.status} size="small" variant="outlined" />}
                    </Stack>
                  ))}
                </Box>
                <Box sx={{ px: 2, py: 1.25, borderTop: 1, borderColor: 'divider' }}>
                  <Button component={RouterLink} to="/admin/sellers" size="small">Manage staff and permissions</Button>
                </Box>
              </Paper>
            </Box>
          </Grid>
        </Grid>
      </Box>
    </Fade>
  );
};

export default CreateSeller;
