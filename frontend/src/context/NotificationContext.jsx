import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';
import { useAuth } from './AuthContext';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user, token, isAuthenticated, refreshProfile } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const { data } = await api.get('/notifications?limit=25');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore transient error
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      disconnectSocket();
      setSocket(null);
      setConnected(false);
      return;
    }

    const sock = connectSocket(token);
    setSocket(sock);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    const onNotification = (notif) => {
      if (notif?._id) {
        setNotifications((prev) => [notif, ...prev.filter((n) => n._id !== notif._id)].slice(0, 30));
        setUnreadCount((c) => c + 1);
      }
      if (notif?.title) {
        toast(notif.title, { icon: '🔔' });
      }
    };

    const onVerificationUpdated = () => {
      refreshProfile();
      window.dispatchEvent(new CustomEvent('sf:data-refresh'));
    };

    const onOrderChange = () => {
      window.dispatchEvent(new CustomEvent('sf:data-refresh'));
    };

    sock.on('connect', onConnect);
    sock.on('disconnect', onDisconnect);
    sock.on('notification_received', onNotification);
    sock.on('new_delivery_request', onOrderChange);
    sock.on('delivery_accepted', onOrderChange);
    sock.on('delivery_rejected', onOrderChange);
    sock.on('order_status_updated', onOrderChange);
    sock.on('delivery_completed', onOrderChange);
    sock.on('verification_updated', onVerificationUpdated);

    if (sock.connected) setConnected(true);

    return () => {
      sock.off('connect', onConnect);
      sock.off('disconnect', onDisconnect);
      sock.off('notification_received', onNotification);
      sock.off('new_delivery_request', onOrderChange);
      sock.off('delivery_accepted', onOrderChange);
      sock.off('delivery_rejected', onOrderChange);
      sock.off('order_status_updated', onOrderChange);
      sock.off('delivery_completed', onOrderChange);
      sock.off('verification_updated', onVerificationUpdated);
    };
  }, [isAuthenticated, token, user?.id, refreshProfile]);

  const markAsRead = async (id) => {
    try {
      const { data } = await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount(data.unreadCount ?? Math.max(0, unreadCount - 1));
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        socket,
        connected,
        fetchNotifications,
        markAsRead,
        markAllRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
