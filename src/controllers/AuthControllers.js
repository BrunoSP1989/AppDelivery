const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Stores = require('../models/Stores');
const Admin = require('../models/Admin');
const refreshtoken = require('../models/RefreshToken');
const { normalizarCnpj } = require('../utils/cnpj');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET
const JWT_REFRESHSECRET = process.env.JWT_REFRESHSECRET
const isProd = process.env.NODE_ENV === 'production';

const setAuthCookies = (res, token, refreshToken) => {
    const base = {
        httpOnly: true,
        secure: isProd,
        sameSite: 'lax',
        path: '/'
    };
    res.cookie('access_token', token, { ...base, maxAge: 30 * 60 * 1000 });
    if (refreshToken) {
        res.cookie('refresh_token', refreshToken, { ...base, maxAge: 7 * 24 * 60 * 60 * 1000 });
    }
};

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
            return res.status(400).json({ message: 'E-mail e senha são obrigatórios' });
        }

        const store = await Stores.findOne({ email: email.trim().toLowerCase() });
        if (!store) {
            return res.status(401).json({ message: 'E-mail ou senha inválidos' });
        }

        const isPasswordValid = await bcrypt.compare(password, store.password);
        if (!isPasswordValid) {
            return res.status(401).json({ message: 'E-mail ou senha inválidos' });
        }

        const token = jwt.sign({ id: store._id, role: store.role }, JWT_SECRET, { expiresIn: '30m' });

        // jwtid: evita tokens iguais em logins no mesmo segundo
        const refreshToken = jwt.sign({ id: store._id }, JWT_REFRESHSECRET, { expiresIn: '7d', jwtid: crypto.randomUUID() });

        await refreshtoken.create({
            refreshToken: refreshToken,
            storeId: store._id
        });

        setAuthCookies(res, token, refreshToken);

        return res.status(200).json({
            store: {
                id: store._id,
                email: store.email,
                role: store.role
            }
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Erro interno no servidor' });
    }
};
exports.loginAdmin = async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
            return res.status(400).json({ message: 'E-mail e senha são obrigatórios' });
        }

        const admin = await Admin.findOne({ email });
        if (!admin) {
            return res.status(401).json({ message: 'E-mail ou senha inválidos' });
        }

        const isPasswordValid = await bcrypt.compare(password, admin.password);
        if (!isPasswordValid) {
            return res.status(401).json({ message: 'E-mail ou senha inválidos' });
        }

        const token = jwt.sign(
            { id: admin._id, role: admin.role },
            JWT_SECRET,
            { expiresIn: '30m' }
        );
        const refreshToken = jwt.sign(
            { id: admin._id },
            JWT_REFRESHSECRET,
            { expiresIn: '7d', jwtid: crypto.randomUUID() }
        );
        await refreshtoken.create({
            refreshToken: refreshToken,
            storeId: admin._id
        });
        setAuthCookies(res, token, refreshToken);

        return res.status(200).json({
            admin: {
                id: admin._id,
                email: admin.email,
                role: admin.role
            }
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Erro interno no servidor' });
    }
};
exports.refreshToken = async (req, res) => {
    try {
        const refreshToken = req.body?.refreshToken || req.cookies?.refresh_token;

        if (typeof refreshToken !== 'string' || !refreshToken) return res.status(401).json({ message: 'Refresh Token é obrigatório' });

        const savedToken = await refreshtoken.findOne({ refreshToken: refreshToken });

        if (!savedToken) return res.status(403).json({ message: 'Refresh Token inválido ou expirado' });

        let decoded;
        try {
            decoded = jwt.verify(refreshToken, JWT_REFRESHSECRET);
        } catch {
            return res.status(403).json({ message: 'Refresh Token inválido ou expirado' });
        }

        const store = await Stores.findById(decoded.id);

        if (!store) return res.status(404).json({ message: 'Lojista não encontrado' });

        const newAccessToken = jwt.sign(
            { id: store._id, role: store.role },
            JWT_SECRET,
            { expiresIn: '30m' }
        );
        setAuthCookies(res, newAccessToken);
        return res.status(200).json({ message: 'Token renovado' });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Erro ao renovar token' });
    }
};
exports.refreshTokenAdmin = async (req, res) => {
    try {
        const refreshToken = req.body?.refreshToken || req.cookies?.refresh_token;

        if (typeof refreshToken !== 'string' || !refreshToken) return res.status(401).json({ message: 'Refresh Token é obrigatório' });

        const savedToken = await refreshtoken.findOne({ refreshToken: refreshToken });

        if (!savedToken) return res.status(403).json({ message: 'Refresh Token inválido ou expirado' });

        let decoded;
        try {
            decoded = jwt.verify(refreshToken, JWT_REFRESHSECRET);
        } catch {
            return res.status(403).json({ message: 'Refresh Token inválido ou expirado' });
        }

        const admin = await Admin.findById(decoded.id);

        if (!admin) return res.status(404).json({ message: 'Administrador não encontrado' });

        const newAccessToken = jwt.sign(
            { id: admin._id, role: admin.role },
            JWT_SECRET,
            { expiresIn: '30m' }
        );
        setAuthCookies(res, newAccessToken);
        return res.status(200).json({ message: 'Token renovado' });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Erro ao renovar token' });
    }
};
exports.loginWithCnpj = async (req, res) => {
    try {
        const { cnpj, password } = req.body || {};

        if (typeof cnpj !== 'string' || typeof password !== 'string' || !cnpj || !password) {
            return res.status(400).json({ message: 'CNPJ e senha são obrigatórios' });
        }

        const store = await Stores.findOne({ cnpj: normalizarCnpj(cnpj) });
        if (!store) {
            return res.status(401).json({ message: 'CNPJ ou senha inválidos' });
        }

        const isPasswordValid = await bcrypt.compare(password, store.passwordSync);
        if (!isPasswordValid) {
            return res.status(401).json({ message: 'CNPJ ou senha inválidos' });
        }

        const token = jwt.sign(
            { id: store._id, role: store.role },
            JWT_SECRET,
            { expiresIn: '1d' }
        );
        const refreshToken = jwt.sign(
            { id: store._id },
            JWT_REFRESHSECRET,
            { expiresIn: '7d', jwtid: crypto.randomUUID() }
        );
        await refreshtoken.create({
            refreshToken: refreshToken,
            storeId: store._id
        });

        return res.status(200).json({
            message: 'Login realizado com sucesso!',
            token,
            refreshToken,
            store: {
                id: store._id,
                cnpj: store.cnpj,
                role: store.role
            }
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Erro interno no servidor' });
    }
};
exports.logout = async (req, res) => {
    const refreshToken = req.body?.refreshToken || req.cookies?.refresh_token;

    // Limpa os cookies antes, mesmo que o banco falhe
    res.clearCookie('access_token', { path: '/' });
    res.clearCookie('refresh_token', { path: '/' });

    // Só texto: um objeto viraria operador do MongoDB e apagaria a sessão de outros
    if (typeof refreshToken === 'string') await refreshtoken.deleteOne({ refreshToken });

    return res.status(200).json({ message: 'Logout realizado' });
};
exports.getMe = async (req, res) => {
    try {
        const store = await Stores.findById(req.user.id).select('-password -passwordSync');
        if (!store) {
            return res.status(404).json({ message: 'Loja não encontrada' });
        }
        return res.status(200).json({ store });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Erro interno no servidor' });
    }
};