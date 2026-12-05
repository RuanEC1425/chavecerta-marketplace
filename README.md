# ChaveCerta — Marketplace Imobiliário, Perfil Social de Corretores e Contratos Digitais

> **Disciplina:** Desenvolvimento Web (FACET-SNP-307 • UNEMAT Campus Sinop)  
> **Avaliação Final:** Aplicação Full-Stack Integrada (Frontend + Backend)  
> **Tema:** Marketplace Imobiliário para Sinop e Norte de Mato Grosso (Urbano e Rural)

---

## 👤 Integrante

- **Ruan Emanuel**

> **⚠️ Nota importante antes do envio no SIGAA:** Caso o seu nome completo civil tenha mais sobrenomes, complete-o acima (e no `author` do `backend/package.json`) antes de realizar o commit final e enviar o link do repositório no SIGAA até **14/12/2026 às 23h59**, conforme item 2.3 e seção 7 do edital da disciplina.

---

## 🏠 Tema e Descrição do Sistema

O **ChaveCerta** é uma plataforma web full-stack de marketplace imobiliário voltada para **locação, venda e arrendamento** de imóveis urbanos e rurais em **Sinop, Sorriso e região Norte de Mato Grosso**, conectando **clientes**, **proprietários diretos** e **corretores credenciados (CRECI)**.

### Principais Funcionalidades e Diferenciais

1. **Vitrine Inteligente com Score de Transparência (0–100%) e Selo de Destaque:**
   - **Corretores com CRECI válido e autorização formal:** iniciam com **65 pontos** e selo automático `DESTAQUE • CRECI-MT`, somando pontos por fotos (até 5 fotos × 3 pts = 15 pts), vídeo tour (+10 pts) e documento/matrícula do imóvel (+10 pts).
   - **Proprietários diretos:** iniciam com **20 pontos** e conquistam o selo `PROPRIETÁRIO VERIFICADO` ao atingir **80+ pontos** enviando fotos (até 5 × 5 pts = 25 pts), vídeo (+20 pts), documento do imóvel (+20 pts) e documento do proprietário (+15 pts).
   - **Privacidade rigorosa:** documentos probatórios (`doc_imovel`, `doc_proprietario`) ficam marcados com `privado_validacao = 1`; visitantes veem apenas os selos de verificação, enquanto o `url_arquivo` privado é exposto somente ao próprio anunciante dono do imóvel.

2. **Avaliação Dupla de Imóveis & Diretório/Perfil Social de Corretores:**
   - Os imóveis exibem separadamente a **média de usuários/moradores** e o **parecer técnico de corretores da região**, além do bloqueio de autoavaliação.
   - Os corretores possuem diretório próprio e página de perfil social (`#/corretor/:id`) com biografia, CRECI/UF, canais externos (WhatsApp, telefone, Instagram), portfólio de imóveis disponíveis, histórico de **imóveis locados/vendidos** e mural de recomendações com selo *Cliente Verificado* (quando houve conversa ou contrato entre as partes).

3. **Chat Exclusivo de Corretores vs. Contato Direto do Proprietário:**
   - Anúncios de **proprietários diretos** exibem o contato direto informado pelo anunciante e bloqueiam a abertura de chat intermediado pela plataforma (`HTTP 400`).
   - Anúncios de **corretores CRECI** liberam o chat em tempo real (com polling inteligente a cada 3 segundos) para negociação, envio de propostas e gestão de modelos de contrato personalizados com placeholders dinâmicos.

