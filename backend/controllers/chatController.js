import pool from '../db/mysql.js';

const parseInteiroPositivo = (valor) => {
  const num = Number(valor);
  return Number.isInteger(num) && num > 0 ? num : null;
};

/**
 * GET /conversas
 * Lista as conversas do usuário autenticado (corretor ou cliente),
 * ordenadas pela atualização mais recente.
 */
export const listarConversas = async (req, res) => {
  try {
    const usuarioId = req.usuario.id;

    const [rows] = await pool.query(
      `SELECT
        c.id,
        c.imovel_id,
        c.corretor_id,
        c.cliente_id,
        c.atualizado_em,
        i.titulo AS imovel_titulo,
        i.capa_url,
        i.status_imovel,
        i.finalidade AS imovel_finalidade,
        co.nome AS corretor_nome,
        co.creci_numero,
        co.creci_uf,
        cl.nome AS cliente_nome,
        CASE WHEN c.corretor_id = ? THEN cl.id ELSE co.id END AS contraparte_id,
        CASE WHEN c.corretor_id = ? THEN cl.nome ELSE co.nome END AS contraparte_nome,
        CASE WHEN c.corretor_id = ? THEN cl.papel ELSE co.papel END AS contraparte_papel,
        CASE WHEN c.corretor_id = ? THEN cl.foto_url ELSE co.foto_url END AS contraparte_foto,
        (
          SELECT m.conteudo
          FROM mensagens m
          WHERE m.conversa_id = c.id
          ORDER BY m.id DESC
          LIMIT 1
        ) AS ultima_mensagem,
        (
          SELECT m.criado_em
          FROM mensagens m
          WHERE m.conversa_id = c.id
          ORDER BY m.id DESC
          LIMIT 1
        ) AS ultima_mensagem_em,
        (
          SELECT COUNT(*)
          FROM mensagens m2
          WHERE m2.conversa_id = c.id
            AND m2.lida = 0
            AND m2.remetente_id <> ?
        ) AS nao_lidas
      FROM conversas c
      INNER JOIN imoveis i ON i.id = c.imovel_id
      INNER JOIN usuarios co ON co.id = c.corretor_id
      INNER JOIN usuarios cl ON cl.id = c.cliente_id
      WHERE c.corretor_id = ? OR c.cliente_id = ?
      ORDER BY c.atualizado_em DESC, c.id DESC`,
      [usuarioId, usuarioId, usuarioId, usuarioId, usuarioId, usuarioId, usuarioId]
    );

    const conversas = rows.map((row) => ({
      ...row,
      nao_lidas: Number(row.nao_lidas || 0),
    }));

    return res.status(200).json(conversas);
  } catch (erro) {
    console.error('Erro ao listar conversas:', erro);
    return res.status(500).json({ erro: 'Erro interno ao listar conversas.' });
  }
};

/**
 * POST /conversas
 * Inicia ou reaproveita uma conversa exclusiva com o corretor anunciante do imóvel.
 */
