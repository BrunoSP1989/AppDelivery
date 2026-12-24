const { test, beforeEach } = require('node:test');
const assert = require('node:assert');
const { chamar } = require('./apoio');
const Product = require('../src/models/Products');
const Store = require('../src/models/Stores');
const { createProduct, updateSingleStockAndPrice } = require('../src/controllers/ProductControllers');

let gravado; // o que iria para o banco
beforeEach(() => {
  gravado = null;
  Store.findById = async () => ({});
  Product.findOneAndUpdate = async (filtro, mudanca) => (gravado = mudanca.$set);
  Product.bulkWrite = async (operacoes) => {
    gravado = operacoes;
    return { upsertedCount: operacoes.length, modifiedCount: 0, matchedCount: 0 };
  };
});

const produto = (mudancas) => ({
  idProduto: 'A', descricao: 'Pizza', unidade: 'UN', precoVenda: 8.5, precoCusto: 5, estoque: 2, ...mudancas
});

test('edição: preço de venda inválido volta 400 e não grava', async () => {
  for (const precoVenda of ['abc', null, '', '  ', true, [], 0, -5, 0.001, '12,50', 1e308]) {
    const { status } = await chamar(updateSingleStockAndPrice, { precoVenda });
    assert.equal(status, 400, `precoVenda: ${JSON.stringify(precoVenda)}`);
    assert.equal(gravado, null);
  }
});

test('edição: custo negativo, estoque com texto e corpo vazio voltam 400', async () => {
  for (const corpo of [{ precoCusto: -1 }, { estoque: 'x' }, { precoVenda: 9, estoque: 'x' }, {}, undefined]) {
    assert.equal((await chamar(updateSingleStockAndPrice, corpo)).status, 400);
    assert.equal(gravado, null);
  }
});

test('edição: valores válidos são gravados (estoque pode ser negativo)', async () => {
  for (const corpo of [{ precoVenda: 8.5 }, { estoque: -3 }, { precoCusto: 0 }]) {
    assert.equal((await chamar(updateSingleStockAndPrice, corpo)).status, 200);
    assert.deepEqual(gravado, corpo);
  }
});

test('carga: grava o item bom e devolve o rejeitado com o motivo', async () => {
  const { status, corpo } = await chamar(createProduct, [produto(), produto({ idProduto: 'B', precoVenda: 'abc' })]);
  assert.equal(status, 200);
  assert.equal(gravado.length, 1);
  assert.equal(corpo.resumo.rejeitados, 1);
  assert.equal(corpo.itensRejeitados[0].idProduto, 'B');
  assert.ok(corpo.itensRejeitados[0].motivo);
});

test('carga: todos inválidos volta 200 sem gravar, para o executável seguir', async () => {
  const ruins = [null, 5, {}, produto({ precoVenda: 0 }), produto({ precoVenda: null }), produto({ precoCusto: -1 }),
    produto({ estoque: 'x' }), produto({ idProduto: '' }), produto({ idProduto: { a: 1 } })];
  const { status, corpo } = await chamar(createProduct, ruins);
  assert.equal(status, 200);
  assert.equal(corpo.resumo.rejeitados, ruins.length);
  assert.equal(gravado, null);
});

test('carga: custo e estoque não enviados valem 0', async () => {
  await chamar(createProduct, [produto({ precoCusto: undefined, estoque: undefined })]);
  const { precoCusto, estoque } = gravado[0].updateOne.update.$set;
  assert.deepEqual({ precoCusto, estoque }, { precoCusto: 0, estoque: 0 });
});

test('carga: corpo que não é lista, ou lista vazia, volta 400', async () => {
  for (const corpo of [undefined, {}, []]) {
    assert.equal((await chamar(createProduct, corpo)).status, 400);
  }
});
