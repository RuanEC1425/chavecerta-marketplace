import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../db/mysql.js';

const PAPEIS_VALIDOS = new Set(['corretor', 'proprietario', 'cliente']);

const gerarToken = (usuario) => {
  const segredo = process.env.JWT_SECRET;
  if (!segredo) {
    throw new Error('JWT_SECRET não configurado no servidor.');
  }

  return jwt.sign(
    {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      papel: usuario.papel,
      creci_numero: usuario.creci_numero || null,
      creci_uf: usuario.creci_uf || null,
    },
    segredo,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

const sanitizarUsuario = (row) => {
  if (!row) return null;
  const { senha_hash: _removida, ...usuarioPublico } = row;
  return usuarioPublico;
};

/**
 * POST /auth/register
 * Cadastra usuário (corretor, proprietário ou cliente) com hash bcrypt e retorno JWT.
 */
export const register = async (req, res, next) => {
  try {
    const {
      nome,
      email,
      senha,
      papel = 'cliente',
      creci_numero = null,
      creci_uf = null,
      regiao_atuacao = null,
      bairros_atuacao = null,
      bio = null,
      foto_url = null,
      telefone_contato = null,
      whatsapp = null,
      instagram = null,
    } = req.body ?? {};

    const nomeLimpo = typeof nome === 'string' ? nome.trim() : '';
    const emailLimpo = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const senhaStr = typeof senha === 'string' ? senha : '';
    const papelNormalizado = typeof papel === 'string' ? papel.trim().toLowerCase() : 'cliente';

    if (!nomeLimpo || !emailLimpo || !senhaStr) {
      return res.status(400).json({
        erro: 'Nome, e-mail e senha são obrigatórios.',
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)) {
      return res.status(400).json({ erro: 'Informe um endereço de e-mail válido.' });
    }

    if (senhaStr.length < 6) {
      return res.status(400).json({ erro: 'A senha deve possuir no mínimo 6 caracteres.' });
    }

    if (!PAPEIS_VALIDOS.has(papelNormalizado)) {
      return res.status(400).json({
        erro: 'Papel inválido. Escolha entre: corretor, proprietario ou cliente.',
      });
    }

    let creciNumLimpo = creci_numero ? String(creci_numero).trim() : null;
    let creciUfLimpo = creci_uf ? String(creci_uf).trim().toUpperCase() : null;

    if (papelNormalizado === 'corretor') {
      if (!creciNumLimpo || !creciUfLimpo || !/^[A-Z]{2}$/.test(creciUfLimpo)) {
        return res.status(400).json({
          erro: 'Corretores devem informar número do CRECI e UF válidos com 2 letras (Lei nº 6.530/78).',
        });
      }
    } else {
      creciNumLimpo = null;
      creciUfLimpo = null;
    }

    const [existentes] = await pool.query(
      'SELECT id FROM usuarios WHERE email = ? LIMIT 1',
      [emailLimpo]
    );
    if (existentes.length > 0) {
      return res.status(409).json({ erro: 'Este e-mail já está cadastrado no sistema.' });
    }

    const senhaHash = await bcrypt.hash(senhaStr, 10);

    const [resultado] = await pool.query(
      `INSERT INTO usuarios (
        nome, email, senha_hash, papel, creci_numero, creci_uf,
        regiao_atuacao, bairros_atuacao, bio, foto_url, telefone_contato, whatsapp, instagram
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        nomeLimpo,
        emailLimpo,
        senhaHash,
        papelNormalizado,
        creciNumLimpo,
        creciUfLimpo,
        regiao_atuacao ? String(regiao_atuacao).trim() : null,
        bairros_atuacao ? String(bairros_atuacao).trim() : null,
        bio ? String(bio).trim() : null,
        foto_url ? String(foto_url).trim() : null,
        telefone_contato ? String(telefone_contato).trim() : null,
        whatsapp ? String(whatsapp).trim() : null,
        instagram ? String(instagram).trim() : null,
      ]
    );

    const [criados] = await pool.query(
      `SELECT id, nome, email, papel, creci_numero, creci_uf, regiao_atuacao,
              bairros_atuacao, bio, foto_url, telefone_contato, whatsapp, instagram, criado_em
       FROM usuarios WHERE id = ? LIMIT 1`,
      [resultado.insertId]
    );

    const usuario = criados[0] ?? {
      id: resultado.insertId,
      nome: nomeLimpo,
      email: emailLimpo,
      papel: papelNormalizado,
      creci_numero: creciNumLimpo,
      creci_uf: creciUfLimpo,
    };

    const token = gerarToken(usuario);
    return res.status(201).json({ token, usuario });
  } catch (erro) {
    return next(erro);
  }
};

/**
 * POST /auth/login
 * Autentica usuário por e-mail/senha e devolve JWT + dados públicos do perfil.
 */
export const login = async (req, res, next) => {
  try {
    const { email, senha } = req.body ?? {};
    const emailLimpo = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const senhaStr = typeof senha === 'string' ? senha : '';

    if (!emailLimpo || !senhaStr) {
      return res.status(400).json({ erro: 'Informe e-mail e senha para entrar.' });
    }

    const [rows] = await pool.query(
      'SELECT * FROM usuarios WHERE email = ? LIMIT 1',
      [emailLimpo]
    );

    if (rows.length === 0) {
      return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
    }

    const usuarioBruto = rows[0];
    const senhaValida = await bcrypt.compare(senhaStr, usuarioBruto.senha_hash);
    if (!senhaValida) {
      return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
    }

    const usuario = sanitizarUsuario(usuarioBruto);
    const token = gerarToken(usuario);
    return res.status(200).json({ token, usuario });
  } catch (erro) {
    return next(erro);
  }
};

/**
 * GET /auth/me
 * Retorna o perfil completo atualizado do usuário autenticado via JWT.
 */
export const me = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, nome, email, papel, creci_numero, creci_uf, regiao_atuacao,
              bairros_atuacao, bio, foto_url, telefone_contato, whatsapp, instagram, criado_em
       FROM usuarios WHERE id = ? LIMIT 1`,
      [req.usuario.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ erro: 'Usuário autenticado não encontrado.' });
    }

    return res.status(200).json({ usuario: rows[0] });
  } catch (erro) {
    return next(erro);
  }
};

export default { register, login, me };
