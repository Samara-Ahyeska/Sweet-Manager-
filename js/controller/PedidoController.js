// js/controller/PedidoController.js
import {
  CATALOGO_CONFEITARIA,
  PedidoFactory,
  normalizarCatalogoEstoque,
} from '../model/PedidoFactory.js';
import { PedidoService } from '../service/PedidoService.js';
import { ClienteSeletorView } from '../view/ClienteSeletorView.js';

const LIMITE_CARDS_EM_ANDAMENTO = 4;

function normalizarTextoBusca(texto) {
  return String(texto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizarCodigoProduto(texto) {
  return normalizarTextoBusca(texto)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function mapearCategoriaCatalogo(categoria) {
  const cat = String(categoria || '').trim();
  const chave = normalizarTextoBusca(cat);
  if (chave === 'bolos' || chave === 'bolo') return 'Bolo';
  if (chave === 'tortas' || chave === 'torta') return 'Torta';
  if (chave === 'doces' || chave === 'doce') return 'Doce';
  if (chave === 'paes' || chave === 'pao') return 'Pão';
  return cat || 'Doce';
}

function mesclarFichasNoCatalogo(catalogoAtual = [], fichasTecnicas = []) {
  const mapa = new Map();

  for (const item of catalogoAtual) {
    const cod = String(item.codigo || normalizarCodigoProduto(item.nome || item.id));
    if (!cod) continue;
    mapa.set(cod, { ...item, codigo: cod });
  }

  for (const ficha of fichasTecnicas || []) {
    if (!ficha || typeof ficha !== 'object') continue;
    const nome = String(ficha.nome || '').trim();
    const codigo = String(
      ficha.codigo || ficha.id || ficha.receitaId || normalizarCodigoProduto(nome)
    ).trim();
    if (!codigo || !nome) continue;

    const existente = mapa.get(codigo);
    const precoRaw = Number(
      ficha.precoUnitario ?? ficha.preco ?? existente?.preco ?? 0
    );
    const preco = Number.isFinite(precoRaw) && precoRaw > 0 ? precoRaw : 7.0;

    mapa.set(codigo, {
      id: existente?.id ?? codigo,
      codigo,
      nome,
      descricao:
        String(ficha.descricao || ficha.modoPreparo || existente?.descricao || '').trim(),
      preco,
      preco_unidade: preco,
      custoProducao: Number(
        ficha.custoUnitario ?? ficha.custoProducao ?? existente?.custoProducao ?? 0
      ),
      validade: ficha.validade || existente?.validade || null,
      categoria: mapearCategoriaCatalogo(ficha.categoria || existente?.categoria),
      estoque: Number(existente?.estoque ?? 0),
    });
  }

  return Array.from(mapa.values());
}

export class PedidoController {
  constructor(view, store = {}) {
    this.view = view;
    this.store = store;
    this.catalogoBase = CATALOGO_CONFEITARIA.map((item) => ({ ...item }));
    this.fichasTecnicas = Array.isArray(store.fichasTecnicas)
      ? [...store.fichasTecnicas]
      : [];
    this.registrosEstoque = [];
    this.catalogo = mesclarFichasNoCatalogo(this.catalogoBase, this.fichasTecnicas);
    this.termoBuscaProduto = '';
    this.modalidadeAtual = 'Pronta entrega';
    this.pedidos = [];
    this.proximoNumeroBanco = 1;
    this.itensPedidoAtual = [];
    this.statusFiltro = 'TODOS';
    this.paginaAtual = 1;
    this.pedidoEmCancelamento = null;
    this.unsubscribePedidos = null;
    this.unsubscribeContador = null;
    this.unsubscribeEstoque = null;
    this.unsubscribeFichas = null;
    this.unsubscribeClientes = null;
    this.clientes = [];
    this.clienteSelecionado = null;
    this.seletorCliente = null;
    this.modoClienteSimples = false;
    this.configurarEventos();
  }

  _reconstruirCatalogo() {
    const baseComFichas = mesclarFichasNoCatalogo(
      this.catalogoBase,
      this.fichasTecnicas
    );
    this.catalogo = normalizarCatalogoEstoque(this.registrosEstoque, baseComFichas);
    this.view.renderizarGradeProdutos(
      this._produtosFiltrados(),
      this.itensPedidoAtual,
      this.modalidadeAtual
    );
  }

  _iniciarSeletorCliente() {
    if (this.seletorCliente || this.modoClienteSimples) return;

    const temRepositorio =
      typeof this.store.observarClientes === 'function' &&
      typeof this.store.cadastrarCliente === 'function';
    if (!temRepositorio) {
      this._ativarCampoClienteSimples();
      return;
    }

    try {
      this.seletorCliente = new ClienteSeletorView({
        doc: document,
        onSelecionar: (cliente) => {
          this.clienteSelecionado = cliente || null;
        },
        onCadastrar: (dados) => this.store.cadastrarCliente(dados),
        onMensagem: (mensagem, tipo) => this.view.exibirFeedback(mensagem, tipo),
      });
      this.seletorCliente.definirClientes(this.clientes);
    } catch (erro) {
      console.error('Seletor de cliente indisponível, usando campo de nome simples:', erro);
      this._ativarCampoClienteSimples();
    }
  }

  _ativarCampoClienteSimples() {
    this.modoClienteSimples = true;
    const input = this.view.inputNomeCliente;
    if (input) {
      input.type = 'text';
      input.placeholder = 'Nome do cliente';
      input.style.display = '';
    }
    document.getElementById('cliente-seletor')?.classList.add('hidden');
  }

  _dadosClienteParaPedido() {
    if (this.modoClienteSimples) {
      const nome = String(this.view.inputNomeCliente?.value || '').trim();
      return {
        nomeCliente: nome,
        clienteId: nome ? 'balcao' : null,
        clienteTelefone: '',
        clienteEmail: '',
      };
    }
    const c = this.clienteSelecionado || {};
    return {
      nomeCliente: c.nome || '',
      clienteId: c.id || null,
      clienteTelefone: c.telefone || '',
      clienteEmail: c.email || '',
    };
  }

  _exigirCliente() {
    if (this.modoClienteSimples) {
      if (this._dadosClienteParaPedido().nomeCliente) return true;
      this.view.exibirFeedback('Informe o nome do cliente para lançar o pedido.', 'error');
      this.view.inputNomeCliente?.focus();
      return false;
    }

    if (this.clienteSelecionado && this.clienteSelecionado.nome) return true;
    this.view.exibirFeedback(
      'Selecione ou cadastre um cliente para lançar o pedido.',
      'error'
    );
    this.seletorCliente?.focar();
    return false;
  }

  _resetarCliente() {
    this.clienteSelecionado = null;
    this.seletorCliente?.limpar();
  }

  inicializar() {
    this.view.atualizarStatusConexao('connecting');
    this.view.marcarModalidadeAtiva(this.modalidadeAtual);
    this.view.renderizarGradeProdutos(
      this._produtosFiltrados(),
      this.itensPedidoAtual,
      this.modalidadeAtual
    );
    this.view.renderizarItensAtuais(this.itensPedidoAtual);
    this._iniciarSeletorCliente();

    if (this.unsubscribePedidos) this.unsubscribePedidos();
    if (this.unsubscribeContador) this.unsubscribeContador();
    if (this.unsubscribeEstoque) this.unsubscribeEstoque();
    if (this.unsubscribeFichas) this.unsubscribeFichas();
    if (this.unsubscribeClientes) this.unsubscribeClientes();

    const escutarEstoque =
      typeof this.store.escutarProdutosEmEstoque === 'function'
        ? this.store.escutarProdutosEmEstoque
        : PedidoService.escutarProdutosEmEstoque;

    const escutarContador =
      typeof this.store.escutarProximoNumeroPedido === 'function'
        ? this.store.escutarProximoNumeroPedido
        : PedidoService.escutarProximoNumeroPedido;

    const escutarPedidos =
      typeof this.store.escutarPedidosEmTempoReal === 'function'
        ? this.store.escutarPedidosEmTempoReal
        : PedidoService.escutarPedidosEmTempoReal;

    if (typeof this.store.observarFichasTecnicas === 'function') {
      const unsubFichas = this.store.observarFichasTecnicas(
        (listaFichas) => {
          if (Array.isArray(listaFichas)) {
            this.fichasTecnicas = listaFichas;
            this._reconstruirCatalogo();
          }
        },
        (erro) => console.warn('Erro ao observar fichas técnicas nos pedidos:', erro)
      );
      if (typeof unsubFichas === 'function') this.unsubscribeFichas = unsubFichas;
    }

    if (typeof this.store.observarClientes === 'function') {
      const unsubClientes = this.store.observarClientes(
        (listaClientes) => {
          this.clientes = Array.isArray(listaClientes) ? listaClientes : [];
          this.seletorCliente?.definirClientes(this.clientes);
        },
        (erro) => {
          console.error('Erro ao observar clientes:', erro);
          this.view.exibirFeedback('Não foi possível carregar os clientes cadastrados.', 'error');
        }
      );
      if (typeof unsubClientes === 'function') this.unsubscribeClientes = unsubClientes;
    }

    this.unsubscribeEstoque = escutarEstoque(
      (registrosEstoque) => {
        this.registrosEstoque = Array.isArray(registrosEstoque) ? registrosEstoque : [];
        this._reconstruirCatalogo();
      },
      (erro) => console.error('Erro ao escutar estoque:', erro)
    );

    this.unsubscribeContador = escutarContador(
      (proximoNumero) => {
        const maiorIdLista = this.pedidos.reduce(
          (max, p) => Math.max(max, Number(p.id) || 0),
          0
        );
        this.proximoNumeroBanco = Math.max(proximoNumero, maiorIdLista + 1);
        this.view.atualizarNumeroPedidoAtual(this.proximoNumeroBanco);
      },
      (erro) => console.error('Erro ao escutar contador:', erro)
    );

    this.unsubscribePedidos = escutarPedidos(
      (pedidosAtualizados) => {
        this.pedidos = pedidosAtualizados;
        const maiorIdLista = pedidosAtualizados.reduce(
          (max, p) => Math.max(max, Number(p.id) || 0),
          0
        );
        if (maiorIdLista + 1 > this.proximoNumeroBanco) {
          this.proximoNumeroBanco = maiorIdLista + 1;
        }
        this.view.atualizarNumeroPedidoAtual(this.proximoNumeroBanco);
        this.aplicarFiltrosPedidos();
        this.view.atualizarStatusConexao('online');
      },
      (erro) => {
        console.error('Erro no Firestore:', erro);
        this.view.atualizarStatusConexao('offline');
        this.view.exibirFeedback(
          'Falha na conexão com o Firestore. Confira firebaseConfig.js.',
          'error'
        );
      }
    );
  }

  _produtosFiltrados() {
    const termo = normalizarTextoBusca(this.termoBuscaProduto);
    if (!termo) return this.catalogo;
    return this.catalogo.filter(
      (p) =>
        normalizarTextoBusca(p.nome).includes(termo) ||
        normalizarTextoBusca(p.categoria).includes(termo) ||
        normalizarTextoBusca(p.descricao).includes(termo)
    );
  }

  aplicarFiltrosPedidos() {
    const todosPedidos = this.pedidos;
    const emAndamento = todosPedidos.filter(
      (p) => p.status !== 'Entregue' && p.status !== 'Cancelado'
    );

    const idBusca = this.view.filtroId ? this.view.filtroId.value.trim() : '';
    const buscandoPorId = Boolean(idBusca);

    let baseFiltrada = [];
    if (buscandoPorId) {
      baseFiltrada = todosPedidos.filter((p) => String(p.id) === idBusca);
    } else if (this.statusFiltro === 'TODOS') {
      baseFiltrada = emAndamento;
    } else {
      baseFiltrada = todosPedidos.filter((p) => p.status === this.statusFiltro);
    }

    const usarPaginacao =
      this.statusFiltro === 'TODOS' &&
      !buscandoPorId &&
      baseFiltrada.length > LIMITE_CARDS_EM_ANDAMENTO;

    let paginacaoInfo = null;
    let itensExibidos = baseFiltrada;

    if (usarPaginacao) {
      const totalPaginas = Math.ceil(baseFiltrada.length / LIMITE_CARDS_EM_ANDAMENTO);
      if (this.paginaAtual > totalPaginas) this.paginaAtual = totalPaginas;
      if (this.paginaAtual < 1) this.paginaAtual = 1;

      const inicio = (this.paginaAtual - 1) * LIMITE_CARDS_EM_ANDAMENTO;
      const fim = inicio + LIMITE_CARDS_EM_ANDAMENTO;
      itensExibidos = baseFiltrada.slice(inicio, fim);

      paginacaoInfo = {
        visivel: true,
        paginaAtual: this.paginaAtual,
        totalPaginas,
        temAnterior: this.paginaAtual > 1,
        temProxima: this.paginaAtual < totalPaginas,
      };
    } else {
      this.paginaAtual = 1;
      paginacaoInfo = {
        visivel: false,
        paginaAtual: 1,
        totalPaginas: 1,
        temAnterior: false,
        temProxima: false,
      };
    }

    this.view.renderizarListaPedidos(itensExibidos, {
      totalEmAndamentoHoje: emAndamento.length,
      totalFiltrado: baseFiltrada.length,
      totalHoje: todosPedidos.length,
      paginacao: paginacaoInfo,
    });
  }

  configurarEventos() {
    this.view.seletorModalidade?.addEventListener('click', (event) => {
      const btn = event.target.closest('.btn-modalidade');
      if (!btn) return;
      this.modalidadeAtual = btn.dataset.modalidade;
      this.view.marcarModalidadeAtiva(this.modalidadeAtual);

      // Reavalia itens atuais para a nova modalidade
      const ehEncomenda = this.modalidadeAtual === 'Encomenda';
      this.itensPedidoAtual = this.itensPedidoAtual
        .map((item) => {
          const prod = this.catalogo.find((p) => p.codigo === item.produtoCodigo);
          const estoqueAtual = Math.max(0, Number(prod?.estoque ?? 0));
          if (!ehEncomenda && estoqueAtual <= 0) return null;
          const qtdAjustada = !ehEncomenda ? Math.min(item.quantidade, estoqueAtual) : item.quantidade;
          if (qtdAjustada <= 0) return null;
          return PedidoFactory.criarItemPedido({
            ...item,
            quantidade: qtdAjustada,
            estoqueDisponivel: estoqueAtual,
            permitirExcedenteEncomenda: ehEncomenda,
            encomenda: estoqueAtual <= 0 || (ehEncomenda && qtdAjustada > estoqueAtual),
          });
        })
        .filter(Boolean);

      this.view.renderizarItensAtuais(this.itensPedidoAtual);
      this.view.renderizarGradeProdutos(
        this._produtosFiltrados(),
        this.itensPedidoAtual,
        this.modalidadeAtual
      );
    });

    this.view.inputBuscaProduto?.addEventListener('input', (event) => {
      this.termoBuscaProduto = event.target.value;
      this.view.renderizarGradeProdutos(
        this._produtosFiltrados(),
        this.itensPedidoAtual,
        this.modalidadeAtual
      );
    });

    this.view.gradeProdutos?.addEventListener('click', (event) => {
      const card = event.target.closest('.produto-card');
      if (!card || card.disabled) return;

      const produto = this.catalogo.find((p) => p.codigo === card.dataset.codigo);
      if (!produto) return;

      const estoqueAtual = Math.max(0, Number(produto.estoque || 0));
      const esgotado = estoqueAtual <= 0;
      const ehEncomenda = this.modalidadeAtual === 'Encomenda';

      if (esgotado && !ehEncomenda) {
        this.view.exibirFeedback(
          `${produto.nome} está esgotado. Mude a modalidade para "Encomenda" para selecionar.`,
          'error'
        );
        return;
      }

      try {
        const existenteIdx = this.itensPedidoAtual.findIndex(
          (i) => i.produtoCodigo === produto.codigo
        );

        if (existenteIdx !== -1) {
          const atual = this.itensPedidoAtual[existenteIdx];
          const novaQtd = atual.quantidade + 1;

          if (!ehEncomenda && novaQtd > estoqueAtual) {
            this.view.exibirFeedback(
              `Estoque máximo disponível para ${produto.nome}: ${estoqueAtual} unid. Mude para "Encomenda" para pedir mais.`,
              'error'
            );
            return;
          }

          this.itensPedidoAtual[existenteIdx] = PedidoFactory.criarItemPedido({
            produtoCodigo: produto.codigo,
            produtoNome: produto.nome,
            descricao: produto.descricao || '',
            categoria: produto.categoria,
            precoUnitario: produto.preco,
            custoProducao: produto.custoProducao || 0,
            validade: produto.validade || null,
            quantidade: novaQtd,
            estoqueDisponivel: estoqueAtual,
            permitirExcedenteEncomenda: ehEncomenda,
            encomenda: esgotado || (ehEncomenda && novaQtd > estoqueAtual),
          });
        } else {
          this.itensPedidoAtual.push(
            PedidoFactory.criarItemPedido({
              produtoCodigo: produto.codigo,
              produtoNome: produto.nome,
              descricao: produto.descricao || '',
              categoria: produto.categoria,
              precoUnitario: produto.preco,
              custoProducao: produto.custoProducao || 0,
              validade: produto.validade || null,
              quantidade: 1,
              estoqueDisponivel: estoqueAtual,
              permitirExcedenteEncomenda: ehEncomenda,
              encomenda: esgotado,
            })
          );
        }

        this.view.renderizarItensAtuais(this.itensPedidoAtual);
        this.view.renderizarGradeProdutos(
          this._produtosFiltrados(),
          this.itensPedidoAtual,
          this.modalidadeAtual
        );
      } catch (erro) {
        this.view.exibirFeedback(erro.message, 'error');
      }
    });

    this.view.listaItensAtuais?.addEventListener('click', (event) => {
      const btn = event.target.closest('button');
      if (!btn) return;
      const idx = Number(btn.dataset.index);
      const item = this.itensPedidoAtual[idx];
      if (!item) return;

      const prod = this.catalogo.find((p) => p.codigo === item.produtoCodigo);
      const estoqueAtual = Math.max(0, Number(prod?.estoque ?? item.estoqueDisponivel ?? 0));
      const ehEncomenda = this.modalidadeAtual === 'Encomenda';

      if (btn.classList.contains('btn-inc-item')) {
        const novaQtd = item.quantidade + 1;
        if (!ehEncomenda && !item.encomenda && novaQtd > estoqueAtual) {
          this.view.exibirFeedback(
            `Limite de estoque atingido (${estoqueAtual} unid.). Ative "Encomenda" para pedir além do estoque.`,
            'error'
          );
          return;
        }
        this.itensPedidoAtual[idx] = PedidoFactory.criarItemPedido({
          ...item,
          quantidade: novaQtd,
          estoqueDisponivel: estoqueAtual,
          permitirExcedenteEncomenda: ehEncomenda,
          encomenda: estoqueAtual <= 0 || (ehEncomenda && novaQtd > estoqueAtual),
        });
      } else if (btn.classList.contains('btn-dec-item')) {
        if (item.quantidade > 1) {
          const novaQtd = item.quantidade - 1;
          this.itensPedidoAtual[idx] = PedidoFactory.criarItemPedido({
            ...item,
            quantidade: novaQtd,
            estoqueDisponivel: estoqueAtual,
            permitirExcedenteEncomenda: ehEncomenda,
            encomenda: estoqueAtual <= 0 || (ehEncomenda && novaQtd > estoqueAtual),
          });
        } else {
          this.itensPedidoAtual.splice(idx, 1);
        }
      } else if (btn.classList.contains('btn-remove-item')) {
        this.itensPedidoAtual.splice(idx, 1);
      }

      this.view.renderizarItensAtuais(this.itensPedidoAtual);
      this.view.renderizarGradeProdutos(
        this._produtosFiltrados(),
        this.itensPedidoAtual,
        this.modalidadeAtual
      );
    });

    this.view.btnLimpar?.addEventListener('click', () => {
      this.itensPedidoAtual = [];
      this.modalidadeAtual = 'Pronta entrega';
      this.view.marcarModalidadeAtiva(this.modalidadeAtual);
      this.view.limparFormularioPedido();
      this._resetarCliente();
      this.view.renderizarGradeProdutos(
        this._produtosFiltrados(),
        this.itensPedidoAtual,
        this.modalidadeAtual
      );
    });

    this.view.btnRevisarELancar?.addEventListener('click', () => {
      if (!this._exigirCliente()) return;
      try {
        const dadosCliente = this._dadosClienteParaPedido();
        const observacoes = (this.view.inputObservacoes?.value || '').trim();
        PedidoFactory.criarPedido({
          id: null,
          ...dadosCliente,
          tipoAtendimento: this.modalidadeAtual,
          observacoes,
          itens: this.itensPedidoAtual,
        });
        this.view.abrirModalRevisao(
          this.proximoNumeroBanco,
          dadosCliente.nomeCliente,
          this.modalidadeAtual,
          this.itensPedidoAtual,
          dadosCliente.clienteTelefone,
          observacoes
        );
      } catch (erro) {
        this.view.exibirFeedback(erro.message, 'error');
      }
    });

    this.view.btnFecharRevisao?.addEventListener('click', () => this.view.fecharModalRevisao());
    this.view.btnVoltarRevisao?.addEventListener('click', () => this.view.fecharModalRevisao());
    this.view.modalRevisao?.addEventListener('click', (e) => {
      if (e.target === this.view.modalRevisao) this.view.fecharModalRevisao();
    });

    this.view.btnConfirmarLancamento?.addEventListener('click', async () => {
      await this.confirmarLancamentoPedido();
    });

    this.view.filtroId?.addEventListener('input', () => {
      this.paginaAtual = 1;
      this.aplicarFiltrosPedidos();
    });

    this.view.chipsStatus?.addEventListener('click', (event) => {
      const chip = event.target.closest('.chip');
      if (!chip) return;
      this.statusFiltro = chip.dataset.status;
      this.paginaAtual = 1;
      this.view.marcarChipAtivo(this.statusFiltro);
      this.aplicarFiltrosPedidos();
    });

    this.view.btnPaginaAnterior?.addEventListener('click', () => {
      if (this.paginaAtual > 1) {
        this.paginaAtual -= 1;
        this.aplicarFiltrosPedidos();
      }
    });

    this.view.btnPaginaProxima?.addEventListener('click', () => {
      this.paginaAtual += 1;
      this.aplicarFiltrosPedidos();
    });

    this.view.listaPedidos?.addEventListener('click', async (event) => {
      const btnStatus = event.target.closest('.btn-acao-status');
      if (btnStatus) {
        const id = Number(btnStatus.dataset.id);
        const novoStatus = btnStatus.dataset.status;
        const pedido = this.pedidos.find((p) => Number(p.id) === id);

        if (!pedido || novoStatus !== 'Entregue') {
          this.view.exibirFeedback('Transição de status não permitida.', 'error');
          return;
        }

        if (pedido.status !== 'Pronto') {
          this.view.exibirFeedback(
            `O pedido nº ${id} só pode ser marcado como "Entregue" após estar "Pronto" (status atual: ${pedido.status}).`,
            'error'
          );
          return;
        }

        try {
          const atualizarFn =
            typeof this.store.atualizarStatusPedido === 'function'
              ? this.store.atualizarStatusPedido
              : PedidoService.atualizarStatus;
          await atualizarFn(pedido.docId || id, 'Entregue');
          this.view.exibirFeedback(`Pedido nº ${id} marcado como "Entregue".`, 'success');
        } catch (erro) {
          console.error('Erro ao atualizar status:', erro);
          this.view.exibirFeedback('Erro ao atualizar status no Firestore.', 'error');
        }
        return;
      }

      const btnCancelar = event.target.closest('.btn-cancelar-pedido');
      if (btnCancelar) {
        const id = Number(btnCancelar.dataset.id);
        const pedido = this.pedidos.find((p) => Number(p.id) === id);
        if (!pedido) return;
        this.pedidoEmCancelamento = pedido;
        this.view.abrirModalCancelamento(pedido);
      }
    });

    this.view.btnVoltarModal?.addEventListener('click', () => {
      this.pedidoEmCancelamento = null;
      this.view.fecharModalCancelamento();
    });

    this.view.btnFecharModal?.addEventListener('click', () => {
      this.pedidoEmCancelamento = null;
      this.view.fecharModalCancelamento();
    });

    this.view.modalCancelamento?.addEventListener('click', (event) => {
      if (event.target === this.view.modalCancelamento) {
        this.pedidoEmCancelamento = null;
        this.view.fecharModalCancelamento();
      }
    });

    this.view.formCancelamento?.addEventListener('submit', async (event) => {
      event.preventDefault();
      await this.confirmarCancelamentoPedido();
    });
  }

  async confirmarLancamentoPedido() {
    if (!this._exigirCliente()) {
      this.view.fecharModalRevisao();
      return;
    }

    this.view.definirSalvandoPedido(true);
    try {
      const rascunho = PedidoFactory.criarPedido({
        id: null,
        ...this._dadosClienteParaPedido(),
        tipoAtendimento: this.modalidadeAtual,
        observacoes: (this.view.inputObservacoes?.value || '').trim(),
        itens: this.itensPedidoAtual,
      });

      const salvarFn =
        typeof this.store.salvarPedido === 'function'
          ? this.store.salvarPedido
          : PedidoService.salvarComAutoincremento;

      const pedidoSalvo = await salvarFn(rascunho, this.catalogo);

      this.itensPedidoAtual = [];
      this.modalidadeAtual = 'Pronta entrega';
      this.view.marcarModalidadeAtiva(this.modalidadeAtual);
      this.view.fecharModalRevisao();
      this.view.limparFormularioPedido();
      this._resetarCliente();
      this.view.renderizarGradeProdutos(
        this._produtosFiltrados(),
        this.itensPedidoAtual,
        this.modalidadeAtual
      );

      const msgDetalhe = pedidoSalvo.contemEncomenda
        ? 'Itens em estoque já foram abatidos e a encomenda foi enviada para a confeiteira.'
        : 'Itens abatidos do estoque imediatamente e pedido pronto para entrega!';
      this.view.exibirFeedback(
        `Pedido nº ${pedidoSalvo.id} aceito! ${msgDetalhe}`,
        'success'
      );
    } catch (erro) {
      this.view.fecharModalRevisao();
      this.view.exibirFeedback(erro.message || 'Erro ao lançar pedido.', 'error');
    } finally {
      this.view.definirSalvandoPedido(false);
    }
  }

  async confirmarCancelamentoPedido() {
    if (!this.pedidoEmCancelamento) return;

    const motivo = this.view.inputMotivo?.value.trim();
    if (!motivo) {
      this.view.exibirErroModal('Por favor, informe o motivo do cancelamento.');
      this.view.inputMotivo?.focus();
      return;
    }

    const id = this.pedidoEmCancelamento.docId || this.pedidoEmCancelamento.id;
    const numExibicao = this.pedidoEmCancelamento.id;
    this.view.definirProcessandoCancelamento(true);

    try {
      const cancelarFn =
        typeof this.store.cancelarPedido === 'function'
          ? this.store.cancelarPedido
          : PedidoService.cancelarPedidoComEstorno;

      const resultado = await cancelarFn(id, motivo);
      this.view.fecharModalCancelamento();
      this.pedidoEmCancelamento = null;

      const msgEstorno = resultado.estornou
        ? ` Itens devolvidos ao estoque (${resultado.ingredientesAtualizados} registro(s) estornado(s)).`
        : '';
      this.view.exibirFeedback(`Pedido nº ${numExibicao} cancelado.${msgEstorno}`, 'success');
    } catch (erro) {
      console.error('Erro ao cancelar pedido:', erro);
      this.view.exibirErroModal(erro.message || 'Erro ao cancelar o pedido.');
    } finally {
      this.view.definirProcessandoCancelamento(false);
    }
  }
}
