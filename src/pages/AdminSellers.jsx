import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Avatar, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, InputAdornment, Paper, Snackbar, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import SearchIcon from '@mui/icons-material/Search';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import PointOfSaleOutlinedIcon from '@mui/icons-material/PointOfSaleOutlined';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { Link } from 'react-router-dom';
import API from '../api/api';
import { createDefaultStaffPermissions, STAFF_PERMISSION_ACTIONS, STAFF_PERMISSION_MODULES, STAFF_PERMISSION_SUPPORTED_ACTIONS } from '../utils/staffPermissions';

const AdminSellers = () => {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [editingStaff, setEditingStaff] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [staffForm, setStaffForm] = useState({ username: '', email: '', shopName: '', sellingPoint: '', address: '', phone: '', productCategory: '' });
  const [permissions, setPermissions] = useState(createDefaultStaffPermissions);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');

  const visibleStaff = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return staff;
    return staff.filter(member => [member.username, member.name, member.email, member.shopName, member.sellingPoint, member.phone, member.address, member.productCategory]
      .some(value => String(value || '').toLowerCase().includes(term)));
  }, [staff, search]);

  const openEdit = (member) => {
    setEditingStaff(member);
    setStaffForm({
      username: member.username || '',
      email: member.email || '',
      shopName: member.shopName || '',
      sellingPoint: member.sellingPoint || '',
      address: member.address || '',
      phone: member.phone || '',
      productCategory: member.productCategory || '',
    });
    setError('');
  };

  const updateStaffField = (field) => (event) => setStaffForm(current => ({ ...current, [field]: event.target.value }));

  const saveStaffDetails = async () => {
    if (!editingStaff) return;
    setSaving(true);
    setError('');
    try {
      const id = editingStaff._id || editingStaff.id;
      await API.put(`/auth/update/${id}`, staffForm);
      setNotice(`Staff details updated for ${staffForm.username}.`);
      setEditingStaff(null);
      await loadStaff();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update staff details.');
    } finally {
      setSaving(false);
    }
  };

  const deleteStaff = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setError('');
    try {
      const id = deleteTarget._id || deleteTarget.id;
      await API.delete(`/auth/delete/${id}`);
      setNotice(`Staff account ${deleteTarget.username || ''} deleted.`);
      setDeleteTarget(null);
      await loadStaff();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not delete this staff account.');
    } finally {
      setSaving(false);
    }
  };

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await API.get('/users/sellers');
      const rows = Array.isArray(response.data)
        ? response.data
        : response.data?.sellers || response.data?.users || [];
      setStaff(rows);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load staff accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadStaff(); }, [loadStaff]);

  const openPermissions = (member) => {
    setSelectedStaff(member);
    const defaults = createDefaultStaffPermissions();
    setPermissions(Object.fromEntries(STAFF_PERMISSION_MODULES.map(({ key }) => [
      key,
      Object.fromEntries(STAFF_PERMISSION_ACTIONS.map(action => [action, member.permissions?.[key]?.[action] ?? defaults[key][action]])),
    ])));
  };

  const updatePermission = (module, action, enabled) => {
    setPermissions(current => ({ ...current, [module]: { ...current[module], [action]: enabled } }));
  };

  const savePermissions = async () => {
    if (!selectedStaff) return;
    setSaving(true);
    setError('');
    try {
      await API.put(`/users/${selectedStaff._id || selectedStaff.id}/permissions`, { permissions });
      setNotice(`Permissions updated for ${selectedStaff.username || 'staff member'}.`);
      setSelectedStaff(null);
      await loadStaff();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save staff permissions. Confirm the backend permissions endpoint is deployed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 1000, mx: 'auto', py: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h4" component="h1" fontWeight={700}>Staff accounts</Typography>
          <Typography color="text.secondary">Staff in your business</Typography>
        </Box>
        <Button component={Link} to="/admin/create-seller" variant="contained" startIcon={<PersonAddIcon />}>Create staff</Button>
      </Box>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!loading && staff.length > 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2, flexWrap: 'wrap' }}>
          <Typography color="text.secondary">{visibleStaff.length === staff.length ? `${staff.length} staff ${staff.length === 1 ? 'member' : 'members'}` : `${visibleStaff.length} of ${staff.length} staff members`}</Typography>
          <TextField
            size="small"
            placeholder="Search name, email, shop or phone"
            value={search}
            onChange={event => setSearch(event.target.value)}
            sx={{ width: { xs: '100%', sm: 320 } }}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
            inputProps={{ 'aria-label': 'Search staff' }}
          />
        </Box>
      )}
      {loading ? (
        <Paper sx={{ display: 'grid', placeItems: 'center', p: 5 }}><CircularProgress /></Paper>
      ) : !staff.length ? (
        <Paper sx={{ p: { xs: 3, sm: 5 }, textAlign: 'center' }}>
          <Avatar sx={{ mx: 'auto', mb: 2, bgcolor: 'primary.main', width: 56, height: 56 }}><PersonAddIcon /></Avatar>
          <Typography variant="h6" fontWeight={700}>No staff accounts yet</Typography>
          <Typography color="text.secondary" sx={{ mb: 2 }}>Add the people who make sales for your business. You choose what each one can see and do.</Typography>
          <Button component={Link} to="/admin/create-seller" variant="contained" startIcon={<PersonAddIcon />}>Create staff</Button>
        </Paper>
      ) : !visibleStaff.length ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}><Typography color="text.secondary">No staff match “{search}”.</Typography></Paper>
      ) : (
        <Stack spacing={2}>
          {visibleStaff.map((member, index) => {
            const name = member.username || member.name || 'Staff member';
            const details = [
              { key: 'email', icon: <EmailOutlinedIcon fontSize="small" />, label: 'Email', value: member.email },
              { key: 'phone', icon: <PhoneOutlinedIcon fontSize="small" />, label: 'Contact', value: member.phone },
              { key: 'shop', icon: <StorefrontOutlinedIcon fontSize="small" />, label: 'Shop', value: member.shopName },
              { key: 'point', icon: <PointOfSaleOutlinedIcon fontSize="small" />, label: 'Selling point', value: member.sellingPoint },
              { key: 'category', icon: <CategoryOutlinedIcon fontSize="small" />, label: 'Product category', value: member.productCategory },
              { key: 'address', icon: <PlaceOutlinedIcon fontSize="small" />, label: 'Store address', value: member.address, wide: true },
            ].filter(item => item.value);
            return (
              <Paper key={member._id || member.id || member.username || index} variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: { xs: 2, sm: 2.5 } }}>
                  <Avatar sx={{ bgcolor: 'primary.main', width: 48, height: 48, fontWeight: 700 }}>{name[0]?.toUpperCase() || 'S'}</Avatar>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography variant="h6" component="h2" fontWeight={700} sx={{ lineHeight: 1.2, overflowWrap: 'anywhere' }}>{name}</Typography>
                      <Chip size="small" label="Staff" color="primary" variant="outlined" />
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                      {[member.shopName, member.sellingPoint].filter(Boolean).join(' · ') || member.email || 'Staff account'}
                    </Typography>
                  </Box>
                </Box>
                {details.length > 0 && (
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))', md: 'repeat(3, minmax(0,1fr))' }, gap: 2, px: { xs: 2, sm: 2.5 }, pb: 2 }}>
                    {details.map(item => (
                      <Box key={item.key} sx={{ display: 'flex', gap: 1.25, minWidth: 0, gridColumn: item.wide ? { sm: '1 / -1' } : undefined }}>
                        <Box sx={{ color: 'text.secondary', mt: '2px', display: 'flex' }}>{item.icon}</Box>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>{item.label}</Typography>
                          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{item.value}</Typography>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                )}
                <Divider />
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap', px: { xs: 1.5, sm: 2 }, py: 1, bgcolor: 'action.hover' }}>
                  <Button size="small" startIcon={<EditOutlinedIcon />} onClick={() => openEdit(member)}>Edit details</Button>
                  <Button size="small" startIcon={<ManageAccountsIcon />} onClick={() => openPermissions(member)}>Permissions</Button>
                  <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => { setError(''); setDeleteTarget(member); }}>Delete</Button>
                </Box>
              </Paper>
            );
          })}
        </Stack>
      )}
      <Dialog open={Boolean(editingStaff)} onClose={() => !saving && setEditingStaff(null)} fullWidth maxWidth="sm">
        <DialogTitle>Edit staff details</DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label="Username" value={staffForm.username} onChange={updateStaffField('username')} required inputProps={{ minLength: 3, maxLength: 80 }} fullWidth />
            <TextField label="Email" type="email" value={staffForm.email} onChange={updateStaffField('email')} required fullWidth />
            <TextField label="Shop name" value={staffForm.shopName} onChange={updateStaffField('shopName')} fullWidth />
            <TextField label="Selling point" value={staffForm.sellingPoint} onChange={updateStaffField('sellingPoint')} fullWidth />
            <TextField label="Seller / store address" value={staffForm.address} onChange={updateStaffField('address')} multiline minRows={2} inputProps={{ maxLength: 300 }} helperText="This address appears on invoices for this seller." fullWidth />
            <TextField label="Seller contact number" type="tel" value={staffForm.phone} onChange={updateStaffField('phone')} inputProps={{ maxLength: 40 }} helperText="Optional; printed on this seller's invoices." fullWidth />
            <TextField label="Product category" value={staffForm.productCategory} onChange={updateStaffField('productCategory')} fullWidth />
          </Box>
        </DialogContent>
        <DialogActions><Button onClick={() => setEditingStaff(null)} disabled={saving}>Cancel</Button><Button variant="contained" onClick={saveStaffDetails} disabled={saving || !staffForm.username.trim() || !staffForm.email.trim()}>{saving ? 'Saving…' : 'Save changes'}</Button></DialogActions>
      </Dialog>
      <Dialog open={Boolean(deleteTarget)} onClose={() => !saving && setDeleteTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle>Delete staff account?</DialogTitle>
        <DialogContent dividers>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Typography>
            Delete <strong>{deleteTarget?.username || 'this staff member'}</strong>'s account? They will no longer be able to sign in. Historical sales will remain in your business records.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={saving}>Cancel</Button>
          <Button color="error" variant="contained" onClick={deleteStaff} disabled={saving}>{saving ? 'Deleting…' : 'Delete account'}</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(selectedStaff)} onClose={() => !saving && setSelectedStaff(null)} fullWidth maxWidth="md">
        <DialogTitle>Staff permissions — {selectedStaff?.username}</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Choose staff access by area. Disabled actions are not supported by the current backend API; available rights are also enforced on the server.
          </Typography>
          <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead><TableRow><TableCell>Area</TableCell>{STAFF_PERMISSION_ACTIONS.map(action => <TableCell key={action} align="center">{action[0].toUpperCase() + action.slice(1)}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {STAFF_PERMISSION_MODULES.map(({ key, label }) => <TableRow key={key}>
                <TableCell>{label}</TableCell>
                {STAFF_PERMISSION_ACTIONS.map(action => <TableCell key={action} align="center">
                  <FormControlLabel sx={{ m: 0 }} label="" control={<Checkbox size="small" disabled={!STAFF_PERMISSION_SUPPORTED_ACTIONS[key]?.includes(action)} checked={Boolean(permissions[key]?.[action])} onChange={event => updatePermission(key, action, event.target.checked)} inputProps={{ 'aria-label': `${label} ${action}` }} />} />
                </TableCell>)}
              </TableRow>)}
            </TableBody>
          </Table>
          </Box>
        </DialogContent>
        <DialogActions><Button onClick={() => setSelectedStaff(null)} disabled={saving}>Cancel</Button><Button variant="contained" onClick={savePermissions} disabled={saving}>{saving ? 'Saving…' : 'Save permissions'}</Button></DialogActions>
      </Dialog>
      <Snackbar open={Boolean(notice)} autoHideDuration={4000} onClose={() => setNotice('')} message={notice} />
    </Box>
  );
};

export default AdminSellers;
