const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { createProxyMiddleware } = require('http-proxy-middleware');

const PORT = process.env.PORT || 8080;
const routes = {
  '/api/auth': process.env.AUTH_URL || 'http://localhost:3005',
  '/api/user': process.env.USER_URL || 'http://localhost:3006',
  '/api/catalog': process.env.CATALOG_URL || 'http://localhost:3001',
  '/api/order': process.env.ORDER_URL || 'http://localhost:3002',
  '/api/payment': process.env.PAYMENT_URL || 'http://localhost:3007',
  '/api/rating': process.env.RATING_URL || 'http://localhost:3003',
  '/api/notification': process.env.NOTIFICATION_URL || 'http://localhost:3004',
};
const app = express();
app.use(cors());
app.use((req, res, next) => {
  console.log('[gateway] ' + req.method + ' ' + req.originalUrl);
  next();
});
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'gateway' }));

function isPublic(req) {
  const path = req.originalUrl.split('?')[0];
  if (req.method === 'POST' && /^\/api\/auth\/(signup|signin|forgot-password|reset-password)$/.test(path)) return true;
  if (req.method === 'GET' && path.startsWith('/api/catalog/cakes')) return true;
  if (req.method === 'GET' && path.startsWith('/api/rating/ratings')) return true;
  return req.method === 'GET' && path === '/api/payment/config';
}
function requiresAdmin(path) {
  return path.startsWith('/api/auth/admin/') ||
    path.startsWith('/api/user/admin/') ||
    path.startsWith('/api/catalog/admin/') ||
    path.startsWith('/api/order/admin/') ||
    path.startsWith('/api/notification/notifications');
}

for (const [prefix, target] of Object.entries(routes)) {
  app.use(prefix, (req, res, next) => {
    if (isPublic(req)) return next();
    const authHeader = req.header('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    try {
      if (!process.env.JWT_SECRET) throw new Error('JWT is not configured');
      const claims = jwt.verify(token, process.env.JWT_SECRET, { issuer: 'cake-delight' });
      if (requiresAdmin(req.originalUrl) && claims.role !== 'admin') {
        return res.status(403).json({ error: 'Administrator access required' });
      }
      // Never trust identity headers supplied by the browser.
      delete req.headers['x-user-id'];
      delete req.headers['x-user-role'];
      delete req.headers['x-user-email'];
      delete req.headers['x-user-name'];
      req.headers['x-user-id'] = claims.sub;
      req.headers['x-user-role'] = claims.role;
      req.headers['x-user-email'] = claims.email;
      req.headers['x-user-name'] = claims.name;
      next();
    } catch (err) {
      res.status(401).json({ error: 'Please sign in to continue' });
    }
  }, createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite: { ['^' + prefix]: '' },
    onError: (err, req, res) => {
      console.error('[gateway] ' + prefix + ' unreachable: ' + err.message);
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Service unavailable' }));
    },
  }));
}
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.listen(PORT, () => console.log('[gateway] listening on ' + PORT));