4. **Conformidade Jurídica Brasileira e Assinatura Digital Híbrida:**
   - **Lei nº 6.530/1978 (CRECI):** cadastro como corretor exige `creci_numero` e `creci_uf` (2 letras); anúncios de corretores exigem confirmação de autorização de intermediação (`autorizacao_anuncio`).
   - **Lei nº 8.245/1991 (Lei do Inquilinato):**
     - **Garantia Locatícia Única (art. 37, parágrafo único):** seleção exclusiva via radio buttons entre *Sem Garantia*, *Caução (até 3x aluguel)*, *Fiador*, *Seguro-Fiança* ou *Cessão Fiduciária*, bloqueando cumulação no frontend e no backend.
     - **Locação para Temporada (art. 48 e parágrafo único):** trava jurídica obrigando prazo em **dias** com máximo de **90 dias**, além de **inventário de mobília obrigatório** quando o imóvel for mobiliado.
   - **Código Civil (arts. 108, 1.245 e 1.417):** contratos de *Promessa de Compra e Venda* incluem aviso e cláusula legal obrigatória sobre a necessidade de Escritura Pública e registro no Cartório de Registro de Imóveis para imóveis acima de 30 salários mínimos.
   - **Assinatura Digital Híbrida (MP nº 2.200-2/2001, art. 10, § 2º):**
     - **Modalidade 1 — Canvas + Hash SHA-256:** texto congelado do contrato com hash criptográfico `SHA-256`, assinatura desenhada em `<canvas>` HTML5 (PNG base64), aceite jurídico expresso, registro de IP e data/hora.
     - **Modalidade 2 — Oficial Gov.br (`assinador.iti.br`):** geração de folha imprimível (`@media print`) para salvar em PDF, instrução e link direto ao assinador oficial gratuito do Governo Federal (`https://assinador.iti.br`), upload do PDF assinado via Multer e link de validação em `https://validar.iti.gov.br`.
     - Ao concluir as duas assinaturas (corretor e cliente), o contrato passa automaticamente para `assinado_concluido`, o status do imóvel muda para `locado` ou `vendido` e uma mensagem de sistema é registrada no chat com o hash SHA-256.

---

## 🛠️ Tecnologias Utilizadas

### Frontend (`frontend/`)
- **HTML5 semântico** (`<header>`, `<nav>`, `<main>`, `<footer>`, `<fieldset>`) com foco em acessibilidade (`<label for="...">`, `aria-label`, textos `alt`, contraste e `:focus-visible`).
- **CSS3 customizado** (`frontend/css/style.css`) com identidade visual editorial imobiliária (`#F7F4EE` areia, `#0F3D33` verde-esmeralda, `#C59B27` dourado) e folha de contrato imprimível via `@media print`.
- **Bootstrap 5.3.3 + Bootstrap Icons 1.11.3** (via CDN) para layout responsivo, modais, abas e alertas.
- **JavaScript ES6+ modularizado no navegador** (arrow functions, `fetch` com `async/await`, manipulação de DOM sem recarregamento de página, roteador SPA por hash `#/`, `<canvas>` HTML5 e `FormData`).

### Backend (`backend/`)
- **Node.js (ES Modules — `"type": "module"`)** e **Express 4**.
- **MySQL 8+** com **`mysql2/promise`** (pool de conexões e consultas 100% parametrizadas com `?`).
- **Autenticação:** **`jsonwebtoken` (JWT)** + **`bcrypt`** (hash seguro de senhas).
- **Upload de arquivos:** **`multer`** (imagens `.jpg/.jpeg/.png/.webp`, vídeos `.mp4/.webm` e `.pdf` até 20 MB em `backend/uploads/`).
- **Segurança e Infra:** `cors`, `dotenv`, `node:crypto` (SHA-256) e `nodemon` em desenvolvimento.
- **Testes automatizados:** `node:test` + `node:assert/strict` (`backend/tests/*.test.js`).

---

## 🔐 Autenticação Escolhida

- **Opção A — Autenticação própria com JWT (`jsonwebtoken`) + Hash `bcrypt` (Aula 10).**
- Fluxo implementado:
  - As senhas são armazenadas exclusivamente como hash `bcrypt` na coluna `usuarios.senha_hash`.
  - `POST /auth/login` e `POST /auth/register` devolvem `{ token, usuario }`.
  - As rotas protegidas exigem o cabeçalho `Authorization: Bearer <token>` validado pelo middleware `exigirLogin` em `backend/middlewares/auth.js`.
  - No frontend (`frontend/js/api.js`), respostas `401` limpam a sessão automaticamente, exibem alerta amigável na tela e abrem o modal de login.

