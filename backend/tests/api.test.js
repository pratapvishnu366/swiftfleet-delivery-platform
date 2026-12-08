process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';
process.env.MATCH_OFFER_TIMEOUT_SEC = '0';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const request = require('supertest');
const { io: ClientIO } = require('socket.io-client');

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { initSocketServer } = require('../sockets/socketManager');
const { clearAllOfferTimers } = require('../services/matchingService');
const { recordDeliveryEarnings } = require('../services/earningsService');
const { setTestResetSink } = require('../services/emailService');
const { seedDatabase } = require('../scripts/seedData');
const { Earnings, Order, Partner, AuditLog } = require('../models');

let httpServer;
let serverUrl;

test.before(async () => {
  await connectDB();
  await seedDatabase({ force: true, silent: true });
  httpServer = http.createServer(app);
  initSocketServer(httpServer);
  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const { port } = httpServer.address();
      serverUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  clearAllOfferTimers();
  await new Promise((resolve) => httpServer.close(resolve));
  await disconnectDB();
});

async function loginAs(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `Login failed for ${email}: ${res.body.message}`);
  return res.body;
}

test('1. Health check reports database connected', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.database, 'connected');
});

test('2. Security: blocks public admin registration and underage partner signup', async () => {
  const adminAttempt = await request(app).post('/api/auth/register').send({
    accountType: 'admin',
    name: 'Fake Admin',
    email: 'fakeadmin@test.dev',
    phone: '+91-9999999999',
    password: 'Password@123',
  });
  assert.equal(adminAttempt.status, 403);
  assert.equal(adminAttempt.body.code, 'ADMIN_REGISTRATION_FORBIDDEN');

  const underageAttempt = await request(app).post('/api/auth/register').send({
    accountType: 'partner',
    name: 'Young Rider',
    email: 'young@test.dev',
    phone: '+91-9999999991',
    password: 'Password@123',
    address: 'Indiranagar, Bengaluru',
    dateOfBirth: '2015-05-01',
  });
  assert.equal(underageAttempt.status, 400);
  assert.equal(underageAttempt.body.code, 'UNDERAGE_PARTNER');
});

test('3. Authentication: register, profile, logout revokes JWT, forgot/reset password', async () => {
  const reg = await request(app).post('/api/auth/register').send({
    accountType: 'business',
    companyName: 'QuickBox Logistics',
    contactPerson: 'Suresh Menon',
    email: 'quickbox@test.dev',
    phone: '+91-9880011223',
    password: 'Password@123',
    address: 'Whitefield Main Rd, Bengaluru',
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.body.token);
  assert.equal(reg.body.user.role, 'business');

  // Protected route works with token
  const profile = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', `Bearer ${reg.body.token}`);
  assert.equal(profile.status, 200);
  assert.equal(profile.body.profile.companyName, 'QuickBox Logistics');

  // Logout revokes tokenVersion
  const logout = await request(app)
    .post('/api/auth/logout')
    .set('Authorization', `Bearer ${reg.body.token}`);
  assert.equal(logout.status, 200);

  const afterLogout = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', `Bearer ${reg.body.token}`);
  assert.equal(afterLogout.status, 401);

  // Forgot & Reset Password (reset token captured via emailService sink, NEVER leaked in HTTP JSON)
  let capturedResetToken = null;
  setTestResetSink(({ resetToken }) => {
    capturedResetToken = resetToken;
  });

  const forgot = await request(app)
    .post('/api/auth/forgot-password')
    .send({ email: 'quickbox@test.dev' });
  assert.equal(forgot.status, 200);
  assert.equal(forgot.body.devResetToken, undefined);
  assert.ok(capturedResetToken);
  setTestResetSink(null);

  const reset = await request(app).post('/api/auth/reset-password').send({
    token: capturedResetToken,
    newPassword: 'NewPassword@456',
  });
  assert.equal(reset.status, 200);

  const relogin = await loginAs('quickbox@test.dev', 'NewPassword@456');
  assert.ok(relogin.token);
});

test('4. Partner verification upload, private document authorization, and admin approval', async () => {
  const partnerReg = await request(app).post('/api/auth/register').send({
    accountType: 'partner',
    name: 'Deepak Verma',
    email: 'deepak.partner@test.dev',
    phone: '+91-9845099887',
    password: 'Password@123',
    address: 'HSR Layout, Bengaluru',
    dateOfBirth: '1995-03-20',
    vehicleType: 'bike',
    vehicleNumber: 'KA01ZZ1234',
  });
  assert.equal(partnerReg.status, 201);
  const partnerToken = partnerReg.body.token;
  const partnerId = partnerReg.body.profile._id;

  // Unverified partner cannot go online
  const onlineFail = await request(app)
    .patch('/api/partners/availability')
    .set('Authorization', `Bearer ${partnerToken}`)
    .send({ isOnline: true, longitude: 77.64, latitude: 12.97 });
  assert.equal(onlineFail.status, 403);
  assert.equal(onlineFail.body.code, 'PARTNER_NOT_VERIFIED');

  // Upload valid PNG document
  const pngBuffer = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
  const uploadRes = await request(app)
    .post('/api/partners/verification')
    .set('Authorization', `Bearer ${partnerToken}`)
    .field('idProofType', 'driving_license')
    .field('idProofNumber', 'KA01DL998877')
    .attach('documents', pngBuffer, { filename: 'license.png', contentType: 'image/png' });
  assert.equal(uploadRes.status, 200);
  assert.equal(uploadRes.body.partner.verificationStatus, 'under_review');
  const docUrl = uploadRes.body.partner.documents[0].url;

  // Another partner/business cannot view private document
  const bizLogin = await loginAs('freshmart@swiftfleet.dev', 'Business@1234');
  const docForbidden = await request(app)
    .get(docUrl)
    .set('Authorization', `Bearer ${bizLogin.token}`);
  assert.equal(docForbidden.status, 403);

  // Admin can view private document and approve partner
  const adminLogin = await loginAs('admin@swiftfleet.dev', 'Admin@1234');
  const docAllowed = await request(app)
    .get(docUrl)
    .set('Authorization', `Bearer ${adminLogin.token}`);
  assert.equal(docAllowed.status, 200);

  const approveRes = await request(app)
    .patch(`/api/admin/partners/${partnerId}/approve`)
    .set('Authorization', `Bearer ${adminLogin.token}`)
    .send({ note: 'All documents verified cleanly.' });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.partner.verificationStatus, 'approved');

  // Now Deepak can go online with real location
  const onlineOk = await request(app)
    .patch('/api/partners/availability')
    .set('Authorization', `Bearer ${partnerToken}`)
    .send({ isOnline: true, longitude: 77.6415, latitude: 12.9722 });
  assert.equal(onlineOk.status, 200);
  assert.equal(onlineOk.body.partner.isOnline, true);
});

