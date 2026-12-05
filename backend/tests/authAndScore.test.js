import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo_teste_chavecerta_2026';
process.env.JWT_EXPIRES_IN = '1h';

import { calcularScoreImovel } from '../utils/scoreVisibilidade.js';
import { exigirLogin, loginOpcional, exigirPapel } from '../middlewares/auth.js';
import { register, login, me } from '../controllers/authController.js';
import pool from '../db/mysql.js';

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

describe('Score de Visibilidade (scoreVisibilidade.js)', () => {
  it('calcula score base 65 e destaque 1 para corretor com CRECI e autorização', () => {
    const res = calcularScoreImovel({
      papelAnunciante: 'corretor',
      temCreciValido: true,
      autorizacaoAnuncio: true,
      qtdFotos: 0,
      qtdVideos: 0,
      temDocImovel: false,
    });
    assert.equal(res.score, 65);
    assert.equal(res.destaque, 1);
    assert.equal(res.detalhamento.regra, 'corretor_creci');
  });

  it('limita fotos em 5 e atinge 100 para corretor completo', () => {
    const res = calcularScoreImovel({
      papelAnunciante: 'corretor',
      temCreciValido: true,
      autorizacaoAnuncio: true,
      qtdFotos: 9,
      qtdVideos: 2,
      temDocImovel: true,
    });
    assert.equal(res.score, 100);
    assert.equal(res.destaque, 1);
    assert.equal(res.detalhamento.pontosFotos, 15);
  });

  it('calcula score 20 e destaque 0 para proprietário sem mídias ou docs', () => {
    const res = calcularScoreImovel({
      papelAnunciante: 'proprietario',
      qtdFotos: 0,
      qtdVideos: 0,
      temDocImovel: false,
      temDocProprietario: false,
    });
    assert.equal(res.score, 20);
    assert.equal(res.destaque, 0);
  });

  it('concede destaque 1 ao proprietário ao atingir score >= 80', () => {
    const exatamente80 = calcularScoreImovel({
      papelAnunciante: 'proprietario',
      qtdFotos: 4,
      qtdVideos: 1,
      temDocImovel: true,
      temDocProprietario: false,
    });
    assert.equal(exatamente80.score, 80);
    assert.equal(exatamente80.destaque, 1);

    const abaixo80 = calcularScoreImovel({
      papelAnunciante: 'proprietario',
      qtdFotos: 3,
      qtdVideos: 1,
      temDocImovel: true,
      temDocProprietario: false,
    });
    assert.equal(abaixo80.score, 75);
    assert.equal(abaixo80.destaque, 0);
  });
});

