import { describe, it, mock, afterEach, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo_teste_chavecerta_2026';
process.env.JWT_EXPIRES_IN = '1h';

import pool from '../db/mysql.js';
import imoveisRoutes from '../routes/imoveisRoutes.js';
import corretoresRoutes from '../routes/corretoresRoutes.js';
import { tratarErroUpload } from '../middlewares/upload.js';

const gerarTokenTeste = (usuario) =>
  jwt.sign(usuario, process.env.JWT_SECRET, { expiresIn: '1h' });

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/imoveis', imoveisRoutes);
  app.use('/corretores', corretoresRoutes);
  app.use(tratarErroUpload);
  app.use((err, _req, res, _next) => {
    res.status(err?.status || 500).json({ erro: err?.message || 'Erro interno' });
  });

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

afterEach(() => {
  mock.restoreAll();
});

describe('API Marketplace de Imóveis (/imoveis)', () => {
  it('protege contra SQL injection na query string e aplica whitelist fechada no ORDER BY', async () => {
    const chamadasSql = [];
    mock.method(pool, 'query', async (sql, params) => {
      chamadasSql.push({ sql, params });
      return [[
        {
          id: 1,
          usuario_id: 1,
          titulo: 'Casa Segura',
          descricao: 'Descrição',
          finalidade: 'locacao',
          tipo: 'casa',
          zona: 'urbano',
          valor_locacao: 2500,
          valor_venda: null,
          regiao_cidade: 'Sinop - MT',
          bairro: 'Centro',
          quartos: 3,
          banheiros: 2,
          area_m2: 140,
          mobiliado: 0,
          autorizacao_anuncio: 1,
          status_imovel: 'disponivel',
          score_visibilidade: 90,
          destaque: 1,
          capa_url: null,
          anunciante_nome: 'Rafael Mendes',
          anunciante_papel: 'corretor',
          creci_numero: '14820',
          creci_uf: 'MT',
          nota_corretor: 4.9,
          nota_imovel_geral: 4.8,
          nota_usuarios: 4.7,
          nota_corretores_regiao: 5.0,
          total_avaliacoes: 2,
          qtd_fotos: 3,
          qtd_videos: 1,
          tem_doc_imovel: 1,
          tem_doc_proprietario: 0,
        },
      ]];
    });

    const payloadSqli = "' OR 1=1; DROP TABLE imoveis; --";
    const ordemMaliciosa = 'i.id; DELETE FROM usuarios; --';
    const qs = new URLSearchParams({
      busca: payloadSqli,
      ordem: ordemMaliciosa,
      nota_imovel_min: '4',
    });

    const resp = await fetch(`${baseUrl}/imoveis?${qs.toString()}`);
    assert.equal(resp.status, 200);
    const body = await resp.json();
    assert.equal(body.length, 1);

    assert.equal(chamadasSql.length, 1);
    const { sql, params } = chamadasSql[0];
    // Nenhum valor do usuário foi interpolado no SQL
    assert.equal(sql.includes('DROP TABLE'), false);
    assert.equal(sql.includes('DELETE FROM'), false);
    assert.ok(sql.includes('ORDER BY i.destaque DESC, i.score_visibilidade DESC, i.criado_em DESC'));
    assert.ok(params.includes(`%${payloadSqli}%`));
    assert.ok(params.includes(4));
  });

  it('retorna regioes e bairros distintos em GET /imoveis/filtros-opcoes', async () => {
    let passo = 0;
    mock.method(pool, 'query', async () => {
      passo += 1;
      if (passo === 1) {
        return [[{ regiao_cidade: 'Sinop - MT' }, { regiao_cidade: 'Sorriso - MT' }]];
      }
      return [[{ bairro: 'Aquarela Brasil' }, { bairro: 'Jardim Botânico' }]];
    });

    const resp = await fetch(`${baseUrl}/imoveis/filtros-opcoes`);
    assert.equal(resp.status, 200);
    const body = await resp.json();
    assert.deepEqual(body, {
      regioes: ['Sinop - MT', 'Sorriso - MT'],
      bairros: ['Aquarela Brasil', 'Jardim Botânico'],
    });
  });

  it('retorna 400 em POST /imoveis com payload vazio', async () => {
    const token = gerarTokenTeste({
      id: 1,
      nome: 'Rafael Mendes',
      papel: 'corretor',
      creci_numero: '14820',
      creci_uf: 'MT',
    });

    const resp = await fetch(`${baseUrl}/imoveis`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });

    assert.equal(resp.status, 400);
    const body = await resp.json();
    assert.ok(body.erro);
    assert.match(body.erro, /obrigatório/i);
  });

  it('retorna 403 ao tentar editar imóvel de outro usuário em PUT /imoveis/:id', async () => {
    mock.method(pool, 'query', async () => [[
      {
        id: 10,
        usuario_id: 99,
        titulo: 'Casa de Terceiro',
        descricao: 'Imóvel que não pertence ao solicitante',
        finalidade: 'locacao',
        tipo: 'casa',
        zona: 'urbano',
        valor_locacao: 1800,
        regiao_cidade: 'Sinop - MT',
        bairro: 'Centro',
        anunciante_papel: 'proprietario',
      },
    ]]);

    const tokenInvasor = gerarTokenTeste({
      id: 3,
      nome: 'Outro Anunciante',
      papel: 'proprietario',
    });

    const resp = await fetch(`${baseUrl}/imoveis/10`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenInvasor}`,
      },
      body: JSON.stringify({ titulo: 'Tentativa de Alteração' }),
    });

    assert.equal(resp.status, 403);
    const body = await resp.json();
    assert.match(body.erro, /permissão/i);
  });

  it('oculta url_arquivo de documentos privados para visitantes em GET /imoveis/:id e expõe apenas para o dono', async () => {
    const mockImovelRow = {
      id: 5,
      usuario_id: 3,
      titulo: 'Kitnet Aquarela Brasil',
      descricao: 'Kitnet completa',
      finalidade: 'locacao',
      tipo: 'kitnet',
      zona: 'urbano',
      valor_locacao: 1250,
      valor_venda: null,
      regiao_cidade: 'Sinop - MT',
      bairro: 'Aquarela Brasil',
      quartos: 1,
      banheiros: 1,
      area_m2: 34,
      mobiliado: 1,
      autorizacao_anuncio: 1,
      status_imovel: 'disponivel',
      score_visibilidade: 90,
      destaque: 1,
      capa_url: '/uploads/capa.jpg',
      anunciante_nome: 'Marcos Oliveira',
      anunciante_papel: 'proprietario',
      creci_numero: null,
      creci_uf: null,
      nota_corretor: 0,
      nota_imovel_geral: 5,
      nota_usuarios: 5,
      nota_corretores_regiao: 0,
      total_avaliacoes: 1,
      qtd_fotos: 1,
      qtd_videos: 0,
      tem_doc_imovel: 1,
      tem_doc_proprietario: 1,
    };

    const mockMidias = [
      {
        id: 1,
        imovel_id: 5,
        categoria: 'foto',
        url_arquivo: '/uploads/foto-sala.jpg',
        titulo_arquivo: 'Sala',
        privado_validacao: 0,
      },
      {
        id: 2,
        imovel_id: 5,
        categoria: 'doc_imovel',
        url_arquivo: '/uploads/SEGREDO-matricula-privada.pdf',
        titulo_arquivo: 'Matrícula Privada',
        privado_validacao: 1,
      },
      {
        id: 3,
        imovel_id: 5,
        categoria: 'doc_proprietario',
        url_arquivo: '/uploads/SEGREDO-rg-proprietario.pdf',
        titulo_arquivo: 'RG do Proprietário',
        privado_validacao: 1,
      },
    ];

    mock.method(pool, 'query', async (sql) => {
      if (sql.includes('FROM imoveis i')) return [[mockImovelRow]];
      if (sql.includes('FROM imovel_midias_docs')) return [mockMidias];
      if (sql.includes('FROM avaliacoes_imoveis')) return [[]];
      return [[]];
    });

    // 1. Visitante anônimo não deve receber url_arquivo dos docs privados
    const respVisitante = await fetch(`${baseUrl}/imoveis/5`);
    assert.equal(respVisitante.status, 200);
    const bodyVisitante = await respVisitante.json();
    assert.equal(bodyVisitante.midias_publicas.length, 1);
    assert.deepEqual(bodyVisitante.documentos, {
      tem_doc_imovel: true,
      tem_doc_proprietario: true,
    });
    assert.equal(JSON.stringify(bodyVisitante).includes('SEGREDO-matricula-privada.pdf'), false);
    assert.equal(JSON.stringify(bodyVisitante).includes('SEGREDO-rg-proprietario.pdf'), false);

    // 2. Dono autenticado deve receber os documentos privados completos
    const tokenDono = gerarTokenTeste({ id: 3, nome: 'Marcos Oliveira', papel: 'proprietario' });
    const respDono = await fetch(`${baseUrl}/imoveis/5`, {
      headers: { Authorization: `Bearer ${tokenDono}` },
    });
    assert.equal(respDono.status, 200);
    const bodyDono = await respDono.json();
    assert.equal(Array.isArray(bodyDono.documentos), true);
    assert.equal(bodyDono.documentos.length, 2);
    assert.equal(bodyDono.documentos[0].url_arquivo, '/uploads/SEGREDO-matricula-privada.pdf');
  });

  it('bloqueia autoavaliação de imóvel com HTTP 400 em POST /imoveis/:id/avaliacoes', async () => {
    mock.method(pool, 'query', async () => [[{ id: 7, usuario_id: 1 }]]);

    const tokenDono = gerarTokenTeste({
      id: 1,
      nome: 'Rafael Mendes',
      papel: 'corretor',
    });

    const resp = await fetch(`${baseUrl}/imoveis/7/avaliacoes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDono}`,
      },
      body: JSON.stringify({ nota: 5, comentario: 'Tentando autoavaliar' }),
    });

    assert.equal(resp.status, 400);
    const body = await resp.json();
    assert.match(body.erro, /não pode avaliar.*você mesmo/i);
  });

  it('cria imóvel em POST /imoveis calculando score inicial com capa_url e retorna 201', async () => {
    let inseriuMidiaCapa = false;
    mock.method(pool, 'query', async (sql) => {
      if (sql.includes('SELECT id, papel, creci_numero, creci_uf FROM usuarios')) {
        return [[{ id: 1, papel: 'corretor', creci_numero: '14820', creci_uf: 'MT' }]];
      }
      if (sql.includes('INSERT INTO imoveis')) {
        return [{ insertId: 42 }];
      }
      if (sql.includes('INSERT INTO imovel_midias_docs')) {
        inseriuMidiaCapa = true;
        return [{ insertId: 101 }];
      }
      if (sql.includes('FROM imoveis i')) {
        return [[{
          id: 42,
          usuario_id: 1,
          titulo: 'Casa Nova no Jardim Botânico',
          descricao: 'Casa ampla com 3 suítes',
          finalidade: 'locacao',
          tipo: 'casa',
          zona: 'urbano',
          valor_locacao: 3500,
          valor_venda: null,
          regiao_cidade: 'Sinop - MT',
          bairro: 'Jardim Botânico',
          autorizacao_anuncio: 1,
          status_imovel: 'disponivel',
          score_visibilidade: 68,
          destaque: 1,
          capa_url: 'https://exemplo.com/capa.jpg',
          anunciante_nome: 'Rafael Mendes',
          anunciante_papel: 'corretor',
          creci_numero: '14820',
          creci_uf: 'MT',
        }]];
      }
      return [[]];
    });

    const token = gerarTokenTeste({
      id: 1,
      nome: 'Rafael Mendes',
      papel: 'corretor',
      creci_numero: '14820',
      creci_uf: 'MT',
    });

    const resp = await fetch(`${baseUrl}/imoveis`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        titulo: 'Casa Nova no Jardim Botânico',
        descricao: 'Casa ampla com 3 suítes',
        finalidade: 'locacao',
        tipo: 'casa',
        zona: 'urbano',
        valor_locacao: 3500,
        regiao_cidade: 'Sinop - MT',
        bairro: 'Jardim Botânico',
        autorizacao_anuncio: 1,
        capa_url: 'https://exemplo.com/capa.jpg',
      }),
    });

    assert.equal(resp.status, 201);
    const body = await resp.json();
    assert.equal(body.id, 42);
    assert.equal(body.score_visibilidade, 68);
    assert.equal(body.destaque, 1);
    assert.equal(inseriuMidiaCapa, true);
  });

  it('retorna 403 ao excluir imóvel alheio e 200 ao excluir imóvel próprio em DELETE /imoveis/:id', async () => {
    mock.method(pool, 'query', async (sql) => {
      if (sql.includes('SELECT id, usuario_id FROM imoveis')) {
        return [[{ id: 20, usuario_id: 3 }]];
      }
      if (sql.includes('DELETE FROM imoveis')) {
        return [{ affectedRows: 1 }];
      }
      return [[]];
    });

    const tokenTerceiro = gerarTokenTeste({ id: 9, nome: 'Invasor', papel: 'proprietario' });
    const resp403 = await fetch(`${baseUrl}/imoveis/20`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenTerceiro}` },
    });
    assert.equal(resp403.status, 403);

    const tokenDono = gerarTokenTeste({ id: 3, nome: 'Marcos', papel: 'proprietario' });
    const resp200 = await fetch(`${baseUrl}/imoveis/20`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenDono}` },
    });
    assert.equal(resp200.status, 200);
    const body200 = await resp200.json();
    assert.equal(body200.mensagem, 'Imóvel removido com sucesso');
  });

  it('recalcula e salva score_visibilidade e destaque ao adicionar mídia em POST /imoveis/:id/midias', async () => {
    let scoreSalvo = null;
    let destaqueSalvo = null;

    mock.method(pool, 'query', async (sql, params) => {
      if (sql.includes('SELECT id, usuario_id, capa_url FROM imoveis')) {
        return [[{ id: 12, usuario_id: 3, capa_url: null }]];
      }
      if (sql.includes('INSERT INTO imovel_midias_docs')) {
        return [{ insertId: 55 }];
      }
      if (sql.includes('UPDATE imoveis SET capa_url = ?')) {
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('FROM imoveis i') && sql.includes('u.papel AS anunciante_papel')) {
        return [[{
          id: 12,
          autorizacao_anuncio: 1,
          capa_url: '/uploads/fachada.jpg',
          anunciante_papel: 'proprietario',
          creci_numero: null,
          creci_uf: null,
        }]];
      }
      if (sql.includes('SUM(CASE WHEN categoria')) {
        // Proprietário com 4 fotos + 1 vídeo + doc_imovel => 20 + 20 + 20 + 20 = 80 (destaque = 1!)
        return [[{
          qtd_fotos: 4,
          qtd_videos: 1,
          tem_doc_imovel: 1,
          tem_doc_proprietario: 0,
        }]];
      }
      if (sql.includes('UPDATE imoveis SET score_visibilidade = ?, destaque = ?')) {
        scoreSalvo = params[0];
        destaqueSalvo = params[1];
        return [{ affectedRows: 1 }];
      }
      return [[]];
    });

    const tokenDono = gerarTokenTeste({ id: 3, nome: 'Marcos', papel: 'proprietario' });
    const resp = await fetch(`${baseUrl}/imoveis/12/midias`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDono}`,
      },
      body: JSON.stringify({
        categoria: 'doc_imovel',
        url_arquivo: '/uploads/matricula.pdf',
        titulo_arquivo: 'Matrícula Atualizada',
      }),
    });

    assert.equal(resp.status, 201);
    const body = await resp.json();
    assert.equal(body.midia.privado_validacao, 1);
    assert.equal(body.score_visibilidade, 80);
    assert.equal(body.destaque, 1);
    assert.equal(scoreSalvo, 80);
    assert.equal(destaqueSalvo, 1);
  });
});

