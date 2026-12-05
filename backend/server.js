import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import authRoutes from './routes/authRoutes.js';
import imoveisRoutes from './routes/imoveisRoutes.js';
import corretoresRoutes from './routes/corretoresRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import contratosRoutes from './routes/contratosRoutes.js';
import { UPLOADS_DIR, tratarErroUpload } from './middlewares/upload.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Middlewares globais
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Arquivos estáticos de uploads e frontend
app.use('/uploads', express.static(UPLOADS_DIR));
app.use(express.static(path.resolve(__dirname, '../frontend')));

// Healthcheck da API
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', sistema: 'ChaveCerta API' });
});

// Rotas da aplicação
app.use('/auth', authRoutes);
app.use('/imoveis', imoveisRoutes);
app.use('/corretores', corretoresRoutes);
app.use('/conversas', chatRoutes);
app.use('/contratos', contratosRoutes);

// Tratamento de erros de upload (Multer)
app.use(tratarErroUpload);

// Middleware global de erro em JSON
app.use((err, _req, res, _next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ erro: 'JSON inválido enviado no corpo da requisição.' });
  }

  const status = Number(err?.status) || 500;
  const mensagem =
    status >= 500
      ? 'Erro interno no servidor. Tente novamente em instantes.'
      : err.message || 'Requisição inválida.';

  if (status >= 500) {
    console.error('❌ Erro na API ChaveCerta:', err);
  }

  return res.status(status).json({ erro: mensagem });
});

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  app.listen(PORT, () => {
    console.log(`🏠 Servidor ChaveCerta rodando em http://localhost:${PORT}`);
  });
}

export default app;
