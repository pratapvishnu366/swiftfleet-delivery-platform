const crypto = require('crypto');
const {
  Order,
  Partner,
  Business,
  OrderEvent,
  PartnerLocation,
  Review,
  Dispute,
  AuditLog,
} = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const {
  ORDER_STATUS,
  PARTNER_TRANSITIONS,
  CANCELLABLE_BY_BUSINESS,
  TERMINAL_STATUSES,
} = require('../utils/orderLifecycle');
const { calculateDistanceKm } = require('../utils/geo');
const { isAdult } = require('../utils/age');
const { recordOrderEvent } = require('../services/orderEventService');
const { createNotification } = require('../services/notificationService');
const { recordDeliveryEarnings } = require('../services/earningsService');
const {
  clearOfferTimer,
  offerToNextPartner,
} = require('../services/matchingService');
const { emitToOrder, emitToUser, emitToRole } = require('../sockets/socketManager');

const ORDER_POPULATE = [
  { path: 'businessId', select: 'companyName contactPerson address businessCategory' },
  { path: 'businessUserId', select: 'name phone email' },
  {
    path: 'assignedPartnerId',
    select: 'vehicleType vehicleNumber ratingAverage ratingCount lastKnownLocation locationUpdatedAt userId',
    populate: { path: 'userId', select: 'name phone email' },
  },
];

