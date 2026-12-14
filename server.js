require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const authRoutes = require('./src/routes/AuthRoutes');
const AdminRoutes = require('./src/routes/AdminRoutes');
const ProductsRoutes = require('./src/routes/ProductsRoutes');
const StoreRoutes = require('./src/routes/StoresRoutes');
const OrdersRoutes = require('./src/routes/OrdersRoutes');
const UploadRoutes = require('./src/routes/UploadRoutes');
const MotoBoysRoutes = require('./src/routes/MotoBoysRoutes');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { aplicarSeguranca } = require('./src/middlewares/security');

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL, credentials: true }));
// Depois do CORS, para o erro de limite chegar ao navegador
aplicarSeguranca(app);
app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));

app.use('/', authRoutes);
app.use('/', AdminRoutes);
app.use('/', ProductsRoutes);
app.use('/', StoreRoutes);
app.use('/', OrdersRoutes);
app.use('/', UploadRoutes);
app.use('/', MotoBoysRoutes);
app.use((err, req, res, next) => {
  // Resposta já começou: não dá para mudar o status
  if (res.headersSent) {
    return next(err);
  }

  // Exemplo de um caso: JSON malformado
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'JSON inválido.' });
  }

  // TODO: caso do corpo acima do limite ('entity.too.large' → 413)
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Corpo da requisição acima do limite.' });
  }

  // Qualquer outro erro: detalhes só no log, resposta genérica
  console.error('Erro não tratado:', err);
  return res.status(500).json({ message: 'Erro interno do servidor.' });
});

const PORT = process.env.PORT;

// Só sobe o servidor depois de conectar ao banco
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('Conectado ao MongoDB no banco: delivery');
    app.listen(PORT, () => {
      console.log(`Servidor rodando na porta ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Erro ao conectar ao MongoDB:', err);
    process.exit(1);
  });
