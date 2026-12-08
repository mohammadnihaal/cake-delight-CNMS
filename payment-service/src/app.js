const express = require('express');
const Joi = require('joi');
const service = require('./services/payment.service');
const app = express();
app.use(express.json({ limit: '32kb' }));
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'payment-service' }));
app.get('/config', (req, res) => res.json({ onlinePaymentsEnabled: service.configured(), provider: 'razorpay', currency: 'INR' }));
app.post('/payments/orders', async (req, res, next) => {
  try {
    const { value, error } = Joi.object({ orderId: Joi.string().hex().length(24).required() }).validate(req.body);
    if (error) return res.status(400).json({ error: 'Validation failed', details: error.details.map((d) => d.message) });
    res.status(201).json(await service.createIntent(value.orderId, req.header('x-user-id')));
  } catch (e) { next(e); }
});
app.post('/payments/verify', async (req, res, next) => {
  try {
    const schema = Joi.object({
      orderId: Joi.string().hex().length(24).required(),
      razorpay_order_id: Joi.string().required(),
      razorpay_payment_id: Joi.string().required(),
      razorpay_signature: Joi.string().hex().length(64).required(),
    });
    const { value, error } = schema.validate(req.body, { abortEarly: false });
    if (error) return res.status(400).json({ error: 'Validation failed', details: error.details.map((d) => d.message) });
    res.json(await service.verify(value, req.header('x-user-id')));
  } catch (e) { next(e); }
});
app.post('/payments/refunds', async (req, res, next) => {
  try {
    const { value, error } = Joi.object({ orderId: Joi.string().hex().length(24).required() }).validate(req.body);
    if (error) return res.status(400).json({ error: 'Validation failed', details: error.details.map((d) => d.message) });
    res.json(await service.refund(value.orderId, req.header('x-user-id')));
  } catch (e) { next(e); }
});
app.get('/payments/:orderId', async (req, res, next) => {
  try {
    if (!/^[0-9a-f]{24}$/i.test(req.params.orderId)) return res.status(400).json({ error: 'Invalid order id' });
    const payment = await service.status(req.params.orderId, req.header('x-user-id'));
    if (!payment) return res.status(404).json({ error: 'Payment not found' });
    res.json(payment);
  } catch (e) { next(e); }
});
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error('[payment] error:', err.message);
  res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
});
module.exports = app;
