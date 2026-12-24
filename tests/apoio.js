// Apoio aos testes. Os testes NÃO usam o banco: cada arquivo troca as funções
// dos modelos (findOne, save...) por versões de mentira.

// Valores falsos, para nenhum teste depender do .env
process.env.JWT_SECRET = 'segredo-de-teste';
process.env.JWT_REFRESHSECRET = 'outro-segredo-de-teste';
process.env.AWS_REGION = 'regiao';
process.env.AWS_S3_BUCKET_NAME = 'bucket';
process.env.AWS_ACCESS_KEY_ID = 'chave';
process.env.AWS_SECRET_ACCESS_KEY = 'chave-secreta';

const ID = '64a2a7d8b7d9e1f1f1f1f1f1';

// Chama uma rota como se fosse uma requisição e devolve { status, corpo }
async function chamar(rota, body, params = { id: ID, orderId: ID, slug: 'loja' }) {
  const resposta = {};
  const res = {
    status(codigo) { resposta.status = codigo; return this; },
    json(corpo) { resposta.corpo = corpo; return this; }
  };
  await rota({ body, params, user: { id: ID } }, res);
  return resposta;
}

module.exports = { ID, chamar };
