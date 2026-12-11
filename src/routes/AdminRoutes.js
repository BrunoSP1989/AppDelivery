const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/AuthControllers');
const AdminController = require('../controllers/AdminControllers');
const Admin = require('../models/Admin');
const { authMiddlewareAdmin } = require('../middlewares/authMiddleware');
const { limiteLogin } = require('../middlewares/security');

// Libera o cadastro sem login apenas para criar o primeiro administrador;
// depois disso, só um administrador autenticado pode criar outro.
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

// Rota de Login Admin
router.post('/login-admin', limiteLogin, AuthController.loginAdmin);
// Rota para criar um novo administrador
router.post('/register-admin', allowFirstAdminOrRequireAdmin, AdminController.registerAdmin);
// Rota do Refresh Token Admin
router.post('/refresh-token-admin', AuthController.refreshTokenAdmin);
module.exports = router;
