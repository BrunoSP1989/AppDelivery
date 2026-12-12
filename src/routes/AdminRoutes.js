const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/AuthControllers');
const AdminController = require('../controllers/AdminControllers');
const Admin = require('../models/Admin');
const { authMiddlewareAdmin } = require('../middlewares/authMiddleware');
const { limiteLogin } = require('../middlewares/security');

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

router.post('/login-admin', limiteLogin, AuthController.loginAdmin);
router.post('/register-admin', allowFirstAdminOrRequireAdmin, AdminController.registerAdmin);
router.post('/refresh-token-admin', AuthController.refreshTokenAdmin);
module.exports = router;