describe('API Perfil Social de Corretores (/corretores)', () => {
  it('retorna 404 quando corretor não existe ou usuário não tem papel corretor', async () => {
    mock.method(pool, 'query', async () => [[]]);

    const resp = await fetch(`${baseUrl}/corretores/999`);
    assert.equal(resp.status, 404);
    const body = await resp.json();
    assert.match(body.erro, /Corretor não encontrado/i);
  });

  it('retorna perfil social completo em GET /corretores/:id com imóveis disponíveis, negociados e avaliações', async () => {
    mock.method(pool, 'query', async (sql) => {
      if (sql.includes("u.papel = 'corretor'")) {
        return [[{
          id: 1,
          nome: 'Rafael Mendes',
          email: 'corretor@chavecerta.com',
          papel: 'corretor',
          creci_numero: '14820',
          creci_uf: 'MT',
          regiao_atuacao: 'Sinop - MT',
          bairros_atuacao: 'Centro, Jardim Botânico',
          bio: 'Especialista em Sinop',
          foto_url: null,
          telefone_contato: '(66) 3531-4420',
          whatsapp: '5566999124420',
          instagram: '@rafaelmendes',
          criado_em: '2026-01-01',
          nota_media: 4.9,
          total_avaliacoes: 2,
          imoveis_ativos: 1,
          imoveis_fechados: 1,
        }]];
      }
      if (sql.includes('FROM imoveis')) {
        return [[
          { id: 1, titulo: 'Casa Jardim Botânico', status_imovel: 'disponivel' },
          { id: 7, titulo: 'Casa Jardim das Oliveiras', status_imovel: 'locado' },
        ]];
      }
      if (sql.includes('FROM avaliacoes_corretores ac')) {
        return [[{
          id: 10,
          corretor_id: 1,
          autor_id: 4,
          autor_nome: 'Lucas Ferreira',
          papel_autor_snapshot: 'cliente',
          verificado_negocio: 1,
          nota: 5,
          comentario: 'Atendimento ágil e contrato transparente.',
          criado_em: '2026-02-01',
        }]];
      }
      return [[]];
    });

    const resp = await fetch(`${baseUrl}/corretores/1`);
    assert.equal(resp.status, 200);
    const body = await resp.json();
    assert.equal(body.corretor.creci_numero, '14820');
    assert.equal(body.estatisticas.imoveis_fechados, 1);
    assert.equal(body.imoveis_disponiveis.length, 1);
    assert.equal(body.imoveis_negociados.length, 1);
    assert.equal(body.avaliacoes[0].verificado_negocio, 1);
  });

  it('bloqueia autoavaliação de corretor com HTTP 400 e exige comentário em POST /corretores/:id/avaliacoes', async () => {
    const tokenCorretor = gerarTokenTeste({ id: 1, nome: 'Rafael Mendes', papel: 'corretor' });

    const respAuto = await fetch(`${baseUrl}/corretores/1/avaliacoes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenCorretor}`,
      },
      body: JSON.stringify({ nota: 5, comentario: 'Sou ótimo' }),
    });
    assert.equal(respAuto.status, 400);
    const bodyAuto = await respAuto.json();
    assert.match(bodyAuto.erro, /próprio perfil/i);

    mock.method(pool, 'query', async () => [[{ id: 2, nome: 'Camila Duarte' }]]);
    const respSemComentario = await fetch(`${baseUrl}/corretores/2/avaliacoes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenCorretor}`,
      },
      body: JSON.stringify({ nota: 5, comentario: '   ' }),
    });
    assert.equal(respSemComentario.status, 400);
    const bodySemComent = await respSemComentario.json();
    assert.match(bodySemComent.erro, /comentário é obrigatório/i);
  });

  it('atualiza perfil do usuário logado em PUT /corretores/perfil', async () => {
    mock.method(pool, 'query', async (sql) => {
      if (sql.includes('UPDATE usuarios SET')) {
        return [{ affectedRows: 1 }];
      }
      return [[{
        id: 1,
        nome: 'Rafael Mendes CRECI',
        email: 'corretor@chavecerta.com',
        papel: 'corretor',
        creci_numero: '14820',
        creci_uf: 'MT',
        regiao_atuacao: 'Sinop e Sorriso - MT',
        bairros_atuacao: 'Centro, Jardim Botânico',
        bio: 'Nova bio atualizada',
        foto_url: null,
        telefone_contato: '(66) 3531-4420',
        whatsapp: '5566999124420',
        instagram: '@rafaelmendes.creci',
      }]];
    });

    const token = gerarTokenTeste({ id: 1, nome: 'Rafael Mendes', papel: 'corretor' });
    const resp = await fetch(`${baseUrl}/corretores/perfil`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        nome: 'Rafael Mendes CRECI',
        bio: 'Nova bio atualizada',
        regiao_atuacao: 'Sinop e Sorriso - MT',
      }),
    });

    assert.equal(resp.status, 200);
    const body = await resp.json();
    assert.equal(body.corretor.nome, 'Rafael Mendes CRECI');
    assert.equal(body.corretor.bio, 'Nova bio atualizada');
  });
});
