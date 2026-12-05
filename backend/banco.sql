-- ============================================================================
-- ChaveCerta — Marketplace Imobiliário, Perfil Social de Corretores e
-- Contratos Digitais (Sinop e Norte de Mato Grosso)
-- Banco de Dados MySQL 8+ (utf8mb4)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS chavecerta_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE chavecerta_db;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS mensagens;
DROP TABLE IF EXISTS contratos;
DROP TABLE IF EXISTS conversas;
DROP TABLE IF EXISTS modelos_contrato;
DROP TABLE IF EXISTS avaliacoes_corretores;
DROP TABLE IF EXISTS avaliacoes_imoveis;
DROP TABLE IF EXISTS imovel_midias_docs;
DROP TABLE IF EXISTS imoveis;
DROP TABLE IF EXISTS usuarios;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. Usuários (Corretores CRECI, Proprietários Diretos e Clientes)
CREATE TABLE usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(150) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  papel ENUM('corretor', 'proprietario', 'cliente') NOT NULL DEFAULT 'cliente',
  creci_numero VARCHAR(30) NULL,
  creci_uf CHAR(2) NULL,
  regiao_atuacao VARCHAR(150) NULL,
  bairros_atuacao VARCHAR(255) NULL,
  bio TEXT NULL,
  foto_url VARCHAR(500) NULL,
  telefone_contato VARCHAR(40) NULL,
  whatsapp VARCHAR(40) NULL,
  instagram VARCHAR(120) NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Imóveis (Locação, Venda e Zona Urbana/Rural)