const getOrders = asyncHandler(async (req, res) => {
  const { status, search, page = 1, limit = 15 } = req.query;
  const filter = {};

  if (req.user.role === 'business') {
    filter.businessUserId = req.user._id;
  } else if (req.user.role === 'partner') {
    filter.assignedPartnerUserId = req.user._id;
  }

  if (status && status !== 'ALL') {
    filter.status = status;
  }
  if (search && search.trim()) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$or = [
      { orderCode: regex },
      { 'recipient.name': regex },
      { 'pickup.address': regex },
      { 'drop.address': regex },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate(ORDER_POPULATE),
    Order.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    orders,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

const getAvailableOrders = asyncHandler(async (req, res) => {
  const partner = await Partner.findOne({ userId: req.user._id });
  if (!partner) {
    throw new AppError('Partner profile not found.', 404, 'PARTNER_NOT_FOUND');
  }

  if (partner.verificationStatus !== 'approved') {
    return res.status(200).json({
      success: true,
      eligible: false,
      reason: 'Complete identity verification and await administrator approval to receive requests.',
      orders: [],
    });
  }

  if (!isAdult(partner.dateOfBirth, 18)) {
    return res.status(200).json({
      success: true,
      eligible: false,
      reason: 'Partner must be at least 18 years old.',
      orders: [],
    });
  }

  if (partner.currentOrderId) {
    return res.status(200).json({
      success: true,
      eligible: false,
      reason: 'Complete your active delivery before accepting a new request.',
      orders: [],
    });
  }

  if (!partner.isOnline) {
    return res.status(200).json({
      success: true,
      eligible: false,
      reason: 'Switch your availability status to Online to receive nearby delivery requests.',
      orders: [],
    });
  }

  const partnerCoords = partner.lastKnownLocation?.coordinates;
  if (!partnerCoords || partnerCoords.length !== 2) {
    return res.status(200).json({
      success: true,
      eligible: false,
      reason: 'Update your current location to discover nearby orders.',
      orders: [],
    });
  }

  // Orders directly offered to this partner OR unassigned searching orders within radius
  const candidateOrders = await Order.find({
    status: ORDER_STATUS.SEARCHING_FOR_PARTNER,
    assignedPartnerId: null,
    'matching.rejectedPartnerIds': { $ne: partner._id },
    $or: [
      { 'matching.currentOfferPartnerId': partner._id },
      { 'matching.currentOfferPartnerId': null },
      { 'matching.offerExpiresAt': { $lt: new Date() } },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(30)
    .populate('businessId', 'companyName businessCategory');

  const enriched = candidateOrders
    .map((order) => {
      const distanceToPickupKm = calculateDistanceKm(
        partnerCoords,
        order.pickup.location.coordinates
      );
      const isDirectOffer =
        order.matching?.currentOfferPartnerId?.toString() === partner._id.toString();
      const maxRadius = order.matching?.searchRadiusKm || 15;
      return {
        ...order.toObject(),
        distanceToPickupKm,
        isDirectOffer,
        withinRadius: distanceToPickupKm <= maxRadius,
      };
    })
    .filter((o) => o.isDirectOffer || o.withinRadius)
    .sort((a, b) => {
      if (a.isDirectOffer !== b.isDirectOffer) return a.isDirectOffer ? -1 : 1;
      return a.distanceToPickupKm - b.distanceToPickupKm;
    });

  res.status(200).json({
    success: true,
    eligible: true,
    orders: enriched,
  });
});

const getOrderById = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate(ORDER_POPULATE);
  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }

  const userId = req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  const isOwnerBusiness =
    req.user.role === 'business' && order.businessUserId?._id?.toString() === userId;
  const isAssignedPartner =
    req.user.role === 'partner' && order.assignedPartnerUserId?.toString() === userId;

  let isOfferedPartner = false;
  if (req.user.role === 'partner' && !isAssignedPartner) {
    const partner = await Partner.findOne({ userId: req.user._id }).select('_id verificationStatus');
    if (
      partner &&
      partner.verificationStatus === 'approved' &&
      order.status === ORDER_STATUS.SEARCHING_FOR_PARTNER &&
      !order.assignedPartnerId
    ) {
      isOfferedPartner = true;
    }
  }

  if (!isAdmin && !isOwnerBusiness && !isAssignedPartner && !isOfferedPartner) {
    throw new AppError('You are not authorized to inspect this order.', 403, 'FORBIDDEN');
  }

  const isTerminal = TERMINAL_STATUSES.includes(order.status);

  const [events, locationHistory, review, disputes] = await Promise.all([
    OrderEvent.find({ orderId: order._id })
      .sort({ timestamp: 1 })
      .populate('actorUserId', 'name role'),
    isTerminal && !isAdmin
      ? Promise.resolve([])
      : PartnerLocation.find({ orderId: order._id })
          .sort({ recordedAt: -1 })
          .limit(25),
    Review.findOne({ orderId: order._id }),
    Dispute.find({ orderId: order._id }).sort({ createdAt: -1 }),
  ]);

  // Privacy guard: never expose a partner's live current location once a delivery is completed/cancelled
  const safeOrder = order.toObject();
  if (isTerminal && safeOrder.assignedPartnerId) {
    delete safeOrder.assignedPartnerId.lastKnownLocation;
    delete safeOrder.assignedPartnerId.locationUpdatedAt;
  }

  res.status(200).json({
    success: true,
    order: safeOrder,
    events,
    locationHistory: locationHistory.reverse(),
    review,
    disputes,
  });
});

const acceptOrder = asyncHandler(async (req, res) => {
  const partner = await Partner.findOne({ userId: req.user._id });
  if (!partner) {
    throw new AppError('Partner profile not found.', 404, 'PARTNER_NOT_FOUND');
  }

  if (partner.verificationStatus !== 'approved') {
    throw new AppError('Only verified partners can accept delivery requests.', 403, 'NOT_VERIFIED');
  }
  if (!isAdult(partner.dateOfBirth, 18)) {
    throw new AppError('Partners must be at least 18 years old.', 403, 'UNDERAGE_PARTNER');
  }
  if (!partner.isOnline) {
    throw new AppError('You must be online to accept delivery requests.', 400, 'PARTNER_OFFLINE');
  }

  // Step 1: Atomically lock the partner so they cannot accept two conflicting orders simultaneously
  const claimedPartner = await Partner.findOneAndUpdate(
    {
      _id: partner._id,
      verificationStatus: 'approved',
      isOnline: true,
      isAvailable: true,
      currentOrderId: null,
    },
    {
      $set: {
        isAvailable: false,
        currentOrderId: req.params.id,
      },
    },
    { new: true }
  );

  if (!claimedPartner) {
    throw new AppError(
      'You already have an active delivery or are unavailable to accept another order.',
      409,
      'PARTNER_CONFLICT'
    );
  }

  // Step 2: Atomically claim the order only if still unassigned and open
  const now = new Date();
  let claimedOrder = null;
  try {
    claimedOrder = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        status: { $in: [ORDER_STATUS.CREATED, ORDER_STATUS.SEARCHING_FOR_PARTNER] },
        assignedPartnerId: null,
        'matching.rejectedPartnerIds': { $ne: partner._id },
      },
      {
        $set: {
          status: ORDER_STATUS.ASSIGNED,
          assignedPartnerId: partner._id,
          assignedPartnerUserId: req.user._id,
          'timestampsLog.assignedAt': now,
          'matching.currentOfferPartnerId': null,
          'matching.offerExpiresAt': null,
        },
      },
      { new: true }
    );
  } catch (err) {
    // Roll back partner lock on any error
    await Partner.findOneAndUpdate(
      { _id: partner._id, currentOrderId: req.params.id },
      { $set: { isAvailable: true, currentOrderId: null } }
    );
    throw err;
  }

  if (!claimedOrder) {
    // Roll back partner lock because another partner won the race or order was cancelled
    await Partner.findOneAndUpdate(
      { _id: partner._id, currentOrderId: req.params.id },
      { $set: { isAvailable: true, currentOrderId: null } }
    );
    throw new AppError(
      'This delivery request has already been accepted by another partner or is no longer available.',
      409,
      'ORDER_ALREADY_ASSIGNED'
    );
  }

  clearOfferTimer(claimedOrder._id);

  await recordOrderEvent({
    orderId: claimedOrder._id,
    orderCode: claimedOrder.orderCode,
    eventType: 'ORDER_ACCEPTED',
    fromStatus: ORDER_STATUS.SEARCHING_FOR_PARTNER,
    toStatus: ORDER_STATUS.ASSIGNED,
    actorUserId: req.user._id,
    actorRole: 'partner',
    note: `Delivery accepted by ${req.user.name} (${partner.vehicleType}).`,
  });

  const populatedOrder = await Order.findById(claimedOrder._id).populate(ORDER_POPULATE);

  await createNotification({
    userId: claimedOrder.businessUserId,
    role: 'business',
    type: 'delivery_accepted',
    title: `Partner Assigned: ${claimedOrder.orderCode}`,
    message: `${req.user.name} accepted your delivery request and is heading to pickup.`,
    orderId: claimedOrder._id,
    metadata: {
      orderCode: claimedOrder.orderCode,
      partnerName: req.user.name,
      vehicleType: partner.vehicleType,
      vehicleNumber: partner.vehicleNumber,
    },
    socketEvent: 'delivery_accepted',
    socketPayload: { order: populatedOrder.toObject() },
  });

  emitToOrder(claimedOrder._id, 'order_status_updated', {
    orderId: claimedOrder._id.toString(),
    orderCode: claimedOrder.orderCode,
    status: ORDER_STATUS.ASSIGNED,
    order: populatedOrder.toObject(),
  });
  emitToRole('admin', 'order_status_updated', {
    orderId: claimedOrder._id.toString(),
    orderCode: claimedOrder.orderCode,
    status: ORDER_STATUS.ASSIGNED,
  });

  res.status(200).json({
    success: true,
    message: `Order ${claimedOrder.orderCode} assigned to you.`,
    order: populatedOrder,
  });
});

const rejectOrder = asyncHandler(async (req, res) => {
  const partner = await Partner.findOne({ userId: req.user._id });
  if (!partner) {
    throw new AppError('Partner profile not found.', 404, 'PARTNER_NOT_FOUND');
  }

  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }
  if (order.status !== ORDER_STATUS.SEARCHING_FOR_PARTNER || order.assignedPartnerId) {
    throw new AppError('Order is no longer available to reject.', 400, 'ORDER_NOT_OPEN');
  }

  const reason = req.body.reason?.trim() || 'Declined by delivery partner';
  const wasCurrentOffer =
    order.matching?.currentOfferPartnerId?.toString() === partner._id.toString();

  await Order.findByIdAndUpdate(order._id, {
    $addToSet: { 'matching.rejectedPartnerIds': partner._id },
    ...(wasCurrentOffer
      ? {
          $set: {
            'matching.currentOfferPartnerId': null,
            'matching.offerExpiresAt': null,
          },
        }
      : {}),
  });

  if (wasCurrentOffer) {
    clearOfferTimer(order._id);
  }

  await recordOrderEvent({
    orderId: order._id,
    orderCode: order.orderCode,
    eventType: 'ORDER_REJECTED',
    fromStatus: order.status,
    toStatus: order.status,
    actorUserId: req.user._id,
    actorRole: 'partner',
    note: `Partner ${req.user.name} declined request: ${reason}`,
  });

  emitToUser(order.businessUserId, 'delivery_rejected', {
    orderId: order._id.toString(),
    orderCode: order.orderCode,
    partnerName: req.user.name,
    reason,
  });

  // Immediately re-offer to next suitable nearby partner
  let nextMatch = null;
  if (wasCurrentOffer) {
    nextMatch = await offerToNextPartner(order._id);
  }

  res.status(200).json({
    success: true,
    message: 'Delivery request declined.',
    reoffered: Boolean(nextMatch?.offeredPartner),
  });
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const { status: nextStatus, deliveryNotes, recipientReceivedBy } = req.body;

  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }

  if (order.assignedPartnerUserId?.toString() !== req.user._id.toString()) {
    throw new AppError(
      'Only the assigned delivery partner can update delivery status.',
      403,
      'NOT_ASSIGNED_PARTNER'
    );
  }

  if (TERMINAL_STATUSES.includes(order.status)) {
    throw new AppError(
      `Order is already ${order.status} and cannot be reopened or modified.`,
      400,
      'TERMINAL_STATUS'
    );
  }

  const expectedNext = PARTNER_TRANSITIONS[order.status];
  if (!expectedNext || nextStatus !== expectedNext) {
    throw new AppError(
      `Invalid status transition from ${order.status} to ${nextStatus}. Expected ${expectedNext || 'none'}.`,
      400,
      'INVALID_STATUS_TRANSITION'
    );
  }

  const now = new Date();
  const timestampFieldMap = {
    [ORDER_STATUS.PICKED_UP]: 'timestampsLog.pickedUpAt',
    [ORDER_STATUS.IN_TRANSIT]: 'timestampsLog.inTransitAt',
    [ORDER_STATUS.DELIVERED]: 'timestampsLog.deliveredAt',
  };

  const setUpdates = {
    status: nextStatus,
    [timestampFieldMap[nextStatus]]: now,
  };

  if (nextStatus === ORDER_STATUS.DELIVERED) {
    setUpdates['deliveryConfirmation.notes'] = deliveryNotes?.trim() || 'Delivered to recipient';
    setUpdates['deliveryConfirmation.recipientReceivedBy'] =
      recipientReceivedBy?.trim() || order.recipient.name;
    setUpdates['deliveryConfirmation.confirmedAt'] = now;
  }

  // Atomic conditional status transition prevents duplicate deliveries/earnings
  const previousStatus = order.status;
  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      status: previousStatus,
      assignedPartnerUserId: req.user._id,
    },
    { $set: setUpdates },
    { new: true }
  );

  if (!updatedOrder) {
    throw new AppError('Order status was already updated concurrently.', 409, 'CONCURRENT_UPDATE');
  }

  await recordOrderEvent({
    orderId: updatedOrder._id,
    orderCode: updatedOrder.orderCode,
    eventType: 'STATUS_CHANGED',
    fromStatus: previousStatus,
    toStatus: nextStatus,
    actorUserId: req.user._id,
    actorRole: 'partner',
    note:
      nextStatus === ORDER_STATUS.DELIVERED
        ? `Order delivered (${updatedOrder.deliveryConfirmation.recipientReceivedBy}).`
        : `Order status updated to ${nextStatus.replace(/_/g, ' ')}.`,
  });

  let earningRecord = null;
  if (nextStatus === ORDER_STATUS.DELIVERED) {
    // Release partner back to available pool
    await Partner.findOneAndUpdate(
      { _id: updatedOrder.assignedPartnerId, currentOrderId: updatedOrder._id },
      { $set: { currentOrderId: null, isAvailable: true } }
    );

    await Business.findByIdAndUpdate(updatedOrder.businessId, {
      $inc: { completedOrders: 1 },
    });

    // Record earnings strictly once (idempotent)
    const earningResult = await recordDeliveryEarnings(updatedOrder);
    earningRecord = earningResult?.earning || null;

    await createNotification({
      userId: updatedOrder.businessUserId,
      role: 'business',
      type: 'delivery_completed',
      title: `Delivered: ${updatedOrder.orderCode}`,
      message: `Package delivered to ${updatedOrder.deliveryConfirmation.recipientReceivedBy} by ${req.user.name}.`,
      orderId: updatedOrder._id,
      metadata: { orderCode: updatedOrder.orderCode, deliveredAt: now.toISOString() },
      socketEvent: 'delivery_completed',
      socketPayload: {
        orderId: updatedOrder._id.toString(),
        orderCode: updatedOrder.orderCode,
        status: ORDER_STATUS.DELIVERED,
      },
    });

    await createNotification({
      userId: req.user._id,
      role: 'partner',
      type: 'delivery_completed',
      title: `Earnings Recorded: ₹${updatedOrder.partnerPayout}`,
      message: `Order ${updatedOrder.orderCode} completed. ₹${updatedOrder.partnerPayout} added to your earnings ledger.`,
      orderId: updatedOrder._id,
      metadata: { orderCode: updatedOrder.orderCode, netEarning: updatedOrder.partnerPayout },
      socketEvent: 'delivery_completed',
      socketPayload: {
        orderId: updatedOrder._id.toString(),
        orderCode: updatedOrder.orderCode,
        netEarning: updatedOrder.partnerPayout,
      },
    });
  } else {
    await createNotification({
      userId: updatedOrder.businessUserId,
      role: 'business',
      type: 'order_status_updated',
      title: `Order ${updatedOrder.orderCode}: ${nextStatus.replace(/_/g, ' ')}`,
      message: `${req.user.name} marked your delivery as ${nextStatus.replace(/_/g, ' ')}.`,
      orderId: updatedOrder._id,
      metadata: { orderCode: updatedOrder.orderCode, status: nextStatus },
      socketEvent: 'order_status_updated',
      socketPayload: {
        orderId: updatedOrder._id.toString(),
        orderCode: updatedOrder.orderCode,
        status: nextStatus,
      },
    });
  }

  const populatedOrder = await Order.findById(updatedOrder._id).populate(ORDER_POPULATE);

  emitToOrder(updatedOrder._id, 'order_status_updated', {
    orderId: updatedOrder._id.toString(),
    orderCode: updatedOrder.orderCode,
    status: nextStatus,
    order: populatedOrder.toObject(),
  });
  emitToRole('admin', 'order_status_updated', {
    orderId: updatedOrder._id.toString(),
    orderCode: updatedOrder.orderCode,
    status: nextStatus,
  });

  res.status(200).json({
    success: true,
    message: `Order status updated to ${nextStatus.replace(/_/g, ' ')}.`,
    order: populatedOrder,
    earning: earningRecord,
  });
});

