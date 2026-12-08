const mongoose = require('mongoose');
const paymentSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  providerOrderId: { type: String, required: true, unique: true },
  providerPaymentId: { type: String, default: '' },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'INR' },
  status: { type: String, enum: ['CREATED', 'PAID', 'FAILED', 'REFUND_PENDING', 'REFUNDED'], default: 'CREATED' },
  providerRefundId: { type: String, default: '' },
}, { collection: 'payments', timestamps: true });
module.exports = mongoose.model('Payment', paymentSchema);
