const express = require('express');
const router = express.Router();
const ProductController = require('../controllers/ProductControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');

// Rota para criar o produto
router.post('/create-product', authMiddleware, ProductController.createProduct);
// Rota para buscar os produtos da loja
router.get('/:slug/products', ProductController.getProductsByStore);
//
router.get('/products', authMiddleware, ProductController.getProductsByStoreAdmin);
// Rota para gravar o link da foto
router.patch('/photo', authMiddleware, ProductController.updateProductPhoto);
// Rota para atualizar estoque e preço de um produto específico
router.patch('/:id/update-stock-price', authMiddleware, ProductController.updateSingleStockAndPrice);

module.exports = router;