import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Breadcrumbs, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, FormControlLabel, IconButton, InputAdornment, Link as MuiLink, MenuItem, Paper, Snackbar, Stack, Switch, Tab, Table,
  TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { Link, useParams } from 'react-router-dom';
import { CURRENCIES } from '../utils/businessProfile';
import {
  PageTitle, StatusChip, errorMessage, formatAmount, formatDate, formatDateTime, isOwner, platformApi, timeAgo, usePlatformSession,
} from './platformShared';

const toDateInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
// End of the chosen local day, so "ends on 31 Dec" includes 31 Dec.
const fromDateInput = (value) => (value ? new Date(`${value}T23:59:59`).toISOString() : null);
const addDays = (base, days) => { const date = base ? new Date(base) : new Date(); const start = date < new Date() ? new Date() : date; start.setDate(start.getDate() + days); return toDateInput(start); };

function UsageCard({ label, value, limit, hint }) {
  const ratio = limit ? Math.min(1, value / limit) : 0;
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography sx={{ fontWeight: 800, fontSize: 24, whiteSpace: 'nowrap' }}>
        {value}{limit !== null && limit !== undefined && <Typography component="span" color="text.secondary" sx={{ fontWeight: 600, fontSize: 15 }}> / {limit}</Typography>}
      </Typography>
      {limit !== null && limit !== undefined ? (
        <Box sx={{ mt: 1, height: 6, borderRadius: 3, bgcolor: 'action.hover', overflow: 'hidden' }}>
          <Box sx={{ height: '100%', width: `${ratio * 100}%`, bgcolor: ratio >= 1 ? 'error.main' : ratio >= 0.8 ? 'warning.main' : 'primary.main' }} />
        </Box>
      ) : hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Paper>
  );
}