### Contas Demo Pré-Cadastradas (`backend/banco.sql`)

Todas as contas de demonstração do script `backend/banco.sql` utilizam a senha **`123456`**:

| Papel | Nome | E-mail | Senha | Detalhes |
| :--- | :--- | :--- | :---: | :--- |
| `corretor` | Rafael Mendes | `corretor@chavecerta.com` | `123456` | CRECI `14820-MT` • Sinop - MT |
| `corretor` | Camila Duarte | `corretora.sorriso@chavecerta.com` | `123456` | CRECI `19310-MT` • Sorriso/Sinop - MT |
| `proprietario` | Marcos Vinícius Oliveira | `proprietario@chavecerta.com` | `123456` | Anunciante direto em Sinop - MT |
| `cliente` | Lucas Ferreira | `cliente@chavecerta.com` | `123456` | Possui conversa e proposta de contrato pendente |

---

## ⚙️ Como Configurar e Executar o Projeto

### 1. Pré-requisitos
- **Node.js 20+** (testado no Node.js v24.11.1)
- **MySQL 8.0+** em execução local na porta `3306`

### 2. Instalar dependências do Backend
```powershell
cd backend
npm install
```

### 3. Configurar as variáveis de ambiente (`.env`)
Crie o arquivo `backend/.env` a partir de `backend/.env.example`:
```powershell
Copy-Item .env.example .env
```
Edite `backend/.env` informando a senha do seu MySQL local (caso o `root` possua senha) e o segredo JWT:
```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=sua_senha_mysql_aqui
DB_NAME=chavecerta_db
JWT_SECRET=chavecerta_unemat_2026_segredo_dev
JWT_EXPIRES_IN=7d
```

### 4. Criar e popular o Banco de Dados MySQL (`chavecerta_db`)
Você pode criar as 9 tabelas e inserir os dados iniciais (4 usuários, 8 imóveis, mídias/documentos, avaliações, 6 modelos de contrato e 1 conversa com contrato pendente) de duas formas:

**Opção 1 — Pelo script Node do projeto (usa `backend/.env`):**
```powershell
cd backend
npm run db:init
```

**Opção 2 — Pelo cliente oficial do MySQL (`mysql.exe` / MySQL Workbench):**
```powershell
mysql -u root -p < backend/banco.sql
```

### 5. Subir o servidor Backend em modo desenvolvimento
```powershell
cd backend
npm run dev
```
*(Ou `npm start` para execução padrão sem nodemon.)*  
O servidor iniciará em `http://localhost:3000`, servindo também o frontend estático e a pasta `/uploads`.

### 6. Abrir o Frontend
- **Recomendado:** acesse diretamente **`http://localhost:3000`** no navegador.
- Também é compatível com **VS Code Live Server (`:5500`)** ou abertura direta de `frontend/index.html` (`file://`), pois `api.js` detecta automaticamente a porta e aponta para `http://localhost:3000` com CORS habilitado.

### 7. Executar os testes automatizados (sem necessidade de MySQL ativo)
```powershell
cd backend
npm test
```
*(Executa `node --test tests/*.test.js` cobrindo 43 testes unitários e de integração com mocks de `pool.query`.)*

---

## 📡 Lista Completa de Endpoints da API REST

Base URL padrão: `http://localhost:3000`

### Saúde da API
| Método e Rota | Autenticação | Função | Status Esperados |
| :--- | :---: | :--- | :--- |
| `GET /api/health` | Pública | Verifica disponibilidade da API | `200` |

