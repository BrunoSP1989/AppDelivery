const mongoose = require('mongoose');

// Contador sequencial por loja (ex.: número do pedido)
const counterSchema = new mongoose.Schema({
    storeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Store',
        required: true
    },
    nome: {
        type: String,
        required: true
    },
    valor: {
        type: Number,
        default: 0
    }
});

counterSchema.index({ storeId: 1, nome: 1 }, { unique: true });

// Incremento atômico: dois pedidos simultâneos nunca recebem o mesmo número
counterSchema.statics.proximo = async function (storeId, nome) {
    const contador = await this.findOneAndUpdate(
        { storeId, nome },
        { $inc: { valor: 1 } },
        { new: true, upsert: true }
    ).lean();
    return contador.valor;
};

module.exports = mongoose.model('Counter', counterSchema, 'Counters');
