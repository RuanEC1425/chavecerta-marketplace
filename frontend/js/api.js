(() => {
  window.ChaveCerta = window.ChaveCerta || {};

  const API_BASE = window.location.port === '3000' ? '' : 'http://localhost:3000';
  const STORAGE_TOKEN_KEY = 'chavecerta_token';
  const STORAGE_USER_KEY = 'chavecerta_usuario';

  const getToken = () => localStorage.getItem(STORAGE_TOKEN_KEY) || '';

  const getUsuario = () => {
    const bruto = localStorage.getItem(STORAGE_USER_KEY);
    if (!bruto) return null;
    try {
      return JSON.parse(bruto);
    } catch {
      localStorage.removeItem(STORAGE_USER_KEY);
      return null;
    }
  };

  const setSessao = (token, usuario) => {
    if (token) localStorage.setItem(STORAGE_TOKEN_KEY, token);
    if (usuario) localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(usuario));
  };

  const limparSessao = () => {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
  };

  const escaparHtml = (texto) => {
    if (texto === null || texto === undefined) return '';
    return String(texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  const mostrarAlerta = (mensagem, tipo = 'info') => {
    const container = document.getElementById('alert-container');
    if (!container) return;

    const mapaTipos = {
      success: { classe: 'alert-success', icone: 'bi-check-circle-fill' },
      danger: { classe: 'alert-danger', icone: 'bi-exclamation-octagon-fill' },
      warning: { classe: 'alert-warning', icone: 'bi-exclamation-triangle-fill' },
      info: { classe: 'alert-info', icone: 'bi-info-circle-fill' }
    };
    const cfg = mapaTipos[tipo] || mapaTipos.info;

    const el = document.createElement('div');
    el.className = `alert ${cfg.classe} alert-dismissible fade show d-flex align-items-start gap-2 mb-0`;
    el.setAttribute('role', 'alert');
    el.innerHTML = `
      <i class="bi ${cfg.icone} mt-1 flex-shrink-0" aria-hidden="true"></i>
      <div class="small flex-grow-1">${escaparHtml(mensagem)}</div>
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Fechar aviso"></button>
    `;

    container.appendChild(el);
    setTimeout(() => {
      if (!el.isConnected) return;
      if (window.bootstrap?.Alert) {
        window.bootstrap.Alert.getOrCreateInstance(el).close();
      } else {
        el.remove();
      }
    }, 5500);
  };

  const formatarMoeda = (valor) => {
    const num = Number(valor);
    if (!Number.isFinite(num) || num <= 0) return 'Sob consulta';
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const renderEstrelas = (nota) => {
    const valor = Number(nota) || 0;
    const arredondado = Math.round(valor * 2) / 2;
    let html = '<span class="stars-rating" aria-label="Nota ' + valor.toFixed(1) + ' de 5">';
    for (let i = 1; i <= 5; i += 1) {
      if (arredondado >= i) {
        html += '<i class="bi bi-star-fill" aria-hidden="true"></i>';
      } else if (arredondado >= i - 0.5) {
        html += '<i class="bi bi-star-half" aria-hidden="true"></i>';
      } else {
        html += '<i class="bi bi-star" aria-hidden="true"></i>';
      }
    }
    html += '</span>';
    return html;
  };

  const resolverMidiaUrl = (url) => {
    if (!url) return '';
    const limpo = String(url).trim();
    if (/^(https?:)?\/\//i.test(limpo) || limpo.startsWith('data:')) {
      return limpo;
    }
    const caminho = limpo.startsWith('/') ? limpo : `/${limpo}`;
    return `${API_BASE}${caminho}`;
  };

  const tratarResposta = async (response, endpoint, silencioso = false) => {
    const contentType = response.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const texto = await response.text();
      data = texto ? { mensagem: texto } : {};
    }

    if (response.status === 401) {
      const ehLogin = String(endpoint).includes('/auth/login');
      const msg = data?.erro || 'Sua sessão expirou ou você precisa fazer login para continuar.';
      if (!ehLogin) {
        limparSessao();
        window.ChaveCerta.authView?.atualizarHeaderSessao?.();
        if (!silencioso) mostrarAlerta(msg, 'warning');
        window.ChaveCerta.authView?.abrirModalLogin?.();
      } else if (!silencioso) {
        mostrarAlerta(msg, 'danger');
      }
      throw new Error(msg);
    }

    if (!response.ok) {
      const msg = data?.erro || data?.mensagem || `Erro HTTP ${response.status} ao processar requisição.`;
      if (!silencioso) {
        mostrarAlerta(msg, 'danger');
      }
      throw new Error(msg);
    }

    return data;
  };

  const request = async (endpoint, options = {}) => {
    const {
      method = 'GET',
      body = undefined,
      headers = {},
      silencioso = false
    } = options;

    const reqHeaders = { ...headers };
    const token = getToken();
    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    }

    let reqBody = body;
    if (body !== undefined && body !== null && !(body instanceof FormData) && typeof body !== 'string') {
      reqHeaders['Content-Type'] = 'application/json';
      reqBody = JSON.stringify(body);
    }

    const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: reqHeaders,
        body: reqBody
      });
    } catch {
      const msgRede = 'Não foi possível conectar ao servidor da API (verifique se o backend está ativo na porta 3000).';
      if (!silencioso) mostrarAlerta(msgRede, 'danger');
      throw new Error(msgRede);
    }

    return tratarResposta(response, endpoint, silencioso);
  };

  const upload = async (endpoint, formData, method = 'POST', options = {}) => {
    const { silencioso = false } = options;
    const reqHeaders = {};
    const token = getToken();
    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    }

    const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: reqHeaders,
        body: formData
      });
    } catch {
      const msgRede = 'Falha de conexão durante o envio do arquivo para a API.';
      if (!silencioso) mostrarAlerta(msgRede, 'danger');
      throw new Error(msgRede);
    }

    return tratarResposta(response, endpoint, silencioso);
  };

  window.ChaveCerta.api = {
    API_BASE,
    getToken,
    getUsuario,
    setSessao,
    limparSessao,
    mostrarAlerta,
    request,
    upload,
    formatarMoeda,
    renderEstrelas,
    escaparHtml,
    resolverMidiaUrl
  };
})();
