const fs = require('fs');
const path = require('path');
const {
  User,
  Partner,
  Business,
  Order,
  PartnerLocation,
  Earnings,
  Transaction,
  Notification,
  Dispute,
  Review,
  OrderEvent,
  AuditLog,
} = require('../models');
const { PRIVATE_UPLOAD_DIR } = require('../config/cloudinary');
const { ORDER_STATUS } = require('../utils/orderLifecycle');
const { calculateDistanceKm, estimateDeliveryMinutes, calculateDeliveryPricing } = require('../utils/geo');

// Minimal valid 1x1 PNG buffer for dev sample document preview
const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function ensureSampleDocument(filename) {
  if (!fs.existsSync(PRIVATE_UPLOAD_DIR)) {
    fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });
  }
  const fullPath = path.join(PRIVATE_UPLOAD_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    await fs.promises.writeFile(fullPath, Buffer.from(SAMPLE_PNG_BASE64, 'base64'));
  }
}

async function seedDatabase({ force = false, silent = false } = {}) {
  const existingAdmin = await User.findOne({ email: 'admin@swiftfleet.dev' });
  if (existingAdmin && !force) {
    if (!silent) console.log('[Seed] Database already contains development seed data. Skipping.');
    return { seeded: false };
  }

  if (force) {
    await Promise.all([
      User.deleteMany({}),
      Partner.deleteMany({}),
      Business.deleteMany({}),
      Order.deleteMany({}),
      PartnerLocation.deleteMany({}),
      Earnings.deleteMany({}),
      Transaction.deleteMany({}),
      Notification.deleteMany({}),
      Dispute.deleteMany({}),
      Review.deleteMany({}),
      OrderEvent.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  }

  await ensureSampleDocument('dev-sample-id-vikram.png');
  await ensureSampleDocument('dev-sample-dl-arjun.png');

  const adminHash = await User.hashPassword('Admin@1234');
  const partnerHash = await User.hashPassword('Partner@1234');
  const businessHash = await User.hashPassword('Business@1234');

  const adminUser = await User.create({
    name: 'Platform Operations Admin',
    email: 'admin@swiftfleet.dev',
    phone: '+91-9800000001',
    passwordHash: adminHash,
    role: 'admin',
    status: 'active',
  });

  // Create Partners
  const [arjunUser, priyaUser, rohanUser, vikramUser] = await User.insertMany([
    {
      name: 'Arjun Nair',
      email: 'arjun.partner@swiftfleet.dev',
      phone: '+91-9845011001',
      passwordHash: partnerHash,
      role: 'partner',
      status: 'active',
    },
    {
      name: 'Priya Deshmukh',
      email: 'priya.partner@swiftfleet.dev',
      phone: '+91-9845011002',
      passwordHash: partnerHash,
      role: 'partner',
      status: 'active',
    },
    {
      name: 'Rohan Kulkarni',
      email: 'rohan.partner@swiftfleet.dev',
      phone: '+91-9845011003',
      passwordHash: partnerHash,
      role: 'partner',
      status: 'active',
    },
    {
      name: 'Vikram Shetty',
      email: 'vikram.pending@swiftfleet.dev',
      phone: '+91-9845011004',
      passwordHash: partnerHash,
      role: 'partner',
      status: 'active',
    },
  ]);

  const now = new Date();
  const [arjunPartner, priyaPartner, rohanPartner, vikramPartner] = await Partner.insertMany([
    {
      userId: arjunUser._id,
      address: '100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru',
      city: 'Bengaluru',
      dateOfBirth: new Date('1996-05-14'),
      vehicleType: 'bike',
      vehicleNumber: 'KA03MN4821',
      licenseNumber: 'KA0320180045123',
      idProofType: 'driving_license',
      idProofNumber: 'KA0320180045123',
      documents: [
        {
          docType: 'driving_license',
          url: '/api/partners/documents/dev-sample-dl-arjun.png',
          publicId: 'dev-sample-dl-arjun.png',
          storage: 'local_private',
          originalName: 'arjun-driving-license.png',
          mimeType: 'image/png',
          sizeBytes: 68,
        },
      ],
      verificationStatus: 'approved',
      verifiedBy: adminUser._id,
      verifiedAt: new Date(now.getTime() - 10 * 86400000),
      isOnline: true,
      isAvailable: true,
      lastKnownLocation: { type: 'Point', coordinates: [77.6408, 12.9784] }, // Indiranagar
      locationUpdatedAt: now,
      ratingAverage: 4.85,
      ratingCount: 2,
      completedDeliveries: 2,
      totalEarnings: 0, // updated below from real earnings
    },
    {
      userId: priyaUser._id,
      address: '80 Feet Road, 4th Block, Koramangala, Bengaluru',
      city: 'Bengaluru',
      dateOfBirth: new Date('1998-09-21'),
      vehicleType: 'ev_bike',
      vehicleNumber: 'KA01EV9032',
      licenseNumber: 'KA0120190088210',
      idProofType: 'driving_license',
      idProofNumber: 'KA0120190088210',
      documents: [
        {
          docType: 'driving_license',
          url: '/api/partners/documents/dev-sample-dl-arjun.png',
          publicId: 'dev-sample-dl-arjun.png',
          storage: 'local_private',
          originalName: 'priya-driving-license.png',
          mimeType: 'image/png',
          sizeBytes: 68,
        },
      ],
      verificationStatus: 'approved',
      verifiedBy: adminUser._id,
      verifiedAt: new Date(now.getTime() - 8 * 86400000),
      isOnline: true,
      isAvailable: true,
      lastKnownLocation: { type: 'Point', coordinates: [77.6245, 12.9352] }, // Koramangala
      locationUpdatedAt: now,
      ratingAverage: 4.9,
      ratingCount: 2,
      completedDeliveries: 2,
      totalEarnings: 0,
    },
    {
      userId: rohanUser._id,
      address: '27th Main Road, Sector 1, HSR Layout, Bengaluru',
      city: 'Bengaluru',
      dateOfBirth: new Date('1994-11-03'),
      vehicleType: 'scooter',
      vehicleNumber: 'KA51HJ7721',
      licenseNumber: 'KA5120170031904',
      idProofType: 'aadhaar',
      idProofNumber: 'XXXX-XXXX-4519',
      verificationStatus: 'approved',
      verifiedBy: adminUser._id,
      verifiedAt: new Date(now.getTime() - 15 * 86400000),
      isOnline: true,
      isAvailable: false,
      lastKnownLocation: { type: 'Point', coordinates: [77.6312, 12.9234] }, // En route Koramangala -> HSR
      locationUpdatedAt: now,
      ratingAverage: 4.7,
      ratingCount: 1,
      completedDeliveries: 0,
      totalEarnings: 0,
    },
    {
      userId: vikramUser._id,
      address: '4th Block, Jayanagar, Bengaluru',
      city: 'Bengaluru',
      dateOfBirth: new Date('1999-02-18'),
      vehicleType: 'bike',
      vehicleNumber: 'KA05KL3398',
      licenseNumber: 'KA0520210091844',
      idProofType: 'government_id' === 'government_id' ? 'aadhaar' : 'aadhaar',
      idProofNumber: 'XXXX-XXXX-8912',
      documents: [
        {
          docType: 'government_id',
          url: '/api/partners/documents/dev-sample-id-vikram.png',
          publicId: 'dev-sample-id-vikram.png',
          storage: 'local_private',
          originalName: 'vikram-government-id.png',
          mimeType: 'image/png',
          sizeBytes: 68,
        },
      ],
      verificationStatus: 'under_review',
      isOnline: false,
      isAvailable: false,
      lastKnownLocation: { type: 'Point', coordinates: [77.5838, 12.9299] },
      locationUpdatedAt: now,
    },
  ]);

  // Create Businesses
  const [freshMartUser, mediQuickUser] = await User.insertMany([
    {
      name: 'Meera Krishnan',
      email: 'freshmart@swiftfleet.dev',
      phone: '+91-8041203001',
      passwordHash: businessHash,
      role: 'business',
      status: 'active',
    },
    {
      name: 'Siddharth Rao',
      email: 'mediquick@swiftfleet.dev',
      phone: '+91-8041203002',
      passwordHash: businessHash,
      role: 'business',
      status: 'active',
    },
  ]);

  const [freshMartBiz, mediQuickBiz] = await Business.insertMany([
    {
      userId: freshMartUser._id,
      companyName: 'FreshMart Express Hub',
      contactPerson: 'Meera Krishnan',
      businessCategory: 'grocery',
      gstNumber: '29AABCF1234M1Z5',
      address: '12th Main Road, Indiranagar, Bengaluru 560038',
      city: 'Bengaluru',
      defaultPickupLocation: { type: 'Point', coordinates: [77.6412, 12.9719] },
      totalOrders: 4,
      completedOrders: 2,
    },
    {
      userId: mediQuickUser._id,
      companyName: 'MediQuick Pharmacy & Labs',
      contactPerson: 'Siddharth Rao',
      businessCategory: 'pharmacy',
      gstNumber: '29AABCM5678K1Z2',
      address: '5th Block, Koramangala, Bengaluru 560095',
      city: 'Bengaluru',
      defaultPickupLocation: { type: 'Point', coordinates: [77.6229, 12.9344] },
      totalOrders: 3,
      completedOrders: 2,
    },
  ]);

  // Helper to build realistic delivered orders with real distance & pricing
  const completedSpecs = [
    {
      code: 'ORD-2026-DEV101',
      biz: freshMartBiz,
      bizUser: freshMartUser,
      partner: arjunPartner,
      partnerUser: arjunUser,
      pickupAddr: '12th Main Road, Indiranagar, Bengaluru',
      pickupCoords: [77.6412, 12.9719],
      dropAddr: 'MG Road Metro Plaza, Bengaluru',
      dropCoords: [77.6066, 12.9756],
      recipient: { name: 'Ananya Verma', phone: '+91-9900112233' },
      desc: 'Organic produce crate (temperature sensitive)',
      category: 'grocery',
      priority: 'express',
      daysAgo: 4,
      rating: 5,
      reviewComment: 'Fast pickup and careful handling of fresh groceries.',
    },
    {
      code: 'ORD-2026-DEV102',
      biz: freshMartBiz,
      bizUser: freshMartUser,
      partner: arjunPartner,
      partnerUser: arjunUser,
      pickupAddr: '12th Main Road, Indiranagar, Bengaluru',
      pickupCoords: [77.6412, 12.9719],
      dropAddr: 'Domlur Flyover Tech Park, Bengaluru',
      dropCoords: [77.6387, 12.9610],
      recipient: { name: 'Karan Mehta', phone: '+91-9900112244' },
      desc: 'Pantry restock box (6 kg)',
      category: 'grocery',
      priority: 'standard',
      daysAgo: 2,
      rating: 4.7,
      reviewComment: 'On time delivery right at reception.',
    },
    {
      code: 'ORD-2026-DEV103',
      biz: mediQuickBiz,
      bizUser: mediQuickUser,
      partner: priyaPartner,
      partnerUser: priyaUser,
      pickupAddr: '5th Block, Koramangala, Bengaluru',
      pickupCoords: [77.6229, 12.9344],
      dropAddr: 'BTM Layout 2nd Stage, Bengaluru',
      dropCoords: [77.6101, 12.9166],
      recipient: { name: 'Dr. Kavitha Iyer', phone: '+91-9900112255' },
      desc: 'Sealed diagnostic kit & prescription medicines',
      category: 'medicine',
      priority: 'urgent',
      daysAgo: 3,
      rating: 5,
      reviewComment: 'Excellent urgent dispatch handling.',
    },
    {
      code: 'ORD-2026-DEV104',
      biz: mediQuickBiz,
      bizUser: mediQuickUser,
      partner: priyaPartner,
      partnerUser: priyaUser,
      pickupAddr: '5th Block, Koramangala, Bengaluru',
      pickupCoords: [77.6229, 12.9344],
      dropAddr: 'Jayanagar 4th Block Clinic, Bengaluru',
      dropCoords: [77.5838, 12.9299],
      recipient: { name: 'Ramesh Gowda', phone: '+91-9900112266' },
      desc: 'Cold-chain insulin pack',
      category: 'medicine',
      priority: 'express',
      daysAgo: 1,
      rating: 4.8,
      reviewComment: 'Arrived within estimated window.',
    },
  ];

  const partnerTotals = new Map();

  for (const spec of completedSpecs) {
    const dist = calculateDistanceKm(spec.pickupCoords, spec.dropCoords);
    const eta = estimateDeliveryMinutes(dist, spec.priority);
    const pricing = calculateDeliveryPricing(dist, spec.priority, 2);
    const createdAt = new Date(now.getTime() - spec.daysAgo * 86400000);
    const assignedAt = new Date(createdAt.getTime() + 3 * 60000);
    const pickedUpAt = new Date(createdAt.getTime() + 11 * 60000);
    const inTransitAt = new Date(createdAt.getTime() + 14 * 60000);
    const deliveredAt = new Date(createdAt.getTime() + (eta + 4) * 60000);

    const order = await Order.create({
      orderCode: spec.code,
      businessId: spec.biz._id,
      businessUserId: spec.bizUser._id,
      assignedPartnerId: spec.partner._id,
      assignedPartnerUserId: spec.partnerUser._id,
      pickup: {
        address: spec.pickupAddr,
        contactName: spec.biz.contactPerson,
        contactPhone: spec.bizUser.phone,
        location: { type: 'Point', coordinates: spec.pickupCoords },
      },
      drop: {
        address: spec.dropAddr,
        location: { type: 'Point', coordinates: spec.dropCoords },
      },
      recipient: spec.recipient,
      packageDetails: {
        description: spec.desc,
        category: spec.category,
        weightKg: 2,
        fragile: spec.category === 'medicine',
      },
      deliveryInstructions: 'Call recipient upon arrival at main gate.',
      priority: spec.priority,
      distanceKm: dist,
      estimatedMinutes: eta,
      deliveryFee: pricing.deliveryFee,
      platformCommission: pricing.platformCommission,
      partnerPayout: pricing.partnerPayout,
      status: ORDER_STATUS.DELIVERED,
      timestampsLog: { assignedAt, pickedUpAt, inTransitAt, deliveredAt },
      deliveryConfirmation: {
        notes: 'Handed over directly to recipient',
        recipientReceivedBy: spec.recipient.name,
        confirmedAt: deliveredAt,
      },
      hasReview: true,
      createdAt,
      updatedAt: deliveredAt,
    });

    const earning = await Earnings.create({
      partnerId: spec.partner._id,
      partnerUserId: spec.partnerUser._id,
      orderId: order._id,
      orderCode: order.orderCode,
      deliveryFee: pricing.deliveryFee,
      platformCommission: pricing.platformCommission,
      netEarning: pricing.partnerPayout,
      distanceKm: dist,
      earnedAt: deliveredAt,
    });

    await Transaction.create({
      referenceCode: `TXN-EARN-${order.orderCode}`,
      userId: spec.partnerUser._id,
      partnerId: spec.partner._id,
      businessId: spec.biz._id,
      orderId: order._id,
      earningId: earning._id,
      type: 'partner_earning',
      direction: 'credit',
      amount: pricing.partnerPayout,
      description: `Delivery payout recorded for order ${order.orderCode}`,
      status: 'recorded',
    });

    await Review.create({
      orderId: order._id,
      businessId: spec.biz._id,
      partnerId: spec.partner._id,
      reviewerUserId: spec.bizUser._id,
      rating: Math.round(spec.rating),
      comment: spec.reviewComment,
    });

    await OrderEvent.insertMany([
      {
        orderId: order._id,
        orderCode: order.orderCode,
        eventType: 'ORDER_CREATED',
        toStatus: ORDER_STATUS.CREATED,
        actorUserId: spec.bizUser._id,
        actorRole: 'business',
        note: `Order created by ${spec.biz.companyName}`,
        timestamp: createdAt,
      },
      {
        orderId: order._id,
        orderCode: order.orderCode,
        eventType: 'ORDER_ACCEPTED',
        fromStatus: ORDER_STATUS.SEARCHING_FOR_PARTNER,
        toStatus: ORDER_STATUS.ASSIGNED,
        actorUserId: spec.partnerUser._id,
        actorRole: 'partner',
        note: `Accepted by ${spec.partnerUser.name}`,
        timestamp: assignedAt,
      },
      {
        orderId: order._id,
        orderCode: order.orderCode,
        eventType: 'STATUS_CHANGED',
        fromStatus: ORDER_STATUS.ASSIGNED,
        toStatus: ORDER_STATUS.PICKED_UP,
        actorUserId: spec.partnerUser._id,
        actorRole: 'partner',
        note: 'Parcel collected from pickup hub',
        timestamp: pickedUpAt,
      },
      {
        orderId: order._id,
        orderCode: order.orderCode,
        eventType: 'STATUS_CHANGED',
        fromStatus: ORDER_STATUS.IN_TRANSIT,
        toStatus: ORDER_STATUS.DELIVERED,
        actorUserId: spec.partnerUser._id,
        actorRole: 'partner',
        note: `Delivered to ${spec.recipient.name}`,
        timestamp: deliveredAt,
      },
    ]);

    const key = spec.partner._id.toString();
    partnerTotals.set(key, (partnerTotals.get(key) || 0) + pricing.partnerPayout);
  }

  for (const [partnerId, totalEarned] of partnerTotals.entries()) {
    await Partner.findByIdAndUpdate(partnerId, { $set: { totalEarnings: totalEarned } });
  }

  // Active IN_TRANSIT order assigned to Rohan
  const activePickup = [77.6229, 12.9344]; // Koramangala
  const activeDrop = [77.6446, 12.9121]; // HSR Layout Sector 2
  const activeDist = calculateDistanceKm(activePickup, activeDrop);
  const activeEta = estimateDeliveryMinutes(activeDist, 'express');
  const activePricing = calculateDeliveryPricing(activeDist, 'express', 1.5);

  const activeOrder = await Order.create({
    orderCode: 'ORD-2026-DEV201',
    businessId: mediQuickBiz._id,
    businessUserId: mediQuickUser._id,
    assignedPartnerId: rohanPartner._id,
    assignedPartnerUserId: rohanUser._id,
    pickup: {
      address: '5th Block, Koramangala, Bengaluru',
      contactName: mediQuickBiz.contactPerson,
      contactPhone: mediQuickUser.phone,
      location: { type: 'Point', coordinates: activePickup },
    },
    drop: {
      address: '27th Main, HSR Layout Sector 2, Bengaluru',
      location: { type: 'Point', coordinates: activeDrop },
    },
    recipient: { name: 'Nikhil Sharma', phone: '+91-9988776655' },
    packageDetails: {
      description: 'Urgent medical supplies & wellness kit',
      category: 'medicine',
      weightKg: 1.5,
      fragile: true,
    },
    deliveryInstructions: 'Hand directly to recipient and confirm receipt.',
    priority: 'express',
    distanceKm: activeDist,
    estimatedMinutes: activeEta,
    deliveryFee: activePricing.deliveryFee,
    platformCommission: activePricing.platformCommission,
    partnerPayout: activePricing.partnerPayout,
    status: ORDER_STATUS.IN_TRANSIT,
    timestampsLog: {
      assignedAt: new Date(now.getTime() - 25 * 60000),
      pickedUpAt: new Date(now.getTime() - 15 * 60000),
      inTransitAt: new Date(now.getTime() - 10 * 60000),
    },
  });

  await Partner.findByIdAndUpdate(rohanPartner._id, {
    $set: { currentOrderId: activeOrder._id, isAvailable: false },
  });

  await PartnerLocation.create({
    partnerId: rohanPartner._id,
    orderId: activeOrder._id,
    location: { type: 'Point', coordinates: [77.6312, 12.9234] },
    isActiveDelivery: true,
    recordedAt: now,
  });

  await OrderEvent.insertMany([
    {
      orderId: activeOrder._id,
      orderCode: activeOrder.orderCode,
      eventType: 'ORDER_CREATED',
      toStatus: ORDER_STATUS.CREATED,
      actorUserId: mediQuickUser._id,
      actorRole: 'business',
      note: 'Order created by MediQuick Pharmacy & Labs',
      timestamp: new Date(now.getTime() - 30 * 60000),
    },
    {
      orderId: activeOrder._id,
      orderCode: activeOrder.orderCode,
      eventType: 'ORDER_ACCEPTED',
      fromStatus: ORDER_STATUS.SEARCHING_FOR_PARTNER,
      toStatus: ORDER_STATUS.ASSIGNED,
      actorUserId: rohanUser._id,
      actorRole: 'partner',
      note: 'Accepted by Rohan Kulkarni',
      timestamp: new Date(now.getTime() - 25 * 60000),
    },
    {
      orderId: activeOrder._id,
      orderCode: activeOrder.orderCode,
      eventType: 'STATUS_CHANGED',
      fromStatus: ORDER_STATUS.ASSIGNED,
      toStatus: ORDER_STATUS.PICKED_UP,
      actorUserId: rohanUser._id,
      actorRole: 'partner',
      note: 'Order picked up from Koramangala branch',
      timestamp: new Date(now.getTime() - 15 * 60000),
    },
    {
      orderId: activeOrder._id,
      orderCode: activeOrder.orderCode,
      eventType: 'STATUS_CHANGED',
      fromStatus: ORDER_STATUS.PICKED_UP,
      toStatus: ORDER_STATUS.IN_TRANSIT,
      actorUserId: rohanUser._id,
      actorRole: 'partner',
      note: 'Partner is in transit to HSR Layout Sector 2',
      timestamp: new Date(now.getTime() - 10 * 60000),
    },
  ]);

  // Open SEARCHING_FOR_PARTNER order waiting for nearby partner acceptance (Arjun / Priya)
  const openPickup = [77.6412, 12.9719]; // Indiranagar
  const openDrop = [77.6649, 12.9855]; // CV Raman Nagar
  const openDist = calculateDistanceKm(openPickup, openDrop);
  const openEta = estimateDeliveryMinutes(openDist, 'express');
  const openPricing = calculateDeliveryPricing(openDist, 'express', 3);

  const openOrder = await Order.create({
    orderCode: 'ORD-2026-DEV202',
    businessId: freshMartBiz._id,
    businessUserId: freshMartUser._id,
    pickup: {
      address: '12th Main Road, Indiranagar, Bengaluru',
      contactName: freshMartBiz.contactPerson,
      contactPhone: freshMartUser.phone,
      location: { type: 'Point', coordinates: openPickup },
    },
    drop: {
      address: 'Bagmane Tech Park, CV Raman Nagar, Bengaluru',
      location: { type: 'Point', coordinates: openDrop },
    },
    recipient: { name: 'Shreya Kapoor', phone: '+91-9811223344' },
    packageDetails: {
      description: 'Fresh salad bowls & cold-pressed juices (3 kg)',
      category: 'food',
      weightKg: 3,
      fragile: true,
    },
    deliveryInstructions: 'Keep upright. Call upon reaching Gate 2.',
    priority: 'express',
    distanceKm: openDist,
    estimatedMinutes: openEta,
    deliveryFee: openPricing.deliveryFee,
    platformCommission: openPricing.platformCommission,
    partnerPayout: openPricing.partnerPayout,
    status: ORDER_STATUS.SEARCHING_FOR_PARTNER,
    matching: {
      mode: 'auto',
      searchRadiusKm: 15,
      maxAttempts: 5,
      attempts: 1,
      currentOfferPartnerId: arjunPartner._id,
      offerSentAt: now,
      offerExpiresAt: new Date(now.getTime() + 30 * 60000),
      attemptedPartnerIds: [arjunPartner._id],
      partnerDistanceToPickupKm: calculateDistanceKm(
        arjunPartner.lastKnownLocation.coordinates,
        openPickup
      ),
    },
  });

  await OrderEvent.create({
    orderId: openOrder._id,
    orderCode: openOrder.orderCode,
    eventType: 'PARTNER_OFFER_SENT',
    fromStatus: ORDER_STATUS.CREATED,
    toStatus: ORDER_STATUS.SEARCHING_FOR_PARTNER,
    actorRole: 'system',
    note: 'Searching nearby verified partners; offered to Arjun Nair.',
  });

  // One cancelled order
  const cancelledOrder = await Order.create({
    orderCode: 'ORD-2026-DEV203',
    businessId: freshMartBiz._id,
    businessUserId: freshMartUser._id,
    pickup: {
      address: '12th Main Road, Indiranagar, Bengaluru',
      location: { type: 'Point', coordinates: openPickup },
    },
    drop: {
      address: 'Ulsoor Lake Road, Bengaluru',
      location: { type: 'Point', coordinates: [77.6203, 12.9817] },
    },
    recipient: { name: 'Dev Patel', phone: '+91-9822334455' },
    packageDetails: { description: 'Bakery gift hamper', category: 'food', weightKg: 1.2 },
    priority: 'standard',
    distanceKm: 2.5,
    estimatedMinutes: 20,
    deliveryFee: 75,
    platformCommission: 11,
    partnerPayout: 64,
    status: ORDER_STATUS.CANCELLED,
    timestampsLog: { cancelledAt: new Date(now.getTime() - 86400000) },
    cancellation: {
      reason: 'Customer rescheduled delivery to next week',
      cancelledByUserId: freshMartUser._id,
      cancelledByRole: 'business',
    },
  });

  // Open Dispute for admin review
  await Dispute.create({
    disputeCode: 'DSP-2026-DEV1',
    orderId: cancelledOrder._id,
    raisedByUserId: freshMartUser._id,
    raisedByRole: 'business',
    category: 'fee_discrepancy',
    description: 'Confirming zero cancellation charge applied for pre-pickup cancelled order ORD-2026-DEV203.',
    status: 'open',
  });

  // Notifications
  await Notification.insertMany([
    {
      userId: arjunUser._id,
      role: 'partner',
      type: 'new_delivery_request',
      title: `New Delivery Offer: ${openOrder.orderCode}`,
      message: `Pickup 0.7 km away • Earn ₹${openOrder.partnerPayout} (${openOrder.distanceKm} km trip)`,
      orderId: openOrder._id,
      isRead: false,
    },
    {
      userId: mediQuickUser._id,
      role: 'business',
      type: 'order_status_updated',
      title: `Order ${activeOrder.orderCode}: IN TRANSIT`,
      message: 'Rohan Kulkarni is en route to HSR Layout Sector 2.',
      orderId: activeOrder._id,
      isRead: false,
    },
    {
      userId: adminUser._id,
      role: 'admin',
      type: 'verification_updated',
      title: 'Partner Verification Pending',
      message: 'Vikram Shetty uploaded identity documents for verification review.',
      isRead: false,
    },
  ]);

  await AuditLog.create({
    adminUserId: adminUser._id,
    action: 'APPROVE_PARTNER',
    targetType: 'partner',
    targetId: arjunPartner._id,
    reason: 'Verified driving license and adult eligibility during onboarding.',
    metadata: { partnerEmail: arjunUser.email },
  });

  if (!silent) {
    console.log('[Seed] Development database seeded successfully.');
    console.log('  Admin:    admin@swiftfleet.dev / Admin@1234');
    console.log('  Business: freshmart@swiftfleet.dev / Business@1234');
    console.log('  Partner:  arjun.partner@swiftfleet.dev / Partner@1234');
  }

  return { seeded: true };
}

module.exports = { seedDatabase };
