# Delivery App API

API REST desenvolvida para gestão de delivery, lojas, produtos, pedidos e autenticação de lojistas/administradores. O backend foi construído em Node.js com Express e MongoDB, incluindo autenticação JWT, refresh token, upload de imagens para S3 e fluxo de pedidos público por loja.

## Visão geral

Este projeto permite que:

- lojistas realizem login e renovem tokens JWT
- administradores gerenciem lojas e acessos
- gestores cadastrem e consultem produtos da sua loja
- clientes criem pedidos vinculados a uma loja específica
- imagens de produtos e a logo da loja sejam enviadas com presigned URL no Amazon S3

## Stack tecnológica

- Node.js
- Express.js
- MongoDB + Mongoose
- JWT (JSON Web Token)
- bcryptjs
- dotenv
- AWS SDK v3 para S3
- cookie-parser
- cors
- helmet e express-rate-limit (proteção contra abuso)
- mongoose-paginate-v2
- nodemon (desenvolvimento)

## Estrutura do projeto

```bash
.
├── src/
│   ├── config/
│   │   └── s3.js
│   ├── controllers/
│   │   ├── AdminControllers.js
│   │   ├── AuthControllers.js
│   │   ├── MotoBoysControllers.js
│   │   ├── OrdersControllers.js
│   │   ├── ProductControllers.js
│   │   ├── StoreControllers.js
│   │   └── UpdatePictureControllers.js
│   ├── middlewares/
│   │   ├── authMiddleware.js
│   │   └── security.js
│   ├── models/
│   │   ├── Admin.js
│   │   ├── Counter.js
│   │   ├── MotoBoys.js
│   │   ├── Orders.js
│   │   ├── Products.js
│   │   ├── RefreshToken.js
│   │   └── Stores.js
│   └── routes/
│       ├── AdminRoutes.js
│       ├── AuthRoutes.js
│       ├── MotoBoysRoutes.js
│       ├── OrdersRoutes.js
│       ├── ProductsRoutes.js
│       ├── StoresRoutes.js
│       └── UploadRoutes.js
├── .env
├── .gitignore
├── LICENSE
├── package.json
├── server.js
├── README.md
└── node_modules/
```

## Requisitos

- Node.js 18 ou superior
- MongoDB acessível por URI
- npm
- Bucket S3 da AWS configurado para upload de imagens

## Variáveis de ambiente

Crie um arquivo `.env` na raiz do projeto com o seguinte conteúdo:

```env
MONGO_URI=mongodb://127.0.0.1:27017/delivery
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:3001
JWT_SECRET=sua_chave_secreta
JWT_REFRESHSECRET=sua_chave_refresh
AWS_REGION=sa-east-1
AWS_S3_BUCKET_NAME=seu-bucket
AWS_ACCESS_KEY_ID=sua-chave
AWS_SECRET_ACCESS_KEY=sua-chave-secreta
# Opcional: quantos proxies ficam na frente da API (veja "Proteção contra abuso")
# TRUST_PROXY=1
```

> Ajuste os valores conforme o ambiente local ou de produção.

## Proteção contra abuso

Configurada em `src/middlewares/security.js`:

| Onde | Limite por IP | Observação |
|---|---|---|
| `/login`, `/login-admin`, `/login-cnpj` | 10 erros a cada 15 min | Logins corretos não contam |
| `/create-order` | 20 pedidos a cada 10 min, por IP e por loja | Conta por cliente: muitos clientes diferentes nunca são bloqueados |
| Todas as rotas | 300 requisições por minuto | |

Ao passar do limite, a API responde `429` com `{ "message": "..." }`. Os cabeçalhos de segurança vêm do `helmet`.

Os contadores ficam na memória do servidor: reiniciar a API zera os contadores. Isso funciona com **uma única instância** da API. Com várias, seria preciso um armazenamento compartilhado (ex.: Redis).

