process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';
process.env.MATCH_OFFER_TIMEOUT_SEC = '0';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const request = require('supertest');

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { PRIVATE_UPLOAD_DIR } = require('../config/cloudinary');
const { seedDatabase } = require('../scripts/seedData');
const { Partner } = require('../models');

const createdFiles = [];

test.before(async () => {
  await connectDB();
  await seedDatabase({ force: true, silent: true });
});

test.after(async () => {
  for (const filename of createdFiles) {
    try {
      fs.unlinkSync(path.join(PRIVATE_UPLOAD_DIR, filename));
    } catch {
      // ignore if already removed
    }
  }
  await disconnectDB();
});

async function loginAs(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `Login failed for ${email}: ${res.body.message}`);
  return res.body;
}

const VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

test('Workflow 1: Partner profile retrieval, personal/vehicle updates, and adult DOB enforcement', async () => {
  const arjun = await loginAs('arjun.partner@swiftfleet.dev', 'Partner@1234');

  const getRes = await request(app)
    .get('/api/partners/profile')
    .set('Authorization', `Bearer ${arjun.token}`);
  assert.equal(getRes.status, 200);
  assert.equal(typeof getRes.body.stats.todayCompletedDeliveries, 'number');
  assert.ok(Array.isArray(getRes.body.recentDeliveries));
  assert.equal(getRes.body.eligibility.canGoOnline, true);

  // Update vehicle details
  const patchRes = await request(app)
    .patch('/api/partners/profile')
    .set('Authorization', `Bearer ${arjun.token}`)
    .send({
      vehicleType: 'ev_bike',
      vehicleNumber: 'ka03ev9999',
      city: 'Bengaluru',
    });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.partner.vehicleType, 'ev_bike');
  assert.equal(patchRes.body.partner.vehicleNumber, 'KA03EV9999');

  // Underage DOB update blocked
  const underageUpdate = await request(app)
    .patch('/api/partners/profile')
    .set('Authorization', `Bearer ${arjun.token}`)
    .send({ dateOfBirth: '2015-01-01' });
  assert.equal(underageUpdate.status, 400);
  assert.equal(underageUpdate.body.code, 'UNDERAGE_PARTNER');
});

test('Workflow 2: Partner KYC upload, invalid MIME rejection, rejection reason & resubmission cycle', async () => {
  const admin = await loginAs('admin@swiftfleet.dev', 'Admin@1234');

  const reg = await request(app).post('/api/auth/register').send({
    accountType: 'partner',
    name: 'Sanjay Hegde',
    email: 'sanjay.kyc@wf.test',
    phone: '+91-9845055001',
    password: 'StrongPass123',
    address: 'Jayanagar 3rd Block, Bengaluru',
    dateOfBirth: '1994-06-12',
    vehicleType: 'scooter',
  });
  assert.equal(reg.status, 201);
  const partnerToken = reg.body.token;
  const partnerId = reg.body.profile._id;
  assert.equal(reg.body.profile.verificationStatus, 'pending');

  // Reject disallowed file type (.txt)
  const badFile = await request(app)
    .post('/api/partners/verification')
    .set('Authorization', `Bearer ${partnerToken}`)
    .attach('documents', Buffer.from('plain text'), {
      filename: 'id.txt',
      contentType: 'text/plain',
    });
  assert.equal(badFile.status, 400);
  assert.equal(badFile.body.code, 'INVALID_FILE_TYPE');

  // Upload valid PNG -> under_review
  const upload1 = await request(app)
    .post('/api/partners/verification')
    .set('Authorization', `Bearer ${partnerToken}`)
    .field('docType', 'driving_license')
    .field('idProofNumber', 'KA05DL112233')
    .attach('documents', VALID_PNG, { filename: 'dl-front.png', contentType: 'image/png' });
  assert.equal(upload1.status, 200);
  assert.equal(upload1.body.partner.verificationStatus, 'under_review');
  const uploadedDoc = upload1.body.partner.documents[0];
  createdFiles.push(uploadedDoc.publicId);

  // Owning partner can view their own private document
  const ownerDoc = await request(app)
    .get(uploadedDoc.url)
    .set('Authorization', `Bearer ${partnerToken}`);
  assert.equal(ownerDoc.status, 200);

  // Another partner is blocked from private document (403)
  const arjun = await loginAs('arjun.partner@swiftfleet.dev', 'Partner@1234');
  const otherPartnerDoc = await request(app)
    .get(uploadedDoc.url)
    .set('Authorization', `Bearer ${arjun.token}`);
  assert.equal(otherPartnerDoc.status, 403);

  // Admin rejects with reason
  const rejectRes = await request(app)
    .patch(`/api/admin/partners/${partnerId}/reject`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ reason: 'License corner cropped, please upload full image.' });
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.body.partner.verificationStatus, 'rejected');

  // Partner resubmits -> under_review & clears rejection reason
  const upload2 = await request(app)
    .post('/api/partners/verification')
    .set('Authorization', `Bearer ${partnerToken}`)
    .field('docType', 'driving_license')
    .attach('documents', VALID_PNG, { filename: 'dl-full.png', contentType: 'image/png' });
  assert.equal(upload2.status, 200);
  assert.equal(upload2.body.partner.verificationStatus, 'under_review');
  assert.equal(upload2.body.partner.verificationRejectionReason, '');
  createdFiles.push(upload2.body.partner.documents[1].publicId);

  // Admin approves
  const approveRes = await request(app)
    .patch(`/api/admin/partners/${partnerId}/approve`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ note: 'Clear resubmission verified.' });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.partner.verificationStatus, 'approved');
});

