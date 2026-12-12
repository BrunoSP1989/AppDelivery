const express = require('express');
const router = express.Router();
const OrdersController = require('../controllers/OrdersControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { limitePedido } = require('../middlewares/security');

// Cria pedido (pública)
router.post('/create-order', limitePedido, OrdersController.createPublicOrder);
// Pedidos da loja
router.get('/get-orders/',authMiddleware, OrdersController.getOrdersByStore);
// Marca como ENTREGUE ou CANCELADO
router.patch('/orders/:orderId/status', authMiddleware, OrdersController.updateOrderStatus);
// Relatório de formas de pagamento (?startDate&endDate)
router.get('/reports/payment-methods', authMiddleware, OrdersController.getPaymentMethodsReport);

module.exports = router;