**`TRUST_PROXY`:** hospedagens como Render, Railway, Fly.io e Heroku colocam um proxy na frente da API. Sem essa configuração, todos os clientes pareceriam ter o mesmo IP e dividiriam o mesmo limite. O padrão já atende a maioria dos casos: `1` com `NODE_ENV=production` e `0` fora dele. Só mude se a hospedagem tiver mais de um proxy (ex.: Cloudflare + hospedagem = `2`), ou use `0` se a API ficar exposta direto, sem proxy.

## Instalação

1. Clone o projeto:

```bash
git clone <url-do-repositorio>
cd AppDeliveryBackend
```

2. Instale as dependências:

```bash
npm install
```

3. Configure o arquivo `.env` conforme a seção acima.

## Executando a aplicação

Modo de desenvolvimento:

```bash
npm run dev
```

O servidor será iniciado com `nodemon` e escutará na porta configurada em `PORT`.

Modo de produção:

```bash
npm start
```

Em produção, defina `NODE_ENV=production`: sem ele, os cookies de login saem sem `secure`. O script `build` existe só para hospedagens que o exigem; o projeto é JavaScript puro e não tem o que compilar.

## Autenticação e autorização

As rotas protegidas utilizam os middlewares de autenticação do arquivo `src/middlewares/authMiddleware.js`.

- `authMiddleware`: valida o JWT do usuário autenticado
- `authMiddlewareAdmin`: valida JWT e exige que o usuário tenha role `admin`

O token deve ser enviado no header:

```http
Authorization: Bearer <jwt>
```

O sistema também aceita os cookies `access_token` e `refresh_token`. O acesso pode ser enviado como cookie HTTP-only ou como Bearer token no header.
Cookies são emitidos pelas autenticações por e-mail e pelas renovações de token; em produção, `secure` e `sameSite=lax` são aplicados conforme `NODE_ENV`.

## Fluxos principais

### 1. Login e autenticação

#### POST /login
Autentica uma loja por e-mail e senha.

Body:

```json
{
  "email": "loja@exemplo.com",
  "password": "123456"
}
```

Resposta:

```json
{
  "store": {
    "id": "64b8...",
    "email": "loja@exemplo.com",
    "role": "manager"
  }
}
```

Além do objeto `store`, o login grava `access_token` e `refresh_token` como cookies HTTP-only.

#### POST /login-cnpj
Autentica a loja utilizando CNPJ e senha. O CNPJ pode vir com ou sem pontuação.

```json
{
  "cnpj": "12345678000199",
  "password": "123456"
}
```

Esta variante retorna `token` e `refreshToken` no corpo da resposta.

#### POST /refresh-token
Renova o access token da loja usando o refresh token do body ou do cookie `refresh_token`.

```json
{
  "refreshToken": "jwt_refresh_token"
}
```

#### POST /login-admin
Autentica um administrador.

O login também grava os cookies `access_token` e `refresh_token`.

#### POST /register-admin
Cria um administrador.

```json
{
  "email": "admin@exemplo.com",
  "password": "123456",
  "role": "admin"
}
```

#### POST /refresh-token-admin
Renova o access token do administrador.

#### POST /logout
Remove os cookies de autenticação e invalida o refresh token informado no body ou no cookie `refresh_token`.

#### GET /me
Retorna os dados da loja autenticada, excluindo `password` e `passwordSync`.

---

### 2. Gestão de lojas

#### POST /store/register
Cria uma nova loja. Requer autenticação de administrador.

Body:

```json
{
  "email": "loja@exemplo.com",
  "cnpj": "12345678000199",
  "idCliente": "cliente-001",
  "fantasia": "Minha Loja",
  "address": "Rua A, 123",
  "password": "123456",
  "slug": "minha-loja",
  "abertura": "08:00",
  "fechamento": "22:00",
  "role": "manager"
}
```

