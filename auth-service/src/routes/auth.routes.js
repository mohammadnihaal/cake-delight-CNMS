const router = require('express').Router();
const Joi = require('joi');
const auth = require('../services/auth.service');

const schemas = {
  signup: Joi.object({ name: Joi.string().trim().min(2).max(100).required(), email: Joi.string().email().max(254).required(), password: Joi.string().min(8).max(128).required() }),
  signin: Joi.object({ email: Joi.string().email().required(), password: Joi.string().required() }),
  forgot: Joi.object({ email: Joi.string().email().required() }),
  reset: Joi.object({ token: Joi.string().hex().length(64).required(), password: Joi.string().min(8).max(128).required() }),
  user: Joi.object({ role: Joi.string().valid('customer', 'admin'), disabled: Joi.boolean() }).min(1),
  id: Joi.string().hex().length(24),
};
const wrap = (fn) => async (req, res, next) => {
  try {
    const { value, error } = fn.schema.validate(req.body, { abortEarly: false, stripUnknown: true });
    if (error) return res.status(400).json({ error: 'Validation failed', details: error.details.map((d) => d.message) });
    res.status(fn.status || 200).json(await fn.run(value, req));
  } catch (e) { next(e); }
};

router.post('/signup', wrap({ schema: schemas.signup, status: 201, run: auth.signup }));
router.post('/signin', wrap({ schema: schemas.signin, run: auth.signin }));
router.post('/forgot-password', wrap({ schema: schemas.forgot, run: async ({ email }) => { await auth.forgotPassword(email); return { message: 'If that email is registered, a reset link has been sent.' }; } }));
router.post('/reset-password', wrap({ schema: schemas.reset, run: async (body) => { await auth.resetPassword(body); return { message: 'Password updated. You can sign in now.' }; } }));
router.get('/admin/users', async (req, res, next) => {
  try { res.json(await auth.listUsers()); } catch (e) { next(e); }
});
router.patch('/admin/users/:id', async (req, res, next) => {
  try {
    const { value, error } = schemas.user.validate(req.body, { abortEarly: false, stripUnknown: true });
    if (error) return res.status(400).json({ error: 'Validation failed', details: error.details.map((d) => d.message) });
    res.json(await auth.updateUser(req.params.id, value, req.header('x-user-id')));
  } catch (e) { next(e); }
});
router.delete('/admin/users/:id', async (req, res, next) => {
  try {
    const { error } = schemas.id.validate(req.params.id);
    if (error) return res.status(400).json({ error: 'Invalid user ID' });
    res.json(await auth.deleteUser(req.params.id, req.header('x-user-id')));
  } catch (e) { next(e); }
});

module.exports = router;
