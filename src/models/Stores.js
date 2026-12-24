const mongoose = require('mongoose');

const storeSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true
  },
  cnpj: {
    type: String,
    unique: true,
    required: true
  },
  idCliente: {
    type: String,
    required: true
  },
  fantasia: {
    type: String,
    required: true
  },
  address: {
    type: String,
    required: true
  },
  password: {
    type: String,
    required: true
  },
  passwordSync: {
    type: String,
    required: true
  },
  active: {
    type: Boolean,
    default: true
  },
  slug: {
    type: String,
    lowercase: true,
    unique: true,
    match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    required: true,
  },
  abertura: {
    type: String
  },
  fechamento: {
    type: String
  },
  // Taxa de entrega por pedido
  taxaEntrega: {
    type: Number,
    default: 0,
    min: 0,
    set: (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100
  },
  // Entrega grátis quando os produtos somam este valor ou mais. null = sem entrega grátis
  entregaGratisAcima: {
    type: Number,
    default: null
  },
  // Só dígitos, com DDI e DDD (ex.: 5511999999999)
  whatsapp: {
    type: String,
    default: null
  },
  // Mensagem do lojista, mostrada na vitrine. Vazia = não aparece
  mensagem: {
    type: String,
    trim: true,
    default: ''
  },
  logoStoreUrl: {
    type: String,
    default: null
  },
  role: {
    type: String,
    enum: ['manager', 'admin'],
    default: 'manager'
  }
});

module.exports = mongoose.model('Store', storeSchema, 'Store');
