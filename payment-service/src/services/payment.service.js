const crypto = require('crypto');
const Payment = require('../models/payment.model');
const internalToken = () => process.env.INTERNAL_SERVICE_TOKEN || '';
const orderUrl = () => process.env.ORDER_URL || 'http://localhost:3002';
const httpError = (status, message) => Object.assign(new Error(message), { status });
const configured = () => Boolean(
  process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_') && process.env.RAZORPAY_KEY_SECRET
);
const providerStatus = (result) => {
  if (result.status === 'failed') throw httpError(502, 'Razorpay could not process the refund');
  return result.status === 'processed' ? 'REFUNDED' : 'REFUND_PENDING';
};

async function submitRefund(paymentId, amount) {
  const response = await fetch('https://api.razorpay.com/v1/payments/' + encodeURIComponent(paymentId) + '/refund', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64'),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw httpError(502, result.error?.description || 'Razorpay refund failed');
  return result;
}

async function getProviderPayment(paymentId) {
  const response = await fetch('https://api.razorpay.com/v1/payments/' + encodeURIComponent(paymentId), {
    headers: {
      Authorization: 'Basic ' + Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64'),
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw httpError(502, result.error?.description || 'Could not retrieve the Razorpay payment');
  return result;
}

async function ensureRefundable(payment) {
  if (!payment.providerPaymentId) throw httpError(409, 'Razorpay payment ID is missing; this order cannot be refunded yet');
  const providerPayment = await getProviderPayment(payment.providerPaymentId);
  if (providerPayment.order_id !== payment.providerOrderId || providerPayment.amount !== payment.amount) {
    throw httpError(409, 'Razorpay payment does not match this order. No refund or cancellation was made.');
  }
  if (providerPayment.status === 'refunded') return 'REFUNDED';
  if (providerPayment.status !== 'captured') {
    const explanation = providerPayment.status === 'authorized'
      ? 'Razorpay shows this payment as authorized, not captured. Refunds require a captured payment. Enable payment auto-capture or capture it in Razorpay, then retry.'
      : `Razorpay payment status is ${providerPayment.status || 'unknown'}; only captured payments can be refunded.`;
    throw httpError(409, explanation + ' The order was not cancelled.');
  }
  return 'PAID';
}

async function syncCancelledRefund(orderId, userId, payment) {
  const response = await fetch(orderUrl() + '/internal/orders/' + encodeURIComponent(orderId) + '/payment-refunded', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Token': internalToken() },
    body: JSON.stringify({ userId, paymentId: payment.providerPaymentId, paymentStatus: payment.status }),
  });
  if (!response.ok) throw httpError(502, 'Refund was submitted but the order status could not be updated');
  return response.json();
}

async function getOrder(orderId) {
  const response = await fetch(orderUrl() + '/internal/orders/' + encodeURIComponent(orderId), {
    headers: { 'X-Internal-Token': internalToken() },
  });
  if (!response.ok) throw httpError(response.status === 404 ? 404 : 502, 'Could not load order');
  return response.json();
}

async function createIntent(orderId, userId) {
  if (!configured()) throw httpError(503, 'Online payments are not configured. Use Cash on Delivery.');
  const order = await getOrder(orderId);
  if (order.userId !== userId || order.status !== 'PENDING_PAYMENT' || order.paymentMethod !== 'RAZORPAY') {
    throw httpError(409, 'Order is not awaiting payment');
  }
  const amount = Math.round(Number(order.total) * 100);
  if (!Number.isSafeInteger(amount) || amount < 100) throw httpError(400, 'Order total is below the payment gateway minimum');
  const previous = await Payment.findOne({ orderId, userId });
  if (['CREATED', 'FAILED'].includes(previous?.status) && previous.amount === amount) {
    if (previous.status === 'FAILED') {
      previous.status = 'CREATED';
      await previous.save();
    }
    return { keyId: process.env.RAZORPAY_KEY_ID, providerOrderId: previous.providerOrderId, amount, currency: previous.currency, orderId };
  }
  if (previous?.status === 'PAID' || previous?.status === 'REFUNDED') throw httpError(409, 'This order already has a completed payment');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64'),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount, currency: 'INR', receipt: orderId.slice(-40), notes: { orderId } }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw httpError(502, data.error?.description || 'Razorpay order creation failed');
  await Payment.findOneAndUpdate(
    { orderId }, { orderId, userId, providerOrderId: data.id, amount, currency: 'INR', status: 'CREATED' },
    { upsert: true, new: true, runValidators: true }
  );
  return { keyId: process.env.RAZORPAY_KEY_ID, providerOrderId: data.id, amount, currency: 'INR', orderId };
}

async function verify({ orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature }, userId) {
  const payment = await Payment.findOne({ orderId, providerOrderId: razorpay_order_id, userId });
  if (!payment) throw httpError(404, 'Payment session not found');
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(razorpay_order_id + '|' + razorpay_payment_id).digest();
  let provided;
  try { provided = Buffer.from(razorpay_signature, 'hex'); } catch { provided = Buffer.alloc(0); }
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    if (payment.status === 'CREATED') {
      payment.status = 'FAILED';
      await payment.save();
    }
    throw httpError(400, 'Payment signature is invalid');
  }
  const orderBeforeConfirmation = await getOrder(orderId);
  if (orderBeforeConfirmation.userId !== userId) throw httpError(404, 'Order not found');
  if (orderBeforeConfirmation.status === 'CANCELLED') {
    if (!['REFUNDED', 'REFUND_PENDING'].includes(payment.status)) {
      const refundResult = await submitRefund(razorpay_payment_id, payment.amount);
      payment.status = providerStatus(refundResult);
      payment.providerRefundId = refundResult.id || '';
      payment.providerPaymentId = razorpay_payment_id;
      await payment.save();
    }
    const updated = await syncCancelledRefund(orderId, userId, payment);
    return { status: payment.status, order: updated };
  }
  if (payment.status === 'REFUNDED' || payment.status === 'REFUND_PENDING') {
    return { status: payment.status, order: orderBeforeConfirmation };
  }
  if (payment.status !== 'PAID') {
    const response = await fetch(orderUrl() + '/internal/orders/' + encodeURIComponent(orderId) + '/payment-confirmed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Token': internalToken() },
      body: JSON.stringify({ userId, paymentId: razorpay_payment_id }),
    });
    if (!response.ok) throw httpError(502, 'Payment was verified but the order could not be updated');
    payment.status = 'PAID';
    payment.providerPaymentId = razorpay_payment_id;
    await payment.save();
  }
  return { status: 'PAID', order: await getOrder(orderId) };
}

