const mongoose = require('mongoose');
const Store = require('../models/Stores');
const Product = require('../models/Products');
const Order = require('../models/Orders');
const MotoBoys = require('../models/MotoBoys');
const Counter = require('../models/Counter');

const LIMITE_OBSERVACAO = 300;

const arredondar = (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100;

exports.createPublicOrder = async (req, res) => {
    try {
        const { storeId, items, client, PaymentMethod, trocoPara, observacao } = req.body;

        if (!storeId || !Array.isArray(items) || items.length === 0 || !client
            || !client.nome || !client.telefone || !client.endereco
            || !client.numero || !client.bairro
            || !client.cidade || !client.estado || !PaymentMethod) {
            return res.status(400).json({ message: 'Dados incompletos.' });
        }
        if (!mongoose.Types.ObjectId.isValid(storeId)) {
            return res.status(400).json({ message: 'Loja inválida.' });
        }
        if (observacao !== undefined && observacao !== null && typeof observacao !== 'string') {
            return res.status(400).json({ message: 'Observação inválida.' });
        }
        const observacaoFinal = (observacao || '').trim();
        if (observacaoFinal.length > LIMITE_OBSERVACAO) {
            return res.status(400).json({
                message: `A observação pode ter no máximo ${LIMITE_OBSERVACAO} caracteres.`
            });
        }
        const store = await Store.findById(storeId);
        if (!store) {
            return res.status(404).json({ message: 'Loja não encontrada.' });
        }
        if (!store.active) {
            return res.status(403).json({ message: 'A loja está fechada no momento e não está recebendo pedidos.' });
        }

        // Junta itens repetidos do mesmo produto em uma única linha
        const quantidades = new Map();
        for (const item of items) {
            const idString = String(item?.idProduto ?? '');
            const qtdComprada = Number(item?.quantidade);
            if (!idString || !Number.isFinite(qtdComprada) || qtdComprada <= 0) {
                return res.status(400).json({
                    message: `Quantidade inválida para o produto ID ${item?.idProduto}.`
                });
            }
            quantidades.set(idString, (quantidades.get(idString) || 0) + qtdComprada);
        }

        const produtosCadastrados = await Product.find({
            storeId: store._id,
            idProduto: { $in: [...quantidades.keys()] }
        });

        const mapaProdutos = new Map(
            produtosCadastrados.map((prod) => [prod.idProduto, prod])
        );
        let calculatedTotal = 0;
        const orderItems = [];

        for (const [idString, qtdComprada] of quantidades) {
            const produto = mapaProdutos.get(idString);

            if (!produto || !produto.active) {
                return res.status(404).json({
                    message: `Produto não encontrado ou indisponível: ID ${idString}`
                });
            }
            const precoUnit = Number(produto.precoVenda);
            if (produto.precoVenda === undefined || produto.precoVenda === null || isNaN(precoUnit)) {
                return res.status(400).json({
                    message: `O produto ID ${idString} (${produto.descricao}) não possui um preço de venda válido cadastrado.`
                });
            }

            calculatedTotal += precoUnit * qtdComprada;

            orderItems.push({
                idProduto: produto.idProduto,
                descricao: produto.descricao,
                quantidade: qtdComprada,
                precoVenda: precoUnit
            });
        }

        const subtotal = arredondar(calculatedTotal);
        const taxaEntrega = arredondar(store.taxaEntrega || 0);
        const total = arredondar(subtotal + taxaEntrega);

        // Troco: só vale para DINHEIRO e é opcional (sem valor = cliente paga o valor exato)
        let trocoParaFinal = null;
        if (PaymentMethod === 'DINHEIRO'
            && trocoPara !== undefined && trocoPara !== null && trocoPara !== '') {
            const valor = Number(trocoPara);
            if (!Number.isFinite(valor) || valor <= 0) {
                return res.status(400).json({ message: 'Valor de troco inválido.' });
            }
            if (arredondar(valor) < total) {
                return res.status(400).json({
                    message: `O valor para troco (R$ ${arredondar(valor).toFixed(2)}) é menor que o total do pedido (R$ ${total.toFixed(2)}).`
                });
            }
            trocoParaFinal = arredondar(valor);
        }

        // Baixa o estoque item a item. A venda é permitida mesmo sem saldo:
        // o estoque pode ficar negativo. Se algum produto ficar indisponível no meio
        // da operação (inativado/removido), desfaz as baixas já feitas e o pedido não é criado.
        const baixasFeitas = [];
        const desfazerBaixas = async () => {
            for (const baixa of baixasFeitas) {
                await Product.updateOne(
                    { storeId: store._id, idProduto: baixa.idProduto },
                    { $inc: { estoque: baixa.quantidade } }
                );
            }
        };

        for (const item of orderItems) {
            const resultado = await Product.updateOne(
                {
                    storeId: store._id,
                    idProduto: item.idProduto,
                    active: true
                },
                { $inc: { estoque: -item.quantidade } }
            );

            if (resultado.matchedCount !== 1) {
                await desfazerBaixas();
                return res.status(409).json({
                    message: `Produto indisponível no momento: ${item.descricao}.`
                });
            }
            baixasFeitas.push(item);
        }

        let newOrder;
        try {
            const numeroPedido = await Counter.proximo(store._id, 'pedido');
            newOrder = await Order.create({
                storeId: store._id,
                idCliente: store.idCliente,
                numeroPedido,
                items: orderItems,
                client: {
                    nome: client.nome,
                    telefone: client.telefone,
                    endereco: client.endereco,
                    numero: client.numero,
                    bairro: client.bairro,
                    cidade: client.cidade,
                    estado: client.estado,
                    cep: client.cep || ''
                },
                PaymentMethod,
                subtotal,
                taxaEntrega,
                total,
                trocoPara: trocoParaFinal,
                observacao: observacaoFinal
            });
        } catch (erro) {
            await desfazerBaixas();
            throw erro;
        }

        // Devolve ao cliente só o resumo do pedido, sem dados internos da loja
        return res.status(201).json({
            id: newOrder._id,
            numeroPedido: newOrder.numeroPedido,
            status: newOrder.status,
            items: newOrder.items.map(({ idProduto, descricao, quantidade, precoVenda }) => ({
                idProduto, descricao, quantidade, precoVenda
            })),
            subtotal: newOrder.subtotal,
            taxaEntrega: newOrder.taxaEntrega,
            total: newOrder.total,
            PaymentMethod: newOrder.PaymentMethod,
            trocoPara: newOrder.trocoPara,
            observacao: newOrder.observacao,
            createdAt: newOrder.createdAt
        });

    } catch (error) {
        console.error('Erro na criação do pedido:', error);
        return res.status(500).json({
            message: 'Erro ao processar o pedido.',
            error: error.message
        });
    }
};

exports.getOrdersByStore = async (req, res) => {
    try {
        const { id: storeId } = req.user;
        if (!storeId || !mongoose.Types.ObjectId.isValid(storeId)) {
            return res.status(400).json({ message: 'ID da loja inválido ou ausente.' });
        }

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 10));
        const { status } = req.query;

        const query = { storeId };
        if (status) {
            query.status = status;
        }

        const options = {
            page,
            limit,
            sort: { _id: -1 },
            select: 'numeroPedido status subtotal taxaEntrega total trocoPara observacao createdAt client.nome client.telefone client.endereco client.numero client.bairro client.cidade client.estado client.cep items.idProduto items.descricao items.quantidade items.precoVenda PaymentMethod data motoboyId',
            populate: {
                path: 'motoboyId',
                select: 'name commission active'
            },
            lean: true
        };

        const result = await Order.paginate(query, options);
        return res.status(200).json(result);

    } catch (error) {
        console.error('Erro ao buscar pedidos:', error);
        return res.status(500).json({
            message: 'Erro ao buscar pedidos.',
            error: error.message
        });
    }
};

