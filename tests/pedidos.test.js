const { test, beforeEach } = require('node:test');
const assert = require('node:assert');
const { ID, chamar } = require('./apoio');
const Product = require('../src/models/Products');
const Store = require('../src/models/Stores');
const Order = require('../src/models/Orders');
const Counter = require('../src/models/Counter');
const { createPublicOrder } = require('../src/controllers/OrdersControllers');

let loja, precoNoBanco, estoque, salvo;
beforeEach(() => {
  loja = { _id: ID, active: true, taxaEntrega: 5, idCliente: 'c1' };
  precoNoBanco = 10;
  estoque = 100;
  salvo = null;
  Store.findById = async () => loja;
  Product.find = async () => [{ idProduto: 'A', descricao: 'Pizza', precoVenda: precoNoBanco, active: true }];
  Product.updateOne = async (filtro, mudanca) => {
    estoque += mudanca.$inc.estoque;
    return { matchedCount: 1 };
  };
  Counter.proximo = async () => 1;
  Order.create = async (dados) => {
    const pedido = new Order(dados);
    await pedido.validate();
    return (salvo = pedido);
  };
});

const cliente = {
  nome: ' Ana ', telefone: '11999999999', endereco: 'Rua A', numero: '1', bairro: 'Centro', cidade: 'São Paulo', estado: 'SP', cep: '01000-000'
};
const pedido = (mudancas) => ({
  storeId: ID, items: [{ idProduto: 'A', quantidade: 2 }], client: cliente, PaymentMethod: 'PIX', ...mudancas
});

async function deveRecusar(corpo) {
  const resposta = await chamar(createPublicOrder, corpo);
  assert.equal(resposta.status, 400, JSON.stringify(corpo));
  assert.equal(estoque, 100, 'o estoque não pode mudar');
  assert.equal(salvo, null);
  return resposta.corpo.message;
}

test('pedido válido: soma a taxa, baixa o estoque e tira os espaços do nome', async () => {
  const { status, corpo } = await chamar(createPublicOrder, pedido());
  assert.equal(status, 201);
  assert.equal(corpo.total, 25);
  assert.equal(estoque, 98);
  assert.equal(salvo.client.nome, 'Ana');
});

test('entrega grátis: vale a partir do valor da loja, sem contar a taxa', async () => {
  // Pedido de 2 x R$ 10,00 = R$ 20,00, com taxa de R$ 5,00
  const casos = [
    { minimo: 20, taxa: 0, total: 20 },     // exatamente o valor: grátis
    { minimo: 15, taxa: 0, total: 20 },
    { minimo: 20.01, taxa: 5, total: 25 },  // faltou 1 centavo
    { minimo: 25, taxa: 5, total: 25 },     // a taxa não ajuda a chegar no valor
    { minimo: null, taxa: 5, total: 25 }    // loja sem entrega grátis
  ];
  for (const { minimo, taxa, total } of casos) {
    loja.entregaGratisAcima = minimo;
    const { corpo } = await chamar(createPublicOrder, pedido());
    assert.equal(corpo.taxaEntrega, taxa, `mínimo ${minimo}`);
    assert.equal(corpo.total, total);
    assert.equal(salvo.taxaEntrega, taxa);
  }
});

test('pedido sem corpo ou sem dados do cliente é recusado', async () => {
  await deveRecusar(undefined);
  for (const client of [null, [], [1], 'texto', {}]) await deveRecusar(pedido({ client }));
});

test('campo do cliente vazio ou que não é texto é recusado', async () => {
  for (const campo of ['nome', 'telefone', 'endereco', 'numero', 'bairro', 'cidade', 'estado']) {
    for (const valor of [undefined, null, '', '   ', 123, { a: 1 }, ['x']]) {
      const mensagem = await deveRecusar(pedido({ client: { ...cliente, [campo]: valor } }));
      assert.match(mensagem, new RegExp(campo));
    }
  }
});

test('CEP é opcional, mas precisa ser texto', async () => {
  for (const cep of [undefined, null, '']) {
    assert.equal((await chamar(createPublicOrder, pedido({ client: { ...cliente, cep } }))).status, 201);
  }
  estoque = 100;
  salvo = null;
  await deveRecusar(pedido({ client: { ...cliente, cep: 123 } }));
});

test('produto com preço zero, negativo ou vazio é recusado', async () => {
  for (precoNoBanco of [0, -5, null, undefined]) await deveRecusar(pedido());
});

test('se o modelo recusar o pedido, volta 400 e o estoque é devolvido', async (t) => {
  t.mock.method(console, 'error', () => {}); // o erro no log é esperado aqui
  loja.idCliente = undefined;
  await deveRecusar(pedido());
});
