import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pool from '../db/mysql.js';

export const TIPOS_CONTRATO_VALIDOS = new Set([
  'locacao_residencial',
  'locacao_temporada',
  'locacao_comercial',
  'arrendamento_rural',
  'promessa_compra_venda',
]);

export const FINALIDADES_FECHAMENTO_VALIDAS = new Set(['locacao', 'venda']);
export const UNIDADES_PRAZO_VALIDAS = new Set(['meses', 'dias']);

export const GARANTIAS_LOCATICIAS_VALIDAS = [
  'nenhuma',
  'caucao_3x',
  'fiador',
  'seguro_fianca',
  'cessao_fiduciaria',
];

const GARANTIAS_ROTULOS = {
  nenhuma: 'Sem Garantia',
  caucao_3x: 'Caução (até 3x aluguel)',
  fiador: 'Fiador',
  seguro_fianca: 'Seguro-Fiança',
  cessao_fiduciaria: 'Cessão Fiduciária',
};

const TEMPLATES_PADRAO_FALLBACK = {
  locacao_residencial:
    'CONTRATO DE LOCAÇÃO RESIDENCIAL URBANA (LEI Nº 8.245/1991)\n\nIMÓVEL: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nCORRETOR: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nLOCATÁRIO(A): {{CLIENTE_NOME}}\n\nVALOR: {{VALOR}} | PRAZO: {{PRAZO}} | GARANTIA ÚNICA: {{GARANTIA}}\n\nSinop/MT, {{DATA_ATUAL}}.',
  locacao_temporada:
    'CONTRATO DE LOCAÇÃO PARA TEMPORADA (LEI Nº 8.245/1991, ART. 48)\n\nIMÓVEL: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nCORRETOR: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nLOCATÁRIO(A): {{CLIENTE_NOME}}\n\nVALOR: {{VALOR}} | PRAZO: {{PRAZO}} | GARANTIA ÚNICA: {{GARANTIA}}\nINVENTÁRIO DE MOBÍLIA: {{INVENTARIO_MOBILIA}}\n\nSinop/MT, {{DATA_ATUAL}}.',
  locacao_comercial:
    'CONTRATO DE LOCAÇÃO COMERCIAL (LEI Nº 8.245/1991)\n\nIMÓVEL: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nCORRETOR: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nLOCATÁRIO(A): {{CLIENTE_NOME}}\n\nVALOR: {{VALOR}} | PRAZO: {{PRAZO}} | GARANTIA ÚNICA: {{GARANTIA}}\n\nSinop/MT, {{DATA_ATUAL}}.',
  arrendamento_rural:
    'CONTRATO DE ARRENDAMENTO RURAL (LEI Nº 4.504/1964)\n\nIMÓVEL: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nCORRETOR: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nARRENDATÁRIO(A): {{CLIENTE_NOME}}\n\nVALOR: {{VALOR}} | PRAZO: {{PRAZO}} | GARANTIA: {{GARANTIA}}\n\nSinop/MT, {{DATA_ATUAL}}.',
  promessa_compra_venda:
    'INSTRUMENTO PARTICULAR DE PROMESSA DE COMPRA E VENDA (CÓDIGO CIVIL, ARTS. 108, 1.245 E 1.417)\n\nIMÓVEL: {{IMOVEL_TITULO}} — {{IMOVEL_ENDERECO}}\nCORRETOR: {{CORRETOR_NOME}} (CRECI {{CRECI}})\nPROMITENTE COMPRADOR(A): {{CLIENTE_NOME}}\n\nVALOR: {{VALOR}} | PRAZO: {{PRAZO}}\n\nSinop/MT, {{DATA_ATUAL}}.',
};

const CLAUSULA_CC_VENDA =
  'CLÁUSULA LEGAL OBRIGATÓRIA (CÓDIGO CIVIL, ARTS. 108 E 1.245): Para imóveis de valor superior a 30 (trinta) salários mínimos, a transferência definitiva da propriedade exige a lavratura de Escritura Pública em Tabelionato de Notas (art. 108 do Código Civil) e o respectivo registro na matrícula junto ao Cartório de Registro de Imóveis competente (art. 1.245 do Código Civil).';

const AVISO_MP_2200 =
  'AVISO DE VALIDADE ELETRÔNICA (MP nº 2.200-2/2001, art. 10, § 2º): Documento eletrônico assinado digitalmente pelas partes via plataforma ChaveCerta com registro de integridade SHA-256 ou via Assinador Oficial Gov.br (assinador.iti.br).';

