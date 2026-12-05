# 🏠 Entrega Inicial Full-Stack — Marketplace ChaveCerta (`fullstack`)

Implementação integral da aplicação full-stack **ChaveCerta** (Backend Node.js/Express/MySQL + Frontend SPA Bootstrap/DOM) para atender aos requisitos do edital da disciplina de Desenvolvimento Web (UNEMAT Campus Sinop) e entregar um marketplace imobiliário regional com conformidade jurídica brasileira e assinatura digital híbrida.

---

## 📂 1. Arquivos Criados ou Modificados

- `.gitignore`: proteção contra versionamento de `node_modules/`, `.env`, `.env.*` (preservando `.env.example`), `key.json`, `*.pem`, `*.key`, uploads locais (`!backend/uploads/.gitkeep`) e `.superpowers/`.
- `README.md`: documentação oficial da entrega com integrante, descrição, stack, autenticação escolhida (Opção A — JWT + bcrypt), contas demo, passo a passo de banco/execução e lista completa de endpoints REST.
- `docs/superpowers/specs/2026-12-05-chavecerta-design.md` e `docs/superpowers/plans/2026-12-05-chavecerta-plan.md`: especificação arquitetural e plano de execução do projeto.
- `backend/package.json`, `backend/.env.example`, `backend/.env` e `backend/uploads/.gitkeep`: configuração ES Modules (`"type": "module"`), scripts `start`, `dev`, `db:init`, `test` e dependências (`express`, `cors`, `dotenv`, `mysql2`, `bcrypt`, `jsonwebtoken`, `multer`, `nodemon`).
- `backend/banco.sql`, `backend/db/mysql.js` e `backend/db/initDb.js`: modelagem relacional MySQL com 9 tabelas (`usuarios`, `imoveis`, `imovel_midias_docs`, `avaliacoes_imoveis`, `avaliacoes_corretores`, `modelos_contrato`, `conversas`, `contratos`, `mensagens`), seeds com hashes `bcrypt` reais e inicializador automático via `multipleStatements: true`.
- `backend/utils/scoreVisibilidade.js`: algoritmo de cálculo de `score_visibilidade` (0–100) e selo `destaque` para corretores CRECI e proprietários diretos.
- `backend/middlewares/auth.js` e `backend/middlewares/upload.js`: middlewares `exigirLogin`, `loginOpcional`, `exigirPapel` e configuração do Multer para imagens, vídeos e PDFs até 20 MB.
- `backend/controllers/authController.js` e `backend/routes/authRoutes.js`: endpoints `/auth/register`, `/auth/login` e `/auth/me`.
- `backend/controllers/imoveisController.js` e `backend/routes/imoveisRoutes.js`: CRUD de imóveis, filtros combinados, whitelist de `ORDER BY`, upload/remoção de mídias com recálculo de score, proteção de documentos privados e avaliação dupla.
- `backend/controllers/corretoresController.js` e `backend/routes/corretoresRoutes.js`: diretório de corretores, perfil social completo com histórico de negócios fechados, edição de perfil e mural de recomendações.
- `backend/controllers/chatController.js` e `backend/routes/chatRoutes.js`: conversas exclusivas entre clientes e corretores, bloqueio de chat em anúncios de proprietário direto e resumo embutido de propostas de contrato.
- `backend/controllers/contratosController.js` e `backend/routes/contratosRoutes.js`: CRUD de modelos personalizados, emissão de contratos com travas jurídicas, hash `SHA-256`, assinatura via Canvas ou PDF Gov.br e conclusão automática do contrato e do status do imóvel.
- `backend/server.js`: ponto de entrada enxuto registrando CORS, JSON, arquivos estáticos (`/uploads` e `../frontend`), rotas da API e tratamento global de erros.
- `backend/tests/authAndScore.test.js`, `backend/tests/marketplaceSocial.test.js` e `backend/tests/chatContratos.test.js`: 43 testes automatizados com `node:test` e mocks de `pool.query`.
- `frontend/index.html` e `frontend/css/style.css`: shell semântico responsivo, paleta editorial, modais Bootstrap acessíveis e estilos `@media print` para emissão de PDF para assinatura Gov.br.
- `frontend/js/api.js`, `frontend/js/authView.js`, `frontend/js/imoveisView.js`, `frontend/js/corretoresView.js`, `frontend/js/chatContratosView.js` e `frontend/js/main.js`: cliente HTTP com detecção tripla de origem e tratamento de `401`, autenticação com contas demo rápidas, vitrine com filtros, detalhe com avaliação dupla, painel CRUD + score ao vivo, diretório/perfil social de corretores, chat com polling de 3s e modal de assinatura digital híbrida.

---

## 🚀 2. Detalhamento das Funcionalidades e Regras de Negócio

### 2.1. Autenticação, Papéis e Score de Transparência
- **Papéis suportados:** `corretor` (exige `creci_numero` e `creci_uf` pela Lei nº 6.530/78), `proprietario` e `cliente`.
- **Score de Visibilidade:** calculado no servidor em `scoreVisibilidade.js` na criação do imóvel e recalculado automaticamente a cada `PUT`, `POST /:id/midias` ou `DELETE /:id/midias/:midiaId`.
- **Sigilo de documentos privados:** `GET /imoveis/:id` oculta `url_arquivo` de registros `privado_validacao = 1` para visitantes e terceiros, retornando apenas os booleanos `tem_doc_imovel` e `tem_doc_proprietario`.

