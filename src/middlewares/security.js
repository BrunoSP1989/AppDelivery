const helmet = require('helmet');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

// Limites guardados na memória do servidor: funciona em qualquer hospedagem com uma única
// instância da API (o caso do piloto). Se um dia houver várias instâncias, trocar por um store
// compartilhado (ex.: Redis), senão cada instância conta as tentativas separadamente.

const MINUTO = 60 * 1000;

function limite({ janelaMin, maximo, mensagem, ignorarSucesso = false, chave }) {
    return rateLimit({
        windowMs: janelaMin * MINUTO,
        limit: maximo,
        // Por padrão a contagem é por IP; "chave" permite separar também por outra informação
        ...(chave && { keyGenerator: chave }),
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        // Tentativas que deram certo (ex.: login correto) não contam para o limite
        skipSuccessfulRequests: ignorarSucesso,
        handler: (req, res, next, options) => {
            res.status(options.statusCode).json({ message: mensagem });
        }
    });
}

// Login de loja, de administrador e do sistema da loja (CNPJ): só erros contam.
// 10 senhas erradas em 15 minutos bloqueiam novas tentativas daquele IP até a janela passar.
const limiteLogin = limite({
    janelaMin: 15,
    maximo: 10,
    ignorarSucesso: true,
    mensagem: 'Muitas tentativas de login. Aguarde 15 minutos e tente novamente.'
});

// Criação de pedidos (rota pública): 20 pedidos a cada 10 minutos por IP e por loja.
// O limite é por cliente, não por loja: 200 clientes diferentes fazem 200 pedidos sem bloqueio.
// Contar por loja também evita que um IP compartilhado (internet do celular, ou TRUST_PROXY
// configurado errado) faça os pedidos de uma loja barrarem os de outra.
const limitePedido = limite({
    janelaMin: 10,
    maximo: 20,
    chave: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.storeId || '').slice(0, 24)}`,
    mensagem: 'Muitos pedidos em pouco tempo. Aguarde alguns minutos e tente novamente.'
});

// Teto geral para qualquer rota: 300 requisições por minuto por IP.
// O painel e a vitrine ficam bem abaixo disso no uso normal.
const limiteGeral = limite({
    janelaMin: 1,
    maximo: 300,
    mensagem: 'Muitas requisições. Aguarde um instante e tente novamente.'
});

// Hospedagens como Render, Railway, Fly.io e Heroku colocam um proxy na frente da API.
// Sem esta configuração, todos os clientes pareceriam ter o mesmo IP (o do proxy) e
// dividiriam o mesmo limite. TRUST_PROXY = número de proxies na frente da API.
// Padrão: 1 em produção (vale para a maioria das hospedagens) e 0 no computador local.
function configurarProxy(app) {
    const padrao = process.env.NODE_ENV === 'production' ? 1 : 0;
    const valor = Number.parseInt(process.env.TRUST_PROXY ?? padrao, 10);
    app.set('trust proxy', Number.isFinite(valor) && valor >= 0 ? valor : padrao);
}

function aplicarSeguranca(app) {
    configurarProxy(app);
    // Cabeçalhos de segurança padrão; a API só devolve JSON, então os padrões do helmet servem
    app.use(helmet());
    app.use(limiteGeral);
}

module.exports = { aplicarSeguranca, limiteLogin, limitePedido };
