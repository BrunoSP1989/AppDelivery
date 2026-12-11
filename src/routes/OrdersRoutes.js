const express = require('express');
const router = express.Router();
const OrdersController = require('../controllers/OrdersControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { limitePedido } = require('../middlewares/security');

// Rota para criar um pedido público
router.post('/create-order', limitePedido, OrdersController.createPublicOrder);
// Rota para obter pedidos por ID da loja
router.get('/get-orders/',authMiddleware, OrdersController.getOrdersByStore);
// Rota para marcar pedido como ENTREGUE ou CANCELADO (body: { status })
router.patch('/orders/:orderId/status', authMiddleware, OrdersController.updateOrderStatus);
// Relatório: formas de pagamento mais usadas no período (?startDate=AAAA-MM-DD&endDate=AAAA-MM-DD)
router.get('/reports/payment-methods', authMiddleware, OrdersController.getPaymentMethodsReport);

module.exports = router;