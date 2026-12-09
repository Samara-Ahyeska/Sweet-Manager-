// js/controller/ConfeiteiraController.js
import {
  INSUMOS_BASE,
  RECEITAS_INICIAIS,
  RELATORIO_INICIAL,
  ReceitaFactory,
  calcularPrecoUnitarioPorMargem,
  converterParaUnidadePadrao,
  normalizarInsumoBanco,
  slugificarChave,
} from '../model/ReceitaFactory.js';
import { ProducaoFactory } from '../model/ProducaoFactory.js';
import { ProducaoEncomendaService, pedidoEhEncomenda } from '../service/ProducaoEncomendaService.js';
import { carregarJsPdf, construirPdfFichaTecnica } from '../relatorios/PdfRelatorio.js';

function obterChaveReceita(ficha) {
  return String(
    ficha?.id ||
      ficha?.receitaId ||
      ficha?.docId ||
      ficha?.nome ||
      ficha?.nomeProduto ||
      ''
  ).trim();
}

function mapearCategoriaFicha(categoria) {
  const cat = String(categoria || '').trim();
  const chave = slugificarChave(cat);
  if (chave === 'bolo' || chave === 'bolos') return 'Bolos';
  if (chave === 'torta' || chave === 'tortas') return 'Tortas';
  if (chave === 'doce' || chave === 'doces') return 'Doces';
  if (chave === 'pao' || chave === 'paes') return 'Pães';
  return cat || 'Doces';
}

function montarRascunhoDeProdutoEstoque(reg) {
  if (!reg || typeof reg !== 'object') return null;
  const nome = String(reg.nome || reg.nomeProduto || '').trim();
  const id = String(reg.codigo || reg.id || reg.docId || slugificarChave(nome)).trim();
  if (!id || !nome) return null;
  const preco = Number(reg.preco ?? reg.precoUnitario ?? 0);
  return {
    id,
    receitaId: id,
    nome,
    categoria: mapearCategoriaFicha(reg.categoria),
    rendimentoQtd: 1,
    rendimentoUnid: 'unid.',
    tempoExecucao: '45min',
    precoUnitario: Number.isFinite(preco) && preco > 0 ? preco : 0,
    margemAlvo: 60,
    ingredientes: [],
    modoPreparo: '',
  };
}

const AVISO_SEM_FICHA =
  'Receita sem ingredientes cadastrados. Clique em "Editar Ficha Técnica" e informe os ingredientes e o rendimento.';

function fichaTemIngredientes(ficha) {
  const lista = Array.isArray(ficha?.ingredientes)
    ? ficha.ingredientes
    : Array.isArray(ficha?.composicao)
      ? ficha.composicao
      : [];
  return lista.some(
    (i) => i && (i.insumoId || i.id) && Number(i.quantidade ?? i.quantidadePorLote) > 0
  );
}

export class ConfeiteiraController {
  constructor(view, store = {}) {
    this.view = view;
    this.store = store;
    this.producaoService = new ProducaoEncomendaService();

    this.insumos = (store.insumos || INSUMOS_BASE).map(normalizarInsumoBanco);
    this.fichasBrutas = [...(store.fichasTecnicas || RECEITAS_INICIAIS)];
    this.produtosEstoque = [];
    this.pode = (acao) => (typeof store.pode === 'function' ? store.pode(acao) : true);
    this._estoqueCarregado = typeof store.observarProdutosEstoque !== 'function';
    this._fichasBancoVazio = false;
    this._semeando = false;
    this._semeado = false;
    this.receitaEditandoId = null;
    this.ultimaReceitaSalvaId = null;
    this.categorias = ['Bolos', 'Tortas', 'Doces', 'Pães'];
    this.pedidos = [...(store.pedidos || [])];
    this.ordensPersistidas = []; // coleção ordens_producao (status == "Em produção")
    this.relatorio = {
      ...RELATORIO_INICIAL,
      consumoPorInsumo: { ...(RELATORIO_INICIAL.consumoPorInsumo || {}) },
      producoesPorReceita: { ...(RELATORIO_INICIAL.producoesPorReceita || {}) },
      historico: [...(RELATORIO_INICIAL.historico || [])],
    };

    this._unsubs = [];
    this._processandoOrdem = false;
  }

