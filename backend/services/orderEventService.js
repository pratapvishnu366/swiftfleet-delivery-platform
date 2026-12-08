const { OrderEvent } = require('../models');

async function recordOrderEvent({
  orderId,
  orderCode,
  eventType,
  fromStatus = null,
  toStatus = null,
  actorUserId = null,
  actorRole = 'system',
  note = '',
  metadata = {},
}) {
  return OrderEvent.create({
    orderId,
    orderCode,
    eventType,
    fromStatus,
    toStatus,
    actorUserId,
    actorRole,
    note,
    metadata,
    timestamp: new Date(),
  });
}

module.exports = { recordOrderEvent };