exports.assignMotoBoyToOrder = async (req, res) => {
    try {
        const { id: storeId } = req.user;
        const { orderId } = req.params;
        const { motoboyId } = req.body;

        if (!mongoose.Types.ObjectId.isValid(orderId) || !mongoose.Types.ObjectId.isValid(motoboyId)) {
            return res.status(400).json({ message: 'Identificador de pedido ou motoboy inválido.' });
        }

        const motoboy = await MotoBoys.findOne({ _id: motoboyId, storeId, active: true }).lean();
        if (!motoboy) {
            return res.status(404).json({
                message: 'Motoboy não encontrado ou inativo para esta loja.'
            });
        }
        const updatedOrder = await Order.findOneAndUpdate(
            {
                _id: orderId,
                storeId,
                status: 'PENDENTE'
            },
            {
                $set: {
                    motoboyId: motoboy._id,
                    status: 'EM ROTA'
                }
            },
            { new: true }
        ).populate('motoboyId', 'name commission active');

        if (!updatedOrder) {
            return res.status(404).json({
                message: 'Pedido não encontrado ou não está elegível para despacho (status deve ser PENDENTE).'
            });
        }

        return res.status(200).json({
            message: 'Motoboy vinculado ao pedido com sucesso!',
            order: updatedOrder
        });

    } catch (error) {
        console.error('Erro ao vincular motoboy ao pedido:', error);
        return res.status(500).json({
            message: 'Erro interno ao vincular motoboy ao pedido.',
            error: error.message
        });
    }
};
// Transições permitidas: de onde o pedido pode sair para cada novo status
const TRANSICOES_STATUS = {
    ENTREGUE: ['EM ROTA'],
    CANCELADO: ['PENDENTE', 'EM ROTA']
};

