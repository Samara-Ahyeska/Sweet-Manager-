// js/view/ConfeiteiraView.js
import { formatarQuantidadeUnidade } from '../model/ReceitaFactory.js';

export class ConfeiteiraView {
  constructor(doc = document) {
    this.doc = doc;
    this.handlers = {};
    this._catalogoInsumos = [];
    this._modoExclusao = null; // 'direto' (confeiteira) | 'solicitar' (auxiliar) | null
    this._perm = { produzir: true, relatorio: true, encomendas: true };
    this._estadoLocal = {
      moduloAtivo: 'receitas',
      categoriaSelecionada: 'Todas',
      disponibilidadeSelecionada: 'Todas',
      busca: '',
      receitaFichaSelecionadaId: '',
      lotesSimulados: 1,
      statusEncomenda: 'TODOS',
    };
  }

  definirPermissoes({
    modoExclusao = null,
    podeProduzir = true,
    podeVerRelatorio = true,
    podeGerenciarEncomendas = true,
  } = {}) {
    this._modoExclusao = modoExclusao;
    this._perm = {
      produzir: podeProduzir,
      relatorio: podeVerRelatorio,
      encomendas: podeGerenciarEncomendas,
    };
    this._aplicarPermissoesNaTela();
  }

  _aplicarPermissoesNaTela() {
    const ocultar = (el) => {
      if (!el) return;
      el.hidden = true;
      el.style.display = 'none';
    };

    if (!this._perm.relatorio) {
      this.doc.querySelectorAll('[data-modulo="relatorio"]').forEach(ocultar);
      ocultar(this.doc.getElementById('modulo-relatorio'));
    }

    if (!this._perm.encomendas && !this._perm.produzir) {
      this.doc.querySelectorAll('[data-modulo="em-producao"]').forEach(ocultar);
      ocultar(this.doc.getElementById('modulo-em-producao'));
      ocultar(this.doc.getElementById('painel-producao-ativa'));
      ocultar(this.doc.getElementById('status-producao-pill'));
      ocultar(this.doc.getElementById('lista-encomendas-confeiteira')?.closest('section'));
    }
  }

  _botaoExcluirReceita(receitaId, tipo = 'receita') {
    if (!this._modoExclusao) return '';
    if (this._modoExclusao === 'direto') {
      return `<button type="button" class="btn btn-danger-outline btn-sm" data-acao="excluir-receita" data-tipo="${tipo}" data-receita-id="${this._esc(receitaId)}">Excluir</button>`;
    }
    const rotulo = tipo === 'ficha_tecnica' ? 'Solicitar excl. ficha' : 'Solicitar exclusão';
    return `<button type="button" class="btn btn-danger-outline btn-sm" data-acao="excluir-receita" data-tipo="${tipo}" data-receita-id="${this._esc(receitaId)}">${rotulo}</button>`;
  }

