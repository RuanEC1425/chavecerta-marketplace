(() => {
  window.ChaveCerta = window.ChaveCerta || {};

  const getApi = () => window.ChaveCerta.api;

  const rotulosPapel = {
    corretor: 'Corretor',
    proprietario: 'Proprietário',
    cliente: 'Cliente'
  };

  const getModalInstance = (id) => {
    const el = document.getElementById(id);
    if (!el || !window.bootstrap?.Modal) return null;
    return window.bootstrap.Modal.getOrCreateInstance(el);
  };

  const abrirModalLogin = () => {
    getModalInstance('modalCadastro')?.hide();
    getModalInstance('modalLogin')?.show();
  };

  const abrirModalCadastro = () => {
    getModalInstance('modalLogin')?.hide();
    alternarCamposPapel();
    getModalInstance('modalCadastro')?.show();
  };

  const alternarCamposPapel = () => {
    const selectPapel = document.getElementById('cadastro-papel');
    const blocoCorretor = document.getElementById('cadastro-campos-corretor');
    const blocoTelefone = document.getElementById('cadastro-campo-telefone');
    const inputCreci = document.getElementById('cadastro-creci-numero');
    const inputUf = document.getElementById('cadastro-creci-uf');
    if (!selectPapel || !blocoCorretor) return;

    const ehCorretor = selectPapel.value === 'corretor';
    blocoCorretor.classList.toggle('d-none', !ehCorretor);
    if (blocoTelefone) blocoTelefone.classList.toggle('d-none', ehCorretor);
    if (inputCreci) inputCreci.required = ehCorretor;
    if (inputUf) inputUf.required = ehCorretor;
  };

  const atualizarHeaderSessao = () => {
    const api = getApi();
    const usuario = api.getUsuario();
    const authArea = document.getElementById('header-auth-area');
    const navMeusImoveis = document.getElementById('nav-meus-imoveis-item');
    const navChat = document.getElementById('nav-chat-item');

    const podeGerirImoveis = Boolean(usuario && (usuario.papel === 'corretor' || usuario.papel === 'proprietario'));
    if (navMeusImoveis) navMeusImoveis.classList.toggle('d-none', !podeGerirImoveis);
    if (navChat) navChat.classList.toggle('d-none', !usuario);

    if (!authArea) return;

    if (!usuario) {
      authArea.innerHTML = `
        <button type="button" class="btn btn-outline-editorial btn-sm" id="btn-abrir-login">
          <i class="bi bi-box-arrow-in-right me-1" aria-hidden="true"></i>Entrar
        </button>
        <button type="button" class="btn btn-editorial btn-sm" id="btn-abrir-cadastro">
          <i class="bi bi-person-plus me-1" aria-hidden="true"></i>Cadastrar-se
        </button>
      `;
      document.getElementById('btn-abrir-login')?.addEventListener('click', abrirModalLogin);
      document.getElementById('btn-abrir-cadastro')?.addEventListener('click', abrirModalCadastro);
      return;
    }

    const nomeEsc = api.escaparHtml(usuario.nome);
    const papelTexto = rotulosPapel[usuario.papel] || api.escaparHtml(usuario.papel);
    const badgeCreci = usuario.papel === 'corretor' && usuario.creci_numero
      ? `<a href="#/corretor/${Number(usuario.id)}" class="badge badge-creci-pill text-decoration-none" title="Ver meu perfil social">CRECI ${api.escaparHtml(usuario.creci_numero)}-${api.escaparHtml(usuario.creci_uf || 'MT')}</a>`
      : '';

    authArea.innerHTML = `
      <div class="d-flex align-items-center gap-2 flex-wrap">
        <div class="text-end lh-sm">
          <div class="fw-semibold small text-dark">${nomeEsc}</div>
          <div class="d-flex align-items-center justify-content-end gap-1">
            <span class="badge bg-light text-dark border">${papelTexto}</span>
            ${badgeCreci}
          </div>
        </div>
        <button type="button" class="btn btn-outline-danger btn-sm" id="btn-sair-sessao" aria-label="Sair da conta">
          <i class="bi bi-box-arrow-right me-1" aria-hidden="true"></i>Sair
        </button>
      </div>
    `;
    document.getElementById('btn-sair-sessao')?.addEventListener('click', sair);
  };

  const sair = () => {
    const api = getApi();
    api.limparSessao();
    window.ChaveCerta.chatContratosView?.pararPolling?.();
    atualizarHeaderSessao();
    api.mostrarAlerta('Você saiu da sua conta com segurança.', 'info');

    const hashAtual = window.location.hash || '#/';
    if (hashAtual.startsWith('#/meus-imoveis') || hashAtual.startsWith('#/chat')) {
      window.location.hash = '#/';
    } else {
      window.ChaveCerta.reRenderRotaAtual?.();
    }
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    const api = getApi();
    const email = document.getElementById('login-email')?.value.trim() || '';
    const senha = document.getElementById('login-senha')?.value || '';

    if (!email || !senha) {
      api.mostrarAlerta('Informe e-mail e senha para entrar.', 'warning');
      return;
    }

    const btn = document.getElementById('btn-submit-login');
    if (btn) btn.disabled = true;
    try {
      const res = await api.request('/auth/login', {
        method: 'POST',
        body: { email, senha }
      });
      api.setSessao(res.token, res.usuario);
      atualizarHeaderSessao();
      getModalInstance('modalLogin')?.hide();
      document.getElementById('form-login')?.reset();
      api.mostrarAlerta(`Bem-vindo(a), ${res.usuario.nome}!`, 'success');
      window.ChaveCerta.reRenderRotaAtual?.();
    } catch {
      // Erro já tratado por api.request
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  const handleCadastroSubmit = async (event) => {
    event.preventDefault();
    const api = getApi();

    const nome = document.getElementById('cadastro-nome')?.value.trim() || '';
    const email = document.getElementById('cadastro-email')?.value.trim() || '';
    const senha = document.getElementById('cadastro-senha')?.value || '';
    const papel = document.getElementById('cadastro-papel')?.value || 'cliente';

    if (!nome || !email || senha.length < 6) {
      api.mostrarAlerta('Preencha nome, e-mail válido e senha com ao menos 6 caracteres.', 'warning');
      return;
    }

    const payload = { nome, email, senha, papel };
    if (papel === 'corretor') {
      payload.creci_numero = document.getElementById('cadastro-creci-numero')?.value.trim() || '';
      payload.creci_uf = (document.getElementById('cadastro-creci-uf')?.value.trim() || 'MT').toUpperCase();
      payload.regiao_atuacao = document.getElementById('cadastro-regiao-atuacao')?.value.trim() || '';
      payload.bairros_atuacao = document.getElementById('cadastro-bairros-atuacao')?.value.trim() || '';
      payload.whatsapp = document.getElementById('cadastro-whatsapp')?.value.trim() || '';
      if (!payload.creci_numero || !payload.creci_uf) {
        api.mostrarAlerta('Para contas de corretor, o número e UF do CRECI são obrigatórios.', 'warning');
        return;
      }
    } else {
      payload.telefone_contato = document.getElementById('cadastro-telefone')?.value.trim() || '';
    }

    const btn = document.getElementById('btn-submit-cadastro');
    if (btn) btn.disabled = true;
    try {
      const res = await api.request('/auth/register', {
        method: 'POST',
        body: payload
      });
      api.setSessao(res.token, res.usuario);
      atualizarHeaderSessao();
      getModalInstance('modalCadastro')?.hide();
      document.getElementById('form-cadastro')?.reset();
      alternarCamposPapel();
      api.mostrarAlerta(`Conta criada com sucesso! Bem-vindo(a), ${res.usuario.nome}.`, 'success');
      window.ChaveCerta.reRenderRotaAtual?.();
    } catch {
      // Erro já tratado por api.request
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  const validarSessaoInicial = async () => {
    const api = getApi();
    if (!api.getToken()) {
      atualizarHeaderSessao();
      return;
    }
    try {
      const res = await api.request('/auth/me', { silencioso: true });
      if (res?.usuario) {
        api.setSessao(api.getToken(), res.usuario);
      }
    } catch {
      api.limparSessao();
    }
    atualizarHeaderSessao();
  };

  const init = () => {
    document.getElementById('form-login')?.addEventListener('submit', handleLoginSubmit);
    document.getElementById('form-cadastro')?.addEventListener('submit', handleCadastroSubmit);
    document.getElementById('cadastro-papel')?.addEventListener('change', alternarCamposPapel);
    document.getElementById('btn-ir-para-cadastro')?.addEventListener('click', abrirModalCadastro);
    document.getElementById('btn-ir-para-login')?.addEventListener('click', abrirModalLogin);

    document.querySelectorAll('.btn-demo-login').forEach((btn) => {
      btn.addEventListener('click', () => {
        const emailInput = document.getElementById('login-email');
        const senhaInput = document.getElementById('login-senha');
        if (emailInput) emailInput.value = btn.dataset.demoEmail || '';
        if (senhaInput) senhaInput.value = btn.dataset.demoSenha || '123456';
      });
    });

    atualizarHeaderSessao();
  };

  window.ChaveCerta.authView = {
    init,
    abrirModalLogin,
    abrirModalCadastro,
    atualizarHeaderSessao,
    sair,
    validarSessaoInicial
  };
})();
