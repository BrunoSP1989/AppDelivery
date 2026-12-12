const express = require('express');
const router = express.Router();
const StoreController = require('../controllers/StoreControllers');
const { authMiddleware, authMiddlewareAdmin } = require('../middlewares/authMiddleware');


router.post('/store/register', authMiddlewareAdmin, StoreController.registerStore);
router.patch('/store/update-password', authMiddleware, StoreController.updatePasswordStoreById);
router.get('/store/:slug', StoreController.getStoreBySlug);
router.patch('/store/status', authMiddleware, StoreController.updateStatusStore);
router.patch('/store/delivery-fee', authMiddleware, StoreController.updateDeliveryFee);
router.patch('/store/whatsapp', authMiddleware, StoreController.updateWhatsapp);
router.patch('/store/logo', authMiddleware, StoreController.updateStoreLogo);

module.exports = router;