### 2.2. Vitrine, Avaliação Dupla e Perfil Social de Corretores
- `GET /imoveis` aplica filtros parametrizados (`WHERE ... LIKE ?`, faixa de preço, `HAVING` para `nota_imovel_min` e `nota_corretor_min`) e ordenação via mapa fechado `ORDENS_IMOVEIS`.
- `POST /imoveis/:id/avaliacoes` separa avaliações entre `usuario` e `corretor_regiao` e bloqueia autoavaliação (`400`).
- `GET /corretores/:id` separa `imoveis_disponiveis` e `imoveis_negociados` (`locado`/`vendido`) e exibe mural de recomendações com flag `verificado_negocio`.

### 2.3. Chat Exclusivo, Travas Jurídicas e Assinatura Híbrida
- `POST /conversas` bloqueia chat para imóveis de `proprietario` direto (`400`) e impede autochat.
- `POST /contratos` aplica travas da Lei nº 8.245/91 (temporada em `dias` <= 90 e inventário obrigatório se `mobiliado === 1`, art. 48; garantia locatícia única sem cumulação, art. 37, parágrafo único), injeta cláusula obrigatória do Código Civil arts. 108 e 1.245 em vendas, congela o texto e gera `hash_sha256`.
- `POST /contratos/:id/assinar` aceita assinatura desenhada em `<canvas>` (`data:image/png;base64,...` + `aceite_juridico: true`) ou upload de PDF assinado pelo Gov.br (`assinador.iti.br`). Quando corretor e cliente assinam, o contrato muda para `assinado_concluido`, o imóvel muda para `locado` ou `vendido` e uma mensagem `'sistema'` é publicada na conversa.

---

## 🔄 3. Impacto na Arquitetura e Integrações

- **Contrato Frontend ↔ Backend (`window.ChaveCerta.api`):** durante a auditoria, identificou-se que `frontend/js/api.js` define `Content-Type: application/json` apenas quando `body` é um objeto JS (não string). `frontend/js/chatContratosView.js` foi corrigido para enviar objetos diretamente em `body` nos 5 endpoints `POST` de conversas/contratos/assinatura e para silenciar erros de polling em segundo plano (`{ silencioso: true }`).
- **Compatibilidade de hospedagem:** os scripts no `frontend/index.html` usam `defer` (sem `type="module"`) e `API_BASE` em `api.js` alterna entre `''` (na porta `3000`) e `'http://localhost:3000'` (no Live Server `:5500` ou `file://`).

---

## ✅ 4. Verificação Executada

Todos os comandos abaixo foram executados após a última edição no código e na documentação:

1. **Verificação sintática JavaScript (`node --check`):**
   - Comando: verificação em todos os 25 arquivos `.js` de `backend/` (exceto `node_modules`) e `frontend/js/`.
   - Resultado observado: `SYNTAX_OK_COUNT: 25` (exit code `0`).
2. **Suíte de testes automatizados (`node --test backend/tests/*.test.js`):**
   - Resultado observado: **43 testes executados em 7 suítes, 43 aprovados, 0 falhas, 0 ignorados** (`authAndScore.test.js`: 15/15, `chatContratos.test.js`: 15/15, `marketplaceSocial.test.js`: 13/13) utilizando mocks de `pool.query`.
3. **Subida real do servidor Express e requisições HTTP (`backend/server.js`):**
   - Teste direto no servidor em execução na porta `3000`: `GET /api/health` -> `200`, `GET /` (frontend) -> `200`, `POST /imoveis` sem token -> `401`, `POST /auth/login` com corpo vazio -> `400`.
   - Teste ponta a ponta em processo com `backend/server.js` e `pool.query` simulado: `GET /imoveis` (`200`), `POST /imoveis` sem token (`401`), `POST /auth/login` (`200`), `POST /imoveis` (`201`), `PUT /imoveis/:id` (`200`), upload Multer `POST /imoveis/:id/midias` (`201`) e `DELETE /imoveis/:id` (`200`).
4. **Inicialização do MySQL local (`node backend/db/initDb.js`):**
   - Resultado observado: servidor MySQL local respondeu na porta `3306` com `Access denied for user 'root'@'localhost' (using password: NO)` (a instância local exige preenchimento de `DB_PASSWORD` no `backend/.env` pelo usuário para executar `banco.sql`).
5. **Auditoria estática de segurança e acessibilidade:**
   - `.gitignore` protege `.env`, `.env.*`, `node_modules/`, `backend/node_modules/`, `key.json`, `*.pem`, `*.key` e `backend/uploads/*`.
   - Nenhum uso de `var` nos scripts de `frontend/js/`, todos os campos de formulário possuem `<label for="...">` e todas as consultas SQL no backend utilizam marcadores `?` com whitelist fechada para `ORDER BY`.