async function status(orderId, userId) {
  const payment = await Payment.findOne({ orderId, userId }).select('-_id orderId amount currency status createdAt updatedAt');
  if (!payment) return null;
  return payment;
}

async function refund(orderId, userId) {
  if (!configured()) throw httpError(503, 'Online payments are not configured');
  const order = await getOrder(orderId);
  if (order.userId !== userId) throw httpError(404, 'Order not found');
  if (!['PLACED', 'PROCESSING', 'OUT_FOR_DELIVERY'].includes(order.status) || order.paymentStatus !== 'PAID') {
    throw httpError(409, 'This order cannot be refunded');
  }
  const payment = await Payment.findOne({ orderId, userId, status: { $in: ['PAID', 'REFUND_PENDING', 'REFUNDED'] } });
  if (!payment) throw httpError(404, 'Paid payment not found');
  if (payment.status === 'PAID') {
    const providerStatusNow = await ensureRefundable(payment);
    if (providerStatusNow === 'REFUNDED') {
      payment.status = 'REFUNDED';
    } else {
      const result = await submitRefund(payment.providerPaymentId, payment.amount);
      payment.status = providerStatus(result);
      payment.providerRefundId = result.id || '';
    }
    await payment.save();
  }
  const cancelled = await fetch(orderUrl() + '/internal/orders/' + encodeURIComponent(orderId) + '/cancel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Token': internalToken() },
    body: JSON.stringify({ userId, paymentId: payment.providerPaymentId, paymentStatus: payment.status }),
  });
  if (!cancelled.ok) throw httpError(502, 'Refund was submitted but order cancellation could not be updated');
  return { status: payment.status, order: await cancelled.json() };
}
module.exports = { createIntent, verify, status, refund, configured };
