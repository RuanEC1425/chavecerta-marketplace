import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const extrairTokenBearer = (authorizationHeader = '') => {
  const [tipo, token] = String(authorizationHeader).split(' ');
  if (tipo !== 'Bearer' || !token) return null;
  return token;
};

/**
 * Exige token JWT válido no cabeçalho Authorization: Bearer <token>.
 */
export const exigirLogin = (req, res, next) => {
  const token = extrairTokenBearer(req.headers.authorization);
  if (!token) {
    return res.status(401).json({ erro: 'Token não informado. Faça login para continuar.' });
  }

  try {
    const segredo = process.env.JWT_SECRET;
    if (!segredo) {
      return res.status(500).json({ erro: 'Segredo JWT não configurado no servidor.' });
    }
    req.usuario = jwt.verify(token, segredo);
    return next();
  } catch {
    return res.status(401).json({ erro: 'Token inválido ou expirado. Faça login novamente.' });
  }
};

/**
 * Popula req.usuario quando houver um token válido, sem bloquear visitantes anônimos.
 */
export const loginOpcional = (req, res, next) => {
  const token = extrairTokenBearer(req.headers.authorization);
  if (!token) {
    req.usuario = null;
    return next();
  }

  try {
    const segredo = process.env.JWT_SECRET;
    req.usuario = segredo ? jwt.verify(token, segredo) : null;
  } catch {
    req.usuario = null;
  }
  return next();
};

/**
 * Restringe o acesso aos papéis informados (ex.: 'corretor', 'proprietario', 'cliente').
 */
export const exigirPapel = (...papeis) => (req, res, next) => {
  if (!req.usuario) {
    return res.status(401).json({ erro: 'Autenticação necessária para acessar este recurso.' });
  }
  if (!papeis.includes(req.usuario.papel)) {
    return res.status(403).json({
      erro: `Acesso restrito. Permitido apenas para: ${papeis.join(', ')}.`,
    });
  }
  return next();
};

export default { exigirLogin, loginOpcional, exigirPapel };
