import axios from 'axios';

// Separate axios instance for the owner panel. Uses its own token,
// so a logged-in tenant user can't leak credentials into platform calls.
const API_BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api/platform`
  : '/api/platform';

const ownerApi = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
});

ownerApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('owner_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

ownerApi.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response && err.response.status === 401) {
      localStorage.removeItem('owner_token');
      localStorage.removeItem('owner_admin');
      if (typeof window !== 'undefined' && !window.location.pathname.endsWith('/owner/login')) {
        window.location.href = '/owner/login';
      }
    }
    return Promise.reject(err);
  }
);

export default ownerApi;
