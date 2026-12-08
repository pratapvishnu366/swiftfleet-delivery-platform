const { Earnings, Transaction, Partner } = require('../models');
const { ORDER_STATUS } = require('../utils/orderLifecycle');

/**
 * Idempotently records delivery earnings and ledger transactions strictly once
 * after an order reaches DELIVERED status.
 */
async function recordDeliveryEarnings(order) {
  if (!order || order.status !== ORDER_STATUS.DELIVERED || !order.assignedPartnerId) {
    return null;
  }

  // Fast idempotency check
  const existing = await Earnings.findOne({ orderId: order._id });
  if (existing) {
    return { earning: existing, created: false };
  }

  let earning;
  let created = false;
  try {
    earning = await Earnings.create({
      partnerId: order.assignedPartnerId,
      partnerUserId: order.assignedPartnerUserId,
      orderId: order._id,
      orderCode: order.orderCode,
      deliveryFee: order.deliveryFee,
      platformCommission: order.platformCommission,
      netEarning: order.partnerPayout,
      distanceKm: order.distanceKm,
      currency: 'INR',
      ledgerStatus: 'recorded',
      earnedAt: order.timestampsLog?.deliveredAt || new Date(),
    });
    created = true;
  } catch (err) {
    // Handle concurrent duplicate creation gracefully via unique orderId index
    if (err.code === 11000) {
      const duplicate = await Earnings.findOne({ orderId: order._id });
      return { earning: duplicate, created: false };
    }
    throw err;
  }

  // Record ledger transactions idempotently
  const txEntries = [
    {
      referenceCode: `TXN-EARN-${order.orderCode}`,
      userId: order.assignedPartnerUserId,
      partnerId: order.assignedPartnerId,
      businessId: order.businessId,
      orderId: order._id,
      earningId: earning._id,
      type: 'partner_earning',
      direction: 'credit',
      amount: order.partnerPayout,
      description: `Delivery payout recorded for order ${order.orderCode}`,
      status: 'recorded',
    },
    {
      referenceCode: `TXN-COMM-${order.orderCode}`,
      userId: order.businessUserId,
      partnerId: order.assignedPartnerId,
      businessId: order.businessId,
      orderId: order._id,
      earningId: earning._id,
      type: 'platform_commission',
      direction: 'debit',
      amount: order.platformCommission,
      description: `Platform service fee for order ${order.orderCode}`,
      status: 'recorded',
    },
    {
      referenceCode: `TXN-FEE-${order.orderCode}`,
      userId: order.businessUserId,
      partnerId: order.assignedPartnerId,
      businessId: order.businessId,
      orderId: order._id,
      earningId: earning._id,
      type: 'business_charge',
      direction: 'debit',
      amount: order.deliveryFee,
      description: `Delivery fee billed for completed order ${order.orderCode}`,
      status: 'recorded',
    },
  ];

  for (const tx of txEntries) {
    try {
      await Transaction.create(tx);
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }

  // Increment partner summary metrics strictly once
  if (created) {
    await Partner.findByIdAndUpdate(order.assignedPartnerId, {
      $inc: {
        totalEarnings: order.partnerPayout,
        completedDeliveries: 1,
      },
    });
  }

  return { earning, created };
}

module.exports = { recordDeliveryEarnings };
