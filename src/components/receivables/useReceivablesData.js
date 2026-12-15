import { useCallback, useEffect, useState } from 'react';
import API from '../../api/api';

// Loads what the receivables pages need: registered customers, the sales the
// user may see (the server already limits staff to their own sales) and, for
// admins, the seller list for the seller filter.
export default function useReceivablesData(authUser) {
  const isAdmin = authUser?.role === 'admin';
  const [customers, setCustomers] = useState([]);
  const [sales, setSales] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    setWarning('');
    const [customersResult, salesResult, sellersResult] = await Promise.allSettled([
      API.get('/customers'),
      API.get('/sales'),
      isAdmin ? API.get('/users/sellers') : Promise.resolve({ data: [] }),
    ]);

    if (customersResult.status === 'rejected' && salesResult.status === 'rejected') {
      const reason = customersResult.reason;
      setError(reason?.response?.data?.message || 'Could not load customer balances. Please try again.');
      setLoading(false);
      return;
    }
    const list = (result) => (result.status === 'fulfilled' && Array.isArray(result.value?.data) ? result.value.data : []);
    setCustomers(list(customersResult));
    setSales(list(salesResult));
    setSellers(list(sellersResult));
    if (customersResult.status === 'rejected') setWarning('Registered customers could not be loaded; only walk-in balances are shown.');
    else if (salesResult.status === 'rejected') setWarning('Invoices could not be loaded, so aging and days overdue are not available.');
    setLoading(false);
  }, [isAdmin]);

  useEffect(() => { reload(); }, [reload]);

  return { customers, sales, sellers, loading, error, warning, reload, isAdmin };
}
