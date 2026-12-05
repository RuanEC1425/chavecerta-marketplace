import pool from '../db/mysql.js';

const ORDENS_CORRETORES = {
  nota_desc: 'nota_media DESC, total_avaliacoes DESC, u.nome ASC',
  imoveis_desc: 'total_negocios DESC, imoveis_fechados DESC, nota_media DESC',
  nome_asc: 'u.nome ASC',
};

const normalizarCorretorRow = (row) => {
  if (!row) return null;
  return {
    id: Number(row.id),
    nome: row.nome,
    email: row.email,
    papel: row.papel,
    creci_numero: row.creci_numero,
    creci_uf: row.creci_uf,
    regiao_atuacao: row.regiao_atuacao,
    bairros_atuacao: row.bairros_atuacao,
    bio: row.bio,
    foto_url: row.foto_url,
    telefone_contato: row.telefone_contato,
    whatsapp: row.whatsapp,
    instagram: row.instagram,
    criado_em: row.criado_em,
    nota_media: Number(row.nota_media || 0),
    total_avaliacoes: Number(row.total_avaliacoes || 0),
    imoveis_ativos: Number(row.imoveis_ativos || 0),
    imoveis_fechados: Number(row.imoveis_fechados || 0),
  };
};

/**
 * GET /corretores
 * Lista corretores com estatísticas de avaliações e imóveis ativos/fechados.
 */
