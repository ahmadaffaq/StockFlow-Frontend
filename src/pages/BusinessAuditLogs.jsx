import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import API from '../api/api';
import RefreshIcon from '@mui/icons-material/Refresh';

const BusinessAuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await API.get('/business/audit-logs');
      const rows = Array.isArray(response.data) ? response.data : response.data?.logs || response.data?.auditLogs;
      setLogs(Array.isArray(rows) ? rows : []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load audit history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadLogs(); }, [loadLogs]);

  return (
    <Box sx={{ py: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" component="h1" fontWeight={700} gutterBottom>Business audit history</Typography>
          <Typography color="text.secondary">Review recent API changes and who made them.</Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={loadLogs} disabled={loading}>Refresh</Button>
      </Box>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {loading ? <CircularProgress /> : (
        <TableContainer component={Paper}>
          <Table>
            <TableHead><TableRow>
              <TableCell>Date</TableCell><TableCell>Action</TableCell><TableCell>Resource</TableCell><TableCell>Record ID</TableCell><TableCell>Actor</TableCell><TableCell>HTTP</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {logs.map((log, index) => (
                <TableRow key={log._id || log.id || index}>
                  <TableCell>{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</TableCell>
                  <TableCell>{log.action || log.event || log.type || '—'}</TableCell>
                  <TableCell>{log.resource || '—'}</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace' }}>{log.resourceId || '—'}</TableCell>
                  <TableCell>{log.actorId?.username || log.actorId?.email || log.actor?.username || (typeof log.actorId === 'string' ? log.actorId.slice(-8) : '—')}</TableCell>
                  <TableCell>{log.statusCode ?? '—'}</TableCell>
                </TableRow>
              ))}
              {!logs.length && <TableRow><TableCell colSpan={6} align="center">No audit entries found.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
};

export default BusinessAuditLogs;
