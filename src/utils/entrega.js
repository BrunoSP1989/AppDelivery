// Taxa de entrega do pedido. Grátis quando os produtos somam o valor definido pela loja, ou mais.
// A vitrine tem a mesma conta em src/lib/entrega.js (frontend), mas quem decide é esta aqui.
const calcularTaxaEntrega = (loja, subtotal) => {
  const minimo = loja.entregaGratisAcima;
  if (minimo > 0 && subtotal >= minimo) return 0;
  return loja.taxaEntrega || 0;
};

module.exports = { calcularTaxaEntrega };
