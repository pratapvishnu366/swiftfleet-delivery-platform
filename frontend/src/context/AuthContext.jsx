import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { disconnectSocket } from '../services/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [accountState, setAccountState] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('sf_token'));
  const [loading, setLoading] = useState(true);

  const clearAuthState = useCallback(() => {
    localStorage.removeItem('sf_token');
    setToken(null);
    setUser(null);
    setProfile(null);
    setAccountState(null);
    disconnectSocket();
  }, []);

  const fetchProfile = useCallback(async () => {
    const storedToken = localStorage.getItem('sf_token');
    if (!storedToken) {
      setUser(null);
      setProfile(null);
      setAccountState(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/auth/profile');
      setUser(data.user);
      setProfile(data.profile || null);
      setAccountState(data.accountState || null);
      return data;
    } catch {
      clearAuthState();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearAuthState]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    const handleRefreshed = (event) => {
      if (event.detail?.token) {
        setToken(event.detail.token);
      }
    };
    const handleExpired = (event) => {
      clearAuthState();
      const msg =
        event.detail?.code === 'ACCOUNT_SUSPENDED'
          ? 'Your account has been suspended by an administrator.'
          : 'Your session has expired. Please log in again.';
      toast.error(msg);
    };
    window.addEventListener('sf:token-refreshed', handleRefreshed);
    window.addEventListener('sf:session-expired', handleExpired);
    return () => {
      window.removeEventListener('sf:token-refreshed', handleRefreshed);
      window.removeEventListener('sf:session-expired', handleExpired);
    };
  }, [clearAuthState]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('sf_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setProfile(data.profile || null);
    setAccountState(data.accountState || null);
    return data;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('sf_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setProfile(data.profile || null);
    setAccountState(data.accountState || null);
    return data;
  };

  const changePassword = async (currentPassword, newPassword) => {
    const { data } = await api.patch('/auth/change-password', {
      currentPassword,
      newPassword,
    });
    if (data.token) {
      localStorage.setItem('sf_token', data.token);
      setToken(data.token);
    }
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Clear local state regardless
    } finally {
      clearAuthState();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        accountState,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        logout,
        changePassword,
        refreshProfile: fetchProfile,
        setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
