const { Notification } = require('../models');
const { emitToUser } = require('../sockets/socketManager');

async function createNotification({
  userId,
  role,
  type,
  title,
  message,
  orderId = null,
  metadata = {},
  socketEvent = null,
  socketPayload = null,
}) {
  if (!userId) return null;

  const notification = await Notification.create({
    userId,
    role,
    type,
    title,
    message,
    orderId,
    metadata,
  });

  emitToUser(userId, 'notification_received', notification.toObject());

  if (socketEvent) {
    emitToUser(userId, socketEvent, socketPayload || { notification, orderId, metadata });
  }

  return notification;
}

module.exports = { createNotification };
