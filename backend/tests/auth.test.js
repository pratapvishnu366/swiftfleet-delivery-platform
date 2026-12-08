process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';
process.env.MATCH_OFFER_TIMEOUT_SEC = '0';

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const request = require('supertest');

const app = require('../app');
const config = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { seedDatabase } = require('../scripts/seedData');
const { setTestResetSink } = require('../services/emailService');
const { User, Partner, Order } = require('../models');

test.before(async () => {
  await connectDB();
  await seedDatabase({ force: true, silent: true });
});

test.after(async () => {
  setTestResetSink(null);
  await disconnectDB();
});

async function loginAs(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `Login failed for ${email}: ${res.body.message}`);
  return res.body;
}

test('Auth 1: Successful adult partner registration (no passwordHash leaked)', async () => {
  const res = await request(app).post('/api/auth/register').send({
    accountType: 'partner',
    name: 'Nikhil Rao',
    email: 'nikhil.partner@auth.test',
    phone: '+91-9845001001',
    password: 'StrongPass123',
    address: 'Indiranagar 2nd Stage, Bengaluru',
    dateOfBirth: '1996-08-10',
    vehicleType: 'bike',
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.user.role, 'partner');
  assert.equal(res.body.user.passwordHash, undefined);
  assert.equal(res.body.user.resetPasswordToken, undefined);
  assert.equal(res.body.accountState.verificationStatus, 'pending');
  assert.equal(res.body.accountState.isAdult, true);
  assert.ok(res.body.token);
  assert.ok(res.body.refreshToken);
});

test('Auth 2: Successful business registration', async () => {
  const res = await request(app).post('/api/auth/register').send({
    accountType: 'business',
    companyName: 'MetroPack Supply Co',
    contactPerson: 'Aarti Kulkarni',
    email: 'metropack@auth.test',
    phone: '+91-8041223344',
    password: 'StrongPass123',
    address: 'Koramangala 6th Block, Bengaluru',
    businessCategory: 'ecommerce',
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.user.role, 'business');
  assert.equal(res.body.profile.companyName, 'MetroPack Supply Co');
  assert.equal(res.body.user.passwordHash, undefined);
});

test('Auth 3: Duplicate email rejection returns 409', async () => {
  const res = await request(app).post('/api/auth/register').send({
    accountType: 'business',
    companyName: 'Duplicate Corp',
    contactPerson: 'Test User',
    email: 'metropack@auth.test',
    phone: '+91-8041223345',
    password: 'StrongPass123',
    address: 'HSR Layout, Bengaluru',
  });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'EMAIL_TAKEN');
});

test('Auth 4: Invalid email and weak password validation return 400', async () => {
  const badEmail = await request(app).post('/api/auth/register').send({
    accountType: 'business',
    companyName: 'Bad Email Co',
    contactPerson: 'Test',
    email: 'not-an-email',
    phone: '+91-9845001122',
    password: 'StrongPass123',
    address: 'Bengaluru, Karnataka',
  });
  assert.equal(badEmail.status, 400);
  assert.equal(badEmail.body.code, 'VALIDATION_ERROR');

  const shortPassword = await request(app).post('/api/auth/register').send({
    accountType: 'business',
    companyName: 'Weak Pass Co',
    contactPerson: 'Test',
    email: 'weakpass@auth.test',
    phone: '+91-9845001122',
    password: 'short',
    address: 'Bengaluru, Karnataka',
  });
  assert.equal(shortPassword.status, 400);

  const lettersOnlyPassword = await request(app).post('/api/auth/register').send({
    accountType: 'business',
    companyName: 'No Digits Co',
    contactPerson: 'Test',
    email: 'nodigits@auth.test',
    phone: '+91-9845001122',
    password: 'OnlyLettersPassword',
    address: 'Bengaluru, Karnataka',
  });
  assert.equal(lettersOnlyPassword.status, 400);
});

test('Auth 5: Login succeeds with valid credentials and fails with invalid credentials', async () => {
  const ok = await request(app).post('/api/auth/login').send({
    email: 'metropack@auth.test',
    password: 'StrongPass123',
  });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  assert.ok(ok.body.refreshToken);
  assert.equal(ok.body.user.passwordHash, undefined);

  const wrongPass = await request(app).post('/api/auth/login').send({
    email: 'metropack@auth.test',
    password: 'WrongPassword99',
  });
  assert.equal(wrongPass.status, 401);
  assert.equal(wrongPass.body.code, 'INVALID_CREDENTIALS');

  const unknownUser = await request(app).post('/api/auth/login').send({
    email: 'nobody@auth.test',
    password: 'StrongPass123',
  });
  assert.equal(unknownUser.status, 401);
});

test('Auth 6: Unauthorized access without token, expired token, invalid token, and refresh flow', async () => {
  const noToken = await request(app).get('/api/auth/profile');
  assert.equal(noToken.status, 401);
  assert.equal(noToken.body.code, 'UNAUTHORIZED');

  const badToken = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', 'Bearer not.a.valid.jwt');
  assert.equal(badToken.status, 401);
  assert.equal(badToken.body.code, 'INVALID_TOKEN');

  const session = await loginAs('metropack@auth.test', 'StrongPass123');

  // Expired access token
  const expiredToken = jwt.sign(
    { sub: session.user._id, role: 'business', tv: 0, type: 'access' },
    config.jwtSecret,
    { expiresIn: -10 }
  );
  const expiredRes = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', `Bearer ${expiredToken}`);
  assert.equal(expiredRes.status, 401);
  assert.equal(expiredRes.body.code, 'TOKEN_EXPIRED');

  // Refresh token must NOT be accepted as an access token
  const refreshAsAccess = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', `Bearer ${session.refreshToken}`);
  assert.equal(refreshAsAccess.status, 401);

  // Valid refresh rotates and returns a working access token
  const refreshed = await request(app)
    .post('/api/auth/refresh')
    .send({ refreshToken: session.refreshToken });
  assert.equal(refreshed.status, 200);
  assert.ok(refreshed.body.token);
  assert.ok(refreshed.body.refreshToken);

  const profileWithRefreshed = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', `Bearer ${refreshed.body.token}`);
  assert.equal(profileWithRefreshed.status, 200);
});

test('Auth 7: Role-based access restrictions and IDOR prevention', async () => {
  const partner = await loginAs('arjun.partner@swiftfleet.dev', 'Partner@1234');
  const bizFresh = await loginAs('freshmart@swiftfleet.dev', 'Business@1234');
  const bizMedi = await loginAs('mediquick@swiftfleet.dev', 'Business@1234');

  // Partner cannot access Business or Admin endpoints
  assert.equal(
    (await request(app).get('/api/business/dashboard').set('Authorization', `Bearer ${partner.token}`)).status,
    403
  );
  assert.equal(
    (await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${partner.token}`)).status,
    403
  );

  // Business cannot access Partner or Admin endpoints
  assert.equal(
    (await request(app).get('/api/partners/profile').set('Authorization', `Bearer ${bizFresh.token}`)).status,
    403
  );
  assert.equal(
    (await request(app).get('/api/admin/users').set('Authorization', `Bearer ${bizFresh.token}`)).status,
    403
  );

  // IDOR check: FreshMart cannot inspect MediQuick's order
  const mediOrder = await Order.findOne({ orderCode: 'ORD-2026-DEV201' });
  assert.ok(mediOrder);
  const idorRes = await request(app)
    .get(`/api/orders/${mediOrder._id}`)
    .set('Authorization', `Bearer ${bizFresh.token}`);
  assert.equal(idorRes.status, 403);

  // MediQuick CAN inspect its own order
  const ownOrderRes = await request(app)
    .get(`/api/orders/${mediOrder._id}`)
    .set('Authorization', `Bearer ${bizMedi.token}`);
  assert.equal(ownOrderRes.status, 200);
});

test('Auth 8: Attempted privilege escalation and public admin registration are blocked', async () => {
  // Direct public admin registration
  const adminReg = await request(app).post('/api/auth/register').send({
    accountType: 'admin',
    name: 'Rogue Admin',
    email: 'rogue@auth.test',
    phone: '+91-9000000001',
    password: 'StrongPass123',
  });
  assert.equal(adminReg.status, 403);
  assert.equal(adminReg.body.code, 'ADMIN_REGISTRATION_FORBIDDEN');

  // Sneaky mixed fields (accountType=partner, role=admin)
  const sneakyReg = await request(app).post('/api/auth/register').send({
    accountType: 'partner',
    role: 'admin',
    name: 'Sneaky User',
    email: 'sneaky@auth.test',
    phone: '+91-9000000002',
    password: 'StrongPass123',
    address: 'Indiranagar, Bengaluru',
    dateOfBirth: '1995-01-01',
  });
  assert.equal(sneakyReg.status, 403);
  assert.equal(sneakyReg.body.code, 'ADMIN_REGISTRATION_FORBIDDEN');

  // Attempt to escalate role via PATCH /api/auth/profile
  const partner = await loginAs('nikhil.partner@auth.test', 'StrongPass123');
  const escalateRole = await request(app)
    .patch('/api/auth/profile')
    .set('Authorization', `Bearer ${partner.token}`)
    .send({ name: 'Nikhil Rao', role: 'admin' });
  assert.equal(escalateRole.status, 403);
  assert.equal(escalateRole.body.code, 'PRIVILEGE_ESCALATION_FORBIDDEN');

  // Verify role remained strictly 'partner' in DB
  const dbUser = await User.findById(partner.user._id);
  assert.equal(dbUser.role, 'partner');
});

test('Auth 9: Underage partner registration rejected and no admin override allowed', async () => {
  const underageReg = await request(app).post('/api/auth/register').send({
    accountType: 'partner',
    name: 'Minor Applicant',
    email: 'minor@auth.test',
    phone: '+91-9845009999',
    password: 'StrongPass123',
    address: 'Koramangala, Bengaluru',
    dateOfBirth: '2014-05-15',
  });
  assert.equal(underageReg.status, 400);
  assert.equal(underageReg.body.code, 'UNDERAGE_PARTNER');

  // Even if an underage partner record existed in DB, admin approval MUST reject (no override)
  const admin = await loginAs('admin@swiftfleet.dev', 'Admin@1234');
  const tempUser = await User.create({
    name: 'Edge Underage',
    email: 'edge.minor@auth.test',
    phone: '+91-9845009998',
    passwordHash: await User.hashPassword('StrongPass123'),
    role: 'partner',
    status: 'active',
  });
  const tempPartner = await Partner.create({
    userId: tempUser._id,
    address: 'Bengaluru',
    dateOfBirth: new Date('2012-01-01'),
    verificationStatus: 'under_review',
  });

  const adminApproveAttempt = await request(app)
    .patch(`/api/admin/partners/${tempPartner._id}/approve`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ note: 'Attempt override' });
  assert.equal(adminApproveAttempt.status, 400);
  assert.equal(adminApproveAttempt.body.code, 'UNDERAGE_PARTNER');
});

test('Auth 10: Suspended account blocked from login, protected routes, and token refresh', async () => {
  const admin = await loginAs('admin@swiftfleet.dev', 'Admin@1234');
  const biz = await loginAs('metropack@auth.test', 'StrongPass123');

  const suspendRes = await request(app)
    .patch(`/api/admin/users/${biz.user._id}/status`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ status: 'suspended', reason: 'Policy violation audit test' });
  assert.equal(suspendRes.status, 200);

  // Existing access token blocked
  const profileBlocked = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', `Bearer ${biz.token}`);
  assert.equal(profileBlocked.status, 403);
  assert.equal(profileBlocked.body.code, 'ACCOUNT_SUSPENDED');

  // Existing refresh token blocked
  const refreshBlocked = await request(app)
    .post('/api/auth/refresh')
    .send({ refreshToken: biz.refreshToken });
  assert.equal(refreshBlocked.status, 403);
  assert.equal(refreshBlocked.body.code, 'ACCOUNT_SUSPENDED');

  // Fresh login blocked
  const loginBlocked = await request(app).post('/api/auth/login').send({
    email: 'metropack@auth.test',
    password: 'StrongPass123',
  });
  assert.equal(loginBlocked.status, 403);
  assert.equal(loginBlocked.body.code, 'ACCOUNT_SUSPENDED');
});

test('Auth 11: Password change verifies current password and revokes older tokens', async () => {
  const session = await loginAs('nikhil.partner@auth.test', 'StrongPass123');

  const wrongCurrent = await request(app)
    .patch('/api/auth/change-password')
    .set('Authorization', `Bearer ${session.token}`)
    .send({ currentPassword: 'WrongPassword1', newPassword: 'UpdatedPass456' });
  assert.equal(wrongCurrent.status, 400);
  assert.equal(wrongCurrent.body.code, 'INVALID_CURRENT_PASSWORD');

  const changed = await request(app)
    .patch('/api/auth/change-password')
    .set('Authorization', `Bearer ${session.token}`)
    .send({ currentPassword: 'StrongPass123', newPassword: 'UpdatedPass456' });
  assert.equal(changed.status, 200);
  assert.ok(changed.body.token);

  // Old token is revoked via tokenVersion increment
  const oldTokenCheck = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', `Bearer ${session.token}`);
  assert.equal(oldTokenCheck.status, 401);
  assert.equal(oldTokenCheck.body.code, 'SESSION_REVOKED');

  // New token works
  const newTokenCheck = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', `Bearer ${changed.body.token}`);
  assert.equal(newTokenCheck.status, 200);
});

test('Auth 12: Password reset token expiry, single-use reuse prevention, and zero API leakage', async () => {
  let capturedToken = null;
  setTestResetSink(({ resetToken }) => {
    capturedToken = resetToken;
  });

  const forgotRes = await request(app)
    .post('/api/auth/forgot-password')
    .send({ email: 'nikhil.partner@auth.test' });
  assert.equal(forgotRes.status, 200);
  assert.equal(forgotRes.body.resetPasswordToken, undefined);
  assert.equal(forgotRes.body.devResetToken, undefined);
  assert.equal(forgotRes.body.token, undefined);
  assert.ok(capturedToken);

  // Force-expire token to verify expiry check
  await User.findOneAndUpdate(
    { email: 'nikhil.partner@auth.test' },
    { $set: { resetPasswordExpires: new Date(Date.now() - 60 * 1000) } }
  );
  const expiredReset = await request(app).post('/api/auth/reset-password').send({
    token: capturedToken,
    newPassword: 'ResetPassword789',
  });
  assert.equal(expiredReset.status, 400);
  assert.equal(expiredReset.body.code, 'INVALID_RESET_TOKEN');

  // Request a fresh valid reset token
  capturedToken = null;
  const forgotAgain = await request(app)
    .post('/api/auth/forgot-password')
    .send({ email: 'nikhil.partner@auth.test' });
  assert.equal(forgotAgain.status, 200);
  assert.ok(capturedToken);
  setTestResetSink(null);

  // First reset succeeds
  const firstReset = await request(app).post('/api/auth/reset-password').send({
    token: capturedToken,
    newPassword: 'ResetPassword789',
  });
  assert.equal(firstReset.status, 200);

  // Second attempt reusing the exact same token MUST fail
  const reuseReset = await request(app).post('/api/auth/reset-password').send({
    token: capturedToken,
    newPassword: 'AnotherPassword999',
  });
  assert.equal(reuseReset.status, 400);
  assert.equal(reuseReset.body.code, 'INVALID_RESET_TOKEN');

  // Login succeeds with the reset password
  const relogin = await loginAs('nikhil.partner@auth.test', 'ResetPassword789');
  assert.equal(relogin.user.role, 'partner');
});
