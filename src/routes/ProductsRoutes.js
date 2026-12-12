const express = require('express');
const router = express.Router();
const ProductController = require('../controllers/ProductControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.post('/create-product', authMiddleware, ProductController.createProduct);
router.get('/:slug/products', ProductController.getProductsByStore);
router.get('/products', authMiddleware, ProductController.getProductsByStoreAdmin);
router.patch('/photo', authMiddleware, ProductController.updateProductPhoto);
router.patch('/:id/update-stock-price', authMiddleware, ProductController.updateSingleStockAndPrice);

module.exports = router;