O `cnpj` pode vir com ou sem pontuação e é gravado sem ela, com as letras em maiúsculas. Precisa ter 14 caracteres (12 letras ou números + 2 números); senão, a resposta é 400. Os dígitos verificadores não são conferidos.

A resposta retorna o identificador da loja, dados principais e uma senha temporária gerada para uso de sincronização.

#### GET /store/:slug
Busca uma loja pela slug. A resposta inclui `logoStoreUrl` (ou `null` quando a loja ainda não tem logo). O e-mail **não** é enviado: a rota é pública e ele é o login do painel.

#### PATCH /store/update-password
Atualiza a senha da loja autenticada.

```json
{
  "oldpassword": "senhaAntiga",
  "password": "novaSenha"
}
```

#### PATCH /store/status
Atualiza o status da loja (`active`), ativando ou inativando a loja autenticada.

```json
{
  "active": true
}
```

#### PATCH /store/delivery-fee
Define a taxa de entrega da loja autenticada, somada ao total de cada pedido. Use `0` para entrega grátis.

```json
{
  "taxaEntrega": 5.5
}
```

#### PATCH /store/free-delivery
Define a partir de que valor o pedido tem entrega grátis na loja autenticada. A conta usa a soma dos produtos, sem a taxa: com `50`, um pedido de R$ 50,00 ou mais sai com `taxaEntrega` 0. Envie `null` para desativar. Precisa ser maior que zero; senão, a resposta é 400. O valor é público: volta em `GET /store/:slug`.

```json
{
  "entregaGratisAcima": 50
}
```

#### PATCH /store/whatsapp
Define o WhatsApp de contato da loja autenticada, mostrado ao cliente depois que ele finaliza o pedido. Aceita qualquer formato com DDD (`"(11) 99999-9999"`, `"+55 11 99999-9999"`) e grava só os dígitos com o código do país (`5511999999999`). Envie `""` para remover.

```json
{
  "whatsapp": "(11) 99999-9999"
}
```

#### PATCH /store/message
Define a mensagem que o lojista mostra no topo da vitrine. Até 300 caracteres, só texto (as quebras de linha são mantidas). Envie `""` para remover. A mensagem é pública: volta no campo `mensagem` de `GET /store/:slug`.

```json
{
  "mensagem": "Hoje a entrega é grátis no Centro!"
}
```

#### PATCH /store/logo
Grava o link da logo da loja autenticada. Use a `fileUrl` retornada por `POST /upload/presigned-url-logo`, depois que a imagem já tiver sido enviada ao S3.

```json
{
  "logoStoreUrl": "https://bucket.s3.sa-east-1.amazonaws.com/lojas/123/logo-1720000000000.png"
}
```

Resposta:

```json
{
  "message": "Logo da loja atualizada com sucesso!",
  "store": {
    "id": "64a2a7d8b7d9e1f1f1f1f1f1",
    "fantasia": "Minha Loja",
    "slug": "minha-loja",
    "logoStoreUrl": "https://bucket.s3.sa-east-1.amazonaws.com/lojas/123/logo-1720000000000.png"
  }
}
```

---

### 3. Produtos

#### POST /create-product
Cria ou atualiza um lote de produtos da loja autenticada. Este endpoint aceita um array de produtos e utiliza `bulkWrite` com `upsert`, permitindo inserir novos itens e atualizar os já existentes pelo campo `idProduto`.

Body:

```json
[
  {
    "idProduto": "P001",
    "descricao": "Coca-Cola 600ml",
    "precoCusto": 5.2,
    "precoVenda": 8.5,
    "estoque": 25,
    "unidade": "UN",
    "fotoUrl": "https://exemplo.com/imagem.jpg"
  },
  {
    "idProduto": "P002",
    "descricao": "X-Burger",
    "precoCusto": 10.0,
    "precoVenda": 18.5,
    "estoque": 10,
    "unidade": "UN",
    "fotoUrl": "https://exemplo.com/x-burger.jpg"
  }
]
```

