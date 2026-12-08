const router = require('express').Router();
const controller = require('../controllers/order.controller');
const v = require('../validators/order.validator');

router.get('/basket', controller.getBasket);
router.post('/basket/items', v.validateAddItem, controller.addItem);
router.put('/basket/items/:cakeId', v.validateCakeParam, v.validateUpdateItem, controller.updateItem);
router.delete('/basket/items/:cakeId', v.validateCakeParam, controller.removeItem);
router.post('/checkout', v.validateCheckout, controller.checkout);
router.get('/orders/mine', controller.myOrders);
router.post('/orders/:id/cancel', v.validateIdParam, controller.cancelOrder);
router.get('/orders/:id', v.validateIdParam, controller.getOrder);
router.get('/admin/orders', controller.adminOrders);
router.patch('/admin/orders/:id', v.validateIdParam, v.validateStatus, controller.updateStatus);
router.get('/internal/orders/:id', v.validateIdParam, controller.internalGetOrder);
router.post('/internal/orders/:id/payment-confirmed', v.validateIdParam, controller.internalPaymentConfirmed);
router.post('/internal/orders/:id/cancel', v.validateIdParam, controller.internalCancelOrder);
router.post('/internal/orders/:id/payment-refunded', v.validateIdParam, controller.internalPaymentRefunded);

module.exports = router;
