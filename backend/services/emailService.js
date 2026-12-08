const nodemailer = require('nodemailer');
const config = require('../config/env');

let testResetSink = null;
let transporter = null;

function isEmailConfigured() {
  return Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);
}

function getTransporter() {
  if (!isEmailConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    });
  }
  return transporter;
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return '***';
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * Registers an in-memory capture callback during automated tests so reset tokens
 * can be verified without ever returning tokens in HTTP API responses or logs.
 */
function setTestResetSink(fn) {
  testResetSink = typeof fn === 'function' ? fn : null;
}

async function sendPasswordResetInstructions({ email, resetToken, expiresMinutes }) {
  const baseUrl = config.clientUrls[0] || 'http://localhost:5173';
  const resetLink = `${baseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

  if (config.nodeEnv === 'test' && testResetSink) {
    testResetSink({ email, resetToken, resetLink, expiresMinutes });
    return { delivered: true, transport: 'test_sink' };
  }

  const smtpClient = getTransporter();
  if (smtpClient) {
    await smtpClient.sendMail({
      from: config.smtp.from,
      to: email,
      subject: 'SwiftFleet — Password Reset Request',
      text: `You requested a password reset for your SwiftFleet account. Open the link below within ${expiresMinutes} minutes:\n\n${resetLink}\n\nIf you did not request this, you can safely ignore this email.`,
      html: `<p>You requested a password reset for your <strong>SwiftFleet</strong> account.</p><p>This single-use link expires in ${expiresMinutes} minutes:</p><p><a href="${resetLink}">Reset Password</a></p><p>If you did not request this, please ignore this message.</p>`,
    });
    return { delivered: true, transport: 'smtp' };
  }

  // Never log raw reset tokens or secrets to stdout
  if (config.nodeEnv !== 'test') {
    console.warn(
      `[Email] SMTP provider is not configured. Password reset email could not be dispatched to ${maskEmail(
        email
      )}. Configure SMTP_HOST, SMTP_USER, and SMTP_PASS in backend/.env.`
    );
  }
  return { delivered: false, transport: 'unconfigured' };
}

async function sendTransactionalEmail({ to, subject, text, html }) {
  const smtpClient = getTransporter();
  if (!smtpClient) {
    return { delivered: false, transport: 'unconfigured' };
  }
  await smtpClient.sendMail({
    from: config.smtp.from,
    to,
    subject,
    text,
    html: html || `<p>${text}</p>`,
  });
  return { delivered: true, transport: 'smtp' };
}

module.exports = {
  isEmailConfigured,
  sendPasswordResetInstructions,
  sendTransactionalEmail,
  setTestResetSink,
};
