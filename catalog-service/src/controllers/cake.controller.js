const cakeService = require('../services/cake.service');

exports.list = async (req, res, next) => {
  try {
    res.json(await cakeService.list(req.query));
  } catch (err) {
    next(err);
  }
};

exports.categories = async (req, res, next) => {
  try {
    res.json(await cakeService.categories());
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const cake = await cakeService.getById(req.params.id);
    if (!cake) return res.status(404).json({ error: 'Cake not found' });
    res.json(cake);
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try { res.status(201).json(await cakeService.create(req.body)); }
  catch (err) { next(err); }
};
exports.update = async (req, res, next) => {
  try {
    const cake = await cakeService.update(req.params.id, req.body);
    if (!cake) return res.status(404).json({ error: 'Cake not found' });
    res.json(cake);
  } catch (err) { next(err); }
};
exports.remove = async (req, res, next) => {
  try {
    const cake = await cakeService.remove(req.params.id);
    if (!cake) return res.status(404).json({ error: 'Cake not found' });
    res.json({ message: 'Cake deleted', id: cake._id });
  } catch (err) { next(err); }
};
