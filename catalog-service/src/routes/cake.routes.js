const router = require('express').Router();
const controller = require('../controllers/cake.controller');
const { validateList, validateId } = require('../validators/cake.validator');
const Joi = require('joi');

const cakeBody = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  description: Joi.string().allow('').max(1000).default(''),
  category: Joi.string().trim().min(2).max(50).required(),
  price: Joi.number().min(0).required(),
  available: Joi.boolean().default(true),
  imageUrl: Joi.string().uri({ scheme: ['http', 'https'] }).allow('').default(''),
});
const validateCake = (req, res, next) => {
  const schema = req.method === 'POST' ? cakeBody : cakeBody.fork(['name', 'category', 'price'], (field) => field.optional());
  const { value, error } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) return res.status(400).json({ error: 'Validation failed', details: error.details.map((d) => d.message) });
  req.body = value;
  next();
};

router.get('/admin/cakes', controller.list);
router.post('/admin/cakes', validateCake, controller.create);
router.put('/admin/cakes/:id', validateId, validateCake, controller.update);
router.delete('/admin/cakes/:id', validateId, controller.remove);
router.get('/', validateList, controller.list);
router.get('/categories', controller.categories);
router.get('/:id', validateId, controller.getById);

module.exports = router;