  inicializar() {
    this.view.definirCatalogoInsumos(this.insumos);

    this.view.definirPermissoes?.({
      podeProduzir: this.pode('producao.executar'),
      podeVerRelatorio: this.pode('relatorio.producao'),
      podeGerenciarEncomendas: this.pode('encomendas.gerenciar'),
      modoExclusao: this.pode('receitas.excluirDireto')
        ? 'direto'
        : this.pode('exclusoes.solicitar')
          ? 'solicitar'
          : null,
    });

    this.view.bindEventos({
      onNavegar: (modulo) => {
        if (modulo !== 'adicionar-receita') {
          this.receitaEditandoId = null;
        }
        if (modulo === 'ficha-tecnica' && this.ultimaReceitaSalvaId) {
          this.view.selecionarReceitaFicha?.(this.ultimaReceitaSalvaId);
        }
        this.renderizar();
      },
      onFiltroAlterado: () => this.renderizar(),
      onSimularLotes: () => this.renderizar(),
      onExportarPdfFicha: (receitaId, lotes) => this._exportarPdfFicha(receitaId, lotes),
      onAdicionarCategoria: (nomeCat) => {
        if (!this.categorias.includes(nomeCat)) {
          this.categorias.push(nomeCat);
          this.view.mostrarToast(`Categoria "${nomeCat}" adicionada.`, 'success');
          this.renderizar();
        }
      },
      onRecalcularFormulario: (dados) => this._recalcularFormulario(dados),
      onSalvarReceita: (dados) => this._salvarReceita(dados),
      onEditarReceita: (receitaId) => this._iniciarEdicaoReceita(receitaId),
      onExcluirReceita: (receitaId, tipo) => this._excluirReceita(receitaId, tipo),
      onSelecionarFicha: (receitaId) => {
        if (receitaId) {
          this.ultimaReceitaSalvaId = String(receitaId);
          this.view.selecionarReceitaFicha?.(receitaId);
        }
        this.renderizar();
      },
      onIniciarLoteReceita: (receitaId, lotes) => this._iniciarLoteDeReceita(receitaId, lotes),
      onMoverPedidoProducao: (pedidoId) => this._moverPedidoParaProducao(pedidoId),
      onMarcarPedidoPronto: (pedidoId) => this._marcarPedidoPronto(pedidoId),
      onCancelarPedido: (pedidoId) => this._cancelarPedido(pedidoId),
      onConcluirOrdemProducao: (ordemId, pedidoId) =>
        this._concluirOrdemProducao(ordemId, pedidoId),
      onCancelarOrdemProducao: (ordemId, pedidoId) =>
        this._cancelarOrdemProducao(ordemId, pedidoId),
    });

    if (this.view.doc.querySelectorAll('#lista-ingredientes-rec .ingrediente-linha-grid').length === 0) {
      this.view.adicionarLinhaIngrediente(this.insumos, {
        insumoId: this.insumos[0]?.id,
        quantidade: 200,
        unidade: this.insumos[0]?.unidadePadrao || 'g',
      });
    }

    this._recalcularFormulario(this.view.coletarDadosFormulario());
    this._assinarBanco().catch((err) =>
      console.error('Falha ao assinar o banco de dados:', err)
    );
    this.renderizar();
  }

  _mesclarFichas(listaBanco = []) {
    const mapa = new Map();

    if (listaBanco.length === 0) {
      for (const f of RECEITAS_INICIAIS) {
        const chave = obterChaveReceita(f);
        if (chave) mapa.set(chave, f);
      }
      for (const f of this.fichasBrutas) {
        const chave = obterChaveReceita(f);
        if (chave) mapa.set(chave, { ...mapa.get(chave), ...f, id: f.id || chave });
      }
    }

    for (const f of listaBanco) {
      if (!f || typeof f !== 'object') continue;
      const chave = obterChaveReceita(f);
      if (!chave) continue;
      mapa.set(chave, {
        ...mapa.get(chave),
        ...f,
        id: f.id || chave,
        receitaId: f.receitaId || f.id || chave,
        nome: String(f.nome || f.nomeProduto || f.titulo || chave).trim(),
      });
    }

    this.fichasBrutas = Array.from(mapa.values());
    for (const f of this.fichasBrutas) {
      if (f.categoria && !this.categorias.includes(f.categoria)) {
        this.categorias.push(f.categoria);
      }
    }
  }