exports.updateOrderStatus = async (req, res) => {
    try {
        const { id: storeId } = req.user;
        const { orderId } = req.params;
        const { status } = req.body;

        if (!mongoose.Types.ObjectId.isValid(orderId)) {
            return res.status(400).json({ message: 'Identificador de pedido inválido.' });
        }
        const statusAnteriores = TRANSICOES_STATUS[status];
        if (!statusAnteriores) {
            return res.status(400).json({ message: 'Status inválido. Use ENTREGUE ou CANCELADO.' });
        }

        // A troca é condicionada ao status atual, então dois cliques não cancelam duas vezes
        const updatedOrder = await Order.findOneAndUpdate(
            { _id: orderId, storeId, status: { $in: statusAnteriores } },
            { $set: { status } },
            { new: true }
        ).populate('motoboyId', 'name commission active');

        if (!updatedOrder) {
            return res.status(409).json({
                message: status === 'ENTREGUE'
                    ? 'Só é possível marcar como entregue um pedido EM ROTA.'
                    : 'Só é possível cancelar pedidos PENDENTE ou EM ROTA.'
            });
        }

        // Cancelamento devolve ao estoque o que foi baixado na criação do pedido
        if (status === 'CANCELADO' && updatedOrder.items.length > 0) {
            try {
                await Product.bulkWrite(
                    updatedOrder.items.map((item) => ({
                        updateOne: {
                            filter: { storeId: updatedOrder.storeId, idProduto: item.idProduto },
                            update: { $inc: { estoque: item.quantidade } }
                        }
                    })),
                    { ordered: false }
                );
            } catch (erro) {
                console.error(`Falha ao devolver estoque do pedido cancelado ${updatedOrder._id}:`, erro);
            }
        }

        return res.status(200).json({
            message: status === 'ENTREGUE' ? 'Pedido marcado como entregue.' : 'Pedido cancelado.',
            order: updatedOrder
        });
    } catch (error) {
        console.error('Erro ao atualizar status do pedido:', error);
        return res.status(500).json({
            message: 'Erro interno ao atualizar o status do pedido.',
            error: error.message
        });
    }
};

// Converte 'AAAA-MM-DD' no início desse dia no horário de Brasília (UTC-3)
function parseDataBrasil(valor) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor || '')) return null;
    const data = new Date(`${valor}T00:00:00-03:00`);
    return Number.isNaN(data.getTime()) ? null : data;
}

exports.getPaymentMethodsReport = async (req, res) => {
    try {
        const { id: storeId } = req.user;
        if (!storeId || !mongoose.Types.ObjectId.isValid(storeId)) {
            return res.status(400).json({ message: 'ID da loja inválido ou ausente.' });
        }

        const inicio = parseDataBrasil(req.query.startDate);
        const fimDia = parseDataBrasil(req.query.endDate);
        if (!inicio || !fimDia) {
            return res.status(400).json({ message: 'Informe a data inicial e a final no formato AAAA-MM-DD.' });
        }
        if (inicio > fimDia) {
            return res.status(400).json({ message: 'A data inicial não pode ser maior que a data final.' });
        }

        // O pedido não tem createdAt: a data de criação vem do próprio _id
        const fim = new Date(fimDia.getTime() + 24 * 60 * 60 * 1000);
        const { ObjectId } = mongoose.Types;

        const filtro = {
            $match: {
                storeId: new ObjectId(storeId),
                status: { $ne: 'CANCELADO' },
                _id: {
                    $gte: ObjectId.createFromTime(Math.floor(inicio.getTime() / 1000)),
                    $lt: ObjectId.createFromTime(Math.floor(fim.getTime() / 1000))
                }
            }
        };

        const [metodos, porDia] = await Promise.all([
            Order.aggregate([
                filtro,
                { $group: { _id: '$PaymentMethod', pedidos: { $sum: 1 }, total: { $sum: '$total' } } },
                { $project: { _id: 0, metodo: '$_id', pedidos: 1, total: 1 } },
                { $sort: { pedidos: -1, total: -1 } }
            ]),
            // Mesmos pedidos, separados por dia (horário de Brasília) e forma de pagamento, para o gráfico
            Order.aggregate([
                filtro,
                {
                    $group: {
                        _id: {
                            dia: {
                                $dateToString: {
                                    format: '%Y-%m-%d',
                                    date: { $toDate: '$_id' },
                                    timezone: 'America/Sao_Paulo'
                                }
                            },
                            metodo: '$PaymentMethod'
                        },
                        pedidos: { $sum: 1 },
                        total: { $sum: '$total' }
                    }
                },
                { $project: { _id: 0, dia: '$_id.dia', metodo: '$_id.metodo', pedidos: 1, total: 1 } },
                { $sort: { dia: 1 } }
            ])
        ]);

        const totalPedidos = metodos.reduce((acc, m) => acc + m.pedidos, 0);
        const totalVendido = metodos.reduce((acc, m) => acc + m.total, 0);

        return res.status(200).json({ metodos, porDia, totalPedidos, totalVendido });
    } catch (error) {
        console.error('Erro ao gerar relatório de pagamentos:', error);
        return res.status(500).json({
            message: 'Erro ao gerar o relatório de formas de pagamento.',
            error: error.message
        });
    }
};
