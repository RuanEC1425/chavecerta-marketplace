import pool from '../db/mysql.js';
import { calcularScoreImovel } from '../utils/scoreVisibilidade.js';

const FINALIDADES_VALIDAS = new Set(['locacao', 'venda', 'ambos']);
const TIPOS_VALIDOS = new Set([
  'casa',
  'apartamento',
  'kitnet',
  'quarto',
  'comercial',
  'chacara_sitio',
]);
const ZONAS_VALIDAS = new Set(['urbano', 'rural']);
const STATUS_VALIDOS = new Set(['disponivel', 'locado', 'vendido']);
const CATEGORIAS_MIDIA = new Set(['foto', 'video', 'doc_imovel', 'doc_proprietario']);

// Whitelist fechada de ordenação para evitar SQL injection em ORDER BY
const ORDENS_IMOVEIS = {
  score_desc: 'i.destaque DESC, i.score_visibilidade DESC, i.criado_em DESC',
  preco_asc: 'COALESCE(i.valor_locacao, i.valor_venda) ASC, i.id DESC',
  preco_desc: 'COALESCE(i.valor_locacao, i.valor_venda) DESC, i.id DESC',
  nota_desc: 'nota_imovel_geral DESC, i.score_visibilidade DESC, i.criado_em DESC',
  recentes: 'i.criado_em DESC, i.id DESC',
  asc: 'i.titulo ASC, i.id DESC',
  desc: 'i.titulo DESC, i.id DESC',
};

const parseDecimalPositivo = (valor) => {
  if (valor === undefined || valor === null || valor === '') return null;
  const num = Number(valor);
  if (!Number.isFinite(num) || num <= 0) return NaN;
  return num;
};

const parseInteiroNaoNegativo = (valor, fallback = 0) => {
  if (valor === undefined || valor === null || valor === '') return fallback;
  const num = Number(valor);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.trunc(num);
};

const normalizarImovelRow = (row) => {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    usuario_id: Number(row.usuario_id),
    valor_locacao: row.valor_locacao !== null && row.valor_locacao !== undefined ? Number(row.valor_locacao) : null,
    valor_venda: row.valor_venda !== null && row.valor_venda !== undefined ? Number(row.valor_venda) : null,
    quartos: Number(row.quartos || 0),
    banheiros: Number(row.banheiros || 0),
    area_m2: row.area_m2 !== null && row.area_m2 !== undefined ? Number(row.area_m2) : null,
    mobiliado: Number(row.mobiliado || 0),
    autorizacao_anuncio: Number(row.autorizacao_anuncio || 0),
    score_visibilidade: Number(row.score_visibilidade || 0),
    destaque: Number(row.destaque || 0),
    nota_corretor: Number(row.nota_corretor || 0),
    nota_imovel_geral: Number(row.nota_imovel_geral || 0),
    nota_usuarios: Number(row.nota_usuarios || 0),
    nota_corretores_regiao: Number(row.nota_corretores_regiao || 0),
    total_avaliacoes: Number(row.total_avaliacoes || 0),
    qtd_fotos: Number(row.qtd_fotos || 0),
    qtd_videos: Number(row.qtd_videos || 0),
    tem_doc_imovel: Boolean(Number(row.tem_doc_imovel || 0)),
    tem_doc_proprietario: Boolean(Number(row.tem_doc_proprietario || 0)),
  };
};

