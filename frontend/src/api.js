async function request(path, options = {}) {
  const token = sessionStorage.getItem('cake-delight-token');
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch('/api' + path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.details ? ': ' + data.details.join(', ') : '';
    throw new Error((data.error || 'Request failed') + detail);
  }
  return data;
}

const toQuery = (filters = {}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => v !== '' && v != null && params.set(k, v));
  const text = params.toString();
  return text ? '?' + text : '';
};

export const api = {
  signup: (body) => request('/auth/signup', { method: 'POST', body: JSON.stringify(body) }),
  signin: (body) => request('/auth/signin', { method: 'POST', body: JSON.stringify(body) }),
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (token, password) => request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }),
  getProfile: () => request('/user/profile'),
  updateProfile: (body) => request('/user/profile', { method: 'PATCH', body: JSON.stringify(body) }),
  getCakes: (filters) => request('/catalog/cakes' + toQuery(filters)),
  getCategories: () => request('/catalog/cakes/categories'),
  getCake: (id) => request('/catalog/cakes/' + id),
  getAverages: () => request('/rating/ratings/averages'),
  getReviews: (id) => request('/rating/ratings/' + id),
  rate: (cakeId, score, comment) =>
    request('/rating/ratings', { method: 'POST', body: JSON.stringify({ cakeId, score, comment }) }),
  getBasket: () => request('/order/basket'),
  addToBasket: (cakeId, quantity = 1) =>
    request('/order/basket/items', { method: 'POST', body: JSON.stringify({ cakeId, quantity }) }),
  updateItem: (cakeId, quantity) =>
    request('/order/basket/items/' + cakeId, { method: 'PUT', body: JSON.stringify({ quantity }) }),
  removeItem: (cakeId) => request('/order/basket/items/' + cakeId, { method: 'DELETE' }),
  checkout: (email, paymentMethod) =>
    request('/order/checkout', { method: 'POST', body: JSON.stringify({ email, paymentMethod }) }),
  getOrders: () => request('/order/orders/mine'),
  getOrder: (id) => request('/order/orders/' + id),
  cancelOrder: (id) => request('/order/orders/' + id + '/cancel', { method: 'POST', body: '{}' }),
  getPaymentConfig: () => request('/payment/config'),
  createPayment: (orderId) => request('/payment/payments/orders', { method: 'POST', body: JSON.stringify({ orderId }) }),
  verifyPayment: (body) => request('/payment/payments/verify', { method: 'POST', body: JSON.stringify(body) }),
  refundPayment: (orderId) => request('/payment/payments/refunds', { method: 'POST', body: JSON.stringify({ orderId }) }),
  adminCakes: () => request('/catalog/admin/cakes'),
  createCake: (body) => request('/catalog/admin/cakes', { method: 'POST', body: JSON.stringify(body) }),
  updateCake: (id, body) => request('/catalog/admin/cakes/' + id, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCake: (id) => request('/catalog/admin/cakes/' + id, { method: 'DELETE' }),
  adminOrders: () => request('/order/admin/orders'),
  updateOrderStatus: (id, status) => request('/order/admin/orders/' + id, { method: 'PATCH', body: JSON.stringify({ status }) }),
  adminUsers: () => request('/auth/admin/users'),
  updateUser: (id, body) => request('/auth/admin/users/' + id, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteUser: (id) => request('/auth/admin/users/' + id, { method: 'DELETE' }),
  adminProfiles: () => request('/user/admin/profiles'),
};