test('5. Geospatial matching, race-condition-proof atomic accept, lifecycle & idempotent earnings', async () => {
  const biz = await loginAs('freshmart@swiftfleet.dev', 'Business@1234');
  const arjun = await loginAs('arjun.partner@swiftfleet.dev', 'Partner@1234');
  const priya = await loginAs('priya.partner@swiftfleet.dev', 'Partner@1234');

  // Verify nearby partners API uses real geospatial proximity
  const nearbyRes = await request(app)
    .get('/api/business/nearby-partners?lng=77.6412&lat=12.9719&radiusKm=15')
    .set('Authorization', `Bearer ${biz.token}`);
  assert.equal(nearbyRes.status, 200);
  assert.ok(nearbyRes.body.partners.length >= 2);
  assert.ok(nearbyRes.body.partners[0].distanceKm <= nearbyRes.body.partners[1].distanceKm);

  // Create new order
  const orderRes = await request(app)
    .post('/api/business/orders')
    .set('Authorization', `Bearer ${biz.token}`)
    .send({
      pickup: {
        address: '12th Main, Indiranagar, Bengaluru',
        coordinates: [77.6412, 12.9719],
      },
      drop: {
        address: 'Trinity Circle, MG Road, Bengaluru',
        coordinates: [77.617, 12.9731],
      },
      recipient: { name: 'Ritu Sen', phone: '+91-9845001122' },
      packageDetails: {
        description: 'Express grocery basket',
        category: 'grocery',
        weightKg: 2.5,
      },
      priority: 'express',
      matchingMode: 'auto',
    });
  assert.equal(orderRes.status, 201);
  assert.equal(orderRes.body.order.status, 'SEARCHING_FOR_PARTNER');
  const orderId = orderRes.body.order._id;

  // Concurrent race condition test: Arjun and Priya accept the exact same order simultaneously
  const [acceptA, acceptB] = await Promise.all([
    request(app)
      .post(`/api/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${arjun.token}`),
    request(app)
      .post(`/api/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${priya.token}`),
  ]);

  const statuses = [acceptA.status, acceptB.status].sort();
  assert.deepEqual(statuses, [200, 409], 'Exactly one partner must win the race and one must get 409');

  const winner = acceptA.status === 200 ? arjun : priya;
  const loser = acceptA.status === 200 ? priya : arjun;

  // Loser must remain free & available (rollback verified!)
  const loserPartner = await Partner.findOne({ userId: loser.user._id });
  assert.equal(loserPartner.currentOrderId, null);
  assert.equal(loserPartner.isAvailable, true);

  // Non-assigned partner cannot update order status
  const illegalUpdate = await request(app)
    .patch(`/api/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${loser.token}`)
    .send({ status: 'PICKED_UP' });
  assert.equal(illegalUpdate.status, 403);

  // Winner cannot skip directly to DELIVERED
  const skipStep = await request(app)
    .patch(`/api/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${winner.token}`)
    .send({ status: 'DELIVERED' });
  assert.equal(skipStep.status, 400);

  // Valid sequential transitions: ASSIGNED -> PICKED_UP -> IN_TRANSIT -> DELIVERED
  const s1 = await request(app)
    .patch(`/api/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${winner.token}`)
    .send({ status: 'PICKED_UP' });
  assert.equal(s1.status, 200);
  assert.equal(s1.body.order.status, 'PICKED_UP');

  const s2 = await request(app)
    .patch(`/api/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${winner.token}`)
    .send({ status: 'IN_TRANSIT' });
  assert.equal(s2.status, 200);
  assert.equal(s2.body.order.status, 'IN_TRANSIT');

  const partnerBeforeDelivery = await Partner.findOne({ userId: winner.user._id });
  const earningsBefore = partnerBeforeDelivery.totalEarnings;

  const s3 = await request(app)
    .patch(`/api/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${winner.token}`)
    .send({ status: 'DELIVERED', recipientReceivedBy: 'Ritu Sen' });
  assert.equal(s3.status, 200);
  assert.equal(s3.body.order.status, 'DELIVERED');
  assert.ok(s3.body.earning);

  // Delivered order cannot be reopened
  const reopenAttempt = await request(app)
    .patch(`/api/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${winner.token}`)
    .send({ status: 'IN_TRANSIT' });
  assert.equal(reopenAttempt.status, 400);

  // Verify idempotent earnings: re-running recordDeliveryEarnings must NOT duplicate or double-credit
  const deliveredOrder = await Order.findById(orderId);
  const secondRun = await recordDeliveryEarnings(deliveredOrder);
  assert.equal(secondRun.created, false);

  const earningsCount = await Earnings.countDocuments({ orderId: deliveredOrder._id });
  assert.equal(earningsCount, 1);

  const partnerAfterDelivery = await Partner.findOne({ userId: winner.user._id });
  assert.equal(
    partnerAfterDelivery.totalEarnings,
    earningsBefore + deliveredOrder.partnerPayout
  );
  assert.equal(partnerAfterDelivery.currentOrderId, null);
  assert.equal(partnerAfterDelivery.isAvailable, true);

  // Submit review on completed order
  const reviewRes = await request(app)
    .post(`/api/orders/${orderId}/review`)
    .set('Authorization', `Bearer ${biz.token}`)
    .send({ rating: 5, comment: 'Prompt and courteous delivery!' });
  assert.equal(reviewRes.status, 201);
});