  async _assinarBanco() {
    if (typeof this.store.observarInsumos === 'function') {
      const unsubInsumos = await this.store.observarInsumos(
        (listaInsumos) => {
          if (Array.isArray(listaInsumos) && listaInsumos.length > 0) {
            this.insumos = listaInsumos.map(normalizarInsumoBanco);
            this.view.definirCatalogoInsumos(this.insumos);
            this._recalcularFormulario(this.view.coletarDadosFormulario());
            this.renderizar();
          }
        },
        (err) => console.error('Erro ao observar insumos:', err)
      );
      if (typeof unsubInsumos === 'function') this._unsubs.push(unsubInsumos);
    }

    if (typeof this.store.observarFichasTecnicas === 'function') {
      const unsubFichas = await this.store.observarFichasTecnicas(
        (listaFichas) => {
          if (Array.isArray(listaFichas)) {
            this._fichasBancoVazio = listaFichas.length === 0;
            this._mesclarFichas(listaFichas);
            if (this.ultimaReceitaSalvaId) {
              this.view.selecionarReceitaFicha?.(this.ultimaReceitaSalvaId);
            }
            this.renderizar();
            this._tentarSemearFichas();
          }
        },
        (err) => console.error('Erro ao observar fichas técnicas:', err)
      );
      if (typeof unsubFichas === 'function') this._unsubs.push(unsubFichas);
    }

    if (typeof this.store.observarProdutosEstoque === 'function') {
      const unsubProdutos = await this.store.observarProdutosEstoque(
        (listaProdutos) => {
          this._estoqueCarregado = true;
          this.produtosEstoque = Array.isArray(listaProdutos) ? listaProdutos : [];
          for (const reg of this.produtosEstoque) {
            const cat = mapearCategoriaFicha(reg?.categoria);
            if (cat && !this.categorias.includes(cat)) this.categorias.push(cat);
          }
          this.renderizar();
          this._tentarSemearFichas();
        },
        (err) => {
          this._estoqueCarregado = true;
          console.error('Erro ao observar produtos do estoque:', err);
        }
      );
      if (typeof unsubProdutos === 'function') this._unsubs.push(unsubProdutos);
    }

    if (this.pode('relatorio.producao') && typeof this.store.observarRelatorioProducao === 'function') {
      const unsubRelatorio = await this.store.observarRelatorioProducao(
        (dados) => {
          if (!dados || typeof dados !== 'object') return;
          const { atualizadoEm, ...resto } = dados;
          this.relatorio = {
            ...RELATORIO_INICIAL,
            ...resto,
            consumoPorInsumo: { ...(resto.consumoPorInsumo || {}) },
            producoesPorReceita: { ...(resto.producoesPorReceita || {}) },
            historico: Array.isArray(resto.historico) ? [...resto.historico] : [],
          };
          this.renderizar();
        },
        (err) => console.error('Erro ao observar relatório de produção:', err)
      );
      if (typeof unsubRelatorio === 'function') this._unsubs.push(unsubRelatorio);
    }

    if (this.pode('encomendas.gerenciar') && typeof this.store.observarPedidos === 'function') {
      const unsubPedidos = await this.store.observarPedidos(
        (listaPedidos) => {
          this.pedidos = (listaPedidos || []).map((ped) => ({
            ...ped,
            emEncomenda: pedidoEhEncomenda(ped),
          }));
          this.renderizar();
        },
        (err) => console.error('Erro ao observar pedidos:', err)
      );
      if (typeof unsubPedidos === 'function') this._unsubs.push(unsubPedidos);
    }

    // Aba fixada Em Produção: carrega em tempo real todas as ordens/lotes em produção do Firestore!
    if (this.pode('producao.executar') && typeof this.store.observarOrdensEmProducao === 'function') {
      const unsubOrdens = await this.store.observarOrdensEmProducao(
        (ordens) => {
          this.ordensPersistidas = Array.isArray(ordens) ? ordens : [];
          this.renderizar();
        },
        (err) => console.error('Erro ao observar ordens em produção:', err)
      );
      if (typeof unsubOrdens === 'function') this._unsubs.push(unsubOrdens);
    }
  }

