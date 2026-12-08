import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sf_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise = null;

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true, timeout: 15000 })
      .then((res) => {
        const newToken = res.data?.token;
        if (!newToken) throw new Error('Missing access token in refresh response');
        localStorage.setItem('sf_token', newToken);
        window.dispatchEvent(new CustomEvent('sf:token-refreshed', { detail: { token: newToken } }));
        return newToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config || {};
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const url = originalRequest.url || '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh');

    if (status === 401 && code === 'TOKEN_EXPIRED' && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      try {
        const newToken = await refreshAccessToken();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch {
        localStorage.removeItem('sf_token');
        window.dispatchEvent(new CustomEvent('sf:session-expired'));
        return Promise.reject(error);
      }
    }

    if (
      (status === 401 && ['TOKEN_EXPIRED', 'INVALID_TOKEN', 'SESSION_REVOKED'].includes(code)) ||
      (status === 403 && code === 'ACCOUNT_SUSPENDED')
    ) {
      if (!isAuthEndpoint) {
        localStorage.removeItem('sf_token');
        window.dispatchEvent(new CustomEvent('sf:session-expired', { detail: { code } }));
      }
    }

    return Promise.reject(error);
  }
);

export function getApiBaseOrigin() {
  if (API_BASE_URL.startsWith('http')) {
    return API_BASE_URL.replace(/\/api\/?$/, '');
  }
  return window.location.origin;
}

export default api;