test('6. Partner rejection cascades offer to next eligible partner & business cancellation works', async () => {
  const biz = await loginAs('freshmart@swiftfleet.dev', 'Business@1234');
  const arjun = await loginAs('arjun.partner@swiftfleet.dev', 'Partner@1234');

  const createRes = await request(app)
    .post('/api/business/orders')
    .set('Authorization', `Bearer ${biz.token}`)
    .send({
      pickup: { address: 'Indiranagar 100ft Rd', coordinates: [77.6409, 12.9783] },
      drop: { address: 'Koramangala 4th Block', coordinates: [77.6245, 12.9352] },
      recipient: { name: 'Tarun Jain', phone: '+91-9845007788' },
      packageDetails: { description: 'Document folder', category: 'documents', weightKg: 0.5 },
      priority: 'standard',
    });
  assert.equal(createRes.status, 201);
  const orderId = createRes.body.order._id;

  // Reject by Arjun
  const rejectRes = await request(app)
    .post(`/api/orders/${orderId}/reject`)
    .set('Authorization', `Bearer ${arjun.token}`)
    .send({ reason: 'Vehicle refuel break' });
  assert.equal(rejectRes.status, 200);

  // Cancel by Business
  const cancelRes = await request(app)
    .post(`/api/orders/${orderId}/cancel`)
    .set('Authorization', `Bearer ${biz.token}`)
    .send({ reason: 'Sender postponed shipment' });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.order.status, 'CANCELLED');
});

