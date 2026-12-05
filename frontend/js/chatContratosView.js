(() => {
  'use strict';

  window.ChaveCerta = window.ChaveCerta || {};

  const MODAL_CONTAINER_ID = 'chavecerta-negociacao-modals';
  const PRINT_AREA_ID = 'chavecerta-print-area';
  const PRINT_STYLE_ID = 'chavecerta-print-style';

  const TIPOS_CONTRATO = {
    locacao_residencial: 'Locação Residencial',
    locacao_temporada: 'Locação por Temporada',
    locacao_comercial: 'Locação Comercial',
    arrendamento_rural: 'Arrendamento Rural',
    promessa_compra_venda: 'Promessa de Compra e Venda'
  };

  const GARANTIAS_LOCATICIAS = [
    { valor: 'nenhuma', rotulo: 'Sem Garantia', detalhe: 'Locação sem garantia acessória.' },
    { valor: 'caucao_3x', rotulo: 'Caução (máx. 3x aluguel)', detalhe: 'Depósito limitado a 3 meses de aluguel (art. 38, § 2º).' },
    { valor: 'fiador', rotulo: 'Fiador', detalhe: 'Terceiro garantidor com idoneidade financeira/patrimonial.' },
    { valor: 'seguro_fianca', rotulo: 'Seguro-Fiança', detalhe: 'Apólice seguradora cobrindo aluguel e encargos.' },
    { valor: 'cessao_fiduciaria', rotulo: 'Cessão Fiduciária', detalhe: 'Cotas de fundo de investimento vinculadas à locação.' }
  ];

  const GARANTIAS_MAP = GARANTIAS_LOCATICIAS.reduce((acc, item) => {
    acc[item.valor] = item.rotulo;
    return acc;
  }, {});

  const PLACEHOLDERS_MODELO = [
    '{{CLIENTE_NOME}}',
    '{{IMOVEL_TITULO}}',
    '{{IMOVEL_ENDERECO}}',
    '{{VALOR}}',
    '{{PRAZO}}',
    '{{GARANTIA}}',
    '{{INVENTARIO_MOBILIA}}',
    '{{CORRETOR_NOME}}',
    '{{CRECI}}',
    '{{DATA_ATUAL}}'
  ];

  const state = {
    container: null,
    conversaIdAtiva: null,
    conversaAtual: null,
    imovelConversaAtual: null,
    ultimaAssinaturaMensagens: '',
    ultimaAssinaturaConversas: '',
    pollingTimer: null,
    pollingEmCurso: false,
    modelosCache: []
  };

  const getApi = () => window.ChaveCerta?.api;

  const esc = (texto) => {
    const api = getApi();
    if (api?.escaparHtml) return api.escaparHtml(texto ?? '');
    return String(texto ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  const formatarMoeda = (valor) => {
    const api = getApi();
    if (api?.formatarMoeda) return api.formatarMoeda(valor);
    const num = Number(valor || 0);
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const resolverMidiaUrl = (url) => {
    const api = getApi();
    if (api?.resolverMidiaUrl) return api.resolverMidiaUrl(url);
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    const base = api?.API_BASE || '';
    return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const formatarDataHora = (dataIso) => {
    if (!dataIso) return '—';
    const d = new Date(dataIso);
    if (Number.isNaN(d.getTime())) return String(dataIso);
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const extrairMensagemErro = (err, fallback) => {
    if (!err) return fallback;
    if (typeof err === 'string') return err;
    return err.message || err.erro || fallback;
  };

  const notificar = (mensagem, tipo = 'info') => {
    const api = getApi();
    if (api?.mostrarAlerta) {
      api.mostrarAlerta(mensagem, tipo);
    }
  };

  const badgeStatusImovel = (status) => {
    const mapa = {
      disponivel: { texto: 'Disponível', classe: 'bg-success-subtle text-success border border-success-subtle' },
      locado: { texto: 'Locado', classe: 'bg-warning-subtle text-warning-emphasis border border-warning-subtle' },
      vendido: { texto: 'Vendido', classe: 'bg-secondary-subtle text-secondary border border-secondary-subtle' }
    };
    return mapa[status] || { texto: status || 'Indefinido', classe: 'bg-light text-dark border' };
  };

  const badgeStatusContrato = (status) => {
    const mapa = {
      aguardando_assinaturas: {
        texto: 'Aguardando Assinaturas',
        classe: 'bg-warning-subtle text-warning-emphasis border border-warning-subtle'
      },
      assinado_concluido: {
        texto: 'Assinado e Concluído',
        classe: 'bg-success-subtle text-success border border-success-subtle'
      },
      cancelado: {
        texto: 'Cancelado',
        classe: 'bg-danger-subtle text-danger border border-danger-subtle'
      }
    };
    return mapa[status] || { texto: status || 'Em análise', classe: 'bg-light text-dark border' };
  };

  const descreverTipoAssinatura = (tipo) => {
    if (tipo === 'canvas') return 'Assinado na Plataforma (Canvas + SHA-256)';
    if (tipo === 'govbr_iti') return 'Assinado via Gov.br (assinador.iti.br)';
    return 'Aguardando assinatura';
  };

  const garantirInfraModais = () => {
    if (!document.getElementById(PRINT_STYLE_ID)) {
      const style = document.createElement('style');
      style.id = PRINT_STYLE_ID;
      style.textContent = `
        @media screen {
          #${PRINT_AREA_ID} {
            display: none !important;
          }
        }
        @media print {
          body > *:not(#${PRINT_AREA_ID}) { display: none !important; }
          #${PRINT_AREA_ID} {
            display: block !important;
            position: static !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 12mm !important;
            background: #ffffff !important;
            color: #111111 !important;
            font-family: Georgia, "Times New Roman", serif !important;
            font-size: 11.5pt !important;
            line-height: 1.55 !important;
          }
        }
        .cc-chat-shell {
          min-height: 70vh;
          background: #ffffff;
          border: 1px solid rgba(15, 61, 51, 0.14);
          border-radius: 1rem;
          overflow: hidden;
          box-shadow: 0 12px 32px rgba(15, 61, 51, 0.06);
        }
        .cc-chat-sidebar {
          background: #faf8f4;
          border-right: 1px solid rgba(15, 61, 51, 0.12);
          max-height: 74vh;
          overflow-y: auto;
        }
        .cc-conversa-item {
          border: 0;
          border-bottom: 1px solid rgba(15, 61, 51, 0.08);
          background: transparent;
          text-align: left;
          transition: background-color 0.15s ease;
        }
        .cc-conversa-item:hover {
          background: rgba(15, 61, 51, 0.05);
        }
        .cc-conversa-item.ativa {
          background: rgba(15, 61, 51, 0.1);
          border-left: 4px solid #0F3D33;
        }
        .cc-chat-mensagens {
          height: 50vh;
          min-height: 320px;
          overflow-y: auto;
          background: #f7f4ee;
        }
        .cc-bolha-enviada {
          background: #0F3D33;
          color: #ffffff;
          border-radius: 1rem 1rem 0.25rem 1rem;
          max-width: 78%;
        }
        .cc-bolha-recebida {
          background: #ffffff;
          color: #1C2522;
          border: 1px solid rgba(15, 61, 51, 0.12);
          border-radius: 1rem 1rem 1rem 0.25rem;
          max-width: 78%;
        }
        .cc-proposta-card {
          background: #ffffff;
          border: 2px solid #C59B27;
          border-radius: 0.85rem;
          max-width: 440px;
          width: 100%;
          box-shadow: 0 8px 20px rgba(197, 155, 39, 0.12);
        }
        .cc-contrato-folha {
          background: #fffdf9;
          border: 1px solid #dfd7c6;
          border-radius: 0.75rem;
          font-family: Georgia, "Times New Roman", serif;
          white-space: pre-wrap;
          line-height: 1.6;
          max-height: 360px;
          overflow-y: auto;
        }
        .cc-canvas-assinatura {
          width: 100%;
          height: 170px;
          background: #ffffff;
          border: 2px dashed rgba(15, 61, 51, 0.35);
          border-radius: 0.5rem;
          cursor: crosshair;
          touch-action: none;
          display: block;
        }
        @media (max-width: 991.98px) {
          .cc-chat-sidebar {
            border-right: 0;
            max-height: none;
          }
          .cc-chat-mensagens {
            height: 52vh;
          }
          .cc-bolha-enviada,
          .cc-bolha-recebida {
            max-width: 90%;
          }
        }
      `;
      document.head.appendChild(style);
    }

    let printArea = document.getElementById(PRINT_AREA_ID);
    if (!printArea) {
      printArea = document.createElement('div');
      printArea.id = PRINT_AREA_ID;
      document.body.appendChild(printArea);
    }

    let container = document.getElementById(MODAL_CONTAINER_ID);
    if (!container) {
      container = document.createElement('div');
      container.id = MODAL_CONTAINER_ID;
      container.innerHTML = `
        <div class="modal fade" id="ccModalModelos" tabindex="-1" aria-labelledby="ccModalModelosLabel" aria-hidden="true">
          <div class="modal-dialog modal-xl modal-dialog-scrollable">
            <div class="modal-content"></div>
          </div>
        </div>
        <div class="modal fade" id="ccModalProposta" tabindex="-1" aria-labelledby="ccModalPropostaLabel" aria-hidden="true">
          <div class="modal-dialog modal-lg modal-dialog-scrollable">
            <div class="modal-content"></div>
          </div>
        </div>
        <div class="modal fade" id="ccModalContrato" tabindex="-1" aria-labelledby="ccModalContratoLabel" aria-hidden="true">
          <div class="modal-dialog modal-xl modal-dialog-scrollable">
            <div class="modal-content"></div>
          </div>
        </div>
      `;
      document.body.appendChild(container);
    }
    return container;
  };

  const obterModalBootstrap = (modalId) => {
    garantirInfraModais();
    const el = document.getElementById(modalId);
    const instance = window.bootstrap.Modal.getOrCreateInstance(el);
    return { el, instance };
  };

  const pararPolling = () => {
    if (state.pollingTimer) {
      clearInterval(state.pollingTimer);
      state.pollingTimer = null;
    }
    state.pollingEmCurso = false;
  };

  const iniciarChatComCorretor = async (imovelId) => {
    const api = getApi();
    const usuario = api?.getUsuario?.();
    if (!usuario) {
      notificar('Faça login para conversar diretamente com o corretor responsável pelo imóvel.', 'warning');
      window.ChaveCerta.authView?.abrirModalLogin?.();
      return;
    }

    try {
      const resposta = await api.request('/conversas', {
        method: 'POST',
        body: { imovel_id: Number(imovelId) }
      });
      const conversa = resposta?.conversa || resposta;
      if (!conversa?.id) {
        notificar('Não foi possível identificar a conversa criada.', 'danger');
        return;
      }
      window.location.hash = `#/chat/${conversa.id}`;
    } catch {
      // Erro exibido automaticamente por api.request
    }
  };

  const gerarAssinaturaConversas = (conversas) =>
    (conversas || [])
      .map((c) => `${c.id}:${c.atualizado_em}:${c.nao_lidas}:${c.status_imovel}:${c.ultima_mensagem || ''}`)
      .join('|');

  const gerarAssinaturaMensagens = (conversa, mensagens) => {
    const msgsSig = (mensagens || [])
      .map((m) => {
        const c = m.contrato;
        const cSig = c
          ? `${c.status_contrato}:${c.assinatura_corretor_tipo}:${c.assinatura_cliente_tipo}`
          : '';
        return `${m.id}:${m.lida}:${cSig}`;
      })
      .join('|');
    return `${conversa?.id || ''}:${conversa?.status_imovel || ''}:${msgsSig}`;
  };

  const carregarListaConversas = async (forcarRender = false, silencioso = false) => {
    const api = getApi();
    const res = await api.request('/conversas', { silencioso });
    const conversas = Array.isArray(res) ? res : (res?.conversas || []);
    const novaSig = gerarAssinaturaConversas(conversas);
    if (!forcarRender && novaSig === state.ultimaAssinaturaConversas) {
      return conversas;
    }
    state.ultimaAssinaturaConversas = novaSig;
    renderizarListaConversas(conversas);
    return conversas;
  };

  const renderizarListaConversas = (conversas) => {
    const listaEl = document.getElementById('chat-lista-conversas');
    if (!listaEl) return;

    if (!conversas.length) {
      listaEl.innerHTML = `
        <div class="p-4 text-center text-muted small">
          <i class="bi bi-chat-square-text fs-2 d-block mb-2 text-secondary"></i>
          Nenhuma conversa iniciada ainda. Explore os imóveis anunciados por corretores CRECI e clique em <strong>Abrir Chat com Corretor</strong>.
        </div>
      `;
      return;
    }

    listaEl.innerHTML = conversas
      .map((c) => {
        const ativa = Number(c.id) === Number(state.conversaIdAtiva);
        const statusInfo = badgeStatusImovel(c.status_imovel);
        const creciBadge =
          c.contraparte_papel === 'corretor' && c.creci_numero
            ? `<span class="badge rounded-pill text-bg-warning ms-1">CRECI ${esc(c.creci_numero)}/${esc(c.creci_uf || 'MT')}</span>`
            : '';
        const naoLidas = Number(c.nao_lidas || 0);
        const badgeNaoLidas =
          naoLidas > 0
            ? `<span class="badge rounded-pill bg-success ms-2">${naoLidas}</span>`
            : '';
        const thumb = c.capa_url
          ? `<img src="${esc(resolverMidiaUrl(c.capa_url))}" alt="${esc(c.imovel_titulo || 'Imóvel')}" class="rounded object-fit-cover flex-shrink-0" width="48" height="48">`
          : `<div class="rounded bg-secondary-subtle d-flex align-items-center justify-content-center flex-shrink-0" style="width:48px;height:48px;"><i class="bi bi-building text-secondary"></i></div>`;

        return `
          <button type="button" class="w-100 p-3 cc-conversa-item ${ativa ? 'ativa' : ''}" data-conversa-id="${c.id}">
            <div class="d-flex align-items-start gap-2">
              ${thumb}
              <div class="flex-grow-1 min-w-0">
                <div class="d-flex justify-content-between align-items-center gap-1">
                  <span class="fw-semibold text-truncate small">${esc(c.contraparte_nome || 'Participante')}</span>
                  ${badgeNaoLidas}
                </div>
                <div class="d-flex align-items-center flex-wrap gap-1 mt-1">
                  ${creciBadge}
                  <span class="badge ${statusInfo.classe}" style="font-size:0.68rem;">${esc(statusInfo.texto)}</span>
                </div>
                <div class="small fw-medium text-dark text-truncate mt-1">${esc(c.imovel_titulo || 'Imóvel')}</div>
                <div class="small text-muted text-truncate">${esc(c.ultima_mensagem || 'Sem mensagens ainda')}</div>
              </div>
            </div>
          </button>
        `;
      })
      .join('');

    listaEl.querySelectorAll('[data-conversa-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-conversa-id'));
        if (id && id !== Number(state.conversaIdAtiva)) {
          window.location.hash = `#/chat/${id}`;
        } else if (id) {
          alternarPainelMobile(true);
        }
      });
    });
  };

  const alternarPainelMobile = (mostrarMensagens) => {
    const colLista = document.getElementById('chat-col-lista');
    const colMensagens = document.getElementById('chat-col-mensagens');
    if (!colLista || !colMensagens) return;
    if (mostrarMensagens) {
      colLista.classList.add('d-none', 'd-lg-block');
      colMensagens.classList.remove('d-none');
      colMensagens.classList.add('d-flex');
    } else {
      colLista.classList.remove('d-none');
      colMensagens.classList.add('d-none', 'd-lg-flex');
      colMensagens.classList.remove('d-flex');
    }
  };

  const carregarConversaAtiva = async (conversaId, forcarRender = false, silencioso = false) => {
    if (!conversaId) return;
    const api = getApi();
    const usuario = api.getUsuario();
    const res = await api.request(`/conversas/${conversaId}/mensagens`, { silencioso });
    const conversa = res?.conversa;
    const mensagens = res?.mensagens || [];
    if (!conversa) return;

    state.conversaAtual = conversa;
    const novaSig = gerarAssinaturaMensagens(conversa, mensagens);

    if (!forcarRender && novaSig === state.ultimaAssinaturaMensagens) {
      return;
    }

    const tinhaMensagensAntes = Boolean(state.ultimaAssinaturaMensagens);
    state.ultimaAssinaturaMensagens = novaSig;

    renderizarCabecalhoConversa(conversa, usuario);
    renderizarMensagens(mensagens, usuario, !tinhaMensagensAntes);
    alternarPainelMobile(true);
  };

  const renderizarCabecalhoConversa = (conversa, usuario) => {
    const headerEl = document.getElementById('chat-conversa-header');
    const composerEl = document.getElementById('chat-composer-wrapper');
    if (!headerEl) return;

    if (composerEl) composerEl.classList.remove('d-none');

    const statusInfo = badgeStatusImovel(conversa.status_imovel);
    const ehCorretorLogado = usuario?.papel === 'corretor' && Number(usuario.id) === Number(conversa.corretor_id);
    const contraparteNome =
      conversa.contraparte_nome || (ehCorretorLogado ? conversa.cliente_nome : conversa.corretor_nome);
    const creciNumero = conversa.creci_numero;
    const creciUf = conversa.creci_uf || 'MT';

    headerEl.innerHTML = `
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div class="d-flex align-items-center gap-2 min-w-0">
          <button type="button" id="btn-chat-voltar-lista" class="btn btn-sm btn-outline-secondary d-lg-none" aria-label="Voltar para lista de conversas">
            <i class="bi bi-arrow-left"></i>
          </button>
          <div class="min-w-0">
            <div class="d-flex align-items-center flex-wrap gap-2">
              <span class="fw-bold text-dark">${esc(contraparteNome || 'Negociação')}</span>
              ${creciNumero ? `<span class="badge rounded-pill text-bg-warning"><i class="bi bi-patch-check-fill me-1"></i>CRECI ${esc(creciNumero)}/${esc(creciUf)}</span>` : ''}
              <span class="badge ${statusInfo.classe}">${esc(statusInfo.texto)}</span>
            </div>
            <div class="small text-muted text-truncate mt-1">
              <i class="bi bi-house-door me-1"></i>
              <a href="#/imovel/${conversa.imovel_id}" class="link-success fw-medium text-decoration-none">${esc(conversa.imovel_titulo || 'Ver imóvel')}</a>
            </div>
          </div>
        </div>
        <div class="d-flex flex-wrap gap-2">
          ${
            ehCorretorLogado
              ? `
                <button type="button" id="btn-abrir-modelos-contrato" class="btn btn-sm btn-outline-dark">
                  <i class="bi bi-file-earmark-ruled me-1"></i>Meus Modelos de Contrato
                </button>
                <button type="button" id="btn-enviar-proposta-contrato" class="btn btn-sm btn-success" style="background:#0F3D33;border-color:#0F3D33;">
                  <i class="bi bi-file-earmark-plus me-1"></i>Enviar Contrato / Proposta
                </button>
              `
              : ''
          }
        </div>
      </div>
    `;

    document.getElementById('btn-chat-voltar-lista')?.addEventListener('click', () => {
      alternarPainelMobile(false);
    });
    document.getElementById('btn-abrir-modelos-contrato')?.addEventListener('click', () => {
      abrirModalModelosContrato();
    });
    document.getElementById('btn-enviar-proposta-contrato')?.addEventListener('click', () => {
      abrirModalEnviarContrato(conversa);
    });
  };

  const renderizarCardProposta = (msg) => {
    const c = msg.contrato || {};
    const status = badgeStatusContrato(c.status_contrato);
    const tipoLabel = TIPOS_CONTRATO[c.tipo_contrato] || c.tipo_contrato || 'Contrato Imobiliário';
    const garantiaLabel =
      c.finalidade_fechamento === 'locacao' && c.garantia_locaticia
        ? `<div class="small text-muted">Garantia: <strong>${esc(GARANTIAS_MAP[c.garantia_locaticia] || c.garantia_locaticia)}</strong></div>`
        : '';

    return `
      <div class="d-flex justify-content-center my-3">
        <div class="cc-proposta-card p-3">
          <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
            <div>
              <span class="badge text-bg-dark mb-1"><i class="bi bi-file-earmark-text me-1"></i>Proposta de Contrato</span>
              <h6 class="fw-bold mb-0">${esc(tipoLabel)}</h6>
            </div>
            <span class="badge ${status.classe}">${esc(status.texto)}</span>
          </div>
          <div class="fs-5 fw-bold mb-1" style="color:#0F3D33;">${esc(formatarMoeda(c.valor_final || 0))}</div>
          ${garantiaLabel}
          <div class="d-flex flex-wrap gap-2 mt-2 pt-2 border-top small">
            <span class="badge ${c.assinatura_corretor_tipo && c.assinatura_corretor_tipo !== 'pendente' ? 'bg-success-subtle text-success' : 'bg-light text-secondary border'}">
              <i class="bi ${c.assinatura_corretor_tipo && c.assinatura_corretor_tipo !== 'pendente' ? 'bi-check-circle-fill' : 'bi-clock'} me-1"></i>Corretor
            </span>
            <span class="badge ${c.assinatura_cliente_tipo && c.assinatura_cliente_tipo !== 'pendente' ? 'bg-success-subtle text-success' : 'bg-light text-secondary border'}">
              <i class="bi ${c.assinatura_cliente_tipo && c.assinatura_cliente_tipo !== 'pendente' ? 'bi-check-circle-fill' : 'bi-clock'} me-1"></i>Cliente
            </span>
          </div>
          <div class="d-grid mt-3">
            <button type="button" class="btn btn-sm btn-warning fw-semibold btn-abrir-contrato" data-contrato-id="${c.id || msg.contrato_id}">
              <i class="bi bi-pen me-1"></i>Abrir e Assinar Contrato
            </button>
          </div>
          <div class="text-end text-muted mt-2" style="font-size:0.72rem;">${esc(formatarDataHora(msg.criado_em))}</div>
        </div>
      </div>
    `;
  };

  const renderizarMensagens = (mensagens, usuario, forcarScrollFundo) => {
    const listaEl = document.getElementById('chat-mensagens-lista');
    if (!listaEl) return;

    const estavaNoFundo = listaEl.scrollHeight - listaEl.scrollTop - listaEl.clientHeight < 90;

    if (!mensagens.length) {
      listaEl.innerHTML = `
        <div class="h-100 d-flex flex-column align-items-center justify-content-center text-muted text-center p-4">
          <i class="bi bi-chat-dots fs-1 mb-2 opacity-50"></i>
          <p class="mb-0">Nenhuma mensagem trocada ainda. Envie uma mensagem abaixo para iniciar a negociação.</p>
        </div>
      `;
      return;
    }

    listaEl.innerHTML = mensagens
      .map((m) => {
        if (m.tipo_mensagem === 'sistema') {
          return `
            <div class="d-flex justify-content-center my-2">
              <div class="badge rounded-pill bg-secondary-subtle text-secondary-emphasis border px-3 py-2 text-wrap fw-normal" style="max-width:85%;">
                <i class="bi bi-shield-check me-1"></i>${esc(m.conteudo)}
                <span class="ms-2 opacity-75">(${esc(formatarDataHora(m.criado_em))})</span>
              </div>
            </div>
          `;
        }

        if (m.tipo_mensagem === 'proposta_contrato' && (m.contrato_id || m.contrato?.id)) {
          return renderizarCardProposta(m);
        }

        const ehMinha = Number(m.remetente_id) === Number(usuario?.id);
        return `
          <div class="d-flex ${ehMinha ? 'justify-content-end' : 'justify-content-start'} mb-2">
            <div class="px-3 py-2 shadow-sm ${ehMinha ? 'cc-bolha-enviada' : 'cc-bolha-recebida'}">
              ${!ehMinha && m.remetente_nome ? `<div class="small fw-semibold mb-1" style="color:#0F3D33;">${esc(m.remetente_nome)}</div>` : ''}
              <div style="white-space:pre-wrap;word-break:break-word;">${esc(m.conteudo)}</div>
              <div class="text-end mt-1 ${ehMinha ? 'text-white-50' : 'text-muted'}" style="font-size:0.7rem;">
                ${esc(formatarDataHora(m.criado_em))}
                ${ehMinha ? `<i class="bi ${m.lida ? 'bi-check2-all' : 'bi-check2'} ms-1"></i>` : ''}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    listaEl.querySelectorAll('.btn-abrir-contrato').forEach((btn) => {
      btn.addEventListener('click', () => {
        const contratoId = Number(btn.getAttribute('data-contrato-id'));
        if (contratoId) abrirModalContrato(contratoId);
      });
    });

    if (forcarScrollFundo || estavaNoFundo) {
      listaEl.scrollTop = listaEl.scrollHeight;
    }
  };

  const executarPolling = async () => {
    if (state.pollingEmCurso) return;
    if (!window.location.hash.startsWith('#/chat') || !state.container || !document.body.contains(state.container)) {
      pararPolling();
      return;
    }
    const usuario = getApi()?.getUsuario?.();
    if (!usuario) {
      pararPolling();
      return;
    }

    state.pollingEmCurso = true;
    try {
      await carregarListaConversas(false, true);
      if (state.conversaIdAtiva) {
        await carregarConversaAtiva(state.conversaIdAtiva, false, true);
      }
    } catch {
      // Silencioso durante polling em segundo plano para não interromper digitação
    } finally {
      state.pollingEmCurso = false;
    }
  };

  const renderCentralChat = async (container, conversaIdInicial = null) => {
    pararPolling();
    const api = getApi();
    const usuario = api?.getUsuario?.();

    if (!usuario) {
      container.innerHTML = `
        <div class="container py-5 text-center">
          <div class="card border-0 shadow-sm mx-auto p-4" style="max-width:480px;">
            <i class="bi bi-lock fs-1 text-warning mb-2"></i>
            <h2 class="h4 fw-bold">Acesso Restrito ao Chat</h2>
            <p class="text-muted">Faça login para acessar suas conversas com corretores e assinar contratos digitais.</p>
            <button type="button" id="btn-chat-pedir-login" class="btn btn-success" style="background:#0F3D33;border-color:#0F3D33;">Entrar na Conta</button>
          </div>
        </div>
      `;
      document.getElementById('btn-chat-pedir-login')?.addEventListener('click', () => {
        window.ChaveCerta.authView?.abrirModalLogin?.();
      });
      window.ChaveCerta.authView?.abrirModalLogin?.();
      return;
    }

    state.container = container;
    state.conversaIdAtiva = conversaIdInicial ? Number(conversaIdInicial) : null;
    state.conversaAtual = null;
    state.ultimaAssinaturaMensagens = '';
    state.ultimaAssinaturaConversas = '';

    const ehCorretor = usuario.papel === 'corretor';

    container.innerHTML = `
      <section class="container py-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h1 class="h3 fw-bold mb-0" style="color:#0F3D33;">Central de Negociação & Contratos</h1>
            <p class="text-muted small mb-0">Chat exclusivo com corretores credenciados e assinatura digital híbrida.</p>
          </div>
          ${
            ehCorretor
              ? `<button type="button" id="btn-topo-modelos" class="btn btn-outline-dark btn-sm"><i class="bi bi-file-earmark-ruled me-1"></i>Meus Modelos de Contrato</button>`
              : ''
          }
        </div>

        <div class="row g-0 cc-chat-shell">
          <div id="chat-col-lista" class="col-12 col-lg-4 cc-chat-sidebar">
            <div class="p-3 border-bottom bg-white d-flex justify-content-between align-items-center">
              <span class="fw-semibold text-dark"><i class="bi bi-chat-left-dots me-2"></i>Conversas</span>
              <span class="badge bg-light text-muted border">Atualização 3s</span>
            </div>
            <div id="chat-lista-conversas">
              <div class="p-4 text-center text-muted small">
                <div class="spinner-border spinner-border-sm me-2" role="status"></div>Carregando conversas...
              </div>
            </div>
          </div>

          <div id="chat-col-mensagens" class="col-12 col-lg-8 flex-column bg-white ${state.conversaIdAtiva ? 'd-flex' : 'd-none d-lg-flex'}">
            <div id="chat-conversa-header" class="p-3 border-bottom bg-white">
              <span class="text-muted small">Selecione uma conversa ao lado para visualizar o histórico e negociar.</span>
            </div>

            <div id="chat-mensagens-lista" class="p-3 flex-grow-1 cc-chat-mensagens">
              <div class="h-100 d-flex flex-column align-items-center justify-content-center text-muted text-center p-4">
                <i class="bi bi-shield-lock fs-1 mb-2 opacity-50"></i>
                <p class="mb-0">Negociação segura intermediada por corretor com registro CRECI e assinatura digital verificável.</p>
              </div>
            </div>

            <div id="chat-composer-wrapper" class="p-3 border-top bg-white d-none">
              <form id="chat-form-mensagem" class="d-flex gap-2 align-items-end">
                <div class="flex-grow-1">
                  <label for="chat-input-mensagem" class="visually-hidden">Digite sua mensagem</label>
                  <textarea id="chat-input-mensagem" class="form-control" rows="2" placeholder="Escreva sua mensagem para a negociação..." maxlength="2000" required></textarea>
                </div>
                <button type="submit" id="btn-enviar-mensagem" class="btn btn-success px-3 py-2" style="background:#0F3D33;border-color:#0F3D33;">
                  <i class="bi bi-send-fill"></i>
                  <span class="d-none d-sm-inline ms-1">Enviar</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('btn-topo-modelos')?.addEventListener('click', () => {
      abrirModalModelosContrato();
    });

    const formMsg = document.getElementById('chat-form-mensagem');
    const inputMsg = document.getElementById('chat-input-mensagem');

    inputMsg?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        formMsg?.requestSubmit();
      }
    });

    formMsg?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const texto = inputMsg.value.trim();
      if (!texto || !state.conversaIdAtiva) return;

      const btnEnviar = document.getElementById('btn-enviar-mensagem');
      if (btnEnviar) btnEnviar.disabled = true;
      try {
        await api.request(`/conversas/${state.conversaIdAtiva}/mensagens`, {
          method: 'POST',
          body: { conteudo: texto }
        });
        inputMsg.value = '';
        await carregarConversaAtiva(state.conversaIdAtiva, true);
        await carregarListaConversas(true);
      } catch {
        // Erro exibido automaticamente por api.request
      } finally {
        if (btnEnviar) btnEnviar.disabled = false;
        inputMsg?.focus();
      }
    });

    try {
      const conversas = await carregarListaConversas(true);
      if (!state.conversaIdAtiva && conversas.length && window.innerWidth >= 992) {
        state.conversaIdAtiva = Number(conversas[0].id);
        renderizarListaConversas(conversas);
      }
      if (state.conversaIdAtiva) {
        try {
          await carregarConversaAtiva(state.conversaIdAtiva, true);
        } catch {
          state.conversaIdAtiva = null;
        }
      }
    } catch {
      // Erro exibido automaticamente por api.request
    }

    state.pollingTimer = setInterval(() => {
      executarPolling();
    }, 3000);
  };

  const abrirModalModelosContrato = async () => {
    const api = getApi();
    const { el, instance } = obterModalBootstrap('ccModalModelos');
    const contentEl = el.querySelector('.modal-content');

    contentEl.innerHTML = `
      <div class="modal-header">
        <h5 class="modal-title fw-bold" id="ccModalModelosLabel"><i class="bi bi-file-earmark-ruled me-2"></i>Meus Modelos de Contrato</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
      </div>
      <div class="modal-body text-center py-5">
        <div class="spinner-border text-success" role="status"></div>
        <p class="text-muted mt-2 mb-0">Carregando modelos...</p>
      </div>
    `;
    instance.show();

    const renderizarCorpoModelos = async () => {
      try {
        const res = await api.request('/contratos/modelos');
        const modelos = Array.isArray(res) ? res : (res?.modelos || []);
        state.modelosCache = modelos;

        const usuario = api.getUsuario();
        const meus = modelos.filter((m) => Number(m.corretor_id) === Number(usuario?.id));
        const oficiais = modelos.filter((m) => !m.corretor_id);

        contentEl.innerHTML = `
          <div class="modal-header">
            <h5 class="modal-title fw-bold" id="ccModalModelosLabel"><i class="bi bi-file-earmark-ruled me-2"></i>Meus Modelos de Contrato</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
          </div>
          <div class="modal-body">
            <div class="row g-4">
              <div class="col-12 col-lg-6">
                <h6 class="fw-bold mb-2">Criar Novo Modelo Personalizado</h6>
                <form id="cc-form-novo-modelo">
                  <div class="mb-3">
                    <label for="cc-modelo-titulo" class="form-label fw-semibold">Título do Modelo</label>
                    <input type="text" id="cc-modelo-titulo" class="form-control" placeholder="Ex.: Locação Residencial Padrão Sinop" required>
                  </div>
                  <div class="mb-3">
                    <label for="cc-modelo-tipo" class="form-label fw-semibold">Tipo de Contrato</label>
                    <select id="cc-modelo-tipo" class="form-select" required>
                      ${Object.entries(TIPOS_CONTRATO)
                        .map(([val, lbl]) => `<option value="${val}">${esc(lbl)}</option>`)
                        .join('')}
                    </select>
                  </div>
                  <div class="mb-2">
                    <label for="cc-modelo-corpo" class="form-label fw-semibold">Texto do Modelo (Placeholders Dinâmicos)</label>
                    <div class="d-flex flex-wrap gap-1 mb-2">
                      ${PLACEHOLDERS_MODELO.map(
                        (ph) => `<button type="button" class="btn btn-xs btn-outline-secondary py-0 px-2 cc-btn-ph" data-ph="${esc(ph)}" style="font-size:0.75rem;">${esc(ph)}</button>`
                      ).join('')}
                    </div>
                    <textarea id="cc-modelo-corpo" class="form-control font-monospace small" rows="8" placeholder="Pelo presente instrumento, {{CORRETOR_NOME}} (CRECI {{CRECI}}) intermedia para {{CLIENTE_NOME}} o imóvel {{IMOVEL_TITULO}} no valor de {{VALOR}}, prazo {{PRAZO}} e garantia {{GARANTIA}}..." required></textarea>
                  </div>
                  <button type="submit" class="btn btn-success w-100 mt-2" style="background:#0F3D33;border-color:#0F3D33;">
                    <i class="bi bi-plus-circle me-1"></i>Salvar Modelo
                  </button>
                </form>
              </div>
              <div class="col-12 col-lg-6">
                <h6 class="fw-bold mb-2">Meus Modelos (${meus.length})</h6>
                <div class="list-group mb-4">
                  ${
                    meus.length
                      ? meus
                          .map(
                            (m) => `
                          <div class="list-group-item d-flex justify-content-between align-items-start gap-2">
                            <div>
                              <div class="fw-semibold">${esc(m.titulo)}</div>
                              <span class="badge bg-light text-dark border small">${esc(TIPOS_CONTRATO[m.tipo_contrato] || m.tipo_contrato)}</span>
                            </div>
                            <button type="button" class="btn btn-sm btn-outline-danger cc-btn-excluir-modelo" data-modelo-id="${m.id}" aria-label="Excluir modelo ${esc(m.titulo)}">
                              <i class="bi bi-trash"></i>
                            </button>
                          </div>
                        `
                          )
                          .join('')
                      : '<div class="list-group-item text-muted small">Você ainda não cadastrou modelos personalizados.</div>'
                  }
                </div>
                <h6 class="fw-bold mb-2">Modelos Oficiais ChaveCerta (${oficiais.length})</h6>
                <div class="list-group">
                  ${oficiais
                    .map(
                      (m) => `
                      <div class="list-group-item d-flex justify-content-between align-items-center">
                        <div>
                          <div class="fw-medium small">${esc(m.titulo)}</div>
                          <span class="badge bg-success-subtle text-success">${esc(TIPOS_CONTRATO[m.tipo_contrato] || m.tipo_contrato)}</span>
                        </div>
                        <span class="badge text-bg-light border">Oficial</span>
                      </div>
                    `
                    )
                    .join('')}
                </div>
              </div>
            </div>
          </div>
        `;

        const textareaCorpo = document.getElementById('cc-modelo-corpo');
        contentEl.querySelectorAll('.cc-btn-ph').forEach((btn) => {
          btn.addEventListener('click', () => {
            const ph = btn.getAttribute('data-ph');
            if (!textareaCorpo) return;
            const inicio = textareaCorpo.selectionStart ?? textareaCorpo.value.length;
            const fim = textareaCorpo.selectionEnd ?? textareaCorpo.value.length;
            textareaCorpo.value = `${textareaCorpo.value.slice(0, inicio)}${ph}${textareaCorpo.value.slice(fim)}`;
            textareaCorpo.focus();
            textareaCorpo.setSelectionRange(inicio + ph.length, inicio + ph.length);
          });
        });

        document.getElementById('cc-form-novo-modelo')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const titulo = document.getElementById('cc-modelo-titulo').value.trim();
          const tipo_contrato = document.getElementById('cc-modelo-tipo').value;
          const corpo_template = document.getElementById('cc-modelo-corpo').value.trim();
          try {
            await api.request('/contratos/modelos', {
              method: 'POST',
              body: { titulo, tipo_contrato, corpo_template }
            });
            notificar('Modelo de contrato salvo com sucesso!', 'success');
            await renderizarCorpoModelos();
          } catch {
            // Erro exibido automaticamente por api.request
          }
        });

        contentEl.querySelectorAll('.cc-btn-excluir-modelo').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = Number(btn.getAttribute('data-modelo-id'));
            try {
              await api.request(`/contratos/modelos/${id}`, { method: 'DELETE' });
              notificar('Modelo removido com sucesso.', 'info');
              await renderizarCorpoModelos();
            } catch {
              // Erro exibido automaticamente por api.request
            }
          });
        });
      } catch (err) {
        contentEl.innerHTML = `
          <div class="modal-header">
            <h5 class="modal-title" id="ccModalModelosLabel">Modelos de Contrato</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
          </div>
          <div class="modal-body">
            <div class="alert alert-danger mb-0">${esc(extrairMensagemErro(err, 'Erro ao carregar modelos.'))}</div>
          </div>
        `;
      }
    };

    await renderizarCorpoModelos();
  };

  const abrirModalEnviarContrato = async (conversa) => {
    const api = getApi();
    const { el, instance } = obterModalBootstrap('ccModalProposta');
    const contentEl = el.querySelector('.modal-content');

    contentEl.innerHTML = `
      <div class="modal-header">
        <h5 class="modal-title fw-bold" id="ccModalPropostaLabel">Enviar Contrato / Proposta</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
      </div>
      <div class="modal-body text-center py-5">
        <div class="spinner-border text-success" role="status"></div>
        <p class="text-muted mt-2 mb-0">Carregando modelos e dados do imóvel...</p>
      </div>
    `;
    instance.show();

    try {
      const [modelosRes, imovelRes] = await Promise.all([
        api.request('/contratos/modelos', { silencioso: true }),
        api.request(`/imoveis/${conversa.imovel_id}`, { silencioso: true }).catch(() => null)
      ]);
      const modelos = Array.isArray(modelosRes) ? modelosRes : (modelosRes?.modelos || []);
      const imovel = imovelRes?.imovel || imovelRes || {};
      state.imovelConversaAtual = imovel;

      const finalidadeInicial = imovel.finalidade === 'venda' ? 'venda' : 'locacao';
      const tipoInicial = finalidadeInicial === 'venda' ? 'promessa_compra_venda' : 'locacao_residencial';
      const valorSugerido =
        finalidadeInicial === 'venda'
          ? imovel.valor_venda || imovel.valor_locacao || ''
          : imovel.valor_locacao || imovel.valor_venda || '';
      const ehMobiliado = Boolean(Number(imovel.mobiliado));

      contentEl.innerHTML = `
        <div class="modal-header">
          <h5 class="modal-title fw-bold" id="ccModalPropostaLabel">
            <i class="bi bi-file-earmark-check me-2 text-success"></i>Enviar Contrato / Proposta
          </h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
        </div>
        <form id="cc-form-proposta-contrato">
          <div class="modal-body">
            <div class="alert alert-light border small mb-3">
              <strong>Imóvel:</strong> ${esc(conversa.imovel_titulo || imovel.titulo || '')}
              ${ehMobiliado ? '<span class="badge bg-info-subtle text-info-emphasis ms-2">Mobiliado</span>' : ''}
              <span class="ms-2">• <strong>Cliente:</strong> ${esc(conversa.cliente_nome || conversa.contraparte_nome || '')}</span>
            </div>

            <div class="row g-3">
              <div class="col-12">
                <label for="cc-prop-modelo" class="form-label fw-semibold">Modelo de Contrato</label>
                <select id="cc-prop-modelo" class="form-select">
                  <option value="">Usar modelo oficial automático conforme o tipo</option>
                  ${modelos
                    .map(
                      (m) =>
                        `<option value="${m.id}" data-tipo="${esc(m.tipo_contrato)}">${esc(m.titulo)} (${m.corretor_id ? 'Meu Modelo' : 'Oficial'})</option>`
                    )
                    .join('')}
                </select>
              </div>

              <div class="col-12 col-md-6">
                <label for="cc-prop-tipo" class="form-label fw-semibold">Tipo de Contrato</label>
                <select id="cc-prop-tipo" class="form-select" required>
                  ${Object.entries(TIPOS_CONTRATO)
                    .map(([val, lbl]) => `<option value="${val}" ${val === tipoInicial ? 'selected' : ''}>${esc(lbl)}</option>`)
                    .join('')}
                </select>
              </div>

              <div class="col-12 col-md-6">
                <label for="cc-prop-finalidade" class="form-label fw-semibold">Finalidade do Fechamento</label>
                <select id="cc-prop-finalidade" class="form-select" required>
                  <option value="locacao" ${finalidadeInicial === 'locacao' ? 'selected' : ''}>Locação</option>
                  <option value="venda" ${finalidadeInicial === 'venda' ? 'selected' : ''}>Venda</option>
                </select>
              </div>

              <div class="col-12 col-md-4">
                <label for="cc-prop-valor" class="form-label fw-semibold">Valor Final (R$)</label>
                <input type="number" step="0.01" min="1" id="cc-prop-valor" class="form-control" value="${esc(valorSugerido)}" required>
              </div>

              <div class="col-6 col-md-4">
                <label for="cc-prop-prazo" class="form-label fw-semibold">Prazo</label>
                <input type="number" min="1" id="cc-prop-prazo" class="form-control" value="12" required>
              </div>

              <div class="col-6 col-md-4">
                <label for="cc-prop-unidade" class="form-label fw-semibold">Unidade do Prazo</label>
                <select id="cc-prop-unidade" class="form-select" required>
                  <option value="meses" selected>Meses</option>
                  <option value="dias">Dias</option>
                </select>
              </div>
            </div>

            <div id="cc-prop-alerta-temporada" class="alert alert-danger mt-3 d-none" role="alert">
              <i class="bi bi-exclamation-triangle-fill me-2"></i>
              <strong>Alerta Jurídico (Lei nº 8.245/91, art. 48):</strong> A locação para temporada deve ser contratada em <strong>dias</strong> e <strong>não pode ultrapassar 90 dias</strong>.
            </div>

            <div id="cc-prop-alerta-venda" class="alert alert-warning mt-3 ${finalidadeInicial === 'venda' ? '' : 'd-none'}" role="status">
              <i class="bi bi-bank me-2"></i>
              <strong>Aviso Legal (Código Civil, arts. 108 e 1.245):</strong> A Promessa de Compra e Venda formaliza o negócio preliminar; para transferência definitiva de imóveis acima de 30 salários mínimos exige-se Escritura Pública e registro no Cartório de Registro de Imóveis.
            </div>

            <fieldset id="cc-prop-garantias-wrapper" class="mt-3 p-3 border rounded bg-light ${finalidadeInicial === 'locacao' ? '' : 'd-none'}">
              <legend class="fs-6 fw-bold mb-1">Garantia Locatícia Única</legend>
              <p class="small text-muted mb-2">
                <i class="bi bi-shield-exclamation me-1"></i>
                <strong>Proibição de Cumulação (Lei nº 8.245/91, art. 37, parágrafo único):</strong> É vedada, sob pena de nulidade, mais de uma modalidade de garantia num mesmo contrato.
              </p>
              <div class="row g-2">
                ${GARANTIAS_LOCATICIAS.map(
                  (g, idx) => `
                  <div class="col-12 col-md-6">
                    <div class="form-check p-2 border rounded bg-white h-100">
                      <input class="form-check-input ms-1 me-2" type="radio" name="garantia_locaticia" id="cc-garantia-${g.valor}" value="${g.valor}" ${idx === 0 ? 'checked' : ''}>
                      <label class="form-check-label d-block" for="cc-garantia-${g.valor}">
                        <span class="fw-semibold d-block">${esc(g.rotulo)}</span>
                        <span class="small text-muted">${esc(g.detalhe)}</span>
                      </label>
                    </div>
                  </div>
                `
                ).join('')}
              </div>
            </fieldset>

            <div class="mt-3">
              <label for="cc-prop-inventario" class="form-label fw-semibold">
                Inventário de Mobília
                <span id="cc-badge-inventario-obrigatorio" class="badge bg-danger-subtle text-danger ms-1 d-none">Obrigatório (Temporada Mobiliada)</span>
              </label>
              <textarea id="cc-prop-inventario" class="form-control" rows="2" placeholder="Descreva os móveis, eletrodomésticos e estado de conservação (obrigatório na temporada em imóvel mobiliado — art. 48, parágrafo único)."></textarea>
            </div>

            <div class="mt-3">
              <label for="cc-prop-clausulas" class="form-label fw-semibold">Cláusulas Adicionais (Opcional)</label>
              <textarea id="cc-prop-clausulas" class="form-control" rows="2" placeholder="Condições específicas combinadas no chat (reajuste, benfeitorias, entrega de chaves, etc.)"></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancelar</button>
            <button type="submit" id="cc-btn-submeter-proposta" class="btn btn-success" style="background:#0F3D33;border-color:#0F3D33;">
              <i class="bi bi-send-check me-1"></i>Gerar Contrato e Enviar no Chat
            </button>
          </div>
        </form>
      `;

      const selectModelo = document.getElementById('cc-prop-modelo');
      const selectTipo = document.getElementById('cc-prop-tipo');
      const selectFinalidade = document.getElementById('cc-prop-finalidade');
      const inputPrazo = document.getElementById('cc-prop-prazo');
      const selectUnidade = document.getElementById('cc-prop-unidade');
      const alertaTemporada = document.getElementById('cc-prop-alerta-temporada');
      const alertaVenda = document.getElementById('cc-prop-alerta-venda');
      const wrapperGarantias = document.getElementById('cc-prop-garantias-wrapper');
      const inputInventario = document.getElementById('cc-prop-inventario');
      const badgeInventarioObr = document.getElementById('cc-badge-inventario-obrigatorio');
      const btnSubmit = document.getElementById('cc-btn-submeter-proposta');

      const atualizarRegrasDinamicas = () => {
        const tipo = selectTipo.value;
        const finalidade = selectFinalidade.value;
        const prazo = Number(inputPrazo.value || 0);
        const unidade = selectUnidade.value;

        wrapperGarantias.classList.toggle('d-none', finalidade !== 'locacao');
        alertaVenda.classList.toggle('d-none', finalidade !== 'venda' && tipo !== 'promessa_compra_venda');

        const temporadaInvalida = tipo === 'locacao_temporada' && (unidade !== 'dias' || prazo > 90);
        alertaTemporada.classList.toggle('d-none', !temporadaInvalida);

        const inventarioObrigatorio = tipo === 'locacao_temporada' && ehMobiliado;
        inputInventario.required = inventarioObrigatorio;
        badgeInventarioObr.classList.toggle('d-none', !inventarioObrigatorio);

        if (btnSubmit) btnSubmit.disabled = temporadaInvalida;
      };

      selectModelo.addEventListener('change', () => {
        const opt = selectModelo.selectedOptions[0];
        const tipoModelo = opt?.getAttribute('data-tipo');
        if (tipoModelo && TIPOS_CONTRATO[tipoModelo]) {
          selectTipo.value = tipoModelo;
          selectFinalidade.value = tipoModelo === 'promessa_compra_venda' ? 'venda' : 'locacao';
          if (tipoModelo === 'locacao_temporada') {
            selectUnidade.value = 'dias';
            if (Number(inputPrazo.value) > 90 || Number(inputPrazo.value) === 12) inputPrazo.value = '30';
          }
          atualizarRegrasDinamicas();
        }
      });

      selectTipo.addEventListener('change', () => {
        if (selectTipo.value === 'promessa_compra_venda') {
          selectFinalidade.value = 'venda';
        } else {
          selectFinalidade.value = 'locacao';
          if (selectTipo.value === 'locacao_temporada') {
            selectUnidade.value = 'dias';
            if (Number(inputPrazo.value) === 12) inputPrazo.value = '30';
          }
        }
        atualizarRegrasDinamicas();
      });

      selectFinalidade.addEventListener('change', atualizarRegrasDinamicas);
      inputPrazo.addEventListener('input', atualizarRegrasDinamicas);
      selectUnidade.addEventListener('change', atualizarRegrasDinamicas);
      atualizarRegrasDinamicas();

      document.getElementById('cc-form-proposta-contrato').addEventListener('submit', async (e) => {
        e.preventDefault();
        const tipo = selectTipo.value;
        const finalidade = selectFinalidade.value;
        const prazo = Number(inputPrazo.value);
        const unidade = selectUnidade.value;
        const valor = Number(document.getElementById('cc-prop-valor').value);
        const inventario = inputInventario.value.trim();

        if (tipo === 'locacao_temporada' && (unidade !== 'dias' || prazo > 90)) {
          notificar('Locação por temporada exige prazo em dias de no máximo 90 dias (Lei 8.245/91, art. 48).', 'danger');
          return;
        }
        if (tipo === 'locacao_temporada' && ehMobiliado && !inventario) {
          notificar('Preencha o inventário de mobília (obrigatório para temporada em imóvel mobiliado).', 'warning');
          inputInventario.focus();
          return;
        }

        const garantiaSelecionada =
          finalidade === 'locacao'
            ? contentEl.querySelector('input[name="garantia_locaticia"]:checked')?.value || 'nenhuma'
            : 'nenhuma';

        const payload = {
          conversa_id: Number(conversa.id),
          modelo_id: selectModelo.value ? Number(selectModelo.value) : null,
          tipo_contrato: tipo,
          finalidade_fechamento: finalidade,
          valor_final: valor,
          prazo_meses_ou_dias: prazo,
          unidade_prazo: unidade,
          garantia_locaticia: garantiaSelecionada,
          inventario_mobilia: inventario,
          clausulas_extras: document.getElementById('cc-prop-clausulas').value.trim()
        };

        if (btnSubmit) btnSubmit.disabled = true;
        try {
          await api.request('/contratos', {
            method: 'POST',
            body: payload
          });
          instance.hide();
          notificar('Proposta de contrato gerada e enviada na conversa!', 'success');
          if (state.conversaIdAtiva) {
            await carregarConversaAtiva(state.conversaIdAtiva, true);
            await carregarListaConversas(true);
          }
        } catch {
          if (btnSubmit) btnSubmit.disabled = false;
        }
      });
    } catch (err) {
      contentEl.innerHTML = `
        <div class="modal-header">
          <h5 class="modal-title" id="ccModalPropostaLabel">Enviar Contrato / Proposta</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
        </div>
        <div class="modal-body">
          <div class="alert alert-danger mb-0">${esc(extrairMensagemErro(err, 'Erro ao preparar proposta.'))}</div>
        </div>
      `;
    }
  };

  const montarBlocoAssinante = (titulo, tipo, dados, ip, em) => {
    const assinado = tipo && tipo !== 'pendente';
    let visual = '<div class="small text-muted">Aguardando assinatura desta parte.</div>';

    if (assinado && tipo === 'canvas' && dados) {
      visual = `
        <div class="mt-2 p-2 bg-white border rounded text-center">
          <img src="${esc(dados)}" alt="Assinatura digital de ${esc(titulo)}" style="max-height:70px;max-width:100%;">
        </div>
      `;
    } else if (assinado && tipo === 'govbr_iti' && dados) {
      const pdfUrl = resolverMidiaUrl(dados);
      visual = `
        <div class="mt-2">
          <a href="${esc(pdfUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-primary">
            <i class="bi bi-file-earmark-pdf me-1"></i>Baixar PDF Assinado (Gov.br)
          </a>
        </div>
      `;
    }

    return `
      <div class="col-12 col-md-6">
        <div class="p-3 border rounded h-100 ${assinado ? 'bg-success-subtle border-success-subtle' : 'bg-light'}">
          <div class="d-flex justify-content-between align-items-center mb-1">
            <strong class="small">${esc(titulo)}</strong>
            <span class="badge ${assinado ? 'text-bg-success' : 'text-bg-warning'}">${assinado ? 'Assinado' : 'Pendente'}</span>
          </div>
          <div class="small fw-medium">${esc(descreverTipoAssinatura(tipo))}</div>
          ${assinado ? `<div class="text-muted mt-1" style="font-size:0.75rem;">Em ${esc(formatarDataHora(em))}${ip ? ` • IP: ${esc(ip)}` : ''}</div>` : ''}
          ${visual}
        </div>
      </div>
    `;
  };

  const imprimirContratoParaGovBr = (contrato) => {
    garantirInfraModais();
    const printArea = document.getElementById(PRINT_AREA_ID);
    if (!printArea) return;

    const tipoLabel = TIPOS_CONTRATO[contrato.tipo_contrato] || contrato.tipo_contrato;
    const corretorNome = contrato.corretor_nome || contrato.corretor?.nome || '';
    const creciNum = contrato.creci_numero || contrato.corretor_creci || contrato.corretor?.creci_numero || '';
    const creciUf = contrato.creci_uf || contrato.corretor?.creci_uf || 'MT';
    const clienteNome = contrato.cliente_nome || contrato.cliente?.nome || '';
    const imovelTitulo = contrato.imovel_titulo || contrato.imovel?.titulo || '';

    printArea.innerHTML = `
      <div style="border-bottom:2px solid #0F3D33;padding-bottom:10px;margin-bottom:16px;">
        <h2 style="margin:0;color:#0F3D33;">ChaveCerta — Instrumento Particular de ${esc(tipoLabel)}</h2>
        <div style="font-size:10pt;color:#444;margin-top:4px;">
          Contrato #${esc(contrato.id)} • Imóvel: ${esc(imovelTitulo)} • Valor: ${esc(formatarMoeda(contrato.valor_final))}
        </div>
      </div>
      <div style="white-space:pre-wrap;margin-bottom:20px;">${esc(contrato.texto_congelado || '')}</div>
      <div style="border:1px solid #999;padding:10px;font-size:9.5pt;background:#f9f9f9;">
        <div><strong>Hash SHA-256 de Integridade:</strong> <code>${esc(contrato.hash_sha256 || '')}</code></div>
        <div style="margin-top:4px;"><strong>Corretor (${esc(corretorNome)} — CRECI ${esc(creciNum)}/${esc(creciUf)}):</strong> ${esc(descreverTipoAssinatura(contrato.assinatura_corretor_tipo))}</div>
        <div style="margin-top:2px;"><strong>Cliente (${esc(clienteNome)}):</strong> ${esc(descreverTipoAssinatura(contrato.assinatura_cliente_tipo))}</div>
        <div style="margin-top:6px;color:#555;">Documento emitido para conferência e assinatura eletrônica qualificada/avançada (MP nº 2.200-2/2001 e assinador.iti.br).</div>
      </div>
    `;

    window.print();
  };

  const inicializarCanvasAssinatura = (canvas, btnLimpar) => {
    if (!canvas) return { temRisco: () => false };
    const ctx = canvas.getContext('2d');
    let desenhando = false;
    let riscou = false;

    const ajustarResolucao = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const largura = Math.max(rect.width || 500, 300);
      const altura = Math.max(rect.height || 170, 150);
      canvas.width = Math.round(largura * ratio);
      canvas.height = Math.round(altura * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.strokeStyle = '#0F3D33';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    };

    ajustarResolucao();

    const obterPosicao = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (canvas.width !== Math.round(canvas.getBoundingClientRect().width * (window.devicePixelRatio || 1)) && !riscou) {
        ajustarResolucao();
      }
      canvas.setPointerCapture?.(e.pointerId);
      const pos = obterPosicao(e);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      desenhando = true;
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!desenhando) return;
      e.preventDefault();
      const pos = obterPosicao(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      riscou = true;
    });

    const encerrarDesenho = (e) => {
      if (!desenhando) return;
      desenhando = false;
      ctx.closePath();
      if (e?.pointerId !== undefined) {
        try {
          canvas.releasePointerCapture?.(e.pointerId);
        } catch {
          // ignore if not captured
        }
      }
    };

    canvas.addEventListener('pointerup', encerrarDesenho);
    canvas.addEventListener('pointercancel', encerrarDesenho);

    btnLimpar?.addEventListener('click', () => {
      ajustarResolucao();
      riscou = false;
    });

    return {
      temRisco: () => riscou,
      reajustarSeVazio: () => {
        if (!riscou) ajustarResolucao();
      }
    };
  };

  const abrirModalContrato = async (contratoId) => {
    const api = getApi();
    const usuario = api?.getUsuario?.();
    if (!usuario) {
      notificar('Faça login para visualizar e assinar contratos.', 'warning');
      window.ChaveCerta.authView?.abrirModalLogin?.();
      return;
    }

    const { el, instance } = obterModalBootstrap('ccModalContrato');
    const contentEl = el.querySelector('.modal-content');
    const jaAberto = el.classList.contains('show');

    if (!jaAberto) {
      contentEl.innerHTML = `
        <div class="modal-header">
          <h5 class="modal-title fw-bold" id="ccModalContratoLabel">Contrato Digital</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
        </div>
        <div class="modal-body text-center py-5">
          <div class="spinner-border text-success" role="status"></div>
          <p class="text-muted mt-2 mb-0">Carregando contrato e assinaturas...</p>
        </div>
      `;
      instance.show();
    }

    try {
      const res = await api.request(`/contratos/${contratoId}`);
      const c = res?.contrato || res;
      const status = badgeStatusContrato(c.status_contrato);
      const tipoLabel = TIPOS_CONTRATO[c.tipo_contrato] || c.tipo_contrato;
      const corretorNome = c.corretor_nome || c.corretor?.nome || '';
      const creciNum = c.creci_numero || c.corretor_creci || c.corretor?.creci_numero || '';
      const creciUf = c.creci_uf || c.corretor?.creci_uf || 'MT';
      const clienteNome = c.cliente_nome || c.cliente?.nome || '';
      const imovelTitulo = c.imovel_titulo || c.imovel?.titulo || '';
      const prazoTexto = c.prazo_meses_ou_dias ? ` • Prazo: ${c.prazo_meses_ou_dias} ${c.unidade_prazo || 'meses'}` : '';
      const garantiaTexto =
        c.finalidade_fechamento === 'locacao' && c.garantia_locaticia
          ? ` • Garantia: ${GARANTIAS_MAP[c.garantia_locaticia] || c.garantia_locaticia}`
          : '';

      const ehCorretorDoContrato = Number(usuario.id) === Number(c.corretor_id);
      const ehClienteDoContrato = Number(usuario.id) === Number(c.cliente_id);
      const minhaAssinaturaTipo = ehCorretorDoContrato
        ? c.assinatura_corretor_tipo
        : ehClienteDoContrato
          ? c.assinatura_cliente_tipo
          : 'pendente';
      const euJaAssinei = minhaAssinaturaTipo && minhaAssinaturaTipo !== 'pendente';
      const podeAssinar = (ehCorretorDoContrato || ehClienteDoContrato) && c.status_contrato !== 'cancelado' && !euJaAssinei;

      const ehVenda = c.tipo_contrato === 'promessa_compra_venda' || c.finalidade_fechamento === 'venda';

      contentEl.innerHTML = `
        <div class="modal-header">
          <div>
            <h5 class="modal-title fw-bold mb-0" id="ccModalContratoLabel">
              <i class="bi bi-file-earmark-lock me-2 text-success"></i>${esc(tipoLabel)} #${esc(c.id)}
            </h5>
            <div class="small text-muted">${esc(imovelTitulo)} • Valor: <strong>${esc(formatarMoeda(c.valor_final))}</strong>${esc(prazoTexto)}${esc(garantiaTexto)}</div>
          </div>
          <div class="d-flex align-items-center gap-2">
            <span class="badge ${status.classe}">${esc(status.texto)}</span>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
          </div>
        </div>

        <div class="modal-body">
          ${
            ehVenda
              ? `
              <div class="alert alert-warning small">
                <i class="bi bi-bank me-2"></i>
                <strong>Atenção Legal (Código Civil, art. 108 e art. 1.245):</strong> Este instrumento é uma <strong>Promessa de Compra e Venda</strong>. Para imóveis com valor superior a 30 salários mínimos, a transferência definitiva da propriedade exige <strong>Escritura Pública em Cartório de Notas</strong> e posterior registro no Cartório de Registro de Imóveis.
              </div>
            `
              : ''
          }

          <div class="row g-3 mb-3">
            ${montarBlocoAssinante(
              `Corretor: ${corretorNome} (CRECI ${creciNum}/${creciUf})`,
              c.assinatura_corretor_tipo,
              c.assinatura_corretor_dados,
              c.assinatura_corretor_ip,
              c.assinatura_corretor_em
            )}
            ${montarBlocoAssinante(
              `Cliente: ${clienteNome}`,
              c.assinatura_cliente_tipo,
              c.assinatura_cliente_dados,
              c.assinatura_cliente_ip,
              c.assinatura_cliente_em
            )}
          </div>

          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 p-2 px-3 mb-3 rounded bg-light border small">
            <div class="text-truncate">
              <i class="bi bi-fingerprint me-1 text-success"></i>
              <strong>Hash SHA-256 de Integridade:</strong>
              <code class="ms-1">${esc(c.hash_sha256 || 'N/A')}</code>
            </div>
            <button type="button" id="cc-btn-imprimir-contrato" class="btn btn-sm btn-outline-dark">
              <i class="bi bi-printer me-1"></i>Gerar / Imprimir PDF do Contrato
            </button>
          </div>

          <div class="cc-contrato-folha p-4 mb-4">${esc(c.texto_congelado || '')}</div>

          ${
            euJaAssinei
              ? `
              <div class="alert alert-success d-flex align-items-center justify-content-between flex-wrap gap-2 mb-0">
                <div>
                  <i class="bi bi-check-circle-fill me-2"></i>
                  <strong>Sua assinatura já foi registrada</strong> (${esc(descreverTipoAssinatura(minhaAssinaturaTipo))}).
                  ${c.status_contrato === 'assinado_concluido' ? ' Ambas as partes assinaram e o contrato está concluído!' : ' Aguardando a assinatura da outra parte.'}
                </div>
                <a href="https://validar.iti.gov.br" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-success">
                  <i class="bi bi-box-arrow-up-right me-1"></i>Conferir em validar.iti.gov.br
                </a>
              </div>
            `
              : ''
          }

          ${
            podeAssinar
              ? `
              <div class="card border-success-subtle">
                <div class="card-header bg-white">
                  <h6 class="fw-bold mb-2"><i class="bi bi-pen-fill me-2 text-success"></i>Escolha como Assinar Digitalmente</h6>
                  <ul class="nav nav-tabs card-header-tabs" id="ccTabsAssinatura" role="tablist">
                    <li class="nav-item" role="presentation">
                      <button class="nav-link active" id="cc-tab-canvas-btn" data-bs-toggle="tab" data-bs-target="#cc-tab-canvas" type="button" role="tab" aria-controls="cc-tab-canvas" aria-selected="true">
                        <i class="bi bi-vector-pen me-1"></i>Assinatura na Plataforma (Canvas + SHA-256)
                      </button>
                    </li>
                    <li class="nav-item" role="presentation">
                      <button class="nav-link" id="cc-tab-govbr-btn" data-bs-toggle="tab" data-bs-target="#cc-tab-govbr" type="button" role="tab" aria-controls="cc-tab-govbr" aria-selected="false">
                        <i class="bi bi-patch-check me-1"></i>Assinatura Oficial Gov.br (assinador.iti.br)
                      </button>
                    </li>
                  </ul>
                </div>

                <div class="card-body tab-content">
                  <div class="tab-pane fade show active" id="cc-tab-canvas" role="tabpanel" aria-labelledby="cc-tab-canvas-btn">
                    <form id="cc-form-assinar-canvas">
                      <div class="mb-2 d-flex justify-content-between align-items-center">
                        <label for="cc-canvas-assinatura" class="form-label fw-semibold mb-0">Desenhe sua assinatura no quadro abaixo (mouse ou toque):</label>
                        <button type="button" id="cc-btn-limpar-canvas" class="btn btn-sm btn-outline-secondary">
                          <i class="bi bi-eraser me-1"></i>Limpar Assinatura
                        </button>
                      </div>
                      <canvas id="cc-canvas-assinatura" class="cc-canvas-assinatura mb-3" aria-label="Área para desenhar sua assinatura digital"></canvas>

                      <div class="form-check mb-3">
                        <input class="form-check-input" type="checkbox" id="cc-aceite-juridico" required>
                        <label class="form-check-label small" for="cc-aceite-juridico">
                          Aceito expressamente a validade jurídica desta assinatura eletrônica (<strong>MP nº 2.200-2/2001, art. 10, § 2º</strong>), vinculada ao documento integral e ao hash SHA-256 acima, com registro de data/hora e IP.
                        </label>
                      </div>

                      <button type="submit" id="cc-btn-submeter-canvas" class="btn btn-success" style="background:#0F3D33;border-color:#0F3D33;">
                        <i class="bi bi-shield-check me-1"></i>Assinar Digitalmente
                      </button>
                    </form>
                  </div>

                  <div class="tab-pane fade" id="cc-tab-govbr" role="tabpanel" aria-labelledby="cc-tab-govbr-btn">
                    <ol class="small ps-3 mb-3">
                      <li class="mb-2">
                        Clique em <strong>Gerar / Imprimir PDF do Contrato</strong> abaixo e salve como PDF no seu computador ou celular.
                        <div class="mt-1">
                          <button type="button" id="cc-btn-imprimir-govbr" class="btn btn-sm btn-outline-dark">
                            <i class="bi bi-printer me-1"></i>Gerar / Imprimir PDF do Contrato
                          </button>
                        </div>
                      </li>
                      <li class="mb-2">
                        Acesse o assinador oficial gratuito do Governo Federal (conta <strong>Gov.br Prata ou Ouro</strong>) e assine o PDF gerado:
                        <div class="mt-1">
                          <a href="https://assinador.iti.br" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-primary">
                            <i class="bi bi-box-arrow-up-right me-1"></i>Abrir assinador.iti.br
                          </a>
                          <a href="https://validar.iti.gov.br" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-secondary ms-1">
                            <i class="bi bi-search me-1"></i>Validar assinaturas (validar.iti.gov.br)
                          </a>
                        </div>
                      </li>
                      <li>Faça o upload abaixo do PDF já assinado pelo Gov.br para anexá-lo ao contrato:</li>
                    </ol>

                    <form id="cc-form-assinar-govbr" class="p-3 bg-light border rounded">
                      <div class="mb-3">
                        <label for="cc-govbr-pdf" class="form-label fw-semibold">Arquivo PDF Assinado no Gov.br (.pdf)</label>
                        <input type="file" id="cc-govbr-pdf" class="form-control" accept="application/pdf,.pdf" required>
                      </div>
                      <button type="submit" id="cc-btn-submeter-govbr" class="btn btn-primary">
                        <i class="bi bi-cloud-upload me-1"></i>Enviar PDF Assinado (Gov.br)
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            `
              : ''
          }
        </div>
      `;

      document.getElementById('cc-btn-imprimir-contrato')?.addEventListener('click', () => {
        imprimirContratoParaGovBr(c);
      });
      document.getElementById('cc-btn-imprimir-govbr')?.addEventListener('click', () => {
        imprimirContratoParaGovBr(c);
      });

      if (podeAssinar) {
        const canvasEl = document.getElementById('cc-canvas-assinatura');
        const btnLimpar = document.getElementById('cc-btn-limpar-canvas');
        const controladorCanvas = inicializarCanvasAssinatura(canvasEl, btnLimpar);

        el.addEventListener(
          'shown.bs.modal',
          () => {
            controladorCanvas.reajustarSeVazio?.();
          },
          { once: true }
        );

        document.getElementById('cc-form-assinar-canvas')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (!controladorCanvas.temRisco()) {
            notificar('Desenhe sua assinatura no quadro antes de confirmar.', 'warning');
            return;
          }
          const aceite = document.getElementById('cc-aceite-juridico')?.checked;
          if (!aceite) {
            notificar('Você deve marcar o aceite expresso de validade jurídica (MP 2.200-2/2001).', 'warning');
            return;
          }

          const btn = document.getElementById('cc-btn-submeter-canvas');
          if (btn) btn.disabled = true;
          try {
            await api.request(`/contratos/${c.id}/assinar`, {
              method: 'POST',
              body: {
                tipo_assinatura: 'canvas',
                assinatura_dados: canvasEl.toDataURL('image/png'),
                aceite_juridico: true
              }
            });
            notificar('Assinatura digital registrada com sucesso!', 'success');
            if (state.conversaIdAtiva && window.location.hash.startsWith('#/chat')) {
              await carregarConversaAtiva(state.conversaIdAtiva, true);
              await carregarListaConversas(true);
            }
            await abrirModalContrato(c.id);
          } catch {
            if (btn) btn.disabled = false;
          }
        });

        document.getElementById('cc-form-assinar-govbr')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const inputPdf = document.getElementById('cc-govbr-pdf');
          const arquivo = inputPdf?.files?.[0];
          if (!arquivo) {
            notificar('Selecione o arquivo PDF assinado pelo Gov.br.', 'warning');
            return;
          }
          if (!arquivo.name.toLowerCase().endsWith('.pdf') && arquivo.type !== 'application/pdf') {
            notificar('Envie apenas arquivos no formato PDF (.pdf).', 'warning');
            return;
          }

          const formData = new FormData();
          formData.append('tipo_assinatura', 'govbr_iti');
          formData.append('arquivo_pdf', arquivo);

          const btn = document.getElementById('cc-btn-submeter-govbr');
          if (btn) btn.disabled = true;
          try {
            await api.upload(`/contratos/${c.id}/assinar`, formData, 'POST');
            notificar('PDF assinado via Gov.br enviado com sucesso!', 'success');
            if (state.conversaIdAtiva && window.location.hash.startsWith('#/chat')) {
              await carregarConversaAtiva(state.conversaIdAtiva, true);
              await carregarListaConversas(true);
            }
            await abrirModalContrato(c.id);
          } catch {
            if (btn) btn.disabled = false;
          }
        });
      }
    } catch (err) {
      contentEl.innerHTML = `
        <div class="modal-header">
          <h5 class="modal-title" id="ccModalContratoLabel">Contrato Digital</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
        </div>
        <div class="modal-body">
          <div class="alert alert-danger mb-0">${esc(extrairMensagemErro(err, 'Não foi possível carregar o contrato.'))}</div>
        </div>
      `;
    }
  };

  window.ChaveCerta.chatContratosView = {
    renderCentralChat,
    iniciarChatComCorretor,
    abrirModalContrato,
    pararPolling
  };
})();
