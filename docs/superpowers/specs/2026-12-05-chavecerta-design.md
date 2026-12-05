# Especificação de Arquitetura — ChaveCerta

**Data:** 05/12/2026  
**Disciplina:** Desenvolvimento Web (FACET-SNP-307) — UNEMAT Campus Sinop  
**Escopo Regional:** Sinop, Sorriso e Norte de Mato Grosso (zonas urbana e rural)  

---

## 1. Visão Geral do Sistema

O **ChaveCerta** é uma plataforma web full-stack voltada ao mercado imobiliário regional do Norte de Mato Grosso (Sinop, Sorriso e áreas rurais adjacentes como a Gleba Mercedes). O sistema unifica:

1. **Marketplace de Locação e Venda:** publicação e busca filtrada de casas, apartamentos, kitnets, quartos universitários (entorno da UNEMAT), salas comerciais e chácaras/sítios rurais.
2. **Score de Confiança e Visibilidade:** ranqueamento transparente de anúncios que valoriza imóveis intermediados por corretores credenciados (CRECI ativo e autorização formal) e premia proprietários diretos que comprovam documentação sem expor arquivos sensíveis ao público.
3. **Perfil Social de Corretores:** diretório público de profissionais com histórico de imóveis negociados (`locado`/`vendido`), métricas de avaliação e recomendações verificadas.
4. **Chat Exclusivo de Negociação + Contratos Digitais:** canal interno exclusivo para imóveis anunciados por corretores, permitindo geração de minutas jurídicas parametrizadas e assinatura digital híbrida.

---

## 2. Stack Tecnológica e Estrutura de Camadas

- **Backend:** Node.js (ES Modules), Express 4, `mysql2/promise` (pool de conexões), `dotenv`, `cors`, `bcrypt`, `jsonwebtoken`, `multer` e `nodemon`.
- **Banco de Dados:** MySQL 8+ (`chavecerta_db`, charset `utf8mb4_unicode_ci`) com 9 tabelas relacionais e chaves estrangeiras.
- **Frontend:** HTML5 semântico, CSS3 editorial (`#F7F4EE`, `#0F3D33`, `#C59B27`), Bootstrap 5.3.3 + Bootstrap Icons via CDN e JavaScript Vanilla modularizado em `window.ChaveCerta` (compatível com servidor Express, Live Server e abertura direta).
- **Segurança:**
  - Autenticação via **JWT** (`Authorization: Bearer <token>`) + senhas armazenadas exclusivamente com hash **bcrypt** (`saltRounds = 10`).
  - Todas as consultas SQL parametrizadas com marcadores `?` do `mysql2/promise` e ordenações protegidas por whitelist fechada.
  - Segredos isolados em `backend/.env` e protegidos por `.gitignore`.

---

## 3. Modelo de Dados (MySQL — 9 Tabelas)

1. **`usuarios`**: credenciais, papel (`corretor`, `proprietario`, `cliente`), registro `creci_numero`/`creci_uf`, região/bairros de atuação, bio, avatar e contatos sociais.
2. **`imoveis`**: ficha completa do imóvel, `finalidade` (`locacao`, `venda`, `ambos`), `tipo`, `zona` (`urbano`, `rural`), valores, autorização de anúncio, `status_imovel` (`disponivel`, `locado`, `vendido`), `score_visibilidade` e `destaque`.
3. **`imovel_midias_docs`**: fotos, vídeos e documentos de validação (`doc_imovel`, `doc_proprietario`), com flag `privado_validacao` para ocultar URLs sensíveis de visitantes não proprietários.
4. **`avaliacoes_imoveis`**: avaliação dupla separando percepção de usuários (`usuario`) e parecer técnico de corretores da região (`corretor_regiao`), com unicidade `(imovel_id, autor_id)`.
5. **`avaliacoes_corretores`**: mural social de recomendações com snapshot do papel do autor e selo `verificado_negocio` quando há negociação prévia registrada.
6. **`modelos_contrato`**: templates oficiais do sistema (`corretor_id IS NULL`) e modelos personalizados de corretores com placeholders (`{{CLIENTE_NOME}}`, `{{VALOR}}`, `{{PRAZO}}`, `{{GARANTIA}}`, etc.).
7. **`conversas`**: vínculo único `(imovel_id, corretor_id, cliente_id)` restrito a imóveis de corretores.
8. **`contratos`**: minuta congelada (`texto_congelado`), `hash_sha256` (64 chars), parâmetros jurídicos, dados/IP/timestamp das duas assinaturas (`pendente`, `canvas`, `govbr_iti`) e status (`aguardando_assinaturas`, `assinado_concluido`, `cancelado`).
9. **`mensagens`**: histórico do chat com tipos `texto`, `proposta_contrato` (vinculada a `contrato_id`) e `sistema`.

