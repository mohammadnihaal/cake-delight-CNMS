const crypto = require('crypto');
const Order = require('../models/order.model');
const catalogClient = require('./catalog.client');
const publisher = require('./publisher.service');

const httpError = (status, message) => Object.assign(new Error(message), { status });

const recalc = (order) => {
  order.total =
    Math.round(order.items.reduce((sum, i) => sum + i.price * i.quantity, 0) * 100) / 100;
};

async function getBasket(userId) {
  let basket = await Order.findOne({ userId, status: 'BASKET' });
  if (!basket) basket = await Order.create({ userId });
  return basket;
}

async function addItem(userId, cakeId, quantity) {
  const cake = await catalogClient.getCake(cakeId);
  if (!cake) throw httpError(404, 'Cake not found');
  if (!cake.available) throw httpError(409, 'Cake is not available');

  const basket = await getBasket(userId);
  const existing = basket.items.find((i) => i.cakeId.toString() === cakeId);
  if (existing) {
    if (existing.quantity + quantity > 50) throw httpError(400, 'A cake quantity cannot exceed 50');
    existing.quantity += quantity;
    existing.price = cake.price;
  } else {
    basket.items.push({ cakeId, name: cake.name, price: cake.price, quantity });
  }
  recalc(basket);
  return basket.save();
}

async function updateItem(userId, cakeId, quantity) {
  const basket = await getBasket(userId);
  const item = basket.items.find((i) => i.cakeId.toString() === cakeId);
  if (!item) throw httpError(404, 'Item not in basket');
  item.quantity = quantity;
  recalc(basket);
  return basket.save();
}

async function removeItem(userId, cakeId) {
  const basket = await getBasket(userId);
  basket.items = basket.items.filter((i) => i.cakeId.toString() !== cakeId);
  recalc(basket);
  return basket.save();
}

function completedEvent(order, userId, email) {
  return {
    eventId: crypto.randomUUID(), type: 'order.completed', occurredAt: new Date().toISOString(),
    orderId: order._id.toString(), userId, email,
    items: order.items.map((i) => ({ cakeId: i.cakeId.toString(), name: i.name, quantity: i.quantity, price: i.price })),
    total: order.total,
  };
}

async function checkout(userId, email, paymentMethod = 'COD') {
  const basket = await getBasket(userId);
  if (basket.items.length === 0) throw httpError(400, 'Basket is empty');

  basket.status = paymentMethod === 'RAZORPAY' ? 'PENDING_PAYMENT' : 'PLACED';
  basket.paymentMethod = paymentMethod;
  basket.paymentStatus = paymentMethod === 'RAZORPAY' ? 'PENDING' : 'COD_PENDING';
  basket.email = email;
  recalc(basket);
  await basket.save();

  if (paymentMethod === 'COD') await publishConfirmation(basket, userId, email);
  return basket;
}

async function publishConfirmation(order, userId, email) {
  try { await publisher.publishOrderCompleted(completedEvent(order, userId, email)); }
  catch (err) { console.error('[order] could not publish order.completed:', err.message); }
}

const getOrder = (id, userId, admin = false) =>
  Order.findOne({ _id: id, status: { $ne: 'BASKET' }, ...(admin ? {} : { userId }) });
const myOrders = (userId) => Order.find({ userId, status: { $ne: 'BASKET' } }).sort({ createdAt: -1 });
const adminOrders = () => Order.find({ status: { $ne: 'BASKET' } }).sort({ createdAt: -1 }).limit(500);

async function cancelOrder(id, userId) {
  const order = await Order.findOne({ _id: id, userId, status: { $in: ['PENDING_PAYMENT', 'PLACED', 'PROCESSING', 'OUT_FOR_DELIVERY'] } });
  if (!order) throw httpError(404, 'Order not found or can no longer be cancelled');
  if (order.paymentStatus === 'PAID') throw httpError(409, 'A paid order must be refunded before cancellation');
  order.status = 'CANCELLED';
  await order.save();
  return order;
}

async function updateStatus(id, status) {
  const order = await Order.findOne({ _id: id, status: { $ne: 'BASKET' } });
  if (!order) throw httpError(404, 'Order not found');
  if (order.status === 'CANCELLED' || order.status === 'DELIVERED') throw httpError(409, 'This order is already closed');
  if (status === 'CANCELLED' && order.paymentStatus === 'PAID') throw httpError(409, 'Refund the online payment before cancelling this order');
  if (order.paymentStatus === 'PENDING' && !['PENDING_PAYMENT', 'CANCELLED'].includes(status)) {
    throw httpError(409, 'Complete payment before advancing this order');
  }
  order.status = status;
  return order.save();
}

const internalGetOrder = (id) => Order.findOne({ _id: id, status: { $ne: 'BASKET' } }).lean();

async function paymentConfirmed(id, userId, paymentId) {
  const order = await Order.findOne({ _id: id, userId, status: 'PENDING_PAYMENT', paymentMethod: 'RAZORPAY' });
  if (!order) {
    const already = await Order.findOne({ _id: id, userId, status: { $ne: 'BASKET' } });
    if (already && already.paymentStatus === 'PAID') return already;
    throw httpError(404, 'Order not awaiting payment');
  }
  order.status = 'PLACED';
  order.paymentStatus = 'PAID';
  order.paymentId = paymentId;
  await order.save();
  await publishConfirmation(order, userId, order.email);
  return order;
}

async function refundedAndCancelled(id, userId, paymentId, paymentStatus = 'REFUNDED') {
  const order = await Order.findOne({ _id: id, userId, status: { $in: ['PLACED', 'PROCESSING', 'OUT_FOR_DELIVERY'] }, paymentStatus: 'PAID' });
  if (!order) throw httpError(404, 'Paid order not found');
  order.status = 'CANCELLED';
  order.paymentStatus = ['REFUND_PENDING', 'REFUNDED'].includes(paymentStatus) ? paymentStatus : 'REFUNDED';
  order.paymentId = paymentId || order.paymentId;
  return order.save();
}

async function paymentRefunded(id, userId, paymentId, paymentStatus = 'REFUNDED') {
  const order = await Order.findOne({ _id: id, userId, status: 'CANCELLED' });
  if (!order) throw httpError(404, 'Cancelled order not found');
  order.paymentStatus = ['REFUND_PENDING', 'REFUNDED'].includes(paymentStatus) ? paymentStatus : 'REFUNDED';
  order.paymentId = paymentId || order.paymentId;
  return order.save();
}

module.exports = {
  getBasket, addItem, updateItem, removeItem, checkout, getOrder, myOrders, adminOrders,
  cancelOrder, updateStatus, internalGetOrder, paymentConfirmed, refundedAndCancelled, paymentRefunded,
};
