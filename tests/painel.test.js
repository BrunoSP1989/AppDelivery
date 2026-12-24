const { test, beforeEach } = require('node:test');
const assert = require('node:assert');
const { ID, chamar } = require('./apoio');
const Store = require('../src/models/Stores');
const Order = require('../src/models/Orders');
const Admin = require('../src/models/Admin');
const MotoBoys = require('../src/models/MotoBoys');
const lojas = require('../src/controllers/StoreControllers');
const pedidos = require('../src/controllers/OrdersControllers');
const produtos = require('../src/controllers/ProductControllers');
const uploads = require('../src/controllers/UpdatePictureControllers');
const { registerMotoBoyByStore } = require('../src/controllers/MotoBoysControllers');
const { registerAdmin } = require('../src/controllers/AdminControllers');

let gravado;
beforeEach(() => {
  gravado = null;
  Store.findById = async () => ({ _id: ID });
  Store.findByIdAndUpdate = async (id, mudanca) => { gravado = mudanca.$set; return { _id: ID }; };
  Admin.findOne = async () => null;
  Admin.prototype.save = async function () { gravado = this; };
  MotoBoys.findOne = async () => null;
  MotoBoys.prototype.save = async function () { await this.validate(); gravado = this; };
});

test('requisição sem corpo ou com {} volta 400 e não grava', async () => {
  const rotas = {
    registerMotoBoyByStore,
    registerAdmin,
    updateDeliveryFee: lojas.updateDeliveryFee,
    updateWhatsapp: lojas.updateWhatsapp,
    updateMessage: lojas.updateMessage,
    updateFreeDelivery: lojas.updateFreeDelivery,
    updateStoreLogo: lojas.updateStoreLogo,
    updateProductPhoto: produtos.updateProductPhoto,
    getPresignedUploadUrl: uploads.getPresignedUploadUrl,
    getPresignedLogoUploadUrl: uploads.getPresignedLogoUploadUrl,
    updateOrderStatus: pedidos.updateOrderStatus,
    assignMotoBoyToOrder: pedidos.assignMotoBoyToOrder
  };
  for (const [nome, rota] of Object.entries(rotas)) {
    for (const corpo of [undefined, {}]) {
      assert.equal((await chamar(rota, corpo)).status, 400, nome);
      assert.equal(gravado, null, nome);
    }
  }
});

test('entregador: nome vazio ou comissão inválida volta 400', async () => {
  for (const corpo of [{ name: 5, commission: 1 }, { name: '  ', commission: 1 }, { name: 'Ana', commission: 'x' },
    { name: 'Ana', commission: '' }, { name: 'Ana', commission: -1 }, { name: 'Ana', commission: true }]) {
    assert.equal((await chamar(registerMotoBoyByStore, corpo)).status, 400, JSON.stringify(corpo));
    assert.equal(gravado, null);
  }
});

test('entregador: comissão zero ou maior é aceita', async () => {
  for (const commission of [0, 5.5, '5.5']) {
    assert.equal((await chamar(registerMotoBoyByStore, { name: 'Ana', commission })).status, 201);
  }
});

test('WhatsApp: grava só os dígitos com 55, e "" remove o número', async () => {
  await chamar(lojas.updateWhatsapp, { whatsapp: '(11) 99999-9999' });
  assert.equal(gravado.whatsapp, '5511999999999');
  assert.equal((await chamar(lojas.updateWhatsapp, { whatsapp: '' })).status, 200);
  assert.equal(gravado.whatsapp, null);
});

test('entrega grátis: aceita valor maior que zero, e null desativa', async () => {
  for (const valor of [50, 49.9, null]) {
    assert.equal((await chamar(lojas.updateFreeDelivery, { entregaGratisAcima: valor })).status, 200);
    assert.equal(gravado.entregaGratisAcima, valor);
  }
  gravado = null;
  for (const valor of [0, -1, 'abc', '', true]) {
    assert.equal((await chamar(lojas.updateFreeDelivery, { entregaGratisAcima: valor })).status, 400);
    assert.equal(gravado, null);
  }
});

