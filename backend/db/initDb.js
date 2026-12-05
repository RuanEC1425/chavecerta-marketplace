import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const inicializarBanco = async () => {
  const caminhoSql = path.resolve(__dirname, '../banco.sql');
  const sql = await fs.readFile(caminhoSql, 'utf8');

  const conexao = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    await conexao.query(sql);
    console.log('✅ Banco de dados chavecerta_db criado e populado com sucesso!');
  } finally {
    await conexao.end();
  }
};

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  inicializarBanco().catch((erro) => {
    console.error('❌ Erro ao inicializar o banco MySQL:', erro.message);
    process.exitCode = 1;
  });
}