  // Combina ordens da coleção ordens_producao com eventuais pedidos legados com status === 'Em produção'
  // para que absolutamente nada em produção fique invisível ao relogar!
  _obterTodasOrdensEmProducao() {
    const mapa = new Map();
    for (const ord of this.ordensPersistidas) {
      if (ord.status !== 'Em produção') continue;
      // Se for vinculada a um pedido que já foi cancelado/concluído por fora, ignora
      if (ord.pedidoId) {
        const ped = this.pedidos.find(
          (p) => String(p.id) === String(ord.pedidoId) || String(p.docId) === String(ord.pedidoId)
        );
        if (ped && ped.status !== 'Em produção') continue;
      }
      mapa.set(String(ord.id), ord);
    }

    const pedidosJaCobertos = new Set(
      Array.from(mapa.values())
        .map((o) => (o.pedidoId ? String(o.pedidoId) : null))
        .filter(Boolean)
    );

    for (const ped of this.pedidos) {
      const pid = String(ped.docId || ped.id);
      if (ped.status === 'Em produção' && !pedidosJaCobertos.has(pid) && !pedidosJaCobertos.has(String(ped.id))) {
        const itensTexto = (ped.produtos || ped.itens || [])
          .map((i) => `${i.quantidade}× ${i.nome || i.produtoNome}`)
          .join(', ');
        mapa.set(`ped_${pid}`, {
          id: `ped_${pid}`,
          origem: 'pedido',
          pedidoId: pid,
          pedidoNumero: ped.numero ?? ped.id,
          clienteNome: ped.cliente || ped.nomeCliente || 'Cliente',
          receitaId: ped.produtos?.[0]?.receitaId || '',
          receitaNome: `Pedido #${ped.numero ?? ped.id} · ${itensTexto || 'Encomenda'}`,
          produtoNomeLimpo: ped.produtos?.[0]?.nome || 'Encomenda',
          rendimentoUnid: 'unid.',
          lotes: 1,
          quantidadePedida: (ped.produtos || []).reduce((s, i) => s + Number(i.quantidade || 1), 0),
          unidadesProduzidas: (ped.produtos || []).reduce((s, i) => s + Number(i.quantidade || 1), 0),
          sobraEstoque: 0,
          custoTotal: 0,
          receitaEsperada: Number(ped.valorTotal || 0),
          margem: 60,
          insumosConsumidos: Array.isArray(ped.insumosAbatidos) ? ped.insumosAbatidos : [],
          status: 'Em produção',
          iniciadoEm: ped.iniciadoEm || ped.data_emissao || new Date().toISOString(),
        });
      }
    }

    return Array.from(mapa.values());
  }

  _enriquecerLista(lista = []) {
    const resultado = [];
    for (const f of lista) {
      try {
        const semIngredientes = !fichaTemIngredientes(f);
        const dados = semIngredientes ? { ...f, alertaReposicao: AVISO_SEM_FICHA } : f;
        const rec = ReceitaFactory.enriquecerReceita(dados, this.insumos);
        if (semIngredientes) {
          rec.semFichaTecnica = true;
          rec.statusDisponibilidade = 'Sem ficha técnica';
          rec.maxLotesProduziveis = 0;
        }
        resultado.push(rec);
      } catch (err) {
        console.error('Ficha técnica ignorada:', f, err);
      }
    }
    return resultado;
  }

  _obterReceitasEnriquecidas() {
    return this._enriquecerLista(this.fichasBrutas).filter((r) => !r.semFichaTecnica);
  }

  _obterRascunhosSemFicha() {
    const chaves = new Set(this.fichasBrutas.map((f) => obterChaveReceita(f)));
    const nomes = new Set(
      this.fichasBrutas.map((f) => slugificarChave(f.nome || f.nomeProduto))
    );
    const vistos = new Set();
    const rascunhos = [];
    for (const reg of this.produtosEstoque) {
      const r = montarRascunhoDeProdutoEstoque(reg);
      if (!r || vistos.has(r.id)) continue;
      if (chaves.has(r.id) || nomes.has(slugificarChave(r.nome))) continue;
      vistos.add(r.id);
      rascunhos.push(r);
    }
    return rascunhos;
  }

  async _tentarSemearFichas() {
    if (this._semeado || this._semeando) return;
    if (!this._fichasBancoVazio || !this._estoqueCarregado) return;
    if (typeof this.store.salvarFichasTecnicasEmLote !== 'function') return;

    this._semeando = true;
    try {
      const mapa = new Map();
      for (const f of RECEITAS_INICIAIS) {
        const id = obterChaveReceita(f);
        if (id) mapa.set(id, { ...f, id, receitaId: id });
      }
      for (const r of this._obterRascunhosSemFicha()) {
        if (!mapa.has(r.id)) mapa.set(r.id, r);
      }

      const lote = Array.from(mapa.values());
      if (lote.length === 0) return;

      await this.store.salvarFichasTecnicasEmLote(lote);
      this._semeado = true;
    } catch (err) {
      console.warn('Não foi possível semear fichas iniciais:', err);
    } finally {
      this._semeando = false;
    }
  }

