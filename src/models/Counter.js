const mongoose = require('mongoose');

// Contadores sequenciais por loja (ex.: número do pedido: 1, 2, 3...)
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

// Incrementa e devolve o próximo valor do contador, criando-o se ainda não existir
counterSchema.statics.proximo = async function (storeId, nome) {
    const contador = await this.findOneAndUpdate(
        { storeId, nome },
        { $inc: { valor: 1 } },
        { new: true, upsert: true }
    ).lean();
    return contador.valor;
};

module.exports = mongoose.model('Counter', counterSchema, 'Counters');
