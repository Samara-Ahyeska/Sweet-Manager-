// js/view/EstoqueView.js
import { ROTULOS_PERFIL } from '../model/Perfis.js';

function calcularDiasAteValidade(dataValidade) {
  if (!dataValidade) return null;
  const texto = String(dataValidade).trim();
  const dataAlvo = /^\d{4}-\d{2}-\d{2}$/.test(texto)
    ? new Date(`${texto}T23:59:59`)
    : new Date(texto);

  if (Number.isNaN(dataAlvo.getTime())) return null;

  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const inicioValidade = new Date(
    dataAlvo.getFullYear(),
    dataAlvo.getMonth(),
    dataAlvo.getDate()
  );

  return Math.ceil((inicioValidade - inicioHoje) / (1000 * 60 * 60 * 24));
}

function obterDestaqueItemEstoque(item = {}) {
  const saldoAtual = Number(item.saldoAtual ?? item.estoque ?? item.quantidade ?? 0);
  const limiteMinimo = Number(item.limiteMinimo ?? item.estoqueMinimo ?? 0);
  const semSaldo = saldoAtual <= 0;

  const diasExplicitos =
    typeof item.diasParaVencer === 'number'
      ? item.diasParaVencer
      : calcularDiasAteValidade(item.dataValidade ?? item.validade);

  const venceEmMenosDeSeteDias =
    !semSaldo &&
    (Boolean(item.alertaValidade) ||
      (diasExplicitos !== null && !Number.isNaN(diasExplicitos) && diasExplicitos < 7));

  const criticoBaixo =
    Boolean(item.critico) ||
    item.nivel === 'critico' ||
    saldoAtual <= limiteMinimo;

  if (venceEmMenosDeSeteDias) {
    return {
      cor: 'vermelho',
      classeLinha: 'linha-vencimento-vermelho',
      classeBadge: 'status-critico badge-vencimento-vermelho',
      estiloLinha: 'background-color: rgba(220, 38, 38, 0.08); border-left: 4px solid #dc2626;',
      estiloValidade: 'color: #b91c1c; font-weight: 700;',
    };
  }

  if (criticoBaixo) {
    return {
      cor: 'laranja',
      classeLinha: 'linha-critico-laranja',
      classeBadge: 'status-alerta badge-critico-laranja',
      estiloLinha: 'background-color: rgba(234, 88, 12, 0.08); border-left: 4px solid #ea580c;',
      estiloValidade: '',
    };
  }

  return {
    cor: 'normal',
    classeLinha: item.nivel === 'alerta' ? 'linha-alerta-amarelo' : '',
    classeBadge: item.nivel === 'alerta' ? 'status-alerta' : 'status-ok',
    estiloLinha: '',
    estiloValidade: '',
  };
}

export class EstoqueView {
  constructor(doc = document) {
    this.doc = doc;
    this.handlers = {};
    this._insumos = [];
    this._perm = { podeEditar: false, podeSolicitarExclusao: false };
  }

