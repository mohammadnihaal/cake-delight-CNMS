const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const AuthUser = require('./models/auth-user.model');
const app = require('./app');
const PORT = process.env.PORT || 3005;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/cakedelight';
async function start() {
  for (;;) {
    try { await mongoose.connect(MONGO_URI); break; }
    catch (err) { console.error('[auth] MongoDB not ready; retrying'); await new Promise((r) => setTimeout(r, 3000)); }
  }
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (email && password.length >= 8) {
    const existing = await AuthUser.findOne({ email }).select('+passwordHash');
    if (!existing) {
      await AuthUser.create({
        name: process.env.ADMIN_NAME || 'Store Admin',
        email,
        passwordHash: await bcrypt.hash(password, 12),
        role: 'admin',
        bootstrapAdmin: true,
      });
      console.log('[auth] bootstrapped the configured store admin');
    } else if (!existing.bootstrapAdmin) {
      existing.name = process.env.ADMIN_NAME || existing.name || 'Store Admin';
      existing.passwordHash = await bcrypt.hash(password, 12);
      existing.role = 'admin';
      existing.bootstrapAdmin = true;
      await existing.save();
      console.log('[auth] promoted the configured bootstrap account');
    }
  }
  app.listen(PORT, () => console.log('[auth] listening on ' + PORT));
}
start();
