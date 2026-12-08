const mongoose = require('mongoose');

const authUserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  bootstrapAdmin: { type: Boolean, default: false },
  resetTokenHash: { type: String, select: false },
  resetExpiresAt: { type: Date, select: false },
  disabled: { type: Boolean, default: false },
}, { collection: 'authUsers', timestamps: true });

module.exports = mongoose.model('AuthUser', authUserSchema);
