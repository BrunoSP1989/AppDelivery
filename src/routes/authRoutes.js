const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/AuthControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { limiteLogin } = require('../middlewares/security');

// Login
router.post('/login', limiteLogin, AuthController.login);
// Login com CNPJ
router.post('/login-cnpj', limiteLogin, AuthController.loginWithCnpj);
// Refresh token
router.post('/refresh-token', AuthController.refreshToken);
// Logout
router.post('/logout', AuthController.logout);
// Usuário logado
router.get('/me', authMiddleware, AuthController.getMe);


module.exports = router;
