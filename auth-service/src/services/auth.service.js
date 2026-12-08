const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const AuthUser = require('../models/auth-user.model');

const httpError = (status, message) => Object.assign(new Error(message), { status });
const secret = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET must be configured');
  return process.env.JWT_SECRET;
};
const tokenFor = (user) => jwt.sign(
  { sub: user._id.toString(), email: user.email, name: user.name, role: user.role },
  secret(),
  { expiresIn: '8h', issuer: 'cake-delight' }
);
const publicUser = (user) => ({
  id: user._id.toString(), name: user.name, email: user.email, role: user.role,
});

async function signup({ name, email, password }) {
  const normalizedEmail = email.toLowerCase();
  if (await AuthUser.exists({ email: normalizedEmail })) throw httpError(409, 'An account with this email already exists');
  const user = await AuthUser.create({
    name, email: normalizedEmail, passwordHash: await bcrypt.hash(password, 12), role: 'customer',
  });
  sendAccountCreatedAlert(user.email);
  return { token: tokenFor(user), user: publicUser(user) };
}

async function signin({ email, password }) {
  const user = await AuthUser.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user || user.disabled || !(await bcrypt.compare(password, user.passwordHash))) {
    throw httpError(401, 'Email or password is incorrect');
  }
  const result = { token: tokenFor(user), user: publicUser(user) };
  return result;
}

async function sendAccountCreatedAlert(email) {
  const notificationUrl = process.env.NOTIFICATION_URL || 'http://localhost:3004';
  try {
    const response = await fetch(notificationUrl + '/internal/account-created', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Token': process.env.INTERNAL_SERVICE_TOKEN || '' },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Account-created email returned HTTP ' + response.status);
  } catch (err) {
    console.error('[auth] account-created email could not be sent:', err.message);
  }
}

async function forgotPassword(email) {
  const user = await AuthUser.findOne({ email: email.toLowerCase() });
  if (!user || user.disabled) return;
  const raw = crypto.randomBytes(32).toString('hex');
  user.resetTokenHash = crypto.createHash('sha256').update(raw).digest('hex');
  user.resetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();
  const base = process.env.FRONTEND_URL || 'http://localhost:3000';
  const notificationUrl = process.env.NOTIFICATION_URL || 'http://localhost:3004';
  try {
    const response = await fetch(notificationUrl + '/internal/password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Token': process.env.INTERNAL_SERVICE_TOKEN || '' },
      body: JSON.stringify({ email: user.email, resetUrl: base + '/?resetToken=' + raw }),
    });
    if (!response.ok) throw new Error('Password reset email returned HTTP ' + response.status);
  } catch (err) {
    // Keep the public response identical for known and unknown addresses.
    console.error('[auth] password reset email could not be sent:', err.message);
  }
}

async function resetPassword({ token, password }) {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const user = await AuthUser.findOne({
    resetTokenHash: tokenHash, resetExpiresAt: { $gt: new Date() }, disabled: false,
  }).select('+resetTokenHash +resetExpiresAt');
  if (!user) throw httpError(400, 'Reset link is invalid or expired');
  user.passwordHash = await bcrypt.hash(password, 12);
  user.resetTokenHash = undefined;
  user.resetExpiresAt = undefined;
  await user.save();
}

async function listUsers() {
  return (await AuthUser.find().select('name email role disabled createdAt').sort({ createdAt: -1 }))
    .map((u) => ({ ...publicUser(u), disabled: u.disabled, createdAt: u.createdAt }));
}

async function updateUser(id, { role, disabled }, actorId) {
  const user = await AuthUser.findById(id);
  if (!user) throw httpError(404, 'User not found');
  const removesAdmin = user.role === 'admin' && (role === 'customer' || disabled === true);
  if (removesAdmin && await AuthUser.countDocuments({ role: 'admin', disabled: false }) <= 1) {
    throw httpError(409, 'Keep at least one active administrator');
  }
  if (id === actorId && removesAdmin) throw httpError(409, 'You cannot remove your own administrator access');
  if (role) user.role = role;
  if (disabled !== undefined) user.disabled = disabled;
  await user.save();
  return { ...publicUser(user), disabled: user.disabled };
}

async function deleteUser(id, actorId) {
  const user = await AuthUser.findById(id);
  if (!user) throw httpError(404, 'User not found');
  if (id === actorId) throw httpError(409, 'You cannot delete your own administrator account');
  if (user.role === 'admin' && !user.disabled && await AuthUser.countDocuments({ role: 'admin', disabled: false }) <= 1) {
    throw httpError(409, 'Keep at least one active administrator');
  }

  const userUrl = process.env.USER_URL || 'http://localhost:3006';
  const response = await fetch(userUrl + '/internal/profiles/' + encodeURIComponent(id), {
    method: 'DELETE',
    headers: { 'X-Internal-Token': process.env.INTERNAL_SERVICE_TOKEN || '' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw httpError(502, 'Could not remove the user profile; account was not deleted');

  await AuthUser.deleteOne({ _id: id });
  return { id, deleted: true };
}

module.exports = { signup, signin, forgotPassword, resetPassword, listUsers, updateUser, deleteUser };