const cancelOrder = asyncHandler(async (req, res) => {
  const reason = req.body.reason?.trim() || 'Cancelled by requester';
  const order = await Order.findById(req.params.id);

  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }

  if (TERMINAL_STATUSES.includes(order.status)) {
    throw new AppError(`Cannot cancel an order that is already ${order.status}.`, 400, 'TERMINAL_STATUS');
  }

  if (req.user.role === 'business') {
    if (order.businessUserId.toString() !== req.user._id.toString()) {
      throw new AppError('You can only cancel your own orders.', 403, 'FORBIDDEN');
    }
    if (!CANCELLABLE_BY_BUSINESS.includes(order.status)) {
      throw new AppError(
        'Orders cannot be cancelled after pickup has occurred. Please raise a dispute instead.',
        400,
        'CANNOT_CANCEL_AFTER_PICKUP'
      );
    }
  } else if (req.user.role !== 'admin') {
    throw new AppError('Only the business owner or an administrator can cancel orders.', 403, 'FORBIDDEN');
  }

  const previousStatus = order.status;
  const assignedPartnerId = order.assignedPartnerId;
  const assignedPartnerUserId = order.assignedPartnerUserId;

  clearOfferTimer(order._id);

  const cancelledOrder = await Order.findOneAndUpdate(
    { _id: order._id, status: { $nin: TERMINAL_STATUSES } },
    {
      $set: {
        status: ORDER_STATUS.CANCELLED,
        'timestampsLog.cancelledAt': new Date(),
        'matching.currentOfferPartnerId': null,
        'matching.offerExpiresAt': null,
        'cancellation.reason': reason,
        'cancellation.cancelledByUserId': req.user._id,
        'cancellation.cancelledByRole': req.user.role,
      },
    },
    { new: true }
  );

  if (!cancelledOrder) {
    throw new AppError('Order could not be cancelled because it already completed.', 409, 'CANCEL_CONFLICT');
  }

  if (assignedPartnerId) {
    await Partner.findOneAndUpdate(
      { _id: assignedPartnerId, currentOrderId: order._id },
      { $set: { currentOrderId: null, isAvailable: true } }
    );

    await createNotification({
      userId: assignedPartnerUserId,
      role: 'partner',
      type: 'order_cancelled',
      title: `Order Cancelled: ${order.orderCode}`,
      message: `Order ${order.orderCode} was cancelled (${reason}). You are now available for new requests.`,
      orderId: order._id,
      socketEvent: 'order_status_updated',
      socketPayload: {
        orderId: order._id.toString(),
        orderCode: order.orderCode,
        status: ORDER_STATUS.CANCELLED,
      },
    });
  }

  await recordOrderEvent({
    orderId: order._id,
    orderCode: order.orderCode,
    eventType: 'ORDER_CANCELLED',
    fromStatus: previousStatus,
    toStatus: ORDER_STATUS.CANCELLED,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    note: `Cancelled by ${req.user.role}: ${reason}`,
  });

  if (req.user.role === 'admin') {
    await AuditLog.create({
      adminUserId: req.user._id,
      action: 'CANCEL_ORDER',
      targetType: 'order',
      targetId: order._id,
      reason,
      metadata: { orderCode: order.orderCode, previousStatus },
      ipAddress: req.ip || req.headers['x-forwarded-for'] || '',
    });
  }

  emitToOrder(order._id, 'order_status_updated', {
    orderId: order._id.toString(),
    orderCode: order.orderCode,
    status: ORDER_STATUS.CANCELLED,
  });
  emitToUser(order.businessUserId, 'order_status_updated', {
    orderId: order._id.toString(),
    orderCode: order.orderCode,
    status: ORDER_STATUS.CANCELLED,
  });

  res.status(200).json({
    success: true,
    message: `Order ${order.orderCode} has been cancelled.`,
    order: cancelledOrder,
  });
});

