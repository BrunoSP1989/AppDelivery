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
// Depois do CORS: assim a resposta de "muitas tentativas" chega ao navegador com a mensagem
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

const PORT = process.env.PORT;

// Só aceita requisições depois que o banco estiver conectado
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
