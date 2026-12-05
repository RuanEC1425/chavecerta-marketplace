(() => {
  window.ChaveCerta = window.ChaveCerta || {};

  const getApi = () => window.ChaveCerta.api;

  const FALLBACK_IMG = 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=900&q=80';

  const rotulosTipo = {
    casa: 'Casa',
    apartamento: 'Apartamento',
    kitnet: 'Kitnet',
    quarto: 'Quarto',
    comercial: 'Comercial',
    chacara_sitio: 'Chácara / Sítio'
  };

  const rotulosFinalidade = {
    locacao: 'Locação',
    venda: 'Venda',
    ambos: 'Locação e Venda'
  };

  const rotulosStatus = {
    disponivel: { texto: 'Disponível', classe: 'badge-status-disponivel' },
    locado: { texto: 'Locado', classe: 'badge-status-locado' },
    vendido: { texto: 'Vendido', classe: 'badge-status-vendido' }
  };

  const rotulosCategoriaMidia = {
    foto: 'Foto do Imóvel',
    video: 'Vídeo Tour',
    doc_imovel: 'Documento do Imóvel (Privado)',
    doc_proprietario: 'Documento do Proprietário (Privado)'
  };

  const estadoFiltros = {
    busca: '',
    finalidade: '',
    regiao: '',
    bairro: '',
    zona: '',
    tipo: '',
    valor_min: '',
    valor_max: '',
    nota_imovel_min: '',
    nota_corretor_min: '',
    ordem: 'score_desc'
  };

  let opcoesFiltrosCache = { regioes: [], bairros: [] };
  let imovelExclusaoPendente = null;
  let imovelMidiaAtualId = null;
  let listenersModaisRegistrados = false;

  const getModal = (id) => {
    const el = document.getElementById(id);
    return el && window.bootstrap?.Modal ? window.bootstrap.Modal.getOrCreateInstance(el) : null;
  };

  const extrairListaImoveis = (res) => {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.imoveis)) return res.imoveis;
    if (Array.isArray(res?.data)) return res.data;
    return [];
  };

  const renderBadgeAnunciante = (imovel) => {
    const destaque = Number(imovel.destaque) === 1;
    if (imovel.anunciante_papel === 'corretor') {
      if (destaque) {
        return '<span class="badge-destaque-creci"><i class="bi bi-award-fill me-1" aria-hidden="true"></i>DESTAQUE • CRECI-MT</span>';
      }
      return `<span class="badge-proprietario-verificado"><i class="bi bi-patch-check-fill me-1" aria-hidden="true"></i>CRECI ${getApi().escaparHtml(imovel.creci_numero || '')}-${getApi().escaparHtml(imovel.creci_uf || 'MT')}</span>`;
    }
    if (destaque) {
      return '<span class="badge-proprietario-verificado"><i class="bi bi-shield-fill-check me-1" aria-hidden="true"></i>PROPRIETÁRIO VERIFICADO</span>';
    }
    return '<span class="badge-proprietario-direto">Anúncio Direto</span>';
  };

  const renderBlocoPreco = (imovel) => {
    const api = getApi();
    const loc = Number(imovel.valor_locacao);
    const ven = Number(imovel.valor_venda);
    const partes = [];
    if (loc > 0 && (imovel.finalidade === 'locacao' || imovel.finalidade === 'ambos')) {
      partes.push(`<div><span class="small text-muted-editorial">Locação:</span> <strong class="fs-5 text-editorial">${api.formatarMoeda(loc)}/mês</strong></div>`);
    }
    if (ven > 0 && (imovel.finalidade === 'venda' || imovel.finalidade === 'ambos')) {
      partes.push(`<div><span class="small text-muted-editorial">Venda:</span> <strong class="fs-5 text-editorial">${api.formatarMoeda(ven)}</strong></div>`);
    }
    if (!partes.length) {
      partes.push('<div><strong class="fs-5 text-editorial">Valor sob consulta</strong></div>');
    }
    return partes.join('');
  };

  const renderCardImovel = (imovel) => {
    const api = getApi();
    const statusCfg = rotulosStatus[imovel.status_imovel] || rotulosStatus.disponivel;
    const score = Math.max(0, Math.min(100, Number(imovel.score_visibilidade) || 0));
    const notaImovel = Number(imovel.nota_imovel_geral) || 0;
    const notaCorretor = Number(imovel.nota_corretor) || 0;
    const capaSrc = imovel.capa_url ? api.resolverMidiaUrl(imovel.capa_url) : FALLBACK_IMG;

    return `
      <div class="col-md-6 col-xl-4">
        <article class="property-card">
          <div class="property-media-wrap">
            <img
              src="${api.escaparHtml(capaSrc)}"
              alt="Foto do imóvel ${api.escaparHtml(imovel.titulo)}"
              loading="lazy"
              onerror="this.onerror=null;this.src='${FALLBACK_IMG}';"
            >
            <div class="property-badges-top">
              ${renderBadgeAnunciante(imovel)}
              <span class="badge-status-imovel ${statusCfg.classe}">${statusCfg.texto}</span>
            </div>
          </div>

          <div class="p-3 p-lg-4 d-flex flex-column flex-grow-1">
            <div class="d-flex justify-content-between align-items-center gap-2 mb-1 small text-muted-editorial">
              <span><i class="bi bi-geo-alt-fill text-gold me-1" aria-hidden="true"></i>${api.escaparHtml(imovel.bairro)} • ${api.escaparHtml(imovel.regiao_cidade)}</span>
              <span class="text-uppercase fw-semibold">${api.escaparHtml(imovel.zona || 'urbano')}</span>
            </div>

            <h3 class="h5 font-editorial mb-2">${api.escaparHtml(imovel.titulo)}</h3>

            <div class="d-flex flex-wrap gap-2 small text-muted-editorial mb-3">
              <span class="badge bg-light text-dark border">${rotulosTipo[imovel.tipo] || api.escaparHtml(imovel.tipo)}</span>
              <span><i class="bi bi-door-open me-1" aria-hidden="true"></i>${Number(imovel.quartos) || 0} qts</span>
              <span><i class="bi bi-droplet me-1" aria-hidden="true"></i>${Number(imovel.banheiros) || 0} ban</span>
              <span><i class="bi bi-arrows-fullscreen me-1" aria-hidden="true"></i>${Number(imovel.area_m2) || 0} m²</span>
              ${Number(imovel.mobiliado) === 1 ? '<span class="badge bg-success-subtle text-success border border-success-subtle">Mobiliado</span>' : ''}
            </div>

            <div class="mb-3">${renderBlocoPreco(imovel)}</div>

            <!-- Score de Confiança -->
            <div class="score-box mb-3">
              <div class="d-flex justify-content-between align-items-center small mb-1">
                <span class="fw-semibold text-editorial">Score de Confiança</span>
                <span class="fw-bold text-editorial">${score}%</span>
              </div>
              <div class="progress score-progress" role="progressbar" aria-label="Score de confiança do anúncio" aria-valuenow="${score}" aria-valuemin="0" aria-valuemax="100">
                <div class="progress-bar" style="width: ${score}%"></div>
              </div>
            </div>

            <!-- Avaliações & Anunciante -->
            <div class="d-flex justify-content-between align-items-center small mb-3 flex-wrap gap-2">
              <div class="d-flex align-items-center gap-1">
                ${api.renderEstrelas(notaImovel)}
                <span class="fw-semibold">${notaImovel.toFixed(1)}</span>
                <span class="text-muted-editorial">(${Number(imovel.total_avaliacoes) || 0})</span>
              </div>
              ${imovel.anunciante_papel === 'corretor'
                ? `<a href="#/corretor/${Number(imovel.usuario_id)}" class="text-decoration-none text-editorial fw-semibold">
                    <i class="bi bi-person-badge me-1" aria-hidden="true"></i>${api.escaparHtml(imovel.anunciante_nome)} (${notaCorretor.toFixed(1)}★)
                  </a>`
                : `<span class="text-muted-editorial"><i class="bi bi-person me-1" aria-hidden="true"></i>${api.escaparHtml(imovel.anunciante_nome || 'Proprietário')}</span>`
              }
            </div>

            <div class="mt-auto d-grid gap-2">
              <a href="#/imovel/${Number(imovel.id)}" class="btn btn-editorial">
                <i class="bi bi-eye me-1" aria-hidden="true"></i>Ver Detalhes e Avaliações
              </a>
            </div>
          </div>
        </article>
      </div>
    `;
  };

  const carregarOpcoesFiltros = async () => {
    const api = getApi();
    try {
      const res = await api.request('/imoveis/filtros-opcoes', { silencioso: true });
      opcoesFiltrosCache = {
        regioes: Array.isArray(res?.regioes) ? res.regioes : [],
        bairros: Array.isArray(res?.bairros) ? res.bairros : []
      };
    } catch {
      opcoesFiltrosCache = { regioes: [], bairros: [] };
    }
  };

  const montarQueryFiltros = () => {
    const params = new URLSearchParams();
    Object.entries(estadoFiltros).forEach(([chave, valor]) => {
      if (valor !== '' && valor !== null && valor !== undefined) {
        params.set(chave, valor);
      }
    });
    return params.toString();
  };

  const buscarERenderizarVitrineLista = async () => {
    const api = getApi();
    const listaEl = document.getElementById('vitrine-lista-imoveis');
    const contadorEl = document.getElementById('vitrine-contador');
    if (!listaEl) return;

    listaEl.innerHTML = `
      <div class="col-12 text-center py-5">
        <div class="spinner-border text-editorial" role="status">
          <span class="visually-hidden">Carregando imóveis...</span>
        </div>
        <p class="mt-2 text-muted-editorial">Carregando imóveis da vitrine...</p>
      </div>
    `;

    try {
      const qs = montarQueryFiltros();
      const res = await api.request(`/imoveis${qs ? `?${qs}` : ''}`);
      const imoveis = extrairListaImoveis(res);

      if (contadorEl) {
        contadorEl.textContent = `${imoveis.length} ${imoveis.length === 1 ? 'imóvel encontrado' : 'imóveis encontrados'}`;
      }

      if (!imoveis.length) {
        listaEl.innerHTML = `
          <div class="col-12">
            <div class="surface-card p-5 text-center">
              <i class="bi bi-search fs-1 text-gold mb-2 d-block" aria-hidden="true"></i>
              <h3 class="h4 font-editorial mb-2">Nenhum imóvel encontrado</h3>
              <p class="text-muted-editorial mb-3">Tente ampliar a faixa de preço, remover algum filtro ou redefinir a busca.</p>
              <button type="button" class="btn btn-outline-editorial" id="btn-limpar-filtros-vazio">
                <i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Limpar todos os filtros
              </button>
            </div>
          </div>
        `;
        document.getElementById('btn-limpar-filtros-vazio')?.addEventListener('click', limparFiltrosVitrine);
        return;
      }

      listaEl.innerHTML = imoveis.map(renderCardImovel).join('');
    } catch (err) {
      listaEl.innerHTML = `
        <div class="col-12">
          <div class="alert alert-danger" role="alert">
            Não foi possível carregar os imóveis: ${api.escaparHtml(err.message)}
          </div>
        </div>
      `;
    }
  };

  const limparFiltrosVitrine = () => {
    estadoFiltros.busca = '';
    estadoFiltros.finalidade = '';
    estadoFiltros.regiao = '';
    estadoFiltros.bairro = '';
    estadoFiltros.zona = '';
    estadoFiltros.tipo = '';
    estadoFiltros.valor_min = '';
    estadoFiltros.valor_max = '';
    estadoFiltros.nota_imovel_min = '';
    estadoFiltros.nota_corretor_min = '';
    estadoFiltros.ordem = 'score_desc';

    const form = document.getElementById('form-filtros-vitrine');
    if (form) form.reset();
    const ordemEl = document.getElementById('filtro-ordem');
    if (ordemEl) ordemEl.value = 'score_desc';

    buscarERenderizarVitrineLista();
  };

  const renderVitrine = async (container) => {
    const api = getApi();
    await carregarOpcoesFiltros();

    const optionsRegioes = opcoesFiltrosCache.regioes
      .map((r) => `<option value="${api.escaparHtml(r)}" ${estadoFiltros.regiao === r ? 'selected' : ''}>${api.escaparHtml(r)}</option>`)
      .join('');

    const optionsBairros = opcoesFiltrosCache.bairros
      .map((b) => `<option value="${api.escaparHtml(b)}" ${estadoFiltros.bairro === b ? 'selected' : ''}>${api.escaparHtml(b)}</option>`)
      .join('');

    container.innerHTML = `
      <div class="container">
        <!-- Hero Editorial -->
        <section class="hero-editorial mb-4">
          <div class="row align-items-center g-4">
            <div class="col-lg-8">
              <span class="hero-kicker mb-3">
                <i class="bi bi-shield-check" aria-hidden="true"></i>
                Transparência Imobiliária • Sinop e Norte de Mato Grosso
              </span>
              <h1 class="display-6 fw-bold mb-2">Encontre seu próximo imóvel com documentação verificada e contrato digital seguro.</h1>
              <p class="mb-0 text-white-50">
                Compare anúncios por Score de Confiança, consulte avaliações separadas de moradores e corretores da região, converse com corretores CRECI e assine contratos via Canvas SHA-256 ou Gov.br.
              </p>
            </div>
            <div class="col-lg-4 text-lg-end">
              <div class="d-flex flex-wrap gap-2 justify-content-lg-end">
                <a href="#/corretores" class="btn btn-gold">
                  <i class="bi bi-award me-1" aria-hidden="true"></i>Explorar Corretores CRECI
                </a>
                <button type="button" class="btn btn-outline-light" id="btn-hero-anunciar">
                  <i class="bi bi-plus-circle me-1" aria-hidden="true"></i>Anunciar Imóvel
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- Painel de Filtros Combinados (F3) -->
        <section class="filters-panel p-3 p-lg-4 mb-4" aria-label="Filtros de busca de imóveis">
          <form id="form-filtros-vitrine" class="row g-3 align-items-end">
            <div class="col-md-6 col-lg-4">
              <label for="filtro-busca" class="form-label">Buscar por palavra-chave</label>
              <input type="search" class="form-control" id="filtro-busca" placeholder="Ex.: Jardim Botânico, UNEMAT, piscina..." value="${api.escaparHtml(estadoFiltros.busca)}">
            </div>
            <div class="col-6 col-md-3 col-lg-2">
              <label for="filtro-finalidade" class="form-label">Finalidade</label>
              <select class="form-select" id="filtro-finalidade">
                <option value="">Todas</option>
                <option value="locacao" ${estadoFiltros.finalidade === 'locacao' ? 'selected' : ''}>Locação</option>
                <option value="venda" ${estadoFiltros.finalidade === 'venda' ? 'selected' : ''}>Venda</option>
                <option value="ambos" ${estadoFiltros.finalidade === 'ambos' ? 'selected' : ''}>Ambos</option>
              </select>
            </div>
            <div class="col-6 col-md-3 col-lg-2">
              <label for="filtro-tipo" class="form-label">Tipo</label>
              <select class="form-select" id="filtro-tipo">
                <option value="">Todos</option>
                <option value="casa" ${estadoFiltros.tipo === 'casa' ? 'selected' : ''}>Casa</option>
                <option value="apartamento" ${estadoFiltros.tipo === 'apartamento' ? 'selected' : ''}>Apartamento</option>
                <option value="kitnet" ${estadoFiltros.tipo === 'kitnet' ? 'selected' : ''}>Kitnet</option>
                <option value="quarto" ${estadoFiltros.tipo === 'quarto' ? 'selected' : ''}>Quarto</option>
                <option value="comercial" ${estadoFiltros.tipo === 'comercial' ? 'selected' : ''}>Comercial</option>
                <option value="chacara_sitio" ${estadoFiltros.tipo === 'chacara_sitio' ? 'selected' : ''}>Chácara / Sítio</option>
              </select>
            </div>
            <div class="col-6 col-md-4 col-lg-2">
              <label for="filtro-regiao" class="form-label">Região / Cidade</label>
              <select class="form-select" id="filtro-regiao">
                <option value="">Todas</option>
                ${optionsRegioes}
              </select>
            </div>
            <div class="col-6 col-md-4 col-lg-2">
              <label for="filtro-bairro" class="form-label">Bairro</label>
              <select class="form-select" id="filtro-bairro">
                <option value="">Todos</option>
                ${optionsBairros}
              </select>
            </div>

            <div class="col-6 col-md-4 col-lg-2">
              <label for="filtro-zona" class="form-label">Zona</label>
              <select class="form-select" id="filtro-zona">
                <option value="">Todas</option>
                <option value="urbano" ${estadoFiltros.zona === 'urbano' ? 'selected' : ''}>Urbano</option>
                <option value="rural" ${estadoFiltros.zona === 'rural' ? 'selected' : ''}>Rural</option>
              </select>
            </div>
            <div class="col-6 col-md-4 col-lg-2">
              <label for="filtro-valor-min" class="form-label">Valor mínimo (R$)</label>
              <input type="number" min="0" class="form-control" id="filtro-valor-min" placeholder="0" value="${api.escaparHtml(estadoFiltros.valor_min)}">
            </div>
            <div class="col-6 col-md-4 col-lg-2">
              <label for="filtro-valor-max" class="form-label">Valor máximo (R$)</label>
              <input type="number" min="0" class="form-control" id="filtro-valor-max" placeholder="Sem limite" value="${api.escaparHtml(estadoFiltros.valor_max)}">
            </div>
            <div class="col-6 col-md-4 col-lg-2">
              <label for="filtro-nota-imovel" class="form-label">Estrelas do Imóvel</label>
              <select class="form-select" id="filtro-nota-imovel">
                <option value="">Qualquer nota</option>
                <option value="3" ${estadoFiltros.nota_imovel_min === '3' ? 'selected' : ''}>3.0+ estrelas</option>
                <option value="4" ${estadoFiltros.nota_imovel_min === '4' ? 'selected' : ''}>4.0+ estrelas</option>
                <option value="4.5" ${estadoFiltros.nota_imovel_min === '4.5' ? 'selected' : ''}>4.5+ estrelas</option>
              </select>
            </div>
            <div class="col-6 col-md-4 col-lg-2">
              <label for="filtro-nota-corretor" class="form-label">Estrelas do Corretor</label>
              <select class="form-select" id="filtro-nota-corretor">
                <option value="">Qualquer nota</option>
                <option value="3" ${estadoFiltros.nota_corretor_min === '3' ? 'selected' : ''}>3.0+ estrelas</option>
                <option value="4" ${estadoFiltros.nota_corretor_min === '4' ? 'selected' : ''}>4.0+ estrelas</option>
                <option value="4.5" ${estadoFiltros.nota_corretor_min === '4.5' ? 'selected' : ''}>4.5+ estrelas</option>
              </select>
            </div>
            <div class="col-12 col-md-4 col-lg-2">
              <label for="filtro-ordem" class="form-label">Ordenar por</label>
              <select class="form-select" id="filtro-ordem">
                <option value="score_desc" ${estadoFiltros.ordem === 'score_desc' ? 'selected' : ''}>Maior Destaque e Score</option>
                <option value="preco_asc" ${estadoFiltros.ordem === 'preco_asc' ? 'selected' : ''}>Menor Preço</option>
                <option value="preco_desc" ${estadoFiltros.ordem === 'preco_desc' ? 'selected' : ''}>Maior Preço</option>
                <option value="nota_desc" ${estadoFiltros.ordem === 'nota_desc' ? 'selected' : ''}>Melhor Avaliação</option>
                <option value="asc" ${estadoFiltros.ordem === 'asc' ? 'selected' : ''}>Título (A–Z)</option>
                <option value="desc" ${estadoFiltros.ordem === 'desc' ? 'selected' : ''}>Título (Z–A)</option>
              </select>
            </div>

            <div class="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2 pt-1">
              <span class="small fw-semibold text-muted-editorial" id="vitrine-contador">Carregando resultados...</span>
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-light border btn-sm" id="btn-limpar-filtros">
                  <i class="bi bi-eraser me-1" aria-hidden="true"></i>Limpar
                </button>
                <button type="submit" class="btn btn-editorial btn-sm px-3">
                  <i class="bi bi-funnel-fill me-1" aria-hidden="true"></i>Filtrar Imóveis
                </button>
              </div>
            </div>
          </form>
        </section>

        <!-- Grade de Imóveis -->
        <section aria-label="Listagem de imóveis">
          <div class="row g-4" id="vitrine-lista-imoveis"></div>
        </section>
      </div>
    `;

    document.getElementById('btn-hero-anunciar')?.addEventListener('click', () => {
      const usuario = api.getUsuario();
      if (!usuario) {
        api.mostrarAlerta('Entre com uma conta de Corretor ou Proprietário para anunciar um imóvel.', 'info');
        window.ChaveCerta.authView?.abrirModalLogin?.();
        return;
      }
      if (usuario.papel === 'cliente') {
        api.mostrarAlerta('Contas de Cliente não anunciam imóveis. Cadastre uma conta de Proprietário ou Corretor para anunciar.', 'warning');
        return;
      }
      window.location.hash = '#/meus-imoveis';
    });

    document.getElementById('form-filtros-vitrine')?.addEventListener('submit', (e) => {
      e.preventDefault();
      estadoFiltros.busca = document.getElementById('filtro-busca')?.value.trim() || '';
      estadoFiltros.finalidade = document.getElementById('filtro-finalidade')?.value || '';
      estadoFiltros.tipo = document.getElementById('filtro-tipo')?.value || '';
      estadoFiltros.regiao = document.getElementById('filtro-regiao')?.value || '';
      estadoFiltros.bairro = document.getElementById('filtro-bairro')?.value || '';
      estadoFiltros.zona = document.getElementById('filtro-zona')?.value || '';
      estadoFiltros.valor_min = document.getElementById('filtro-valor-min')?.value || '';
      estadoFiltros.valor_max = document.getElementById('filtro-valor-max')?.value || '';
      estadoFiltros.nota_imovel_min = document.getElementById('filtro-nota-imovel')?.value || '';
      estadoFiltros.nota_corretor_min = document.getElementById('filtro-nota-corretor')?.value || '';
      estadoFiltros.ordem = document.getElementById('filtro-ordem')?.value || 'score_desc';
      buscarERenderizarVitrineLista();
    });

    document.getElementById('filtro-ordem')?.addEventListener('change', (e) => {
      estadoFiltros.ordem = e.target.value;
      buscarERenderizarVitrineLista();
    });

    document.getElementById('btn-limpar-filtros')?.addEventListener('click', limparFiltrosVitrine);

    await buscarERenderizarVitrineLista();
  };

  // =========================================================
  // DETALHE DO IMÓVEL (#/imovel/:id)
  // =========================================================
  const renderDetalheImovel = async (container, id) => {
    const api = getApi();
    container.innerHTML = `
      <div class="container text-center py-5">
        <div class="spinner-border text-editorial" role="status">
          <span class="visually-hidden">Carregando imóvel...</span>
        </div>
      </div>
    `;

    try {
      const data = await api.request(`/imoveis/${Number(id)}`);
      const imovel = data?.imovel ? { ...data.imovel, ...data } : data;
      const midiasPublicas = Array.isArray(data?.midias_publicas) ? data.midias_publicas : [];
      const fotos = midiasPublicas.filter((m) => m.categoria === 'foto');
      const videos = midiasPublicas.filter((m) => m.categoria === 'video');
      const avaliacoes = Array.isArray(data?.avaliacoes) ? data.avaliacoes : [];

      if (imovel.capa_url && !fotos.some((f) => f.url_arquivo === imovel.capa_url)) {
        fotos.unshift({ id: 'capa', url_arquivo: imovel.capa_url, titulo_arquivo: imovel.titulo });
      }
      const fotoInicial = fotos.length ? api.resolverMidiaUrl(fotos[0].url_arquivo) : FALLBACK_IMG;

      const usuario = api.getUsuario();
      const ehDono = Boolean(usuario && Number(usuario.id) === Number(imovel.usuario_id));
      const score = Math.max(0, Math.min(100, Number(imovel.score_visibilidade) || 0));
      const statusCfg = rotulosStatus[imovel.status_imovel] || rotulosStatus.disponivel;

      const temDocImovel = Boolean(data?.tem_doc_imovel || imovel.tem_doc_imovel || (Array.isArray(data?.documentos) && data.documentos.some((d) => d.categoria === 'doc_imovel')));
      const temDocProprietario = Boolean(data?.tem_doc_proprietario || imovel.tem_doc_proprietario || (Array.isArray(data?.documentos) && data.documentos.some((d) => d.categoria === 'doc_proprietario')));

      const notaGeral = Number(imovel.nota_imovel_geral) || 0;
      const notaUsuarios = Number(imovel.nota_usuarios) || 0;
      const notaCorretores = Number(imovel.nota_corretores_regiao) || 0;
      const notaCorretor = Number(imovel.nota_corretor) || 0;

      container.innerHTML = `
        <div class="container">
          <div class="mb-3">
            <a href="#/" class="btn btn-sm btn-outline-editorial">
              <i class="bi bi-arrow-left me-1" aria-hidden="true"></i>Voltar para a Vitrine
            </a>
          </div>

          <div class="row g-4">
            <!-- Coluna Principal: Galeria + Ficha + Avaliações -->
            <div class="col-lg-8">
              <div class="surface-card p-3 p-lg-4 mb-4">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                  <div class="d-flex flex-wrap gap-2 align-items-center">
                    ${renderBadgeAnunciante(imovel)}
                    <span class="badge-status-imovel ${statusCfg.classe}">${statusCfg.texto}</span>
                  </div>
                  <span class="small text-muted-editorial">
                    <i class="bi bi-geo-alt-fill text-gold me-1" aria-hidden="true"></i>
                    ${api.escaparHtml(imovel.bairro)} — ${api.escaparHtml(imovel.regiao_cidade)}
                  </span>
                </div>

                <h1 class="h2 font-editorial mb-3">${api.escaparHtml(imovel.titulo)}</h1>

                <img
                  id="detalhe-foto-principal"
                  src="${api.escaparHtml(fotoInicial)}"
                  alt="Imagem principal do imóvel ${api.escaparHtml(imovel.titulo)}"
                  class="detail-hero-img mb-3"
                  onerror="this.onerror=null;this.src='${FALLBACK_IMG}';"
                >

                ${fotos.length > 1 ? `
                  <div class="d-flex flex-wrap gap-2 mb-3" aria-label="Galeria de miniaturas do imóvel">
                    ${fotos.map((f, idx) => `
                      <img
                        src="${api.escaparHtml(api.resolverMidiaUrl(f.url_arquivo))}"
                        alt="${api.escaparHtml(f.titulo_arquivo || `Foto ${idx + 1} do imóvel`)}"
                        class="detail-thumb ${idx === 0 ? 'active' : ''}"
                        data-thumb-url="${api.escaparHtml(api.resolverMidiaUrl(f.url_arquivo))}"
                        onerror="this.onerror=null;this.src='${FALLBACK_IMG}';"
                      >
                    `).join('')}
                  </div>
                ` : ''}

                ${videos.length ? `
                  <div class="mt-3">
                    <h2 class="h6 font-editorial mb-2"><i class="bi bi-camera-video me-1 text-gold" aria-hidden="true"></i>Vídeo Tour do Imóvel</h2>
                    <div class="row g-3">
                      ${videos.map((v) => `
                        <div class="col-12">
                          <video class="w-100 rounded-3 border" controls preload="metadata">
                            <source src="${api.escaparHtml(api.resolverMidiaUrl(v.url_arquivo))}">
                            Seu navegador não suporta reprodução de vídeo HTML5.
                          </video>
                        </div>
                      `).join('')}
                    </div>
                  </div>
                ` : ''}

                <hr class="my-4">

                <h2 class="h5 font-editorial mb-3">Ficha Técnica do Imóvel</h2>
                <div class="row g-3 mb-4">
                  <div class="col-6 col-md-3">
                    <div class="p-2 rounded-3 bg-sand-soft border text-center">
                      <div class="small text-muted-editorial">Finalidade</div>
                      <div class="fw-bold">${rotulosFinalidade[imovel.finalidade] || api.escaparHtml(imovel.finalidade)}</div>
                    </div>
                  </div>
                  <div class="col-6 col-md-3">
                    <div class="p-2 rounded-3 bg-sand-soft border text-center">
                      <div class="small text-muted-editorial">Tipo / Zona</div>
                      <div class="fw-bold">${rotulosTipo[imovel.tipo] || api.escaparHtml(imovel.tipo)} • ${api.escaparHtml(imovel.zona)}</div>
                    </div>
                  </div>
                  <div class="col-6 col-md-3">
                    <div class="p-2 rounded-3 bg-sand-soft border text-center">
                      <div class="small text-muted-editorial">Cômodos</div>
                      <div class="fw-bold">${Number(imovel.quartos) || 0} qts • ${Number(imovel.banheiros) || 0} ban</div>
                    </div>
                  </div>
                  <div class="col-6 col-md-3">
                    <div class="p-2 rounded-3 bg-sand-soft border text-center">
                      <div class="small text-muted-editorial">Área &amp; Mobília</div>
                      <div class="fw-bold">${Number(imovel.area_m2) || 0} m² • ${Number(imovel.mobiliado) === 1 ? 'Mobiliado' : 'Sem mobília'}</div>
                    </div>
                  </div>
                </div>

                ${imovel.endereco_resumido ? `
                  <p class="small text-muted-editorial mb-2">
                    <i class="bi bi-signpost-split me-1 text-editorial" aria-hidden="true"></i>
                    <strong>Localização aproximada:</strong> ${api.escaparHtml(imovel.endereco_resumido)}
                  </p>
                ` : ''}

                <h2 class="h5 font-editorial mt-3 mb-2">Descrição</h2>
                <p class="mb-0">${api.escaparHtml(imovel.descricao)}</p>
              </div>

              <!-- Avaliação Dupla (Usuários vs Corretores da Região) -->
              <section class="surface-card p-3 p-lg-4" aria-label="Avaliações do imóvel">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                  <h2 class="h4 font-editorial mb-0">Avaliação Dupla de Confiança</h2>
                  <div class="d-flex align-items-center gap-2">
                    ${api.renderEstrelas(notaGeral)}
                    <strong>${notaGeral.toFixed(1)}</strong>
                    <span class="small text-muted-editorial">(${avaliacoes.length} avaliações)</span>
                  </div>
                </div>

                <div class="row g-3 mb-4">
                  <div class="col-md-6">
                    <div class="p-3 rounded-3 bg-sand-soft border h-100">
                      <div class="small text-muted-editorial fw-semibold mb-1">
                        <i class="bi bi-people-fill me-1 text-editorial" aria-hidden="true"></i>Média dos Usuários &amp; Moradores
                      </div>
                      <div class="d-flex align-items-center gap-2">
                        <span class="fs-4 fw-bold text-editorial">${notaUsuarios.toFixed(1)}</span>
                        ${api.renderEstrelas(notaUsuarios)}
                      </div>
                    </div>
                  </div>
                  <div class="col-md-6">
                    <div class="p-3 rounded-3 bg-sand-soft border h-100">
                      <div class="small text-muted-editorial fw-semibold mb-1">
                        <i class="bi bi-award-fill me-1 text-gold" aria-hidden="true"></i>Parecer Técnico de Corretores da Região
                      </div>
                      <div class="d-flex align-items-center gap-2">
                        <span class="fs-4 fw-bold text-editorial">${notaCorretores.toFixed(1)}</span>
                        ${api.renderEstrelas(notaCorretores)}
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Formulário de Avaliação -->
                <div class="mb-4 p-3 rounded-3 border bg-sand-soft">
                  ${!usuario ? `
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <span class="small">Faça login para publicar sua avaliação ou parecer técnico sobre este imóvel.</span>
                      <button type="button" class="btn btn-sm btn-editorial" id="btn-login-para-avaliar-imovel">Entrar para Avaliar</button>
                    </div>
                  ` : ehDono ? `
                    <div class="small text-muted-editorial">
                      <i class="bi bi-info-circle me-1" aria-hidden="true"></i>Você é o anunciante deste imóvel; a autoavaliação não é permitida.
                    </div>
                  ` : `
                    <form id="form-avaliar-imovel" class="row g-3">
                      <div class="col-12">
                        <h3 class="h6 font-editorial mb-0">
                          Deixe sua avaliação ${usuario.papel === 'corretor' ? '(será destacada como Parecer Técnico de Corretor)' : ''}
                        </h3>
                      </div>
                      <div class="col-md-4">
                        <label for="aval-imovel-nota" class="form-label">Nota (1 a 5 estrelas)</label>
                        <select class="form-select" id="aval-imovel-nota" required>
                          <option value="5">5 ★ — Excelente</option>
                          <option value="4">4 ★ — Muito bom</option>
                          <option value="3">3 ★ — Regular</option>
                          <option value="2">2 ★ — Abaixo do esperado</option>
                          <option value="1">1 ★ — Inadequado</option>
                        </select>
                      </div>
                      <div class="col-md-8">
                        <label for="aval-imovel-comentario" class="form-label">Comentário sobre localização, conservação e custo-benefício</label>
                        <input type="text" class="form-control" id="aval-imovel-comentario" placeholder="Compartilhe sua impressão..." required>
                      </div>
                      <div class="col-12 text-end">
                        <button type="submit" class="btn btn-editorial btn-sm" id="btn-enviar-aval-imovel">
                          <i class="bi bi-star-fill me-1" aria-hidden="true"></i>Publicar Avaliação
                        </button>
                      </div>
                    </form>
                  `}
                </div>

                <!-- Lista de Comentários -->
                <div class="d-flex flex-column gap-3">
                  ${!avaliacoes.length ? `
                    <p class="small text-muted-editorial mb-0">Ainda não há avaliações registradas para este imóvel.</p>
                  ` : avaliacoes.map((av) => `
                    <div class="p-3 rounded-3 border">
                      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
                        <div class="d-flex align-items-center gap-2 flex-wrap">
                          <strong>${api.escaparHtml(av.autor_nome || 'Usuário')}</strong>
                          ${av.tipo_avaliador === 'corretor_regiao'
                            ? '<span class="badge badge-creci-pill">Corretor da Região</span>'
                            : '<span class="badge bg-light text-dark border">Usuário</span>'
                          }
                          ${Number(av.verificado_negocio) === 1
                            ? '<span class="badge bg-success-subtle text-success border border-success-subtle"><i class="bi bi-check2-all me-1" aria-hidden="true"></i>Negócio Verificado</span>'
                            : ''
                          }
                        </div>
                        <div>${api.renderEstrelas(av.nota)}</div>
                      </div>
                      <p class="mb-0 small">${api.escaparHtml(av.comentario || 'Avaliação sem comentário textual.')}</p>
                    </div>
                  `).join('')}
                </div>
              </section>
            </div>

            <!-- Coluna Lateral: Preço, Score e Bloco do Anunciante -->
            <div class="col-lg-4">
              <div class="surface-card p-3 p-lg-4 mb-4">
                <div class="mb-3">${renderBlocoPreco(imovel)}</div>

                <div class="score-box mb-3">
                  <div class="d-flex justify-content-between align-items-center mb-1">
                    <span class="fw-bold text-editorial">Score de Transparência</span>
                    <span class="fw-bold text-editorial">${score}%</span>
                  </div>
                  <div class="progress score-progress mb-2" role="progressbar" aria-label="Score de transparência" aria-valuenow="${score}" aria-valuemin="0" aria-valuemax="100">
                    <div class="progress-bar" style="width: ${score}%"></div>
                  </div>
                  <div class="d-flex flex-column gap-1 small">
                    <div class="d-flex justify-content-between">
                      <span><i class="bi bi-images me-1" aria-hidden="true"></i>Fotos publicadas</span>
                      <strong>${Number(imovel.qtd_fotos) || fotos.length}</strong>
                    </div>
                    <div class="d-flex justify-content-between">
                      <span><i class="bi bi-file-earmark-check me-1" aria-hidden="true"></i>Doc. do imóvel verificado</span>
                      <strong class="${temDocImovel ? 'text-success' : 'text-muted-editorial'}">${temDocImovel ? 'Sim ✓' : 'Pendente'}</strong>
                    </div>
                    <div class="d-flex justify-content-between">
                      <span><i class="bi bi-person-check me-1" aria-hidden="true"></i>Doc. / Autorização</span>
                      <strong class="${temDocProprietario || Number(imovel.autorizacao_anuncio) === 1 ? 'text-success' : 'text-muted-editorial'}">${(temDocProprietario || Number(imovel.autorizacao_anuncio) === 1) ? 'Verificado ✓' : 'Pendente'}</strong>
                    </div>
                  </div>
                  <p class="small text-muted-editorial mt-2 mb-0">
                    <i class="bi bi-lock-fill me-1" aria-hidden="true"></i>Documentos probatórios são validados de forma privada e nunca ficam expostos ao público.
                  </p>
                </div>

                <!-- Bloco do Anunciante -->
                ${imovel.anunciante_papel === 'corretor' ? `
                  <div class="p-3 rounded-3 border bg-sand-soft">
                    <div class="d-flex align-items-center gap-3 mb-3">
                      <div class="brand-mark d-flex align-items-center justify-content-center flex-shrink-0">
                        <i class="bi bi-person-badge-fill" aria-hidden="true"></i>
                      </div>
                      <div>
                        <div class="small text-muted-editorial">Intermediação Profissional</div>
                        <div class="fw-bold">${api.escaparHtml(imovel.anunciante_nome)}</div>
                        <span class="badge badge-creci-pill">CRECI ${api.escaparHtml(imovel.creci_numero)}-${api.escaparHtml(imovel.creci_uf || 'MT')}</span>
                      </div>
                    </div>
                    <div class="d-flex align-items-center gap-2 small mb-3">
                      ${api.renderEstrelas(notaCorretor)}
                      <span class="fw-semibold">${notaCorretor.toFixed(1)}</span>
                      <span class="text-muted-editorial">no perfil social</span>
                    </div>
                    <div class="d-grid gap-2">
                      ${!ehDono ? `
                        <button type="button" class="btn btn-editorial" id="btn-abrir-chat-corretor">
                          <i class="bi bi-chat-dots-fill me-1" aria-hidden="true"></i>Abrir Chat com Corretor
                        </button>
                      ` : `
                        <a href="#/meus-imoveis" class="btn btn-outline-editorial">
                          <i class="bi bi-pencil-square me-1" aria-hidden="true"></i>Gerenciar este anúncio
                        </a>
                      `}
                      <a href="#/corretor/${Number(imovel.usuario_id)}" class="btn btn-outline-editorial">
                        <i class="bi bi-person-vcard me-1" aria-hidden="true"></i>Ver Perfil Social do Corretor
                      </a>
                    </div>
                  </div>
                ` : `
                  <div class="contato-direto-box">
                    <div class="d-flex align-items-center gap-2 mb-2">
                      <i class="bi bi-telephone-forward-fill text-gold fs-5" aria-hidden="true"></i>
                      <h3 class="h6 font-editorial mb-0">Contato Direto do Proprietário</h3>
                    </div>
                    <p class="small text-muted-editorial mb-2">
                      Anunciado por <strong>${api.escaparHtml(imovel.anunciante_nome || 'Proprietário')}</strong>.
                    </p>
                    <div class="p-2 rounded bg-white border fw-bold text-editorial mb-2">
                      ${api.escaparHtml(imovel.contato_proprietario || 'Contato não informado no anúncio')}
                    </div>
                    <p class="small text-muted-editorial mb-0">
                      <i class="bi bi-info-circle me-1" aria-hidden="true"></i>Este anúncio é direto com o proprietário e não possui chat intermediado nem contrato digital pela plataforma.
                    </p>
                  </div>
                `}
              </div>
            </div>
          </div>
        </div>
      `;

      document.querySelectorAll('.detail-thumb').forEach((thumb) => {
        thumb.addEventListener('click', () => {
          const mainImg = document.getElementById('detalhe-foto-principal');
          if (mainImg) mainImg.src = thumb.dataset.thumbUrl || FALLBACK_IMG;
          document.querySelectorAll('.detail-thumb').forEach((t) => t.classList.remove('active'));
          thumb.classList.add('active');
        });
      });

      document.getElementById('btn-abrir-chat-corretor')?.addEventListener('click', () => {
        if (window.ChaveCerta.chatContratosView?.iniciarChatComCorretor) {
          window.ChaveCerta.chatContratosView.iniciarChatComCorretor(Number(imovel.id));
        } else {
          api.mostrarAlerta('Módulo de chat ainda não carregado.', 'warning');
        }
      });

      document.getElementById('btn-login-para-avaliar-imovel')?.addEventListener('click', () => {
        window.ChaveCerta.authView?.abrirModalLogin?.();
      });

      document.getElementById('form-avaliar-imovel')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nota = Number(document.getElementById('aval-imovel-nota')?.value);
        const comentario = document.getElementById('aval-imovel-comentario')?.value.trim() || '';
        const btn = document.getElementById('btn-enviar-aval-imovel');
        if (btn) btn.disabled = true;
        try {
          await api.request(`/imoveis/${Number(id)}/avaliacoes`, {
            method: 'POST',
            body: { nota, comentario }
          });
          api.mostrarAlerta('Avaliação registrada com sucesso!', 'success');
          await renderDetalheImovel(container, id);
        } catch {
          // Tratado em api.request
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    } catch (err) {
      container.innerHTML = `
        <div class="container">
          <div class="surface-card p-4 text-center">
            <h2 class="h4 font-editorial mb-2">Imóvel não encontrado</h2>
            <p class="text-muted-editorial mb-3">${api.escaparHtml(err.message)}</p>
            <a href="#/" class="btn btn-editorial">Voltar para a Vitrine</a>
          </div>
        </div>
      `;
    }
  };

  // =========================================================
  // PAINEL MEUS IMÓVEIS (#/meus-imoveis) + MODAIS CRUD (F4)
  // =========================================================
  const atualizarCamposModalImovel = () => {
    const usuario = getApi().getUsuario();
    const finalidade = document.getElementById('imovel-finalidade')?.value || 'locacao';
    const grpLoc = document.getElementById('grupo-valor-locacao');
    const grpVen = document.getElementById('grupo-valor-venda');
    const grpContatoProp = document.getElementById('grupo-contato-proprietario');
    const grpAutCorretor = document.getElementById('grupo-autorizacao-corretor');

    if (grpLoc) grpLoc.classList.toggle('d-none', finalidade === 'venda');
    if (grpVen) grpVen.classList.toggle('d-none', finalidade === 'locacao');

    const ehCorretor = usuario?.papel === 'corretor';
    if (grpContatoProp) grpContatoProp.classList.toggle('d-none', ehCorretor);
    if (grpAutCorretor) grpAutCorretor.classList.toggle('d-none', !ehCorretor);
  };

  const abrirModalImovel = (imovel = null) => {
    const tituloModal = document.getElementById('modalImovelLabel');
    const idInput = document.getElementById('imovel-form-id');

    document.getElementById('form-imovel')?.reset();
    if (idInput) idInput.value = imovel ? String(imovel.id) : '';
    if (tituloModal) tituloModal.textContent = imovel ? 'Editar Imóvel' : 'Cadastrar Novo Imóvel';

    if (imovel) {
      document.getElementById('imovel-titulo').value = imovel.titulo || '';
      document.getElementById('imovel-finalidade').value = imovel.finalidade || 'locacao';
      document.getElementById('imovel-tipo').value = imovel.tipo || 'casa';
      document.getElementById('imovel-zona').value = imovel.zona || 'urbano';
      document.getElementById('imovel-valor-locacao').value = imovel.valor_locacao || '';
      document.getElementById('imovel-valor-venda').value = imovel.valor_venda || '';
      document.getElementById('imovel-regiao').value = imovel.regiao_cidade || '';
      document.getElementById('imovel-bairro').value = imovel.bairro || '';
      document.getElementById('imovel-endereco').value = imovel.endereco_resumido || '';
      document.getElementById('imovel-quartos').value = imovel.quartos ?? 2;
      document.getElementById('imovel-banheiros').value = imovel.banheiros ?? 1;
      document.getElementById('imovel-area').value = imovel.area_m2 ?? 70;
      document.getElementById('imovel-status').value = imovel.status_imovel || 'disponivel';
      document.getElementById('imovel-capa-url').value = imovel.capa_url || '';
      document.getElementById('imovel-mobiliado').checked = Number(imovel.mobiliado) === 1;
      document.getElementById('imovel-contato-proprietario').value = imovel.contato_proprietario || '';
      document.getElementById('imovel-autorizacao-anuncio').checked = Number(imovel.autorizacao_anuncio) === 1;
      document.getElementById('imovel-descricao').value = imovel.descricao || '';
    } else {
      const usuario = getApi().getUsuario();
      document.getElementById('imovel-regiao').value = usuario?.regiao_atuacao || 'Sinop - MT';
      document.getElementById('imovel-contato-proprietario').value = usuario?.telefone_contato || usuario?.whatsapp || '';
      document.getElementById('imovel-autorizacao-anuncio').checked = usuario?.papel === 'corretor';
    }

    atualizarCamposModalImovel();
    getModal('modalImovel')?.show();
  };

  const abrirModalConfirmarExclusao = (imovel) => {
    imovelExclusaoPendente = imovel;
    const tituloEl = document.getElementById('exclusao-imovel-titulo');
    if (tituloEl) tituloEl.textContent = imovel.titulo || `#${imovel.id}`;
    getModal('modalConfirmarExclusao')?.show();
  };

  const renderChecklistScore = (imovel, midiasPublicas, documentos) => {
    const fotos = midiasPublicas.filter((m) => m.categoria === 'foto');
    const videos = midiasPublicas.filter((m) => m.categoria === 'video');
    const temDocImovel = documentos.some((d) => d.categoria === 'doc_imovel');
    const temDocProp = documentos.some((d) => d.categoria === 'doc_proprietario');
    const ehCorretor = imovel.anunciante_papel === 'corretor';
    const score = Math.max(0, Math.min(100, Number(imovel.score_visibilidade) || 0));
    const destaque = Number(imovel.destaque) === 1;

    const itens = [
      { ok: fotos.length >= 5, texto: `Fotos do imóvel (${Math.min(fotos.length, 5)}/5 recomendadas)` },
      { ok: videos.length >= 1, texto: 'Vídeo tour do imóvel (1+ recomendado)' },
      { ok: temDocImovel, texto: 'Documento do imóvel / matrícula / IPTU (privado)' }
    ];
    if (!ehCorretor) {
      itens.push({ ok: temDocProp, texto: 'Documento de identidade/posse do proprietário (privado)' });
    } else {
      itens.push({ ok: Number(imovel.autorizacao_anuncio) === 1, texto: 'CRECI ativo + Autorização de intermediação' });
    }

    return `
      <div class="score-box mb-3">
        <div class="d-flex justify-content-between align-items-center mb-1">
          <span class="fw-bold text-editorial">Score Atual: ${score}%</span>
          ${destaque
            ? '<span class="badge bg-success">Selo Destaque Ativo ✓</span>'
            : '<span class="badge bg-warning text-dark">Meta para Destaque: 80%+</span>'
          }
        </div>
        <div class="progress score-progress mb-2" role="progressbar" aria-label="Score ao vivo" aria-valuenow="${score}" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-bar" style="width: ${score}%"></div>
        </div>
        <ul class="list-unstyled small mb-0">
          ${itens.map((it) => `
            <li class="${it.ok ? 'text-success' : 'text-muted-editorial'}">
              <i class="bi ${it.ok ? 'bi-check-circle-fill' : 'bi-circle'} me-1" aria-hidden="true"></i>${it.texto}
            </li>
          `).join('')}
        </ul>
      </div>
    `;
  };

  const carregarConteudoModalMidias = async (imovelId) => {
    const api = getApi();
    const bodyEl = document.getElementById('midias-imovel-body');
    if (!bodyEl) return;
    imovelMidiaAtualId = Number(imovelId);

    bodyEl.innerHTML = '<div class="text-center py-4"><div class="spinner-border text-editorial"></div></div>';
    try {
      const data = await api.request(`/imoveis/${Number(imovelId)}`);
      const imovel = data?.imovel ? { ...data.imovel, ...data } : data;
      const midiasPublicas = Array.isArray(data?.midias_publicas) ? data.midias_publicas : [];
      const documentos = Array.isArray(data?.documentos) ? data.documentos : [];
      const todasMidias = [...midiasPublicas, ...documentos];

      const subEl = document.getElementById('midias-imovel-subtitulo');
      if (subEl) subEl.textContent = imovel.titulo || '';

      bodyEl.innerHTML = `
        ${renderChecklistScore(imovel, midiasPublicas, documentos)}

        <form id="form-adicionar-midia" class="p-3 rounded-3 border bg-sand-soft mb-4">
          <h3 class="h6 font-editorial mb-3">Adicionar Foto, Vídeo ou Documento Comprobatório</h3>
          <div class="row g-3">
            <div class="col-md-6">
              <label for="midia-categoria" class="form-label">Categoria</label>
              <select class="form-select" id="midia-categoria" required>
                <option value="foto">Foto do Imóvel</option>
                <option value="video">Vídeo Tour (MP4/WebM ou link)</option>
                <option value="doc_imovel">Documento do Imóvel (Matrícula/IPTU — Privado)</option>
                <option value="doc_proprietario">Documento do Proprietário (RG/Contrato — Privado)</option>
              </select>
            </div>
            <div class="col-md-6">
              <label for="midia-titulo" class="form-label">Título / Descrição</label>
              <input type="text" class="form-control" id="midia-titulo" placeholder="Ex.: Fachada principal ou IPTU 2026" required>
            </div>
            <div class="col-md-6">
              <label for="midia-arquivo" class="form-label">Enviar arquivo do computador (JPG, PNG, WEBP, MP4, PDF)</label>
              <input type="file" class="form-control" id="midia-arquivo" accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.pdf">
            </div>
            <div class="col-md-6">
              <label for="midia-url" class="form-label">Ou informar link/URL externa</label>
              <input type="url" class="form-control" id="midia-url" placeholder="https://...">
            </div>
            <div class="col-12 text-end">
              <button type="submit" class="btn btn-editorial btn-sm" id="btn-enviar-midia">
                <i class="bi bi-cloud-arrow-up me-1" aria-hidden="true"></i>Enviar e Recalcular Score
              </button>
            </div>
          </div>
        </form>

        <h3 class="h6 font-editorial mb-2">Arquivos e Mídias Cadastrados (${todasMidias.length})</h3>
        ${!todasMidias.length ? `
          <p class="small text-muted-editorial">Nenhuma mídia enviada ainda. Adicione fotos e documentos acima.</p>
        ` : `
          <div class="list-group">
            ${todasMidias.map((m) => `
              <div class="list-group-item d-flex justify-content-between align-items-center gap-2 flex-wrap">
                <div>
                  <div class="fw-semibold small">${api.escaparHtml(m.titulo_arquivo || 'Arquivo')}</div>
                  <div class="small text-muted-editorial">
                    ${rotulosCategoriaMidia[m.categoria] || api.escaparHtml(m.categoria)}
                    ${Number(m.privado_validacao) === 1 ? ' • <span class="text-warning-emphasis fw-semibold">Privado (Validação)</span>' : ''}
                  </div>
                </div>
                <div class="d-flex gap-2">
                  <a href="${api.escaparHtml(api.resolverMidiaUrl(m.url_arquivo))}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-editorial">
                    Abrir
                  </a>
                  <button type="button" class="btn btn-sm btn-outline-danger btn-remover-midia" data-midia-id="${Number(m.id)}">
                    <i class="bi bi-trash" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      `;

      document.getElementById('form-adicionar-midia')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const categoria = document.getElementById('midia-categoria')?.value || 'foto';
        const titulo = document.getElementById('midia-titulo')?.value.trim() || '';
        const arquivo = document.getElementById('midia-arquivo')?.files?.[0];
        const url = document.getElementById('midia-url')?.value.trim() || '';

        if (!arquivo && !url) {
          api.mostrarAlerta('Selecione um arquivo ou informe uma URL externa.', 'warning');
          return;
        }

        const btn = document.getElementById('btn-enviar-midia');
        if (btn) btn.disabled = true;
        try {
          if (arquivo) {
            const fd = new FormData();
            fd.append('categoria', categoria);
            fd.append('titulo_arquivo', titulo);
            fd.append('arquivo', arquivo);
            await api.upload(`/imoveis/${imovelMidiaAtualId}/midias`, fd, 'POST');
          } else {
            await api.request(`/imoveis/${imovelMidiaAtualId}/midias`, {
              method: 'POST',
              body: { categoria, titulo_arquivo: titulo, url_arquivo: url }
            });
          }
          api.mostrarAlerta('Mídia adicionada e Score atualizado!', 'success');
          await carregarConteudoModalMidias(imovelMidiaAtualId);
          window.ChaveCerta.reRenderRotaAtual?.();
        } catch {
          // Tratado por api
        } finally {
          if (btn) btn.disabled = false;
        }
      });

      bodyEl.querySelectorAll('.btn-remover-midia').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const midiaId = Number(btn.dataset.midiaId);
          try {
            await api.request(`/imoveis/${imovelMidiaAtualId}/midias/${midiaId}`, { method: 'DELETE' });
            api.mostrarAlerta('Mídia removida e Score recalculado.', 'info');
            await carregarConteudoModalMidias(imovelMidiaAtualId);
            window.ChaveCerta.reRenderRotaAtual?.();
          } catch {
            // Tratado por api
          }
        });
      });
    } catch (err) {
      bodyEl.innerHTML = `<div class="alert alert-danger">${api.escaparHtml(err.message)}</div>`;
    }
  };

  const registrarListenersModaisGlobais = () => {
    if (listenersModaisRegistrados) return;
    listenersModaisRegistrados = true;

    document.getElementById('imovel-finalidade')?.addEventListener('change', atualizarCamposModalImovel);

    document.getElementById('form-imovel')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const api = getApi();
      const usuario = api.getUsuario();
      if (!usuario) return;

      const idEdit = document.getElementById('imovel-form-id')?.value;
      const finalidade = document.getElementById('imovel-finalidade')?.value || 'locacao';
      const valorLoc = document.getElementById('imovel-valor-locacao')?.value;
      const valorVen = document.getElementById('imovel-valor-venda')?.value;

      const payload = {
        titulo: document.getElementById('imovel-titulo')?.value.trim() || '',
        finalidade,
        tipo: document.getElementById('imovel-tipo')?.value || 'casa',
        zona: document.getElementById('imovel-zona')?.value || 'urbano',
        valor_locacao: finalidade !== 'venda' && valorLoc ? Number(valorLoc) : null,
        valor_venda: finalidade !== 'locacao' && valorVen ? Number(valorVen) : null,
        regiao_cidade: document.getElementById('imovel-regiao')?.value.trim() || '',
        bairro: document.getElementById('imovel-bairro')?.value.trim() || '',
        endereco_resumido: document.getElementById('imovel-endereco')?.value.trim() || '',
        quartos: Number(document.getElementById('imovel-quartos')?.value || 0),
        banheiros: Number(document.getElementById('imovel-banheiros')?.value || 0),
        area_m2: Number(document.getElementById('imovel-area')?.value || 0),
        status_imovel: document.getElementById('imovel-status')?.value || 'disponivel',
        capa_url: document.getElementById('imovel-capa-url')?.value.trim() || '',
        mobiliado: document.getElementById('imovel-mobiliado')?.checked ? 1 : 0,
        contato_proprietario: usuario.papel === 'proprietario'
          ? (document.getElementById('imovel-contato-proprietario')?.value.trim() || '')
          : null,
        autorizacao_anuncio: usuario.papel === 'corretor'
          ? (document.getElementById('imovel-autorizacao-anuncio')?.checked ? 1 : 0)
          : 1,
        descricao: document.getElementById('imovel-descricao')?.value.trim() || ''
      };

      const btn = document.getElementById('btn-salvar-imovel');
      if (btn) btn.disabled = true;
      try {
        if (idEdit) {
          await api.request(`/imoveis/${Number(idEdit)}`, { method: 'PUT', body: payload });
          api.mostrarAlerta('Imóvel atualizado com sucesso!', 'success');
        } else {
          await api.request('/imoveis', { method: 'POST', body: payload });
          api.mostrarAlerta('Imóvel cadastrado com sucesso!', 'success');
        }
        getModal('modalImovel')?.hide();
        window.ChaveCerta.reRenderRotaAtual?.();
      } catch {
        // Tratado por api.request
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    document.getElementById('btn-confirmar-exclusao-imovel')?.addEventListener('click', async () => {
      if (!imovelExclusaoPendente) return;
      const api = getApi();
      const btn = document.getElementById('btn-confirmar-exclusao-imovel');
      if (btn) btn.disabled = true;
      try {
        await api.request(`/imoveis/${Number(imovelExclusaoPendente.id)}`, { method: 'DELETE' });
        api.mostrarAlerta('Imóvel excluído com sucesso.', 'success');
        imovelExclusaoPendente = null;
        getModal('modalConfirmarExclusao')?.hide();
        window.ChaveCerta.reRenderRotaAtual?.();
      } catch {
        // Tratado por api.request
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  };

  const renderMeusImoveis = async (container) => {
    const api = getApi();
    const usuario = api.getUsuario();
    registrarListenersModaisGlobais();

    if (!usuario) {
      container.innerHTML = `
        <div class="container">
          <div class="surface-card p-5 text-center">
            <h1 class="h3 font-editorial mb-2">Área restrita a anunciantes</h1>
            <p class="text-muted-editorial mb-3">Entre com uma conta de Corretor ou Proprietário para gerenciar seus imóveis.</p>
            <button type="button" class="btn btn-editorial" id="btn-login-meus-imoveis">Entrar na conta</button>
          </div>
        </div>
      `;
      document.getElementById('btn-login-meus-imoveis')?.addEventListener('click', () => {
        window.ChaveCerta.authView?.abrirModalLogin?.();
      });
      return;
    }

    if (usuario.papel === 'cliente') {
      container.innerHTML = `
        <div class="container">
          <div class="surface-card p-5 text-center">
            <h1 class="h3 font-editorial mb-2">Perfil de Cliente</h1>
            <p class="text-muted-editorial mb-3">Apenas contas de Corretor ou Proprietário podem cadastrar e gerenciar imóveis.</p>
            <a href="#/" class="btn btn-editorial">Voltar à Vitrine</a>
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="container text-center py-5">
        <div class="spinner-border text-editorial" role="status">
          <span class="visually-hidden">Carregando seus imóveis...</span>
        </div>
      </div>
    `;

    try {
      const res = await api.request(`/imoveis?usuario_id=${Number(usuario.id)}`);
      const meus = extrairListaImoveis(res).filter((i) => Number(i.usuario_id) === Number(usuario.id));

      container.innerHTML = `
        <div class="container">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
            <div>
              <h1 class="h2 font-editorial mb-1">Meus Imóveis &amp; Score de Confiança</h1>
              <p class="text-muted-editorial mb-0">Gerencie seus anúncios, adicione mídias/documentos e acompanhe o selo de Destaque.</p>
            </div>
            <button type="button" class="btn btn-editorial" id="btn-novo-imovel">
              <i class="bi bi-plus-lg me-1" aria-hidden="true"></i>Novo Imóvel
            </button>
          </div>

          ${!meus.length ? `
            <div class="surface-card p-5 text-center">
              <i class="bi bi-house-add fs-1 text-gold mb-2 d-block" aria-hidden="true"></i>
              <h2 class="h4 font-editorial mb-2">Você ainda não cadastrou imóveis</h2>
              <p class="text-muted-editorial mb-3">Clique no botão acima para publicar seu primeiro anúncio na vitrine ChaveCerta.</p>
            </div>
          ` : `
            <div class="row g-4">
              ${meus.map((imovel) => {
                const statusCfg = rotulosStatus[imovel.status_imovel] || rotulosStatus.disponivel;
                const score = Math.max(0, Math.min(100, Number(imovel.score_visibilidade) || 0));
                const capaSrc = imovel.capa_url ? api.resolverMidiaUrl(imovel.capa_url) : FALLBACK_IMG;
                return `
                  <div class="col-md-6 col-xl-4">
                    <article class="property-card">
                      <div class="property-media-wrap">
                        <img
                          src="${api.escaparHtml(capaSrc)}"
                          alt="Capa de ${api.escaparHtml(imovel.titulo)}"
                          onerror="this.onerror=null;this.src='${FALLBACK_IMG}';"
                        >
                        <div class="property-badges-top">
                          ${renderBadgeAnunciante(imovel)}
                          <span class="badge-status-imovel ${statusCfg.classe}">${statusCfg.texto}</span>
                        </div>
                      </div>
                      <div class="p-3 p-lg-4 d-flex flex-column flex-grow-1">
                        <div class="small text-muted-editorial mb-1">${api.escaparHtml(imovel.bairro)} • ${api.escaparHtml(imovel.regiao_cidade)}</div>
                        <h2 class="h5 font-editorial mb-2">${api.escaparHtml(imovel.titulo)}</h2>
                        <div class="mb-3">${renderBlocoPreco(imovel)}</div>
                        <div class="score-box mb-3">
                          <div class="d-flex justify-content-between small mb-1">
                            <span class="fw-semibold">Score de Confiança</span>
                            <span class="fw-bold text-editorial">${score}%</span>
                          </div>
                          <div class="progress score-progress" role="progressbar" aria-valuenow="${score}" aria-valuemin="0" aria-valuemax="100">
                            <div class="progress-bar" style="width: ${score}%"></div>
                          </div>
                        </div>
                        <div class="mt-auto d-grid gap-2">
                          <button type="button" class="btn btn-gold btn-sm btn-midias-imovel" data-imovel-id="${Number(imovel.id)}">
                            <i class="bi bi-images me-1" aria-hidden="true"></i>Fotos / Vídeo / Docs &amp; Score
                          </button>
                          <div class="d-flex gap-2">
                            <button type="button" class="btn btn-outline-editorial btn-sm flex-grow-1 btn-editar-imovel" data-imovel-id="${Number(imovel.id)}">
                              <i class="bi bi-pencil me-1" aria-hidden="true"></i>Editar
                            </button>
                            <button type="button" class="btn btn-outline-danger btn-sm btn-excluir-imovel" data-imovel-id="${Number(imovel.id)}" aria-label="Excluir imóvel ${api.escaparHtml(imovel.titulo)}">
                              <i class="bi bi-trash3 me-1" aria-hidden="true"></i>Excluir
                            </button>
                          </div>
                          <a href="#/imovel/${Number(imovel.id)}" class="btn btn-light border btn-sm">Ver na Vitrine</a>
                        </div>
                      </div>
                    </article>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;

      document.getElementById('btn-novo-imovel')?.addEventListener('click', () => abrirModalImovel(null));

      container.querySelectorAll('.btn-editar-imovel').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = meus.find((i) => Number(i.id) === Number(btn.dataset.imovelId));
          if (item) abrirModalImovel(item);
        });
      });

      container.querySelectorAll('.btn-excluir-imovel').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = meus.find((i) => Number(i.id) === Number(btn.dataset.imovelId));
          if (item) abrirModalConfirmarExclusao(item);
        });
      });

      container.querySelectorAll('.btn-midias-imovel').forEach((btn) => {
        btn.addEventListener('click', () => {
          getModal('modalMidiasImovel')?.show();
          carregarConteudoModalMidias(Number(btn.dataset.imovelId));
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="container"><div class="alert alert-danger">${api.escaparHtml(err.message)}</div></div>`;
    }
  };

  window.ChaveCerta.imoveisView = {
    renderVitrine,
    renderDetalheImovel,
    renderMeusImoveis,
    limparFiltrosVitrine
  };
})();
