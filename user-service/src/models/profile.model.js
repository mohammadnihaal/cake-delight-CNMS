const mongoose = require('mongoose');
const profileSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, default: '', maxlength: 30 },
  address: { type: String, default: '', maxlength: 500 },
}, { collection: 'userProfiles', timestamps: true });
module.exports = mongoose.model('UserProfile', profileSchema);