Resposta resumida:

```json
{
  "message": "Lote de produtos processado com sucesso.",
  "resumo": {
    "totalRecebido": 2,
    "inseridos": 1,
    "atualizados": 0,
    "inalterados": 0,
    "rejeitados": 1
  },
  "itensRejeitados": [
    {
      "idProduto": "P002",
      "motivo": "Preço de venda inválido: deve ser maior que zero."
    }
  ]
}
```

- Um item inválido não trava o lote: fica de fora e volta em `itensRejeitados`. Se ele já existia, mantém os dados antigos.
- É rejeitado o item sem `idProduto`, com `precoVenda` que não seja maior que zero, com `precoCusto` negativo ou não numérico, ou com `estoque` não numérico (estoque negativo é aceito).
- `precoCusto` e `estoque` não enviados valem 0.
- Se todos os itens forem rejeitados, a resposta continua 200, com 0 gravados. Corpo que não é array, ou array vazio, volta 400.

#### GET /:slug/products
Rota pública usada pela vitrine. Retorna os produtos ativos de uma loja por slug, com paginação e busca opcional por descrição.

Exemplo:

```http
GET /minha-loja/products?page=1&limit=10&search=coca
```

Cada produto vem só com os campos que o cliente precisa: `_id`, `idProduto`, `descricao`, `precoVenda`, `unidade` e `fotoUrl`. Preço de custo e estoque **não** são enviados. O `idProduto` é necessário porque o pedido identifica os produtos por ele.

#### GET /products
Rota autenticada usada pelo painel. Retorna todos os produtos da loja do token, ativos e inativos, com todos os campos (inclusive `precoCusto` e `estoque`). Aceita os mesmos parâmetros `page`, `limit` e `search`.

```http
GET /products?page=1&limit=12&search=coca
Authorization: Bearer <jwt>
```

A loja vem do token, não da URL: um lojista só consegue ver os próprios produtos.

Nas duas rotas, `limit` vai de 1 a 100 (padrão 10) e `search` é limitado a 100 caracteres e buscado como texto literal.

#### PATCH /photo
Atualiza a foto de um produto específico da loja autenticada.

```json
{
  "idProduto": "P001",
  "fotoUrl": "https://bucket.s3.amazonaws.com/produtos/123/P001-1720000000000.jpg"
}
```

#### PATCH /products/:id/active
Ativa ou desativa um produto da loja autenticada. O `id` é o `_id` do produto. Produto inativo some da vitrine e é recusado em pedidos novos; a carga do executável não o reativa.

```json
{
  "active": false
}
```

`active` precisa ser `true` ou `false` (sem aspas); senão, a resposta é 400. Produto de outra loja ou inexistente volta 404.

#### PATCH /:id/update-stock-price
Atualiza individualmente custo, preço de venda e/ou estoque de um produto da loja autenticada.

Body (todos os campos são opcionais, mas ao menos um deve ser informado):

```json
{
  "precoCusto": 4.90,
  "precoVenda": 8.50,
  "estoque": 30
}
```

`precoVenda` deve ser maior que zero, `precoCusto` zero ou maior, e `estoque` um número (pode ser negativo). Se algum campo for inválido, a resposta é 400 e nada é gravado.

---

### 4. Pedidos

#### POST /create-order
Cria um pedido para uma loja pública. Este endpoint não exige autenticação e calcula o valor total com base nos produtos cadastrados da loja.

Body:

```json
{
  "storeId": "64a2a7d8b7d9e1f1f1f1f1f1",
  "items": [
    {
      "idProduto": "P001",
      "quantidade": 2
    }
  ],
  "client": {
    "nome": "João Silva",
    "telefone": "11999999999",
    "endereco": "Rua das Flores",
    "numero": "123",
    "bairro": "Centro",
    "cidade": "São Paulo",
    "estado": "SP",
    "cep": "01000-000"
  },
  "PaymentMethod": "DINHEIRO",
  "trocoPara": 100,
  "observacao": "Sem cebola. Portão azul."
}
```

