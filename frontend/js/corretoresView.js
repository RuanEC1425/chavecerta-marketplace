(() => {
  window.ChaveCerta = window.ChaveCerta || {};

  const getApi = () => window.ChaveCerta.api;

  const FALLBACK_AVATAR = 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=400&q=80';
  const FALLBACK_IMOVEL = 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=800&q=80';

  const estadoBuscaDir = {
    busca: '',
    regiao: '',
    nota_min: '',
    ordem: 'nota_desc'
  };

  let listenerPerfilRegistrado = false;

  const getModal = (id) => {
    const el = document.getElementById(id);
    return el && window.bootstrap?.Modal ? window.bootstrap.Modal.getOrCreateInstance(el) : null;
  };

  const extrairListaCorretores = (res) => {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.corretores)) return res.corretores;
    if (Array.isArray(res?.data)) return res.data;
    return [];
  };

  const limparTelefoneDigitos = (valor) => String(valor || '').replace(/\D/g, '');

  const formatarLinkInstagram = (insta) => {
    const limpo = String(insta || '').trim().replace(/^@/, '');
    return limpo ? `https://instagram.com/${encodeURIComponent(limpo)}` : '';
  };

  const renderCardCorretor = (c) => {
    const api = getApi();
    const nota = Number(c.nota_media) || 0;
    const foto = c.foto_url ? api.resolverMidiaUrl(c.foto_url) : FALLBACK_AVATAR;

    return `
      <div class="col-md-6 col-xl-4">
        <article class="surface-card p-4 h-100 d-flex flex-column">
          <div class="d-flex align-items-center gap-3 mb-3">
            <img
              src="${api.escaparHtml(foto)}"
              alt="Foto do corretor ${api.escaparHtml(c.nome)}"
              class="corretor-avatar-sm flex-shrink-0"
              onerror="this.onerror=null;this.src='${FALLBACK_AVATAR}';"
            >
            <div>
              <h2 class="h5 font-editorial mb-1">${api.escaparHtml(c.nome)}</h2>
              <span class="badge badge-creci-pill">CRECI ${api.escaparHtml(c.creci_numero)}-${api.escaparHtml(c.creci_uf || 'MT')}</span>
            </div>
          </div>

          <div class="d-flex align-items-center gap-2 small mb-2">
            ${api.renderEstrelas(nota)}
            <strong>${nota.toFixed(1)}</strong>
            <span class="text-muted-editorial">(${Number(c.total_avaliacoes) || 0} recomendações)</span>
          </div>

          <p class="small text-muted-editorial mb-2">
            <i class="bi bi-geo-alt-fill text-gold me-1" aria-hidden="true"></i>
            <strong>Atuação:</strong> ${api.escaparHtml(c.regiao_atuacao || 'Sinop - MT')}
          </p>
          ${c.bairros_atuacao ? `
            <p class="small text-muted-editorial mb-3">
              <strong>Bairros:</strong> ${api.escaparHtml(c.bairros_atuacao)}
            </p>
          ` : ''}

          <div class="row g-2 text-center mb-3">
            <div class="col-6">
              <div class="p-2 rounded-3 bg-sand-soft border">
                <div class="fw-bold text-editorial">${Number(c.imoveis_ativos) || 0}</div>
                <div class="small text-muted-editorial">Disponíveis</div>
              </div>
            </div>
            <div class="col-6">
              <div class="p-2 rounded-3 bg-sand-soft border">
                <div class="fw-bold text-editorial">${Number(c.imoveis_fechados) || 0}</div>
                <div class="small text-muted-editorial">Negócios fechados</div>
              </div>
            </div>
          </div>

          <div class="mt-auto d-grid">
            <a href="#/corretor/${Number(c.id)}" class="btn btn-editorial">
              <i class="bi bi-person-vcard me-1" aria-hidden="true"></i>Ver Perfil Social e Portfólio
            </a>
          </div>
        </article>
      </div>
    `;
  };

  const buscarERenderizarCorretores = async () => {
    const api = getApi();
    const listaEl = document.getElementById('diretorio-lista-corretores');
    if (!listaEl) return;

    listaEl.innerHTML = `
      <div class="col-12 text-center py-5">
        <div class="spinner-border text-editorial" role="status">
          <span class="visually-hidden">Carregando corretores...</span>
        </div>
      </div>
    `;

    try {
      const params = new URLSearchParams();
      if (estadoBuscaDir.busca) params.set('busca', estadoBuscaDir.busca);
      if (estadoBuscaDir.regiao) params.set('regiao', estadoBuscaDir.regiao);
      if (estadoBuscaDir.nota_min) params.set('nota_min', estadoBuscaDir.nota_min);
      if (estadoBuscaDir.ordem) params.set('ordem', estadoBuscaDir.ordem);

      const qs = params.toString();
      const res = await api.request(`/corretores${qs ? `?${qs}` : ''}`);
      const corretores = extrairListaCorretores(res);

      if (!corretores.length) {
        listaEl.innerHTML = `
          <div class="col-12">
            <div class="surface-card p-5 text-center">
              <h2 class="h4 font-editorial mb-2">Nenhum corretor encontrado</h2>
              <p class="text-muted-editorial mb-3">Tente buscar com outro nome, CRECI ou região.</p>
              <button type="button" class="btn btn-outline-editorial" id="btn-limpar-dir-corretores">Limpar busca</button>
            </div>
          </div>
        `;
        document.getElementById('btn-limpar-dir-corretores')?.addEventListener('click', () => {
          estadoBuscaDir.busca = '';
          estadoBuscaDir.regiao = '';
          estadoBuscaDir.nota_min = '';
          estadoBuscaDir.ordem = 'nota_desc';
          document.getElementById('form-filtros-corretores')?.reset();
          buscarERenderizarCorretores();
        });
        return;
      }

      listaEl.innerHTML = corretores.map(renderCardCorretor).join('');
    } catch (err) {
      listaEl.innerHTML = `<div class="col-12"><div class="alert alert-danger">${api.escaparHtml(err.message)}</div></div>`;
    }
  };

  const renderDiretorioCorretores = async (container) => {
    const api = getApi();
    container.innerHTML = `
      <div class="container">
        <section class="hero-editorial mb-4">
          <span class="hero-kicker mb-2"><i class="bi bi-award-fill" aria-hidden="true"></i>Diretório Social CRECI</span>
          <h1 class="display-6 fw-bold mb-2">Corretores Verificados da Região</h1>
          <p class="mb-0 text-white-50">
            Consulte histórico de negócios fechados, imóveis ativos, canais de contato e recomendações reais de clientes e colegas de profissão.
          </p>
        </section>

        <section class="filters-panel p-3 p-lg-4 mb-4" aria-label="Filtros do diretório de corretores">
          <form id="form-filtros-corretores" class="row g-3 align-items-end">
            <div class="col-md-5">
              <label for="dir-busca" class="form-label">Nome, CRECI ou bairro de atuação</label>
              <input type="search" class="form-control" id="dir-busca" placeholder="Ex.: Sinop, 14820, Jardim Botânico..." value="${api.escaparHtml(estadoBuscaDir.busca)}">
            </div>
            <div class="col-md-3">
              <label for="dir-regiao" class="form-label">Região / Cidade</label>
              <input type="text" class="form-control" id="dir-regiao" placeholder="Ex.: Sinop" value="${api.escaparHtml(estadoBuscaDir.regiao)}">
            </div>
            <div class="col-6 col-md-2">
              <label for="dir-nota-min" class="form-label">Nota mínima</label>
              <select class="form-select" id="dir-nota-min">
                <option value="">Todas</option>
                <option value="3" ${estadoBuscaDir.nota_min === '3' ? 'selected' : ''}>3.0+ ★</option>
                <option value="4" ${estadoBuscaDir.nota_min === '4' ? 'selected' : ''}>4.0+ ★</option>
                <option value="4.5" ${estadoBuscaDir.nota_min === '4.5' ? 'selected' : ''}>4.5+ ★</option>
              </select>
            </div>
            <div class="col-6 col-md-2">
              <label for="dir-ordem" class="form-label">Ordenar por</label>
              <select class="form-select" id="dir-ordem">
                <option value="nota_desc" ${estadoBuscaDir.ordem === 'nota_desc' ? 'selected' : ''}>Melhores Estrelas</option>
                <option value="imoveis_desc" ${estadoBuscaDir.ordem === 'imoveis_desc' ? 'selected' : ''}>Mais Negócios / Imóveis</option>
                <option value="nome_asc" ${estadoBuscaDir.ordem === 'nome_asc' ? 'selected' : ''}>Nome (A–Z)</option>
              </select>
            </div>
            <div class="col-12 text-end">
              <button type="submit" class="btn btn-editorial btn-sm px-3">
                <i class="bi bi-search me-1" aria-hidden="true"></i>Buscar Corretores
              </button>
            </div>
          </form>
        </section>

        <div class="row g-4" id="diretorio-lista-corretores"></div>
      </div>
    `;

    document.getElementById('form-filtros-corretores')?.addEventListener('submit', (e) => {
      e.preventDefault();
      estadoBuscaDir.busca = document.getElementById('dir-busca')?.value.trim() || '';
      estadoBuscaDir.regiao = document.getElementById('dir-regiao')?.value.trim() || '';
      estadoBuscaDir.nota_min = document.getElementById('dir-nota-min')?.value || '';
      estadoBuscaDir.ordem = document.getElementById('dir-ordem')?.value || 'nota_desc';
      buscarERenderizarCorretores();
    });

    document.getElementById('dir-ordem')?.addEventListener('change', (e) => {
      estadoBuscaDir.ordem = e.target.value;
      buscarERenderizarCorretores();
    });

    await buscarERenderizarCorretores();
  };

  const abrirModalEditarPerfil = (corretor) => {
    document.getElementById('perfil-nome').value = corretor.nome || '';
    document.getElementById('perfil-regiao').value = corretor.regiao_atuacao || '';
    document.getElementById('perfil-bairros').value = corretor.bairros_atuacao || '';
    document.getElementById('perfil-telefone').value = corretor.telefone_contato || '';
    document.getElementById('perfil-whatsapp').value = corretor.whatsapp || '';
    document.getElementById('perfil-instagram').value = corretor.instagram || '';
    document.getElementById('perfil-foto-url').value = corretor.foto_url || '';
    document.getElementById('perfil-bio').value = corretor.bio || '';
    getModal('modalEditarPerfilCorretor')?.show();
  };

  const registrarListenerEditarPerfil = () => {
    if (listenerPerfilRegistrado) return;
    listenerPerfilRegistrado = true;

    document.getElementById('form-editar-perfil-corretor')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const api = getApi();
      const payload = {
        nome: document.getElementById('perfil-nome')?.value.trim() || '',
        regiao_atuacao: document.getElementById('perfil-regiao')?.value.trim() || '',
        bairros_atuacao: document.getElementById('perfil-bairros')?.value.trim() || '',
        telefone_contato: document.getElementById('perfil-telefone')?.value.trim() || '',
        whatsapp: document.getElementById('perfil-whatsapp')?.value.trim() || '',
        instagram: document.getElementById('perfil-instagram')?.value.trim() || '',
        foto_url: document.getElementById('perfil-foto-url')?.value.trim() || '',
        bio: document.getElementById('perfil-bio')?.value.trim() || ''
      };

      const btn = document.getElementById('btn-salvar-perfil-corretor');
      if (btn) btn.disabled = true;
      try {
        const res = await api.request('/corretores/perfil', { method: 'PUT', body: payload });
        const usuarioAtual = api.getUsuario();
        if (usuarioAtual) {
          api.setSessao(api.getToken(), { ...usuarioAtual, ...(res?.corretor || payload) });
          window.ChaveCerta.authView?.atualizarHeaderSessao?.();
        }
        getModal('modalEditarPerfilCorretor')?.hide();
        api.mostrarAlerta('Perfil social atualizado com sucesso!', 'success');
        window.ChaveCerta.reRenderRotaAtual?.();
      } catch {
        // Tratado por api.request
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  };

  const renderMiniCardImovelPortfolio = (im, fechado = false) => {
    const api = getApi();
    const img = im.capa_url ? api.resolverMidiaUrl(im.capa_url) : FALLBACK_IMOVEL;
    const preco = Number(im.valor_locacao) > 0
      ? `${api.formatarMoeda(im.valor_locacao)}/mês`
      : api.formatarMoeda(im.valor_venda);

    return `
      <div class="col-md-6 col-lg-4">
        <article class="property-card">
          <div class="property-media-wrap">
            <img src="${api.escaparHtml(img)}" alt="${api.escaparHtml(im.titulo)}" onerror="this.onerror=null;this.src='${FALLBACK_IMOVEL}';">
            <div class="property-badges-top">
              <span class="badge-status-imovel ${fechado ? 'badge-status-locado' : 'badge-status-disponivel'}">
                ${api.escaparHtml(im.status_imovel || (fechado ? 'negociado' : 'disponivel'))}
              </span>
            </div>
          </div>
          <div class="p-3 d-flex flex-column flex-grow-1">
            <div class="small text-muted-editorial mb-1">${api.escaparHtml(im.bairro)} • ${api.escaparHtml(im.regiao_cidade)}</div>
            <h3 class="h6 font-editorial mb-2">${api.escaparHtml(im.titulo)}</h3>
            <div class="fw-bold text-editorial mb-3">${preco}</div>
            <a href="#/imovel/${Number(im.id)}" class="btn btn-sm btn-outline-editorial mt-auto">Ver Imóvel</a>
          </div>
        </article>
      </div>
    `;
  };

  const renderPerfilCorretor = async (container, id) => {
    const api = getApi();
    registrarListenerEditarPerfil();

    container.innerHTML = `
      <div class="container text-center py-5">
        <div class="spinner-border text-editorial" role="status">
          <span class="visually-hidden">Carregando perfil social...</span>
        </div>
      </div>
    `;

    try {
      const data = await api.request(`/corretores/${Number(id)}`);
      const corretor = data?.corretor || data;
      const stats = data?.estatisticas || {};
      const disponiveis = Array.isArray(data?.imoveis_disponiveis) ? data.imoveis_disponiveis : [];
      const negociados = Array.isArray(data?.imoveis_negociados) ? data.imoveis_negociados : [];
      const avaliacoes = Array.isArray(data?.avaliacoes) ? data.avaliacoes : [];

      const usuario = api.getUsuario();
      const ehProprioCorretor = Boolean(usuario && Number(usuario.id) === Number(corretor.id));
      const foto = corretor.foto_url ? api.resolverMidiaUrl(corretor.foto_url) : FALLBACK_AVATAR;
      const notaMedia = Number(stats.nota_media ?? corretor.nota_media) || 0;
      const totalAval = Number(stats.total_avaliacoes ?? avaliacoes.length) || 0;
      const qtdFechados = Number(stats.imoveis_fechados ?? negociados.length) || 0;

      const whatsDigits = limparTelefoneDigitos(corretor.whatsapp);
      const telDigits = limparTelefoneDigitos(corretor.telefone_contato);
      const instaUrl = formatarLinkInstagram(corretor.instagram);

      container.innerHTML = `
        <div class="container">
          <div class="mb-3">
            <a href="#/corretores" class="btn btn-sm btn-outline-editorial">
              <i class="bi bi-arrow-left me-1" aria-hidden="true"></i>Voltar ao Diretório de Corretores
            </a>
          </div>

          <!-- Cartão de Capa Social -->
          <section class="surface-card overflow-hidden mb-4">
            <div class="corretor-cover p-4 d-flex justify-content-end align-items-start">
              ${ehProprioCorretor ? `
                <button type="button" class="btn btn-gold btn-sm" id="btn-editar-meu-perfil">
                  <i class="bi bi-pencil-square me-1" aria-hidden="true"></i>Editar Meu Perfil
                </button>
              ` : ''}
            </div>
            <div class="p-4 pt-0">
              <div class="row g-3 align-items-end" style="margin-top: -48px;">
                <div class="col-auto">
                  <img
                    src="${api.escaparHtml(foto)}"
                    alt="Foto profissional de ${api.escaparHtml(corretor.nome)}"
                    class="corretor-avatar"
                    onerror="this.onerror=null;this.src='${FALLBACK_AVATAR}';"
                  >
                </div>
                <div class="col">
                  <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <h1 class="h2 font-editorial mb-0">${api.escaparHtml(corretor.nome)}</h1>
                    <span class="badge badge-creci-pill">CRECI ${api.escaparHtml(corretor.creci_numero)}-${api.escaparHtml(corretor.creci_uf || 'MT')}</span>
                  </div>
                  <div class="d-flex flex-wrap align-items-center gap-3 small text-muted-editorial">
                    <span class="d-inline-flex align-items-center gap-1">
                      ${api.renderEstrelas(notaMedia)}
                      <strong class="text-dark">${notaMedia.toFixed(1)}</strong> (${totalAval} avaliações)
                    </span>
                    <span><i class="bi bi-geo-alt-fill text-gold me-1" aria-hidden="true"></i>${api.escaparHtml(corretor.regiao_atuacao || 'Sinop - MT')}</span>
                    <span><i class="bi bi-check2-circle text-success me-1" aria-hidden="true"></i><strong>${qtdFechados}</strong> negócios concluídos</span>
                  </div>
                </div>
                <div class="col-lg-auto d-flex flex-wrap gap-2">
                  ${whatsDigits ? `
                    <a href="https://wa.me/55${whatsDigits}" target="_blank" rel="noopener noreferrer" class="btn btn-success btn-sm">
                      <i class="bi bi-whatsapp me-1" aria-hidden="true"></i>WhatsApp
                    </a>
                  ` : ''}
                  ${telDigits ? `
                    <a href="tel:${telDigits}" class="btn btn-outline-editorial btn-sm">
                      <i class="bi bi-telephone me-1" aria-hidden="true"></i>Ligar
                    </a>
                  ` : ''}
                  ${instaUrl ? `
                    <a href="${instaUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-editorial btn-sm">
                      <i class="bi bi-instagram me-1" aria-hidden="true"></i>Instagram
                    </a>
                  ` : ''}
                </div>
              </div>

              <div class="row g-3 mt-3 pt-3 border-top">
                <div class="col-lg-8">
                  <h2 class="h6 font-editorial mb-1">Sobre o Profissional</h2>
                  <p class="small mb-0">${api.escaparHtml(corretor.bio || 'Corretor credenciado com atuação regional em locação, venda e contratos digitais seguros.')}</p>
                </div>
                <div class="col-lg-4">
                  <h2 class="h6 font-editorial mb-1">Bairros de Atuação</h2>
                  <p class="small text-muted-editorial mb-0">${api.escaparHtml(corretor.bairros_atuacao || 'Sinop e região norte de MT')}</p>
                </div>
              </div>
            </div>
          </section>

          <!-- Abas Sociais do Corretor -->
          <ul class="nav nav-tabs mb-4" id="tabsPerfilCorretor" role="tablist">
            <li class="nav-item" role="presentation">
              <button class="nav-link active" id="tab-disponiveis-btn" data-bs-toggle="tab" data-bs-target="#tab-disponiveis" type="button" role="tab" aria-controls="tab-disponiveis" aria-selected="true">
                Imóveis Disponíveis (${disponiveis.length})
              </button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" id="tab-historico-btn" data-bs-toggle="tab" data-bs-target="#tab-historico" type="button" role="tab" aria-controls="tab-historico" aria-selected="false">
                Histórico Locados / Vendidos (${negociados.length})
              </button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" id="tab-mural-btn" data-bs-toggle="tab" data-bs-target="#tab-mural" type="button" role="tab" aria-controls="tab-mural" aria-selected="false">
                Mural de Avaliações (${avaliacoes.length})
              </button>
            </li>
          </ul>

          <div class="tab-content">
            <!-- Aba 1: Imóveis Disponíveis -->
            <div class="tab-pane fade show active" id="tab-disponiveis" role="tabpanel" aria-labelledby="tab-disponiveis-btn">
              ${!disponiveis.length ? `
                <div class="surface-card p-4 text-center text-muted-editorial">Nenhum imóvel disponível no momento.</div>
              ` : `<div class="row g-4">${disponiveis.map((im) => renderMiniCardImovelPortfolio(im, false)).join('')}</div>`}
            </div>

            <!-- Aba 2: Portfólio de Sucesso (Locados/Vendidos) -->
            <div class="tab-pane fade" id="tab-historico" role="tabpanel" aria-labelledby="tab-historico-btn">
              ${!negociados.length ? `
                <div class="surface-card p-4 text-center text-muted-editorial">Ainda não há imóveis locados ou vendidos registrados no histórico.</div>
              ` : `<div class="row g-4">${negociados.map((im) => renderMiniCardImovelPortfolio(im, true)).join('')}</div>`}
            </div>

            <!-- Aba 3: Mural de Recomendações -->
            <div class="tab-pane fade" id="tab-mural" role="tabpanel" aria-labelledby="tab-mural-btn">
              <div class="surface-card p-4">
                <h2 class="h4 font-editorial mb-3">Mural de Avaliações e Recomendações</h2>

                <div class="p-3 rounded-3 border bg-sand-soft mb-4">
                  ${!usuario ? `
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <span class="small">Faça login para recomendar ou avaliar o atendimento deste corretor.</span>
                      <button type="button" class="btn btn-sm btn-editorial" id="btn-login-avaliar-corretor">Entrar para Avaliar</button>
                    </div>
                  ` : ehProprioCorretor ? `
                    <div class="small text-muted-editorial">Você está visualizando o seu próprio mural de avaliações.</div>
                  ` : `
                    <form id="form-avaliar-corretor" class="row g-3">
                      <div class="col-md-4">
                        <label for="aval-corretor-nota" class="form-label">Nota para o corretor (1 a 5 estrelas)</label>
                        <select class="form-select" id="aval-corretor-nota" required>
                          <option value="5">5 ★ — Atendimento exemplar</option>
                          <option value="4">4 ★ — Muito bom</option>
                          <option value="3">3 ★ — Bom</option>
                          <option value="2">2 ★ — Regular</option>
                          <option value="1">1 ★ — Insatisfatório</option>
                        </select>
                      </div>
                      <div class="col-md-8">
                        <label for="aval-corretor-comentario" class="form-label">Recomendação sobre atendimento, transparência e agilidade</label>
                        <input type="text" class="form-control" id="aval-corretor-comentario" placeholder="Conte como foi negociar com este corretor..." required>
                      </div>
                      <div class="col-12 text-end">
                        <button type="submit" class="btn btn-editorial btn-sm" id="btn-enviar-aval-corretor">
                          <i class="bi bi-chat-heart me-1" aria-hidden="true"></i>Publicar Recomendação
                        </button>
                      </div>
                    </form>
                  `}
                </div>

                <div class="d-flex flex-column gap-3">
                  ${!avaliacoes.length ? `
                    <p class="small text-muted-editorial mb-0">Ainda não existem recomendações publicadas neste mural.</p>
                  ` : avaliacoes.map((av) => {
                    const ehCorretorAutor = av.papel_autor_snapshot === 'corretor';
                    const verificado = Number(av.verificado_negocio) === 1;
                    return `
                      <div class="p-3 rounded-3 border">
                        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
                          <div class="d-flex align-items-center gap-2 flex-wrap">
                            <strong>${api.escaparHtml(av.autor_nome || 'Usuário')}</strong>
                            ${ehCorretorAutor
                              ? '<span class="badge badge-creci-pill">Corretor CRECI</span>'
                              : verificado
                                ? '<span class="badge bg-success-subtle text-success border border-success-subtle"><i class="bi bi-patch-check-fill me-1" aria-hidden="true"></i>Cliente Verificado</span>'
                                : `<span class="badge bg-light text-dark border">${api.escaparHtml(av.papel_autor_snapshot || 'Cliente')}</span>`
                            }
                          </div>
                          <div>${api.renderEstrelas(av.nota)}</div>
                        </div>
                        <p class="mb-0 small">${api.escaparHtml(av.comentario)}</p>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      document.getElementById('btn-editar-meu-perfil')?.addEventListener('click', () => abrirModalEditarPerfil(corretor));

      document.getElementById('btn-login-avaliar-corretor')?.addEventListener('click', () => {
        window.ChaveCerta.authView?.abrirModalLogin?.();
      });

      document.getElementById('form-avaliar-corretor')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nota = Number(document.getElementById('aval-corretor-nota')?.value);
        const comentario = document.getElementById('aval-corretor-comentario')?.value.trim() || '';
        if (!comentario) {
          api.mostrarAlerta('Escreva um comentário para publicar sua recomendação.', 'warning');
          return;
        }
        const btn = document.getElementById('btn-enviar-aval-corretor');
        if (btn) btn.disabled = true;
        try {
          await api.request(`/corretores/${Number(id)}/avaliacoes`, {
            method: 'POST',
            body: { nota, comentario }
          });
          api.mostrarAlerta('Recomendação publicada no mural do corretor!', 'success');
          await renderPerfilCorretor(container, id);
          const tabBtn = document.getElementById('tab-mural-btn');
          if (tabBtn && window.bootstrap?.Tab) {
            window.bootstrap.Tab.getOrCreateInstance(tabBtn).show();
          }
        } catch {
          // Tratado por api.request
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    } catch (err) {
      container.innerHTML = `
        <div class="container">
          <div class="surface-card p-4 text-center">
            <h1 class="h4 font-editorial mb-2">Corretor não encontrado</h1>
            <p class="text-muted-editorial mb-3">${api.escaparHtml(err.message)}</p>
            <a href="#/corretores" class="btn btn-editorial">Ir para o Diretório</a>
          </div>
        </div>
      `;
    }
  };

  window.ChaveCerta.corretoresView = {
    renderDiretorioCorretores,
    renderPerfilCorretor
  };
})();
