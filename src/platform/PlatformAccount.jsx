import React, { useState } from 'react';
import { Alert, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { PageTitle, errorMessage, formatDateTime, platformApi, usePlatformSession } from './platformShared';

export default function PlatformAccount() {
  const { admin } = usePlatformSession();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const mismatch = form.confirm && form.newPassword !== form.confirm;

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await platformApi.post('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setSuccess('Password changed. Other devices are signed out.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not change your password.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageTitle title="My account" subtitle={`${admin?.username} · ${admin?.role === 'owner' ? 'Owner' : 'Support'}${admin?.lastLoginAt ? ` · signed in ${formatDateTime(admin.lastLoginAt)}` : ''}`} />
      <Paper component="form" onSubmit={submit} variant="outlined" sx={{ p: { xs: 2.5, sm: 3 }, borderRadius: 2.5, maxWidth: 520 }}>
        <Typography fontWeight={700} sx={{ mb: 2 }}>Change password</Typography>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          {success && <Alert severity="success">{success}</Alert>}
          <TextField label="Current password" type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm((c) => ({ ...c, currentPassword: e.target.value }))} required />
          <TextField label="New password" type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm((c) => ({ ...c, newPassword: e.target.value }))} required helperText="At least 12 characters" />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm((c) => ({ ...c, confirm: e.target.value }))} required error={Boolean(mismatch)} helperText={mismatch ? 'Passwords do not match' : ' '} />
          <Button type="submit" variant="contained" disabled={saving || form.newPassword.length < 12 || mismatch || !form.currentPassword}>{saving ? 'Saving…' : 'Change password'}</Button>
        </Stack>
      </Paper>
    </>
  );
}