const SELECT_IMOVEL_ENRIQUECIDO = `
  SELECT
    i.*,
    u.nome AS anunciante_nome,
    u.papel AS anunciante_papel,
    u.creci_numero,
    u.creci_uf,
    ROUND(COALESCE(av_c.nota_corretor, 0), 2) AS nota_corretor,
    ROUND(COALESCE(av_i.nota_imovel_geral, 0), 2) AS nota_imovel_geral,
    ROUND(COALESCE(av_i.nota_usuarios, 0), 2) AS nota_usuarios,
    ROUND(COALESCE(av_i.nota_corretores_regiao, 0), 2) AS nota_corretores_regiao,
    COALESCE(av_i.total_avaliacoes, 0) AS total_avaliacoes,
    COALESCE(m.qtd_fotos, 0) AS qtd_fotos,
    COALESCE(m.qtd_videos, 0) AS qtd_videos,
    COALESCE(m.tem_doc_imovel, 0) AS tem_doc_imovel,
    COALESCE(m.tem_doc_proprietario, 0) AS tem_doc_proprietario
  FROM imoveis i
  INNER JOIN usuarios u ON u.id = i.usuario_id
  LEFT JOIN (
    SELECT
      corretor_id,
      AVG(nota) AS nota_corretor
    FROM avaliacoes_corretores
    GROUP BY corretor_id
  ) av_c ON av_c.corretor_id = i.usuario_id
  LEFT JOIN (
    SELECT
      imovel_id,
      AVG(nota) AS nota_imovel_geral,
      AVG(CASE WHEN tipo_avaliador = 'usuario' THEN nota END) AS nota_usuarios,
      AVG(CASE WHEN tipo_avaliador = 'corretor_regiao' THEN nota END) AS nota_corretores_regiao,
      COUNT(*) AS total_avaliacoes
    FROM avaliacoes_imoveis
    GROUP BY imovel_id
  ) av_i ON av_i.imovel_id = i.id
  LEFT JOIN (
    SELECT
      imovel_id,
      SUM(CASE WHEN categoria = 'foto' THEN 1 ELSE 0 END) AS qtd_fotos,
      SUM(CASE WHEN categoria = 'video' THEN 1 ELSE 0 END) AS qtd_videos,
      MAX(CASE WHEN categoria = 'doc_imovel' THEN 1 ELSE 0 END) AS tem_doc_imovel,
      MAX(CASE WHEN categoria = 'doc_proprietario' THEN 1 ELSE 0 END) AS tem_doc_proprietario
    FROM imovel_midias_docs
    GROUP BY imovel_id
  ) m ON m.imovel_id = i.id
`;

const recalcularEPersistirScore = async (imovelId) => {
  const [rowsImovel] = await pool.query(
    `SELECT
       i.id,
       i.autorizacao_anuncio,
       i.capa_url,
       u.papel AS anunciante_papel,
       u.creci_numero,
       u.creci_uf
     FROM imoveis i
     INNER JOIN usuarios u ON u.id = i.usuario_id
     WHERE i.id = ?
     LIMIT 1`,
    [imovelId]
  );

  if (!rowsImovel.length) return null;
  const info = rowsImovel[0];

  const [rowsContagem] = await pool.query(
    `SELECT
       SUM(CASE WHEN categoria = 'foto' THEN 1 ELSE 0 END) AS qtd_fotos,
       SUM(CASE WHEN categoria = 'video' THEN 1 ELSE 0 END) AS qtd_videos,
       MAX(CASE WHEN categoria = 'doc_imovel' THEN 1 ELSE 0 END) AS tem_doc_imovel,
       MAX(CASE WHEN categoria = 'doc_proprietario' THEN 1 ELSE 0 END) AS tem_doc_proprietario
     FROM imovel_midias_docs
     WHERE imovel_id = ?`,
    [imovelId]
  );

  const cont = rowsContagem[0] || {};
  const qtdFotosMidia = Number(cont.qtd_fotos || 0);
  const qtdFotos = qtdFotosMidia > 0 ? qtdFotosMidia : (info.capa_url ? 1 : 0);

  const { score, destaque, detalhamento } = calcularScoreImovel({
    papelAnunciante: info.anunciante_papel,
    temCreciValido: Boolean(info.creci_numero && info.creci_uf),
    autorizacaoAnuncio: Number(info.autorizacao_anuncio) === 1,
    qtdFotos,
    qtdVideos: Number(cont.qtd_videos || 0),
    temDocImovel: Number(cont.tem_doc_imovel || 0) === 1,
    temDocProprietario: Number(cont.tem_doc_proprietario || 0) === 1,
  });

  await pool.query(
    'UPDATE imoveis SET score_visibilidade = ?, destaque = ? WHERE id = ?',
    [score, destaque, imovelId]
  );

  return { score_visibilidade: score, destaque, detalhamento };
};