// ---------- Plan & access ----------
function PlanAccess({ business, meta, canEdit, onSaved }) {
  const initial = useMemo(() => ({
    plan: business.plan,
    status: business.status === 'trial' ? 'trial' : 'active',
    endsAt: toDateInput(business.subscriptionEndsAt),
    maxStaff: business.limits.maxStaff ?? '',
    maxProducts: business.limits.maxProducts ?? '',
    features: { ...business.features },
  }), [business]);
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setForm(initial), [initial]);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const plans = meta?.plans || [];
  const features = meta?.features || [];
  const suspended = business.status === 'suspended' || business.status === 'cancelled';

  const applyPreset = (planKey) => {
    const preset = plans.find((plan) => plan.key === planKey);
    setForm((current) => ({
      ...current,
      plan: planKey,
      maxStaff: preset?.limits?.maxStaff ?? '',
      maxProducts: preset?.limits?.maxProducts ?? '',
      features: Object.fromEntries(features.map((feature) => [feature.key, preset?.features?.[feature.key] !== false])),
    }));
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const body = {
        plan: form.plan,
        subscriptionEndsAt: fromDateInput(form.endsAt),
        limits: { maxStaff: form.maxStaff === '' ? null : Number(form.maxStaff), maxProducts: form.maxProducts === '' ? null : Number(form.maxProducts) },
        features: form.features,
      };
      if (!suspended) body.status = form.status;
      const data = await platformApi.patch(`/businesses/${business.id}`, body);
      onSaved(data.business, 'Plan and access saved. The business sees the change on its next page load.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not save the plan.'));
    } finally {
      setSaving(false);
    }
  };

  const limitField = (key, label) => (
    <Box>
      <TextField
        label={label} type="number" size="small" fullWidth disabled={!canEdit || form[key] === ''}
        value={form[key] === '' ? '' : form[key]} inputProps={{ min: 0, step: 1 }}
        onChange={(e) => setForm((current) => ({ ...current, [key]: e.target.value === '' ? 0 : Math.max(0, Math.floor(Number(e.target.value))) }))}
        placeholder="Unlimited"
      />
      <FormControlLabel
        sx={{ mt: 0.5 }} disabled={!canEdit}
        control={<Checkbox size="small" checked={form[key] === ''} onChange={(e) => setForm((current) => ({ ...current, [key]: e.target.checked ? '' : (key === 'maxStaff' ? business.usage.staff : business.usage.products) }))} />}
        label={<Typography variant="body2">Unlimited</Typography>}
      />
    </Box>
  );

  return (
    <Stack spacing={2.5}>
      {error && <Alert severity="error">{error}</Alert>}
      {!canEdit && <Alert severity="info">Only a platform owner can change plans and access. You can view them.</Alert>}

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
        <Typography fontWeight={700} sx={{ mb: 2 }}>Plan and subscription</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(3, minmax(0,1fr))' }, gap: 2 }}>
          <TextField select size="small" label="Plan" value={form.plan} disabled={!canEdit} onChange={(e) => applyPreset(e.target.value)} helperText="Choosing a plan fills in its default limits and modules">
            {plans.map((plan) => <MenuItem key={plan.key} value={plan.key}>{plan.label}</MenuItem>)}
            {!plans.some((plan) => plan.key === form.plan) && <MenuItem value={form.plan}>{form.plan}</MenuItem>}
          </TextField>
          <TextField select size="small" label="Account type" value={suspended ? business.status : form.status} disabled={!canEdit || suspended}
            onChange={(e) => setForm((current) => ({ ...current, status: e.target.value }))}
            helperText={suspended ? 'Reactivate the business to change this' : 'A trial shows "trial ended" when its end date passes'}>
            <MenuItem value="active">Active subscription</MenuItem>
            <MenuItem value="trial">Free trial</MenuItem>
            {suspended && <MenuItem value={business.status}>{business.status === 'cancelled' ? 'Closed' : 'Suspended'}</MenuItem>}
          </TextField>
          <Box>
            <TextField
              size="small" type="date" label="Access ends on" fullWidth InputLabelProps={{ shrink: true }} disabled={!canEdit}
              value={form.endsAt} onChange={(e) => setForm((current) => ({ ...current, endsAt: e.target.value }))}
              helperText={form.endsAt ? 'Access stops at the end of this day' : 'No end date: access continues'}
            />
            {canEdit && (
              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
                <Chip size="small" label="+14 days" onClick={() => setForm((c) => ({ ...c, endsAt: addDays(c.endsAt && fromDateInput(c.endsAt), 14) }))} />
                <Chip size="small" label="+1 month" onClick={() => setForm((c) => ({ ...c, endsAt: addDays(c.endsAt && fromDateInput(c.endsAt), 30) }))} />
                <Chip size="small" label="+1 year" onClick={() => setForm((c) => ({ ...c, endsAt: addDays(c.endsAt && fromDateInput(c.endsAt), 365) }))} />
                <Chip size="small" variant="outlined" label="No end date" onClick={() => setForm((c) => ({ ...c, endsAt: '' }))} />
              </Box>
            )}
          </Box>
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
        <Typography fontWeight={700}>Usage limits</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>New staff accounts and products are refused once a limit is reached. Existing data is never removed.</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))' }, gap: 2, maxWidth: 560 }}>
          {limitField('maxStaff', `Staff accounts (using ${business.usage.staff})`)}
          {limitField('maxProducts', `Products (using ${business.usage.products})`)}
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
        <Typography fontWeight={700}>Modules in their admin dashboard</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Products, sales and reports are always included. A switched-off module disappears from their menus and the API refuses it.</Typography>
        <Stack divider={<Divider flexItem />}>
          {features.map((feature) => (
            <Box key={feature.key} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, py: 1.25 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography fontWeight={600}>{feature.label}</Typography>
                <Typography variant="body2" color="text.secondary">{feature.description}</Typography>
              </Box>
              <Switch
                checked={form.features[feature.key] !== false} disabled={!canEdit}
                onChange={(e) => setForm((current) => ({ ...current, features: { ...current.features, [feature.key]: e.target.checked } }))}
                inputProps={{ 'aria-label': feature.label }}
              />
            </Box>
          ))}
        </Stack>
      </Paper>

      {canEdit && (
        <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end', position: 'sticky', bottom: 12 }}>
          <Button disabled={!dirty || saving} onClick={() => setForm(initial)}>Discard changes</Button>
          <Button variant="contained" disabled={!dirty || saving} onClick={save}>{saving ? 'Saving…' : 'Save plan & access'}</Button>
        </Box>
      )}
    </Stack>
  );
}