CREATE TABLE imoveis (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  titulo VARCHAR(200) NOT NULL,
  descricao TEXT NOT NULL,
  finalidade ENUM('locacao', 'venda', 'ambos') NOT NULL,
  tipo ENUM('casa', 'apartamento', 'kitnet', 'quarto', 'comercial', 'chacara_sitio') NOT NULL,
  zona ENUM('urbano', 'rural') NOT NULL DEFAULT 'urbano',
  valor_locacao DECIMAL(12,2) NULL,
  valor_venda DECIMAL(12,2) NULL,
  regiao_cidade VARCHAR(120) NOT NULL,
  bairro VARCHAR(120) NOT NULL,
  endereco_resumido VARCHAR(255) NULL,
  quartos INT NOT NULL DEFAULT 0,
  banheiros INT NOT NULL DEFAULT 0,
  area_m2 DECIMAL(10,2) NULL,
  mobiliado TINYINT(1) NOT NULL DEFAULT 0,
  contato_proprietario VARCHAR(255) NULL,
  autorizacao_anuncio TINYINT(1) NOT NULL DEFAULT 0,
  status_imovel ENUM('disponivel', 'locado', 'vendido') NOT NULL DEFAULT 'disponivel',
  score_visibilidade INT NOT NULL DEFAULT 0,
  destaque TINYINT(1) NOT NULL DEFAULT 0,
  capa_url VARCHAR(500) NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_imoveis_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Mídias públicas e Documentos privados de validação
CREATE TABLE imovel_midias_docs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  imovel_id INT NOT NULL,
  categoria ENUM('foto', 'video', 'doc_imovel', 'doc_proprietario') NOT NULL,
  url_arquivo VARCHAR(500) NOT NULL,
  titulo_arquivo VARCHAR(200) NULL,
  privado_validacao TINYINT(1) NOT NULL DEFAULT 0,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_midias_imovel FOREIGN KEY (imovel_id)
    REFERENCES imoveis(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Avaliações Duplas de Imóveis (Usuários vs. Corretores da Região)
CREATE TABLE avaliacoes_imoveis (
  id INT AUTO_INCREMENT PRIMARY KEY,
  imovel_id INT NOT NULL,
  autor_id INT NOT NULL,
  tipo_avaliador ENUM('usuario', 'corretor_regiao') NOT NULL DEFAULT 'usuario',
  nota TINYINT NOT NULL,
  comentario TEXT NULL,
  verificado_negocio TINYINT(1) NOT NULL DEFAULT 0,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_nota_imovel CHECK (nota BETWEEN 1 AND 5),
  CONSTRAINT uq_avaliacao_imovel_autor UNIQUE (imovel_id, autor_id),
  CONSTRAINT fk_av_imovel FOREIGN KEY (imovel_id)
    REFERENCES imoveis(id) ON DELETE CASCADE,
  CONSTRAINT fk_av_imovel_autor FOREIGN KEY (autor_id)
    REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Avaliações Sociais de Corretores
CREATE TABLE avaliacoes_corretores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  corretor_id INT NOT NULL,
  autor_id INT NOT NULL,
  papel_autor_snapshot ENUM('cliente', 'corretor', 'proprietario') NOT NULL,
  verificado_negocio TINYINT(1) NOT NULL DEFAULT 0,
  nota TINYINT NOT NULL,
  comentario TEXT NOT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_nota_corretor CHECK (nota BETWEEN 1 AND 5),
  CONSTRAINT uq_avaliacao_corretor_autor UNIQUE (corretor_id, autor_id),
  CONSTRAINT fk_av_corretor FOREIGN KEY (corretor_id)
    REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_av_corretor_autor FOREIGN KEY (autor_id)
    REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Modelos de Contrato (Oficiais do Sistema + Personalizados do Corretor)
CREATE TABLE modelos_contrato (
  id INT AUTO_INCREMENT PRIMARY KEY,
  corretor_id INT NULL,
  titulo VARCHAR(200) NOT NULL,
  tipo_contrato ENUM(
    'locacao_residencial',
    'locacao_temporada',
    'locacao_comercial',
    'arrendamento_rural',
    'promessa_compra_venda'
  ) NOT NULL,
  corpo_template LONGTEXT NOT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_modelos_corretor FOREIGN KEY (corretor_id)
    REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Conversas Exclusivas com Corretores
CREATE TABLE conversas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  imovel_id INT NOT NULL,
  corretor_id INT NOT NULL,
  cliente_id INT NOT NULL,
  atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_conversa_unica UNIQUE (imovel_id, corretor_id, cliente_id),
  CONSTRAINT fk_conversa_imovel FOREIGN KEY (imovel_id)
    REFERENCES imoveis(id) ON DELETE CASCADE,
  CONSTRAINT fk_conversa_corretor FOREIGN KEY (corretor_id)
    REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_conversa_cliente FOREIGN KEY (cliente_id)
    REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Contratos Digitais (Canvas SHA-256 + Gov.br Assinador ITI)
CREATE TABLE contratos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  conversa_id INT NOT NULL,
  imovel_id INT NOT NULL,
  corretor_id INT NOT NULL,
  cliente_id INT NOT NULL,
  tipo_contrato ENUM(
    'locacao_residencial',
    'locacao_temporada',
    'locacao_comercial',
    'arrendamento_rural',
    'promessa_compra_venda'
  ) NOT NULL,
  finalidade_fechamento ENUM('locacao', 'venda') NOT NULL,
  valor_final DECIMAL(12,2) NOT NULL,
  prazo_meses_ou_dias INT NOT NULL,
  unidade_prazo ENUM('meses', 'dias') NOT NULL DEFAULT 'meses',
  garantia_locaticia ENUM(
    'nenhuma',
    'caucao_3x',
    'fiador',
    'seguro_fianca',
    'cessao_fiduciaria'
  ) NOT NULL DEFAULT 'nenhuma',
  inventario_mobilia TEXT NULL,
  texto_congelado LONGTEXT NOT NULL,
  hash_sha256 CHAR(64) NOT NULL,
  assinatura_corretor_tipo ENUM('pendente', 'canvas', 'govbr_iti') NOT NULL DEFAULT 'pendente',
  assinatura_corretor_dados LONGTEXT NULL,
  assinatura_corretor_ip VARCHAR(64) NULL,
  assinatura_corretor_em DATETIME NULL,
  assinatura_cliente_tipo ENUM('pendente', 'canvas', 'govbr_iti') NOT NULL DEFAULT 'pendente',
  assinatura_cliente_dados LONGTEXT NULL,
  assinatura_cliente_ip VARCHAR(64) NULL,
  assinatura_cliente_em DATETIME NULL,
  status_contrato ENUM('aguardando_assinaturas', 'assinado_concluido', 'cancelado') NOT NULL DEFAULT 'aguardando_assinaturas',
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_contrato_conversa FOREIGN KEY (conversa_id)
    REFERENCES conversas(id) ON DELETE CASCADE,
  CONSTRAINT fk_contrato_imovel FOREIGN KEY (imovel_id)
    REFERENCES imoveis(id) ON DELETE CASCADE,
  CONSTRAINT fk_contrato_corretor FOREIGN KEY (corretor_id)
    REFERENCES usuarios(id),
  CONSTRAINT fk_contrato_cliente FOREIGN KEY (cliente_id)
    REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Mensagens do Chat e Propostas de Contrato
CREATE TABLE mensagens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  conversa_id INT NOT NULL,
  remetente_id INT NOT NULL,
  tipo_mensagem ENUM('texto', 'proposta_contrato', 'sistema') NOT NULL DEFAULT 'texto',
  conteudo TEXT NOT NULL,
  contrato_id INT NULL,
  lida TINYINT(1) NOT NULL DEFAULT 0,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mensagem_conversa FOREIGN KEY (conversa_id)
    REFERENCES conversas(id) ON DELETE CASCADE,
  CONSTRAINT fk_mensagem_remetente FOREIGN KEY (remetente_id)
    REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_mensagem_contrato FOREIGN KEY (contrato_id)
    REFERENCES contratos(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- SEEDS INICIAIS (Senha padrão de todas as contas demo: 123456)
-- ============================================================================

INSERT INTO usuarios (
  id, nome, email, senha_hash, papel, creci_numero, creci_uf,
  regiao_atuacao, bairros_atuacao, bio, foto_url, telefone_contato, whatsapp, instagram
) VALUES
(
  1,
  'Rafael Mendes',
  'corretor@chavecerta.com',
  '$2b$10$d7FUnkK4oAJqQZjo5cy3z.UPfSmv/AaHTHP16uwBp/JewuCXJQGLm',
  'corretor',
  '14820',
  'MT',
  'Sinop - MT',
  'Jardim Botânico, Centro, Aquarela Brasil, Jardim das Oliveiras',
  'Corretor especialista em locações residenciais, comerciais e imóveis de alto padrão em Sinop. Atendimento transparente com contratos digitais em conformidade com a Lei do Inquilinato.',
  'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=400&q=80',
  '(66) 3531-4420',
  '5566999124420',
  '@rafaelmendes.imoveis'
),
(
  2,
  'Camila Duarte',
  'corretora.sorriso@chavecerta.com',
  '$2b$10$O/a38OmiSSPGKvnnK9i0xuL3uMpOQ22p9FP48zMTBL.qy.9uA3RBK',
  'corretor',
  '19310',
  'MT',
  'Sorriso - MT / Sinop - MT',
  'Centro, Jardim Primavera, Gleba Mercedes, Zona Rural Norte',
  'Corretora credenciada CRECI-MT atuando no eixo Sorriso–Sinop com foco em imóveis familiares, chácaras produtivas e arrendamentos rurais no Norte de Mato Grosso.',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=400&q=80',
  '(66) 3544-8810',
  '5566996458810',
  '@camiladuarte.creci'
),
(
  3,
  'Marcos Vinícius Oliveira',
  'proprietario@chavecerta.com',
  '$2b$10$A4F5XgjqwFwIlRB6kB0Fdeu4lSbPOOBsYWOer/1JBeYwx.uZYpDpu',
  'proprietario',
  NULL,
  NULL,
  'Sinop - MT',
  'Aquarela Brasil, Setor Residencial Sul',
  'Proprietário direto em Sinop ofertando kitnets e quartos mobiliados próximos à UNEMAT e polos universitários.',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
  '(66) 99211-3344',
  '5566992113344',
  NULL
),
(
  4,
  'Lucas Ferreira',
  'cliente@chavecerta.com',
  '$2b$10$hIR1DYJmEAeapkbkbgMalO5X9BJmVwbsVzQSO0D.ekLw.sd21wDVe',
  'cliente',
  NULL,
  NULL,
  'Sinop - MT',
  'Centro, Jardim Botânico',
  'Acadêmico e analista em busca de moradia segura em Sinop.',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
  '(66) 99988-7766',
  '5566999887766',
  NULL
);

-- 8 Imóveis em Sinop, Sorriso e Zona Rural
INSERT INTO imoveis (
  id, usuario_id, titulo, descricao, finalidade, tipo, zona,
  valor_locacao, valor_venda, regiao_cidade, bairro, endereco_resumido,
  quartos, banheiros, area_m2, mobiliado, contato_proprietario,
  autorizacao_anuncio, status_imovel, score_visibilidade, destaque, capa_url
) VALUES
(
  1, 1,
  'Casa Térrea Alto Padrão no Jardim Botânico',
  'Residência ampla com 3 suítes, área gourmet com churrasqueira, piscina aquecida, energia solar e garagem coberta para 2 carros. Próxima a parques e escolas em Sinop.',
  'ambos', 'casa', 'urbano',
  4800.00, 980000.00, 'Sinop - MT', 'Jardim Botânico', 'Rua das Palmeiras, quadra 12',
  3, 4, 240.00, 0, NULL,
  1, 'disponivel', 94, 1,
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80'
),
(
  2, 1,
  'Apartamento Moderno Mobiliado no Centro de Sinop',
  'Apartamento completo no coração de Sinop, a 3 quadras da Av. Gov. Júlio Campos. Possui sacada gourmet, ar-condicionado split nos quartos, cozinha planejada e portaria 24h.',
  'locacao', 'apartamento', 'urbano',
  2600.00, NULL, 'Sinop - MT', 'Centro', 'Av. das Itaúbas, Ed. Portal do Norte',
  2, 2, 78.50, 1, NULL,
  1, 'disponivel', 91, 1,
  'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1000&q=80'
),
(
  3, 3,
  'Kitnet Mobiliada no Residencial Aquarela Brasil',
  'Kitnet prática e arejada com cama box, geladeira, fogão cooktop, mesa de estudos e internet fibra inclusa no condomínio. Ideal para estudantes e profissionais em Sinop.',
  'locacao', 'kitnet', 'urbano',
  1250.00, NULL, 'Sinop - MT', 'Aquarela Brasil', 'Rua dos Ipês Amarelos, nº 215',
  1, 1, 34.00, 1, 'WhatsApp (66) 99211-3344 — Falar com Marcos',
  1, 'disponivel', 90, 1,
  'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1000&q=80'
),
(
  4, 3,
  'Quarto Individual Próximo à UNEMAT Campus Sinop',
  'Quarto privativo em residência familiar tranquila a 600 metros da UNEMAT. Conta com escrivaninha, guarda-roupa, ventilador de teto e acesso compartilhado à lavanderia.',
  'locacao', 'quarto', 'urbano',
  780.00, NULL, 'Sinop - MT', 'Setor Residencial Sul', 'Rua Colonizador Ênio Pipino, próximo à UNEMAT',
  1, 1, 16.00, 1, 'Telefone/WhatsApp (66) 99211-3344',
  1, 'disponivel', 30, 0,
  'https://images.unsplash.com/photo-1540518614846-7eded433c457?auto=format&fit=crop&w=1000&q=80'
),
(
  5, 1,
  'Sala Comercial Térrea na Av. Júlio Campos',
  'Ponto comercial estratégico com vitrine em vidro temperado, 2 lavabos, copa, piso porcelanato e estacionamento frontal exclusivo para clientes no Centro de Sinop.',
  'locacao', 'comercial', 'urbano',
  3900.00, NULL, 'Sinop - MT', 'Centro', 'Av. Governador Júlio Campos, nº 1140',
  0, 2, 110.00, 0, NULL,
  1, 'disponivel', 81, 1,
  'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=80'
),
(
  6, 2,
  'Chácara Produtiva na Gleba Mercedes — Zona Rural',
  'Excelente chácara de 5 hectares na Gleba Mercedes com casa sede avarandada, poço artesiano, pomar formado, galpão coberto e acesso cascalhado o ano inteiro.',
  'ambos', 'chacara_sitio', 'rural',
  3200.00, 750000.00, 'Sinop - MT', 'Gleba Mercedes', 'Estrada Vicinal Mercedes, Km 8',
  3, 2, 50000.00, 0, NULL,
  1, 'disponivel', 91, 1,
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1000&q=80'
),
(
  7, 1,
  'Casa Familiar no Jardim das Oliveiras',
  'Casa com 3 quartos sendo 1 suíte, sala de estar integrada, quintal gramado e cerca elétrica. Negociação formalizada via ChaveCerta com vistoria assinada.',
  'locacao', 'casa', 'urbano',
  2300.00, NULL, 'Sinop - MT', 'Jardim das Oliveiras', 'Rua das Castanheiras, nº 488',
  3, 2, 135.00, 0, NULL,
  1, 'locado', 81, 1,
  'https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1000&q=80'
),
(
  8, 2,
  'Sobrado Contemporâneo no Jardim Primavera em Sorriso',
  'Sobrado recém-construído em região nobre de Sorriso com 3 suítes, escritório, lavabo e garagem paralela. Documentação 100% regularizada para financiamento.',
  'venda', 'casa', 'urbano',
  NULL, 840000.00, 'Sorriso - MT', 'Jardim Primavera', 'Av. Blumenau Sul, nº 920',
  3, 4, 210.00, 0, NULL,
  1, 'vendido', 81, 1,
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80'
);

-- Mídias públicas (fotos e vídeo) + Documentos privados de validação
INSERT INTO imovel_midias_docs (imovel_id, categoria, url_arquivo, titulo_arquivo, privado_validacao) VALUES
-- Imóvel 1 (corretor: 3 fotos + 1 vídeo + doc_imovel => 65 + 9 + 10 + 10 = 94)
(1, 'foto', 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80', 'Fachada principal Jardim Botânico', 0),
(1, 'foto', 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=80', 'Sala de estar integrada', 0),
(1, 'foto', 'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1000&q=80', 'Área gourmet e piscina', 0),
(1, 'video', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', 'Tour em vídeo pela residência', 0),
(1, 'doc_imovel', '/uploads/matricula-imovel-1-exemplo.pdf', 'Matrícula Atualizada Cartório 1º Ofício Sinop', 1),

-- Imóvel 2 (corretor: 2 fotos + 1 vídeo + doc_imovel => 65 + 6 + 10 + 10 = 91)
(2, 'foto', 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1000&q=80', 'Living mobiliado Centro', 0),
(2, 'foto', 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1000&q=80', 'Suíte climatizada', 0),
(2, 'video', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', 'Vídeo tour apartamento', 0),
(2, 'doc_imovel', '/uploads/iptu-centro-sinop-exemplo.pdf', 'Certidão IPTU e Convenção Condominial', 1),

-- Imóvel 3 (proprietário: 3 fotos + 1 vídeo + doc_imovel + doc_proprietario => 20 + 15 + 20 + 20 + 15 = 90)
(3, 'foto', 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1000&q=80', 'Ambiente integrado da kitnet', 0),
(3, 'foto', 'https://images.unsplash.com/photo-1554995207-c18c203602cb?auto=format&fit=crop&w=1000&q=80', 'Cozinha planejada compacta', 0),
(3, 'foto', 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1000&q=80', 'Banheiro privativo', 0),
(3, 'video', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4', 'Apresentação rápida da kitnet', 0),
(3, 'doc_imovel', '/uploads/escritura-kitnet-aquarela.pdf', 'Comprovante de Propriedade Aquarela Brasil', 1),
(3, 'doc_proprietario', '/uploads/doc-identidade-proprietario.pdf', 'Documento de Identidade Validado (Privado)', 1),

-- Imóvel 4 (proprietário: 2 fotos => 20 + 10 = 30, sem destaque)
(4, 'foto', 'https://images.unsplash.com/photo-1540518614846-7eded433c457?auto=format&fit=crop&w=1000&q=80', 'Quarto mobiliado próximo à UNEMAT', 0),
(4, 'foto', 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1000&q=80', 'Espaço de estudo', 0),

-- Imóvel 5 (corretor: 2 fotos + doc_imovel => 65 + 6 + 10 = 81)
(5, 'foto', 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=80', 'Salão comercial amplo', 0),
(5, 'foto', 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1000&q=80', 'Área de recepção', 0),
(5, 'doc_imovel', '/uploads/alvara-sala-comercial.pdf', 'Habite-se e Matrícula Comercial', 1),

-- Imóvel 6 (corretora: 2 fotos + 1 vídeo + doc_imovel => 65 + 6 + 10 + 10 = 91)
(6, 'foto', 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1000&q=80', 'Área verde da chácara Gleba Mercedes', 0),
(6, 'foto', 'https://images.unsplash.com/photo-1449844908441-8829872d2607?auto=format&fit=crop&w=1000&q=80', 'Casa sede com varanda', 0),
(6, 'video', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4', 'Vista aérea e acesso rural', 0),
(6, 'doc_imovel', '/uploads/ccir-itr-gleba-mercedes.pdf', 'CCIR / ITR e CAR Gleba Mercedes', 1),

-- Imóvel 7 (corretor: 2 fotos + doc_imovel => 65 + 6 + 10 = 81)
(7, 'foto', 'https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1000&q=80', 'Frente da casa Jardim das Oliveiras', 0),
(7, 'foto', 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1000&q=80', 'Área externa iluminada', 0),
(7, 'doc_imovel', '/uploads/matricula-oliveiras.pdf', 'Matrícula Regularizada', 1),

-- Imóvel 8 (corretora: 2 fotos + doc_imovel => 65 + 6 + 10 = 81)
(8, 'foto', 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80', 'Fachada Sobrado Sorriso', 0),
(8, 'foto', 'https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1000&q=80', 'Cozinha e sala integradas', 0),
(8, 'doc_imovel', '/uploads/matricula-sorriso.pdf', 'Certidão de Ônus Reais Sorriso', 1);

-- Avaliações de Imóveis (Usuários + Parecer Técnico de Corretores da Região)
INSERT INTO avaliacoes_imoveis (imovel_id, autor_id, tipo_avaliador, nota, comentario, verificado_negocio) VALUES
(1, 4, 'usuario', 5, 'Visitei a casa no Jardim Botânico e o acabamento é impecável, rua muito silenciosa.', 0),
(1, 2, 'corretor_regiao', 5, 'Parecer técnico CRECI-MT: preço compatível com o m² do Jardim Botânico e documentação completa.', 0),
(2, 4, 'usuario', 5, 'Apartamento muito bem localizado no Centro, próximo a supermercados e bancos.', 1),
(2, 2, 'corretor_regiao', 4, 'Excelente liquidez para locação executiva na região central de Sinop.', 0),
(3, 4, 'usuario', 5, 'Kitnet limpa, mobília nova e internet estável para estudar.', 0),
(6, 1, 'corretor_regiao', 5, 'Parecer técnico CRECI-MT: Gleba Mercedes tem ótima valorização fundiária e acesso cascalhado.', 0);

-- Avaliações Sociais de Corretores
INSERT INTO avaliacoes_corretores (corretor_id, autor_id, papel_autor_snapshot, verificado_negocio, nota, comentario) VALUES
(1, 4, 'cliente', 1, 5, 'Atendimento ágil pelo chat do ChaveCerta! Explicou todas as garantias da Lei do Inquilinato com muita clareza.'),
(1, 3, 'proprietario', 0, 5, 'Profissional sério no mercado de Sinop, sempre exige autorização formal e vistoria detalhada.'),
(2, 4, 'cliente', 0, 5, 'Muito atenciosa ao apresentar as opções rurais da Gleba Mercedes e imóveis em Sorriso.'),
(2, 1, 'corretor', 0, 5, 'Parceira ética e ágil em transações intermunicipais no eixo Sinop–Sorriso.');

-- 5 Modelos Oficiais do Sistema + 1 Modelo Personalizado do Corretor Rafael
INSERT INTO modelos_contrato (id, corretor_id, titulo, tipo_contrato, corpo_template) VALUES
(
  1, NULL,
  'Contrato Oficial de Locação Residencial (Lei nº 8.245/1991)',
  'locacao_residencial',
  'CONTRATO DE LOCAÇÃO RESIDENCIAL URBANA (LEI Nº 8.245/1991)\n\nIMÓVEL OBJETO: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nINTERMEDIAÇÃO IMOBILIÁRIA: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nLOCATÁRIO(A): {{CLIENTE_NOME}}\n\nCLÁUSULA 1ª — DO OBJETO E FINALIDADE: O presente instrumento tem por objeto a locação estritamente residencial do imóvel acima descrito.\nCLÁUSULA 2ª — DO VALOR E REAJUSTE: O aluguel mensal pactuado é de {{VALOR}}, com vencimento todo dia 05 de cada mês, reajustável anualmente pelo IPCA/IBGE.\nCLÁUSULA 3ª — DO PRAZO: O prazo de vigência é de {{PRAZO}}, observadas as disposições dos arts. 46 e 47 da Lei nº 8.245/1991.\nCLÁUSULA 4ª — DA GARANTIA LOCATÍCIA ÚNICA: Fica ajustada exclusivamente a modalidade de garantia: {{GARANTIA}}, sendo vedada a cumulação de garantias nos termos do art. 37, parágrafo único, da Lei nº 8.245/1991.\nCLÁUSULA 5ª — DA VISTORIA E CONSERVAÇÃO: O imóvel é entregue conforme termo de vistoria inicial, obrigando-se o locatário a restituí-lo nas mesmas condições.\n\nSinop/MT, {{DATA_ATUAL}}.'
),
(
  2, NULL,
  'Contrato Oficial de Locação para Temporada (Máx. 90 dias — Art. 48 Lei 8.245/91)',
  'locacao_temporada',
  'CONTRATO DE LOCAÇÃO PARA TEMPORADA (LEI Nº 8.245/1991, ARTS. 48 A 50)\n\nIMÓVEL OBJETO: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nCORRETOR RESPONSÁVEL: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nLOCATÁRIO(A) TEMPORÁRIO(A): {{CLIENTE_NOME}}\n\nCLÁUSULA 1ª — DO PRAZO IMPRORROGÁVEL: A locação destina-se à residência temporária pelo prazo determinado de {{PRAZO}}, não superior a 90 (noventa) dias, conforme art. 48 da Lei nº 8.245/1991.\nCLÁUSULA 2ª — DO VALOR TOTAL E GARANTIA: O valor pactuado é de {{VALOR}}, garantido exclusivamente por {{GARANTIA}} (vedada cumulação — art. 37, parágrafo único).\nCLÁUSULA 3ª — DA RELAÇÃO DE MÓVEIS E UTENSÍLIOS (ART. 48, PARÁGRAFO ÚNICO): Integram o presente contrato os seguintes bens que guarnecem o imóvel:\n{{INVENTARIO_MOBILIA}}\nCLÁUSULA 4ª — DA DEVOLUÇÃO: Findo o prazo contratual, o locatário desocupará imediatamente o imóvel.\n\nSinop/MT, {{DATA_ATUAL}}.'
),
(
  3, NULL,
  'Contrato Oficial de Locação Comercial / Não Residencial (Lei nº 8.245/1991)',
  'locacao_comercial',
  'CONTRATO DE LOCAÇÃO NÃO RESIDENCIAL / COMERCIAL (LEI Nº 8.245/1991, ARTS. 51 A 57)\n\nIMÓVEL COMERCIAL: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nCORRETOR INTERMEDIADOR: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nLOCATÁRIO(A) COMERCIAL: {{CLIENTE_NOME}}\n\nCLÁUSULA 1ª — DA DESTINAÇÃO: O imóvel destina-se exclusivamente ao exercício de atividades comerciais/empresariais lícitas.\nCLÁUSULA 2ª — DO ALUGUEL E ENCARGOS: O valor locatício mensal é de {{VALOR}}, acrescido de IPTU, energia elétrica, água e taxas municipais.\nCLÁUSULA 3ª — DO PRAZO E RENOVAÇÃO: Vigência de {{PRAZO}}, aplicando-se os requisitos do art. 51 da Lei nº 8.245/1991 para eventual ação renovatória.\nCLÁUSULA 4ª — DA GARANTIA ÚNICA: Garantia eleita pelas partes: {{GARANTIA}} (art. 37, parágrafo único, Lei nº 8.245/1991).\n\nSinop/MT, {{DATA_ATUAL}}.'
),
(
  4, NULL,
  'Contrato Oficial de Arrendamento / Parceria Rural (Estatuto da Terra — Lei 4.504/64)',
  'arrendamento_rural',
  'CONTRATO DE ARRENDAMENTO RURAL (LEI Nº 4.504/1964 E DECRETO Nº 59.566/1966)\n\nIMÓVEL RURAL: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nCORRETOR INTERMEDIADOR: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nARRENDATÁRIO(A): {{CLIENTE_NOME}}\n\nCLÁUSULA 1ª — DO OBJETO RURAL: Cessão temporária de uso e gozo do imóvel rural descrito acima para exploração agropecuária ou moradia rural sustentável.\nCLÁUSULA 2ª — DO PREÇO E PRAZO: O valor ajustado é de {{VALOR}}, pelo prazo de {{PRAZO}}, respeitados os prazos mínimos legais do Estatuto da Terra conforme a atividade explorada.\nCLÁUSULA 3ª — DA PRESERVAÇÃO AMBIENTAL: O arrendatário obriga-se a respeitar a Reserva Legal, APP e normas do Código Florestal Brasileiro.\nCLÁUSULA 4ª — DA GARANTIA: Modalidade vinculada: {{GARANTIA}}.\n\nSinop/MT, {{DATA_ATUAL}}.'
),
(
  5, NULL,
  'Instrumento Particular de Promessa de Compra e Venda (Código Civil Arts. 108, 1.245 e 1.417)',
  'promessa_compra_venda',
  'INSTRUMENTO PARTICULAR DE PROMESSA DE COMPRA E VENDA DE IMÓVEL (CÓDIGO CIVIL, ARTS. 108, 1.245 E 1.417)\n\nIMÓVEL OBJETO: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nINTERMEDIAÇÃO CRECI: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nPROMITENTE COMPRADOR(A): {{CLIENTE_NOME}}\n\nCLÁUSULA 1ª — DO PREÇO E CONDIÇÕES: O preço certo e ajustado para a aquisição do imóvel é de {{VALOR}}, com prazo de quitação/outorga definitiva de {{PRAZO}}.\nCLÁUSULA 2ª — DA POSSE E QUITAÇÃO: A imissão na posse e a outorga da escritura definitiva observarão a quitação integral do preço e apresentação das certidões negativas de ônus reais.\nCLÁUSULA 3ª — AVISO LEGAL OBRIGATÓRIO (CC ARTS. 108 E 1.245): Para imóveis de valor superior a 30 (trinta) salários mínimos, a transferência definitiva da propriedade exige Escritura Pública lavrada em Tabelionato de Notas (art. 108 do Código Civil) e posterior registro na matrícula do Cartório de Registro de Imóveis competente (art. 1.245 do Código Civil).\n\nSinop/MT, {{DATA_ATUAL}}.'
),
(
  6, 1,
  'Modelo Padrão Rafael Mendes — Residencial com Vistoria Fotográfica',
  'locacao_residencial',
  'CONTRATO RESIDENCIAL PERSONALIZADO — RAFAEL MENDES IMÓVEIS (SINOP/MT)\n\nIMÓVEL: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nCORRETOR: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nLOCATÁRIO: {{CLIENTE_NOME}}\n\n1. Aluguel mensal de {{VALOR}} por {{PRAZO}}.\n2. Garantia exclusiva adotada: {{GARANTIA}} (art. 37, parágrafo único, Lei 8.245/91).\n3. Mobília/observações registradas: {{INVENTARIO_MOBILIA}}.\n4. Vistoria fotográfica anexa entregue na data de assinatura.\n\nSinop/MT, {{DATA_ATUAL}}.'
);

-- 1 Conversa ativa entre cliente@chavecerta.com (4) e corretor@chavecerta.com (1) sobre o Imóvel 2
INSERT INTO conversas (id, imovel_id, corretor_id, cliente_id) VALUES
(1, 2, 1, 4);

SET @texto_contrato_seed = CONCAT(
  'CONTRATO DE LOCAÇÃO RESIDENCIAL URBANA (LEI Nº 8.245/1991)\n\n',
  'IMÓVEL OBJETO: Apartamento Moderno Mobiliado no Centro de Sinop — Av. das Itaúbas, Ed. Portal do Norte, Centro, Sinop - MT\n',
  'INTERMEDIAÇÃO IMOBILIÁRIA: Rafael Mendes (CRECI 14820-MT)\n',
  'LOCATÁRIO(A): Lucas Ferreira\n\n',
  'CLÁUSULA 1ª — DO OBJETO E FINALIDADE: O presente instrumento tem por objeto a locação estritamente residencial do imóvel acima descrito.\n',
  'CLÁUSULA 2ª — DO VALOR E REAJUSTE: O aluguel mensal pactuado é de R$ 2.600,00, com vencimento todo dia 05 de cada mês, reajustável anualmente pelo IPCA/IBGE.\n',
  'CLÁUSULA 3ª — DO PRAZO: O prazo de vigência é de 12 meses, observadas as disposições dos arts. 46 e 47 da Lei nº 8.245/1991.\n',
  'CLÁUSULA 4ª — DA GARANTIA LOCATÍCIA ÚNICA: Fica ajustada exclusivamente a modalidade de garantia: Caução (até 3x aluguel), sendo vedada a cumulação de garantias nos termos do art. 37, parágrafo único, da Lei nº 8.245/1991.\n',
  'CLÁUSULA 5ª — DA VISTORIA E CONSERVAÇÃO: O imóvel é entregue conforme termo de vistoria inicial, obrigando-se o locatário a restituí-lo nas mesmas condições.\n\n',
  'AVISO DE VALIDADE ELETRÔNICA (MP nº 2.200-2/2001, art. 10, § 2º): Documento eletrônico passível de assinatura pelas partes via plataforma ChaveCerta com registro de integridade SHA-256 ou via Assinador Oficial Gov.br (assinador.iti.br).'
);

INSERT INTO contratos (
  id, conversa_id, imovel_id, corretor_id, cliente_id,
  tipo_contrato, finalidade_fechamento, valor_final, prazo_meses_ou_dias, unidade_prazo,
  garantia_locaticia, inventario_mobilia, texto_congelado, hash_sha256,
  assinatura_corretor_tipo, assinatura_cliente_tipo, status_contrato
) VALUES (
  1, 1, 2, 1, 4,
  'locacao_residencial', 'locacao', 2600.00, 12, 'meses',
  'caucao_3x',
  'Sofá 3 lugares, rack TV, mesa 4 cadeiras, geladeira duplex, cooktop 4 bocas, cama queen e 2 aparelhos de ar-condicionado split.',
  @texto_contrato_seed,
  SHA2(@texto_contrato_seed, 256),
  'pendente', 'pendente', 'aguardando_assinaturas'
);

INSERT INTO mensagens (conversa_id, remetente_id, tipo_mensagem, conteudo, contrato_id, lida) VALUES
(1, 4, 'texto', 'Olá Rafael! Gostei muito do Apartamento Moderno no Centro. Ele ainda está disponível para locação por 12 meses?', NULL, 1),
(1, 1, 'texto', 'Olá Lucas! Sim, está disponível. Podemos fechar com caução de até 3x o aluguel, conforme a Lei do Inquilinato. Vou enviar a minuta do contrato aqui pelo chat para você revisar e assinar.', NULL, 1),
(1, 1, 'proposta_contrato', 'Proposta oficial de Contrato de Locação Residencial enviada — Valor: R$ 2.600,00/mês • Prazo: 12 meses • Garantia única: Caução (3x).', 1, 0);
