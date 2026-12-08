const readline = require('readline');
const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models');

/**
 * Secure administrator provisioning CLI (no public admin registration).
 * Reads credentials from environment variables OR securely prompts interactively.
 *
 * Non-interactive usage:
 *   ADMIN_EMAIL=admin@company.com ADMIN_PASSWORD=StrongPassword123! ADMIN_NAME="Ops Admin" node scripts/createAdmin.js
 */
function promptLine(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function promptHiddenPassword(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const stdout = process.stdout;
    const onData = (char) => {
      const str = char.toString('utf8');
      if (str === '\r' || str === '\n' || str === '\u0004') {
        stdout.write('\n');
        process.stdin.removeListener('data', onData);
      } else {
        stdout.clearLine?.(0);
        stdout.cursorTo?.(0);
        stdout.write(`${question}${'*'.repeat(rl.line.length)}`);
      }
    };
    process.stdin.on('data', onData);
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function validateStrongPassword(password) {
  return (
    typeof password === 'string' &&
    password.length >= 10 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password)
  );
}

async function createAdmin() {
  let email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  let password = process.env.ADMIN_PASSWORD || '';
  let name = (process.env.ADMIN_NAME || '').trim();
  let phone = (process.env.ADMIN_PHONE || '').trim();

  if ((!email || !password) && process.stdin.isTTY) {
    console.log('=== SwiftFleet Secure Administrator Provisioning ===');
    if (!email) email = (await promptLine('Administrator Email: ')).toLowerCase();
    if (!name) name = (await promptLine('Full Name [System Administrator]: ')) || 'System Administrator';
    if (!phone) phone = (await promptLine('Phone [+91-9800000000]: ')) || '+91-9800000000';
    if (!password) password = await promptHiddenPassword('Strong Password (min 10 chars, upper+lower+digit): ');
  }

  name = name || 'System Administrator';
  phone = phone || '+91-9800000000';

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    console.error('Error: Valid ADMIN_EMAIL is required.');
    process.exit(1);
  }
  if (!validateStrongPassword(password)) {
    console.error(
      'Error: ADMIN_PASSWORD must be at least 10 characters and contain uppercase, lowercase, and a number.'
    );
    process.exit(1);
  }

  try {
    await connectDB();
    const existing = await User.findOne({ email });
    if (existing) {
      console.error(`An account with email ${email} already exists.`);
      process.exitCode = 1;
      return;
    }

    const passwordHash = await User.hashPassword(password);
    const admin = await User.create({
      name,
      email,
      phone,
      passwordHash,
      role: 'admin',
      status: 'active',
    });

    console.log(`Administrator account provisioned successfully: ${admin.email} (${admin._id})`);
  } finally {
    await disconnectDB();
  }
}

createAdmin();
