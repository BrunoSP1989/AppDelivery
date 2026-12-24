const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Store = require('../models/Stores');
const RefreshToken = require('../models/RefreshToken');
const { normalizarCnpj, cnpjValido } = require('../utils/cnpj');
const { lerPrecoVenda } = require('../utils/precos');

const LIMITE_MENSAGEM = 300;

exports.registerStore = async (req, res) => {
  try {
    const { email, cnpj, idCliente, fantasia, address, password, slug, abertura, fechamento } = req.body || {};
    if (typeof email !== 'string'
      || typeof cnpj !== 'string'
      || typeof idCliente !== 'string'
      || typeof fantasia !== 'string'
      || typeof address !== 'string'
      || typeof password !== 'string'
      || typeof slug !== 'string') {
      return res.status(400).json({ message: 'Todos os campos obrigatórios devem ser preenchidos.' });
    }

    // Valores tratados: usados na validação, na busca e na gravação
    const dados = {
      email: email.trim().toLowerCase(),
      cnpj: normalizarCnpj(cnpj),
      idCliente: idCliente.trim(),
      fantasia: fantasia.trim(),
      address: address.trim(),
      slug: slug.trim().toLowerCase()
    };
    if (!password || Object.values(dados).some((valor) => !valor)) {
      return res.status(400).json({ message: 'E-mail, senha, CNPJ, ID do cliente, fantasia, endereço e slug são obrigatórios.' });
    }
    if (!cnpjValido(dados.cnpj)) {
      return res.status(400).json({ message: 'CNPJ inválido: informe os 14 caracteres, com ou sem pontuação.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'A senha deve ter pelo menos 6 caracteres.' });
    }

    const storeExists = await Store.findOne({
      $or: [
        { email: dados.email },
        { idCliente: dados.idCliente },
        { cnpj: dados.cnpj },
        { slug: dados.slug }
      ]
    });
    if (storeExists) {
      return res.status(409).json({ message: 'E-mail, CNPJ, ID do cliente ou slug já cadastrado.' });
    }

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

    const GeneratorPasswordSync = Array.from({ length: 20 },
      () => chars[crypto.randomInt(chars.length)]).join('');

    const passwordSync = GeneratorPasswordSync;
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const hashedPasswordSync = await bcrypt.hash(passwordSync, salt);


    const newStore = new Store({
      ...dados,
      password: hashedPassword,
      passwordSync: hashedPasswordSync,
      active: true,
      abertura,
      fechamento,
      // Loja é sempre 'manager', nunca 'admin'
      role: 'manager'
    });

    await newStore.save();

    return res.status(201).json({
      message: 'Loja criada com sucesso!',
      store: {
        id: newStore._id,
        email: newStore.email,
        cnpj: newStore.cnpj,
        role: newStore.role,
        passwordSync: passwordSync
      }
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'E-mail, CNPJ, ID do cliente ou slug já cadastrado.' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: 'Dados inválidos. Confira o slug e os horários.' });
    }
    console.error('Erro ao criar a loja:', error);
    return res.status(500).json({ message: 'Erro interno ao criar a loja.' });
  }
};

exports.getStoreBySlug = async (req, res) => {
  try {
    const slug = req.params.slug?.trim().toLowerCase();

    if (!slug) {
      return res.status(400).json({ message: 'Slug não informado.' });
    }
    const store = await Store.findOne({ slug }).lean();
    if (!store) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }

    return res.status(200).json({
      store: {
        id: store._id,
        cnpj: store.cnpj,
        fantasia: store.fantasia,
        address: store.address,
        active: store.active,
        abertura: store.abertura,
        fechamento: store.fechamento,
        slug: store.slug,
        taxaEntrega: store.taxaEntrega || 0,
        entregaGratisAcima: store.entregaGratisAcima || null,
        whatsapp: store.whatsapp || null,
        logoStoreUrl: store.logoStoreUrl || null,
        mensagem: store.mensagem || ''
      }
    });
  } catch (error) {
    console.error('Erro ao buscar a loja:', error);
    return res.status(500).json({ message: 'Erro interno ao buscar a loja.' });
  }
};

