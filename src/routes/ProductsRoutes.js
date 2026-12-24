const express = require('express');
const router = express.Router();
const ProductController = require('../controllers/ProductControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');

// Cria ou atualiza produtos em lote
router.post('/create-product', authMiddleware, ProductController.createProduct);
// Produtos da vitrine (pública)
router.get('/:slug/products', ProductController.getProductsByStore);
// Produtos do painel
router.get('/products', authMiddleware, ProductController.getProductsByStoreAdmin);
// Grava a foto do produto
router.patch('/photo', authMiddleware, ProductController.updateProductPhoto);
// Atualiza estoque e preço
router.patch('/:id/update-stock-price', authMiddleware, ProductController.updateSingleStockAndPrice);
// Ativa ou desativa o produto
router.patch('/products/:id/active', authMiddleware, ProductController.updateProductStatus);

module.exports = router;