import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import pool from '../db/mysql.js';
import {
  listarConversas,
  criarOuObterConversa,
  listarMensagensConversa,
  enviarMensagem,
} from '../controllers/chatController.js';
import {
  montarTextoContratoEHash,
  excluirModeloContrato,
  criarContrato,
  obterContratoPorId,
  assinarContrato,
} from '../controllers/contratosController.js';

const criarResMock = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

afterEach(() => {
  mock.restoreAll();
});

describe('API de Chat Exclusivo de Corretores (chatController.js)', () => {
  it('bloqueia criação de chat em imóvel anunciado por proprietário direto (HTTP 400)', async () => {
    mock.method(pool, 'query', async (sql, params) => {
      assert.ok(sql.includes('?'), 'Query SQL deve usar marcador ?');
      assert.deepEqual(params, [10]);
      return [
        [
          {
            id: 10,
            usuario_id: 3,
            titulo: 'Kitnet Aquarela Brasil',
            dono_papel: 'proprietario',
          },
        ],
      ];
    });

    const req = {
      usuario: { id: 4, papel: 'cliente' },
      body: { imovel_id: 10 },
    };
    const res = criarResMock();

    await criarOuObterConversa(req, res);

    assert.equal(res.statusCode, 400);
    assert.match(
      res.body.erro,
      /exclusivo para imóveis anunciados por corretores/i
    );
  });

  it('bloqueia o corretor de iniciar chat consigo mesmo (HTTP 400)', async () => {
    mock.method(pool, 'query', async () => [
      [
        {
          id: 1,
          usuario_id: 1,
          titulo: 'Casa Jardim Botânico',
          dono_papel: 'corretor',
        },
      ],
    ]);

    const req = {
      usuario: { id: 1, papel: 'corretor' },
      body: { imovel_id: 1 },
    };
    const res = criarResMock();

    await criarOuObterConversa(req, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.erro, /consigo mesmo/i);
  });

  it('cria nova conversa (HTTP 201) com mensagem inicial e consultas parametrizadas', async () => {
    const queriesExecutadas = [];
    mock.method(pool, 'query', async (sql, params) => {
      queriesExecutadas.push({ sql, params });
      if (sql.includes('FROM imoveis i')) {
        return [
          [
            {
              id: 2,
              usuario_id: 1,
              titulo: 'Apartamento Centro',
              capa_url: '/uploads/capa.jpg',
              status_imovel: 'disponivel',
              dono_papel: 'corretor',
              corretor_nome: 'Rafael Mendes',
              creci_numero: '14820',
              creci_uf: 'MT',
            },
          ],
        ];
      }
      if (sql.includes('FROM conversas')) {
        return [[]];
      }
      if (sql.includes('INSERT INTO conversas')) {
        return [{ insertId: 77 }];
      }
      if (sql.includes('INSERT INTO mensagens')) {
        return [{ insertId: 501 }];
      }
      return [[]];
    });

    const req = {
      usuario: { id: 4, papel: 'cliente' },
      body: { imovel_id: 2, mensagem_inicial: 'Olá, está disponível?' },
    };
    const res = criarResMock();

    await criarOuObterConversa(req, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.criada, true);
    assert.equal(res.body.conversa.id, 77);
    assert.equal(queriesExecutadas.length, 4);
    for (const q of queriesExecutadas) {
      assert.ok(q.sql.includes('?'));
    }
  });

  it('bloqueia leitura de mensagens de conversa por terceiro não participante (HTTP 403)', async () => {
    mock.method(pool, 'query', async () => [
      [
        {
          id: 1,
          imovel_id: 2,
          corretor_id: 1,
          cliente_id: 4,
          imovel_titulo: 'Apartamento Centro',
        },
      ],
    ]);

    const req = {
      params: { id: '1' },
      usuario: { id: 99, papel: 'cliente' },
    };
    const res = criarResMock();

    await listarMensagensConversa(req, res);

    assert.equal(res.statusCode, 403);
    assert.match(res.body.erro, /não participa/i);
  });

  it('retorna resumo do contrato embutido nas mensagens de proposta_contrato', async () => {
    mock.method(pool, 'query', async (sql) => {
      if (sql.includes('FROM conversas c')) {
        return [
          [
            {
              id: 1,
              imovel_id: 2,
              corretor_id: 1,
              cliente_id: 4,
              imovel_titulo: 'Apartamento Centro',
              corretor_nome: 'Rafael Mendes',
              creci_numero: '14820',
              creci_uf: 'MT',
              cliente_nome: 'Lucas Ferreira',
              contraparte_nome: 'Rafael Mendes',
              contraparte_papel: 'corretor',
            },
          ],
        ];
      }
      if (sql.includes('UPDATE mensagens')) {
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('FROM mensagens m')) {
        return [
          [
            {
              id: 3,
              conversa_id: 1,
              remetente_id: 1,
              remetente_nome: 'Rafael Mendes',
              tipo_mensagem: 'proposta_contrato',
              conteudo: 'Proposta enviada',
              contrato_id: 12,
              lida: 0,
              criado_em: '2026-12-05T14:00:00Z',
              c_id: 12,
              c_tipo_contrato: 'locacao_residencial',
              c_finalidade_fechamento: 'locacao',
              c_valor_final: '2600.00',
              c_garantia_locaticia: 'caucao_3x',
              c_status_contrato: 'aguardando_assinaturas',
              c_assinatura_corretor_tipo: 'pendente',
              c_assinatura_cliente_tipo: 'pendente',
            },
          ],
        ];
      }
      return [[]];
    });

    const req = { params: { id: '1' }, usuario: { id: 4, papel: 'cliente' } };
    const res = criarResMock();

    await listarMensagensConversa(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.mensagens.length, 1);
    assert.deepEqual(res.body.mensagens[0].contrato, {
      id: 12,
      tipo_contrato: 'locacao_residencial',
      finalidade_fechamento: 'locacao',
      valor_final: 2600,
      garantia_locaticia: 'caucao_3x',
      status_contrato: 'aguardando_assinaturas',
      assinatura_corretor_tipo: 'pendente',
      assinatura_cliente_tipo: 'pendente',
    });
  });

  it('rejeita envio de mensagem vazia (HTTP 400) e lista conversas com nao_lidas numérico', async () => {
    mock.method(pool, 'query', async (sql) => {
      if (sql.includes('FROM conversas c')) {
        return [
          [
            {
              id: 1,
              imovel_titulo: 'Apartamento Centro',
              contraparte_nome: 'Lucas',
              nao_lidas: '2',
            },
          ],
        ];
      }
      return [[{ id: 1, corretor_id: 1, cliente_id: 4 }]];
    });

    const resLista = criarResMock();
    await listarConversas({ usuario: { id: 1 } }, resLista);
    assert.equal(resLista.statusCode, 200);
    assert.equal(resLista.body[0].nao_lidas, 2);

    const resMsg = criarResMock();
    await enviarMensagem(
      { params: { id: '1' }, usuario: { id: 1 }, body: { conteudo: '   ' } },
      resMsg
    );
    assert.equal(resMsg.statusCode, 400);
    assert.match(resMsg.body.erro, /obrigatório/i);
  });
});