export const listarCorretores = async (req, res, next) => {
  try {
    const {
      busca = '',
      regiao = '',
      nota_min = '',
      ordem = 'nota_desc',
    } = req.query ?? {};

    const condicoes = ["u.papel = 'corretor'"];
    const params = [];

    const buscaLimpa = String(busca).trim();
    if (buscaLimpa) {
      const padrao = `%${buscaLimpa}%`;
      condicoes.push(
        '(u.nome LIKE ? OR u.creci_numero LIKE ? OR u.bairros_atuacao LIKE ? OR u.regiao_atuacao LIKE ?)'
      );
      params.push(padrao, padrao, padrao, padrao);
    }

    const regiaoLimpa = String(regiao).trim();
    if (regiaoLimpa) {
      condicoes.push('u.regiao_atuacao LIKE ?');
      params.push(`%${regiaoLimpa}%`);
    }

    const havingCondicoes = [];
    const havingParams = [];
    if (nota_min !== '' && nota_min !== undefined) {
      const notaMinNum = Number(nota_min);
      if (Number.isFinite(notaMinNum) && notaMinNum > 0) {
        havingCondicoes.push('nota_media >= ?');
        havingParams.push(notaMinNum);
      }
    }

    const whereSql = `WHERE ${condicoes.join(' AND ')}`;
    const havingSql = havingCondicoes.length ? `HAVING ${havingCondicoes.join(' AND ')}` : '';
    const orderSql = ORDENS_CORRETORES[String(ordem)] || ORDENS_CORRETORES.nota_desc;

    const sql = `
      SELECT
        u.id,
        u.nome,
        u.email,
        u.papel,
        u.creci_numero,
        u.creci_uf,
        u.regiao_atuacao,
        u.bairros_atuacao,
        u.bio,
        u.foto_url,
        u.telefone_contato,
        u.whatsapp,
        u.instagram,
        u.criado_em,
        ROUND(COALESCE(av.nota_media, 0), 2) AS nota_media,
        COALESCE(av.total_avaliacoes, 0) AS total_avaliacoes,
        COALESCE(im.imoveis_ativos, 0) AS imoveis_ativos,
        COALESCE(im.imoveis_fechados, 0) AS imoveis_fechados,
        (COALESCE(im.imoveis_ativos, 0) + COALESCE(im.imoveis_fechados, 0)) AS total_negocios
      FROM usuarios u
      LEFT JOIN (
        SELECT
          corretor_id,
          AVG(nota) AS nota_media,
          COUNT(*) AS total_avaliacoes
        FROM avaliacoes_corretores
        GROUP BY corretor_id
      ) av ON av.corretor_id = u.id
      LEFT JOIN (
        SELECT
          usuario_id,
          SUM(CASE WHEN status_imovel = 'disponivel' THEN 1 ELSE 0 END) AS imoveis_ativos,
          SUM(CASE WHEN status_imovel IN ('locado', 'vendido') THEN 1 ELSE 0 END) AS imoveis_fechados
        FROM imoveis
        GROUP BY usuario_id
      ) im ON im.usuario_id = u.id
      ${whereSql}
      ${havingSql}
      ORDER BY ${orderSql}
    `;

    const [rows] = await pool.query(sql, [...params, ...havingParams]);
    return res.status(200).json(rows.map(normalizarCorretorRow));
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /corretores/:id
 * Retorna perfil social completo, estatísticas, imóveis disponíveis/negociados e mural de avaliações.
 */
export const buscarCorretorPorId = async (req, res, next) => {
  try {
    const corretorId = Number(req.params.id);
    if (!Number.isInteger(corretorId) || corretorId <= 0) {
      return res.status(404).json({ erro: 'Corretor não encontrado.' });
    }

    const [corretorRows] = await pool.query(
      `SELECT
        u.id,
        u.nome,
        u.email,
        u.papel,
        u.creci_numero,
        u.creci_uf,
        u.regiao_atuacao,
        u.bairros_atuacao,
        u.bio,
        u.foto_url,
        u.telefone_contato,
        u.whatsapp,
        u.instagram,
        u.criado_em,
        ROUND(COALESCE(av.nota_media, 0), 2) AS nota_media,
        COALESCE(av.total_avaliacoes, 0) AS total_avaliacoes,
        COALESCE(im.imoveis_ativos, 0) AS imoveis_ativos,
        COALESCE(im.imoveis_fechados, 0) AS imoveis_fechados
      FROM usuarios u
      LEFT JOIN (
        SELECT
          corretor_id,
          AVG(nota) AS nota_media,
          COUNT(*) AS total_avaliacoes
        FROM avaliacoes_corretores
        GROUP BY corretor_id
      ) av ON av.corretor_id = u.id
      LEFT JOIN (
        SELECT
          usuario_id,
          SUM(CASE WHEN status_imovel = 'disponivel' THEN 1 ELSE 0 END) AS imoveis_ativos,
          SUM(CASE WHEN status_imovel IN ('locado', 'vendido') THEN 1 ELSE 0 END) AS imoveis_fechados
        FROM imoveis
        GROUP BY usuario_id
      ) im ON im.usuario_id = u.id
      WHERE u.id = ? AND u.papel = 'corretor'
      LIMIT 1`,
      [corretorId]
    );

    if (!corretorRows.length) {
      return res.status(404).json({ erro: 'Corretor não encontrado.' });
    }

    const corretor = normalizarCorretorRow(corretorRows[0]);

    const [imoveisRows] = await pool.query(
      `SELECT
        id, usuario_id, titulo, finalidade, tipo, zona,
        valor_locacao, valor_venda, regiao_cidade, bairro,
        quartos, banheiros, area_m2, mobiliado,
        status_imovel, score_visibilidade, destaque, capa_url, criado_em
       FROM imoveis
       WHERE usuario_id = ?
       ORDER BY destaque DESC, score_visibilidade DESC, criado_em DESC`,
      [corretorId]
    );

    const imoveisDisponiveis = imoveisRows.filter((im) => im.status_imovel === 'disponivel');
    const imoveisNegociados = imoveisRows.filter(
      (im) => im.status_imovel === 'locado' || im.status_imovel === 'vendido'
    );

    const [avaliacoesRows] = await pool.query(
      `SELECT
         ac.id,
         ac.corretor_id,
         ac.autor_id,
         u.nome AS autor_nome,
         ac.papel_autor_snapshot,
         ac.verificado_negocio,
         ac.nota,
         ac.comentario,
         ac.criado_em
       FROM avaliacoes_corretores ac
       INNER JOIN usuarios u ON u.id = ac.autor_id
       WHERE ac.corretor_id = ?
       ORDER BY ac.criado_em DESC, ac.id DESC`,
      [corretorId]
    );

    return res.status(200).json({
      corretor,
      estatisticas: {
        nota_media: corretor.nota_media,
        total_avaliacoes: corretor.total_avaliacoes,
        imoveis_ativos: corretor.imoveis_ativos,
        imoveis_fechados: corretor.imoveis_fechados,
      },
      imoveis_disponiveis: imoveisDisponiveis,
      imoveis_negociados: imoveisNegociados,
      avaliacoes: avaliacoesRows,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PUT /corretores/perfil
 * Atualiza os dados do perfil social do usuário autenticado.
 */
export const atualizarPerfilCorretor = async (req, res, next) => {
  try {
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({ erro: 'Dados do perfil não informados.' });
    }

    const [atuais] = await pool.query(
      `SELECT id, nome, email, papel, creci_numero, creci_uf,
              regiao_atuacao, bairros_atuacao, bio, foto_url,
              telefone_contato, whatsapp, instagram, criado_em
       FROM usuarios
       WHERE id = ?
       LIMIT 1`,
      [req.usuario.id]
    );

    if (!atuais.length) {
      return res.status(404).json({ erro: 'Usuário não encontrado.' });
    }

    const atual = atuais[0];
    const nome = req.body.nome !== undefined ? String(req.body.nome).trim() : atual.nome;
    if (!nome) {
      return res.status(400).json({ erro: 'O nome profissional é obrigatório.' });
    }

    const normalizarTextoOpcional = (campo) => {
      if (req.body[campo] === undefined) return atual[campo];
      const limpo = String(req.body[campo] ?? '').trim();
      return limpo || null;
    };

    const bio = normalizarTextoOpcional('bio');
    const regiaoAtuacao = normalizarTextoOpcional('regiao_atuacao');
    const bairrosAtuacao = normalizarTextoOpcional('bairros_atuacao');
    const fotoUrl = normalizarTextoOpcional('foto_url');
    const telefoneContato = normalizarTextoOpcional('telefone_contato');
    const whatsapp = normalizarTextoOpcional('whatsapp');
    const instagram = normalizarTextoOpcional('instagram');

    await pool.query(
      `UPDATE usuarios SET
        nome = ?,
        bio = ?,
        regiao_atuacao = ?,
        bairros_atuacao = ?,
        foto_url = ?,
        telefone_contato = ?,
        whatsapp = ?,
        instagram = ?
       WHERE id = ?`,
      [
        nome,
        bio,
        regiaoAtuacao,
        bairrosAtuacao,
        fotoUrl,
        telefoneContato,
        whatsapp,
        instagram,
        req.usuario.id,
      ]
    );

    const [atualizados] = await pool.query(
      `SELECT id, nome, email, papel, creci_numero, creci_uf,
              regiao_atuacao, bairros_atuacao, bio, foto_url,
              telefone_contato, whatsapp, instagram, criado_em
       FROM usuarios
       WHERE id = ?
       LIMIT 1`,
      [req.usuario.id]
    );

    return res.status(200).json({
      mensagem: 'Perfil social atualizado com sucesso.',
      corretor: atualizados[0],
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /corretores/:id/avaliacoes
 * Registra ou atualiza recomendação/avaliação para um corretor, bloqueando autoavaliação.
 */
export const avaliarCorretor = async (req, res, next) => {
  try {
    const corretorId = Number(req.params.id);
    if (!Number.isInteger(corretorId) || corretorId <= 0) {
      return res.status(404).json({ erro: 'Corretor não encontrado.' });
    }

    if (corretorId === Number(req.usuario.id)) {
      return res.status(400).json({
        erro: 'Você não pode avaliar o seu próprio perfil profissional.',
      });
    }

    const [corretorRows] = await pool.query(
      "SELECT id, nome FROM usuarios WHERE id = ? AND papel = 'corretor' LIMIT 1",
      [corretorId]
    );

    if (!corretorRows.length) {
      return res.status(404).json({ erro: 'Corretor não encontrado.' });
    }

    const nota = Number(req.body?.nota);
    if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
      return res.status(400).json({
        erro: 'A nota deve ser um número inteiro entre 1 e 5 estrelas.',
      });
    }

    const comentario = String(req.body?.comentario ?? '').trim();
    if (!comentario) {
      return res.status(400).json({
        erro: 'O comentário é obrigatório para avaliar o corretor.',
      });
    }

    const [verifRows] = await pool.query(
      `SELECT (
        EXISTS (
          SELECT 1 FROM conversas
          WHERE (corretor_id = ? AND cliente_id = ?) OR (corretor_id = ? AND cliente_id = ?)
        )
        OR
        EXISTS (
          SELECT 1 FROM contratos
          WHERE (corretor_id = ? AND cliente_id = ?) OR (corretor_id = ? AND cliente_id = ?)
        )
      ) AS verificado`,
      [
        corretorId,
        req.usuario.id,
        req.usuario.id,
        corretorId,
        corretorId,
        req.usuario.id,
        req.usuario.id,
        corretorId,
      ]
    );

    const verificadoNegocio = Number(verifRows[0]?.verificado || 0) === 1 ? 1 : 0;
    const papelSnapshot = ['cliente', 'corretor', 'proprietario'].includes(req.usuario.papel)
      ? req.usuario.papel
      : 'cliente';

    await pool.query(
      `INSERT INTO avaliacoes_corretores
        (corretor_id, autor_id, papel_autor_snapshot, verificado_negocio, nota, comentario)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         papel_autor_snapshot = VALUES(papel_autor_snapshot),
         verificado_negocio = VALUES(verificado_negocio),
         nota = VALUES(nota),
         comentario = VALUES(comentario),
         criado_em = CURRENT_TIMESTAMP`,
      [corretorId, req.usuario.id, papelSnapshot, verificadoNegocio, nota, comentario]
    );

    return res.status(201).json({
      mensagem: 'Recomendação registrada com sucesso.',
      avaliacao: {
        corretor_id: corretorId,
        autor_id: req.usuario.id,
        papel_autor_snapshot: papelSnapshot,
        verificado_negocio: verificadoNegocio,
        nota,
        comentario,
      },
    });
  } catch (err) {
    return next(err);
  }
};

export default {
  listarCorretores,
  buscarCorretorPorId,
  atualizarPerfilCorretor,
  avaliarCorretor,
};