- `client`: `nome`, `telefone`, `endereco`, `numero`, `bairro`, `cidade` e `estado` são obrigatórios, em texto e não só com espaços; `cep` é opcional, também em texto. Se algo estiver errado, a resposta é 400.
- `trocoPara` (opcional, só para `DINHEIRO`): valor que o cliente vai entregar; deve ser maior ou igual ao total.
- `observacao` (opcional): até 300 caracteres.
- Produto com preço de venda zero, negativo ou inválido é recusado com 400, sem alterar o estoque.

> Ao criar o pedido, o sistema valida a existência dos produtos, recalcula o valor total (itens + taxa de entrega da loja), reduz o estoque e cria o registro do pedido com um número sequencial por loja (`numeroPedido`).

A resposta traz só o resumo do pedido: `id`, `numeroPedido`, `status`, `items`, `subtotal`, `taxaEntrega`, `total`, `PaymentMethod`, `trocoPara`, `observacao` e `createdAt`.

Valores aceitos em `PaymentMethod`: `DINHEIRO`, `CARTAO_CREDITO`, `CARTAO_DEBITO`, `TICKET` e `PIX`.

#### GET /get-orders/
Retorna os pedidos da loja autenticada, paginados. Aceita filtro opcional por `status`.

Exemplo:

```http
GET /get-orders/?page=1&limit=10&status=PENDENTE
Authorization: Bearer <jwt>
```

Os status disponíveis são `PENDENTE`, `EM ROTA`, `ENTREGUE` e `CANCELADO`. O limite máximo de itens por página é 100.

#### PATCH /orders/:orderId/motoboy
Vincula um motoboy ativo ao pedido e altera automaticamente o status de `PENDENTE` para `EM ROTA`.

Se o pedido já está `EM ROTA` ou `ENTREGUE`, troca o entregador sem mudar o status. O primeiro fica guardado em `motoboyOriginalId` (volta a `null` se a loja escolher de novo o primeiro), e a comissão passa a contar para o entregador atual. Pedido `CANCELADO` responde 409, e escolher o entregador que já está no pedido responde 400.

```json
{
  "motoboyId": "64b8..."
}
```

#### PATCH /orders/:orderId/status
Marca um pedido da loja autenticada como `ENTREGUE` ou `CANCELADO`.

```json
{
  "status": "CANCELADO"
}
```

- `ENTREGUE`: só a partir de `EM ROTA`.
- `CANCELADO`: a partir de `PENDENTE` ou `EM ROTA`. Os itens voltam para o estoque.

A troca considera o status atual, então clicar duas vezes não cancela duas vezes nem devolve o estoque em dobro.

#### GET /reports/payment-methods
Relatório das formas de pagamento da loja autenticada num período (datas no horário de Brasília).

```http
GET /reports/payment-methods?startDate=2026-12-01&endDate=2026-12-12
Authorization: Bearer <jwt>
```

Resposta:

```json
{
  "metodos": [{ "metodo": "PIX", "pedidos": 12, "total": 540.5 }],
  "porDia": [{ "dia": "2026-12-01", "metodo": "PIX", "pedidos": 3, "total": 120 }],
  "totalPedidos": 12,
  "totalVendido": 540.5
}
```

---

### 5. Gestão de motoboys

#### POST /store/register-motoboy
Cadastra um motoboy vinculado à loja autenticada.

Body:

```json
{
  "name": "Carlos Entregador",
  "commission": 5.50
}
```

#### GET /:slug/motoboys
Lista os motoboys da loja. Requer autenticação, e o slug precisa ser o da própria loja do token.

#### GET /:slug/motoboys-commission
Gera um relatório agregado por motoboy com o total de comissões a receber. Conta só pedidos `ENTREGUE`. Requer autenticação, com o slug da própria loja.

---

