const MotoBoys = require('../models/MotoBoys');
const Store = require('../models/Stores');
const Orders = require('../models/Orders')

exports.registerMotoBoyByStore = async (req, res) => {
    try {
        const { id: storeId } = req.user;
        const { name, commission } = req.body || {};

        if (typeof name !== 'string' || !name.trim() || commission === undefined || commission === null || commission === '') {
            return res.status(400).json({ message: 'Nome e comissão são obrigatórios.' });
        }
        // Confere o tipo antes: Number(true) e Number([]) virariam 1 e 0
        const comissaoNumerica = ['number', 'string'].includes(typeof commission)
            && String(commission).trim() !== '' && Number.isFinite(Number(commission));
        if (!comissaoNumerica) {
            return res.status(400).json({ message: 'Informe uma comissão válida.' });
        }

        const store = await Store.findById(storeId);
        if (!store) {
            return res.status(404).json({ message: 'Loja não encontrada.' });
        }

        const motoBoyExists = await MotoBoys.findOne({
            storeId,
            name: name.trim()
        });

        if (motoBoyExists) {
            return res.status(400).json({ message: 'Este motoboy já está cadastrado nesta loja.' });
        }

        const newMotoBoy = new MotoBoys({
            storeId,
            name,
            commission
        });

        await newMotoBoy.save();

        return res.status(201).json({
            message: 'Motoboy cadastrado com sucesso!',
            motoboy: {
                id: newMotoBoy._id,
                name: newMotoBoy.name,
                commission: newMotoBoy.commission
            }
        });

    } catch (error) {
        // Ex.: comissão negativa. Usa a mensagem definida no modelo
        if (error.name === 'ValidationError') {
            const [primeiroErro] = Object.values(error.errors);
            return res.status(400).json({ message: primeiroErro?.message || 'Dados do motoboy inválidos.' });
        }
        console.error('Erro ao cadastrar motoboy:', error);
        return res.status(500).json({
            message: 'Erro interno ao criar o motoboy na loja.'
        });
    }
};

exports.getMotoBoyByStore = async (req, res) => {
    try {
        const slug = req.params.slug?.trim().toLowerCase();

        if (!slug) {
            return res.status(400).json({ message: 'Slug da loja não informado.' });
        }

        // Só aceita o slug da própria loja
        const store = await Store.findOne({ slug, _id: req.user.id }).lean();
        if (!store) {
            return res.status(404).json({ message: 'Loja não encontrada para este usuário.' });
        }

        const motoBoys = await MotoBoys.find({ storeId: store._id })
            .select('_id name commission')
            .lean();

        return res.status(200).json(motoBoys);

    } catch (error) {
        console.error('Erro ao buscar motoboys da loja:', error);
        return res.status(500).json({
            message: 'Erro interno ao buscar os motoboys da loja.'
        });
    }
};

exports.getMotoBoysCommissionByStore = async (req, res) => {
    try {
        const slug = req.params.slug?.trim().toLowerCase();
        if (!slug) {
            return res.status(400).json({ message: 'Slug da loja não informado.' });
        }

        // Só aceita o slug da própria loja
        const store = await Store.findOne({ slug, _id: req.user.id }).lean();
        if (!store) {
            return res.status(404).json({ message: 'Loja não encontrada para este usuário.' });
        }

        const relatorioComissoes = await Orders.aggregate([
            {
                // Comissão conta só pedidos entregues
                $match: {
                    storeId: store._id,
                    status: 'ENTREGUE',
                    motoboyId: { $ne: null }
                }
            },

            {
                $group: {
                    _id: "$motoboyId",
                    totalPedidos: { $sum: 1 }
                }
            },

            {
                $lookup: {
                    from: "MotoBoys",
                    localField: "_id",
                    foreignField: "_id",
                    as: "dadosEntregador"
                }
            },

            {
                $unwind: "$dadosEntregador"
            },

            {
                $project: {
                    _id: 0,
                    entregadorId: "$_id",
                    nomeEntregador: "$dadosEntregador.name",
                    valorComissaoUnitaria: "$dadosEntregador.commission",
                    totalPedidos: 1,
                    totalAReceber: {
                        $multiply: ["$totalPedidos", "$dadosEntregador.commission"]
                    }
                }
            }
        ]);

        return res.status(200).json(relatorioComissoes);

    } catch (error) {
        console.error('Erro ao buscar comissão dos motoboys:', error);
        return res.status(500).json({
            message: 'Erro interno ao buscar as comissões.'
        });
    }
};
