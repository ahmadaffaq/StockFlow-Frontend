import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import API from '../api/api';

const getApiErrorMessage = (error, fallback) => {
  const data = error?.response?.data;
  const message = typeof data?.message === 'string' ? data.message.trim()
    : typeof data?.error === 'string' ? data.error.trim()
      : Array.isArray(data?.errors) ? data.errors.map((item) => item?.message || item).filter(Boolean).join('. ')
        : '';
  if (message) {
    if (error.response?.status === 400 && message.toLowerCase() === 'invalid credentials') {
      return 'Username or password is incorrect. Check your details and try again.';
    }
    return message;
  }
  if (error?.response?.status === 400) return 'The login request was rejected. Check your username and password and try again.';
  return fallback;
};

export const restoreSession = createAsyncThunk('auth/restoreSession', async (_, { rejectWithValue }) => {
  const endpoint = import.meta.env.VITE_AUTH_SESSION_ENDPOINT;
  if (!endpoint) return rejectWithValue({ unavailable: true, message: 'Backend session-check endpoint is not configured.' });
  try {
    const baseUrlIncludesApi = API.defaults.baseURL?.replace(/\/$/, '').endsWith('/api');
    const requestPath = baseUrlIncludesApi ? endpoint.replace(/^\/api(?=\/)/, '') : endpoint;
    const response = await API.get(requestPath);
    if (!response.data?.user) return rejectWithValue('Session response did not include a user.');
    return response.data.user;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Could not restore session.');
  }
});

export const loginUser = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const response = await API.post('/auth/login', credentials);
    if (!response.data?.user) return rejectWithValue('Login response did not include a user.');
    return response.data.user;
  } catch (error) {
    return rejectWithValue(getApiErrorMessage(error, 'Login failed. Please try again.'));
  }
});

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  try {
    await API.post('/auth/logout');
  } finally {
    // HttpOnly cookies cannot be cleared from JavaScript; the backend logout
    // route is responsible for expiring the cookie.
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState: { user: null, isAuthenticated: false, role: null, status: 'checking', error: null },
  reducers: {
    clearAuth(state) {
      state.user = null;
      state.isAuthenticated = false;
      state.role = null;
      state.status = 'idle';
      state.error = null;
    },
    clearAuthError(state) { state.error = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(restoreSession.pending, (state) => { state.status = 'checking'; state.error = null; })
      .addCase(restoreSession.fulfilled, (state, action) => {
        state.user = action.payload;
        state.role = action.payload.role || null;
        state.isAuthenticated = true;
        state.status = 'succeeded';
      })
      .addCase(restoreSession.rejected, (state, action) => {
        state.user = null;
        state.role = null;
        state.isAuthenticated = false;
        state.status = action.payload?.unavailable ? 'unavailable' : 'idle';
        state.error = action.payload?.message || null;
      })
      .addCase(loginUser.pending, (state) => { state.status = 'loading'; state.error = null; })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.role = action.payload.role || null;
        state.isAuthenticated = true;
        state.status = 'succeeded';
        state.error = null;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.user = null;
        state.role = null;
        state.isAuthenticated = false;
        state.status = 'failed';
        state.error = action.payload || 'Login failed';
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null; state.role = null; state.isAuthenticated = false; state.status = 'idle'; state.error = null;
      })
      .addCase(logoutUser.rejected, (state) => {
        state.user = null; state.role = null; state.isAuthenticated = false; state.status = 'idle'; state.error = null;
      });
  },
});

export const { clearAuth, clearAuthError } = authSlice.actions;
export const selectUser = (state) => state.auth.user;
export const selectIsAuthenticated = (state) => state.auth.isAuthenticated;
export const selectRole = (state) => state.auth.role;
export const selectAuthStatus = (state) => state.auth.status;
export const selectAuthError = (state) => state.auth.error;
export const selectIsAdmin = (state) => state.auth.role === 'admin';
export const selectIsSeller = (state) => state.auth.role === 'staff';
export default authSlice.reducer;
