const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema(
  {
    cakeId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    email: { type: String, default: '' },
    status: {
      type: String,
      enum: ['BASKET', 'PENDING_PAYMENT', 'PLACED', 'PROCESSING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
      default: 'BASKET',
      index: true,
    },
    paymentMethod: { type: String, enum: ['COD', 'RAZORPAY'], default: 'COD' },
    paymentStatus: { type: String, enum: ['NOT_REQUIRED', 'PENDING', 'COD_PENDING', 'PAID', 'REFUND_PENDING', 'REFUNDED'], default: 'NOT_REQUIRED' },
    paymentId: { type: String, default: '' },
    items: { type: [itemSchema], default: [] },
    total: { type: Number, default: 0 },
  },
  { collection: 'orders', timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