// ---------- Users ----------
function Users({ business, users, onNotice }) {
  const [target, setTarget] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await platformApi.post(`/businesses/${business.id}/users/${target.id}/reset-password`, {});
      setResult(data);
      setTarget(null);
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not reset the password.'));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(result.temporaryPassword); onNotice('Temporary password copied'); } catch { onNotice('Copy failed. Select the password and copy it manually.'); }
  };

  return (
    <>
      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2.5 }}>
        <Table sx={{ minWidth: 620 }}>
          <TableHead>
            <TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', fontSize: 13 } }}>
              <TableCell>Username</TableCell><TableCell>Role</TableCell><TableCell>Email</TableCell><TableCell>Shop / selling point</TableCell><TableCell align="right">Sign-in</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell sx={{ fontWeight: 600 }}>{user.username}</TableCell>
                <TableCell><Chip size="small" label={user.role === 'admin' ? 'Admin' : 'Staff'} color={user.role === 'admin' ? 'primary' : 'default'} variant="outlined" /></TableCell>
                <TableCell sx={{ color: 'text.secondary' }}>{user.email || '—'}</TableCell>
                <TableCell sx={{ color: 'text.secondary' }}>{[user.shopName, user.sellingPoint].filter(Boolean).join(' · ') || '—'}</TableCell>
                <TableCell align="right"><Button size="small" onClick={() => { setError(''); setTarget(user); }}>Reset password</Button></TableCell>
              </TableRow>
            ))}
            {users.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>No users.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(target)} onClose={() => !busy && setTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Reset password for {target?.username}?</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Typography>A new temporary password is created and shown to you once. {target?.username} is signed out everywhere and must use it to sign in.</Typography>
        </DialogContent>
        <DialogActions><Button onClick={() => setTarget(null)} disabled={busy}>Cancel</Button><Button variant="contained" onClick={reset} disabled={busy}>{busy ? 'Resetting…' : 'Reset password'}</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(result)} onClose={() => setResult(null)} maxWidth="xs" fullWidth>
        <DialogTitle>New password for {result?.username}</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>This is shown only once. Send it to the user privately and ask them to change it.</Alert>
          <TextField fullWidth value={result?.temporaryPassword || ''} InputProps={{ readOnly: true, sx: { fontFamily: 'monospace' }, endAdornment: <InputAdornment position="end"><Tooltip title="Copy"><IconButton onClick={copy} aria-label="Copy password"><ContentCopyIcon /></IconButton></Tooltip></InputAdornment> }} />
        </DialogContent>
        <DialogActions><Button variant="contained" onClick={() => setResult(null)}>Done</Button></DialogActions>
      </Dialog>
    </>
  );
}

// ---------- Business details ----------
function Details({ business, canEdit, onSaved }) {
  const initial = useMemo(() => ({ name: business.name, email: business.email, phone: business.phone, address: business.address, website: business.website, currency: business.currency }), [business]);
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setForm(initial), [initial]);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const field = (key, label, props = {}) => (
    <TextField size="small" label={label} value={form[key]} disabled={!canEdit} onChange={(e) => setForm((c) => ({ ...c, [key]: e.target.value }))} fullWidth {...props} />
  );
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const data = await platformApi.patch(`/businesses/${business.id}`, form);
      onSaved(data.business, 'Business details saved.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not save the details.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))' }, gap: 2 }}>
        {field('name', 'Business name', { required: true })}
        {field('email', 'Business email', { type: 'email' })}
        {field('phone', 'Phone')}
        {field('website', 'Website')}
        {field('address', 'Address', { multiline: true, minRows: 2, sx: { gridColumn: { sm: '1 / -1' } } })}
        <TextField select size="small" label="Currency" value={form.currency} disabled={!canEdit} onChange={(e) => setForm((c) => ({ ...c, currency: e.target.value }))} helperText="Changes the label on amounts; does not convert recorded amounts">
          {CURRENCIES.map((currency) => <MenuItem key={currency.code} value={currency.code}>{currency.code} — {currency.name}</MenuItem>)}
          {!CURRENCIES.some((currency) => currency.code === form.currency) && <MenuItem value={form.currency}>{form.currency}</MenuItem>}
        </TextField>
      </Box>
      {canEdit && (
        <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end', mt: 2 }}>
          <Button disabled={!dirty || saving} onClick={() => setForm(initial)}>Discard</Button>
          <Button variant="contained" disabled={!dirty || saving || !form.name.trim()} onClick={save}>{saving ? 'Saving…' : 'Save details'}</Button>
        </Box>
      )}
    </Paper>
  );
}

