const express = require('express');
const app = express();
app.use(express.json({ limit: '32kb' }));
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'auth-service' }));
app.use('/', require('./routes/auth.routes'));
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  const status = err.status || (err.code === 11000 ? 409 : 500);
  if (status === 500) console.error('[auth] error:', err.message);
  res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message || 'Account already exists' });
});
module.exports = app;
