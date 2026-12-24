const express = require('express');
const router = express.Router();
const StoreController = require('../controllers/StoreControllers');
const { authMiddleware, authMiddlewareAdmin } = require('../middlewares/authMiddleware');


// Cria loja (admin)
router.post('/store/register', authMiddlewareAdmin, StoreController.registerStore);
// Troca a senha
router.patch('/store/update-password', authMiddleware, StoreController.updatePasswordStoreById);
// Dados da loja pelo slug (pública)
router.get('/store/:slug', StoreController.getStoreBySlug);
// Ativa ou inativa a loja
router.patch('/store/status', authMiddleware, StoreController.updateStatusStore);
// Define a taxa de entrega
router.patch('/store/delivery-fee', authMiddleware, StoreController.updateDeliveryFee);
// Define o valor do pedido para entrega grátis
router.patch('/store/free-delivery', authMiddleware, StoreController.updateFreeDelivery);
// Define o WhatsApp
router.patch('/store/whatsapp', authMiddleware, StoreController.updateWhatsapp);
// Define a mensagem da vitrine
router.patch('/store/message', authMiddleware, StoreController.updateMessage);
// Grava a logo
router.patch('/store/logo', authMiddleware, StoreController.updateStoreLogo);

module.exports = router;