exports.updatePasswordStoreById = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { oldpassword, password } = req.body || {};

    if (typeof oldpassword !== 'string'
      || typeof password !== 'string'
      || !oldpassword
      || !password) {
      return res.status(400).json({ message: 'Senha antiga e nova senha são obrigatórios' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'A nova senha deve ter pelo menos 6 caracteres.' });
    }

    const store = await Store.findById(storeId);
    if (!store) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }
    const isMatch = await bcrypt.compare(oldpassword, store.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Senha antiga incorreta.' });
    }
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const updatedStore = await Store.findByIdAndUpdate(storeId, { password: hashedPassword }, { new: true });
    if (!updatedStore) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }

    // Encerra as outras sessões; mantém a de quem trocou a senha
    const sessaoAtual = req.cookies?.refresh_token;
    await RefreshToken.deleteMany({
      storeId,
      ...(typeof sessaoAtual === 'string' && { refreshToken: { $ne: sessaoAtual } })
    });

    return res.status(200).json({
      message: 'Senha da loja atualizada com sucesso!',
      store: {
        id: updatedStore._id,
        email: updatedStore.email,
        cnpj: updatedStore.cnpj,
        fantasia: updatedStore.fantasia
      }
    });
  } catch (error) {
    console.error('Erro ao trocar a senha da loja:', error);
    return res.status(500).json({ message: 'Erro interno ao atualizar a loja.' });
  }
};

exports.updateStatusStore = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { active } = req.body || {};

    if (typeof active !== 'boolean') {
      return res.status(400).json({ message: 'Informe se a loja está aberta (true) ou fechada (false)' });
    }

    const updatedStore = await Store.findByIdAndUpdate(storeId, { $set: { active } }, { new: true });
    if (!updatedStore) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }
    return res.status(200).json({
      message: 'Status da loja atualizado com sucesso!',
      store: {
        id: updatedStore._id,
        cnpj: updatedStore.cnpj,
        idcliente: updatedStore.idCliente,
        fantasia: updatedStore.fantasia,
        active: updatedStore.active
      }
    });
  } catch (error) {
    console.error('Erro ao atualizar o status da loja:', error);
    return res.status(500).json({ message: 'Erro interno ao atualizar o status da loja.' });
  }
};

exports.updateDeliveryFee = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { taxaEntrega } = req.body || {};

    const valor = Number(taxaEntrega);
    if (taxaEntrega === undefined || taxaEntrega === null || taxaEntrega === ''
      || !Number.isFinite(valor) || valor < 0) {
      return res.status(400).json({ message: 'Informe uma taxa de entrega válida (0 ou maior).' });
    }

    const updatedStore = await Store.findByIdAndUpdate(
      storeId,
      { $set: { taxaEntrega: valor } },
      { new: true, runValidators: true }
    );
    if (!updatedStore) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }

    return res.status(200).json({
      message: 'Taxa de entrega atualizada com sucesso!',
      store: {
        id: updatedStore._id,
        fantasia: updatedStore.fantasia,
        taxaEntrega: updatedStore.taxaEntrega
      }
    });
  } catch (error) {
    console.error('Erro ao atualizar taxa de entrega:', error);
    return res.status(500).json({ message: 'Erro interno ao atualizar a taxa de entrega.' });
  }
};

// Valor do pedido para entrega grátis. null desativa
exports.updateFreeDelivery = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { entregaGratisAcima } = req.body || {};

    // Mesma regra do preço de venda: número maior que zero
    const valor = entregaGratisAcima === null ? null : lerPrecoVenda(entregaGratisAcima);
    if (valor === null && entregaGratisAcima !== null) {
      return res.status(400).json({ message: 'Informe um valor maior que zero, ou null para desativar a entrega grátis.' });
    }

    const updatedStore = await Store.findByIdAndUpdate(
      storeId,
      { $set: { entregaGratisAcima: valor } },
      { new: true }
    );
    if (!updatedStore) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }

    return res.status(200).json({
      message: valor ? 'Entrega grátis atualizada!' : 'Entrega grátis desativada.',
      store: { id: updatedStore._id, entregaGratisAcima: updatedStore.entregaGratisAcima }
    });
  } catch (error) {
    console.error('Erro ao atualizar a entrega grátis:', error);
    return res.status(500).json({ message: 'Erro interno ao atualizar a entrega grátis.' });
  }
};

