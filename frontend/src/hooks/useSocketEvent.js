import { useEffect } from 'react';
import { useNotifications } from '../context/NotificationContext';

/**
 * Reusable hook to subscribe cleanly to any Socket.IO event
 * managed by NotificationContext.
 */
export function useSocketEvent(eventName, handler) {
  const { socket } = useNotifications();

  useEffect(() => {
    if (!socket || !eventName || typeof handler !== 'function') return;
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }, [socket, eventName, handler]);
}