const parseInteiroPositivo = (valor) => {
  const num = Number(valor);
  return Number.isInteger(num) && num > 0 ? num : null;
};

const formatarValorBRL = (valor) =>
  Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

const formatarDataBR = (data = new Date()) => {
  const d = data instanceof Date ? data : new Date(data);
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const ano = d.getFullYear();
  return `${dia}/${mes}/${ano}`;
};

/**
 * Monta o texto jurídico congelado do contrato e gera o hash SHA-256 determinístico.
 */
export const montarTextoContratoEHash = ({
  corpoTemplate,
  corretorNome,
  creciNumero,
  creciUf,
  clienteNome,
  imovelTitulo,
  imovelEndereco,
  valorFinal,
  prazo,
  unidadePrazo,
  garantiaLocaticia,
  inventarioMobilia,
  clausulasExtras,
  tipoContrato,
  finalidadeFechamento,
  dataAtual = formatarDataBR(),
}) => {
  const creciFormatado = creciNumero ? `${creciNumero}-${creciUf || 'MT'}` : 'CRECI Não Informado';
  const garantiaFormatada = GARANTIAS_ROTULOS[garantiaLocaticia] || garantiaLocaticia || 'Sem Garantia';
  const inventarioTexto =
    typeof inventarioMobilia === 'string' && inventarioMobilia.trim()
      ? inventarioMobilia.trim()
      : 'Não se aplica / Sem mobília discriminada.';

  const substituicoes = {
    '{{CORRETOR_NOME}}': corretorNome || '',
    '{{CRECI}}': creciFormatado,
    '{{CLIENTE_NOME}}': clienteNome || '',
    '{{IMOVEL_TITULO}}': imovelTitulo || '',
    '{{IMOVEL_ENDERECO}}': imovelEndereco || '',
    '{{VALOR}}': formatarValorBRL(valorFinal),
    '{{PRAZO}}': `${prazo} ${unidadePrazo}`,
    '{{GARANTIA}}': garantiaFormatada,
    '{{INVENTARIO_MOBILIA}}': inventarioTexto,
    '{{DATA_ATUAL}}': dataAtual,
  };

  let texto = String(corpoTemplate || '');
  for (const [placeholder, valor] of Object.entries(substituicoes)) {
    texto = texto.split(placeholder).join(valor);
  }

  const ehVenda =
    tipoContrato === 'promessa_compra_venda' || finalidadeFechamento === 'venda';
  if (ehVenda && !/Art\.?\s*108/i.test(texto)) {
    texto = `${texto.trim()}\n\n${CLAUSULA_CC_VENDA}`;
  }

  if (typeof clausulasExtras === 'string' && clausulasExtras.trim()) {
    texto = `${texto.trim()}\n\nCLÁUSULAS ADICIONAIS PACTUADAS:\n${clausulasExtras.trim()}`;
  }

  if (!/MP\s*n?º?\s*2\.200-2\/2001/i.test(texto)) {
    texto = `${texto.trim()}\n\n${AVISO_MP_2200}`;
  }

  const hashSha256 = crypto.createHash('sha256').update(texto, 'utf8').digest('hex');
  return { texto_congelado: texto, hash_sha256: hashSha256 };
};

/**
 * GET /contratos/modelos
 * Lista os modelos oficiais (corretor_id IS NULL) e os personalizados do usuário logado.
 */
export const listarModelosContrato = async (req, res) => {
  try {
    const [modelos] = await pool.query(
      `SELECT id, corretor_id, titulo, tipo_contrato, corpo_template, criado_em
       FROM modelos_contrato
       WHERE corretor_id IS NULL OR corretor_id = ?
       ORDER BY (corretor_id IS NOT NULL) DESC, id ASC`,
      [req.usuario.id]
    );

    return res.status(200).json(modelos);
  } catch (erro) {
    console.error('Erro ao listar modelos de contrato:', erro);
    return res.status(500).json({ erro: 'Erro interno ao listar modelos de contrato.' });
  }
};

/**
 * POST /contratos/modelos
 * Cria um modelo de contrato personalizado do corretor logado.
 */
