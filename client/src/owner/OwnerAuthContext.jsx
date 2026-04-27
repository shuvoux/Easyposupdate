import { createContext, useContext, useEffect, useState } from 'react';
import ownerApi from './ownerApi';

const OwnerAuthContext = createContext(null);

export const OwnerAuthProvider = ({ children }) => {
  const [admin, setAdmin] = useState(() => {
    try { return JSON.parse(localStorage.getItem('owner_admin') || 'null'); } catch { return null; }
  });
  const [loading, setLoading] = useState(!!localStorage.getItem('owner_token'));

  useEffect(() => {
    const token = localStorage.getItem('owner_token');
    if (!token) { setLoading(false); return; }
    ownerApi.get('/auth/me')
      .then((res) => {
        setAdmin(res.data);
        localStorage.setItem('owner_admin', JSON.stringify(res.data));
      })
      .catch(() => {
        localStorage.removeItem('owner_token');
        localStorage.removeItem('owner_admin');
        setAdmin(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (username, password) => {
    const res = await ownerApi.post('/auth/login', { username, password });
    localStorage.setItem('owner_token', res.data.token);
    localStorage.setItem('owner_admin', JSON.stringify(res.data.admin));
    setAdmin(res.data.admin);
    return res.data.admin;
  };

  const logout = () => {
    localStorage.removeItem('owner_token');
    localStorage.removeItem('owner_admin');
    setAdmin(null);
    window.location.href = '/owner/login';
  };

  return (
    <OwnerAuthContext.Provider value={{ admin, loading, login, logout }}>
      {children}
    </OwnerAuthContext.Provider>
  );
};

export const useOwnerAuth = () => {
  const ctx = useContext(OwnerAuthContext);
  if (!ctx) throw new Error('useOwnerAuth must be used inside OwnerAuthProvider');
  return ctx;
};