### 6. Upload de imagens para S3

#### POST /upload/presigned-url
Gera uma URL temporária para upload direto de imagem no S3, permitindo que o cliente envie a imagem sem expor credenciais da AWS.

Body:

```json
{
  "idProduto": "P001",
  "fileType": "image/jpeg"
}
```

Resposta:

```json
{
  "uploadUrl": "https://...",
  "fileUrl": "https://bucket.s3.sa-east-1.amazonaws.com/produtos/123/P001-123456789.jpg"
}
```

Tipos permitidos:

- image/jpeg
- image/png
- image/webp

#### POST /upload/presigned-url-logo
Gera uma URL temporária (válida por 10 minutos) para upload direto da logo da loja autenticada no S3. A loja é identificada pelo token JWT, então não é preciso enviar o ID dela.

Body:

```json
{
  "fileType": "image/png"
}
```

Resposta:

```json
{
  "uploadUrl": "https://...",
  "fileUrl": "https://bucket.s3.sa-east-1.amazonaws.com/lojas/123/logo-123456789.png"
}
```

Os tipos permitidos são os mesmos do upload de produtos (JPEG, PNG e WEBP).

Fluxo completo para trocar a logo:

1. Chame `POST /upload/presigned-url-logo` com o `fileType` da imagem.
2. Envie a imagem com `PUT` para a `uploadUrl`, usando o mesmo `Content-Type` informado no passo 1.
3. Chame `PATCH /store/logo` com a `fileUrl` em `logoStoreUrl`.

Cada upload cria um arquivo novo no S3. A logo anterior não é apagada.

---

## Modelos principais

### Store
Campos:

- email
- cnpj
- idCliente
- fantasia
- address
- password
- passwordSync
- active
- slug
- abertura
- fechamento
- logoStoreUrl
- taxaEntrega
- entregaGratisAcima
- whatsapp
- mensagem
- role

### Product
Campos:

- storeId
- idProduto
- descricao
- precoCusto
- precoVenda
- estoque
- unidade
- fotoUrl
- active
- createdAt
- updatedAt

### Order
Campos:

- storeId
- numeroPedido (sequencial por loja: 1, 2, 3...)
- idCliente
- client
- items
- PaymentMethod
- subtotal
- taxaEntrega
- total (subtotal + taxaEntrega)
- trocoPara
- observacao
- status
- data
- motoboyId
- motoboyOriginalId (só quando houve troca)
- createdAt
- updatedAt

### Counter
Contadores sequenciais por loja, usados para gerar o `numeroPedido`. O incremento é atômico: dois pedidos ao mesmo tempo nunca recebem o mesmo número.

Campos:

- storeId
- nome
- valor

### MotoBoys
Campos:

- storeId
- name
- commission
- active
- createdAt
- updatedAt

### Admin
Campos:

- email
- password
- role

## Observações importantes

- O sistema utiliza `bulkWrite` para lotes de produtos, o que melhora a eficiência de cadastro e atualização em massa.
- As lojas e produtos possuem relacionamento por `storeId` e `idProduto`.
- O status da loja é controlado pelo campo `active`.
- A autenticação suporta cookie HTTP-only e Bearer token; os refresh tokens ficam registrados no MongoDB.
- Pedidos podem ser vinculados a motoboys ativos da mesma loja e receber comissão por entrega.
- O despacho muda o pedido de `PENDENTE` para `EM ROTA` e a comissão unitária pode ser consultada no relatório agregado.
- Os pedidos públicos podem ser criados independentemente de autenticação da loja, desde que a loja exista e os produtos sejam válidos.
- A vitrine pública nunca recebe preço de custo nem estoque; esses dados só saem pela rota autenticada do painel (`GET /products`).
- Os arquivos de imagem são armazenados no S3 e o link público é salvo no MongoDB junto ao produto.

## Licença

Este projeto está sob a licença definida em [LICENSE](LICENSE).
