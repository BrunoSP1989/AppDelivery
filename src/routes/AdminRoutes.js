const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/AuthControllers');
const AdminController = require('../controllers/AdminControllers');
const Admin = require('../models/Admin');
const { authMiddlewareAdmin } = require('../middlewares/authMiddleware');
const { limiteLogin } = require('../middlewares/security');

// Sem login só para o primeiro admin; depois exige admin autenticado
async function allowFirstAdminOrRequireAdmin(req, res, next) {
    try {
        const total = await Admin.estimatedDocumentCount();
        if (total === 0) return next();
        return authMiddlewareAdmin(req, res, next);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Erro interno ao validar permissão.' });
    }
}

// Login admin
router.post('/login-admin', limiteLogin, AuthController.loginAdmin);
// Cadastro de admin
router.post('/register-admin', allowFirstAdminOrRequireAdmin, AdminController.registerAdmin);
// Refresh token admin
router.post('/refresh-token-admin', AuthController.refreshTokenAdmin);
module.exports = router;
