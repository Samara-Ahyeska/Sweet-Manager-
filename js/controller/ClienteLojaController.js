// js/controller/ClienteLojaController.js
// Camada Controller (MVC) da vitrine do Cliente (RF01):
// - Exige cliente autenticado no Firebase Auth;
// - Carrega em tempo real os produtos disponíveis do Firestore (coleção "estoque");
// - Permite escolher quantidades e enviar solicitação de ENCOMENDA via PedidoFactory + PedidoService,
//   seguindo exatamente o mesmo fluxo da Atendente para aprovação/recusa pela Confeiteira.

import { PedidoFactory } from '../model/PedidoFactory.js';
import { PedidoService } from '../service/PedidoService.js';
import { db } from '../config/firebaseConfig.js';
import { collection, onSnapshot } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

function normalizarTexto(texto) {
  return String(texto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizarCodigo(texto) {
  return normalizarTexto(texto)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export class ClienteLojaController {
  constructor(view, usuario = null) {
    this.view = view;
    this.usuario = usuario;
    this.produtosDisponiveis = [];
    this.docsEstoque = [];
    this.docsReceitas = [];
    this.quantidades = new Map();
    this.termoBusca = '';
    this.categoriaFiltro = 'Todas';
    this.unsubscribeEstoque = null;
    this.unsubscribeReceitas = null;
    this.unsubscribePedidos = null;
  }

  inicializar() {
    this.view.atualizarStatusBanco('Carregando cardápio do banco...', false);

    this.view.bindEventos({
      onBuscar: (termo) => {
        this.termoBusca = String(termo || '');
        this._renderizarCatalogo();
      },
      onAlterarCategoria: (cat) => {
        this.categoriaFiltro = String(cat || 'Todas');
        this._renderizarCatalogo();
      },
      onAlterarQuantidade: (codigo, { delta, valor }) => {
        const atual = Number(this.quantidades.get(codigo) || 0);
        const novo = valor !== undefined ? Math.max(0, valor) : Math.max(0, atual + (delta || 0));
        if (novo <= 0) this.quantidades.delete(codigo);
        else this.quantidades.set(codigo, novo);
        this._renderizarCatalogo();
        this._renderizarResumo();
      },
      onEnviarEncomenda: () => this._enviarEncomenda(),
    });

    this.unsubscribeEstoque = PedidoService.escutarProdutosEmEstoque(
      (docs) => {
        this.docsEstoque = docs || [];
        this._mesclarProdutosDoBanco();
      },
      (erro) => {
        console.error('Erro ao carregar estoque do Firestore:', erro);
        this.view.atualizarStatusBanco('Erro ao carregar produtos do banco', false);
      }
    );

    this.unsubscribeReceitas = onSnapshot(
      collection(db, 'receitas'),
      (snap) => {
        this.docsReceitas = snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
        this._mesclarProdutosDoBanco();
      },
      () => {
        this.docsReceitas = [];
        this._mesclarProdutosDoBanco();
      }
    );

    // Escuta em tempo real os pedidos do cliente autenticado
    this.unsubscribePedidos = PedidoService.escutarPedidosEmTempoReal(
      (todosPedidos) => {
        const uid = this.usuario?.uid || '';
        const nomeUser = normalizarTexto(this.usuario?.nome || '');
        const meus = (todosPedidos || []).filter((p) => {
          if (uid && p.clienteId === uid) return true;
          if (nomeUser && normalizarTexto(p.nomeCliente || p.cliente || '').includes(nomeUser)) {
            return true;
          }
          return false;
        });
        this.view.renderizarMeusPedidos(meus);
      },
      () => {}
    );
  }

  _mesclarProdutosDoBanco() {
    const mapa = new Map();

    // 1. Produtos já em estoque no banco
    for (const d of this.docsEstoque) {
      const nome = String(d.nome || d.produto || d.titulo || '').trim();
      if (!nome) continue;
      const codigo = String(d.codigo || d.id || normalizarCodigo(nome)).trim();
      const estoque = Number(d.quantidade ?? d.estoque ?? d.saldoAtual ?? 0);
      const preco = Number(d.preco ?? d.preco_unidade ?? d.precoUnitario ?? 0);
      mapa.set(codigo, {
        id: d.docId || d.id || codigo,
        codigo,
        nome,
        descricao: String(d.descricao || '').trim(),
        categoria: String(d.categoria || 'Confeitaria').trim(),
        preco: Number.isFinite(preco) && preco > 0 ? preco : 10,
        estoque: Number.isFinite(estoque) ? estoque : 0,
        imagemUrl: d.imagemUrl || d.imagem || '',
      });
    }

    // 2. Fichas técnicas / receitas cadastradas no banco (disponíveis sob encomenda)
    for (const r of this.docsReceitas) {
      const nome = String(r.nome || '').trim();
      if (!nome) continue;
      const codigo = String(r.codigo || r.id || r.receitaId || normalizarCodigo(nome)).trim();
      const existente = mapa.get(codigo);
      const precoRaw = Number(r.precoUnitario ?? r.preco ?? existente?.preco ?? 0);
      const preco = Number.isFinite(precoRaw) && precoRaw > 0 ? precoRaw : 12;
      mapa.set(codigo, {
        id: existente?.id || r.docId || codigo,
        codigo,
        nome,
        descricao: String(r.descricao || r.modoPreparo || existente?.descricao || '').trim(),
        categoria: String(r.categoria || existente?.categoria || 'Confeitaria').trim(),
        preco,
        estoque: Number(existente?.estoque ?? 0),
        imagemUrl: r.imagemUrl || existente?.imagemUrl || '',
      });
    }

    this.produtosDisponiveis = Array.from(mapa.values()).sort((a, b) =>
      a.nome.localeCompare(b.nome, 'pt-BR')
    );

    this.view.atualizarStatusBanco(
      `${this.produtosDisponiveis.length} produto(s) no cardápio`,
      true
    );
    this._renderizarCatalogo();
    this._renderizarResumo();
  }

  _produtosFiltrados() {
    const busca = normalizarTexto(this.termoBusca);
    return this.produtosDisponiveis.filter((p) => {
      const okCat =
        this.categoriaFiltro === 'Todas' ||
        normalizarTexto(p.categoria) === normalizarTexto(this.categoriaFiltro);
      const okBusca =
        !busca ||
        normalizarTexto(p.nome).includes(busca) ||
        normalizarTexto(p.descricao).includes(busca);
      return okCat && okBusca;
    });
  }

  _itensSelecionados() {
    const lista = [];
    for (const [codigo, quantidade] of this.quantidades.entries()) {
      if (quantidade <= 0) continue;
      const prod = this.produtosDisponiveis.find((p) => p.codigo === codigo);
      if (!prod) continue;
      lista.push({ ...prod, quantidade });
    }
    return lista;
  }

  _renderizarCatalogo() {
    this.view.renderizarProdutos(this._produtosFiltrados(), this.quantidades);
  }

  _renderizarResumo() {
    const itens = this._itensSelecionados();
    const total = itens.reduce((acc, it) => acc + it.preco * it.quantidade, 0);
    this.view.renderizarResumo(itens, total);
  }

  async _enviarEncomenda() {
    const itensSel = this._itensSelecionados();
    if (!itensSel.length) {
      this.view.mostrarFeedback('Selecione ao menos um produto e a quantidade desejada.', 'erro');
      return;
    }

    const { nome, telefone, observacoes } = this.view.obterDadosFormulario();
    if (nome.length < 2) {
      this.view.mostrarFeedback('Informe seu nome completo para registrar a encomenda.', 'erro');
      return;
    }
    if (telefone.replace(/\D/g, '').length < 10) {
      this.view.mostrarFeedback('Informe um WhatsApp/telefone válido com DDD.', 'erro');
      return;
    }

    this.view.definirEnviando(true);
    try {
      const ehEncomenda = itensSel.some((it) => Number(it.quantidade) > Number(it.estoque || 0));

      const itensPedido = itensSel.map((it) =>
        PedidoFactory.criarItemPedido({
          produtoCodigo: it.codigo,
          produtoNome: it.nome,
          categoria: it.categoria,
          quantidade: it.quantidade,
          precoUnitario: it.preco,
          estoqueDisponivel: ehEncomenda ? 0 : Number(it.estoque || 0),
          permitirExcedenteEncomenda: true,
          encomenda: ehEncomenda,
        })
      );

      const pedido = PedidoFactory.criarPedido({
        clienteId: this.usuario?.uid || `portal_${telefone.replace(/\D/g, '')}`,
        nomeCliente: `${nome} (${telefone})`,
        tipoAtendimento: ehEncomenda ? 'Encomenda' : 'Pronta entrega',
        observacoes: observacoes || 'Pedido enviado pelo Portal do Cliente',
        itens: itensPedido,
      });

      const salvo = await PedidoService.salvarComAutoincremento(pedido);

      this.quantidades.clear();
      this.view.limparFormulario();
      this._renderizarCatalogo();
      this._renderizarResumo();

      this.view.mostrarFeedback(
        ehEncomenda
          ? `Pedido #${salvo.id} enviado! Seu pedido foi enviado para validação de disponibilidade de execução de encomenda.`
          : `Pedido #${salvo.id} enviado!`,
        'sucesso'
      );
    } catch (erro) {
      console.error('Erro ao salvar encomenda do cliente:', erro);
      this.view.mostrarFeedback(
        erro?.message || 'Não foi possível enviar a encomenda. Tente novamente.',
        'erro'
      );
    } finally {
      this.view.definirEnviando(false);
    }
  }
}
