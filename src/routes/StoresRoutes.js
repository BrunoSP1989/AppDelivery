const express = require('express');
const router = express.Router();
const StoreController = require('../controllers/StoreControllers');
const { authMiddleware, authMiddlewareAdmin } = require('../middlewares/authMiddleware');


// Rota para criar a loja
router.post('/store/register', authMiddlewareAdmin, StoreController.registerStore);
// Rota para atualizar a senha do usuário
router.patch('/store/update-password', authMiddleware, StoreController.updatePasswordStoreById);
//Rota para obter informações da loja pelo ID
router.get('/store/:slug', StoreController.getStoreBySlug);
// Rota para atualizar o status da loja (ativa/inativa)
router.patch('/store/status', authMiddleware, StoreController.updateStatusStore);
// Rota para o lojista definir a taxa de entrega
router.patch('/store/delivery-fee', authMiddleware, StoreController.updateDeliveryFee);
// Rota para o lojista definir o WhatsApp de contato
router.patch('/store/whatsapp', authMiddleware, StoreController.updateWhatsapp);
// Rota para gravar o link da logo da loja
router.patch('/store/logo', authMiddleware, StoreController.updateStoreLogo);

module.exports = router;