test('Workflow 3: Partner availability restrictions and available requests states', async () => {
  // Unverified partner (Vikram) cannot go online and gets ineligible empty requests
  const vikram = await loginAs('vikram.pending@swiftfleet.dev', 'Partner@1234');
  const onlineBlocked = await request(app)
    .patch('/api/partners/availability')
    .set('Authorization', `Bearer ${vikram.token}`)
    .send({ isOnline: true, longitude: 77.64, latitude: 12.97 });
  assert.equal(onlineBlocked.status, 403);

  const availUnverified = await request(app)
    .get('/api/orders/available')
    .set('Authorization', `Bearer ${vikram.token}`);
  assert.equal(availUnverified.status, 200);
  assert.equal(availUnverified.body.eligible, false);
  assert.deepEqual(availUnverified.body.orders, []);

  // Approved partner (Sanjay) without location cannot go online
  const sanjay = await loginAs('sanjay.kyc@wf.test', 'StrongPass123');
  const noLocationOnline = await request(app)
    .patch('/api/partners/availability')
    .set('Authorization', `Bearer ${sanjay.token}`)
    .send({ isOnline: true });
  assert.equal(noLocationOnline.status, 400);
  assert.equal(noLocationOnline.body.code, 'LOCATION_REQUIRED');

  // With valid coordinates, Sanjay goes online
  const goOnline = await request(app)
    .patch('/api/partners/availability')
    .set('Authorization', `Bearer ${sanjay.token}`)
    .send({ isOnline: true, longitude: 77.6412, latitude: 12.9719 });
  assert.equal(goOnline.status, 200);
  assert.equal(goOnline.body.partner.isOnline, true);

  // Arjun sees his currently offered open order in available requests
  const arjun = await loginAs('arjun.partner@swiftfleet.dev', 'Partner@1234');
  const availArjun = await request(app)
    .get('/api/orders/available')
    .set('Authorization', `Bearer ${arjun.token}`);
  assert.equal(availArjun.status, 200);
  assert.equal(availArjun.body.eligible, true);
  assert.ok(availArjun.body.orders.length >= 1);

  // FreshMart creates a new order at Sanjay's exact Indiranagar hub -> Sanjay receives the direct offer
  const fresh = await loginAs('freshmart@swiftfleet.dev', 'Business@1234');
  const newOrder = await request(app)
    .post('/api/business/orders')
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({
      pickup: { address: '12th Main Indiranagar', coordinates: [77.6412, 12.9719] },
      drop: { address: 'MG Road', coordinates: [77.6066, 12.9756] },
      recipient: { name: 'Kiran Rao', phone: '+91-9845007711' },
      packageDetails: { description: 'Express parcel', weightKg: 1 },
    });
  assert.equal(newOrder.status, 201);

  const availSanjay = await request(app)
    .get('/api/orders/available')
    .set('Authorization', `Bearer ${sanjay.token}`);
  assert.equal(availSanjay.status, 200);
  assert.equal(availSanjay.body.eligible, true);
  assert.ok(availSanjay.body.orders.length >= 1);

  // Occupied partner (Rohan) cannot go offline while holding an active order and receives no new offers
  const rohan = await loginAs('rohan.partner@swiftfleet.dev', 'Partner@1234');
  const offlineBlocked = await request(app)
    .patch('/api/partners/availability')
    .set('Authorization', `Bearer ${rohan.token}`)
    .send({ isOnline: false });
  assert.equal(offlineBlocked.status, 409);
  assert.equal(offlineBlocked.body.code, 'ACTIVE_DELIVERY_IN_PROGRESS');

  const availOccupied = await request(app)
    .get('/api/orders/available')
    .set('Authorization', `Bearer ${rohan.token}`);
  assert.equal(availOccupied.status, 200);
  assert.equal(availOccupied.body.eligible, false);
  assert.deepEqual(availOccupied.body.orders, []);
});

