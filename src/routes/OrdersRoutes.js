const express = require('express');
const router = express.Router();
const OrdersController = require('../controllers/OrdersControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { limitePedido } = require('../middlewares/security');

router.post('/create-order', limitePedido, OrdersController.createPublicOrder);
router.get('/get-orders/',authMiddleware, OrdersController.getOrdersByStore);
router.patch('/orders/:orderId/status', authMiddleware, OrdersController.updateOrderStatus);
router.get('/reports/payment-methods', authMiddleware, OrdersController.getPaymentMethodsReport);

module.exports = router;