export const criarOuObterConversa = async (req, res) => {
  try {
    const imovelId = parseInteiroPositivo(req.body?.imovel_id);
    if (!imovelId) {
      return res.status(400).json({ erro: 'Informe um imovel_id válido para iniciar a conversa.' });
    }

    const mensagemInicial =
      typeof req.body?.mensagem_inicial === 'string' ? req.body.mensagem_inicial.trim() : '';

    const [imoveis] = await pool.query(
      `SELECT
        i.id,
        i.usuario_id,
        i.titulo,
        i.capa_url,
        i.status_imovel,
        u.papel AS dono_papel,
        u.nome AS corretor_nome,
        u.creci_numero,
        u.creci_uf
      FROM imoveis i
      INNER JOIN usuarios u ON u.id = i.usuario_id
      WHERE i.id = ?`,
      [imovelId]
    );

    if (!imoveis.length) {
      return res.status(404).json({ erro: 'Imóvel não encontrado.' });
    }

    const imovel = imoveis[0];

    if (imovel.dono_papel !== 'corretor') {
      return res.status(400).json({
        erro: 'Chat próprio é exclusivo para imóveis anunciados por corretores; utilize os contatos diretos do proprietário.',
      });
    }

    if (Number(imovel.usuario_id) === Number(req.usuario.id)) {
      return res.status(400).json({ erro: 'Você não pode iniciar chat consigo mesmo.' });
    }

    const corretorId = imovel.usuario_id;
    const clienteId = req.usuario.id;

    const [existentes] = await pool.query(
      `SELECT id, imovel_id, corretor_id, cliente_id, atualizado_em
       FROM conversas
       WHERE imovel_id = ? AND corretor_id = ? AND cliente_id = ?`,
      [imovelId, corretorId, clienteId]
    );

    if (existentes.length) {
      const conversaExistente = existentes[0];

      if (mensagemInicial) {
        await pool.query(
          `INSERT INTO mensagens (conversa_id, remetente_id, tipo_mensagem, conteudo, lida)
           VALUES (?, ?, 'texto', ?, 0)`,
          [conversaExistente.id, req.usuario.id, mensagemInicial]
        );
        await pool.query(`UPDATE conversas SET atualizado_em = NOW() WHERE id = ?`, [
          conversaExistente.id,
        ]);
      }

      return res.status(200).json({
        conversa: {
          ...conversaExistente,
          imovel_titulo: imovel.titulo,
          capa_url: imovel.capa_url,
          status_imovel: imovel.status_imovel,
          corretor_nome: imovel.corretor_nome,
          creci_numero: imovel.creci_numero,
          creci_uf: imovel.creci_uf,
        },
        criada: false,
      });
    }

    const [resultado] = await pool.query(
      `INSERT INTO conversas (imovel_id, corretor_id, cliente_id)
       VALUES (?, ?, ?)`,
      [imovelId, corretorId, clienteId]
    );

    const novaConversaId = resultado.insertId;

    if (mensagemInicial) {
      await pool.query(
        `INSERT INTO mensagens (conversa_id, remetente_id, tipo_mensagem, conteudo, lida)
         VALUES (?, ?, 'texto', ?, 0)`,
        [novaConversaId, req.usuario.id, mensagemInicial]
      );
    }

    return res.status(201).json({
      conversa: {
        id: novaConversaId,
        imovel_id: imovelId,
        corretor_id: corretorId,
        cliente_id: clienteId,
        imovel_titulo: imovel.titulo,
        capa_url: imovel.capa_url,
        status_imovel: imovel.status_imovel,
        corretor_nome: imovel.corretor_nome,
        creci_numero: imovel.creci_numero,
        creci_uf: imovel.creci_uf,
      },
      criada: true,
    });
  } catch (erro) {
    console.error('Erro ao criar ou recuperar conversa:', erro);
    return res.status(500).json({ erro: 'Erro interno ao iniciar conversa.' });
  }
};

/**
 * GET /conversas/:id/mensagens
 * Retorna os metadados da conversa e o histórico de mensagens (com resumo de contrato).
 */
