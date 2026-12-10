import axios from 'axios';

const getApiBaseUrl = () => {
  const configuredUrl = import.meta.env.VITE_API_URL?.trim();
  if (configuredUrl) return configuredUrl.replace(/\/$/, '');

  // Use the Vite proxy during local development and same-origin API routes in
  // production. Deployments with a separate API host should set VITE_API_URL.
  return '/api';
};

const API = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 60000,
  withCredentials: true,
});

// The platform owner can suspend a business or its subscription can end while
// someone is signed in. Send them to the sign-in page with the reason instead
// of leaving every screen failing.
const ACCESS_ENDED_CODES = ['BUSINESS_SUSPENDED', 'BUSINESS_CANCELLED', 'TRIAL_EXPIRED', 'SUBSCRIPTION_EXPIRED'];
export const ACCESS_NOTICE_KEY = 'stockflow:access-notice';

API.interceptors.response.use(undefined, (error) => {
  const data = error?.response?.data;
  if (error?.response?.status === 403 && ACCESS_ENDED_CODES.includes(data?.code)) {
    try { sessionStorage.setItem(ACCESS_NOTICE_KEY, data.message || 'Your business account is unavailable.'); } catch { /* storage unavailable */ }
    const path = window.location.pathname;
    if (!path.startsWith('/login') && !path.startsWith('/platform')) window.location.assign('/login');
  }
  return Promise.reject(error);
});

export default API;