test('mensagem da vitrine: grava o texto, "" remove e o limite é 300', async () => {
  assert.equal((await chamar(lojas.updateMessage, { mensagem: '  Entrega grátis!\nSó hoje  ' })).status, 200);
  assert.equal(gravado.mensagem, 'Entrega grátis!\nSó hoje');
  assert.equal((await chamar(lojas.updateMessage, { mensagem: '' })).status, 200);
  assert.equal(gravado.mensagem, '');
  assert.equal((await chamar(lojas.updateMessage, { mensagem: 'a'.repeat(300) })).status, 200);

  gravado = null;
  for (const mensagem of ['a'.repeat(301), 123, null, { a: 1 }]) {
    assert.equal((await chamar(lojas.updateMessage, { mensagem })).status, 400);
    assert.equal(gravado, null);
  }
});

test('administrador: e-mail e senha precisam ser texto', async () => {
  assert.equal((await chamar(registerAdmin, { email: { $ne: 1 }, password: 'a' })).status, 400);
  assert.equal((await chamar(registerAdmin, { email: 'a@a.com', password: 1 })).status, 400);
  assert.equal((await chamar(registerAdmin, { email: 'a@a.com', password: '123456' })).status, 201);
});

test('falha do banco volta 500 e aparece no log', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const falhar = () => { throw new Error('banco fora do ar'); };
  Store.findOne = Store.findById = Store.findByIdAndUpdate = Admin.findOne = falhar;
  assert.equal((await chamar(lojas.getStoreBySlug)).status, 500);
  assert.equal((await chamar(lojas.updatePasswordStoreById, { oldpassword: 'a', password: '123456' })).status, 500);
  assert.equal((await chamar(lojas.updateStatusStore, { active: true })).status, 500);
  assert.equal((await chamar(registerAdmin, { email: 'a@a.com', password: 'b' })).status, 500);
  assert.equal(log.mock.callCount(), 4);
});

test('entregador do pedido: vincula, troca até depois de entregue e guarda o primeiro', async () => {
  const [bruno, rafael, caio] = ['1', '2', '3'].map((n) => ID.slice(0, -1) + n);
  let noBanco;
  MotoBoys.findOne = ({ _id }) => ({ lean: async () => ({ _id }) });
  Order.findOne = () => ({ select: () => ({ lean: async () => noBanco }) });
  Order.findOneAndUpdate = (filtro, mudanca) => {
    assert.equal(filtro.storeId, ID); // só pedidos da própria loja
    noBanco = { ...noBanco, ...mudanca.$set };
    return { populate: async () => noBanco };
  };
  const escolher = async (motoboyId) => (await chamar(pedidos.assignMotoBoyToOrder, { motoboyId })).status;

  noBanco = { status: 'PENDENTE', motoboyId: null, motoboyOriginalId: null };
  assert.equal(await escolher(bruno), 200);
  assert.deepEqual(noBanco, { status: 'EM ROTA', motoboyId: bruno, motoboyOriginalId: null });

  noBanco.status = 'ENTREGUE';
  assert.equal(await escolher(rafael), 200);
  assert.deepEqual(noBanco, { status: 'ENTREGUE', motoboyId: rafael, motoboyOriginalId: bruno });
  assert.equal(await escolher(rafael), 400); // já é o atual

  // Segunda troca: o original continua sendo o primeiro
  assert.equal(await escolher(caio), 200);
  assert.equal(noBanco.motoboyOriginalId, bruno);

  // Voltou para o primeiro: não há mais troca
  assert.equal(await escolher(bruno), 200);
  assert.deepEqual(noBanco, { status: 'ENTREGUE', motoboyId: bruno, motoboyOriginalId: null });

  noBanco.status = 'CANCELADO';
  assert.equal(await escolher(rafael), 409);
  noBanco = null;
  assert.equal(await escolher(rafael), 404);
});
