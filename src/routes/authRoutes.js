const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/AuthControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { limiteLogin } = require('../middlewares/security');

router.post('/login', limiteLogin, AuthController.login);
router.post('/login-cnpj', limiteLogin, AuthController.loginWithCnpj);
router.post('/refresh-token', AuthController.refreshToken);
router.post('/logout', AuthController.logout);
router.get('/me', authMiddleware, AuthController.getMe);


module.exports = router;