  _recalcularFormulario(dados) {
    const rendimento = Math.max(1, Number(dados.rendimentoQtd || 1));
    let custoTotal = 0;
    const custosPorLinha = [];

    for (const ing of dados.ingredientes || []) {
      const ref =
        this.insumos.find((i) => String(i.id) === String(ing.insumoId)) ||
        this.insumos[0];

      if (!ref) {
        custosPorLinha.push(0);
        continue;
      }

      const qtdPadrao = converterParaUnidadePadrao(
        ing.quantidade,
        ing.unidade,
        ref.unidadePadrao
      );
      const custoItem = Number(
        (qtdPadrao * Number(ref.custoPorUnidadePadrao || 0)).toFixed(2)
      );
      custosPorLinha.push(custoItem);
      custoTotal += custoItem;
    }

    custoTotal = Number(custoTotal.toFixed(2));
    const custoUnitario = Number((custoTotal / rendimento).toFixed(2));
    const precoSugerido = calcularPrecoUnitarioPorMargem(custoUnitario, dados.margemAlvo);
    const precoLoteSugerido = Number((precoSugerido * rendimento).toFixed(2));

    const precoLoteInformado = Number(dados.precoLote || 0);
    const receitaEsperada = precoLoteInformado > 0 ? precoLoteInformado : precoLoteSugerido;
    const precoUnitario = Number((receitaEsperada / rendimento).toFixed(2));
    const lucroBruto = Number((receitaEsperada - custoTotal).toFixed(2));
    const margemLucro =
      receitaEsperada > 0
        ? Math.round(((receitaEsperada - custoTotal) / receitaEsperada) * 100)
        : 0;

    this.view.atualizarResumoPrecificacao({
      custosPorLinha,
      custoTotal,
      custoUnitario,
      precoLoteSugerido,
      precoSugerido,
      precoUnitario,
      receitaEsperada,
      lucroBruto,
      margemLucro,
    });
  }

  _iniciarEdicaoReceita(receitaId) {
    if (this._semPermissao('receitas.editar')) return;
    const fichaOriginal =
      this.fichasBrutas.find((f) => obterChaveReceita(f) === String(receitaId)) ||
      this._obterRascunhosSemFicha().find(
        (f) => obterChaveReceita(f) === String(receitaId)
      );
    if (!fichaOriginal) {
      this.view.mostrarToast('Ficha técnica não encontrada para edição.', 'error');
      return;
    }

    this.receitaEditandoId = fichaOriginal.id;
    if (!this.categorias.includes(fichaOriginal.categoria)) {
      this.categorias.push(fichaOriginal.categoria);
    }

    this.view.preencherFormularioReceita(fichaOriginal, this.insumos);
    this._recalcularFormulario(this.view.coletarDadosFormulario());
    this.view.mostrarToast(`Editando ficha técnica "${fichaOriginal.nome}".`, 'info');
  }

  async _excluirReceita(receitaId, tipo = 'receita') {
    const ficha = this.fichasBrutas.find((f) => obterChaveReceita(f) === String(receitaId));
    if (!ficha) {
      this.view.mostrarToast('Esta receita ainda não foi salva no banco.', 'warning');
      return;
    }
    const nome = ficha.nome || receitaId;
    const idDoc = String(ficha.id || receitaId);

    try {
      if (this.pode('receitas.excluirDireto')) {
        if (!window.confirm(`Excluir definitivamente "${nome}"? Isso não pode ser desfeito.`)) return;
        await this.store.excluirFichaTecnica(idDoc);
        this.view.mostrarToast(`Receita "${nome}" excluída com sucesso.`, 'success');
        return;
      }

      if (this.pode('exclusoes.solicitar')) {
        const rotulo = tipo === 'ficha_tecnica' ? 'a ficha técnica' : 'a receita';
        if (!window.confirm(`Enviar à confeiteira solicitação para excluir ${rotulo} "${nome}"?`)) return;
        const motivo = window.prompt('Motivo da solicitação (opcional):', '') ?? '';
        const res = await this.store.solicitarExclusao({
          tipo: tipo === 'ficha_tecnica' ? 'ficha_tecnica' : 'receita',
          colecao: 'fichas_tecnicas',
          alvoId: idDoc,
          alvoNome: nome,
          motivo,
        });
        this.view.mostrarToast(
          res?.jaExistia
            ? 'Você já tem uma solicitação de exclusão aguardando aprovação para este item.'
            : 'Solicitação enviada! A confeiteira será notificada no sino do topo.',
          res?.jaExistia ? 'warning' : 'success'
        );
        return;
      }

      this.view.mostrarToast('Seu perfil não pode excluir receitas.', 'error');
    } catch (err) {
      console.error('Erro ao excluir receita:', err);
      this.view.mostrarToast(err?.message || 'Não foi possível excluir a receita.', 'error');
    }
  }