export const listarMensagensConversa = async (req, res) => {
  try {
    const conversaId = parseInteiroPositivo(req.params.id);
    if (!conversaId) {
      return res.status(400).json({ erro: 'ID de conversa inválido.' });
    }

    const usuarioId = req.usuario.id;

    const [conversas] = await pool.query(
      `SELECT
        c.id,
        c.imovel_id,
        c.corretor_id,
        c.cliente_id,
        c.atualizado_em,
        i.titulo AS imovel_titulo,
        i.capa_url,
        i.status_imovel,
        i.finalidade AS imovel_finalidade,
        i.mobiliado AS imovel_mobiliado,
        co.nome AS corretor_nome,
        co.creci_numero,
        co.creci_uf,
        cl.nome AS cliente_nome,
        CASE WHEN c.corretor_id = ? THEN cl.nome ELSE co.nome END AS contraparte_nome,
        CASE WHEN c.corretor_id = ? THEN cl.papel ELSE co.papel END AS contraparte_papel
      FROM conversas c
      INNER JOIN imoveis i ON i.id = c.imovel_id
      INNER JOIN usuarios co ON co.id = c.corretor_id
      INNER JOIN usuarios cl ON cl.id = c.cliente_id
      WHERE c.id = ?`,
      [usuarioId, usuarioId, conversaId]
    );

    if (!conversas.length) {
      return res.status(404).json({ erro: 'Conversa não encontrada.' });
    }

    const conversa = conversas[0];

    if (
      Number(conversa.corretor_id) !== Number(usuarioId) &&
      Number(conversa.cliente_id) !== Number(usuarioId)
    ) {
      return res.status(403).json({
        erro: 'Acesso negado. Você não participa desta conversa.',
      });
    }

    await pool.query(
      `UPDATE mensagens
       SET lida = 1
       WHERE conversa_id = ? AND remetente_id <> ? AND lida = 0`,
      [conversaId, usuarioId]
    );

    const [rowsMensagens] = await pool.query(
      `SELECT
        m.id,
        m.conversa_id,
        m.remetente_id,
        u.nome AS remetente_nome,
        m.tipo_mensagem,
        m.conteudo,
        m.contrato_id,
        m.lida,
        m.criado_em,
        ct.id AS c_id,
        ct.tipo_contrato AS c_tipo_contrato,
        ct.finalidade_fechamento AS c_finalidade_fechamento,
        ct.valor_final AS c_valor_final,
        ct.garantia_locaticia AS c_garantia_locaticia,
        ct.status_contrato AS c_status_contrato,
        ct.assinatura_corretor_tipo AS c_assinatura_corretor_tipo,
        ct.assinatura_cliente_tipo AS c_assinatura_cliente_tipo
      FROM mensagens m
      INNER JOIN usuarios u ON u.id = m.remetente_id
      LEFT JOIN contratos ct ON ct.id = m.contrato_id
      WHERE m.conversa_id = ?
      ORDER BY m.criado_em ASC, m.id ASC`,
      [conversaId]
    );

    const mensagens = rowsMensagens.map((row) => {
      const msg = {
        id: row.id,
        conversa_id: row.conversa_id,
        remetente_id: row.remetente_id,
        remetente_nome: row.remetente_nome,
        tipo_mensagem: row.tipo_mensagem,
        conteudo: row.conteudo,
        contrato_id: row.contrato_id,
        lida: Number(row.lida),
        criado_em: row.criado_em,
      };

      if (row.tipo_mensagem === 'proposta_contrato' && row.c_id) {
        msg.contrato = {
          id: row.c_id,
          tipo_contrato: row.c_tipo_contrato,
          finalidade_fechamento: row.c_finalidade_fechamento,
          valor_final: Number(row.c_valor_final),
          garantia_locaticia: row.c_garantia_locaticia,
          status_contrato: row.c_status_contrato,
          assinatura_corretor_tipo: row.c_assinatura_corretor_tipo,
          assinatura_cliente_tipo: row.c_assinatura_cliente_tipo,
        };
      }

      return msg;
    });

    return res.status(200).json({ conversa, mensagens });
  } catch (erro) {
    console.error('Erro ao listar mensagens da conversa:', erro);
    return res.status(500).json({ erro: 'Erro interno ao buscar mensagens da conversa.' });
  }
};

/**
 * POST /conversas/:id/mensagens
 * Envia uma mensagem de texto em uma conversa na qual o usuário participa.
 */
export const enviarMensagem = async (req, res) => {
  try {
    const conversaId = parseInteiroPositivo(req.params.id);
    if (!conversaId) {
      return res.status(400).json({ erro: 'ID de conversa inválido.' });
    }

    const [conversas] = await pool.query(
      `SELECT id, corretor_id, cliente_id
       FROM conversas
       WHERE id = ?`,
      [conversaId]
    );

    if (!conversas.length) {
      return res.status(404).json({ erro: 'Conversa não encontrada.' });
    }

    const conversa = conversas[0];
    const usuarioId = req.usuario.id;

    if (
      Number(conversa.corretor_id) !== Number(usuarioId) &&
      Number(conversa.cliente_id) !== Number(usuarioId)
    ) {
      return res.status(403).json({
        erro: 'Acesso negado. Você não tem permissão para enviar mensagens nesta conversa.',
      });
    }

    const conteudo = typeof req.body?.conteudo === 'string' ? req.body.conteudo.trim() : '';
    if (!conteudo) {
      return res.status(400).json({ erro: 'O conteúdo da mensagem é obrigatório e não pode estar vazio.' });
    }

    const [resultado] = await pool.query(
      `INSERT INTO mensagens (conversa_id, remetente_id, tipo_mensagem, conteudo, lida)
       VALUES (?, ?, 'texto', ?, 0)`,
      [conversaId, usuarioId, conteudo]
    );

    await pool.query(`UPDATE conversas SET atualizado_em = NOW() WHERE id = ?`, [conversaId]);

    return res.status(201).json({
      mensagem: {
        id: resultado.insertId,
        conversa_id: conversaId,
        remetente_id: usuarioId,
        remetente_nome: req.usuario.nome || '',
        tipo_mensagem: 'texto',
        conteudo,
        contrato_id: null,
        lida: 0,
        criado_em: new Date().toISOString(),
      },
    });
  } catch (erro) {
    console.error('Erro ao enviar mensagem:', erro);
    return res.status(500).json({ erro: 'Erro interno ao enviar mensagem.' });
  }
};

export default {
  listarConversas,
  criarOuObterConversa,
  listarMensagensConversa,
  enviarMensagem,
};