const validarPayloadImovel = (body, papelUsuario, isAtualizacao = false, atual = null) => {
  if (!body || typeof body !== 'object') {
    return { erro: 'Corpo da requisição inválido ou vazio.' };
  }

  const titulo = body.titulo !== undefined ? String(body.titulo).trim() : (atual?.titulo ?? '');
  const descricao = body.descricao !== undefined ? String(body.descricao).trim() : (atual?.descricao ?? '');
  const finalidade = body.finalidade !== undefined
    ? String(body.finalidade).trim().toLowerCase()
    : (atual?.finalidade ?? '');
  const tipo = body.tipo !== undefined ? String(body.tipo).trim().toLowerCase() : (atual?.tipo ?? '');
  const zona = body.zona !== undefined ? String(body.zona).trim().toLowerCase() : (atual?.zona ?? 'urbano');
  const regiaoCidade = body.regiao_cidade !== undefined
    ? String(body.regiao_cidade).trim()
    : (atual?.regiao_cidade ?? '');
  const bairro = body.bairro !== undefined ? String(body.bairro).trim() : (atual?.bairro ?? '');
  const enderecoResumido = body.endereco_resumido !== undefined
    ? (String(body.endereco_resumido).trim() || null)
    : (atual?.endereco_resumido ?? null);

  if (!titulo || !descricao || !regiaoCidade || !bairro) {
    return {
      erro: 'Título, descrição, região/cidade e bairro são obrigatórios.',
    };
  }

  if (!FINALIDADES_VALIDAS.has(finalidade)) {
    return {
      erro: 'Finalidade inválida. Escolha entre: locacao, venda ou ambos.',
    };
  }

  if (!TIPOS_VALIDOS.has(tipo)) {
    return {
      erro: 'Tipo de imóvel inválido. Escolha entre: casa, apartamento, kitnet, quarto, comercial ou chacara_sitio.',
    };
  }

  if (!ZONAS_VALIDAS.has(zona)) {
    return { erro: 'Zona inválida. Escolha entre: urbano ou rural.' };
  }

  const statusImovel = body.status_imovel !== undefined
    ? String(body.status_imovel).trim().toLowerCase()
    : (atual?.status_imovel ?? 'disponivel');

  if (!STATUS_VALIDOS.has(statusImovel)) {
    return { erro: 'Status inválido. Escolha entre: disponivel, locado ou vendido.' };
  }

  const rawLoc = body.valor_locacao !== undefined ? body.valor_locacao : atual?.valor_locacao;
  const rawVen = body.valor_venda !== undefined ? body.valor_venda : atual?.valor_venda;

  let valorLocacao = finalidade === 'venda' ? null : parseDecimalPositivo(rawLoc);
  let valorVenda = finalidade === 'locacao' ? null : parseDecimalPositivo(rawVen);

  if (Number.isNaN(valorLocacao) || Number.isNaN(valorVenda)) {
    return { erro: 'Informe valores numéricos positivos válidos para o imóvel.' };
  }

  if ((finalidade === 'locacao' || finalidade === 'ambos') && (!valorLocacao || valorLocacao <= 0)) {
    return { erro: 'Informe um valor de locação maior que zero.' };
  }

  if ((finalidade === 'venda' || finalidade === 'ambos') && (!valorVenda || valorVenda <= 0)) {
    return { erro: 'Informe um valor de venda maior que zero.' };
  }

  const autorizacaoRaw = body.autorizacao_anuncio !== undefined
    ? body.autorizacao_anuncio
    : (isAtualizacao ? atual?.autorizacao_anuncio : false);
  const autorizacaoAnuncio = Boolean(
    autorizacaoRaw === true || autorizacaoRaw === 1 || autorizacaoRaw === '1' || autorizacaoRaw === 'true'
  ) ? 1 : 0;

  if (papelUsuario === 'corretor' && autorizacaoAnuncio !== 1) {
    return {
      erro: 'Corretores devem confirmar a autorização de anúncio do proprietário.',
    };
  }

  const quartos = parseInteiroNaoNegativo(
    body.quartos !== undefined ? body.quartos : atual?.quartos,
    0
  );
  const banheiros = parseInteiroNaoNegativo(
    body.banheiros !== undefined ? body.banheiros : atual?.banheiros,
    0
  );

  const areaBruta = body.area_m2 !== undefined ? body.area_m2 : atual?.area_m2;
  const areaM2 = areaBruta !== undefined && areaBruta !== null && areaBruta !== ''
    ? Number(areaBruta)
    : null;
  if (areaM2 !== null && (!Number.isFinite(areaM2) || areaM2 < 0)) {
    return { erro: 'Informe uma área em m² válida.' };
  }

  const mobiliadoRaw = body.mobiliado !== undefined ? body.mobiliado : atual?.mobiliado;
  const mobiliado = Boolean(
    mobiliadoRaw === true || mobiliadoRaw === 1 || mobiliadoRaw === '1' || mobiliadoRaw === 'true'
  ) ? 1 : 0;

  const contatoProprietario = body.contato_proprietario !== undefined
    ? (String(body.contato_proprietario || '').trim() || null)
    : (atual?.contato_proprietario ?? null);

  const capaUrl = body.capa_url !== undefined
    ? (String(body.capa_url || '').trim() || null)
    : (atual?.capa_url ?? null);

  return {
    dados: {
      titulo,
      descricao,
      finalidade,
      tipo,
      zona,
      valor_locacao: valorLocacao,
      valor_venda: valorVenda,
      regiao_cidade: regiaoCidade,
      bairro,
      endereco_resumido: enderecoResumido,
      quartos,
      banheiros,
      area_m2: areaM2,
      mobiliado,
      contato_proprietario: papelUsuario === 'corretor' ? null : contatoProprietario,
      autorizacao_anuncio: papelUsuario === 'corretor' ? autorizacaoAnuncio : 1,
      status_imovel: statusImovel,
      capa_url: capaUrl,
    },
  };
};