  _esc(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  selecionarReceitaFicha(receitaId) {
    if (!receitaId) return;
    if (String(this._estadoLocal.receitaFichaSelecionadaId) !== String(receitaId)) {
      this._estadoLocal.lotesSimulados = 1;
    }
    this._estadoLocal.receitaFichaSelecionadaId = String(receitaId);
    const sel = this.doc.getElementById('seletor-ficha-receita');
    if (sel) sel.value = String(receitaId);
  }

  obterLotesSimulados() {
    return Math.max(1, Number(this._estadoLocal.lotesSimulados || 1));
  }

  definirCatalogoInsumos(insumos = []) {
    this._catalogoInsumos = Array.isArray(insumos) ? insumos : [];
    this._sincronizarSelectsIngredientes();
  }

  _sincronizarSelectsIngredientes() {
    if (!this._catalogoInsumos.length) return;
    const selects = this.doc.querySelectorAll('#lista-ingredientes-rec .ing-select');
    selects.forEach((sel) => {
      const valorAtual = sel.value;
      sel.innerHTML = this._montarOpcoesInsumos(valorAtual);
    });
  }

  _montarOpcoesInsumos(selecionadoId = '') {
    return this._catalogoInsumos
      .map(
        (ins) =>
          `<option value="${this._esc(ins.id)}" ${String(selecionadoId) === String(ins.id) ? 'selected' : ''}>${this._esc(ins.nome)} (${ins.tipo === 'embalagem' ? 'Embalagem' : 'Insumo'})</option>`
      )
      .join('');
  }

  bindEventos(handlers = {}) {
    this.handlers = { ...this.handlers, ...handlers };

    this.doc.querySelectorAll('[data-modulo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modulo = btn.getAttribute('data-modulo');
        this.trocarModulo(modulo);
        this.handlers.onNavegar?.(modulo);
      });
    });

    this.doc.querySelectorAll('[data-navegar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modulo = btn.getAttribute('data-navegar');
        this.trocarModulo(modulo);
        this.handlers.onNavegar?.(modulo);
      });
    });

    this.doc.getElementById('btn-ir-adicionar-receita')?.addEventListener('click', () => {
      this.limparFormularioReceita();
      this.adicionarLinhaIngrediente(this._catalogoInsumos);
      this.trocarModulo('adicionar-receita');
      this.handlers.onNavegar?.('adicionar-receita');
    });

    this.doc.getElementById('busca-receita')?.addEventListener('input', (e) => {
      this._estadoLocal.busca = e.target.value || '';
      this.handlers.onFiltroAlterado?.({ ...this._estadoLocal });
    });

    this.doc.getElementById('btn-adicionar-categoria')?.addEventListener('click', () => {
      const input = this.doc.getElementById('input-nova-categoria');
      const nome = (input?.value || '').trim();
      if (!nome) {
        this.mostrarToast('Digite o nome da categoria.', 'warning');
        return;
      }
      this.handlers.onAdicionarCategoria?.(nome);
      if (input) input.value = '';
    });

    this.doc.getElementById('btn-add-ingrediente-rec')?.addEventListener('click', () => {
      this.adicionarLinhaIngrediente(this._catalogoInsumos);
      this.handlers.onRecalcularFormulario?.(this.coletarDadosFormulario());
    });

    this.doc.getElementById('btn-limpar-receita')?.addEventListener('click', () => {
      this.limparFormularioReceita();
      this.adicionarLinhaIngrediente(this._catalogoInsumos);
      this.handlers.onRecalcularFormulario?.(this.coletarDadosFormulario());
    });

    this.doc.getElementById('form-nova-receita')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handlers.onSalvarReceita?.(this.coletarDadosFormulario());
    });

    const formReceita = this.doc.getElementById('form-nova-receita');
    formReceita?.addEventListener('input', () => {
      this.handlers.onRecalcularFormulario?.(this.coletarDadosFormulario());
    });
    formReceita?.addEventListener('change', () => {
      this.handlers.onRecalcularFormulario?.(this.coletarDadosFormulario());
    });

    this.doc.getElementById('seletor-ficha-receita')?.addEventListener('change', (e) => {
      this._estadoLocal.receitaFichaSelecionadaId = e.target.value;
      this._estadoLocal.lotesSimulados = 1;
      this.handlers.onSelecionarFicha?.(e.target.value);
    });

    // Slider do Simulador de Produção de Lote
    this.doc.addEventListener('input', (e) => {
      const slider = e.target.closest('#slider-simulador-lotes');
      if (!slider) return;
      this._estadoLocal.lotesSimulados = Math.max(1, Number(slider.value || 1));
      this.handlers.onSimularLotes?.(this._estadoLocal.lotesSimulados);
    });

    this.doc.addEventListener('click', (e) => {
      const target = e.target.closest('button');
      if (!target) return;

      const acao = target.dataset.acao;
      if (!acao) return;

      if (acao === 'mover-producao') {
        this.handlers.onMoverPedidoProducao?.(target.dataset.pedidoId);
      } else if (acao === 'marcar-pronto') {
        this.handlers.onMarcarPedidoPronto?.(target.dataset.pedidoId);
      } else if (acao === 'concluir-ordem-producao') {
        this.handlers.onConcluirOrdemProducao?.(target.dataset.ordemId, target.dataset.pedidoId || '');
      } else if (acao === 'cancelar-ordem-producao') {
        this.handlers.onCancelarOrdemProducao?.(target.dataset.ordemId, target.dataset.pedidoId || '');
      } else if (acao === 'ir-aba-producao') {
        this.trocarModulo('em-producao');
        this.handlers.onNavegar?.('em-producao');
      } else if (acao === 'cancelar-pedido') {
        this.handlers.onCancelarPedido?.(target.dataset.pedidoId);
      } else if (acao === 'abrir-ficha') {
        const receitaId = target.dataset.receitaId;
        this._estadoLocal.receitaFichaSelecionadaId = receitaId;
        this._estadoLocal.lotesSimulados = 1;
        this.trocarModulo('ficha-tecnica');
        this.handlers.onSelecionarFicha?.(receitaId);
      } else if (acao === 'voltar-receitas') {
        this.trocarModulo('receitas');
        this.handlers.onNavegar?.('receitas');
      } else if (acao === 'exportar-pdf-ficha') {
        this.handlers.onExportarPdfFicha?.(target.dataset.receitaId, this.obterLotesSimulados());
      } else if (acao === 'filtrar-status-encomenda') {
        this._estadoLocal.statusEncomenda = target.dataset.status || 'TODOS';
        this.handlers.onFiltroAlterado?.({ ...this._estadoLocal });
      } else if (acao === 'excluir-receita') {
        this.handlers.onExcluirReceita?.(target.dataset.receitaId, target.dataset.tipo || 'receita');
      } else if (acao === 'editar-receita') {
        this.handlers.onEditarReceita?.(target.dataset.receitaId);
      } else if (acao === 'produzir-receita') {
        const lotes = Number(target.dataset.lotes || 1);
        this.handlers.onIniciarLoteReceita?.(target.dataset.receitaId, lotes);
      } else if (acao === 'remover-linha-ingrediente') {
        target.closest('.ingrediente-linha-grid')?.remove();
        this.handlers.onRecalcularFormulario?.(this.coletarDadosFormulario());
      } else if (acao === 'selecionar-categoria') {
        this._estadoLocal.categoriaSelecionada = target.dataset.categoria || 'Todas';
        this.handlers.onFiltroAlterado?.({ ...this._estadoLocal });
      } else if (acao === 'selecionar-disponibilidade') {
        this._estadoLocal.disponibilidadeSelecionada = target.dataset.disponibilidade || 'Todas';
        this.handlers.onFiltroAlterado?.({ ...this._estadoLocal });
      }
    });
  }

  trocarModulo(moduloAlvo) {
    const mapaRotas = {
      'receitas': 'modulo-receitas',
      'em-producao': 'modulo-em-producao',
      'adicionar-receita': 'modulo-adicionar-receita',
      'ficha-tecnica': 'modulo-ficha-tecnica',
      'relatorio': 'modulo-relatorio',
    };

    let destino = mapaRotas[moduloAlvo] ? moduloAlvo : 'receitas';
    if (destino === 'relatorio' && !this._perm.relatorio) destino = 'receitas';
    if (destino === 'em-producao' && !this._perm.produzir && !this._perm.encomendas) {
      destino = 'receitas';
    }
    this._estadoLocal.moduloAtivo = destino;

    this.doc.querySelectorAll('.nav-btn[data-modulo]').forEach((btn) => {
      const isAtivo = btn.getAttribute('data-modulo') === destino;
      btn.classList.toggle('active', isAtivo);
      if (isAtivo) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    this.doc.querySelectorAll('.modulo-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === mapaRotas[destino]);
    });

    if (destino === 'adicionar-receita') {
      this.handlers.onRecalcularFormulario?.(this.coletarDadosFormulario());
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  mostrarToast(mensagem, tipo = 'info') {
    const el = this.doc.getElementById('feedback-toast');
    if (!el) return;
    el.textContent = mensagem;
    el.className = `toast ${tipo}`;
    el.classList.remove('hidden');

    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 4500);
  }

  adicionarLinhaIngrediente(catalogoInsumos = [], valorInicial = null) {
    const container = this.doc.getElementById('lista-ingredientes-rec');
    if (!container) return;

    if (Array.isArray(catalogoInsumos) && catalogoInsumos.length > 0) {
      this._catalogoInsumos = catalogoInsumos;
    }

    const lista = this._catalogoInsumos;
    const itemDefault =
      lista.find((ins) => String(ins.id) === String(valorInicial?.insumoId)) || lista[0];

    const linha = this.doc.createElement('div');
    linha.className = 'ingrediente-linha-grid';

    const opcoes = this._montarOpcoesInsumos(itemDefault?.id || '');
    const unidadeInicial = valorInicial?.unidade || itemDefault?.unidadePadrao || 'g';

    linha.innerHTML = `
      <select class="ing-select" aria-label="Matéria-prima ou embalagem">
        ${opcoes}
      </select>
      <input
        type="number"
        class="ing-qtd"
        min="0"
        step="any"
        value="${valorInicial?.quantidade ?? 200}"
        aria-label="Quantidade por lote"
      />
      <select class="ing-unid" aria-label="Unidade">
        <option value="g" ${unidadeInicial === 'g' ? 'selected' : ''}>g</option>
        <option value="kg" ${unidadeInicial === 'kg' ? 'selected' : ''}>kg</option>
        <option value="ml" ${unidadeInicial === 'ml' ? 'selected' : ''}>ml</option>
        <option value="L" ${unidadeInicial === 'L' ? 'selected' : ''}>L</option>
        <option value="un" ${unidadeInicial === 'un' ? 'selected' : ''}>un</option>
      </select>
      <span class="custo-linha-tag">R$ 0,00</span>
      <button type="button" class="btn-icon-remove" data-acao="remover-linha-ingrediente" title="Remover item">×</button>
    `;

    container.appendChild(linha);
  }

  preencherFormularioReceita(receita, catalogoInsumos = this._catalogoInsumos) {
    if (!receita) return;
    const doc = this.doc;

    if (Array.isArray(catalogoInsumos) && catalogoInsumos.length > 0) {
      this._catalogoInsumos = catalogoInsumos;
    }

    const setVal = (id, val) => {
      const el = doc.getElementById(id);
      if (el) el.value = val ?? '';
    };

    const rendimentoQtd = Number(receita.rendimentoQtd ?? 10);
    const precoUnit = Number(receita.precoUnitario ?? 0);
    const precoLoteCalc =
      precoUnit > 0 && rendimentoQtd > 0
        ? Number((precoUnit * rendimentoQtd).toFixed(2))
        : '';

    setVal('rec-nome', receita.nome || '');
    setVal('rec-categoria', receita.categoria || 'Bolos');
    setVal('rec-rendimento-qtd', rendimentoQtd);
    setVal('rec-rendimento-unid', receita.rendimentoUnid || 'unid.');
    setVal('rec-tempo', receita.tempoExecucao || '45min');
    setVal('rec-margem-alvo', receita.margemAlvo ?? 60);
    setVal('rec-preco-lote', precoLoteCalc);
    setVal('rec-preparo', receita.modoPreparo || '');

    const listaEl = doc.getElementById('lista-ingredientes-rec');
    if (listaEl) listaEl.innerHTML = '';

    const ingredientes = Array.isArray(receita.ingredientes)
      ? receita.ingredientes
      : Array.isArray(receita.ingredientesDetalhados)
        ? receita.ingredientesDetalhados
        : [];

    if (ingredientes.length > 0) {
      ingredientes.forEach((ing) => {
        this.adicionarLinhaIngrediente(this._catalogoInsumos, {
          insumoId: ing.insumoId || ing.id,
          quantidade: ing.quantidade ?? ing.quantidadeInformada ?? 100,
          unidade: ing.unidade || ing.unidadeInformada || 'g',
        });
      });
    } else {
      this.adicionarLinhaIngrediente(this._catalogoInsumos);
    }

    this.trocarModulo('adicionar-receita');
  }

  limparFormularioReceita() {
    this.doc.getElementById('form-nova-receita')?.reset();
    const lista = this.doc.getElementById('lista-ingredientes-rec');
    if (lista) lista.innerHTML = '';
  }

  coletarDadosFormulario() {
    const rendimentoQtd = Math.max(1, Number(this.doc.getElementById('rec-rendimento-qtd')?.value || 1));
    const precoLote = Number(
      String(this.doc.getElementById('rec-preco-lote')?.value || '0').replace(',', '.')
    );
    const precoUnitario = precoLote > 0 ? Number((precoLote / rendimentoQtd).toFixed(2)) : 0;

    const linhas = Array.from(this.doc.querySelectorAll('#lista-ingredientes-rec .ingrediente-linha-grid'));
    const ingredientes = linhas.map((linha) => {
      const qtdRaw = String(linha.querySelector('.ing-qtd')?.value || '0').replace(',', '.');
      return {
        insumoId: linha.querySelector('.ing-select')?.value || '',
        quantidade: Number(qtdRaw) || 0,
        unidade: linha.querySelector('.ing-unid')?.value || 'g',
      };
    });

    return {
      nome: (this.doc.getElementById('rec-nome')?.value || '').trim(),
      categoria: this.doc.getElementById('rec-categoria')?.value || 'Bolos',
      rendimentoQtd,
      rendimentoUnid: this.doc.getElementById('rec-rendimento-unid')?.value || 'fatias',
      tempoExecucao: (this.doc.getElementById('rec-tempo')?.value || '45min').trim(),
      margemAlvo: Number(this.doc.getElementById('rec-margem-alvo')?.value || 60),
      precoLote,
      precoUnitario,
      ingredientes,
      modoPreparo: (this.doc.getElementById('rec-preparo')?.value || '').trim(),
    };
  }

  atualizarResumoPrecificacao(calculo = {}) {
    const fmt = (v) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;

    const tagsLinhas = Array.from(
      this.doc.querySelectorAll('#lista-ingredientes-rec .ingrediente-linha-grid .custo-linha-tag')
    );
    (calculo.custosPorLinha || []).forEach((custoLinha, idx) => {
      if (tagsLinhas[idx]) tagsLinhas[idx].textContent = fmt(custoLinha);
    });

    const set = (id, v) => {
      const el = this.doc.getElementById(id);
      if (el) el.textContent = v;
    };

    set('calc-rec-custo-total', fmt(calculo.custoTotal));
    set('calc-rec-custo-unit', fmt(calculo.custoUnitario));
    set('calc-rec-preco-lote-sugerido', fmt(calculo.precoLoteSugerido));
    set('calc-rec-preco-sugerido', fmt(calculo.precoSugerido));
    set('calc-rec-receita-total', fmt(calculo.receitaEsperada));
    set('calc-rec-lucro-bruto', fmt(calculo.lucroBruto));
    set('calc-rec-margem-real', `${Number(calculo.margemLucro || 0)}%`);

    const elUnitPreview = this.doc.getElementById('rec-preco-unitario-preview');
    if (elUnitPreview) elUnitPreview.value = fmt(calculo.precoUnitario);
  }

  renderizarEstado({
    receitas = [],
    categorias = ['Bolos', 'Tortas', 'Doces', 'Pães'],
    encomendasAvaliadas = [],
    ordensEmProducao = [],
    relatorio = {},
  }) {
    const etapas = [
      ['abaEmProducao', () => this._renderizarAbaEmProducao(ordensEmProducao)],
      ['encomendas', () => this._renderizarEncomendas(encomendasAvaliadas)],
      ['categorias', () => this._renderizarCategorias(categorias)],
      ['kpis', () => this._renderizarKpisReceitas(receitas)],
      ['filtros', () => this._renderizarFiltros(categorias)],
      ['grid', () => this._renderizarGridReceitas(receitas)],
      ['seletor/ficha', () => this._renderizarSeletorEFicha(receitas)],
      ['relatorio', () => this._renderizarRelatorio(relatorio, receitas)],
    ];

    for (const [nome, fn] of etapas) {
      try {
        fn();
      } catch (err) {
        console.error(`Erro ao renderizar "${nome}":`, err);
      }
    }
  }

  // Renderiza o contador fixado na aba "Em Produção", o banner rápido e a lista completa de ordens/pedidos em produção
  _renderizarAbaEmProducao(ordensEmProducao = []) {
    const pill = this.doc.getElementById('status-producao-pill');
    const badgeNav = this.doc.getElementById('badge-aba-em-producao');
    const painelBanner = this.doc.getElementById('painel-producao-ativa');
    const listaAba = this.doc.getElementById('lista-ordens-em-producao');
    const contadorAba = this.doc.getElementById('contador-ordens-producao');

    const total = ordensEmProducao.length;

    if (badgeNav) {
      badgeNav.textContent = String(total);
      badgeNav.classList.toggle('ativo', total > 0);
    }

    if (pill && this._perm.produzir) {
      if (total === 0) {
        pill.textContent = '● Produção em espera';
        pill.className = 'status-pill-top status-idle';
      } else {
        pill.textContent = `● ${total} em produção`;
        pill.className = 'status-pill-top status-running';
      }
    }

    if (painelBanner && this._perm.produzir) {
      if (total === 0 || this._estadoLocal.moduloAtivo === 'em-producao') {
        painelBanner.classList.add('hidden');
      } else {
        painelBanner.classList.remove('hidden');
        const titulo = this.doc.getElementById('producao-ativa-titulo');
        const detalhes = this.doc.getElementById('producao-ativa-detalhes');
        const primeira = ordensEmProducao[0];
        if (titulo) {
          titulo.textContent =
            total === 1
              ? primeira.receitaNome
              : `${total} pedidos / lotes em produção neste momento`;
        }
        if (detalhes) {
          detalhes.textContent =
            total === 1
              ? `Lote(s): ${primeira.lotes} · Rendimento: ${primeira.unidadesProduzidas} ${primeira.rendimentoUnid} · Salvo no Firebase`
              : `Incluindo: ${ordensEmProducao.map((o) => o.receitaNome).slice(0, 3).join(' · ')}`;
        }
      }
    }

    if (contadorAba) {
      contadorAba.textContent = `${total} ${total === 1 ? 'item em produção' : 'itens em produção'}`;
    }

    if (!listaAba) return;

    if (total === 0) {
      listaAba.innerHTML = `
        <div class="card" style="text-align:center;padding:34px 20px;">
          <h3>Nenhum pedido ou lote em produção no momento</h3>
          <p class="muted-text" style="margin-top:6px;">
            Quando você enviar um pedido em encomenda para produção ou iniciar lotes no Simulador da Ficha Técnica, eles ficarão fixados aqui (mesmo se você sair e entrar novamente).
          </p>
        </div>
      `;
      return;
    }

    const fmtMoeda = (v) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;

    listaAba.innerHTML = ordensEmProducao
      .map((ordem) => {
        const ehPedido = Boolean(ordem.pedidoId);
        const dtInicio = ordem.iniciadoEm ? new Date(ordem.iniciadoEm) : null;
        const horarioStr =
          dtInicio && !Number.isNaN(dtInicio.getTime())
            ? dtInicio.toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Agora';

        const insumosHtml = (ordem.insumosConsumidos || [])
          .map(
            (i) =>
              `<span class="tag-info">${this._esc(i.nome)}: ${Number(i.quantidadeConsumida || 0).toLocaleString('pt-BR')} ${this._esc(i.unidadeConsumo || '')}</span>`
          )
          .join('');

        return `
          <article class="card ordem-producao-card">
            <div class="encomenda-topo">
              <div>
                <span class="badge-live">${ehPedido ? `PEDIDO EM PRODUÇÃO #${this._esc(ordem.pedidoNumero || ordem.pedidoId)}` : 'LOTE DE ESTOQUE EM PRODUÇÃO'}</span>
                <h3 style="font-size:1.12rem;margin-top:4px;">${this._esc(ordem.receitaNome)}</h3>
                <p class="muted-text">
                  ${ehPedido && ordem.clienteNome ? `Cliente: <strong>${this._esc(ordem.clienteNome)}</strong> · ` : ''}
                  Iniciado em: ${this._esc(horarioStr)} · Lotes: <strong>${ordem.lotes}</strong> · Rendimento: <strong>${ordem.unidadesProduzidas} ${this._esc(ordem.rendimentoUnid)}</strong>
                  ${ehPedido && ordem.sobraEstoque > 0 ? ` (${ordem.sobraEstoque} ${this._esc(ordem.rendimentoUnid)} excedentes irão para o estoque pronto)` : ''}
                </p>
              </div>
              <div style="text-align:right;">
                <span class="status-pedido-badge st-em-producao">● Em produção</span>
                <div class="muted-text" style="margin-top:6px;font-size:.8rem;">Custo: <strong>${fmtMoeda(ordem.custoTotal)}</strong></div>
              </div>
            </div>

            ${
              insumosHtml
                ? `<div style="margin:10px 0;"><small class="muted-text" style="display:block;margin-bottom:6px;">Insumos já abatidos do estoque (retornam automaticamente se cancelado):</small><div class="ficha-tags">${insumosHtml}</div></div>`
                : ''
            }

            <div class="encomenda-acoes" style="margin-top:12px;justify-content:flex-end;">
              <button
                type="button"
                class="btn btn-success"
                data-acao="concluir-ordem-producao"
                data-ordem-id="${this._esc(ordem.id)}"
                data-pedido-id="${this._esc(ordem.pedidoId || '')}"
              >
                ✓ Colocar como Pronto
              </button>
              <button
                type="button"
                class="btn btn-danger-outline"
                data-acao="cancelar-ordem-producao"
                data-ordem-id="${this._esc(ordem.id)}"
                data-pedido-id="${this._esc(ordem.pedidoId || '')}"
              >
                ✕ ${ehPedido ? 'Cancelar Pedido (estornar estoque)' : 'Cancelar Lote (devolver insumos)'}
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  _renderizarEncomendas(encomendasAvaliadas = []) {
    const lista = this.doc.getElementById('lista-encomendas-confeiteira');
    const contador = this.doc.getElementById('contador-encomendas');
    if (!lista) return;

    const STATUS_FINAIS = ['Pronto', 'Entregue', 'Cancelado'];
    const OPCOES = [
      ['TODOS', 'Aguardando / Em produção'],
      ['Recebido', 'Recebido'],
      ['Em produção', 'Em produção'],
      ['Pronto', 'Pronto'],
      ['Cancelado', 'Cancelado'],
    ];
    const filtro = this._estadoLocal.statusEncomenda || 'TODOS';

    let chips = this.doc.getElementById('chips-status-encomendas');
    if (!chips) {
      chips = this.doc.createElement('div');
      chips.id = 'chips-status-encomendas';
      chips.className = 'chips-container';
      chips.style.marginBottom = '12px';
      chips.setAttribute('role', 'group');
      chips.setAttribute('aria-label', 'Filtrar pedidos por status');
      lista.insertAdjacentElement('beforebegin', chips);
    }
    chips.innerHTML = `<div class="chips-row">${OPCOES.map(
      ([valor, rotulo]) =>
        `<button type="button" class="chip ${filtro === valor ? 'active' : ''}" data-acao="filtrar-status-encomenda" data-status="${valor}" aria-pressed="${filtro === valor}">${rotulo}</button>`
    ).join('')}</div>`;

    const filtradas = encomendasAvaliadas.filter(({ pedido }) =>
      filtro === 'TODOS' ? !STATUS_FINAIS.includes(pedido.status) : pedido.status === filtro
    );

    if (contador) {
      const rotuloFiltro = OPCOES.find(([valor]) => valor === filtro)?.[1] || filtro;
      contador.textContent = `${filtradas.length} pedido(s) · ${rotuloFiltro}`;
    }

    if (filtradas.length === 0) {
      lista.innerHTML =
        filtro === 'TODOS'
          ? '<p class="muted-text">Nenhuma encomenda pendente no momento.</p>'
          : `<p class="muted-text">Nenhum pedido com status "${this._esc(filtro)}".</p>`;
      return;
    }

    lista.innerHTML = filtradas
      .map(({ pedido, itensAvaliados, todosProduziveis, faltantes = [] }) => {
        const statusSlug = String(pedido.status || 'Recebido')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, '-');

        const itensHtml = itensAvaliados
          .map(
            (item) => `
            <div class="encomenda-prod-linha">
              <span><strong>${this._esc(item.nome)}</strong> · ${item.quantidade} ${this._esc(item.unidade)} (${item.lotesNecessarios} lote(s))</span>
              <span class="badge-disp ${item.podeProduzir ? 'disp-ok' : 'disp-sem'}">
                ${item.podeProduzir ? 'Produzível' : item.receitaEncontradaId ? 'Insumo insuficiente' : 'Sem ficha técnica'}
              </span>
            </div>
          `
          )
          .join('');

        const avisoFalta =
          pedido.status === 'Recebido' && !todosProduziveis && faltantes.length > 0
            ? `<p class="muted-text" style="color:var(--danger);font-size:.78rem;margin-top:6px;">Falta: ${this._esc(faltantes.join('; '))}</p>`
            : '';

        const podeMoverProducao = pedido.status === 'Recebido' && todosProduziveis;
        const podeMarcarPronto = pedido.status === 'Em produção';
        const podeCancelar =
          pedido.status === 'Recebido' ||
          pedido.status === 'Em produção';

        const acoesHtml =
          pedido.status === 'Recebido' || podeMarcarPronto || podeCancelar
            ? `<div class="encomenda-acoes">
                ${
                  pedido.status === 'Recebido'
                    ? `<button type="button" class="btn btn-primary btn-sm" data-acao="mover-producao" data-pedido-id="${this._esc(pedido.id)}" ${!podeMoverProducao ? 'disabled title="Insumos insuficientes ou sem ficha técnica"' : ''}>Mover para Em produção</button>`
                    : ''
                }
                ${
                  podeMarcarPronto
                    ? `<button type="button" class="btn btn-success btn-sm" data-acao="marcar-pronto" data-pedido-id="${this._esc(pedido.id)}">Colocar como Pronto</button>`
                    : ''
                }
                ${
                  podeCancelar
                    ? `<button type="button" class="btn btn-danger-outline btn-sm" data-acao="cancelar-pedido" data-pedido-id="${this._esc(pedido.id)}">Cancelar pedido</button>`
                    : ''
                }
              </div>`
            : '';

        return `
          <article class="encomenda-item-card">
            <div>
              <div class="encomenda-topo">
                <div>
                  <h3>Pedido #${this._esc(pedido.numero ?? pedido.id)} · ${this._esc(pedido.cliente)}</h3>
                  <p class="muted-text">Horário: ${this._esc(pedido.horario || '--:--')} · ${itensAvaliados.length} item(ns) para produzir</p>
                  ${pedido.observacoes ? `<p class="muted-text" style="margin-top:3px;"><strong>Obs.:</strong> ${this._esc(pedido.observacoes)}</p>` : ''}
                </div>
                <span class="status-pedido-badge st-${statusSlug}">${this._esc(pedido.status)}</span>
              </div>
              <div class="encomenda-produtos-lista">${itensHtml}</div>
              ${avisoFalta}
            </div>
            ${acoesHtml}
          </article>
        `;
      })
      .join('');
  }

  _renderizarCategorias(categorias = []) {
    const lista = this.doc.getElementById('lista-gerenciar-categorias');
    if (!lista) return;
    lista.innerHTML = categorias
      .map((cat) => `<span class="categoria-pill-item"><strong>${this._esc(cat)}</strong></span>`)
      .join('');

    const selCatForm = this.doc.getElementById('rec-categoria');
    if (selCatForm) {
      const atual = selCatForm.value;
      selCatForm.innerHTML = categorias
        .map((c) => `<option value="${this._esc(c)}" ${c === atual ? 'selected' : ''}>${this._esc(c)}</option>`)
        .join('');
    }
  }

  _renderizarKpisReceitas(receitas = []) {
    const grid = this.doc.getElementById('kpis-receitas');
    if (!grid) return;

    const total = receitas.length;
    const produziveis = receitas.filter((r) => r.statusDisponibilidade === 'Produzível').length;
    const semSaldo = receitas.filter((r) => r.statusDisponibilidade !== 'Produzível').length;

    grid.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">RECEITAS CADASTRADAS</div>
        <div class="kpi-value">${total}</div>
        <div class="kpi-sub">Catálogo ativo de confeitaria</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">PRODUZÍVEIS AGORA</div>
        <div class="kpi-value texto-positivo">${produziveis}</div>
        <div class="kpi-sub">Com insumos e embalagens no estoque</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">SEM INSUMO / SEM FICHA</div>
        <div class="kpi-value">${semSaldo}</div>
        <div class="kpi-sub">Requer reposição ou edição da ficha</div>
      </div>
    `;
  }

  _renderizarFiltros(categorias = []) {
    const chipsCat = this.doc.getElementById('chips-categoria');
    if (!chipsCat) return;

    const todasCats = ['Todas', ...categorias];
    const dispOpcoes = ['Todas', 'Produzível', 'Estoque baixo', 'Sem estoque'];

    chipsCat.innerHTML = `
      <div class="chips-row">
        ${todasCats
          .map(
            (cat) => `
          <button type="button" class="chip ${this._estadoLocal.categoriaSelecionada === cat ? 'active' : ''}" data-acao="selecionar-categoria" data-categoria="${this._esc(cat)}">${this._esc(cat)}</button>
        `
          )
          .join('')}
      </div>
      <div class="chips-row">
        ${dispOpcoes
          .map(
            (op) => `
          <button type="button" class="chip ${this._estadoLocal.disponibilidadeSelecionada === op ? 'active' : ''}" data-acao="selecionar-disponibilidade" data-disponibilidade="${this._esc(op)}">${this._esc(op)}</button>
        `
          )
          .join('')}
      </div>
    `;
  }

  _renderizarGridReceitas(receitas = []) {
    const grid = this.doc.getElementById('grid-receitas');
    if (!grid) return;

    const busca = this._estadoLocal.busca.trim().toLowerCase();
    const catFiltro = this._estadoLocal.categoriaSelecionada;
    const dispFiltro = this._estadoLocal.disponibilidadeSelecionada;

    const filtradas = receitas.filter((rec) => {
      const matchCat = catFiltro === 'Todas' || rec.categoria === catFiltro;
      const matchDisp = dispFiltro === 'Todas' || rec.statusDisponibilidade === dispFiltro;
      const matchBusca =
        !busca ||
        rec.nome.toLowerCase().includes(busca) ||
        rec.categoria.toLowerCase().includes(busca) ||
        (rec.ingredientesDetalhados || []).some((i) => i.nome.toLowerCase().includes(busca));
      return matchCat && matchDisp && matchBusca;
    });

    if (filtradas.length === 0) {
      grid.innerHTML = '<div class="card"><p class="muted-text">Nenhuma receita encontrada com os filtros atuais.</p></div>';
      return;
    }

    const fmt = (v) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;

    grid.innerHTML = filtradas
      .map((rec) => {
        const dispClass =
          rec.statusDisponibilidade === 'Produzível'
            ? 'disp-ok'
            : rec.statusDisponibilidade === 'Estoque baixo'
              ? 'disp-baixo'
              : 'disp-sem';

        return `
          <article class="receita-card">
            <div>
              <div class="receita-card-top">
                <div>
                  <span class="receita-meta">${this._esc(String(rec.categoria || '').toUpperCase())}</span>
                  <h3>${this._esc(rec.nome)}</h3>
                </div>
                <span class="badge-disp ${dispClass}">${this._esc(rec.statusDisponibilidade)}</span>
              </div>
              <p class="receita-meta">Rendimento: ${rec.rendimentoQtd} ${this._esc(rec.rendimentoUnid)} · Tempo: ${this._esc(rec.tempoExecucao)}${rec.maxLotesProduziveis > 0 ? ` · Até ${rec.maxLotesProduziveis} lote(s)` : ''}</p>
            </div>

            <div class="receita-valores-box">
              <div class="valor-item">
                <span>Custo Insumos (Lote)</span>
                <strong>${fmt(rec.custoTotal)}</strong>
                <span class="muted-text">${fmt(rec.custoUnitario)} / unid.</span>
              </div>
              <div class="valor-item">
                <span>Preço Un. &amp; Margem</span>
                <strong>${fmt(rec.precoUnitario)}</strong>
                <span class="texto-positivo">Margem ${rec.margemLucro}% · Lucro ${fmt(rec.lucroBruto)}</span>
              </div>
            </div>

            <div class="receita-acoes">
              <button type="button" class="btn btn-soft btn-sm" data-acao="abrir-ficha" data-receita-id="${this._esc(rec.id)}">${this._perm.produzir ? 'Simular / Ficha Técnica' : 'Ver Ficha Técnica'}</button>
              ${this._perm.produzir ? `<button type="button" class="btn btn-primary btn-sm" data-acao="produzir-receita" data-lotes="1" data-receita-id="${this._esc(rec.id)}" ${rec.maxLotesProduziveis < 1 ? 'disabled' : ''}>Iniciar Lote</button>` : ''}
              ${rec.semFichaTecnica ? '' : this._botaoExcluirReceita(rec.id, 'receita')}
            </div>
          </article>
        `;
      })
      .join('');
  }

  // Ficha Técnica & Simulador de Produção de Lote fiel ao print do protótipo UX!
  _renderizarSeletorEFicha(receitas = []) {
    const seletor = this.doc.getElementById('seletor-ficha-receita');
    const conteudo = this.doc.getElementById('ficha-tecnica-conteudo');
    if (!seletor || !conteudo) return;

    if (receitas.length === 0) {
      seletor.innerHTML = '';
      conteudo.innerHTML = '<div class="card"><p class="muted-text">Nenhuma ficha técnica cadastrada no momento.</p></div>';
      return;
    }

    const receitasNormalizadas = receitas.map((r, idx) => ({
      ...r,
      _chave: String(r.id || r.receitaId || r.nome || `rec_${idx}`),
      _nome: String(r.nome || r.titulo || r.id || `Receita ${idx + 1}`),
      simularLotes: typeof r.simularLotes === 'function' ? r.simularLotes.bind(r) : null,
    }));

    const existeAtual = receitasNormalizadas.some(
      (r) => r._chave === String(this._estadoLocal.receitaFichaSelecionadaId)
    );
    const atualId = existeAtual
      ? String(this._estadoLocal.receitaFichaSelecionadaId)
      : receitasNormalizadas[0]._chave;

    this._estadoLocal.receitaFichaSelecionadaId = atualId;

    seletor.innerHTML = receitasNormalizadas
      .map(
        (r) =>
          `<option value="${this._esc(r._chave)}" ${r._chave === atualId ? 'selected' : ''}>${this._esc(r._nome)}</option>`
      )
      .join('');
    seletor.value = atualId;

    const receita =
      receitasNormalizadas.find((r) => r._chave === atualId) || receitasNormalizadas[0];

    const maxLotesPossiveis = Math.max(0, Number(receita.maxLotesProduziveis ?? 0));
    // Permite deslizar até o máximo de lotes que os insumos em estoque suportam (mínimo visual de 10 ou maxLotesPossiveis)
    const sliderMax = Math.max(10, maxLotesPossiveis > 0 ? Math.min(maxLotesPossiveis, 50) : 10);

    let lotesEscolhidos = Math.max(1, Number(this._estadoLocal.lotesSimulados || 1));
    if (lotesEscolhidos > sliderMax) {
      lotesEscolhidos = sliderMax;
      this._estadoLocal.lotesSimulados = lotesEscolhidos;
    }

    const sim = receita.simularLotes
      ? receita.simularLotes(lotesEscolhidos)
      : {
          lotes: lotesEscolhidos,
          unidadesProduzidas: receita.rendimentoQtd * lotesEscolhidos,
          custoTotal: Number((receita.custoTotal * lotesEscolhidos).toFixed(2)),
          receitaEsperada: Number((receita.receitaEsperada * lotesEscolhidos).toFixed(2)),
          lucroBruto: Number((receita.lucroBruto * lotesEscolhidos).toFixed(2)),
          margem: receita.margemLucro,
          insumos: receita.ingredientesDetalhados || [],
          podeProduzir: maxLotesPossiveis >= lotesEscolhidos,
        };

    const fmtMoeda = (v) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;
    const fmtQtdIngrediente = (qtd, un) => {
      const u = String(un || '').trim();
      const q = Number(Number(qtd || 0).toFixed(2)).toLocaleString('pt-BR');
      return u === 'un' ? `${q} un.` : `${q}${u}`;
    };

    const statusBadgeClass = sim.podeProduzir
      ? 'ft-badge-produzivel'
      : maxLotesPossiveis >= 1
        ? 'ft-badge-alerta'
        : 'ft-badge-indisponivel';
    const statusBadgeTexto = receita.semFichaTecnica
      ? 'Sem ficha técnica'
      : sim.podeProduzir
        ? 'Produzível'
        : maxLotesPossiveis >= 1
          ? `Limite: ${maxLotesPossiveis} lote(s)`
          : 'Estoque insuficiente';

    // Alerta de estoque baixo (ex.: "Manteiga com estoque baixo — pedido de reposição sugerido")
    const itensAlertaSimulacao = (sim.insumos || []).filter(
      (i) => !i.temSaldoSuficiente || i.ficaraAbaixoMinimo || i.estoqueBaixoAlerta
    );
    let textoAlerta = '';
    if (receita.semFichaTecnica) {
      textoAlerta = receita.alertaReposicao;
    } else if (!sim.podeProduzir) {
      const faltam = (sim.insumos || []).filter((i) => !i.temSaldoSuficiente).map((i) => i.nome);
      textoAlerta = `Insumos insuficientes para ${lotesEscolhidos} lote(s): ${faltam.join(', ')} (máximo atual: ${maxLotesPossiveis} lote(s))`;
    } else if (itensAlertaSimulacao.length > 0) {
      const primeiroNome = itensAlertaSimulacao.map((i) => i.nome).join(', ');
      textoAlerta = `${primeiroNome} com estoque baixo — pedido de reposição sugerido`;
    } else if (receita.alertaReposicao) {
      textoAlerta = receita.alertaReposicao;
    }

    const linhasTabelaHtml = (sim.insumos || []).length
      ? (sim.insumos || [])
          .map((ing) => {
            const suficiente = ing.temSaldoSuficiente ?? ing.suficienteParaLote;
            const baixo = ing.estoqueBaixoAlerta || ing.ficaraAbaixoMinimo;
            const qtdExibida = ing.consumoNecessario ?? ing.quantidadeInformada;
            const custoExibido = ing.custoLoteItem ?? ing.custoInsumo;
            const estoqueFmt = formatarQuantidadeUnidade(
              ing.saldoNaUnidadeEstoque ?? ing.saldoEstoque,
              ing.unidadePadrao
            );

            let badgeClasse = 'ft-est-ok';
            let icone = '✓';
            if (!suficiente) {
              badgeClasse = 'ft-est-falta';
              icone = '✕';
            } else if (baixo) {
              badgeClasse = 'ft-est-baixo';
              icone = '!';
            }

            return `
              <tr>
                <td class="ft-col-nome">${this._esc(ing.nome)}</td>
                <td class="ft-col-qtd">${this._esc(fmtQtdIngrediente(qtdExibida, ing.unidadeInformada))}</td>
                <td class="ft-col-custo">${fmtMoeda(custoExibido)}</td>
                <td class="ft-col-estoque">
                  <span class="ft-estoque-pill ${badgeClasse}">${this._esc(estoqueFmt)} ${icone}</span>
                </td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="4" class="muted-text">Nenhum ingrediente cadastrado nesta ficha técnica.</td></tr>`;

    const passosPreparo = String(receita.modoPreparo || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const preparoHtml = passosPreparo.length
      ? `<ol class="ft-preparo-lista">
          ${passosPreparo
            .map(
              (passo, idx) => `
            <li>
              <span class="ft-passo-num">${idx + 1}</span>
              <span>${this._esc(passo.replace(/^\d+[\).\-\s]+/, ''))}</span>
            </li>
          `
            )
            .join('')}
        </ol>`
      : `<div class="ft-preparo-lista"><p class="muted-text">Modo de preparo ainda não informado.</p></div>`;

    const pctSlider =
      sliderMax > 1 ? Math.round(((lotesEscolhidos - 1) / (sliderMax - 1)) * 100) : 100;

    conteudo.innerHTML = `
      <div class="ft-prototipo-wrap">
        <div class="ft-subnav">
          <button type="button" class="ft-tab-pill" data-acao="voltar-receitas">Receitas</button>
          <span class="ft-tab-ativa">Ficha Técnica</span>
          <div class="ft-subnav-spacer"></div>
          <button type="button" class="btn btn-secondary btn-sm" data-acao="editar-receita" data-receita-id="${this._esc(receita._chave)}">Editar Ficha Técnica</button>
          ${receita.semFichaTecnica ? '' : this._botaoExcluirReceita(receita._chave, 'ficha_tecnica')}
        </div>

        <article class="card ft-card-principal">
          <header class="ft-header">
            <div>
              <h2 class="ft-titulo">${this._esc(receita._nome)}</h2>
              <p class="ft-subtitulo">
                Rendimento: ${sim.unidadesProduzidas} ${this._esc(receita.rendimentoUnid)}
                ${lotesEscolhidos > 1 ? ` (${lotesEscolhidos} × ${receita.rendimentoQtd})` : ''}
                · Tempo: ${this._esc(receita.tempoExecucao)}
                ${maxLotesPossiveis > 0 ? ` · Estoque comporta até <strong>${maxLotesPossiveis}</strong> lote(s)` : ''}
              </p>
            </div>
            <span class="ft-status-pill ${statusBadgeClass}">${this._esc(statusBadgeTexto)}</span>
          </header>

          <section class="ft-secao">
            <h3 class="ft-secao-label">INGREDIENTES E IMPACTO NO ESTOQUE</h3>
            <div class="tabela-wrapper">
              <table class="ft-tabela">
                <thead>
                  <tr>
                    <th>INGREDIENTE</th>
                    <th class="ft-th-center">QTD</th>
                    <th class="ft-th-right">CUSTO</th>
                    <th class="ft-th-left">ESTOQUE</th>
                  </tr>
                </thead>
                <tbody>
                  ${linhasTabelaHtml}
                </tbody>
              </table>
            </div>
          </section>

          ${
            textoAlerta
              ? `<div class="ft-alerta-reposicao" role="status">${this._esc(textoAlerta)}</div>`
              : ''
          }

          <section class="ft-secao">
            <h3 class="ft-secao-label">SIMULADOR DE PRODUÇÃO</h3>
            <div class="ft-simulador-barra">
              <label for="slider-simulador-lotes" class="ft-lotes-label">Lotes</label>
              <input
                type="range"
                id="slider-simulador-lotes"
                class="ft-slider"
                min="1"
                max="${sliderMax}"
                step="1"
                value="${lotesEscolhidos}"
                style="--ft-progress:${pctSlider}%;"
                aria-label="Quantidade de lotes para simular produção"
              />
              <strong class="ft-lotes-valor">${lotesEscolhidos}</strong>
            </div>

            <div class="ft-metricas-box">
              <div class="ft-metrica-item">
                <span class="ft-metrica-rotulo">CUSTO TOTAL</span>
                <strong class="ft-metrica-valor">${fmtMoeda(sim.custoTotal)}</strong>
              </div>
              <div class="ft-metrica-item">
                <span class="ft-metrica-rotulo">RECEITA ESPERADA</span>
                <strong class="ft-metrica-valor">${fmtMoeda(sim.receitaEsperada)}</strong>
              </div>
              <div class="ft-metrica-item">
                <span class="ft-metrica-rotulo">LUCRO BRUTO</span>
                <strong class="ft-metrica-valor ft-valor-lucro">${fmtMoeda(sim.lucroBruto)}</strong>
              </div>
              <div class="ft-metrica-item">
                <span class="ft-metrica-rotulo">MARGEM</span>
                <strong class="ft-metrica-valor ft-valor-margem">${sim.margem}%</strong>
              </div>
            </div>
          </section>

          <section class="ft-secao">
            <h3 class="ft-secao-label">MODO DE PREPARO</h3>
            ${preparoHtml}
          </section>

          <footer class="ft-rodape-acoes">
            ${
              this._perm.produzir
                ? `<button
                    type="button"
                    class="ft-btn-iniciar"
                    data-acao="produzir-receita"
                    data-receita-id="${this._esc(receita._chave)}"
                    data-lotes="${lotesEscolhidos}"
                    ${!sim.podeProduzir || receita.semFichaTecnica ? 'disabled' : ''}
                  >
                    Iniciar produção${lotesEscolhidos > 1 ? ` (${lotesEscolhidos} lotes)` : ''}
                  </button>`
                : ''
            }
            <button
              type="button"
              class="ft-btn-pdf"
              data-acao="exportar-pdf-ficha"
              data-receita-id="${this._esc(receita._chave)}"
            >
              Exportar PDF
            </button>
          </footer>
        </article>
      </div>
    `;
  }

  _moeda(v) {
    return `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;
  }

  _arredondarTopo(valor) {
    const v = Math.max(valor, 1e-9);
    const exp = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / exp;
    const bonito = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return bonito * exp;
  }

  _garantirEstilosDashboard() {
    if (this.doc.getElementById('dash-relatorio-style')) return;
    const style = this.doc.createElement('style');
    style.id = 'dash-relatorio-style';
    style.textContent = `
      .dash-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; margin: 16px 0; }
      .dash-card { cursor: pointer; transition: transform .15s ease, box-shadow .15s ease; }
      .dash-card:hover { transform: translateY(-2px); }
      .dash-card h3 { margin: 0 0 2px; font-size: 1rem; }
      .dash-sub { margin: 0 0 10px; font-size: .8rem; opacity: .7; }
      .dash-svg { width: 100%; height: auto; display: block; }
      .dash-svg text { fill: currentColor; opacity: .65; font-size: 10px; }
      .dash-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: .78rem; margin-top: 8px; }
      .dash-dot { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: middle; }
      .dash-bar-row { display: grid; grid-template-columns: minmax(90px, 34%) 1fr auto; gap: 8px; align-items: center; margin: 9px 0; font-size: .85rem; }
      .dash-bar-nome { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .dash-bar-track { background: rgba(128,128,128,.18); border-radius: 999px; height: 12px; overflow: hidden; }
      .dash-bar-fill { height: 100%; border-radius: 999px; }
      .dash-rosca-wrap { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
      .dash-rosca-wrap svg { width: 150px; height: 150px; flex: 0 0 auto; }
      .dash-rosca-legenda { flex: 1 1 140px; font-size: .85rem; }
      .dash-rosca-legenda div { display: flex; justify-content: space-between; gap: 10px; margin: 5px 0; }
      .dash-vazio { grid-column: 1 / -1; cursor: default; transform: none; }
      .dash-modal-backdrop[hidden] { display: none; }
      .dash-modal-backdrop {
        position: fixed; inset: 0; z-index: 1200;
        display: flex; align-items: center; justify-content: center;
        padding: 20px; background: rgba(0, 0, 0, .55);
      }
      .dash-modal-dialog {
        position: relative; width: min(920px, 96vw); max-height: 90vh; overflow: auto;
        background: var(--surface, #fff); color: var(--text, #2b2118);
        border: 1px solid var(--border, #eadfd2); border-radius: 16px;
        padding: 20px 24px 24px; box-shadow: 0 20px 50px rgba(0, 0, 0, .3);
      }
      .dash-modal-fechar {
        position: sticky; top: 0; float: right; z-index: 2;
        border: 1px solid var(--border, #eadfd2); background: var(--surface, #fff);
        color: inherit; border-radius: 999px; width: 34px; height: 34px;
        font-size: 1.1rem; line-height: 1; cursor: pointer;
      }
      .dash-modal-corpo .dash-card { cursor: default; transform: none; box-shadow: none; border: 0; padding: 0; margin: 0; }
      .dash-modal-corpo .dash-svg { max-height: 58vh; }
      .dash-modal-corpo .dash-rosca-wrap svg { width: 230px; height: 230px; }
    `;
    this.doc.head.appendChild(style);
  }

  _habilitarAmpliacaoDashboard(dash) {
    let backdrop = this.doc.getElementById('dash-confeiteira-modal-ampliado');
    if (!backdrop) {
      backdrop = this.doc.createElement('div');
      backdrop.id = 'dash-confeiteira-modal-ampliado';
      backdrop.className = 'dash-modal-backdrop';
      backdrop.hidden = true;
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.innerHTML = `
        <div class="dash-modal-dialog">
          <button type="button" class="dash-modal-fechar" aria-label="Fechar">×</button>
          <div class="dash-modal-corpo"></div>
        </div>
      `;
      this.doc.body.appendChild(backdrop);

      const fechar = () => {
        backdrop.hidden = true;
        backdrop.querySelector('.dash-modal-corpo').innerHTML = '';
      };
      backdrop.querySelector('.dash-modal-fechar').addEventListener('click', fechar);
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) fechar();
      });
    }

    if (dash.dataset.zoomBound === '1') return;
    dash.dataset.zoomBound = '1';

    dash.addEventListener('click', (e) => {
      const card = e.target.closest('.dash-card');
      if (!card || card.classList.contains('dash-vazio')) return;
      const corpo = backdrop.querySelector('.dash-modal-corpo');
      const clone = card.cloneNode(true);
      corpo.innerHTML = '';
      corpo.appendChild(clone);
      backdrop.hidden = false;
    });
  }

  _renderizarDashboardRelatorio(relatorio = {}) {
    const kpis = this.doc.getElementById('kpis-relatorio');
    if (!kpis) return;
    this._garantirEstilosDashboard();

    let dash = this.doc.getElementById('dashboard-relatorio');
    if (!dash) {
      dash = this.doc.createElement('section');
      dash.id = 'dashboard-relatorio';
      dash.className = 'dash-grid';
      kpis.insertAdjacentElement('afterend', dash);
    }

    const historico = Array.isArray(relatorio.historico) ? relatorio.historico : [];
    if (historico.length === 0) {
      dash.innerHTML = `
        <article class="card dash-card dash-vazio">
          <h3>Gráficos de produção</h3>
          <p class="muted-text">Finalize pelo menos um lote para ver os gráficos de custo, receita e margem.</p>
        </article>`;
      return;
    }

    const ultimos = [...historico].reverse().slice(-10);
    const inicio = Math.max(0, historico.length - ultimos.length);
    const porReceita = Object.values(relatorio.producoesPorReceita || {}).filter(
      (r) => r && typeof r === 'object'
    );

    dash.innerHTML = [
      this._graficoCustoReceita(ultimos, inicio),
      this._graficoMargem(ultimos, inicio),
      this._graficoBarrasReceitas(porReceita),
      this._graficoRosca(porReceita),
    ].join('');

    this._habilitarAmpliacaoDashboard(dash);
  }

  _graficoCustoReceita(lotes, inicio) {
    const W = 560, H = 250;
    const m = { t: 14, r: 12, b: 34, l: 56 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const maxBruto = Math.max(
      1,
      ...lotes.flatMap((h) => [Number(h.custoTotal || 0), Number(h.receitaEsperada || 0)])
    );
    const max = this._arredondarTopo(maxBruto);
    const y = (v) => m.t + ih - (v / max) * ih;
    const base = m.t + ih;
    const rotulo = (v) => (max < 10 ? `R$ ${v.toFixed(1)}` : `R$ ${Math.round(v)}`);

    const grade = [0, 0.25, 0.5, 0.75, 1]
      .map((f) => {
        const v = max * f;
        return `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" stroke-opacity=".12" />
                <text x="${m.l - 6}" y="${y(v) + 3}" text-anchor="end">${rotulo(v)}</text>`;
      })
      .join('');

    const groupW = iw / lotes.length;
    const bw = Math.min(24, groupW * 0.34);

    const barras = lotes
      .map((h, i) => {
        const x0 = m.l + groupW * i + groupW / 2;
        const custo = Number(h.custoTotal || 0);
        const receita = Number(h.receitaEsperada || 0);
        const n = inicio + i + 1;
        return `
          <rect x="${x0 - bw - 1}" y="${y(custo)}" width="${bw}" height="${Math.max(0, base - y(custo))}" rx="3" fill="#c2410c"></rect>
          <rect x="${x0 + 1}" y="${y(receita)}" width="${bw}" height="${Math.max(0, base - y(receita))}" rx="3" fill="#15803d"></rect>
          <text x="${x0}" y="${H - 14}" text-anchor="middle">L${n}</text>`;
      })
      .join('');

    return `
      <article class="card dash-card">
        <h3>Custo × Receita estimada por lote</h3>
        <p class="dash-sub">Últimos ${lotes.length} lote(s) finalizados</p>
        <svg class="dash-svg" viewBox="0 0 ${W} ${H}">${grade}${barras}</svg>
        <div class="dash-legend">
          <span><i class="dash-dot" style="background:#c2410c"></i>Custo</span>
          <span><i class="dash-dot" style="background:#15803d"></i>Receita estimada</span>
        </div>
      </article>`;
  }

  _graficoMargem(lotes, inicio) {
    const W = 560, H = 250;
    const m = { t: 14, r: 16, b: 34, l: 44 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const margens = lotes.map((h) => Number(h.margem || 0));
    const yMin = Math.min(0, ...margens);
    const yMax = Math.max(100, ...margens);
    const y = (v) => m.t + ih - ((v - yMin) / (yMax - yMin || 1)) * ih;
    const x = (i) => m.l + (iw * (i + 0.5)) / lotes.length;

    const grade = [0, 0.25, 0.5, 0.75, 1]
      .map((f) => {
        const v = yMin + (yMax - yMin) * f;
        return `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" stroke-opacity=".12" />
                <text x="${m.l - 6}" y="${y(v) + 3}" text-anchor="end">${Math.round(v)}%</text>`;
      })
      .join('');

    const pontos = margens.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    const circulos = lotes
      .map((_, i) => {
        const n = inicio + i + 1;
        return `<circle cx="${x(i)}" cy="${y(margens[i])}" r="4" fill="#2563eb"></circle>
                <text x="${x(i)}" y="${H - 14}" text-anchor="middle">L${n}</text>`;
      })
      .join('');

    return `
      <article class="card dash-card">
        <h3>Margem por lote (%)</h3>
        <p class="dash-sub">Evolução nos últimos ${lotes.length} lote(s)</p>
        <svg class="dash-svg" viewBox="0 0 ${W} ${H}">
          ${grade}
          <polyline points="${pontos}" fill="none" stroke="#2563eb" stroke-width="2.5" />
          ${circulos}
        </svg>
      </article>`;
  }

  _graficoBarrasReceitas(porReceita = []) {
    const lista = porReceita
      .map((r) => ({ nome: r.nome || '-', unidades: Number(r.unidades || 0), unid: r.rendimentoUnid || 'unid.' }))
      .filter((r) => r.unidades > 0)
      .sort((a, b) => b.unidades - a.unidades)
      .slice(0, 8);

    const max = Math.max(1, ...lista.map((r) => r.unidades));
    const linhas = lista.length
      ? lista
          .map(
            (r) => `
          <div class="dash-bar-row">
            <span class="dash-bar-nome">${this._esc(r.nome)}</span>
            <span class="dash-bar-track"><span class="dash-bar-fill" style="display:block;width:${(r.unidades / max) * 100}%;background:#c2410c"></span></span>
            <strong>${r.unidades} ${this._esc(r.unid)}</strong>
          </div>`
          )
          .join('')
      : '<p class="muted-text">Nenhuma receita produzida ainda.</p>';

    return `
      <article class="card dash-card">
        <h3>Unidades produzidas por receita</h3>
        <p class="dash-sub">Total acumulado</p>
        ${linhas}
      </article>`;
  }

  _graficoRosca(porReceita = []) {
    const cores = ['#c2410c', '#15803d', '#2563eb', '#a21caf', '#ca8a04', '#0e7490'];
    const ordenadas = porReceita
      .map((r) => ({ nome: r.nome || '-', lotes: Number(r.vezes || 0) }))
      .filter((r) => r.lotes > 0)
      .sort((a, b) => b.lotes - a.lotes);

    const principais = ordenadas.slice(0, 5);
    const total = principais.reduce((s, r) => s + r.lotes, 0);
    if (total === 0) {
      return `
        <article class="card dash-card dash-vazio">
          <h3>Participação por receita</h3>
          <p class="muted-text">Nenhuma receita produzida ainda.</p>
        </article>`;
    }

    let acumulado = 0;
    const segmentos = principais
      .map((r, i) => {
        const pct = (r.lotes / total) * 100;
        const seg = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${cores[i % cores.length]}" stroke-width="6"
            stroke-dasharray="${pct} ${100 - pct}" stroke-dashoffset="${25 - acumulado}"></circle>`;
        acumulado += pct;
        return seg;
      })
      .join('');

    const legenda = principais
      .map(
        (r, i) => `
        <div>
          <span><i class="dash-dot" style="background:${cores[i % cores.length]}"></i>${this._esc(r.nome)}</span>
          <strong>${r.lotes} (${Math.round((r.lotes / total) * 100)}%)</strong>
        </div>`
      )
      .join('');

    return `
      <article class="card dash-card">
        <h3>Participação por receita</h3>
        <p class="dash-sub">Lotes produzidos por receita</p>
        <div class="dash-rosca-wrap">
          <svg viewBox="0 0 42 42">
            <circle cx="21" cy="21" r="15.9155" fill="none" stroke="currentColor" stroke-opacity=".1" stroke-width="6" />
            ${segmentos}
            <text x="21" y="22" text-anchor="middle" style="font-size:7px;font-weight:700;opacity:1">${total}</text>
            <text x="21" y="27.5" text-anchor="middle" style="font-size:3.2px">lotes</text>
          </svg>
          <div class="dash-rosca-legenda">${legenda}</div>
        </div>
      </article>`;
  }

  _dataHoraHistorico(h = {}) {
    const iso = String(h.dataFinalizacao || '').slice(0, 10);
    const [ano, mes, dia] = iso.split('-');
    const data = ano && mes && dia ? `${dia}/${mes}/${ano}` : '—';
    let hora = h.finalizadaEm || '';
    if (!hora && h.finalizadaEmCompleta) {
      const d = new Date(h.finalizadaEmCompleta);
      if (!Number.isNaN(d.getTime())) {
        hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      }
    }
    return `${data} ${hora || '--:--'}`;
  }

  _renderizarRelatorio(relatorio = {}) {
    const kpis = this.doc.getElementById('kpis-relatorio');
    const listaConsumo = this.doc.getElementById('lista-consumo-insumos');
    const listaReceitas = this.doc.getElementById('lista-receitas-produzidas');
    const tbody = this.doc.getElementById('tbody-historico-producoes');
    const contador = this.doc.getElementById('contador-producoes-hist');

    const fmt = (v) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;
    const historicoKpi = Array.isArray(relatorio.historico) ? relatorio.historico : [];
    const lucroEstimado =
      Number(relatorio.receitaTotalGerada || 0) - Number(relatorio.custoTotalProduzido || 0);
    const margensKpi = historicoKpi.map((h) => Number(h.margem)).filter(Number.isFinite);
    const margemMedia = margensKpi.length
      ? Math.round(margensKpi.reduce((a, b) => a + b, 0) / margensKpi.length)
      : 0;

    if (kpis) {
      kpis.innerHTML = `
        <div class="kpi-card">
          <div class="kpi-label">PRODUÇÕES FINALIZADAS</div>
          <div class="kpi-value">${historicoKpi.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">CUSTO TOTAL PRODUZIDO</div>
          <div class="kpi-value">${fmt(relatorio.custoTotalProduzido)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">RECEITA TOTAL GERADA</div>
          <div class="kpi-value texto-positivo">${fmt(relatorio.receitaTotalGerada)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">LUCRO ESTIMADO</div>
          <div class="kpi-value ${lucroEstimado >= 0 ? 'texto-positivo' : ''}">${fmt(lucroEstimado)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">MARGEM MÉDIA</div>
          <div class="kpi-value">${margemMedia}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">UNIDADES RETORNADAS</div>
          <div class="kpi-value">${Number(relatorio.totalUnidadesRetornadas || 0)}</div>
        </div>
      `;
    }

    this._renderizarDashboardRelatorio(relatorio);

    if (listaConsumo) {
      const entries = Object.entries(relatorio.consumoPorInsumo || {});
      listaConsumo.innerHTML =
        entries.length === 0
          ? '<p class="muted-text">Nenhum insumo ou embalagem consumido até o momento.</p>'
          : entries
              .map(
                ([id, qtd]) => `
              <div class="ranking-item">
                <span>${this._esc(id)}</span>
                <strong>${Number(qtd || 0).toLocaleString('pt-BR')}</strong>
              </div>
            `
              )
              .join('');
    }

    if (listaReceitas) {
      const prodEntries = Object.values(relatorio.producoesPorReceita || {});
      listaReceitas.innerHTML =
        prodEntries.length === 0
          ? '<p class="muted-text">Nenhuma receita processada até o momento.</p>'
          : prodEntries
              .map(
                (item) => `
              <div class="ranking-item">
                <span>${this._esc(item.nome)} (${item.vezes} lote(s))</span>
                <strong>${item.unidades} ${this._esc(item.rendimentoUnid || 'unid.')}</strong>
              </div>
            `
              )
              .join('');
    }

    const historico = Array.isArray(relatorio.historico) ? relatorio.historico : [];
    if (contador) contador.textContent = `${historico.length} finalizadas`;

    if (tbody) {
      tbody.innerHTML =
        historico.length === 0
          ? '<tr><td colspan="8" class="muted-text">Nenhuma produção finalizada registrada.</td></tr>'
          : historico
              .map(
                (h) => `
              <tr>
                <td>${this._esc(this._dataHoraHistorico(h))}</td>
                <td>${this._esc(h.receitaNome || h.pedidoId || '-')}</td>
                <td>${h.lotes || 1}</td>
                <td>${h.unidadesProduzidas || 0}</td>
                <td>${this._esc((h.insumosConsumidos || []).map((i) => `${i.nome}: ${i.quantidadeConsumida}`).join(', ') || '-')}</td>
                <td>${fmt(h.custoTotal)}</td>
                <td>${fmt(h.receitaEsperada)}</td>
                <td>${h.margem || 0}%</td>
              </tr>
            `
              )
              .join('');
    }
  }
}
