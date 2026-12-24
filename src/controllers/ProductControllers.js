const Stores = require('../models/Stores');
const Product = require('../models/Products');
const { lerPrecoVenda, lerPrecoCusto, lerEstoque } = require('../utils/precos');

// Confere um item da carga: devolve os números prontos ou o motivo da recusa
const validarItemCarga = (item) => {
  const id = item?.idProduto;
  if (typeof id !== 'number' && (typeof id !== 'string' || !id.trim())) {
    return { motivo: 'ID do produto ausente ou inválido.' };
  }
  const precoVenda = lerPrecoVenda(item.precoVenda);
  if (precoVenda === null) {
    return { motivo: 'Preço de venda inválido: deve ser maior que zero.' };
  }
  // Custo e estoque não enviados valem 0
  const precoCusto = lerPrecoCusto(item.precoCusto ?? 0);
  if (precoCusto === null) {
    return { motivo: 'Preço de custo inválido.' };
  }
  const estoque = lerEstoque(item.estoque ?? 0);
  if (estoque === null) {
    return { motivo: 'Estoque inválido.' };
  }
  return { precoVenda, precoCusto, estoque };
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

    // Item inválido fica de fora e volta no resumo; não trava o resto do lote
    const operations = [];
    const itensRejeitados = [];
    for (const item of productsArray) {
      const { motivo, precoVenda, precoCusto, estoque } = validarItemCarga(item);
      if (motivo) {
        itensRejeitados.push({ idProduto: item?.idProduto ?? null, motivo });
        continue;
      }
      const { idProduto, descricao, unidade, fotoUrl } = item;

      operations.push({
        updateOne: {

          filter: {
            storeId: storeId,
            idProduto: idProduto
          },

          update: {
            $set: {
              descricao,
              precoCusto,
              precoVenda,
              estoque,
              unidade,
            },

            $setOnInsert: {
              active: true,
              fotoUrl: fotoUrl
            },
          },
          upsert: true,
        },
      });
    }

    // Todos rejeitados: responde 200 mesmo assim, para o executável seguir para o próximo lote
    const result = operations.length > 0
      ? await Product.bulkWrite(operations, { ordered: false })
      : { upsertedCount: 0, modifiedCount: 0, matchedCount: 0 };

    return res.status(200).json({
      message: 'Lote de produtos processado com sucesso.',
      resumo: {
        totalRecebido: productsArray.length,
        inseridos: result.upsertedCount,
        atualizados: result.modifiedCount,
        inalterados: result.matchedCount - result.modifiedCount,
        rejeitados: itensRejeitados.length,
      },
      itensRejeitados,
    });

  } catch (error) {
    console.error('Erro ao processar lote com bulkWrite:', error);
    return res.status(500).json({
      message: 'Erro interno ao processar o lote de produtos.'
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
    const { idProduto, fotoUrl } = req.body || {};

    if (!idProduto || !fotoUrl || typeof fotoUrl !== 'string') {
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
      message: 'Erro interno ao atualizar a foto do produto.'
    });
  }
};

// Ativa ou desativa: produto inativo some da vitrine e não entra em pedido
exports.updateProductStatus = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { id } = req.params;
    const { active } = req.body || {};

    if (typeof active !== 'boolean') {
      return res.status(400).json({ message: 'Informe se o produto está ativo (true) ou inativo (false).' });
    }

    // Filtra pela loja do token: não altera produto de outra loja
    const produtoAtualizado = await Product.findOneAndUpdate(
      { _id: id, storeId },
      { $set: { active } },
      { new: true }
    );
    if (!produtoAtualizado) {
      return res.status(404).json({ message: 'Produto não encontrado para esta loja.' });
    }

    return res.status(200).json({
      message: active ? 'Produto ativado.' : 'Produto desativado.',
      produto: produtoAtualizado
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ message: 'O formato do ID do produto é inválido.' });
    }
    console.error('Erro ao ativar ou desativar o produto:', error);
    return res.status(500).json({ message: 'Erro interno ao atualizar o produto.' });
  }
};

exports.updateSingleStockAndPrice = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { id } = req.params;
    const { precoCusto, precoVenda, estoque } = req.body || {};

    if (!id) {
      return res.status(400).json({ message: 'ID do produto é obrigatório.' });
    }

    const updateFields = {};
    if (precoCusto !== undefined) {
      const custo = lerPrecoCusto(precoCusto);
      if (custo === null) {
        return res.status(400).json({ message: 'Informe um preço de custo válido (0 ou maior).' });
      }
      updateFields.precoCusto = custo;
    }
    if (precoVenda !== undefined) {
      const venda = lerPrecoVenda(precoVenda);
      if (venda === null) {
        return res.status(400).json({ message: 'Informe um preço de venda válido, maior que zero.' });
      }
      updateFields.precoVenda = venda;
    }
    if (estoque !== undefined) {
      const quantidade = lerEstoque(estoque);
      if (quantidade === null) {
        return res.status(400).json({ message: 'Informe um estoque válido.' });
      }
      updateFields.estoque = quantidade;
    }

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
      message: 'Erro interno ao atualizar o produto.'
    });
  }
};