  definirPermissoes({ podeEditar = false, podeSolicitarExclusao = false } = {}) {
    this._perm = { podeEditar, podeSolicitarExclusao };
    const colForms = this.doc.querySelector('.coluna-formularios-estoque');
    if (colForms && !podeEditar) {
      colForms.style.display = 'none';
      const grid = this.doc.querySelector('.estoque-main-grid');
      if (grid) grid.style.gridTemplateColumns = '1fr';
    }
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

  definirUsuarioAutenticado(usuario) {
    const nomeEl = this.doc.getElementById('usuario-logado-nome');
    const perfilEl = this.doc.getElementById('usuario-logado-perfil');
    if (nomeEl) nomeEl.textContent = usuario?.nome || usuario?.email || 'Equipe';
    if (perfilEl) {
      perfilEl.textContent = ROTULOS_PERFIL[usuario?.perfil] || usuario?.perfil || 'Equipe';
    }
  }

  _atualizarRotuloOperacao(operacao) {
    const lbl = this.doc.getElementById('label-lote-qtd');
    const obsInput = this.doc.getElementById('lote-observacao');
    if (lbl) {
      if (operacao === 'ajuste') {
        lbl.textContent = 'Novo saldo físico total';
      } else if (operacao === 'descarte' || operacao === 'baixa') {
        lbl.textContent = 'Quantidade descartada / baixa';
      } else {
        lbl.textContent = 'Quantidade do lote';
      }
    }
    if (obsInput && operacao === 'descarte' && !obsInput.value.trim()) {
      obsInput.placeholder = 'Ex.: Lote vencido, embalagem violada, avaria';
    }
  }

  bindEventos(handlers = {}) {
    this.handlers = handlers;

    this.doc.getElementById('btn-sair-sistema')?.addEventListener('click', () => {
      this.handlers.onSair?.();
    });

    this.doc.getElementById('form-cadastrar-insumo')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handlers.onCadastrarNovoInsumo?.({
        nome: (this.doc.getElementById('novo-insumo-nome')?.value || '').trim(),
        tipo: this.doc.getElementById('novo-insumo-tipo')?.value || 'materia-prima',
        unidadePadrao: this.doc.getElementById('novo-insumo-unidade')?.value || 'g',
        saldoInicial: Number(this.doc.getElementById('novo-insumo-saldo')?.value || 0),
        custoTotalCompra: Number(this.doc.getElementById('novo-insumo-custo')?.value || 0),
        limiteMinimo: Number(this.doc.getElementById('novo-insumo-minimo')?.value || 0),
        dataValidade: this.doc.getElementById('novo-insumo-validade')?.value || '',
        codigoLote: (this.doc.getElementById('novo-insumo-lote')?.value || '').trim(),
      });
    });

    this.doc.getElementById('lote-operacao')?.addEventListener('change', (e) => {
      this._atualizarRotuloOperacao(e.target.value);
    });

    this.doc.getElementById('lote-insumo-id')?.addEventListener('change', (e) => {
      const insumo = this._insumos.find((i) => String(i.id) === String(e.target.value));
      const selUnidade = this.doc.getElementById('lote-unidade');
      if (insumo && selUnidade && insumo.unidadePadrao) {
        selUnidade.value = insumo.unidadePadrao;
      }
    });

