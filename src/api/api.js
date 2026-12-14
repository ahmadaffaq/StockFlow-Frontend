import axios from 'axios';

const getApiBaseUrl = () => {
  // Production always talks to the same-origin /api route, which vercel.json
  // forwards to the backend. Calling the backend's own domain directly makes the
  // login cookie a third-party cookie, and Safari/iPhone and many mobile
  // browsers block those ("No token, authorization denied").
  if (import.meta.env.PROD) return '/api';

  // Local development: the Vite proxy handles /api unless a URL is configured.
  const configuredUrl = import.meta.env.VITE_API_URL?.trim();
  if (configuredUrl) return configuredUrl.replace(/\/$/, '');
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
