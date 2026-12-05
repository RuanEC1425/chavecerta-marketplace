import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_DIR = path.resolve(__dirname, '../uploads');

const garantirDiretorioUploads = () => {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
};

const EXTENSOES_PERMITIDAS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.mp4',
  '.webm',
  '.pdf',
]);

const MIMETYPES_PERMITIDOS = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
  'application/pdf',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    garantirDiretorioUploads();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const nomeBase = path
      .basename(file.originalname || 'arquivo', ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    const sufixoUnico = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${nomeBase || 'arquivo'}-${sufixoUnico}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (EXTENSOES_PERMITIDAS.has(ext) && MIMETYPES_PERMITIDOS.has(mime)) {
    return cb(null, true);
  }

  const erro = new Error(
    'Formato de arquivo não permitido. Envie apenas imagens (JPG, JPEG, PNG, WEBP), vídeos (MP4, WEBM) ou documentos PDF.'
  );
  erro.status = 400;
  erro.code = 'TIPO_ARQUIVO_INVALIDO';
  return cb(erro, false);
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB
  },
});

/**
 * Trata erros específicos do Multer com mensagens amigáveis em PT-BR (HTTP 400).
 */
export const tratarErroUpload = (err, _req, res, next) => {
  if (!err) return next();

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        erro: 'Arquivo muito grande. O tamanho máximo permitido por envio é 20MB.',
      });
    }
    return res.status(400).json({
      erro: `Falha no envio do arquivo: ${err.message}`,
    });
  }

  if (err.code === 'TIPO_ARQUIVO_INVALIDO') {
    return res.status(400).json({ erro: err.message });
  }

  return next(err);
};

export default upload;
