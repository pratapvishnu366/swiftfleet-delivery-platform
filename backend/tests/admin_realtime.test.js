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
const { initSocketServer, resetLocationThrottle } = require('../sockets/socketManager');
const { handleOfferExpiry, clearAllOfferTimers } = require('../services/matchingService');
const { seedDatabase } = require('../scripts/seedData');
const { Order, Notification, AuditLog } = require('../models');

let httpServer;
let serverUrl;

test.before(async () => {
  await connectDB();
  await seedDatabase({ force: true, silent: true });
  httpServer = http.createServer(app);
  initSocketServer(httpServer);
  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      serverUrl = `http://127.0.0.1:${httpServer.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  clearAllOfferTimers();
  resetLocationThrottle();
  await new Promise((resolve) => httpServer.close(resolve));
  await disconnectDB();
});

async function loginAs(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `Login failed for ${email}: ${res.body.message}`);
  return res.body;
}

test('Hardening 1: Admin dashboard usersByRole, date-filtered orders, admin cancel + AuditLog, suspension notification', async () => {
  const admin = await loginAs('admin@swiftfleet.dev', 'Admin@1234');

  const dash = await request(app)
    .get('/api/admin/dashboard')
    .set('Authorization', `Bearer ${admin.token}`);
  assert.equal(dash.status, 200);
  assert.ok(dash.body.stats.usersByRole);
  assert.ok(dash.body.stats.usersByRole.partner >= 4);
  assert.ok(dash.body.stats.usersByRole.business >= 2);
  assert.equal(dash.body.stats.usersByRole.admin, 1);

  // Date-range filter on admin orders
  const today = new Date().toISOString().slice(0, 10);
  const filtered = await request(app)
    .get(`/api/admin/orders?from=${today}&to=${today}`)
    .set('Authorization', `Bearer ${admin.token}`);
  assert.equal(filtered.status, 200);
  assert.ok(Array.isArray(filtered.body.orders));

  // Admin cancels open order -> logs CANCEL_ORDER in AuditLog
  const openOrder = await Order.findOne({ orderCode: 'ORD-2026-DEV202' });
  assert.ok(openOrder);
  const cancelRes = await request(app)
    .post(`/api/orders/${openOrder._id}/cancel`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ reason: 'Operational maintenance window cancellation' });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.order.status, 'CANCELLED');

  const cancelAudit = await AuditLog.findOne({
    action: 'CANCEL_ORDER',
    targetId: openOrder._id,
  });
  assert.ok(cancelAudit, 'Admin order cancellation must be recorded in AuditLog');

  // Admin suspends Vikram -> Vikram receives persistent account_status_updated notification
  const vikram = await loginAs('vikram.pending@swiftfleet.dev', 'Partner@1234');
  const suspendRes = await request(app)
    .patch(`/api/admin/users/${vikram.user._id}/status`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ status: 'suspended', reason: 'Pending verification audit' });
  assert.equal(suspendRes.status, 200);

  const notif = await Notification.findOne({
    userId: vikram.user._id,
    type: 'account_status_updated',
  });
  assert.ok(notif, 'Suspended user must receive persistent account_status_updated notification');
});

test('Hardening 2: Order offer timeout expiry notifies partner and cascades to next nearest eligible partner', async () => {
  const biz = await loginAs('freshmart@swiftfleet.dev', 'Business@1234');
  const orderRes = await request(app)
    .post('/api/business/orders')
    .set('Authorization', `Bearer ${biz.token}`)
    .send({
      pickup: { address: 'Indiranagar 12th Main', coordinates: [77.6412, 12.9719] },
      drop: { address: 'MG Road', coordinates: [77.6066, 12.9756] },
      recipient: { name: 'Timeout Check', phone: '+91-9845001212' },
      packageDetails: { description: 'Sealed parcel', weightKg: 1 },
    });
  assert.equal(orderRes.status, 201);
  const order = orderRes.body.order;
  const firstOfferedPartnerId = order.matching.currentOfferPartnerId?._id || order.matching.currentOfferPartnerId;
  assert.ok(firstOfferedPartnerId);

  // Trigger offer timeout expiry -> must cascade to next eligible nearby partner
  const cascaded = await handleOfferExpiry(order._id, firstOfferedPartnerId, 'First Partner', 45);
  assert.ok(cascaded?.offeredPartner, 'Expired offer must cascade to next nearest eligible partner');
  assert.notEqual(
    cascaded.offeredPartner._id.toString(),
    firstOfferedPartnerId.toString(),
    'Must offer to a different partner after timeout'
  );
});

test('Hardening 3: Socket.IO tracking enforces active-delivery-only GPS, throttling, and post-delivery privacy', async () => {
  const arjun = await loginAs('arjun.partner@swiftfleet.dev', 'Partner@1234'); // No active order
  const rohan = await loginAs('rohan.partner@swiftfleet.dev', 'Partner@1234'); // Active order ORD-2026-DEV201
  const fresh = await loginAs('freshmart@swiftfleet.dev', 'Business@1234'); // Unrelated business

  const activeOrder = await Order.findOne({ orderCode: 'ORD-2026-DEV201' });
  const deliveredOrder = await Order.findOne({ orderCode: 'ORD-2026-DEV101' });
  assert.ok(activeOrder && deliveredOrder);

  const arjunSock = ClientIO(serverUrl, { auth: { token: arjun.token }, transports: ['websocket'] });
  const rohanSock = ClientIO(serverUrl, { auth: { token: rohan.token }, transports: ['websocket'] });
  const freshSock = ClientIO(serverUrl, { auth: { token: fresh.token }, transports: ['websocket'] });

  await Promise.all([
    new Promise((r) => arjunSock.on('connect', r)),
    new Promise((r) => rohanSock.on('connect', r)),
    new Promise((r) => freshSock.on('connect', r)),
  ]);

  // 1. Partner without active delivery CANNOT broadcast live GPS over Socket.IO
  const idleEmit = await new Promise((resolve) => {
    arjunSock.emit('partner:location_update', { longitude: 77.64, latitude: 12.97 }, resolve);
  });
  assert.equal(idleEmit.ok, false);
  assert.equal(idleEmit.code, 'NO_ACTIVE_DELIVERY');

  // 2. Unrelated business CANNOT join another business's active order room
  const forbiddenJoin = await new Promise((resolve) => {
    freshSock.emit('join_order_room', activeOrder._id.toString(), resolve);
  });
  assert.equal(forbiddenJoin.ok, false);
  assert.equal(forbiddenJoin.code, 'FORBIDDEN');

  // 3. Cannot join live tracking room for an already DELIVERED order
  const deliveredJoin = await new Promise((resolve) => {
    freshSock.emit('join_order_room', deliveredOrder._id.toString(), resolve);
  });
  assert.equal(deliveredJoin.ok, false);
  assert.equal(deliveredJoin.code, 'TRACKING_ENDED');

  // 4. Rapid GPS updates from active partner are throttled when within minInterval
  resetLocationThrottle();
  const firstPing = await new Promise((resolve) => {
    rohanSock.emit(
      'partner:location_update',
      { longitude: 77.633, latitude: 12.921, _testMinIntervalMs: 5000 },
      resolve
    );
  });
  assert.equal(firstPing.ok, true);

  const rapidPing = await new Promise((resolve) => {
    rohanSock.emit(
      'partner:location_update',
      { longitude: 77.634, latitude: 12.920, _testMinIntervalMs: 5000 },
      resolve
    );
  });
  assert.equal(rapidPing.ok, false);
  assert.equal(rapidPing.code, 'RATE_LIMITED');

  // 5. Post-delivery privacy: GET /api/orders/:deliveredId strips partner's live lastKnownLocation
  const deliveredRes = await request(app)
    .get(`/api/orders/${deliveredOrder._id}`)
    .set('Authorization', `Bearer ${fresh.token}`);
  assert.equal(deliveredRes.status, 200);
  assert.equal(deliveredRes.body.order.assignedPartnerId?.lastKnownLocation, undefined);
  assert.deepEqual(deliveredRes.body.locationHistory, []);

  arjunSock.disconnect();
  rohanSock.disconnect();
  freshSock.disconnect();
});

test('Hardening 4: Earnings summary cleanly separates finalized ledger earnings from estimated active earnings', async () => {
  const rohan = await loginAs('rohan.partner@swiftfleet.dev', 'Partner@1234');
  const summaryRes = await request(app)
    .get('/api/earnings/summary')
    .set('Authorization', `Bearer ${rohan.token}`);

  assert.equal(summaryRes.status, 200);
  assert.equal(summaryRes.body.summary.finalizedEarnings, 0);
  assert.ok(summaryRes.body.summary.estimatedActiveEarnings > 0);
  assert.equal(summaryRes.body.summary.estimatedActiveOrders, 1);
});