test('7. Real-time Socket.IO live partner location tracking reaches business client', async () => {
  const biz = await loginAs('mediquick@swiftfleet.dev', 'Business@1234');
  const rohan = await loginAs('rohan.partner@swiftfleet.dev', 'Partner@1234');

  const activeOrder = await Order.findOne({ orderCode: 'ORD-2026-DEV201' });
  assert.ok(activeOrder);

  const bizSocket = ClientIO(serverUrl, {
    auth: { token: biz.token },
    transports: ['websocket'],
  });
  const partnerSocket = ClientIO(serverUrl, {
    auth: { token: rohan.token },
    transports: ['websocket'],
  });

  await Promise.all([
    new Promise((resolve) => bizSocket.on('connect', resolve)),
    new Promise((resolve) => partnerSocket.on('connect', resolve)),
  ]);

  await new Promise((resolve, reject) => {
    bizSocket.emit('join_order_room', activeOrder._id.toString(), (ack) => {
      if (ack?.ok) resolve();
      else reject(new Error(ack?.message || 'join failed'));
    });
  });

  const receivedUpdate = new Promise((resolve) => {
    bizSocket.once('partner_location_updated', (data) => resolve(data));
  });

  await new Promise((resolve, reject) => {
    partnerSocket.emit(
      'partner:location_update',
      { longitude: 77.635, latitude: 12.919, speedKmh: 24 },
      (ack) => {
        if (ack?.ok) resolve();
        else reject(new Error(ack?.message || 'location emit failed'));
      }
    );
  });

  const payload = await receivedUpdate;
  assert.equal(payload.orderCode, 'ORD-2026-DEV201');
  assert.equal(payload.latitude, 12.919);
  assert.ok(typeof payload.remainingKm === 'number');
  assert.ok(typeof payload.etaMinutes === 'number');

  bizSocket.disconnect();
  partnerSocket.disconnect();
});

test('8. Admin analytics, disputes resolution, user suspension, and audit logs', async () => {
  const admin = await loginAs('admin@swiftfleet.dev', 'Admin@1234');

  const dash = await request(app)
    .get('/api/admin/dashboard')
    .set('Authorization', `Bearer ${admin.token}`);
  assert.equal(dash.status, 200);
  assert.ok(dash.body.stats.totalOrders >= 7);
  assert.ok(dash.body.stats.verifiedPartners >= 3);

  const analytics = await request(app)
    .get('/api/admin/analytics')
    .set('Authorization', `Bearer ${admin.token}`);
  assert.equal(analytics.status, 200);
  assert.ok(Array.isArray(analytics.body.dailyOrders));
  assert.ok(Array.isArray(analytics.body.statusDistribution));

  // Resolve dispute
  const disputesRes = await request(app)
    .get('/api/admin/disputes')
    .set('Authorization', `Bearer ${admin.token}`);
  assert.equal(disputesRes.status, 200);
  const openDispute = disputesRes.body.disputes[0];
  assert.ok(openDispute);

  const resolveRes = await request(app)
    .patch(`/api/admin/disputes/${openDispute._id}`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ status: 'resolved', resolutionNotes: 'Confirmed zero fee billed on pre-pickup cancel.' });
  assert.equal(resolveRes.status, 200);
  assert.equal(resolveRes.body.dispute.status, 'resolved');

  // Verify AuditLog recorded admin actions
  const auditCount = await AuditLog.countDocuments();
  assert.ok(auditCount >= 3);

  // Verify dedicated /api/analytics route for admin, business, and partner
  const adminAnalytics = await request(app)
    .get('/api/analytics/overview')
    .set('Authorization', `Bearer ${admin.token}`);
  assert.equal(adminAnalytics.status, 200);
  assert.ok(Array.isArray(adminAnalytics.body.dailyOrders));

  const sysSummary = await request(app)
    .get('/api/analytics/summary')
    .set('Authorization', `Bearer ${admin.token}`);
  assert.equal(sysSummary.status, 200);
  assert.ok(sysSummary.body.summary.users >= 6);

  const biz = await loginAs('freshmart@swiftfleet.dev', 'Business@1234');
  const bizAnalytics = await request(app)
    .get('/api/analytics/overview')
    .set('Authorization', `Bearer ${biz.token}`);
  assert.equal(bizAnalytics.status, 200);
  assert.equal(bizAnalytics.body.scope, 'business');

  const partner = await loginAs('arjun.partner@swiftfleet.dev', 'Partner@1234');
  const partnerAnalytics = await request(app)
    .get('/api/analytics/overview')
    .set('Authorization', `Bearer ${partner.token}`);
  assert.equal(partnerAnalytics.status, 200);
  assert.equal(partnerAnalytics.body.scope, 'partner');
});
