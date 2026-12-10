import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Snackbar,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import { PageTitle, errorMessage, formatDate, platformApi, timeAgo, usePlatformSession } from './platformShared';

const ROLE_HELP = {
  owner: 'Full control: plans, modules, limits, suspensions, the team.',
  support: 'Can view every client and reset user passwords. Cannot change plans or access.',
};

export default function PlatformTeam() {
  const { admin } = usePlatformSession();
  const [team, setTeam] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ username: '', email: '', password: '', role: 'support' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(() => {
    platformApi.get('/team').then((data) => setTeam(data.team)).catch((requestError) => setError(errorMessage(requestError, 'Could not load the team.')));
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    setSaving(true);
    setFormError('');
    try {
      await platformApi.post('/team', form);
      setOpen(false);
      setForm({ username: '', email: '', password: '', role: 'support' });
      setNotice('Team member added. Share their username and password privately.');
      load();
    } catch (requestError) {
      setFormError(errorMessage(requestError, 'Could not add the team member.'));
    } finally {
      setSaving(false);
    }
  };

  const update = async (member, changes, message) => {
    try {
      await platformApi.patch(`/team/${member.id}`, changes);
      setNotice(message);
      load();
    } catch (requestError) {
      setNotice(errorMessage(requestError, 'Could not update the team member.'));
    }
  };

  return (
    <>
      <PageTitle
        title="Platform team"
        subtitle="People who can sign in to this console. Business users never can."
        action={<Button variant="contained" startIcon={<PersonAddAlt1OutlinedIcon />} onClick={() => { setFormError(''); setOpen(true); }}>Add team member</Button>}
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))' }, gap: 2, mb: 3 }}>
        {Object.entries(ROLE_HELP).map(([role, help]) => (
          <Paper key={role} variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
            <Typography fontWeight={700}>{role === 'owner' ? 'Owner' : 'Support'}</Typography>
            <Typography variant="body2" color="text.secondary">{help}</Typography>
          </Paper>
        ))}
      </Box>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!team ? <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}><CircularProgress /></Box> : (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2.5 }}>
          <Table sx={{ minWidth: 680 }}>
            <TableHead>
              <TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', fontSize: 13 } }}>
                <TableCell>Member</TableCell><TableCell>Role</TableCell><TableCell>Status</TableCell><TableCell>Last sign-in</TableCell><TableCell>Added</TableCell><TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {team.map((member) => {
                const self = member.id === admin?.id;
                return (
                  <TableRow key={member.id}>
                    <TableCell>
                      <Typography fontWeight={700}>{member.username}{self ? ' (you)' : ''}</Typography>
                      <Typography variant="caption" color="text.secondary">{member.email || 'No email'}</Typography>
                    </TableCell>
                    <TableCell><Chip size="small" label={member.role === 'owner' ? 'Owner' : 'Support'} color={member.role === 'owner' ? 'primary' : 'default'} variant="outlined" /></TableCell>
                    <TableCell><Chip size="small" label={member.status === 'active' ? 'Active' : 'Disabled'} color={member.status === 'active' ? 'success' : 'default'} /></TableCell>
                    <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{member.lastLoginAt ? timeAgo(member.lastLoginAt) : 'Never'}</TableCell>
                    <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{formatDate(member.createdAt)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {!self && (
                        <Stack direction="row" spacing={1} justifyContent="flex-end">
                          <Button size="small" onClick={() => update(member, { role: member.role === 'owner' ? 'support' : 'owner' }, 'Role changed.')}>
                            Make {member.role === 'owner' ? 'support' : 'owner'}
                          </Button>
                          <Button size="small" color={member.status === 'active' ? 'error' : 'success'} onClick={() => update(member, { status: member.status === 'active' ? 'disabled' : 'active' }, member.status === 'active' ? 'Access removed and signed out.' : 'Access restored.')}>
                            {member.status === 'active' ? 'Disable' : 'Enable'}
                          </Button>
                        </Stack>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Dialog open={open} onClose={() => !saving && setOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add team member</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {formError && <Alert severity="error">{formError}</Alert>}
            <TextField label="Username" value={form.username} onChange={(e) => setForm((c) => ({ ...c, username: e.target.value }))} required inputProps={{ minLength: 3, maxLength: 80 }} autoComplete="off" />
            <TextField label="Email" type="email" value={form.email} onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))} />
            <TextField label="Temporary password" type="text" value={form.password} onChange={(e) => setForm((c) => ({ ...c, password: e.target.value }))} required helperText="At least 12 characters. They can change it under My account." autoComplete="new-password" />
            <TextField select label="Role" value={form.role} onChange={(e) => setForm((c) => ({ ...c, role: e.target.value }))} helperText={ROLE_HELP[form.role]}>
              <MenuItem value="support">Support</MenuItem>
              <MenuItem value="owner">Owner</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={add} disabled={saving || form.username.trim().length < 3 || form.password.length < 12}>{saving ? 'Adding…' : 'Add member'}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={Boolean(notice)} autoHideDuration={4000} onClose={() => setNotice('')} message={notice} />
    </>
  );
}
