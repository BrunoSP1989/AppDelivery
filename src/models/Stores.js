const mongoose = require('mongoose');

const storeSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true
  },
  cnpj: {
    type: String,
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
    required: true,
  },
  abertura: {
    type: String
  },
  fechamento: {
    type: String
  },
  // Taxa de entrega cobrada em cada pedido, definida pelo lojista
  taxaEntrega: {
    type: Number,
    default: 0,
    min: 0,
    set: (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100
  },
  // WhatsApp da loja (só dígitos, com DDI e DDD, ex.: 5511999999999), usado no botão de contato após o pedido
  whatsapp: {
    type: String,
    default: null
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