export const criarModeloContrato = async (req, res) => {
  try {
    const titulo = typeof req.body?.titulo === 'string' ? req.body.titulo.trim() : '';
    const tipoContrato = req.body?.tipo_contrato;
    const corpoTemplate =
      typeof req.body?.corpo_template === 'string' ? req.body.corpo_template.trim() : '';

    if (!titulo) {
      return res.status(400).json({ erro: 'O título do modelo de contrato é obrigatório.' });
    }
    if (!TIPOS_CONTRATO_VALIDOS.has(tipoContrato)) {
      return res.status(400).json({ erro: 'Tipo de contrato inválido para o modelo.' });
    }
    if (!corpoTemplate) {
      return res.status(400).json({ erro: 'O texto (corpo_template) do modelo é obrigatório.' });
    }

    const [resultado] = await pool.query(
      `INSERT INTO modelos_contrato (corretor_id, titulo, tipo_contrato, corpo_template)
       VALUES (?, ?, ?, ?)`,
      [req.usuario.id, titulo, tipoContrato, corpoTemplate]
    );

    return res.status(201).json({
      modelo: {
        id: resultado.insertId,
        corretor_id: req.usuario.id,
        titulo,
        tipo_contrato: tipoContrato,
        corpo_template: corpoTemplate,
      },
    });
  } catch (erro) {
    console.error('Erro ao criar modelo de contrato:', erro);
    return res.status(500).json({ erro: 'Erro interno ao criar modelo de contrato.' });
  }
};

/**
 * DELETE /contratos/modelos/:id
 * Remove um modelo personalizado pertencente exclusivamente ao corretor autenticado.
 */
export const excluirModeloContrato = async (req, res) => {
  try {
    const modeloId = parseInteiroPositivo(req.params.id);
    if (!modeloId) {
      return res.status(400).json({ erro: 'ID do modelo de contrato inválido.' });
    }

    const [modelos] = await pool.query(
      `SELECT id, corretor_id FROM modelos_contrato WHERE id = ?`,
      [modeloId]
    );

    if (!modelos.length) {
      return res.status(404).json({ erro: 'Modelo de contrato não encontrado.' });
    }

    const modelo = modelos[0];
    if (modelo.corretor_id === null || Number(modelo.corretor_id) !== Number(req.usuario.id)) {
      return res.status(403).json({
        erro: 'Acesso negado. Modelos oficiais ou de outros corretores não podem ser excluídos.',
      });
    }

    await pool.query(`DELETE FROM modelos_contrato WHERE id = ? AND corretor_id = ?`, [
      modeloId,
      req.usuario.id,
    ]);

    return res.status(200).json({ mensagem: 'Modelo de contrato removido com sucesso.' });
  } catch (erro) {
    console.error('Erro ao excluir modelo de contrato:', erro);
    return res.status(500).json({ erro: 'Erro interno ao excluir modelo de contrato.' });
  }
};

/**
 * POST /contratos
 * Gera uma proposta de contrato congelada com hash SHA-256 e publica na conversa.
 */
