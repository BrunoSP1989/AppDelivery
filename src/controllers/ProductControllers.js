const Stores = require('../models/Stores');
const Product = require('../models/Products');

const roundToTwoDecimals = (valor) => {
  const num = Number(valor);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
};

const LIMITE_BUSCA = 100;
// Aceita só string, sem espaços nas pontas e com até LIMITE_BUSCA caracteres
const textoDeBusca = (valor) => typeof valor === 'string' ? valor.trim().slice(0, LIMITE_BUSCA) : '';
// Busca o texto literal, sem operadores de regex (evita erro e ReDoS)
const escaparRegex = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.createProduct = async (req, res) => {
  try {
    const productsArray = req.body;
    const { id: storeId } = req.user;

    const store = await Stores.findById(storeId);
    if (!store) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }

    if (!Array.isArray(productsArray) || productsArray.length === 0) {
      return res.status(400).json({
        message: 'O formato dos dados deve ser um Array de produtos não vazio.'
      });
    }

    const operations = productsArray.map((item) => {
      const { idProduto, descricao, precoCusto, precoVenda, estoque, unidade, fotoUrl } = item;

      return {
        updateOne: {

          filter: {
            storeId: storeId,
            idProduto: idProduto
          },

          update: {
            $set: {
              descricao,
              precoCusto: roundToTwoDecimals(precoCusto),
              precoVenda: roundToTwoDecimals(precoVenda),
              estoque: roundToTwoDecimals(estoque),
              unidade,
            },

            $setOnInsert: {
              active: true,
              fotoUrl: fotoUrl
            },
          },
          upsert: true,
        },
      };
    });

    const result = await Product.bulkWrite(operations, { ordered: false });

    return res.status(200).json({
      message: 'Lote de produtos processado com sucesso.',
      resumo: {
        totalRecebido: productsArray.length,
        inseridos: result.upsertedCount,
        atualizados: result.modifiedCount,
        inalterados: result.matchedCount - result.modifiedCount,
      },
    });

  } catch (error) {
    console.error('Erro ao processar lote com bulkWrite:', error);
    return res.status(500).json({
      message: 'Erro interno ao processar o lote de produtos.',
      details: error.message
    });
  }
};

exports.getProductsByStore = async (req, res) => {
  try {
    const slug = req.params.slug?.trim().toLowerCase();
    const { search } = req.query;

    if (!slug) {
      return res.status(400).json({ message: 'Slug da loja não informado.' });
    }
    const store = await Stores.findOne({ slug });
    if (!store) {
      return res.status(404).json({ message: 'Loja não encontrada ou inativa.' });
    }
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 10));

    const options = {
      page,
      limit,
      sort: { createdAt: -1 },
      lean: true,
      // Vitrine pública: só campos para o cliente, sem custo e estoque
      select: 'idProduto descricao precoVenda unidade fotoUrl'
    };

    const query = {
      storeId: store._id,
      active: true,
    };
    const termo = textoDeBusca(search);
    if (termo) {
      query.descricao = { $regex: escaparRegex(termo), $options: 'i' };
    }

    const result = await Product.paginate(query, options);

    return res.status(200).json({
      store: { id: store.id, name: store.name },
      ...result
    });
  } catch (error) {
    console.error('Erro ao buscar produtos da loja:', error);
    return res.status(500).json({
      message: 'Erro interno ao buscar os produtos.'
    });
  }
};

// Painel: todos os produtos e campos da loja do token
exports.getProductsByStoreAdmin = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { search } = req.query;

    const store = await Stores.findOne({ _id: storeId });
    if (!store) {
      return res.status(404).json({ message: 'Loja não encontrada ou inativa.' });
    }
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 10));

    const options = {
      page,
      limit,
      sort: { createdAt: -1 },
      lean: true
    };

    const query = {
      storeId: store._id
    };
    const termo = textoDeBusca(search);
    if (termo) {
      query.descricao = { $regex: escaparRegex(termo), $options: 'i' };
    }

    const result = await Product.paginate(query, options);

    return res.status(200).json({
      store: { id: store.id, name: store.name },
      ...result
    });
  } catch (error) {
    console.error('Erro ao buscar produtos da loja:', error);
    return res.status(500).json({
      message: 'Erro interno ao buscar os produtos.'
    });
  }
};


exports.updateProductPhoto = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { idProduto, fotoUrl } = req.body;

    if (!idProduto || !fotoUrl) {
      return res.status(400).json({
        message: 'idProduto e fotoUrl são obrigatórios.'
      });
    }

    const produtoAtualizado = await Product.findOneAndUpdate(
      {
        storeId,
        idProduto: String(idProduto)
      },
      {
        $set: { fotoUrl }
      },
      { new: true }
    );

    if (!produtoAtualizado) {
      return res.status(404).json({
        message: `Produto com ID ${idProduto} não encontrado para esta loja.`
      });
    }

    return res.status(200).json({
      message: 'Foto do produto atualizada com sucesso!',
      produto: produtoAtualizado
    });
  } catch (error) {
    console.error('Erro ao atualizar foto do produto:', error);
    return res.status(500).json({
      message: 'Erro interno ao atualizar a foto do produto.',
      error: error.message
    });
  }
};
exports.updateSingleStockAndPrice = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { id } = req.params;
    const { precoCusto, precoVenda, estoque } = req.body;

    if (!id) {
      return res.status(400).json({ message: 'ID do produto é obrigatório.' });
    }

    const updateFields = {};
    if (precoCusto !== undefined) updateFields.precoCusto = roundToTwoDecimals(precoCusto);
    if (precoVenda !== undefined) updateFields.precoVenda = roundToTwoDecimals(precoVenda);
    if (estoque !== undefined) updateFields.estoque = roundToTwoDecimals(estoque);

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({
        message: 'Nenhum campo válido (precoCusto, precoVenda ou estoque) foi enviado para atualização.'
      });
    }

    const produtoAtualizado = await Product.findOneAndUpdate(
      {
        _id: id,
        storeId
      },
      {
        $set: updateFields
      },
      { new: true }
    );

    if (!produtoAtualizado) {
      return res.status(404).json({
        message: 'Produto não encontrado para esta loja.'
      });
    }

    return res.status(200).json({
      message: 'Estoque e/ou preço atualizados com sucesso.',
      produto: produtoAtualizado
    });

  } catch (error) {
    console.error('Erro ao atualizar estoque e preço do produto:', error);
    if (error.name === 'CastError' && error.kind === 'ObjectId') {
      return res.status(400).json({
        message: 'O formato do ID do produto é inválido.'
      });
    }

    return res.status(500).json({
      message: 'Erro interno ao atualizar o produto.',
      error: error.message
    });
  }
};