describe('Middlewares de Autenticação (middlewares/auth.js)', () => {
  it('retorna 401 quando não há token Bearer em exigirLogin', () => {
    const req = { headers: {} };
    const res = criarResMock();
    let chamouNext = false;

    exigirLogin(req, res, () => {
      chamouNext = true;
    });

    assert.equal(chamouNext, false);
    assert.equal(res.statusCode, 401);
    assert.ok(res.body?.erro);
  });

  it('retorna 401 quando o token é inválido em exigirLogin', () => {
    const req = { headers: { authorization: 'Bearer token.invalido.aqui' } };
    const res = criarResMock();
    let chamouNext = false;

    exigirLogin(req, res, () => {
      chamouNext = true;
    });

    assert.equal(chamouNext, false);
    assert.equal(res.statusCode, 401);
    assert.match(res.body.erro, /inválido|expirado/i);
  });

  it('popula req.usuario e chama next() quando token é válido', () => {
    const token = jwt.sign(
      { id: 10, email: 'corretor@chavecerta.com', papel: 'corretor' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = criarResMock();
    let chamouNext = false;

    exigirLogin(req, res, () => {
      chamouNext = true;
    });

    assert.equal(chamouNext, true);
    assert.equal(req.usuario.id, 10);
    assert.equal(req.usuario.papel, 'corretor');
  });

  it('loginOpcional segue sem bloquear visitante anônimo', () => {
    const req = { headers: {} };
    const res = criarResMock();
    let chamouNext = false;

    loginOpcional(req, res, () => {
      chamouNext = true;
    });

    assert.equal(chamouNext, true);
    assert.equal(req.usuario, null);
  });

  it('exigirPapel bloqueia papel não autorizado com 403 e libera papel válido', () => {
    const middleware = exigirPapel('corretor', 'proprietario');

    const reqCliente = { usuario: { id: 4, papel: 'cliente' } };
    const resCliente = criarResMock();
    let nextCliente = false;
    middleware(reqCliente, resCliente, () => {
      nextCliente = true;
    });
    assert.equal(nextCliente, false);
    assert.equal(resCliente.statusCode, 403);

    const reqCorretor = { usuario: { id: 1, papel: 'corretor' } };
    const resCorretor = criarResMock();
    let nextCorretor = false;
    middleware(reqCorretor, resCorretor, () => {
      nextCorretor = true;
    });
    assert.equal(nextCorretor, true);
  });
});

describe('Controlador de Autenticação (controllers/authController.js)', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('register retorna 400 se campos obrigatórios faltarem', async () => {
    const req = { body: { email: 'a@b.com' } };
    const res = criarResMock();
    await register(req, res, (err) => {
      throw err;
    });

    assert.equal(res.statusCode, 400);
    assert.ok(res.body.erro);
  });

  it('register exige creci_numero e creci_uf para corretor (Lei 6.530/78)', async () => {
    const req = {
      body: {
        nome: 'Corretor Teste',
        email: 'novo.corretor@chavecerta.com',
        senha: '123456',
        papel: 'corretor',
      },
    };
    const res = criarResMock();
    await register(req, res, (err) => {
      throw err;
    });

    assert.equal(res.statusCode, 400);
    assert.match(res.body.erro, /CRECI/i);
  });

  it('register retorna 409 quando e-mail já existe', async () => {
    mock.method(pool, 'query', async () => [[{ id: 1 }]]);

    const req = {
      body: {
        nome: 'Lucas',
        email: 'cliente@chavecerta.com',
        senha: '123456',
        papel: 'cliente',
      },
    };
    const res = criarResMock();
    await register(req, res, (err) => {
      throw err;
    });

    assert.equal(res.statusCode, 409);
  });

  it('register cria corretor válido e retorna 201 com token JWT e usuário sem senha_hash', async () => {
    let chamada = 0;
    mock.method(pool, 'query', async (sql, params) => {
      chamada += 1;
      if (chamada === 1) return [[]]; // verifica email único
      if (chamada === 2) {
        assert.match(sql, /INSERT INTO usuarios/);
        assert.equal(params[3], 'corretor');
        assert.equal(params[4], '20450');
        assert.equal(params[5], 'MT');
        return [{ insertId: 99 }];
      }
      return [
        [
          {
            id: 99,
            nome: 'Ana Corretora',
            email: 'ana@chavecerta.com',
            papel: 'corretor',
            creci_numero: '20450',
            creci_uf: 'MT',
          },
        ],
      ];
    });

    const req = {
      body: {
        nome: 'Ana Corretora',
        email: 'ana@chavecerta.com',
        senha: '123456',
        papel: 'corretor',
        creci_numero: '20450',
        creci_uf: 'mt',
      },
    };
    const res = criarResMock();
    await register(req, res, (err) => {
      throw err;
    });

    assert.equal(res.statusCode, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.usuario.creci_uf, 'MT');
    assert.equal(res.body.usuario.senha_hash, undefined);
  });

  it('login valida senha com bcrypt e devolve 401 ou 200 com JWT', async () => {
    const hashReal = await bcrypt.hash('123456', 10);
    mock.method(pool, 'query', async () => [
      [
        {
          id: 1,
          nome: 'Rafael Mendes',
          email: 'corretor@chavecerta.com',
          senha_hash: hashReal,
          papel: 'corretor',
          creci_numero: '14820',
          creci_uf: 'MT',
        },
      ],
    ]);

    const resFalha = criarResMock();
    await login(
      { body: { email: 'corretor@chavecerta.com', senha: 'errada' } },
      resFalha,
      (err) => {
        throw err;
      }
    );
    assert.equal(resFalha.statusCode, 401);

    const resOk = criarResMock();
    await login(
      { body: { email: 'corretor@chavecerta.com', senha: '123456' } },
      resOk,
      (err) => {
        throw err;
      }
    );
    assert.equal(resOk.statusCode, 200);
    assert.ok(resOk.body.token);
    assert.equal(resOk.body.usuario.senha_hash, undefined);

    const payload = jwt.verify(resOk.body.token, process.env.JWT_SECRET);
    assert.equal(payload.id, 1);
    assert.equal(payload.papel, 'corretor');
  });

  it('me retorna perfil atualizado do usuário autenticado', async () => {
    mock.method(pool, 'query', async (_sql, params) => {
      assert.deepEqual(params, [4]);
      return [[{ id: 4, nome: 'Lucas Ferreira', email: 'cliente@chavecerta.com', papel: 'cliente' }]];
    });

    const req = { usuario: { id: 4 } };
    const res = criarResMock();
    await me(req, res, (err) => {
      throw err;
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.usuario.id, 4);
  });
});