test('Workflow 4: Business profile & default pickup location update + order creation validation', async () => {
  const fresh = await loginAs('freshmart@swiftfleet.dev', 'Business@1234');

  const updateRes = await request(app)
    .patch('/api/business/profile')
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({
      companyName: 'FreshMart Express Hub',
      contactPerson: 'Meera Krishnan',
      address: '100 Feet Road, Indiranagar, Bengaluru',
      defaultPickupLocation: { type: 'Point', coordinates: [77.6409, 12.9781] },
    });
  assert.equal(updateRes.status, 200);
  assert.deepEqual(updateRes.body.business.defaultPickupLocation.coordinates, [77.6409, 12.9781]);

  // Invalid coordinates rejected on order creation
  const badCoords = await request(app)
    .post('/api/business/orders')
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({
      pickup: { address: 'Indiranagar', coordinates: [0, 0] },
      drop: { address: 'MG Road', coordinates: [77.6066, 12.9756] },
      recipient: { name: 'Riya', phone: '+91-9845000011' },
      packageDetails: { description: 'Sample box', weightKg: 1 },
    });
  assert.equal(badCoords.status, 400);
  assert.equal(badCoords.body.code, 'INVALID_PICKUP_COORDS');
});

test('Workflow 5: Business ownership isolation, cancellation rules & review restrictions', async () => {
  const fresh = await loginAs('freshmart@swiftfleet.dev', 'Business@1234');
  const medi = await loginAs('mediquick@swiftfleet.dev', 'Business@1234');
  const priya = await loginAs('priya.partner@swiftfleet.dev', 'Partner@1234');

  // FreshMart creates Order A
  const orderA = await request(app)
    .post('/api/business/orders')
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({
      pickup: { address: 'Indiranagar 100ft Rd', coordinates: [77.6409, 12.9781] },
      drop: { address: 'Koramangala 5th Block', coordinates: [77.6229, 12.9344] },
      recipient: { name: 'Asha Menon', phone: '+91-9845001199' },
      packageDetails: { description: 'Grocery crate', category: 'grocery', weightKg: 2 },
      priority: 'standard',
    });
  assert.equal(orderA.status, 201);
  const orderAId = orderA.body.order._id;

  // MediQuick CANNOT view, cancel, rematch, or review FreshMart's order (403)
  assert.equal(
    (await request(app).get(`/api/orders/${orderAId}`).set('Authorization', `Bearer ${medi.token}`)).status,
    403
  );
  assert.equal(
    (await request(app).post(`/api/orders/${orderAId}/cancel`).set('Authorization', `Bearer ${medi.token}`).send({ reason: 'Unauthorized cancel' })).status,
    403
  );
  assert.equal(
    (await request(app).post(`/api/orders/${orderAId}/rematch`).set('Authorization', `Bearer ${medi.token}`)).status,
    403
  );
  assert.equal(
    (await request(app).post(`/api/orders/${orderAId}/review`).set('Authorization', `Bearer ${medi.token}`).send({ rating: 1 })).status,
    403
  );

  // Priya accepts Order A -> FreshMart cancels while ASSIGNED -> Priya is freed atomically
  const acceptA = await request(app)
    .post(`/api/orders/${orderAId}/accept`)
    .set('Authorization', `Bearer ${priya.token}`);
  assert.equal(acceptA.status, 200);

  const cancelAssigned = await request(app)
    .post(`/api/orders/${orderAId}/cancel`)
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({ reason: 'Customer cancelled before pickup' });
  assert.equal(cancelAssigned.status, 200);
  assert.equal(cancelAssigned.body.order.status, 'CANCELLED');

  const priyaAfterCancel = await Partner.findOne({ userId: priya.user._id });
  assert.equal(priyaAfterCancel.currentOrderId, null);
  assert.equal(priyaAfterCancel.isAvailable, true);

  // FreshMart creates Order B -> Priya accepts & picks up -> cancellation after PICKED_UP MUST fail (400)
  const orderB = await request(app)
    .post('/api/business/orders')
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({
      pickup: { address: 'Indiranagar 100ft Rd', coordinates: [77.6409, 12.9781] },
      drop: { address: 'Domlur Layout', coordinates: [77.6387, 12.961] },
      recipient: { name: 'Vikash Kumar', phone: '+91-9845002299' },
      packageDetails: { description: 'Fresh bread basket', category: 'food', weightKg: 1 },
      priority: 'express',
    });
  assert.equal(orderB.status, 201);
  const orderBId = orderB.body.order._id;

  assert.equal(
    (await request(app).post(`/api/orders/${orderBId}/accept`).set('Authorization', `Bearer ${priya.token}`)).status,
    200
  );
  assert.equal(
    (await request(app).patch(`/api/orders/${orderBId}/status`).set('Authorization', `Bearer ${priya.token}`).send({ status: 'PICKED_UP' })).status,
    200
  );

  // Cancel after PICKED_UP blocked
  const cancelAfterPickup = await request(app)
    .post(`/api/orders/${orderBId}/cancel`)
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({ reason: 'Too late' });
  assert.equal(cancelAfterPickup.status, 400);
  assert.equal(cancelAfterPickup.body.code, 'CANNOT_CANCEL_AFTER_PICKUP');

  // Review before DELIVERED blocked
  const earlyReview = await request(app)
    .post(`/api/orders/${orderBId}/review`)
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({ rating: 5, comment: 'Too early' });
  assert.equal(earlyReview.status, 400);
  assert.equal(earlyReview.body.code, 'NOT_DELIVERED');

  // Complete delivery -> invalid rating rejected (400), valid review accepted (201), duplicate review rejected (409)
  assert.equal(
    (await request(app).patch(`/api/orders/${orderBId}/status`).set('Authorization', `Bearer ${priya.token}`).send({ status: 'IN_TRANSIT' })).status,
    200
  );
  assert.equal(
    (await request(app).patch(`/api/orders/${orderBId}/status`).set('Authorization', `Bearer ${priya.token}`).send({ status: 'DELIVERED' })).status,
    200
  );

  const invalidRating = await request(app)
    .post(`/api/orders/${orderBId}/review`)
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({ rating: 6 });
  assert.equal(invalidRating.status, 400);

  const validReview = await request(app)
    .post(`/api/orders/${orderBId}/review`)
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({ rating: 5, comment: 'Smooth express delivery.' });
  assert.equal(validReview.status, 201);

  const duplicateReview = await request(app)
    .post(`/api/orders/${orderBId}/review`)
    .set('Authorization', `Bearer ${fresh.token}`)
    .send({ rating: 4, comment: 'Duplicate' });
  assert.equal(duplicateReview.status, 409);
  assert.equal(duplicateReview.body.code, 'REVIEW_EXISTS');
});