describe('API de Contratos Digitais e Travas Jurídicas (contratosController.js)', () => {
  it('bloqueia locação por temporada superior a 90 dias (Lei 8.245/91, art. 48)', async () => {
    mock.method(pool, 'query', async () => [
      [
        {
          conversa_id: 1,
          imovel_id: 2,
          corretor_id: 1,
          cliente_id: 4,
          imovel_mobiliado: 0,
        },
      ],
    ]);

    const req = {
      usuario: { id: 1, papel: 'corretor' },
      body: {
        conversa_id: 1,
        tipo_contrato: 'locacao_temporada',
        finalidade_fechamento: 'locacao',
        valor_final: 3500,
        prazo_meses_ou_dias: 95,
        unidade_prazo: 'dias',
        garantia_locaticia: 'nenhuma',
      },
    };
    const res = criarResMock();

    await criarContrato(req, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.erro, /90 dias/i);
  });

  it('bloqueia locação por temporada em imóvel mobiliado sem inventário de mobília', async () => {
    mock.method(pool, 'query', async () => [
      [
        {
          conversa_id: 1,
          imovel_id: 2,
          corretor_id: 1,
          cliente_id: 4,
          imovel_mobiliado: 1,
        },
      ],
    ]);

    const req = {
      usuario: { id: 1, papel: 'corretor' },
      body: {
        conversa_id: 1,
        tipo_contrato: 'locacao_temporada',
        finalidade_fechamento: 'locacao',
        valor_final: 2800,
        prazo_meses_ou_dias: 30,
        unidade_prazo: 'dias',
        garantia_locaticia: 'caucao_3x',
        inventario_mobilia: '   ',
      },
    };
    const res = criarResMock();

    await criarContrato(req, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.erro, /inventário de mobília/i);
  });

  it('bloqueia cumulação/garantia inválida em locações (art. 37, parágrafo único)', async () => {
    mock.method(pool, 'query', async () => [
      [
        {
          conversa_id: 1,
          imovel_id: 2,
          corretor_id: 1,
          cliente_id: 4,
          imovel_mobiliado: 0,
        },
      ],
    ]);

    const req = {
      usuario: { id: 1, papel: 'corretor' },
      body: {
        conversa_id: 1,
        tipo_contrato: 'locacao_residencial',
        finalidade_fechamento: 'locacao',
        valor_final: 2000,
        prazo_meses_ou_dias: 12,
        unidade_prazo: 'meses',
        garantia_locaticia: ['caucao_3x', 'fiador'],
      },
    };
    const res = criarResMock();

    await criarContrato(req, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.erro, /garantia locatícia válida/i);
  });

  it('gera hash_sha256 de forma determinística e inclui cláusula CC arts. 108 e 1.245 na venda', () => {
    const entradaBase = {
      corpoTemplate:
        'PROMESSA DE VENDA: {{IMOVEL_TITULO}} por {{VALOR}} ({{PRAZO}}) - Corretor {{CORRETOR_NOME}} ({{CRECI}}) para {{CLIENTE_NOME}} em {{DATA_ATUAL}}.',
      corretorNome: 'Rafael Mendes',
      creciNumero: '14820',
      creciUf: 'MT',
      clienteNome: 'Lucas Ferreira',
      imovelTitulo: 'Casa Jardim Botânico',
      imovelEndereco: 'Rua das Palmeiras, Sinop - MT',
      valorFinal: 980000,
      prazo: 1,
      unidadePrazo: 'meses',
      garantiaLocaticia: 'nenhuma',
      tipoContrato: 'promessa_compra_venda',
      finalidadeFechamento: 'venda',
      dataAtual: '05/12/2026',
    };

    const gerado1 = montarTextoContratoEHash(entradaBase);
    const gerado2 = montarTextoContratoEHash(entradaBase);

    const hashEsperado = crypto
      .createHash('sha256')
      .update(gerado1.texto_congelado, 'utf8')
      .digest('hex');

    assert.equal(gerado1.hash_sha256.length, 64);
    assert.equal(gerado1.hash_sha256, gerado2.hash_sha256);
    assert.equal(gerado1.hash_sha256, hashEsperado);
    assert.match(gerado1.texto_congelado, /Art\.? 108/i);
    assert.match(gerado1.texto_congelado, /1\.245/i);
    assert.match(gerado1.texto_congelado, /2\.200-2\/2001/i);
  });

  it('bloqueia acesso e leitura de contrato por terceiros não participantes (HTTP 403)', async () => {
    mock.method(pool, 'query', async () => [
      [
        {
          id: 5,
          corretor_id: 1,
          cliente_id: 4,
          imovel_id: 2,
          texto_congelado: 'Contrato confidencial',
        },
      ],
    ]);

    const req = {
      params: { id: '5' },
      usuario: { id: 99, papel: 'cliente' },
    };
    const res = criarResMock();

    await obterContratoPorId(req, res);

    assert.equal(res.statusCode, 403);
    assert.match(res.body.erro, /acesso negado/i);
  });

  it('impede exclusão de modelo oficial (corretor_id IS NULL) por corretor (HTTP 403)', async () => {
    mock.method(pool, 'query', async () => [[{ id: 1, corretor_id: null }]]);

    const req = {
      params: { id: '1' },
      usuario: { id: 1, papel: 'corretor' },
    };
    const res = criarResMock();

    await excluirModeloContrato(req, res);

    assert.equal(res.statusCode, 403);
    assert.match(res.body.erro, /modelos oficiais/i);
  });

  it('rejeita arquivo não-PDF na assinatura oficial Gov.br (HTTP 400)', async () => {
    mock.method(pool, 'query', async () => [
      [
        {
          id: 1,
          conversa_id: 1,
          imovel_id: 2,
          corretor_id: 1,
          cliente_id: 4,
          assinatura_corretor_tipo: 'pendente',
          assinatura_cliente_tipo: 'pendente',
          status_contrato: 'aguardando_assinaturas',
        },
      ],
    ]);

    const req = {
      params: { id: '1' },
      usuario: { id: 4, papel: 'cliente' },
      body: { tipo_assinatura: 'govbr_iti' },
      file: { originalname: 'assinatura.png', filename: 'assinatura-123.png' },
    };
    const res = criarResMock();

    await assinarContrato(req, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.erro, /PDF/i);
  });

  it('conclui contrato, atualiza imóvel para locado e insere mensagem de sistema após dupla assinatura', async () => {
    const queries = [];
    mock.method(pool, 'query', async (sql, params) => {
      queries.push({ sql, params });
      if (sql.includes('SELECT * FROM contratos WHERE id = ?')) {
        return [
          [
            {
              id: 15,
              conversa_id: 1,
              imovel_id: 2,
              corretor_id: 1,
              cliente_id: 4,
              finalidade_fechamento: 'locacao',
              hash_sha256: 'a'.repeat(64),
              assinatura_corretor_tipo: 'canvas',
              assinatura_cliente_tipo: 'pendente',
              status_contrato: 'aguardando_assinaturas',
            },
          ],
        ];
      }
      return [{ affectedRows: 1, insertId: 900 }];
    });

    const req = {
      params: { id: '15' },
      usuario: { id: 4, papel: 'cliente' },
      ip: '127.0.0.1',
      body: {
        tipo_assinatura: 'canvas',
        assinatura_dados: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ',
        aceite_juridico: true,
      },
    };
    const res = criarResMock();

    await assinarContrato(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.concluido, true);
    assert.equal(res.body.novo_status_imovel, 'locado');
    assert.equal(res.body.contrato.status_contrato, 'assinado_concluido');

    const updateImovel = queries.find((q) => q.sql.includes('UPDATE imoveis SET status_imovel = ?'));
    assert.ok(updateImovel, 'Deve atualizar status_imovel na tabela imoveis');
    assert.deepEqual(updateImovel.params, ['locado', 2]);

    const insertSistema = queries.find(
      (q) => q.sql.includes('INSERT INTO mensagens') && q.sql.includes("'sistema'")
    );
    assert.ok(insertSistema, 'Deve inserir mensagem do tipo sistema no chat');
    assert.match(insertSistema.params[2], /a{64}/);
  });

  it('atualiza imóvel para vendido quando a dupla assinatura conclui contrato de venda', async () => {
    const queries = [];
    mock.method(pool, 'query', async (sql, params) => {
      queries.push({ sql, params });
      if (sql.includes('SELECT * FROM contratos WHERE id = ?')) {
        return [
          [
            {
              id: 20,
              conversa_id: 2,
              imovel_id: 8,
              corretor_id: 2,
              cliente_id: 4,
              finalidade_fechamento: 'venda',
              hash_sha256: 'b'.repeat(64),
              assinatura_corretor_tipo: 'pendente',
              assinatura_cliente_tipo: 'govbr_iti',
              status_contrato: 'aguardando_assinaturas',
            },
          ],
        ];
      }
      return [{ affectedRows: 1, insertId: 901 }];
    });

    const req = {
      params: { id: '20' },
      usuario: { id: 2, papel: 'corretor' },
      ip: '127.0.0.1',
      body: {
        tipo_assinatura: 'govbr_iti',
      },
      file: {
        originalname: 'contrato-assinado.pdf',
        filename: 'contrato-assinado-govbr.pdf',
      },
    };
    const res = criarResMock();

    await assinarContrato(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.concluido, true);
    assert.equal(res.body.novo_status_imovel, 'vendido');
    assert.equal(res.body.contrato.assinatura_corretor_tipo, 'govbr_iti');

    const updateImovel = queries.find((q) => q.sql.includes('UPDATE imoveis SET status_imovel = ?'));
    assert.deepEqual(updateImovel.params, ['vendido', 8]);
  });
});
