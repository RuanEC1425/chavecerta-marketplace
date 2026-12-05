# Plano de Implementação — ChaveCerta

**Data:** 05/12/2026  
**Base:** Especificação `docs/superpowers/specs/2026-12-05-chavecerta-design.md`  

---

## Fase 1 — Infraestrutura, Banco de Dados e Autenticação (`@infra-auth-db`)
1. Configurar `.gitignore` na raiz protegendo `node_modules/`, `backend/node_modules/`, `.env`, `.env.*` (mantendo `.env.example`), `key.json`, `*.pem`, `*.key`, `backend/uploads/*` (mantendo `.gitkeep`) e `.superpowers/`.
2. Criar `backend/package.json` com `"type": "module"`, scripts `start`, `dev`, `db:init` e `test`, instalando `express`, `cors`, `dotenv`, `mysql2`, `bcrypt`, `jsonwebtoken`, `multer` e `nodemon`.
3. Criar `backend/.env.example` e `backend/.env` para ambiente local.
4. Implementar `backend/db/mysql.js` (pool `mysql2/promise`) e `backend/db/initDb.js` (executor de `banco.sql` com `multipleStatements: true`).
5. Modelar e popular `backend/banco.sql` com as 9 tabelas, hashes `bcrypt` reais para contas demo (senha `123456`), 8 imóveis em Sinop/Sorriso/Zona Rural, mídias/docs, avaliações, 5 modelos oficiais + 1 personalizado e 1 conversa com contrato pendente.
6. Implementar `backend/utils/scoreVisibilidade.js`, `backend/middlewares/auth.js` (`exigirLogin`, `loginOpcional`, `exigirPapel`) e `backend/middlewares/upload.js` (Multer até 20MB para imagens, vídeos e PDFs).
7. Implementar `backend/controllers/authController.js`, `backend/routes/authRoutes.js` e `backend/server.js`.
8. Validar com `node --test tests/authAndScore.test.js` e testar inicialização do MySQL local.

## Fase 2 — API de Marketplace e Perfil Social (`@api-marketplace`)
1. Implementar `backend/controllers/imoveisController.js` e `backend/routes/imoveisRoutes.js` (`/imoveis`, filtros combinados, whitelist `ORDER BY`, privacidade de `privado_validacao = 1`, CRUD com posse, upload/remoção de mídias com recálculo de score, avaliação dupla).
2. Implementar `backend/controllers/corretoresController.js` e `backend/routes/corretoresRoutes.js` (`/corretores`, perfil social, histórico de imóveis fechados, edição de perfil e avaliação de corretores).
3. Cobrir regras e segurança SQL em `backend/tests/marketplaceSocial.test.js`.

## Fase 3 — API de Chat Exclusivo e Contratos Digitais (`@api-negociacao`)
1. Implementar `backend/controllers/chatController.js` e `backend/routes/chatRoutes.js` (bloqueio de chat em imóvel de proprietário direto, marcação de leitura, mensagens de texto e propostas).
2. Implementar `backend/controllers/contratosController.js` e `backend/routes/contratosRoutes.js` (modelos oficiais/personalizados, travas da Lei 8.245/91 e CC arts. 108/1.245, congelamento com SHA-256, assinatura híbrida Canvas + PDF Gov.br e conclusão automática do imóvel).
3. Cobrir travas jurídicas e assinaturas em `backend/tests/chatContratos.test.js`.

## Fase 4 — Frontend Editorial, Vitrine, Social e Negociação (`@ui-vitrine-social` & `@ui-chat-contratos`)
1. Estruturar `frontend/index.html` e `frontend/css/style.css` com HTML5 semântico, acessibilidade (F7) e paleta editorial.
2. Implementar `frontend/js/api.js` (cliente HTTP com tratamento automático de 401/400/403/404/500), `authView.js`, `imoveisView.js`, `corretoresView.js` e `main.js`.
3. Implementar `frontend/js/chatContratosView.js` com chat polling, gerador de contrato com garantia única, assinatura em `<canvas>` e fluxo de impressão/upload Gov.br ITI.

## Fase 5 — Auditoria Final e Documentação (`@verifier-docs`)
1. Verificar sintaxe `node --check` em todos os arquivos `.js`, rodar `node --test backend/tests/*.test.js` e validar servidor/endpoints.
2. Auditar `.gitignore` e critérios F1–F7 / B1–B6 do edital UNEMAT.
3. Redigir `README.md` na raiz e atualizar `repo-brain/INDEX.md` + `repo-brain/fullstack_chavecerta_marketplace_inicial.md`.