### Autenticação (`/auth`)
| Método e Rota | Autenticação | Função | Status Esperados |
| :--- | :---: | :--- | :--- |
| `POST /auth/register` | Pública | Cadastra cliente, proprietário ou corretor (exige `creci_numero` e `creci_uf` para corretor) e devolve `{ token, usuario }` | `201`, `400`, `409` |
| `POST /auth/login` | Pública | Autentica por e-mail/senha (`bcrypt`) e devolve `{ token, usuario }` | `200`, `400`, `401` |
| `GET /auth/me` | 🔒 JWT | Retorna os dados atualizados do usuário autenticado | `200`, `401`, `404` |

### Imóveis, Mídias, Score e Avaliação Dupla (`/imoveis`)
| Método e Rota | Autenticação | Função | Status Esperados |
| :--- | :---: | :--- | :--- |
| `GET /imoveis/filtros-opcoes` | Pública | Lista regiões/cidades e bairros distintos para filtros | `200` |
| `GET /imoveis` | Pública | Lista imóveis com filtros (`?busca=`, `finalidade`, `tipo`, `zona`, `regiao`, `bairro`, `valor_min`, `valor_max`, `nota_imovel_min`, `nota_corretor_min`, `status_imovel`, `usuario_id`) e ordenação SQL segura (`ordem=score_desc\|preco_asc\|preco_desc\|nota_desc\|recentes\|asc\|desc`) | `200` |
| `GET /imoveis/:id` | Opcional | Detalhes do imóvel, mídias públicas, avaliações e resumo/documentos privados (`url_arquivo` privado visível só ao dono) | `200`, `404` |
| `POST /imoveis` | 🔒 JWT (`corretor` \| `proprietario`) | Cria imóvel vinculado a `req.usuario.id` com cálculo inicial de `score_visibilidade` e `destaque` | `201`, `400`, `401`, `403` |
| `PUT /imoveis/:id` | 🔒 JWT (Dono) | Atualiza imóvel do usuário autenticado e recalcula score | `200`, `400`, `401`, `403`, `404` |
| `DELETE /imoveis/:id` | 🔒 JWT (Dono) | Remove imóvel do usuário autenticado | `200`, `401`, `403`, `404` |
| `POST /imoveis/:id/midias` | 🔒 JWT (Dono) | Envia arquivo (`multipart/form-data` campo `arquivo`) ou URL (`foto`, `video`, `doc_imovel`, `doc_proprietario`) e recalcula score/destaque | `201`, `400`, `401`, `403`, `404` |
| `DELETE /imoveis/:id/midias/:midiaId` | 🔒 JWT (Dono) | Remove mídia/documento e recalcula score/destaque | `200`, `401`, `403`, `404` |
| `POST /imoveis/:id/avaliacoes` | 🔒 JWT (Não dono) | Registra ou atualiza avaliação (1–5 estrelas), diferenciando `usuario` e `corretor_regiao` e bloqueando autoavaliação | `201`, `400`, `401`, `404` |

### Diretório e Perfil Social de Corretores (`/corretores`)
| Método e Rota | Autenticação | Função | Status Esperados |
| :--- | :---: | :--- | :--- |
| `GET /corretores` | Pública | Lista corretores com filtros (`?busca=`, `regiao`, `nota_min`, `ordem=nota_desc\|imoveis_desc\|nome_asc`) | `200` |
| `GET /corretores/:id` | Pública | Perfil social completo do corretor, estatísticas, imóveis disponíveis, histórico de locados/vendidos e mural de avaliações | `200`, `404` |
| `PUT /corretores/perfil` | 🔒 JWT | Atualiza nome, bio, região, bairros, foto e contatos do usuário autenticado | `200`, `400`, `401`, `404` |
| `POST /corretores/:id/avaliacoes` | 🔒 JWT (Não próprio) | Publica ou atualiza recomendação (1–5 estrelas + comentário obrigatório) marcando `verificado_negocio` se houver conversa/contrato | `201`, `400`, `401`, `404` |