export const criarContrato = async (req, res) => {
  try {
    const {
      conversa_id,
      modelo_id,
      tipo_contrato,
      finalidade_fechamento,
      valor_final,
      prazo_meses_ou_dias,
      unidade_prazo,
      garantia_locaticia,
      inventario_mobilia,
      clausulas_extras,
    } = req.body || {};

    const conversaId = parseInteiroPositivo(conversa_id);
    if (!conversaId) {
      return res.status(400).json({ erro: 'Informe uma conversa_id válida.' });
    }
    if (!TIPOS_CONTRATO_VALIDOS.has(tipo_contrato)) {
      return res.status(400).json({ erro: 'Tipo de contrato inválido.' });
    }
    if (!FINALIDADES_FECHAMENTO_VALIDAS.has(finalidade_fechamento)) {
      return res.status(400).json({ erro: 'Finalidade de fechamento deve ser "locacao" ou "venda".' });
    }
    if (!UNIDADES_PRAZO_VALIDAS.has(unidade_prazo)) {
      return res.status(400).json({ erro: 'Unidade do prazo deve ser "meses" ou "dias".' });
    }

    const valorNum = Number(valor_final);
    const prazoNum = Number(prazo_meses_ou_dias);
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      return res.status(400).json({ erro: 'O valor_final do contrato deve ser maior que zero.' });
    }
    if (!Number.isInteger(prazoNum) || prazoNum <= 0) {
      return res.status(400).json({ erro: 'O prazo_meses_ou_dias deve ser um número inteiro maior que zero.' });
    }

    const [conversas] = await pool.query(
      `SELECT
        c.id AS conversa_id,
        c.imovel_id,
        c.corretor_id,
        c.cliente_id,
        i.titulo AS imovel_titulo,
        i.endereco_resumido AS imovel_endereco_resumido,
        i.bairro AS imovel_bairro,
        i.regiao_cidade AS imovel_regiao_cidade,
        i.mobiliado AS imovel_mobiliado,
        co.nome AS corretor_nome,
        co.creci_numero,
        co.creci_uf,
        cl.nome AS cliente_nome
      FROM conversas c
      INNER JOIN imoveis i ON i.id = c.imovel_id
      INNER JOIN usuarios co ON co.id = c.corretor_id
      INNER JOIN usuarios cl ON cl.id = c.cliente_id
      WHERE c.id = ?`,
      [conversaId]
    );

    if (!conversas.length) {
      return res.status(404).json({ erro: 'Conversa não encontrada para vincular o contrato.' });
    }

    const ctx = conversas[0];
    if (Number(ctx.corretor_id) !== Number(req.usuario.id)) {
      return res.status(403).json({
        erro: 'Apenas o corretor participante desta conversa pode enviar propostas de contrato.',
      });
    }

    // Trava jurídica (b): Locação por temporada <= 90 dias e inventário obrigatório se mobiliado (Lei 8.245/91, art. 48)
    const inventarioLimpo =
      typeof inventario_mobilia === 'string' ? inventario_mobilia.trim() : '';

    if (tipo_contrato === 'locacao_temporada') {
      if (unidade_prazo !== 'dias' || prazoNum > 90) {
        return res.status(400).json({
          erro: 'Locação por temporada exige prazo em dias de no máximo 90 dias (Lei nº 8.245/91, art. 48).',
        });
      }
      if (Number(ctx.imovel_mobiliado) === 1 && !inventarioLimpo) {
        return res.status(400).json({
          erro: 'Para locação por temporada em imóvel mobiliado, o inventário de mobília e utensílios é obrigatório (Lei nº 8.245/91, art. 48, parágrafo único).',
        });
      }
    }

    // Trava jurídica (c): Garantia locatícia única (Lei 8.245/91, art. 37, parágrafo único)
    let garantiaFinal = 'nenhuma';
    if (finalidade_fechamento === 'locacao') {
      if (
        typeof garantia_locaticia !== 'string' ||
        !GARANTIAS_LOCATICIAS_VALIDAS.includes(garantia_locaticia)
      ) {
        return res.status(400).json({
          erro: 'Em locações, selecione exatamente uma garantia locatícia válida (nenhuma, caucao_3x, fiador, seguro_fianca ou cessao_fiduciaria). A cumulação é proibida pelo art. 37, parágrafo único, da Lei nº 8.245/91.',
        });
      }
      garantiaFinal = garantia_locaticia;
    }

    // Busca template escolhido ou oficial padrão
    let corpoTemplate = TEMPLATES_PADRAO_FALLBACK[tipo_contrato];
    const modeloIdNum = modelo_id ? parseInteiroPositivo(modelo_id) : null;

    if (modelo_id !== undefined && modelo_id !== null && modelo_id !== '' && !modeloIdNum) {
      return res.status(400).json({ erro: 'modelo_id inválido.' });
    }

    if (modeloIdNum) {
      const [modelos] = await pool.query(
        `SELECT id, corpo_template
         FROM modelos_contrato
         WHERE id = ? AND (corretor_id IS NULL OR corretor_id = ?)`,
        [modeloIdNum, req.usuario.id]
      );
      if (!modelos.length) {
        return res.status(404).json({
          erro: 'Modelo de contrato não encontrado ou não pertence a este corretor.',
        });
      }
      corpoTemplate = modelos[0].corpo_template;
    } else {
      const [modelosOficiais] = await pool.query(
        `SELECT id, corpo_template
         FROM modelos_contrato
         WHERE corretor_id IS NULL AND tipo_contrato = ?
         ORDER BY id ASC
         LIMIT 1`,
        [tipo_contrato]
      );
      if (modelosOficiais.length) {
        corpoTemplate = modelosOficiais[0].corpo_template;
      }
    }

    const imovelEndereco = [
      ctx.imovel_endereco_resumido,
      ctx.imovel_bairro,
      ctx.imovel_regiao_cidade,
    ]
      .filter(Boolean)
      .join(', ');

    const { texto_congelado, hash_sha256 } = montarTextoContratoEHash({
      corpoTemplate,
      corretorNome: ctx.corretor_nome,
      creciNumero: ctx.creci_numero,
      creciUf: ctx.creci_uf,
      clienteNome: ctx.cliente_nome,
      imovelTitulo: ctx.imovel_titulo,
      imovelEndereco,
      valorFinal: valorNum,
      prazo: prazoNum,
      unidadePrazo: unidade_prazo,
      garantiaLocaticia: garantiaFinal,
      inventarioMobilia: inventarioLimpo,
      clausulasExtras: clausulas_extras,
      tipoContrato: tipo_contrato,
      finalidadeFechamento: finalidade_fechamento,
    });

    const [insertContrato] = await pool.query(
      `INSERT INTO contratos (
        conversa_id, imovel_id, corretor_id, cliente_id,
        tipo_contrato, finalidade_fechamento, valor_final,
        prazo_meses_ou_dias, unidade_prazo, garantia_locaticia,
        inventario_mobilia, texto_congelado, hash_sha256,
        assinatura_corretor_tipo, assinatura_cliente_tipo, status_contrato
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendente', 'pendente', 'aguardando_assinaturas')`,
      [
        conversaId,
        ctx.imovel_id,
        ctx.corretor_id,
        ctx.cliente_id,
        tipo_contrato,
        finalidade_fechamento,
        valorNum,
        prazoNum,
        unidade_prazo,
        garantiaFinal,
        inventarioLimpo || null,
        texto_congelado,
        hash_sha256,
      ]
    );

    const contratoId = insertContrato.insertId;

    const resumoChat = `Proposta de contrato enviada — Valor: ${formatarValorBRL(valorNum)} • Prazo: ${prazoNum} ${unidade_prazo}${
      finalidade_fechamento === 'locacao'
        ? ` • Garantia única: ${GARANTIAS_ROTULOS[garantiaFinal] || garantiaFinal}`
        : ''
    }.`;

    await pool.query(
      `INSERT INTO mensagens (conversa_id, remetente_id, tipo_mensagem, conteudo, contrato_id, lida)
       VALUES (?, ?, 'proposta_contrato', ?, ?, 0)`,
      [conversaId, req.usuario.id, resumoChat, contratoId]
    );

    await pool.query(`UPDATE conversas SET atualizado_em = NOW() WHERE id = ?`, [conversaId]);

    return res.status(201).json({
      contrato: {
        id: contratoId,
        conversa_id: conversaId,
        imovel_id: ctx.imovel_id,
        corretor_id: ctx.corretor_id,
        cliente_id: ctx.cliente_id,
        tipo_contrato,
        finalidade_fechamento,
        valor_final: valorNum,
        prazo_meses_ou_dias: prazoNum,
        unidade_prazo,
        garantia_locaticia: garantiaFinal,
        inventario_mobilia: inventarioLimpo || null,
        texto_congelado,
        hash_sha256,
        assinatura_corretor_tipo: 'pendente',
        assinatura_cliente_tipo: 'pendente',
        status_contrato: 'aguardando_assinaturas',
      },
    });
  } catch (erro) {
    console.error('Erro ao criar proposta de contrato:', erro);
    return res.status(500).json({ erro: 'Erro interno ao gerar proposta de contrato.' });
  }
};

