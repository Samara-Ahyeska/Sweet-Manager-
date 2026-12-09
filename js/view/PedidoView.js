// js/view/PedidoView.js
export class PedidoView {
  constructor(doc = document) {
    this.doc = doc;
    this.statusConexao = doc.getElementById('status-conexao');
    this.inputBuscaProduto = doc.getElementById('busca-produto');
    this.gradeProdutos = doc.getElementById('grade-produtos');
    this.pedidoNumeroDisplay = doc.getElementById('pedido-numero-display');
    this.resumoQtdPedido = doc.getElementById('resumo-qtd-pedido');
    this.inputNomeCliente = doc.getElementById('nome-cliente');
    this.seletorModalidade = doc.getElementById('seletor-modalidade');
    this.dicaModalidade = doc.getElementById('dica-modalidade');
    this.feedbackBanner = doc.getElementById('feedback-banner');
    this.listaItensAtuais = doc.getElementById('lista-itens-atuais');
    this.inputObservacoes = doc.getElementById('observacoes-pedido');
    this.subtotalPreview = doc.getElementById('subtotal-preview');
    this.btnLimpar = doc.getElementById('btn-limpar');
    this.btnRevisarELancar = doc.getElementById('btn-revisar-lancar');

    this.contadorPedidos = doc.getElementById('contador-pedidos');
    this.filtroId = doc.getElementById('filtro-id');
    this.chipsStatus = doc.getElementById('chips-status');
    this.listaPedidos = doc.getElementById('lista-pedidos');
    this.paginacaoPedidos = doc.getElementById('paginacao-pedidos');
    this.btnPaginaAnterior = doc.getElementById('btn-pagina-anterior');
    this.btnPaginaProxima = doc.getElementById('btn-pagina-proxima');
    this.infoPaginaPedidos = doc.getElementById('info-pagina-pedidos');
    this.rodapeContagem = doc.getElementById('rodape-contagem-pedidos');

    this.modalRevisao = doc.getElementById('modal-revisao');
    this.modalRevisaoConteudo = doc.getElementById('modal-revisao-conteudo');
    this.btnFecharRevisao = doc.getElementById('btn-fechar-revisao');
    this.btnVoltarRevisao = doc.getElementById('btn-voltar-revisao');
    this.btnConfirmarLancamento = doc.getElementById('btn-confirmar-lancamento');

    this.modalCancelamento = doc.getElementById('modal-cancelamento');
    this.modalResumoPedido = doc.getElementById('modal-resumo-pedido');
    this.formCancelamento = doc.getElementById('form-cancelamento');
    this.inputMotivo = doc.getElementById('motivo-cancelamento');
    this.modalErro = doc.getElementById('modal-erro');
    this.btnFecharModal = doc.getElementById('btn-fechar-modal');
    this.btnVoltarModal = doc.getElementById('btn-voltar-modal');
    this.btnConfirmarCancelamento = doc.getElementById('btn-confirmar-cancelamento');

    this.feedbackTimeout = null;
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

  _formatarMoeda(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    });
  }

  _rotuloEncomendaItem(item) {
    const qtdEnc = Number(item.quantidadeEncomenda || 0);
    const qtdEst = Number(item.quantidadeEstoque ?? 0);

    if (qtdEnc > 0 && qtdEst > 0) {
      return `${qtdEst} do estoque + ${qtdEnc} em encomenda`;
    }
    if (item.encomenda || qtdEnc > 0) {
      return 'Encomenda';
    }
    return '';
  }

  atualizarStatusConexao(estado) {
    if (!this.statusConexao) return;
    if (estado === 'online') {
      this.statusConexao.textContent = '● Firestore conectado';
      this.statusConexao.className = 'badge badge-online';
    } else if (estado === 'offline') {
      this.statusConexao.textContent = '● Sem conexão';
      this.statusConexao.className = 'badge badge-offline';
    } else {
      this.statusConexao.textContent = '● Conectando...';
      this.statusConexao.className = 'badge badge-connecting';
    }
  }

  atualizarNumeroPedidoAtual(numero) {
    if (!this.pedidoNumeroDisplay) return;
    this.pedidoNumeroDisplay.textContent = numero ? `nº ${numero}` : 'nº —';
  }

  marcarModalidadeAtiva(modalidade) {
    this.seletorModalidade?.querySelectorAll('.btn-modalidade').forEach((btn) => {
      const ativa = btn.dataset.modalidade === modalidade;
      btn.classList.toggle('active', ativa);
      btn.setAttribute('aria-pressed', String(ativa));
    });

    if (this.dicaModalidade) {
      this.dicaModalidade.textContent =
        modalidade === 'Encomenda'
          ? 'Modo Encomenda ativo: itens disponíveis saem do estoque agora e o excedente/esgotado vai para produção.'
          : 'Pronta entrega: apenas produtos com estoque disponível (abatimento imediato ao aceitar o pedido).';
    }
  }

  renderizarGradeProdutos(produtos, itensAtuais, modalidade = 'Pronta entrega') {
    if (!this.gradeProdutos) return;
    if (!produtos.length) {
      this.gradeProdutos.innerHTML = `
        <p class="empty-itens" style="grid-column: 1 / -1;">
          Nenhum produto encontrado com esse termo.
        </p>
      `;
      return;
    }

    const ehEncomenda = modalidade === 'Encomenda';

    this.gradeProdutos.innerHTML = produtos
      .map((prod) => {
        const itemNoPedido = itensAtuais.find((i) => i.produtoCodigo === prod.codigo);
        const qtdNoPedido = itemNoPedido ? Number(itemNoPedido.quantidade) : 0;
        const estoqueAtual = Math.max(0, Number(prod.estoque || 0));
        const esgotado = estoqueAtual <= 0;
        const estoqueBaixo = !esgotado && estoqueAtual <= 5;
        const podeSelecionar = !esgotado || ehEncomenda;

        let textoEstoque = `▾ ${estoqueAtual} disponíveis`;
        let classeEstoque = 'estoque-ok';

        if (esgotado && ehEncomenda) {
          textoEstoque = '✦ Esgotado · Encomendável';
          classeEstoque = 'estoque-encomenda';
        } else if (esgotado) {
          textoEstoque = '✕ Esgotado';
          classeEstoque = 'estoque-zero';
        } else if (estoqueBaixo) {
          textoEstoque = `▾ Poucas unidades: ${estoqueAtual}`;
          classeEstoque = 'estoque-baixo';
        }

        const badgeQtd =
          qtdNoPedido > 0 ? `<span class="badge-qtd-card">✓ ${qtdNoPedido}</span>` : '';

        const classesCard = [
          'produto-card',
          qtdNoPedido > 0 ? 'selecionado' : '',
          esgotado && !ehEncomenda ? 'esgotado' : '',
          esgotado && ehEncomenda ? 'encomendavel' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return `
          <button
            type="button"
            class="${classesCard}"
            data-codigo="${this._esc(prod.codigo)}"
            title="${this._esc(prod.descricao || prod.nome)}"
            ${!podeSelecionar ? 'disabled' : ''}
          >
            ${badgeQtd}
            <div class="produto-nome">${this._esc(prod.nome)}</div>
            <div class="produto-preco">${this._formatarMoeda(prod.preco)}</div>
            <div class="produto-estoque ${classeEstoque}">${textoEstoque}</div>
          </button>
        `;
      })
      .join('');
  }

  renderizarItensAtuais(itens) {
    const totalUnidades = itens.reduce((acc, item) => acc + Number(item.quantidade), 0);
    if (this.resumoQtdPedido) {
      this.resumoQtdPedido.textContent = `${totalUnidades} ${
        totalUnidades === 1 ? 'unidade' : 'unidades'
      } · ${itens.length} ${itens.length === 1 ? 'produto' : 'produtos'}`;
    }

    if (!this.listaItensAtuais) return;

    if (!itens.length) {
      this.listaItensAtuais.innerHTML = `
        <p class="empty-itens">Nenhum produto adicionado. Clique em um card acima para incluir.</p>
      `;
      if (this.subtotalPreview) this.subtotalPreview.textContent = this._formatarMoeda(0);
      return;
    }

    this.listaItensAtuais.innerHTML = itens
      .map((item, index) => {
        const rotuloEnc = this._rotuloEncomendaItem(item);
        return `
          <div class="item-atual-row">
            <div class="item-atual-nome">
              ${item.quantidade}× ${this._esc(item.produtoNome)}
              ${rotuloEnc ? `<span class="tag-encomenda">${this._esc(rotuloEnc)}</span>` : ''}
            </div>
            <div class="item-controles-dir">
              <button type="button" class="btn-step btn-dec-item" data-index="${index}" aria-label="Diminuir">−</button>
              <span class="qtd-valor">${item.quantidade}</span>
              <button type="button" class="btn-step btn-inc-item" data-index="${index}" aria-label="Aumentar">+</button>
              <span class="item-subtotal">${this._formatarMoeda(item.subtotal)}</span>
              <button type="button" class="btn-x btn-remove-item" data-index="${index}" aria-label="Remover item">✕</button>
            </div>
          </div>
        `;
      })
      .join('');

    const total = itens.reduce((acc, item) => acc + Number(item.subtotal), 0);
    if (this.subtotalPreview) this.subtotalPreview.textContent = this._formatarMoeda(total);
  }

  limparFormularioPedido() {
    if (this.inputNomeCliente) this.inputNomeCliente.value = '';
    if (this.inputObservacoes) this.inputObservacoes.value = '';
    this.renderizarItensAtuais([]);
  }

  exibirFeedback(mensagem, tipo = 'success') {
    if (!this.feedbackBanner) return;
    this.feedbackBanner.textContent = mensagem;
    this.feedbackBanner.className = `feedback ${tipo}`;

    if (this.feedbackTimeout) clearTimeout(this.feedbackTimeout);
    this.feedbackTimeout = setTimeout(() => {
      this.feedbackBanner.classList.add('hidden');
    }, 4500);
  }

  abrirModalRevisao(numeroPedido, nomeCliente, modalidade, itens, contatoCliente = '', observacoes = '') {
    const nomeExibicao = (nomeCliente || '').trim() || 'Cliente Balcão';
    const clienteExibicao = this._esc(
      contatoCliente ? `${nomeExibicao} · ${contatoCliente}` : nomeExibicao
    );
    const total = itens.reduce((acc, item) => acc + Number(item.subtotal), 0);
    const itensHtml = itens
      .map((item) => {
        const rotuloEnc = this._rotuloEncomendaItem(item);
        return `<li><strong>${item.quantidade}×</strong> ${this._esc(item.produtoNome)} ${
          rotuloEnc ? `<em>(${this._esc(rotuloEnc)})</em>` : ''
        } — ${this._formatarMoeda(item.subtotal)}</li>`;
      })
      .join('');

    this.modalRevisaoConteudo.innerHTML = `
      <div><strong>Pedido:</strong> nº ${numeroPedido}</div>
      <div><strong>Cliente:</strong> ${clienteExibicao}</div>
      <div><strong>Modalidade:</strong> ${this._esc(modalidade)}</div>
      ${observacoes ? `<div><strong>Observações:</strong> ${this._esc(observacoes)}</div>` : ''}
      <div><strong>Produtos:</strong></div>
      <ul>${itensHtml}</ul>
      <div style="margin-top:6px;"><strong>Total:</strong> ${this._formatarMoeda(total)}</div>
    `;
    this.modalRevisao.classList.remove('hidden');
  }

  fecharModalRevisao() {
    this.modalRevisao?.classList.add('hidden');
  }

  definirSalvandoPedido(salvando) {
    if (this.btnConfirmarLancamento) {
      this.btnConfirmarLancamento.disabled = salvando;
      this.btnConfirmarLancamento.textContent = salvando ? 'Aceitando pedido...' : 'Aceitar e lançar pedido';
    }
    if (this.btnRevisarELancar) this.btnRevisarELancar.disabled = salvando;
    if (this.btnLimpar) this.btnLimpar.disabled = salvando;
  }

  abrirModalCancelamento(pedido) {
    const itensLi = (pedido.itens || [])
      .map((item) => {
        const rotuloEnc = this._rotuloEncomendaItem(item);
        return `<li>${item.quantidade}× ${this._esc(item.produtoNome || item.nome)}${
          rotuloEnc ? ` (${this._esc(rotuloEnc)})` : ''
        }</li>`;
      })
      .join('');

    this.modalResumoPedido.innerHTML = `
      <div><strong>Pedido:</strong> nº ${pedido.id}</div>
      <div><strong>Cliente:</strong> ${this._esc(pedido.nomeCliente || 'Cliente Balcão')}${
        pedido.clienteTelefone ? ` · ${this._esc(pedido.clienteTelefone)}` : ''
      }</div>
      <div><strong>Modalidade:</strong> ${this._esc(pedido.tipoAtendimento || 'Pronta entrega')}</div>
      <div><strong>Status atual:</strong> ${this._esc(pedido.status)}</div>
      <div><strong>Valor total:</strong> ${this._formatarMoeda(pedido.valorTotal)}</div>
      <div><strong>Itens:</strong></div>
      <ul>${itensLi}</ul>
    `;

    this.inputMotivo.value = '';
    this.modalErro.textContent = '';
    this.modalErro.classList.add('hidden');
    this.modalCancelamento.classList.remove('hidden');
    this.inputMotivo.focus();
  }

  fecharModalCancelamento() {
    this.modalCancelamento?.classList.add('hidden');
    if (this.inputMotivo) this.inputMotivo.value = '';
    if (this.modalErro) {
      this.modalErro.textContent = '';
      this.modalErro.classList.add('hidden');
    }
  }

  exibirErroModal(mensagem) {
    if (!this.modalErro) return;
    this.modalErro.textContent = mensagem;
    this.modalErro.classList.remove('hidden');
  }

  definirProcessandoCancelamento(processando) {
    if (this.btnConfirmarCancelamento) {
      this.btnConfirmarCancelamento.disabled = processando;
      this.btnConfirmarCancelamento.textContent = processando
        ? 'Cancelando e estornando...'
        : 'Confirmar cancelamento';
    }
    if (this.btnVoltarModal) this.btnVoltarModal.disabled = processando;
    if (this.btnFecharModal) this.btnFecharModal.disabled = processando;
  }

  marcarChipAtivo(statusSelecionado) {
    this.chipsStatus?.querySelectorAll('.chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.status === statusSelecionado);
    });
  }

  _classeStatusPill(status) {
    if (status === 'Cancelado') return 'st-cancelado';
    if (status === 'Em Preparo' || status === 'Em produção') return 'st-preparo';
    if (status === 'Pronto' || status === 'Entregue') return 'st-pronto';
    return 'st-recebido';
  }

  _renderizarStepper(status) {
    const statusNorm = status === 'Em Preparo' ? 'Em produção' : status;
    const etapas = ['Recebido', 'Em produção', 'Pronto', 'Entregue'];
    const indiceAtual = etapas.indexOf(statusNorm);

    return `
      <div class="stepper" aria-hidden="true">
        ${etapas
          .map((etapa, idx) => {
            const concluida = statusNorm !== 'Cancelado' && indiceAtual >= idx;
            return `
              <div class="step-node ${concluida ? 'done' : ''}">
                <span class="step-dot"></span>
                <span>${etapa}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  renderizarListaPedidos(pedidosExibidos, meta = {}) {
    const totalEmAndamentoHoje = Number(meta.totalEmAndamentoHoje ?? 0);
    const totalFiltrado = Number(meta.totalFiltrado ?? pedidosExibidos.length);
    const totalHoje = Number(meta.totalHoje ?? pedidosExibidos.length);
    const paginacao = meta.paginacao || {
      visivel: false,
      paginaAtual: 1,
      totalPaginas: 1,
      temAnterior: false,
      temProxima: false,
    };

    if (this.contadorPedidos) {
      this.contadorPedidos.textContent = `${totalEmAndamentoHoje} em andamento`;
    }

    if (this.paginacaoPedidos) {
      this.paginacaoPedidos.classList.toggle('hidden', !paginacao.visivel);
      if (this.infoPaginaPedidos) {
        this.infoPaginaPedidos.textContent = `Página ${paginacao.paginaAtual} de ${paginacao.totalPaginas}`;
      }
      if (this.btnPaginaAnterior) {
        this.btnPaginaAnterior.disabled = !paginacao.temAnterior;
      }
      if (this.btnPaginaProxima) {
        this.btnPaginaProxima.disabled = !paginacao.temProxima;
      }
    }

    if (this.rodapeContagem) {
      this.rodapeContagem.textContent = `Mostrando ${pedidosExibidos.length} de ${totalFiltrado} filtrados · ${totalHoje} pedidos`;
    }

    if (!this.listaPedidos) return;

    if (!pedidosExibidos.length) {
      this.listaPedidos.innerHTML = `
        <div class="empty-state">Nenhum pedido encontrado para essa visualização.</div>
      `;
      return;
    }

    this.listaPedidos.innerHTML = pedidosExibidos
      .map((pedido) => {
        const cancelado = pedido.status === 'Cancelado';
        const entregue = pedido.status === 'Entregue';
        const podeMarcarEntregue = pedido.status === 'Pronto';

        const itensHtml = (pedido.itens || [])
          .map((item) => {
            const rotuloEnc = this._rotuloEncomendaItem(item);
            return `
              <div class="pedido-item-linha">
                <span>${item.quantidade}× ${this._esc(item.produtoNome || item.nome)}${
                  rotuloEnc ? ` (${this._esc(rotuloEnc)})` : ''
                }</span>
                <strong>${this._formatarMoeda(item.subtotal)}</strong>
              </div>
            `;
          })
          .join('');

        const estornoInfo =
          pedido.estoqueEstornado || pedido.insumosEstornado ? ' · Estoque estornado' : '';
        const motivoHtml =
          cancelado && pedido.motivoCancelamento
            ? `<div class="motivo-banner"><strong>Motivo:</strong> ${this._esc(pedido.motivoCancelamento)}</div>`
            : '';

        let botoesAcaoHtml = '';
        if (!cancelado && !entregue) {
          const btnEntregue = podeMarcarEntregue
            ? `<button type="button" class="btn-acao-status" data-id="${pedido.id}" data-status="Entregue">Marcar Entregue</button>`
            : '';

          botoesAcaoHtml = `
            <div class="pedido-acoes-linha">
              ${btnEntregue}
              <button type="button" class="btn-cancelar-pedido" data-id="${pedido.id}">Cancelar pedido</button>
            </div>
          `;
        }

        return `
          <article class="pedido-card ${cancelado ? 'cancelado' : ''}">
            <div class="pedido-card-topo">
              <div>
                <div class="pedido-num-status">
                  <h3>Pedido nº ${pedido.id}</h3>
                  <span class="status-pill ${this._classeStatusPill(pedido.status)}">
                    ${cancelado ? '✕ Cancelado' : `• ${this._esc(pedido.status)}`}
                  </span>
                </div>
                <p class="pedido-submeta">
                  ${this._esc(pedido.nomeCliente || pedido.cliente || 'Cliente Balcão')}${
          pedido.clienteTelefone ? ` (${this._esc(pedido.clienteTelefone)})` : ''
        } · ${this._esc(
          pedido.tipoAtendimento || 'Pronta entrega'
        )} · ${pedido.quantidadeTotalItens ?? 0} unid. · ${this._esc(pedido.criadoEm || pedido.horario || '--:--')}${estornoInfo}
                </p>
              </div>
              <div class="pedido-total-dir">${this._formatarMoeda(pedido.valorTotal)}</div>
            </div>

            <div class="pedido-itens-faixa">${itensHtml}</div>
            ${pedido.observacoes ? `<p class="pedido-submeta"><strong>Obs. preparo:</strong> ${this._esc(pedido.observacoes)}</p>` : ''}

            ${!cancelado ? this._renderizarStepper(pedido.status) : ''}

            ${motivoHtml}

            ${botoesAcaoHtml}
          </article>
        `;
      })
      .join('');
  }
}