    this.doc.getElementById('form-movimento-lote-rf07')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handlers.onRegistrarLoteRf07?.(this.coletarDadosFormularioLote());
    });

    this.doc.getElementById('form-editar-insumo')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handlers.onEditarInsumo?.({
        insumoId: this.doc.getElementById('edit-insumo-id')?.value || '',
        nome: (this.doc.getElementById('edit-insumo-nome')?.value || '').trim(),
        tipo: this.doc.getElementById('edit-insumo-tipo')?.value || 'materia-prima',
        custoPorUnidadePadrao: this.doc.getElementById('edit-insumo-custo-unit')?.value ?? '',
        limiteMinimo: this.doc.getElementById('edit-insumo-minimo')?.value ?? '',
        dataValidade: this.doc.getElementById('edit-insumo-validade')?.value ?? '',
        codigoLote: (this.doc.getElementById('edit-insumo-lote')?.value || '').trim(),
      });
    });

    this.doc.getElementById('btn-fechar-modal-insumo')?.addEventListener('click', () => {
      this.fecharModalEdicaoInsumo();
    });
    this.doc.getElementById('btn-cancelar-edit-insumo')?.addEventListener('click', () => {
      this.fecharModalEdicaoInsumo();
    });

    this.doc.getElementById('filtro-busca-estoque')?.addEventListener('input', () => {
      this.handlers.onFiltroAlterado?.(this.coletarFiltros());
    });

    this.doc.getElementById('filtro-status-estoque')?.addEventListener('change', () => {
      this.handlers.onFiltroAlterado?.(this.coletarFiltros());
    });

    this.doc.getElementById('tbody-estoque-insumos')?.addEventListener('click', (e) => {
      const btnSolicitarLote = e.target.closest('[data-solicitar-excluir-lote]');
      if (btnSolicitarLote) {
        this.handlers.onSolicitarExclusao?.({
          tipo: 'lote',
          insumoId: btnSolicitarLote.getAttribute('data-solicitar-excluir-lote'),
        });
        return;
      }

      const btnSolicitarInsumo = e.target.closest('[data-solicitar-excluir-insumo]');
      if (btnSolicitarInsumo) {
        this.handlers.onSolicitarExclusao?.({
          tipo: 'insumo',
          insumoId: btnSolicitarInsumo.getAttribute('data-solicitar-excluir-insumo'),
        });
        return;
      }

      const btnEditar = e.target.closest('[data-editar-insumo]');
      if (btnEditar) {
        this.abrirModalEdicaoInsumo(btnEditar.getAttribute('data-editar-insumo'));
        return;
      }

      const btnDescartar = e.target.closest('[data-descartar-insumo]');
      if (btnDescartar) {
        this.prepararDescarteInsumo(btnDescartar.getAttribute('data-descartar-insumo'));
        return;
      }

      const btnSel = e.target.closest('[data-selecionar-insumo]');
      if (btnSel) {
        this.selecionarInsumoNoFormulario(btnSel.getAttribute('data-selecionar-insumo'));
      }
    });

    this.doc.getElementById('lista-alertas-rf09')?.addEventListener('click', (e) => {
      const btnDescartar = e.target.closest('[data-descartar-insumo]');
      if (btnDescartar && this._perm.podeEditar) {
        this.prepararDescarteInsumo(btnDescartar.getAttribute('data-descartar-insumo'));
      }
    });
  }

  abrirModalEdicaoInsumo(insumoId) {
    const item = this._insumos.find((i) => String(i.id) === String(insumoId));
    const modal = this.doc.getElementById('modal-editar-insumo');
    if (!item || !modal) return;

    const set = (id, val) => {
      const el = this.doc.getElementById(id);
      if (el) el.value = val ?? '';
    };
    set('edit-insumo-id', item.id);
    set('edit-insumo-nome', item.nome);
    set('edit-insumo-tipo', item.tipo || 'materia-prima');
    set('edit-insumo-custo-unit', item.custoPorUnidadePadrao ?? '');
    set('edit-insumo-minimo', item.limiteMinimo ?? '');
    set('edit-insumo-validade', (item.dataValidade || '').slice(0, 10));
    set('edit-insumo-lote', item.codigoLote || '');
    modal.classList.remove('hidden');
  }

  fecharModalEdicaoInsumo() {
    this.doc.getElementById('modal-editar-insumo')?.classList.add('hidden');
  }

  popularSelectInsumos(insumos = []) {
    this._insumos = insumos;
    const sel = this.doc.getElementById('lote-insumo-id');
    if (!sel) return;

    const valorAtual = sel.value;
    if (!insumos.length) {
      sel.innerHTML = '<option value="">Nenhum insumo cadastrado</option>';
      return;
    }

    sel.innerHTML = insumos
      .map((item) => {
        const saldo = Number(item.saldoAtual ?? item.estoque ?? 0);
        const un = item.unidadePadrao || 'un';
        const selected = String(item.id) === String(valorAtual) ? 'selected' : '';
        return `<option value="${this._esc(item.id)}" ${selected}>${this._esc(item.nome)} (Atual: ${saldo} ${this._esc(un)})</option>`;
      })
      .join('');
  }

  selecionarInsumoNoFormulario(insumoId, operacao = '') {
    const sel = this.doc.getElementById('lote-insumo-id');
    const selOp = this.doc.getElementById('lote-operacao');
    const qtdInput = this.doc.getElementById('lote-quantidade');
    const selUnidade = this.doc.getElementById('lote-unidade');
    const item = this._insumos.find((i) => String(i.id) === String(insumoId));

    if (sel) sel.value = String(insumoId);
    if (operacao && selOp) {
      selOp.value = operacao;
      this._atualizarRotuloOperacao(operacao);
    }
    if (item && selUnidade && item.unidadePadrao) {
      selUnidade.value = item.unidadePadrao;
    }
    qtdInput?.focus();
    qtdInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  prepararDescarteInsumo(insumoId) {
    this.selecionarInsumoNoFormulario(insumoId, 'descarte');
    const obsInput = this.doc.getElementById('lote-observacao');
    const item = this._insumos.find((i) => String(i.id) === String(insumoId));
    const dias = calcularDiasAteValidade(item?.dataValidade);
    if (obsInput && !obsInput.value.trim()) {
      obsInput.value =
        dias !== null && dias < 0 ? 'Descarte por lote vencido' : 'Descarte / avaria';
    }
  }

  coletarDadosFormularioLote() {
    return {
      operacao: this.doc.getElementById('lote-operacao')?.value || 'entrada',
      insumoId: this.doc.getElementById('lote-insumo-id')?.value || '',
      quantidade: Number(this.doc.getElementById('lote-quantidade')?.value || 0),
      unidade: this.doc.getElementById('lote-unidade')?.value || 'g',
      custoTotalCompra: this.doc.getElementById('lote-custo')?.value ?? '',
      dataValidade: this.doc.getElementById('lote-validade')?.value || '',
      limiteMinimo: this.doc.getElementById('lote-minimo')?.value ?? '',
      codigoLote: (this.doc.getElementById('lote-codigo')?.value || '').trim(),
      observacao: (this.doc.getElementById('lote-observacao')?.value || '').trim(),
    };
  }

  limparFormularioLote() {
    const form = this.doc.getElementById('form-movimento-lote-rf07');
    form?.reset();
    this._atualizarRotuloOperacao('entrada');
  }

  limparFormularioNovoInsumo() {
    this.doc.getElementById('form-cadastrar-insumo')?.reset();
  }

  coletarFiltros() {
    return {
      busca: (this.doc.getElementById('filtro-busca-estoque')?.value || '')
        .trim()
        .toLowerCase(),
      status: this.doc.getElementById('filtro-status-estoque')?.value || 'todos',
    };
  }

  renderizarKpis({ total = 0, criticos = 0, validade = 0, vencidos = 0, regulares = 0 } = {}) {
    const set = (id, val) => {
      const el = this.doc.getElementById(id);
      if (el) el.textContent = String(val);
    };
    set('kpi-total-itens', total);
    set('kpi-estoque-critico', criticos);
    set('kpi-alerta-validade', validade);
    set('kpi-itens-vencidos', vencidos);
    set('kpi-itens-ok', regulares);
  }

  renderizarAlertasRf09(alertas = []) {
    const container = this.doc.getElementById('lista-alertas-rf09');
    const contador = this.doc.getElementById('contador-alertas-rf09');
    if (contador) contador.textContent = `${alertas.length} alerta(s)`;
    if (!container) return;

    if (!alertas.length) {
      container.innerHTML =
        '<p class="muted-text">Nenhum insumo em estoque crítico ou próximo do vencimento.</p>';
      return;
    }

    container.innerHTML = alertas
      .map((al) => {
        const ehVencimento =
          al.tipo === 'validade' ||
          String(al.rotulo || '').toLowerCase().includes('venc');
        const classeSev = ehVencimento
          ? 'severidade-critico alerta-vencimento-vermelho'
          : 'severidade-alerta alerta-critico-laranja';
        const classeBadge = ehVencimento
          ? 'status-critico badge-vencimento-vermelho'
          : 'status-alerta badge-critico-laranja';
        const estiloCard = ehVencimento
          ? 'border-left: 4px solid #dc2626; background-color: rgba(220, 38, 38, 0.08);'
          : 'border-left: 4px solid #ea580c; background-color: rgba(234, 88, 12, 0.08);';

        const acaoDescarteHtml =
          ehVencimento && al.id && this._perm.podeEditar
            ? `<button type="button" class="btn btn-secondary btn-xs" data-descartar-insumo="${this._esc(al.id)}">Descartar</button>`
            : '';

        return `
          <article class="alerta-card ${classeSev}" style="${estiloCard}">
            <div>
              <h3>${this._esc(al.nome)}</h3>
              <p>${this._esc(al.detalhe)}</p>
            </div>
            <div class="alerta-acoes-dir">
              <span class="status-badge ${classeBadge}">${this._esc(al.rotulo)}</span>
              ${acaoDescarteHtml}
            </div>
          </article>
        `;
      })
      .join('');
  }

  renderizarTabelaInsumos(linhas = []) {
    const tbody = this.doc.getElementById('tbody-estoque-insumos');
    if (!tbody) return;

    if (!linhas.length) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="muted-text">Nenhum insumo encontrado para o filtro selecionado.</td></tr>';
      return;
    }

    tbody.innerHTML = linhas
      .map((item) => {
        const destaque = obterDestaqueItemEstoque(item);
        const temSaldo = Number(item.saldoAtual ?? 0) > 0;
        const loteInfo = item.codigoLote
          ? `<br><small class="muted-text">Lote: ${this._esc(item.codigoLote)}</small>`
          : '';

        let acoesHtml = '<span class="muted-text">Somente consulta</span>';
        if (this._perm.podeEditar) {
          acoesHtml = `
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" class="btn btn-secondary btn-xs" data-selecionar-insumo="${this._esc(item.id)}">Lançar lote</button>
              <button type="button" class="btn btn-secondary btn-xs" data-editar-insumo="${this._esc(item.id)}">Editar</button>
              ${
                this._perm.podeSolicitarExclusao && temSaldo
                  ? `<button type="button" class="btn btn-secondary btn-xs" style="color:#b45309;border-color:#f59e0b;" data-solicitar-excluir-lote="${this._esc(item.id)}">Solicitar excl. lote</button>`
                  : ''
              }
              ${
                this._perm.podeSolicitarExclusao
                  ? `<button type="button" class="btn btn-secondary btn-xs" style="color:#b91c1c;border-color:#fca5a5;" data-solicitar-excluir-insumo="${this._esc(item.id)}">Solicitar excl. insumo</button>`
                  : ''
              }
            </div>
          `;
        }

        return `
          <tr class="${destaque.classeLinha}" style="${destaque.estiloLinha}">
            <td>
              <strong>${this._esc(item.nome)}</strong>
              <small class="muted-text" style="display:block;">${item.tipo === 'embalagem' ? 'Embalagem' : 'Matéria-prima'}</small>
              ${loteInfo}
            </td>
            <td>${this._esc(item.saldoFormatado)}</td>
            <td>${this._esc(item.minimoFormatado)}</td>
            <td style="${destaque.estiloValidade}">${this._esc(item.validadeFormatada)}</td>
            <td><span class="status-badge ${destaque.classeBadge}">${this._esc(item.rotuloSituacao)}</span></td>
            <td>${acoesHtml}</td>
          </tr>
        `;
      })
      .join('');
  }

  renderizarHistoricoMovimentacoes(movimentos = []) {
    const tbody = this.doc.getElementById('tbody-historico-movimentacoes');
    if (!tbody) return;

    if (!movimentos.length) {
      tbody.innerHTML =
        '<tr><td colspan="8" class="muted-text">Nenhuma movimentação registrada ainda.</td></tr>';
      return;
    }

    const rotulosOp = {
      entrada: 'Entrada de Lote (+)',
      ajuste: 'Ajuste Manual (=)',
      descarte: 'Descarte / Avaria (-)',
      baixa: 'Baixa de Estoque (-)',
      saida: 'Saída de Estoque (-)',
      saida_pedido_aceito: 'Saída Pedido Aceito (-)',
      baixa_producao: 'Baixa Produção (-)',
      entrada_producao: 'Entrada Produção (+)',
      entrada_estorno_producao: 'Retorno Produção Cancelada (+)',
      entrada_estorno_pedido: 'Retorno Pedido Cancelado (+)',
      entrada_estorno_cancelamento: 'Retorno Insumos Cancelamento (+)',
      estorno_cancelamento: 'Estorno Cancelamento (+)',
    };

    tbody.innerHTML = movimentos
      .map(
        (m) => `
          <tr>
            <td>${this._esc(m.dataHora || '-')}</td>
            <td>${this._esc(rotulosOp[m.operacao] || m.operacao || '-')}</td>
            <td><strong>${this._esc(m.insumoNome || m.produtoNome || '-')}</strong></td>
            <td>${this._esc(m.movimentoFormatado || '-')}</td>
            <td>${this._esc(m.saldoFinalFormatado || '-')}</td>
            <td>${this._esc(m.validade || '-')}</td>
            <td>${this._esc(m.observacao || '-')}</td>
            <td>${this._esc(m.responsavel || 'Equipe')}</td>
          </tr>
        `
      )
      .join('');
  }

  mostrarToast(mensagem, tipo = 'info') {
    const container = this.doc.getElementById('toast-container');
    if (!container) return;

    const toast = this.doc.createElement('div');
    toast.className = `toast toast-${tipo}`;
    toast.textContent = mensagem;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 4000);
  }
}
