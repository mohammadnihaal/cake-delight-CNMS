const express = require('express');
const notificationService = require('./services/notification.service');
const mailService = require('./services/mail.service');

const app = express();
app.use(express.json({ limit: '32kb' }));
app.use((req, res, next) => {
  console.log(`[notification] ${req.method} ${req.originalUrl}`);
  next();
});

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'notification-service' }));

// Delivery status of recent notifications
app.get('/notifications', async (req, res, next) => {
  try {
    res.json(await notificationService.list());
  } catch (err) {
    next(err);
  }
});

app.post('/internal/password-reset', async (req, res, next) => {
  try {
    const token = process.env.INTERNAL_SERVICE_TOKEN || '';
    if (!token || req.header('x-internal-token') !== token) return res.status(403).json({ error: 'Internal service access required' });
    const { email, resetUrl } = req.body || {};
    if (!email || !resetUrl || !/^https?:\/\//.test(resetUrl)) return res.status(400).json({ error: 'Invalid reset request' });
    await mailService.sendPasswordReset(email, resetUrl);
    res.status(202).json({ accepted: true });
  } catch (err) { next(err); }
});

app.post('/internal/account-created', async (req, res, next) => {
  try {
    const token = process.env.INTERNAL_SERVICE_TOKEN || '';
    if (!token || req.header('x-internal-token') !== token) return res.status(403).json({ error: 'Internal service access required' });
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Invalid account-created notification request' });
    }
    await mailService.sendAccountCreatedEmail(email);
    res.status(202).json({ accepted: true });
  } catch (err) { next(err); }
});

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  console.error('[notification] error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