  async _salvarReceita(dados) {
    if (this._semPermissao('receitas.editar')) return;
    try {
      const emEdicao = Boolean(this.receitaEditandoId);
      const fichaAnterior = emEdicao
        ? this.fichasBrutas.find((f) => String(f.id) === String(this.receitaEditandoId))
        : null;

      const receitaPreparada = ReceitaFactory.criarReceita(
        {
          ...dados,
          id: emEdicao ? this.receitaEditandoId : dados.id,
        },
        this.insumos
      );

      const registroBruto = {
        ...fichaAnterior,
        ...dados,
        id: receitaPreparada.id,
        receitaId: receitaPreparada.id,
        nome: receitaPreparada.nome,
        categoria: receitaPreparada.categoria,
        rendimentoQtd: receitaPreparada.rendimentoQtd,
        rendimentoUnid: receitaPreparada.rendimentoUnid,
        tempoExecucao: receitaPreparada.tempoExecucao,
        margemAlvo: receitaPreparada.margemAlvo,
        precoUnitario: receitaPreparada.precoUnitario,
        ingredientes: receitaPreparada.ingredientes,
        modoPreparo: receitaPreparada.modoPreparo,
      };

      const idxExistente = this.fichasBrutas.findIndex(
        (f) => obterChaveReceita(f) === obterChaveReceita(registroBruto)
      );
      if (idxExistente >= 0) {
        this.fichasBrutas[idxExistente] = registroBruto;
      } else {
        this.fichasBrutas.push(registroBruto);
      }

      this.receitaEditandoId = null;
      this.ultimaReceitaSalvaId = registroBruto.id;

      if (!this.categorias.includes(registroBruto.categoria)) {
        this.categorias.push(registroBruto.categoria);
      }

      if (typeof this.store.salvarFichaTecnica === 'function') {
        await this.store.salvarFichaTecnica(registroBruto);
      }

      this.view.selecionarReceitaFicha?.(registroBruto.id);
      this.view.limparFormularioReceita();
      this.view.adicionarLinhaIngrediente(this.insumos);
      this._recalcularFormulario(this.view.coletarDadosFormulario());
      this.view.trocarModulo('ficha-tecnica');
      this.renderizar();
      this.view.mostrarToast(
        emEdicao
          ? `Ficha técnica "${registroBruto.nome}" atualizada com sucesso.`
          : `Receita e ficha técnica "${registroBruto.nome}" salvas com sucesso.`,
        'success'
      );
    } catch (err) {
      console.error('Erro ao salvar ficha técnica:', err);
      this.view.mostrarToast(err.message || 'Erro ao salvar receita.', 'error');
    }
  }

  async _exportarPdfFicha(receitaId, lotes = 1) {
    const todas = [
      ...this._enriquecerLista(this.fichasBrutas),
      ...this._enriquecerLista(this._obterRascunhosSemFicha()),
    ];
    const rec = todas.find((r) => obterChaveReceita(r) === String(receitaId)) || todas[0];
    if (!rec) return;

    try {
      const JsPDF = await carregarJsPdf();
      const sim = rec.simularLotes(lotes);
      const doc = construirPdfFichaTecnica(JsPDF, rec, sim, {
        geradoPor: this.store.usuarioAtivo?.nome || 'Confeitaria',
      });
      doc.save(`ficha-tecnica_${slugificarChave(rec.nome)}_${lotes}lotes.pdf`);
      this.view.mostrarToast('PDF da Ficha Técnica exportado com sucesso!', 'success');
    } catch (err) {
      console.error('Erro ao exportar PDF da ficha:', err);
      this.view.mostrarToast(err?.message || 'Não foi possível exportar o PDF.', 'error');
    }
  }

  _semPermissao(acao) {
    if (this.pode(acao)) return false;
    this.view.mostrarToast('Seu perfil não tem permissão para esta ação.', 'error');
    return true;
  }

  // Inicia produção de 1 ou múltiplos lotes (a partir do Simulador de Lote ou do Card),
  // decrementa os insumos imediatamente no Firestore e adiciona na aba fixada "Em Produção"!
  async _iniciarLoteDeReceita(receitaId, lotes = 1) {
    if (this._semPermissao('producao.executar')) return;
    if (this._processandoOrdem) return;

    const receitas = this._obterReceitasEnriquecidas();
    const rec = receitas.find((r) => obterChaveReceita(r) === String(receitaId));
    if (!rec) {
      this.view.mostrarToast(
        'Cadastre os ingredientes na Ficha Técnica antes de iniciar a produção.',
        'warning'
      );
      return;
    }

    const qtdLotes = Math.max(1, Math.floor(Number(lotes || 1)));
    const sim = rec.simularLotes(qtdLotes);

    if (!sim.podeProduzir) {
      const faltantes = (sim.insumos || [])
        .filter((i) => !i.temSaldoSuficiente)
        .map((i) => `${i.nome} (tem ${i.saldoEstoque}${i.unidadeInformada}, precisa ${i.consumoNecessario}${i.unidadeInformada})`);
      this.view.mostrarToast(
        `Insumos insuficientes para ${qtdLotes} lote(s) de "${rec.nome}": ${faltantes.join('; ')}`,
        'error'
      );
      return;
    }

    this._processandoOrdem = true;
    try {
      const ordem = ProducaoFactory.criarDeLoteAvulso(rec, qtdLotes, this.store.usuarioAtivo);
      await this.store.iniciarOrdemProducao(ordem, null);
      this.view.trocarModulo('em-producao');
      this.view.mostrarToast(
        `Produção iniciada: ${qtdLotes} lote(s) de "${rec.nome}" (${sim.unidadesProduzidas} ${rec.rendimentoUnid}). Insumos abatidos do estoque!`,
        'success'
      );
    } catch (err) {
      console.error('Erro ao iniciar lote:', err);
      this.view.mostrarToast(err?.message || 'Não foi possível iniciar a produção.', 'error');
    } finally {
      this._processandoOrdem = false;
    }
  }

