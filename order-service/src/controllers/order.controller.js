const orderService = require('../services/order.service');

const userOf = (req) => req.header('x-user-id');
const isAdmin = (req) => req.header('x-user-role') === 'admin';
const requireInternal = (req, res) => {
  if (!process.env.INTERNAL_SERVICE_TOKEN || req.header('x-internal-token') !== process.env.INTERNAL_SERVICE_TOKEN) {
    res.status(403).json({ error: 'Internal service access required' });
    return false;
  }
  return true;
};

const wrap = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (err) {
    next(err);
  }
};

exports.getBasket = wrap(async (req, res) => {
  res.json(await orderService.getBasket(userOf(req)));
});

exports.addItem = wrap(async (req, res) => {
  const { cakeId, quantity } = req.body;
  res.status(201).json(await orderService.addItem(userOf(req), cakeId, quantity));
});

exports.updateItem = wrap(async (req, res) => {
  res.json(await orderService.updateItem(userOf(req), req.params.cakeId, req.body.quantity));
});

exports.removeItem = wrap(async (req, res) => {
  res.json(await orderService.removeItem(userOf(req), req.params.cakeId));
});

exports.checkout = wrap(async (req, res) => {
  res.status(201).json(await orderService.checkout(userOf(req), req.body.email || req.header('x-user-email'), req.body.paymentMethod));
});

exports.getOrder = wrap(async (req, res) => {
  const order = await orderService.getOrder(req.params.id, userOf(req), isAdmin(req));
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});

exports.myOrders = wrap(async (req, res) => res.json(await orderService.myOrders(userOf(req))));
exports.cancelOrder = wrap(async (req, res) => res.json(await orderService.cancelOrder(req.params.id, userOf(req))));
exports.adminOrders = wrap(async (req, res) => res.json(await orderService.adminOrders()));
exports.updateStatus = wrap(async (req, res) => res.json(await orderService.updateStatus(req.params.id, req.body.status)));
exports.internalGetOrder = wrap(async (req, res) => {
  if (!requireInternal(req, res)) return;
  const order = await orderService.internalGetOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});
exports.internalPaymentConfirmed = wrap(async (req, res) => {
  if (!requireInternal(req, res)) return;
  res.json(await orderService.paymentConfirmed(req.params.id, req.body.userId, req.body.paymentId));
});
exports.internalCancelOrder = wrap(async (req, res) => {
  if (!requireInternal(req, res)) return;
  res.json(await orderService.refundedAndCancelled(req.params.id, req.body.userId, req.body.paymentId, req.body.paymentStatus));
});
exports.internalPaymentRefunded = wrap(async (req, res) => {
  if (!requireInternal(req, res)) return;
  res.json(await orderService.paymentRefunded(req.params.id, req.body.userId, req.body.paymentId, req.body.paymentStatus));
});
