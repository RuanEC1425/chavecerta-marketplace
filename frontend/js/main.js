(() => {
  window.ChaveCerta = window.ChaveCerta || {};

  const atualizarNavAtiva = (rotaBase) => {
    const mapa = {
      vitrine: 'nav-vitrine',
      corretores: 'nav-corretores',
      'meus-imoveis': 'nav-meus-imoveis',
      chat: 'nav-chat'
    };

    document.querySelectorAll('.navbar .nav-link').forEach((link) => {
      link.classList.remove('active');
      link.removeAttribute('aria-current');
    });

    const ativoId = mapa[rotaBase];
    if (ativoId) {
      const el = document.getElementById(ativoId);
      if (el) {
        el.classList.add('active');
        el.setAttribute('aria-current', 'page');
      }
    }
  };

  const fecharMenuMobileSeAberto = () => {
    const collapseEl = document.getElementById('navbarChaveCerta');
    if (collapseEl && collapseEl.classList.contains('show') && window.bootstrap?.Collapse) {
      window.bootstrap.Collapse.getOrCreateInstance(collapseEl).hide();
    }
  };

  const parseHash = () => {
    const bruto = window.location.hash || '#/';
    const limpo = bruto.replace(/^#/, '') || '/';
    const partes = limpo.split('/').filter(Boolean);
    return { bruto, limpo, partes };
  };

  const renderRotaAtual = async () => {
    const main = document.getElementById('app-main');
    if (!main) return;

    const { partes } = parseHash();
    const rota = partes[0] || '';
    const paramId = partes[1] ? Number(partes[1]) : null;

    const ehRotaChat = rota === 'chat';
    if (!ehRotaChat) {
      window.ChaveCerta.chatContratosView?.pararPolling?.();
    }

    fecharMenuMobileSeAberto();

    if (!rota) {
      atualizarNavAtiva('vitrine');
      await window.ChaveCerta.imoveisView?.renderVitrine?.(main);
      return;
    }

    if (rota === 'imovel' && Number.isFinite(paramId) && paramId > 0) {
      atualizarNavAtiva('vitrine');
      await window.ChaveCerta.imoveisView?.renderDetalheImovel?.(main, paramId);
      return;
    }

    if (rota === 'corretores') {
      atualizarNavAtiva('corretores');
      await window.ChaveCerta.corretoresView?.renderDiretorioCorretores?.(main);
      return;
    }

    if (rota === 'corretor' && Number.isFinite(paramId) && paramId > 0) {
      atualizarNavAtiva('corretores');
      await window.ChaveCerta.corretoresView?.renderPerfilCorretor?.(main, paramId);
      return;
    }

    if (rota === 'meus-imoveis') {
      atualizarNavAtiva('meus-imoveis');
      await window.ChaveCerta.imoveisView?.renderMeusImoveis?.(main);
      return;
    }

    if (rota === 'chat') {
      atualizarNavAtiva('chat');
      if (window.ChaveCerta.chatContratosView?.renderCentralChat) {
        await window.ChaveCerta.chatContratosView.renderCentralChat(main, Number.isFinite(paramId) ? paramId : null);
      } else {
        main.innerHTML = '<div class="container"><div class="alert alert-warning">Módulo de Chat &amp; Contratos indisponível no momento.</div></div>';
      }
      return;
    }

    atualizarNavAtiva('vitrine');
    window.location.hash = '#/';
  };

  window.ChaveCerta.reRenderRotaAtual = renderRotaAtual;

  const iniciarApp = async () => {
    window.ChaveCerta.authView?.init?.();
    await window.ChaveCerta.authView?.validarSessaoInicial?.();
    await renderRotaAtual();
  };

  window.addEventListener('hashchange', () => {
    renderRotaAtual();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciarApp);
  } else {
    iniciarApp();
  }
})();