// ---------- Activity ----------
function Activity({ activity, platformLog }) {
  const describe = (entry) => {
    const [method] = String(entry.action || '').split(' ');
    const verb = { POST: 'Created', PUT: 'Updated', PATCH: 'Updated', DELETE: 'Deleted' }[method] || entry.action;
    return `${verb} ${String(entry.resource || '').replace(/-/g, ' ')}`;
  };
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', lg: 'repeat(2, minmax(0,1fr))' }, gap: 2 }}>
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
        <Typography fontWeight={700} sx={{ mb: 1 }}>What the business did recently</Typography>
        {activity.length === 0 && <Typography color="text.secondary">No activity recorded yet.</Typography>}
        <Stack divider={<Divider flexItem />}>
          {activity.map((entry, index) => (
            <Box key={index} sx={{ py: 1, display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 14 }} fontWeight={600}>{describe(entry)}{entry.statusCode >= 400 ? ' (failed)' : ''}</Typography>
                <Typography variant="caption" color="text.secondary">{entry.actor || 'Unknown user'}</Typography>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(entry.createdAt)}</Typography>
            </Box>
          ))}
        </Stack>
      </Paper>
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
        <Typography fontWeight={700} sx={{ mb: 1 }}>Changes made by the platform team</Typography>
        {platformLog.length === 0 && <Typography color="text.secondary">No changes yet.</Typography>}
        <Stack divider={<Divider flexItem />}>
          {platformLog.map((entry, index) => (
            <Box key={index} sx={{ py: 1 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                <Typography sx={{ fontSize: 14 }} fontWeight={600}>{entry.action}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(entry.createdAt)}</Typography>
              </Box>
              <Typography variant="caption" color="text.secondary">by {entry.actor || 'unknown'}{entry.details?.reason ? ` · Reason: ${entry.details.reason}` : ''}{entry.details?.username ? ` · User: ${entry.details.username}` : ''}</Typography>
            </Box>
          ))}
        </Stack>
      </Paper>
    </Box>
  );
}

// ---------- Notes ----------
function Notes({ business, canEdit, onSaved }) {
  const [notes, setNotes] = useState(business.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setNotes(business.notes || ''), [business.notes]);
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await platformApi.patch(`/businesses/${business.id}`, { notes });
      onSaved({ ...business, notes }, 'Notes saved.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not save notes.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
      <Typography fontWeight={700}>Private notes</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Only the platform team sees these: agreed pricing, contacts, support history.</Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <TextField multiline minRows={6} fullWidth value={notes} disabled={!canEdit} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Pays yearly by bank transfer. Contact: Ali, 0300 1234567." inputProps={{ maxLength: 5000 }} />
      {canEdit && <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}><Button variant="contained" onClick={save} disabled={saving || notes === (business.notes || '')}>{saving ? 'Saving…' : 'Save notes'}</Button></Box>}
    </Paper>
  );
}

