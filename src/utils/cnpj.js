// Desde julho de 2026 o CNPJ pode ter letras: 12 letras ou números + 2 números
const FORMATO_CNPJ = /^[A-Z0-9]{12}\d{2}$/;

// Tira a pontuação e os espaços e passa as letras para maiúsculas
const normalizarCnpj = (valor) => valor.replace(/[^a-z0-9]/gi, '').toUpperCase();

// Recebe o CNPJ já normalizado
const cnpjValido = (cnpj) => FORMATO_CNPJ.test(cnpj);

module.exports = { normalizarCnpj, cnpjValido };