/**
 * GET /contratos/:id
 * Retorna os detalhes completos de um contrato somente para suas partes signatárias.
 */
export const obterContratoPorId = async (req, res) => {
  try {
    const contratoId = parseInteiroPositivo(req.params.id);
    if (!contratoId) {
      return res.status(400).json({ erro: 'ID de contrato inválido.' });
    }

    const [contratos] = await pool.query(
      `SELECT
        ct.*,
        i.titulo AS imovel_titulo,
        i.capa_url AS imovel_capa_url,
        i.status_imovel,
        i.regiao_cidade AS imovel_regiao_cidade,
        i.bairro AS imovel_bairro,
        i.endereco_resumido AS imovel_endereco_resumido,
        co.nome AS corretor_nome,
        co.email AS corretor_email,
        co.creci_numero,
        co.creci_uf,
        cl.nome AS cliente_nome,
        cl.email AS cliente_email
      FROM contratos ct
      INNER JOIN imoveis i ON i.id = ct.imovel_id
      INNER JOIN usuarios co ON co.id = ct.corretor_id
      INNER JOIN usuarios cl ON cl.id = ct.cliente_id
      WHERE ct.id = ?`,
      [contratoId]
    );

    if (!contratos.length) {
      return res.status(404).json({ erro: 'Contrato não encontrado.' });
    }

    const contrato = contratos[0];
    const usuarioId = req.usuario.id;

    if (
      Number(contrato.corretor_id) !== Number(usuarioId) &&
      Number(contrato.cliente_id) !== Number(usuarioId)
    ) {
      return res.status(403).json({
        erro: 'Acesso negado. Apenas o corretor e o cliente deste contrato podem visualizá-lo.',
      });
    }

    return res.status(200).json({ contrato });
  } catch (erro) {
    console.error('Erro ao buscar contrato:', erro);
    return res.status(500).json({ erro: 'Erro interno ao buscar contrato.' });
  }
};

