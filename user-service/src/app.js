const express = require('express');
const Joi = require('joi');
const Profile = require('./models/profile.model');
const app = express();
app.use(express.json({ limit: '32kb' }));
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'user-service' }));

app.get('/profile', async (req, res, next) => {
  try {
    const userId = req.header('x-user-id');
    let profile = await Profile.findOne({ userId });
    if (!profile) profile = await Profile.create({
      userId, name: req.header('x-user-name') || 'Cake Delight customer',
      email: req.header('x-user-email') || '',
    });
    res.json(profile);
  } catch (e) { next(e); }
});
app.patch('/profile', async (req, res, next) => {
  try {
    const schema = Joi.object({
      name: Joi.string().trim().min(2).max(100),
      phone: Joi.string().trim().allow('').max(30),
      address: Joi.string().trim().allow('').max(500),
    }).min(1);
    const { value, error } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
    if (error) return res.status(400).json({ error: 'Validation failed', details: error.details.map((d) => d.message) });
    const userId = req.header('x-user-id');
    const profile = await Profile.findOneAndUpdate(
      { userId },
      { $set: { ...value, name: value.name || req.header('x-user-name') || 'Cake Delight customer', email: req.header('x-user-email') || '' } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.json(profile);
  } catch (e) { next(e); }
});
app.get('/admin/profiles', async (req, res, next) => {
  try { res.json(await Profile.find().sort({ updatedAt: -1 }).limit(500)); }
  catch (e) { next(e); }
});
app.delete('/internal/profiles/:userId', async (req, res, next) => {
  try {
    const token = process.env.INTERNAL_SERVICE_TOKEN || '';
    if (!token || req.header('x-internal-token') !== token) return res.status(403).json({ error: 'Internal service access required' });
    if (!/^[0-9a-f]{24}$/i.test(req.params.userId)) return res.status(400).json({ error: 'Invalid user ID' });
    const result = await Profile.deleteOne({ userId: req.params.userId });
    res.json({ deleted: result.deletedCount > 0 });
  } catch (e) { next(e); }
});
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  console.error('[user] error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});
module.exports = app;
