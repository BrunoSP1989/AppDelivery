const helmet = require('helmet');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');


// Contagem em memória: serve para uma instância da API. Com várias, usar Redis
const MINUTO = 60 * 1000;

function limite({ janelaMin, maximo, mensagem, ignorarSucesso = false, chave }) {
    return rateLimit({
        windowMs: janelaMin * MINUTO,
        limit: maximo,
        // Chave personalizada; sem ela, conta só por IP
        ...(chave && { keyGenerator: chave }),
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        // Requisições bem-sucedidas não contam
        skipSuccessfulRequests: ignorarSucesso,
        handler: (req, res, next, options) => {
            res.status(options.statusCode).json({ message: mensagem });
        }
    });
}

// Login: 10 erros em 15 min por IP
const limiteLogin = limite({
    janelaMin: 15,
    maximo: 10,
    ignorarSucesso: true,
    mensagem: 'Muitas tentativas de login. Aguarde 15 minutos e tente novamente.'
});

// Pedidos: 20 em 10 min por IP e loja
const limitePedido = limite({
    janelaMin: 10,
    maximo: 20,
    chave: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.storeId || '').slice(0, 24)}`,
    mensagem: 'Muitos pedidos em pouco tempo. Aguarde alguns minutos e tente novamente.'
});

// Todas as rotas: 300 por minuto por IP
const limiteGeral = limite({
    janelaMin: 1,
    maximo: 300,
    mensagem: 'Muitas requisições. Aguarde um instante e tente novamente.'
});

// Usa o IP real do cliente atrás do proxy da hospedagem (padrão: 1 em produção, 0 local)
function configurarProxy(app) {
    const padrao = process.env.NODE_ENV === 'production' ? 1 : 0;
    const valor = Number.parseInt(process.env.TRUST_PROXY ?? padrao, 10);
    app.set('trust proxy', Number.isFinite(valor) && valor >= 0 ? valor : padrao);
}

function aplicarSeguranca(app) {
    configurarProxy(app);
    // Cabeçalhos de segurança padrão
    app.use(helmet());
    app.use(limiteGeral);
}

module.exports = { aplicarSeguranca, limiteLogin, limitePedido };
