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

export default API;
