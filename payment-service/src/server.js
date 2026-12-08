const mongoose = require('mongoose');
const app = require('./app');
const PORT = process.env.PORT || 3007;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/cakedelight';
async function start() {
  for (;;) {
    try { await mongoose.connect(MONGO_URI); break; }
    catch (err) { console.error('[payment] MongoDB not ready; retrying'); await new Promise((r) => setTimeout(r, 3000)); }
  }
  app.listen(PORT, () => console.log('[payment] listening on ' + PORT));
}
start();