  // Valida se é possível produzir o pedido; se sim, move para produção, decrementa insumos no Firestore
  // e fixa na aba "Em Produção" (persistida mesmo se deslogar e logar de novo)
  async _moverPedidoParaProducao(pedidoId) {
    if (this._semPermissao('encomendas.gerenciar')) return;
    if (this._processandoOrdem) return;

    const receitas = this._obterReceitasEnriquecidas();
    const avaliacoes = this.producaoService.avaliarPedidosEmEncomenda(this.pedidos, receitas);
    const alvo = avaliacoes.find(
      (a) => String(a.pedido.id) === String(pedidoId) || String(a.pedido.docId) === String(pedidoId)
    );
    if (!alvo) return;

    const validacao = this.producaoService.validarEAtualizarStatusPedido(
      alvo.pedido,
      'Em produção',
      alvo
    );
    if (!validacao.ok) {
      this.view.mostrarToast(validacao.mensagem, validacao.tipo || 'error');
      return;
    }

    this._processandoOrdem = true;
    try {
      const ordem = ProducaoFactory.criarDePedido(alvo, receitas, this.store.usuarioAtivo);
      await this.store.iniciarOrdemProducao(ordem, alvo.pedido);
      this.view.mostrarToast(validacao.mensagem, 'success');
    } catch (err) {
      console.error('Erro ao mover pedido para produção:', err);
      this.view.mostrarToast(err?.message || 'Falha ao enviar pedido para produção.', 'error');
    } finally {
      this._processandoOrdem = false;
    }
  }

  async _marcarPedidoPronto(pedidoId) {
    const ordens = this._obterTodasOrdensEmProducao();
    const ordemVinculada = ordens.find(
      (o) => String(o.pedidoId) === String(pedidoId) || o.id === `ped_${pedidoId}`
    );
    if (ordemVinculada) {
      return this._concluirOrdemProducao(ordemVinculada.id, ordemVinculada.pedidoId || pedidoId);
    }

    if (this._semPermissao('encomendas.gerenciar')) return;
    const pedido = this.pedidos.find(
      (p) => String(p.id) === String(pedidoId) || String(p.docId) === String(pedidoId)
    );
    if (!pedido) return;

    try {
      await this.store.atualizarStatusPedido(pedido.docId || pedido.id, 'Pronto');
      this.view.mostrarToast(`Pedido #${pedido.numero ?? pedido.id} marcado como "Pronto"!`, 'success');
    } catch (err) {
      this.view.mostrarToast(err?.message || 'Erro ao marcar pedido como pronto.', 'error');
    }
  }

  // Conclui uma ordem da aba "Em Produção" -> marca como Pronto, atualiza estoque de produtos acabados e relatório de produção
  async _concluirOrdemProducao(ordemId, pedidoId = '') {
    if (this._semPermissao('producao.executar')) return;
    if (this._processandoOrdem) return;

    const ordens = this._obterTodasOrdensEmProducao();
    const ordem = ordens.find(
      (o) => String(o.id) === String(ordemId) || (pedidoId && String(o.pedidoId) === String(pedidoId))
    );
    if (!ordem) return;

    this._processandoOrdem = true;
    try {
      await this.store.concluirOrdemProducao(ordem.id, ordem.pedidoId);

      // Envia unidades produzidas (ou sobra do lote da encomenda) para o estoque de produtos prontos
      if (typeof this.store.sincronizarConclusaoProducao === 'function') {
        await this.store.sincronizarConclusaoProducao({
          ...ordem,
          pularBaixaInsumos: true,
        });
      }

      // Atualiza relatório acumulado de produção no Firestore
      this.producaoService.registrarConclusaoNoRelatorio(ordem, this.relatorio);
      if (typeof this.store.salvarRelatorioProducao === 'function') {
        await this.store.salvarRelatorioProducao(this.relatorio);
      }

      this.view.mostrarToast(
        ordem.pedidoId
          ? `Pedido #${ordem.pedidoNumero || ordem.pedidoId} concluído e colocado como "Pronto"!`
          : `Lote "${ordem.receitaNome}" finalizado! ${ordem.unidadesProduzidas} ${ordem.rendimentoUnid} adicionadas ao estoque pronto.`,
        'success'
      );
    } catch (err) {
      console.error('Erro ao concluir produção:', err);
      this.view.mostrarToast(err?.message || 'Erro ao concluir produção.', 'error');
    } finally {
      this._processandoOrdem = false;
    }
  }

