// Regras de preço e estoque. Usadas na edição do produto, na carga e no pedido:
// para mudar uma regra, mude só aqui.
// Todas devolvem o número arredondado, ou null se o valor for inválido.

const lerNumero = (valor) => {
  // Confere o tipo antes: Number(null) e Number('') dariam 0
  const tipoAceito = typeof valor === 'number' || (typeof valor === 'string' && valor.trim() !== '');
  if (!tipoAceito) return null;
  const numero = Math.round(Number(valor) * 100) / 100;
  return Number.isFinite(numero) ? numero : null;
};

// Preço de venda: maior que zero
const lerPrecoVenda = (valor) => {
  const preco = lerNumero(valor);
  return preco !== null && preco > 0 ? preco : null;
};

// Preço de custo: zero ou maior
const lerPrecoCusto = (valor) => {
  const preco = lerNumero(valor);
  return preco !== null && preco >= 0 ? preco : null;
};

// Estoque: qualquer número, até negativo (decisão de negócio)
const lerEstoque = lerNumero;

module.exports = { lerPrecoVenda, lerPrecoCusto, lerEstoque };