const removerArquivoSilencioso = (arquivo) => {
  if (arquivo?.path && fs.existsSync(arquivo.path)) {
    try {
      fs.unlinkSync(arquivo.path);
    } catch {
      // ignora erro de remoção temporária
    }
  }
};

/**
 * POST /contratos/:id/assinar
 * Registra assinatura digital via Canvas SHA-256 ou upload de PDF assinado pelo Gov.br (ITI).
 * Ao completar as duas assinaturas, conclui o contrato e atualiza o status do imóvel.
 */
export const assinarContrato = async (req, res) => {
  try {
    const contratoId = parseInteiroPositivo(req.params.id);
    if (!contratoId) {
      removerArquivoSilencioso(req.file);
      return res.status(400).json({ erro: 'ID de contrato inválido.' });
    }

    const [contratos] = await pool.query(`SELECT * FROM contratos WHERE id = ?`, [contratoId]);
    if (!contratos.length) {
      removerArquivoSilencioso(req.file);
      return res.status(404).json({ erro: 'Contrato não encontrado.' });
    }

    const contrato = contratos[0];
    const usuarioId = req.usuario.id;
    const ehCorretor = Number(contrato.corretor_id) === Number(usuarioId);
    const ehCliente = Number(contrato.cliente_id) === Number(usuarioId);

    if (!ehCorretor && !ehCliente) {
      removerArquivoSilencioso(req.file);
      return res.status(403).json({
        erro: 'Acesso negado. Apenas o corretor e o cliente do contrato podem assiná-lo.',
      });
    }

    if (contrato.status_contrato === 'cancelado') {
      removerArquivoSilencioso(req.file);
      return res.status(400).json({ erro: 'Este contrato foi cancelado e não pode ser assinado.' });
    }

    const assinaturaAtualParte = ehCorretor
      ? contrato.assinatura_corretor_tipo
      : contrato.assinatura_cliente_tipo;

    if (assinaturaAtualParte && assinaturaAtualParte !== 'pendente') {
      removerArquivoSilencioso(req.file);
      return res.status(400).json({ erro: 'Você já registrou sua assinatura neste contrato.' });
    }

    const { tipo_assinatura, assinatura_dados, aceite_juridico } = req.body || {};
    let dadosAssinatura = '';

    if (tipo_assinatura === 'canvas') {
      const aceiteConfirmado = aceite_juridico === true || aceite_juridico === 'true';
      if (!aceiteConfirmado) {
        return res.status(400).json({
          erro: 'É obrigatório confirmar o aceite expresso de validade jurídica (MP nº 2.200-2/2001).',
        });
      }

      if (
        typeof assinatura_dados !== 'string' ||
        !assinatura_dados.startsWith('data:image/png;base64,') ||
        assinatura_dados.length < 30
      ) {
        return res.status(400).json({
          erro: 'Assinatura em canvas inválida. Envie uma imagem PNG em base64 (data:image/png;base64,...).',
        });
      }
      dadosAssinatura = assinatura_dados;
    } else if (tipo_assinatura === 'govbr_iti') {
      if (req.file) {
        const ext = path.extname(req.file.originalname || req.file.filename || '').toLowerCase();
        if (ext !== '.pdf') {
          removerArquivoSilencioso(req.file);
          return res.status(400).json({
            erro: 'Para assinatura oficial Gov.br, envie apenas um arquivo no formato PDF (.pdf).',
          });
        }
        dadosAssinatura = `/uploads/${req.file.filename}`;
      } else if (
        typeof assinatura_dados === 'string' &&
        assinatura_dados.trim().toLowerCase().endsWith('.pdf')
      ) {
        dadosAssinatura = assinatura_dados.trim();
      } else {
        return res.status(400).json({
          erro: 'Envie o arquivo PDF assinado pelo Gov.br (assinador.iti.br) no formato .pdf.',
        });
      }
    } else {
      removerArquivoSilencioso(req.file);
      return res.status(400).json({
        erro: 'Modalidade de assinatura inválida. Informe "canvas" ou "govbr_iti".',
      });
    }

    const ipBruto = req.ip || req.headers?.['x-forwarded-for'] || '127.0.0.1';
    const ipAssinante = String(ipBruto).slice(0, 64);

    if (ehCorretor) {
      await pool.query(
        `UPDATE contratos
         SET assinatura_corretor_tipo = ?,
             assinatura_corretor_dados = ?,
             assinatura_corretor_ip = ?,
             assinatura_corretor_em = NOW()
         WHERE id = ?`,
        [tipo_assinatura, dadosAssinatura, ipAssinante, contratoId]
      );
    } else {
      await pool.query(
        `UPDATE contratos
         SET assinatura_cliente_tipo = ?,
             assinatura_cliente_dados = ?,
             assinatura_cliente_ip = ?,
             assinatura_cliente_em = NOW()
         WHERE id = ?`,
        [tipo_assinatura, dadosAssinatura, ipAssinante, contratoId]
      );
    }

    const novoCorretorTipo = ehCorretor ? tipo_assinatura : contrato.assinatura_corretor_tipo;
    const novoClienteTipo = ehCliente ? tipo_assinatura : contrato.assinatura_cliente_tipo;
    const ambasAssinadas =
      novoCorretorTipo &&
      novoCorretorTipo !== 'pendente' &&
      novoClienteTipo &&
      novoClienteTipo !== 'pendente';

    let statusFinalContrato = contrato.status_contrato;
    let novoStatusImovel = null;

    if (ambasAssinadas) {
      statusFinalContrato = 'assinado_concluido';
      novoStatusImovel = contrato.finalidade_fechamento === 'venda' ? 'vendido' : 'locado';

      await pool.query(`UPDATE contratos SET status_contrato = 'assinado_concluido' WHERE id = ?`, [
        contratoId,
      ]);
      await pool.query(`UPDATE imoveis SET status_imovel = ? WHERE id = ?`, [
        novoStatusImovel,
        contrato.imovel_id,
      ]);

      const msgSistema = `Contrato #${contratoId} concluído com dupla assinatura digital! Status do imóvel atualizado automaticamente para "${novoStatusImovel}". Hash SHA-256: ${contrato.hash_sha256}`;

      await pool.query(
        `INSERT INTO mensagens (conversa_id, remetente_id, tipo_mensagem, conteudo, contrato_id, lida)
         VALUES (?, ?, 'sistema', ?, ?, 0)`,
        [contrato.conversa_id, usuarioId, msgSistema, contratoId]
      );
      await pool.query(`UPDATE conversas SET atualizado_em = NOW() WHERE id = ?`, [
        contrato.conversa_id,
      ]);
    }

    return res.status(200).json({
      mensagem: ambasAssinadas
        ? 'Assinatura registrada! Ambas as partes assinaram e o imóvel foi atualizado com sucesso.'
        : 'Assinatura registrada com sucesso. Aguardando a assinatura da outra parte.',
      concluido: Boolean(ambasAssinadas),
      novo_status_imovel: novoStatusImovel,
      contrato: {
        id: contratoId,
        status_contrato: statusFinalContrato,
        assinatura_corretor_tipo: novoCorretorTipo,
        assinatura_cliente_tipo: novoClienteTipo,
        hash_sha256: contrato.hash_sha256,
      },
    });
  } catch (erro) {
    removerArquivoSilencioso(req.file);
    console.error('Erro ao registrar assinatura do contrato:', erro);
    return res.status(500).json({ erro: 'Erro interno ao registrar assinatura do contrato.' });
  }
};

export default {
  montarTextoContratoEHash,
  listarModelosContrato,
  criarModeloContrato,
  excluirModeloContrato,
  criarContrato,
  obterContratoPorId,
  assinarContrato,
};