  // Cancela ordem da aba "Em Produção" (seja pedido ou lote avulso) e devolve os insumos ao estoque!
  async _cancelarOrdemProducao(ordemId, pedidoId = '') {
    if (this._semPermissao('producao.executar')) return;
    if (this._processandoOrdem) return;

    const ordens = this._obterTodasOrdensEmProducao();
    const ordem = ordens.find(
      (o) => String(o.id) === String(ordemId) || (pedidoId && String(o.pedidoId) === String(pedidoId))
    );
    if (!ordem) return;

    if (ordem.pedidoId) {
      return this._cancelarPedido(ordem.pedidoId);
    }

    if (
      !window.confirm(
        `Cancelar a produção de "${ordem.receitaNome}" e devolver todos os insumos ao estoque?`
      )
    ) {
      return;
    }

    this._processandoOrdem = true;
    try {
      const res = await this.store.cancelarLoteProducao(
        ordem,
        'Produção de lote cancelada pela confeiteira'
      );
      this.view.mostrarToast(
        `Produção cancelada! ${res?.devolvidos || 0} insumo(s) devolvido(s) ao estoque.`,
        'warning'
      );
    } catch (err) {
      console.error('Erro ao cancelar lote em produção:', err);
      this.view.mostrarToast(err?.message || 'Não foi possível cancelar o lote.', 'error');
    } finally {
      this._processandoOrdem = false;
    }
  }

  async _cancelarPedido(pedidoId) {
    if (this._semPermissao('encomendas.gerenciar')) return;
    const pedido = this.pedidos.find(
      (p) => String(p.id) === String(pedidoId) || String(p.docId) === String(pedidoId)
    );
    const numExibicao = pedido?.numero ?? pedido?.id ?? pedidoId;

    const motivo = window.prompt(
      `Informe o motivo para cancelar o Pedido #${numExibicao} (os itens/insumos abatidos retornarão ao estoque):`,
      'Cancelado pela confeiteira'
    );
    if (motivo === null) return;

    this._processandoOrdem = true;
    try {
      const ordens = this._obterTodasOrdensEmProducao();
      const ordemVinculada = ordens.find(
        (o) => String(o.pedidoId) === String(pedido?.docId || pedidoId) || String(o.pedidoId) === String(pedido?.id)
      );

      const res = await this.store.cancelarPedido(
        pedido?.docId || pedidoId,
        motivo.trim() || 'Cancelado pela confeiteira',
        ordemVinculada?.insumosConsumidos || []
      );
      this.view.mostrarToast(
        `Pedido #${numExibicao} cancelado! ${res?.estornou ? 'Itens/insumos devolvidos ao estoque.' : ''}`,
        'warning'
      );
    } catch (err) {
      console.error('Erro ao cancelar pedido:', err);
      this.view.mostrarToast(err?.message || 'Erro ao cancelar pedido.', 'error');
    } finally {
      this._processandoOrdem = false;
    }
  }

  renderizar() {
    const receitas = this._obterReceitasEnriquecidas();
    let encomendasAvaliadas = [];
    try {
      encomendasAvaliadas = this.producaoService.avaliarPedidosEmEncomenda(
        this.pedidos,
        receitas
      );
    } catch (err) {
      console.error('Erro ao avaliar pedidos em encomenda:', err);
    }

    const receitasParaView = [
      ...this._enriquecerLista(this.fichasBrutas),
      ...this._enriquecerLista(this._obterRascunhosSemFicha()),
    ];

    this.view.renderizarEstado({
      receitas: receitasParaView,
      categorias: this.categorias,
      encomendasAvaliadas,
      ordensEmProducao: this._obterTodasOrdensEmProducao(),
      relatorio: this._relatorioParaView(),
    });
  }

  _relatorioParaView() {
    const consumo = {};
    for (const [id, qtd] of Object.entries(this.relatorio.consumoPorInsumo || {})) {
      const nome = this.insumos.find((i) => String(i.id) === String(id))?.nome || id;
      consumo[nome] = Number(((consumo[nome] || 0) + Number(qtd || 0)).toFixed(3));
    }
    return { ...this.relatorio, consumoPorInsumo: consumo };
  }

  destruir() {
    while (this._unsubs.length > 0) {
      const fn = this._unsubs.pop();
      if (typeof fn === 'function') fn();
    }
  }
}
