import axios from 'axios';

const ownerApi = axios.create({
  baseURL: '/api/platform',
  timeout: 15000,
});

ownerApi.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('owner_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

ownerApi.interceptors.response.use(
  (r) => r,
  (err) => {
    if (typeof window !== 'undefined' && err.response && err.response.status === 401) {
      localStorage.removeItem('owner_token');
      localStorage.removeItem('owner_admin');
      if (!window.location.pathname.endsWith('/owner/login')) {
        window.location.href = '/owner/login';
      }
    }
    return Promise.reject(err);
  }
);

export default ownerApi;