---

## 4. Regras de Negócio e Conformidade Jurídica Brasileira

### 4.1 Lei nº 6.530/1978 (Exercício da Profissão de Corretor de Imóveis)
- O cadastro como `corretor` exige obrigatoriamente `creci_numero` e `creci_uf` (2 letras).
- Anúncios publicados por corretores exigem confirmação de `autorizacao_anuncio`.
- O chat interno e a emissão de contratos são habilitados apenas em imóveis com intermediação de corretor credenciado; imóveis de proprietário direto exibem apenas o contato direto do dono.

### 4.2 Algoritmo de Score de Visibilidade (`backend/utils/scoreVisibilidade.js`)
- **Corretor com CRECI válido e autorização:** base `65` + `min(fotos, 5) * 3` + vídeo (`+10`) + documento do imóvel (`+10`), com `destaque = 1`.
- **Proprietário direto:** base `20` + `min(fotos, 5) * 5` + vídeo (`+20`) + documento do imóvel (`+20`) + documento do proprietário (`+15`), conquistando `destaque = 1` ao atingir `score >= 80`.

### 4.3 Lei nº 8.245/1991 (Lei do Inquilinato)
- **Proibição de cumulação de garantias (art. 37, parágrafo único):** nos contratos de locação, `garantia_locaticia` aceita exatamente um valor único entre `nenhuma`, `caucao_3x`, `fiador`, `seguro_fianca` ou `cessao_fiduciaria`.
- **Locação por temporada (art. 48 e parágrafo único):** exige `unidade_prazo = 'dias'` e `prazo_meses_ou_dias <= 90`. Quando o imóvel é mobiliado, exige preenchimento obrigatório de `inventario_mobilia`.

### 4.4 Código Civil Brasileiro (Arts. 108, 1.245 e 1.417) e Estatuto da Terra
- Contratos do tipo `promessa_compra_venda` (ou fechamento `venda`) incluem cláusula legal informativa destacando que a transferência definitiva de imóvel acima de 30 salários mínimos exige **Escritura Pública** em Tabelionato de Notas (art. 108) e **Registro** na matrícula do Cartório de Registro de Imóveis (art. 1.245).
- Imóveis rurais contam com modelo específico de Arrendamento Rural (Lei nº 4.504/1964).

### 4.5 Assinatura Digital Híbrida (MP nº 2.200-2/2001)
1. **Modalidade Plataforma (Canvas + Hash SHA-256):** desenho manuscrito em `<canvas>`, registro de IP/data-hora, aceite jurídico expresso (MP nº 2.200-2/2001, art. 10, § 2º) e integridade verificada pelo `hash_sha256` do texto congelado.
2. **Modalidade Oficial Gov.br (`assinador.iti.br`):** geração de folha imprimível do contrato para assinatura ICP-Brasil / Gov.br Prata/Ouro gratuita no portal `assinador.iti.br`, seguida de upload do PDF assinado (`.pdf`, até 20MB via Multer) e referência pública de verificação no `validar.iti.gov.br`.
3. **Conclusão automática:** quando corretor e cliente concluem suas assinaturas, `status_contrato` passa para `assinado_concluido`, o imóvel muda automaticamente para `locado` ou `vendido` e uma mensagem de sistema é registrada na conversa.