// ---------- Page ----------
export default function PlatformClientDetail() {
  const { businessId } = useParams();
  const { admin, meta } = usePlatformSession();
  const canEdit = isOwner(admin);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('plan');
  const [notice, setNotice] = useState('');
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = useCallback(() => {
    platformApi.get(`/businesses/${businessId}`).then((next) => { setData(next); setError(''); })
      .catch((requestError) => setError(errorMessage(requestError, 'Could not load this business.')));
  }, [businessId]);
  useEffect(() => { load(); }, [load]);

  const onSaved = (_business, message) => { setNotice(message); load(); };

  const suspend = async () => {
    setBusy(true);
    setActionError('');
    try {
      await platformApi.post(`/businesses/${businessId}/suspend`, { reason });
      setSuspendOpen(false);
      setReason('');
      onSaved(null, 'Business suspended. Its users are signed out on their next request.');
    } catch (requestError) {
      setActionError(errorMessage(requestError, 'Could not suspend the business.'));
    } finally {
      setBusy(false);
    }
  };

  const reactivate = async () => {
    setBusy(true);
    try {
      await platformApi.post(`/businesses/${businessId}/reactivate`, {});
      onSaved(null, 'Business reactivated.');
    } catch (requestError) {
      setNotice(errorMessage(requestError, 'Could not reactivate the business.'));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <Alert severity="error">{error} <MuiLink component={Link} to="/platform/clients">Back to clients</MuiLink></Alert>;
  if (!data) return <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}><CircularProgress /></Box>;

  const { business, users } = data;
  const blockedStatus = business.status === 'suspended' || business.status === 'cancelled';

  return (
    <>
      <Breadcrumbs sx={{ mb: 1.5 }}>
        <MuiLink component={Link} to="/platform/clients" underline="hover" color="inherit">Clients</MuiLink>
        <Typography color="text.primary" noWrap>{business.name}</Typography>
      </Breadcrumbs>
      <PageTitle
        title={<Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>{business.name}<StatusChip business={business} size="medium" /></Box>}
        subtitle={`${business.planLabel} plan · ${business.currency} · joined ${formatDate(business.createdAt)}${business.owner ? ` · admin: ${business.owner.username}` : ''}`}
        action={canEdit && (blockedStatus
          ? <Button variant="contained" color="success" startIcon={<CheckCircleOutlineIcon />} onClick={reactivate} disabled={busy}>Reactivate</Button>
          : <Button variant="outlined" color="error" startIcon={<BlockIcon />} onClick={() => { setActionError(''); setSuspendOpen(true); }}>Suspend</Button>)}
      />

      {business.status === 'suspended' && <Alert severity="error" sx={{ mb: 2 }}>Suspended {formatDate(business.suspendedAt)}{business.suspendedReason ? `: ${business.suspendedReason}` : ''}. Nobody at this business can sign in.</Alert>}
      {business.status === 'cancelled' && <Alert severity="warning" sx={{ mb: 2 }}>This account is closed. Nobody at this business can sign in.</Alert>}
      {!blockedStatus && !business.access.allowed && <Alert severity="warning" sx={{ mb: 2 }}>{business.access.code === 'TRIAL_EXPIRED' ? 'Trial ended' : 'Subscription ended'} on {formatDate(business.subscriptionEndsAt)}. Users can't sign in until you extend the end date.</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0,1fr))', md: 'repeat(4, minmax(0,1fr))' }, gap: 2, mb: 3 }}>
        <UsageCard label="Staff accounts" value={business.usage.staff} limit={business.limits.maxStaff} hint="No limit" />
        <UsageCard label="Products" value={business.usage.products} limit={business.limits.maxProducts} hint="No limit" />
        <UsageCard label="Sales, all time" value={business.usage.sales.toLocaleString()} hint={formatAmount(business.usage.salesTotal, business.currency)} />
        <UsageCard label="Last activity" value={timeAgo(business.usage.lastActivityAt)} hint={`${business.usage.customers} customers · ${business.usage.vendors} vendors`} />
      </Box>

      <Tabs value={tab} onChange={(_e, value) => setTab(value)} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="plan" label="Plan & access" />
        <Tab value="users" label={`Users (${users.length})`} />
        <Tab value="details" label="Business details" />
        <Tab value="activity" label="Activity" />
        <Tab value="notes" label="Notes" />
      </Tabs>

      {tab === 'plan' && <PlanAccess business={business} meta={meta} canEdit={canEdit} onSaved={onSaved} />}
      {tab === 'users' && <Users business={business} users={users} onNotice={setNotice} />}
      {tab === 'details' && <Details business={business} canEdit={canEdit} onSaved={onSaved} />}
      {tab === 'activity' && <Activity activity={data.activity} platformLog={data.platformLog} />}
      {tab === 'notes' && <Notes business={business} canEdit={canEdit} onSaved={onSaved} />}

      <Dialog open={suspendOpen} onClose={() => !busy && setSuspendOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Suspend {business.name}?</DialogTitle>
        <DialogContent>
          {actionError && <Alert severity="error" sx={{ mb: 2 }}>{actionError}</Alert>}
          <Typography sx={{ mb: 2 }}>Everyone at this business is signed out and can't sign in until you reactivate it. Their data is kept.</Typography>
          <TextField autoFocus fullWidth multiline minRows={2} label="Reason (shown in your activity log)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Invoice for March unpaid" inputProps={{ maxLength: 500 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSuspendOpen(false)} disabled={busy}>Cancel</Button>
          <Button color="error" variant="contained" onClick={suspend} disabled={busy || !reason.trim()}>{busy ? 'Suspending…' : 'Suspend business'}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={Boolean(notice)} autoHideDuration={4000} onClose={() => setNotice('')} message={notice} />
    </>
  );
}