### Chat Exclusivo com Corretores (`/conversas`)
| Método e Rota | Autenticação | Função | Status Esperados |
| :--- | :---: | :--- | :--- |
| `GET /conversas` | 🔒 JWT | Lista conversas do usuário logado com última mensagem e contagem de não lidas | `200`, `401` |
| `POST /conversas` | 🔒 JWT | Inicia ou reaproveita conversa sobre imóvel de corretor (bloqueia imóvel de proprietário direto e chat consigo mesmo) | `200`, `201`, `400`, `401`, `404` |
| `GET /conversas/:id/mensagens` | 🔒 JWT (Participante) | Lista histórico da conversa (incluindo resumo de `proposta_contrato`) e marca mensagens recebidas como lidas | `200`, `400`, `401`, `403`, `404` |
| `POST /conversas/:id/mensagens` | 🔒 JWT (Participante) | Envia nova mensagem de texto na conversa | `201`, `400`, `401`, `403`, `404` |

### Modelos, Contratos e Assinatura Digital Híbrida (`/contratos`)
| Método e Rota | Autenticação | Função | Status Esperados |
| :--- | :---: | :--- | :--- |
| `GET /contratos/modelos` | 🔒 JWT | Lista modelos oficiais do sistema e modelos personalizados do corretor | `200`, `401` |
| `POST /contratos/modelos` | 🔒 JWT (`corretor`) | Cria modelo personalizado com placeholders dinâmicos | `201`, `400`, `401`, `403` |
| `DELETE /contratos/modelos/:id` | 🔒 JWT (`corretor` dono) | Exclui modelo personalizado (bloqueia exclusão de modelos oficiais ou de terceiros) | `200`, `400`, `401`, `403`, `404` |
| `POST /contratos` | 🔒 JWT (`corretor` da conversa) | Gera proposta de contrato congelada com `hash_sha256` aplicando travas jurídicas (Lei 8.245/91 arts. 37 e 48; CC arts. 108/1.245) | `201`, `400`, `401`, `403`, `404` |
| `GET /contratos/:id` | 🔒 JWT (Corretor/Cliente) | Retorna o contrato completo somente para as partes signatárias | `200`, `400`, `401`, `403`, `404` |
| `POST /contratos/:id/assinar` | 🔒 JWT (Corretor/Cliente) | Registra assinatura via `canvas` (PNG base64 + aceite jurídico) ou `govbr_iti` (upload `.pdf` via Multer). Ao completar 2 assinaturas, conclui contrato e atualiza imóvel para `locado`/`vendido` | `200`, `400`, `401`, `403`, `404` |

---

## 📁 Estrutura do Repositório

```text
Avaliação_n2.n3/
├── README.md
├── .gitignore
├── backend/
│   ├── package.json
│   ├── server.js
│   ├── .env.example
│   ├── banco.sql
│   ├── db/
│   │   ├── mysql.js
│   │   └── initDb.js
│   ├── middlewares/
│   │   ├── auth.js
│   │   └── upload.js
│   ├── utils/
│   │   └── scoreVisibilidade.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── imoveisController.js
│   │   ├── corretoresController.js
│   │   ├── chatController.js
│   │   └── contratosController.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── imoveisRoutes.js
│   │   ├── corretoresRoutes.js
│   │   ├── chatRoutes.js
│   │   └── contratosRoutes.js
│   ├── tests/
│   │   ├── authAndScore.test.js
│   │   ├── marketplaceSocial.test.js
│   │   └── chatContratos.test.js
│   └── uploads/
│       └── .gitkeep
├── frontend/
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── api.js
│       ├── authView.js
│       ├── imoveisView.js
│       ├── corretoresView.js
│       ├── chatContratosView.js
│       └── main.js
├── docs/
│   └── superpowers/
│       ├── specs/2026-12-05-chavecerta-design.md
│       └── plans/2026-12-05-chavecerta-plan.md
└── repo-brain/
    ├── INDEX.md
    └── fullstack_chavecerta_marketplace_inicial.md
```