const retryMatching = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }

  if (
    req.user.role === 'business' &&
    order.businessUserId.toString() !== req.user._id.toString()
  ) {
    throw new AppError('Unauthorized.', 403, 'FORBIDDEN');
  }

  if (order.status !== ORDER_STATUS.SEARCHING_FOR_PARTNER || order.assignedPartnerId) {
    throw new AppError('Only unassigned searching orders can be re-matched.', 400, 'INVALID_STATE');
  }

  order.matching.attempts = 0;
  order.matching.attemptedPartnerIds = [];
  order.matching.currentOfferPartnerId = null;
  order.matching.offerExpiresAt = null;
  await order.save();

  const matchResult = await offerToNextPartner(order._id);

  res.status(200).json({
    success: true,
    message: matchResult?.offeredPartner
      ? `Re-matched and offered to ${matchResult.offeredPartner.partnerName}.`
      : 'No available nearby partners found right now. Order remains open.',
    offeredPartner: matchResult?.offeredPartner || null,
  });
});

const submitOrderReview = asyncHandler(async (req, res) => {
  const { rating, comment = '' } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }
  if (order.businessUserId.toString() !== req.user._id.toString()) {
    throw new AppError('Only the business that created this order can submit a review.', 403, 'FORBIDDEN');
  }
  if (order.status !== ORDER_STATUS.DELIVERED || !order.assignedPartnerId) {
    throw new AppError('Reviews can only be submitted after delivery completion.', 400, 'NOT_DELIVERED');
  }

  const existing = await Review.findOne({ orderId: order._id });
  if (existing) {
    throw new AppError('A review has already been submitted for this order.', 409, 'REVIEW_EXISTS');
  }

  const review = await Review.create({
    orderId: order._id,
    businessId: order.businessId,
    partnerId: order.assignedPartnerId,
    reviewerUserId: req.user._id,
    rating: Number(rating),
    comment: comment.trim(),
  });

  order.hasReview = true;
  await order.save();

  const ratingAgg = await Review.aggregate([
    { $match: { partnerId: order.assignedPartnerId } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);

  if (ratingAgg[0]) {
    await Partner.findByIdAndUpdate(order.assignedPartnerId, {
      $set: {
        ratingAverage: Number(ratingAgg[0].avg.toFixed(2)),
        ratingCount: ratingAgg[0].count,
      },
    });
  }

  res.status(201).json({
    success: true,
    message: 'Partner review submitted.',
    review,
  });
});

const raiseDispute = asyncHandler(async (req, res) => {
  const { category, description } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }

  const userId = req.user._id.toString();
  const allowed =
    req.user.role === 'admin' ||
    order.businessUserId.toString() === userId ||
    order.assignedPartnerUserId?.toString() === userId;

  if (!allowed) {
    throw new AppError('You cannot raise a dispute on this order.', 403, 'FORBIDDEN');
  }

  const disputeCode = `DSP-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const dispute = await Dispute.create({
    disputeCode,
    orderId: order._id,
    raisedByUserId: req.user._id,
    raisedByRole: req.user.role,
    category,
    description: description.trim(),
  });

  await recordOrderEvent({
    orderId: order._id,
    orderCode: order.orderCode,
    eventType: 'DISPUTE_RAISED',
    fromStatus: order.status,
    toStatus: order.status,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    note: `Dispute ${disputeCode} opened (${category}).`,
  });

  emitToRole('admin', 'notification_received', {
    type: 'dispute_updated',
    title: `New Dispute ${disputeCode}`,
    message: `Raised on order ${order.orderCode} (${category}).`,
    orderId: order._id,
  });

  res.status(201).json({
    success: true,
    message: `Dispute ${disputeCode} has been logged for administrator review.`,
    dispute,
  });
});

module.exports = {
  getOrders,
  getAvailableOrders,
  getOrderById,
  acceptOrder,
  rejectOrder,
  updateOrderStatus,
  cancelOrder,
  retryMatching,
  submitOrderReview,
  raiseDispute,
};
