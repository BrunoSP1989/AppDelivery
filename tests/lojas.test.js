const { test, beforeEach } = require('node:test');
const assert = require('node:assert');
const { chamar } = require('./apoio');
const Store = require('../src/models/Stores');
const RefreshToken = require('../src/models/RefreshToken');
const { registerStore, getStoreBySlug } = require('../src/controllers/StoreControllers');
const { loginWithCnpj } = require('../src/controllers/AuthControllers');

let banco; // lojas cadastradas durante o teste
let contador = 0;
beforeEach(() => {
  banco = [];
  Store.findOne = async (filtro) => {
    const opcoes = filtro.$or || [filtro];
    return banco.find((loja) => opcoes.some((opcao) =>
      Object.entries(opcao).every(([campo, valor]) => loja[campo] === valor))) || null;
  };
  Store.prototype.save = async function () { await this.validate(); banco.push(this); };
  RefreshToken.create = async () => {};
});

const loja = (cnpj) => {
  contador += 1;
  return { email: `loja${contador}@teste.com`, cnpj, idCliente: `c${contador}`, fantasia: 'Loja', address: 'Rua A', password: '123456', slug: `loja-${contador}` };
};

test('CNPJ com e sem pontuação é a mesma loja no cadastro e no login', async () => {
  const { status, corpo } = await chamar(registerStore, loja(' 12.345.678/0001-99 '));
  assert.equal(status, 201);
  assert.equal(corpo.store.cnpj, '12345678000199');
  assert.equal((await chamar(registerStore, loja('12345678000199'))).status, 409);
  for (const cnpj of ['12.345.678/0001-99', '12345678000199']) {
    assert.equal((await chamar(loginWithCnpj, { cnpj, password: corpo.store.passwordSync })).status, 200);
  }
});

test('CNPJ com letras é aceito e gravado em maiúsculas', async () => {
  const { corpo } = await chamar(registerStore, loja('12.abc.345/01de-35'));
  assert.equal(corpo.store.cnpj, '12ABC34501DE35');
});

test('CNPJ fora do formato volta 400', async () => {
  for (const cnpj of ['123', '', '...', '123456780001999', '12ABC34501DEXX', 12345678000199]) {
    assert.equal((await chamar(registerStore, loja(cnpj))).status, 400, String(cnpj));
  }
});

test('rota pública da loja não mostra e-mail nem senhas', async () => {
  Store.findOne = () => ({ lean: async () => ({ email: 'a@a.com', password: 'x', passwordSync: 'y', cnpj: '123' }) });
  const { status, corpo } = await chamar(getStoreBySlug);
  assert.equal(status, 200);
  assert.equal(corpo.store.cnpj, '123');
  for (const campo of ['email', 'password', 'passwordSync']) assert.ok(!(campo in corpo.store), campo);
});