// Guarda só os dígitos, com código do país. Vazio remove o número
exports.updateWhatsapp = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { whatsapp } = req.body || {};

    // Campo ausente é erro: só "" ou null removem o número
    if (whatsapp !== null && typeof whatsapp !== 'string') {
      return res.status(400).json({ message: 'WhatsApp inválido.' });
    }

    let digitos = (whatsapp || '').replace(/\D/g, '');
    // Sem o 55: acrescenta o código do Brasil
    if (digitos.length === 10 || digitos.length === 11) digitos = `55${digitos}`;

    if (digitos && (digitos.length < 12 || digitos.length > 13)) {
      return res.status(400).json({ message: 'Informe o WhatsApp com DDD, ex.: (11) 99999-9999.' });
    }

    const updatedStore = await Store.findByIdAndUpdate(
      storeId,
      { $set: { whatsapp: digitos || null } },
      { new: true }
    );
    if (!updatedStore) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }

    return res.status(200).json({
      message: digitos ? 'WhatsApp da loja atualizado com sucesso!' : 'WhatsApp da loja removido.',
      store: {
        id: updatedStore._id,
        fantasia: updatedStore.fantasia,
        whatsapp: updatedStore.whatsapp
      }
    });
  } catch (error) {
    console.error('Erro ao atualizar WhatsApp da loja:', error);
    return res.status(500).json({ message: 'Erro interno ao atualizar o WhatsApp da loja.' });
  }
};

// Mensagem da vitrine. Vazia remove
exports.updateMessage = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { mensagem } = req.body || {};

    if (typeof mensagem !== 'string') {
      return res.status(400).json({ message: 'Informe a mensagem em texto. Envie vazia para remover.' });
    }
    const texto = mensagem.trim();
    if (texto.length > LIMITE_MENSAGEM) {
      return res.status(400).json({ message: `A mensagem pode ter no máximo ${LIMITE_MENSAGEM} caracteres.` });
    }

    const updatedStore = await Store.findByIdAndUpdate(
      storeId,
      { $set: { mensagem: texto } },
      { new: true }
    );
    if (!updatedStore) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }

    return res.status(200).json({
      message: texto ? 'Mensagem da vitrine atualizada!' : 'Mensagem da vitrine removida.',
      store: { id: updatedStore._id, mensagem: updatedStore.mensagem }
    });
  } catch (error) {
    console.error('Erro ao atualizar a mensagem da loja:', error);
    return res.status(500).json({ message: 'Erro interno ao atualizar a mensagem da loja.' });
  }
};

exports.updateStoreLogo = async (req, res) => {
  try {
    const { id: storeId } = req.user;
    const { logoStoreUrl } = req.body || {};

    if (!logoStoreUrl || typeof logoStoreUrl !== 'string') {
      return res.status(400).json({
        message: 'logoStoreUrl é obrigatório.'
      });
    }

    const updatedStore = await Store.findByIdAndUpdate(
      storeId,
      { $set: { logoStoreUrl } },
      { new: true }
    );

    if (!updatedStore) {
      return res.status(404).json({ message: 'Loja não encontrada.' });
    }

    return res.status(200).json({
      message: 'Logo da loja atualizada com sucesso!',
      store: {
        id: updatedStore._id,
        fantasia: updatedStore.fantasia,
        slug: updatedStore.slug,
        logoStoreUrl: updatedStore.logoStoreUrl
      }
    });
  } catch (error) {
    console.error('Erro ao atualizar logo da loja:', error);
    return res.status(500).json({
      message: 'Erro interno ao atualizar a logo da loja.'
    });
  }
};