/**
 * GET /imoveis/filtros-opcoes
 * Retorna listas distintas de regiões e bairros cadastrados.
 */
export const listarOpcoesFiltros = async (_req, res, next) => {
  try {
    const [regioesRows] = await pool.query(
      `SELECT DISTINCT regiao_cidade
       FROM imoveis
       WHERE regiao_cidade IS NOT NULL AND TRIM(regiao_cidade) <> ''
       ORDER BY regiao_cidade ASC`
    );
    const [bairrosRows] = await pool.query(
      `SELECT DISTINCT bairro
       FROM imoveis
       WHERE bairro IS NOT NULL AND TRIM(bairro) <> ''
       ORDER BY bairro ASC`
    );

    return res.status(200).json({
      regioes: regioesRows.map((r) => r.regiao_cidade),
      bairros: bairrosRows.map((b) => b.bairro),
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /imoveis
 * Listagem com busca textual, filtros combinados, notas mínimas e ordenação segura.
 */
export const listarImoveis = async (req, res, next) => {
  try {
    const {
      busca = '',
      finalidade = '',
      tipo = '',
      zona = '',
      regiao = '',
      bairro = '',
      valor_min = '',
      valor_max = '',
      nota_imovel_min = '',
      nota_corretor_min = '',
      status_imovel = '',
      usuario_id = '',
      ordem = 'score_desc',
    } = req.query ?? {};

    const condicoes = [];
    const params = [];

    const buscaLimpa = String(busca).trim();
    if (buscaLimpa) {
      const padrao = `%${buscaLimpa}%`;
      condicoes.push(
        '(i.titulo LIKE ? OR i.descricao LIKE ? OR i.bairro LIKE ? OR i.regiao_cidade LIKE ? OR u.nome LIKE ?)'
      );
      params.push(padrao, padrao, padrao, padrao, padrao);
    }

    const finLimpa = String(finalidade).trim().toLowerCase();
    if (finLimpa === 'locacao' || finLimpa === 'venda') {
      condicoes.push("(i.finalidade = ? OR i.finalidade = 'ambos')");
      params.push(finLimpa);
    } else if (finLimpa === 'ambos') {
      condicoes.push('i.finalidade = ?');
      params.push(finLimpa);
    }

    const tipoLimpo = String(tipo).trim().toLowerCase();
    if (tipoLimpo && TIPOS_VALIDOS.has(tipoLimpo)) {
      condicoes.push('i.tipo = ?');
      params.push(tipoLimpo);
    }

    const zonaLimpa = String(zona).trim().toLowerCase();
    if (zonaLimpa && ZONAS_VALIDAS.has(zonaLimpa)) {
      condicoes.push('i.zona = ?');
      params.push(zonaLimpa);
    }

    const regiaoLimpa = String(regiao).trim();
    if (regiaoLimpa) {
      condicoes.push('i.regiao_cidade LIKE ?');
      params.push(`%${regiaoLimpa}%`);
    }

    const bairroLimpo = String(bairro).trim();
    if (bairroLimpo) {
      condicoes.push('i.bairro LIKE ?');
      params.push(`%${bairroLimpo}%`);
    }

    const statusLimpo = String(status_imovel).trim().toLowerCase();
    if (statusLimpo && STATUS_VALIDOS.has(statusLimpo)) {
      condicoes.push('i.status_imovel = ?');
      params.push(statusLimpo);
    }

    if (usuario_id !== '' && usuario_id !== undefined) {
      const uid = Number(usuario_id);
      if (Number.isInteger(uid) && uid > 0) {
        condicoes.push('i.usuario_id = ?');
        params.push(uid);
      }
    }

    const colunaPrecoFiltro = finLimpa === 'locacao'
      ? 'i.valor_locacao'
      : finLimpa === 'venda'
        ? 'i.valor_venda'
        : 'COALESCE(i.valor_locacao, i.valor_venda)';

    if (valor_min !== '' && valor_min !== undefined) {
      const vmin = Number(valor_min);
      if (Number.isFinite(vmin) && vmin >= 0) {
        condicoes.push(`${colunaPrecoFiltro} >= ?`);
        params.push(vmin);
      }
    }

    if (valor_max !== '' && valor_max !== undefined) {
      const vmax = Number(valor_max);
      if (Number.isFinite(vmax) && vmax >= 0) {
        condicoes.push(`${colunaPrecoFiltro} <= ?`);
        params.push(vmax);
      }
    }

    const havingCondicoes = [];
    const havingParams = [];

    if (nota_imovel_min !== '' && nota_imovel_min !== undefined) {
      const nImovelMin = Number(nota_imovel_min);
      if (Number.isFinite(nImovelMin) && nImovelMin > 0) {
        havingCondicoes.push('nota_imovel_geral >= ?');
        havingParams.push(nImovelMin);
      }
    }

    if (nota_corretor_min !== '' && nota_corretor_min !== undefined) {
      const nCorretorMin = Number(nota_corretor_min);
      if (Number.isFinite(nCorretorMin) && nCorretorMin > 0) {
        havingCondicoes.push('nota_corretor >= ?');
        havingParams.push(nCorretorMin);
      }
    }

    const whereSql = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
    const havingSql = havingCondicoes.length ? `HAVING ${havingCondicoes.join(' AND ')}` : '';
    const orderSql = ORDENS_IMOVEIS[String(ordem)] || ORDENS_IMOVEIS.score_desc;

    const sql = `
      ${SELECT_IMOVEL_ENRIQUECIDO}
      ${whereSql}
      ${havingSql}
      ORDER BY ${orderSql}
    `;

    const [rows] = await pool.query(sql, [...params, ...havingParams]);
    return res.status(200).json(rows.map(normalizarImovelRow));
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /imoveis/:id
 * Retorna detalhes completos do imóvel, mídias públicas, resumo/docs privados (apenas dono) e avaliações.
 */
export const buscarImovelPorId = async (req, res, next) => {
  try {
    const imovelId = Number(req.params.id);
    if (!Number.isInteger(imovelId) || imovelId <= 0) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const [rows] = await pool.query(
      `${SELECT_IMOVEL_ENRIQUECIDO} WHERE i.id = ? LIMIT 1`,
      [imovelId]
    );

    if (!rows.length) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const imovel = normalizarImovelRow(rows[0]);

    const [midiasRows] = await pool.query(
      `SELECT id, imovel_id, categoria, url_arquivo, titulo_arquivo, privado_validacao, criado_em
       FROM imovel_midias_docs
       WHERE imovel_id = ?
       ORDER BY criado_em ASC, id ASC`,
      [imovelId]
    );

    const midiasPublicas = midiasRows.filter(
      (m) => Number(m.privado_validacao) === 0 && (m.categoria === 'foto' || m.categoria === 'video')
    );

    const docsPrivados = midiasRows.filter(
      (m) => Number(m.privado_validacao) === 1 || m.categoria === 'doc_imovel' || m.categoria === 'doc_proprietario'
    );

    const temDocImovel = docsPrivados.some((d) => d.categoria === 'doc_imovel') || imovel.tem_doc_imovel;
    const temDocProprietario =
      docsPrivados.some((d) => d.categoria === 'doc_proprietario') || imovel.tem_doc_proprietario;

    const ehDono = Boolean(req.usuario && Number(req.usuario.id) === Number(imovel.usuario_id));

    // Privacidade rigorosa: visitantes não recebem url_arquivo de documentos privados
    const documentos = ehDono
      ? docsPrivados
      : { tem_doc_imovel: temDocImovel, tem_doc_proprietario: temDocProprietario };

    const [avaliacoesRows] = await pool.query(
      `SELECT
         ai.id,
         ai.imovel_id,
         ai.autor_id,
         ai.tipo_avaliador,
         ai.nota,
         ai.comentario,
         ai.verificado_negocio,
         ai.criado_em,
         u.nome AS autor_nome,
         u.papel AS autor_papel
       FROM avaliacoes_imoveis ai
       INNER JOIN usuarios u ON u.id = ai.autor_id
       WHERE ai.imovel_id = ?
       ORDER BY ai.criado_em DESC, ai.id DESC`,
      [imovelId]
    );

    return res.status(200).json({
      ...imovel,
      tem_doc_imovel: temDocImovel,
      tem_doc_proprietario: temDocProprietario,
      midias_publicas: midiasPublicas,
      documentos,
      avaliacoes: avaliacoesRows,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /imoveis
 * Cria um novo anúncio vinculado ao usuário autenticado (corretor ou proprietário).
 */
export const criarImovel = async (req, res, next) => {
  try {
    const { erro, dados } = validarPayloadImovel(req.body, req.usuario.papel, false);
    if (erro) {
      return res.status(400).json({ erro });
    }

    const [usuarioRows] = await pool.query(
      'SELECT id, papel, creci_numero, creci_uf FROM usuarios WHERE id = ? LIMIT 1',
      [req.usuario.id]
    );
    const anunciante = usuarioRows[0] || req.usuario;

    const { score, destaque } = calcularScoreImovel({
      papelAnunciante: anunciante.papel,
      temCreciValido: Boolean(anunciante.creci_numero && anunciante.creci_uf),
      autorizacaoAnuncio: dados.autorizacao_anuncio === 1,
      qtdFotos: dados.capa_url ? 1 : 0,
      qtdVideos: 0,
      temDocImovel: false,
      temDocProprietario: false,
    });

    const [resultado] = await pool.query(
      `INSERT INTO imoveis (
        usuario_id, titulo, descricao, finalidade, tipo, zona,
        valor_locacao, valor_venda, regiao_cidade, bairro, endereco_resumido,
        quartos, banheiros, area_m2, mobiliado, contato_proprietario,
        autorizacao_anuncio, status_imovel, score_visibilidade, destaque, capa_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.usuario.id,
        dados.titulo,
        dados.descricao,
        dados.finalidade,
        dados.tipo,
        dados.zona,
        dados.valor_locacao,
        dados.valor_venda,
        dados.regiao_cidade,
        dados.bairro,
        dados.endereco_resumido,
        dados.quartos,
        dados.banheiros,
        dados.area_m2,
        dados.mobiliado,
        dados.contato_proprietario,
        dados.autorizacao_anuncio,
        dados.status_imovel,
        score,
        destaque,
        dados.capa_url,
      ]
    );

    const novoId = resultado.insertId;

    if (dados.capa_url) {
      await pool.query(
        `INSERT INTO imovel_midias_docs (imovel_id, categoria, url_arquivo, titulo_arquivo, privado_validacao)
         VALUES (?, 'foto', ?, ?, 0)`,
        [novoId, dados.capa_url, 'Foto principal do anúncio']
      );
    }

    const [criadoRows] = await pool.query(
      `${SELECT_IMOVEL_ENRIQUECIDO} WHERE i.id = ? LIMIT 1`,
      [novoId]
    );

    const imovelCriado = criadoRows.length
      ? normalizarImovelRow(criadoRows[0])
      : {
          id: novoId,
          usuario_id: req.usuario.id,
          ...dados,
          score_visibilidade: score,
          destaque,
        };

    return res.status(201).json({
      ...imovelCriado,
      mensagem: 'Imóvel cadastrado com sucesso.',
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PUT /imoveis/:id
 * Atualiza um imóvel existente após validar existência e posse.
 */
export const atualizarImovel = async (req, res, next) => {
  try {
    const imovelId = Number(req.params.id);
    if (!Number.isInteger(imovelId) || imovelId <= 0) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const [existentes] = await pool.query(
      `SELECT i.*, u.papel AS anunciante_papel
       FROM imoveis i
       INNER JOIN usuarios u ON u.id = i.usuario_id
       WHERE i.id = ?
       LIMIT 1`,
      [imovelId]
    );

    if (!existentes.length) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const atual = existentes[0];
    if (Number(atual.usuario_id) !== Number(req.usuario.id)) {
      return res.status(403).json({
        erro: 'Você não tem permissão para editar este imóvel.',
      });
    }

    const { erro, dados } = validarPayloadImovel(req.body, req.usuario.papel, true, atual);
    if (erro) {
      return res.status(400).json({ erro });
    }

    await pool.query(
      `UPDATE imoveis SET
        titulo = ?,
        descricao = ?,
        finalidade = ?,
        tipo = ?,
        zona = ?,
        valor_locacao = ?,
        valor_venda = ?,
        regiao_cidade = ?,
        bairro = ?,
        endereco_resumido = ?,
        quartos = ?,
        banheiros = ?,
        area_m2 = ?,
        mobiliado = ?,
        contato_proprietario = ?,
        autorizacao_anuncio = ?,
        status_imovel = ?,
        capa_url = ?
      WHERE id = ?`,
      [
        dados.titulo,
        dados.descricao,
        dados.finalidade,
        dados.tipo,
        dados.zona,
        dados.valor_locacao,
        dados.valor_venda,
        dados.regiao_cidade,
        dados.bairro,
        dados.endereco_resumido,
        dados.quartos,
        dados.banheiros,
        dados.area_m2,
        dados.mobiliado,
        dados.contato_proprietario,
        dados.autorizacao_anuncio,
        dados.status_imovel,
        dados.capa_url,
        imovelId,
      ]
    );

    const scoreInfo = await recalcularEPersistirScore(imovelId);
    const [atualizadoRows] = await pool.query(
      `${SELECT_IMOVEL_ENRIQUECIDO} WHERE i.id = ? LIMIT 1`,
      [imovelId]
    );

    const imovelAtualizado = atualizadoRows.length
      ? normalizarImovelRow(atualizadoRows[0])
      : {
          ...atual,
          ...dados,
          score_visibilidade: scoreInfo?.score_visibilidade ?? atual.score_visibilidade,
          destaque: scoreInfo?.destaque ?? atual.destaque,
        };

    return res.status(200).json({
      ...imovelAtualizado,
      mensagem: 'Imóvel atualizado com sucesso.',
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /imoveis/:id
 * Remove um imóvel pertencente ao usuário autenticado.
 */
export const removerImovel = async (req, res, next) => {
  try {
    const imovelId = Number(req.params.id);
    if (!Number.isInteger(imovelId) || imovelId <= 0) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const [existentes] = await pool.query(
      'SELECT id, usuario_id FROM imoveis WHERE id = ? LIMIT 1',
      [imovelId]
    );

    if (!existentes.length) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    if (Number(existentes[0].usuario_id) !== Number(req.usuario.id)) {
      return res.status(403).json({
        erro: 'Você não tem permissão para remover este imóvel.',
      });
    }

    await pool.query('DELETE FROM imoveis WHERE id = ?', [imovelId]);
    return res.status(200).json({ mensagem: 'Imóvel removido com sucesso' });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /imoveis/:id/midias
 * Adiciona foto, vídeo ou documento privado e recalcula o score de visibilidade.
 */
export const adicionarMidia = async (req, res, next) => {
  try {
    const imovelId = Number(req.params.id);
    if (!Number.isInteger(imovelId) || imovelId <= 0) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const [existentes] = await pool.query(
      'SELECT id, usuario_id, capa_url FROM imoveis WHERE id = ? LIMIT 1',
      [imovelId]
    );

    if (!existentes.length) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const imovel = existentes[0];
    if (Number(imovel.usuario_id) !== Number(req.usuario.id)) {
      return res.status(403).json({
        erro: 'Você não tem permissão para enviar mídias para este imóvel.',
      });
    }

    const categoria = String(req.body?.categoria || '').trim().toLowerCase();
    if (!CATEGORIAS_MIDIA.has(categoria)) {
      return res.status(400).json({
        erro: 'Categoria de mídia inválida. Use: foto, video, doc_imovel ou doc_proprietario.',
      });
    }

    const urlArquivo = req.file
      ? `/uploads/${req.file.filename}`
      : String(req.body?.url_arquivo || '').trim();

    if (!urlArquivo) {
      return res.status(400).json({
        erro: 'Envie um arquivo válido ou informe uma URL de mídia/documento.',
      });
    }

    const tituloArquivo = String(
      req.body?.titulo_arquivo || req.file?.originalname || 'Arquivo do imóvel'
    ).trim();

    const privadoValidacao =
      categoria === 'doc_imovel' || categoria === 'doc_proprietario' ? 1 : 0;

    const [insertResult] = await pool.query(
      `INSERT INTO imovel_midias_docs
        (imovel_id, categoria, url_arquivo, titulo_arquivo, privado_validacao)
       VALUES (?, ?, ?, ?, ?)`,
      [imovelId, categoria, urlArquivo, tituloArquivo, privadoValidacao]
    );

    if (categoria === 'foto' && (!imovel.capa_url || !String(imovel.capa_url).trim())) {
      await pool.query('UPDATE imoveis SET capa_url = ? WHERE id = ?', [urlArquivo, imovelId]);
    }

    const scoreInfo = await recalcularEPersistirScore(imovelId);

    const midia = {
      id: insertResult.insertId,
      imovel_id: imovelId,
      categoria,
      url_arquivo: urlArquivo,
      titulo_arquivo: tituloArquivo,
      privado_validacao: privadoValidacao,
    };

    return res.status(201).json({
      mensagem: 'Mídia adicionada e score recalculado com sucesso.',
      midia,
      score_visibilidade: scoreInfo?.score_visibilidade ?? 0,
      destaque: scoreInfo?.destaque ?? 0,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /imoveis/:id/midias/:midiaId
 * Remove mídia/documento do imóvel (somente dono) e recalcula score.
 */
export const removerMidia = async (req, res, next) => {
  try {
    const imovelId = Number(req.params.id);
    const midiaId = Number(req.params.midiaId);

    if (!Number.isInteger(imovelId) || imovelId <= 0 || !Number.isInteger(midiaId) || midiaId <= 0) {
      return res.status(404).json({ erro: 'Mídia ou imóvel não encontrado.' });
    }

    const [imovelRows] = await pool.query(
      'SELECT id, usuario_id, capa_url FROM imoveis WHERE id = ? LIMIT 1',
      [imovelId]
    );
    if (!imovelRows.length) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const imovel = imovelRows[0];
    if (Number(imovel.usuario_id) !== Number(req.usuario.id)) {
      return res.status(403).json({
        erro: 'Você não tem permissão para remover mídias deste imóvel.',
      });
    }

    const [midiaRows] = await pool.query(
      'SELECT id, categoria, url_arquivo FROM imovel_midias_docs WHERE id = ? AND imovel_id = ? LIMIT 1',
      [midiaId, imovelId]
    );
    if (!midiaRows.length) {
      return res.status(404).json({ erro: 'Mídia não encontrada para este imóvel.' });
    }

    const midiaRemovida = midiaRows[0];
    await pool.query('DELETE FROM imovel_midias_docs WHERE id = ? AND imovel_id = ?', [
      midiaId,
      imovelId,
    ]);

    if (midiaRemovida.categoria === 'foto' && imovel.capa_url === midiaRemovida.url_arquivo) {
      const [proxFoto] = await pool.query(
        "SELECT url_arquivo FROM imovel_midias_docs WHERE imovel_id = ? AND categoria = 'foto' ORDER BY id ASC LIMIT 1",
        [imovelId]
      );
      await pool.query('UPDATE imoveis SET capa_url = ? WHERE id = ?', [
        proxFoto[0]?.url_arquivo || null,
        imovelId,
      ]);
    }

    const scoreInfo = await recalcularEPersistirScore(imovelId);

    return res.status(200).json({
      mensagem: 'Mídia removida com sucesso.',
      score_visibilidade: scoreInfo?.score_visibilidade ?? 0,
      destaque: scoreInfo?.destaque ?? 0,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /imoveis/:id/avaliacoes
 * Registra ou atualiza avaliação dupla (usuário ou corretor da região) bloqueando autoavaliação.
 */
export const avaliarImovel = async (req, res, next) => {
  try {
    const imovelId = Number(req.params.id);
    if (!Number.isInteger(imovelId) || imovelId <= 0) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const [imovelRows] = await pool.query(
      'SELECT id, usuario_id FROM imoveis WHERE id = ? LIMIT 1',
      [imovelId]
    );
    if (!imovelRows.length) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    if (Number(imovelRows[0].usuario_id) === Number(req.usuario.id)) {
      return res.status(400).json({
        erro: 'Você não pode avaliar um imóvel anunciado por você mesmo.',
      });
    }

    const nota = Number(req.body?.nota);
    if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
      return res.status(400).json({
        erro: 'A nota deve ser um número inteiro entre 1 e 5 estrelas.',
      });
    }

    const comentario = req.body?.comentario !== undefined
      ? String(req.body.comentario).trim() || null
      : null;

    const tipoAvaliador = req.usuario.papel === 'corretor' ? 'corretor_regiao' : 'usuario';

    const [verifRows] = await pool.query(
      `SELECT (
        EXISTS (
          SELECT 1 FROM conversas
          WHERE imovel_id = ? AND (corretor_id = ? OR cliente_id = ?)
        )
        OR
        EXISTS (
          SELECT 1 FROM contratos
          WHERE imovel_id = ? AND status_contrato = 'assinado_concluido' AND (corretor_id = ? OR cliente_id = ?)
        )
      ) AS verificado`,
      [imovelId, req.usuario.id, req.usuario.id, imovelId, req.usuario.id, req.usuario.id]
    );

    const verificadoNegocio = Number(verifRows[0]?.verificado || 0) === 1 ? 1 : 0;

    await pool.query(
      `INSERT INTO avaliacoes_imoveis
        (imovel_id, autor_id, tipo_avaliador, nota, comentario, verificado_negocio)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         tipo_avaliador = VALUES(tipo_avaliador),
         nota = VALUES(nota),
         comentario = VALUES(comentario),
         verificado_negocio = VALUES(verificado_negocio),
         criado_em = CURRENT_TIMESTAMP`,
      [imovelId, req.usuario.id, tipoAvaliador, nota, comentario, verificadoNegocio]
    );

    return res.status(201).json({
      mensagem: 'Avaliação registrada com sucesso.',
      avaliacao: {
        imovel_id: imovelId,
        autor_id: req.usuario.id,
        tipo_avaliador: tipoAvaliador,
        nota,
        comentario,
        verificado_negocio: verificadoNegocio,
      },
    });
  } catch (err) {
    return next(err);
  }
};

export default {
  listarOpcoesFiltros,
  listarImoveis,
  buscarImovelPorId,
  criarImovel,
  atualizarImovel,
  removerImovel,
  adicionarMidia,
  removerMidia,
  avaliarImovel,
};
