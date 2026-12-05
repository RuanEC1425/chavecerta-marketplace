# 🧠 Índice Mestre — `repo-brain` (`ChaveCerta`)

> **Fonte única de verdade** de arquitetura, decisões técnicas, contratos de dados e histórico de entregas deste projeto.

---

## 🧩 1. Visão Geral do Projeto

- **Projeto:** `ChaveCerta — Marketplace Imobiliário, Perfil Social de Corretores e Contratos Digitais`
- **Objetivo:** Plataforma full-stack para locação, venda e arrendamento de imóveis (Sinop, Sorriso e Norte de MT) com Score de Transparência, avaliação dupla, diretório social de corretores CRECI, chat exclusivo para corretores e assinatura digital híbrida (Canvas SHA-256 + Gov.br ITI).
- **Stack / Módulos:**
  - `backend/`: Node.js (ESM), Express 4, `mysql2/promise` (9 tabelas em `chavecerta_db`), JWT + `bcrypt`, `multer` (uploads até 20 MB), `node:test`.
  - `frontend/`: HTML5 semântico, CSS3 editorial, Bootstrap 5.3.3 + Bootstrap Icons (CDN), JS modular sem bundler (`window.ChaveCerta`) compatível com `:3000`, `:5500` e `file://`.
  - `docs/` e `README.md`: Especificação, plano, guia de execução UNEMAT e catálogo completo da API REST.
- **Design System / Invariantes:**
  - Paleta Editorial Imobiliária: Areia `#F7F4EE`, Superfície `#FFFFFF`, Verde-Esmeralda `#0F3D33` (`#165447` hover), Dourado CRECI `#C59B27`, Texto `#1C2522`, Muted `#5C6964`; tipografia `Fraunces` + `Plus Jakarta Sans`.
  - Invariantes de segurança e direito brasileiro: SQL 100% parametrizado com `?`, `ORDER BY` via whitelist fechada, `return` explícito em `401/403`, sigilo de `url_arquivo` para `privado_validacao = 1`, Lei 6.530/78 (CRECI + autorização), Lei 8.245/91 arts. 37 (garantia única) e 48 (temporada <= 90 dias + inventário se mobiliado), Código Civil arts. 108/1.245/1.417 e MP 2.200-2/2001.

---

## 📚 2. Catálogo Cronológico de Documentos (`.md`)

| # | Data | Documento | Escopo | Resumo Objetivo |
| :---: | :---: | :--- | :---: | :--- |
| `01` | `05/12/2026` | [`fullstack_chavecerta_marketplace_inicial.md`](./fullstack_chavecerta_marketplace_inicial.md) | `Full-Stack` | Implementação completa do sistema ChaveCerta (MySQL 9 tabelas, API REST JWT/Multer, SPA Bootstrap/DOM, travas jurídicas, assinatura híbrida, testes automatizados e auditoria final). |