test('Workflow 6: Empty dashboard states and API 400/404 error handling', async () => {
  // Brand-new business with 0 orders returns clean zeroed dashboard
  const newBiz = await request(app).post('/api/auth/register').send({
    accountType: 'business',
    companyName: 'ZeroOrders Studio',
    contactPerson: 'Neha Shah',
    email: 'zeroorders@wf.test',
    phone: '+91-8041998877',
    password: 'StrongPass123',
    address: 'MG Road, Bengaluru',
  });
  assert.equal(newBiz.status, 201);

  const emptyDash = await request(app)
    .get('/api/business/dashboard')
    .set('Authorization', `Bearer ${newBiz.body.token}`);
  assert.equal(emptyDash.status, 200);
  assert.equal(emptyDash.body.stats.totalOrders, 0);
  assert.deepEqual(emptyDash.body.recentOrders, []);

  // Invalid ObjectId -> 400 INVALID_ID
  const badId = await request(app)
    .get('/api/orders/not-an-object-id')
    .set('Authorization', `Bearer ${newBiz.body.token}`);
  assert.equal(badId.status, 400);
  assert.equal(badId.body.code, 'INVALID_ID');

  // Non-existent valid ObjectId -> 404 ORDER_NOT_FOUND
  const missingOrder = await request(app)
    .get('/api/orders/507f1f77bcf86cd799439011')
    .set('Authorization', `Bearer ${newBiz.body.token}`);
  assert.equal(missingOrder.status, 404);
  assert.equal(missingOrder.body.code, 'ORDER_NOT_FOUND');
});
