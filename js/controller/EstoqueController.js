// js/controller/EstoqueController.js
import { Estoque, EstoqueFactory } from '../model/EstoqueModel.js';
import { EstoqueMateriaPrimaRepository } from '../service/EstoqueMateriaPrimaRepository.js';
import { INSUMOS_BASE, normalizarInsumoBanco } from '../model/ReceitaFactory.js';
import { irParaArquivoView } from '../rotas.js';

export class EstoqueController {
  constructor(view, store = {}) {
    this.view = view;
    this.store = store;
    this.repository = store.estoqueRepository || new EstoqueMateriaPrimaRepository();

    this.usuarioAtivo = store.usuarioAtivo || null;
    this.pode = (acao) => (typeof store.pode === 'function' ? store.pode(acao) : false);
    this.itens = (store.insumos || INSUMOS_BASE).map((i) =>
      EstoqueFactory.criarItem(normalizarInsumoBanco(i))
    );
    this.movimentos = [];
    this.filtros = { busca: '', status: 'todos' };
    this._unsubs = [];
  }

  inicializar() {
    this.view.definirUsuarioAutenticado(this.usuarioAtivo);
    this.view.definirPermissoes({
      podeEditar: this.pode('estoque.editar'),
      podeSolicitarExclusao: this.pode('exclusoes.solicitar'),
    });
    this.view.popularSelectInsumos(this.itens.map((i) => i.toJSON()));

    this.view.bindEventos({
      onSair: () => this._sair(),
      onCadastrarNovoInsumo: (dados) => this._cadastrarNovoInsumo(dados),
      onRegistrarLoteRf07: (dados) => this._registrarMovimentoRf07(dados),
      onEditarInsumo: (dados) => this._editarInsumo(dados),
      onSolicitarExclusao: (info) => this._solicitarExclusao(info),
      onFiltroAlterado: (filtros) => {
        this.filtros = filtros;
        this.renderizar();
      },
    });

    this._assinarBanco();
    this.renderizar();
  }

  _assinarBanco() {
    if (typeof this.repository.observarInsumos === 'function') {
      const unsubInsumos = this.repository.observarInsumos(
        (lista) => {
          if (Array.isArray(lista)) {
            this.itens = lista.map((i) => EstoqueFactory.criarItem(normalizarInsumoBanco(i)));
            this.view.popularSelectInsumos(this.itens.map((i) => i.toJSON()));
            this.renderizar();
          }
        },
        (err) => {
          console.warn('Erro ao observar insumos:', err);
          this.view.mostrarToast('Não foi possível carregar os insumos do Firestore.', 'error');
        }
      );
      if (typeof unsubInsumos === 'function') this._unsubs.push(unsubInsumos);
    }

    if (typeof this.repository.observarMovimentacoesRecentes === 'function') {
      const unsubMov = this.repository.observarMovimentacoesRecentes(
        (listaMov) => {
          this.movimentos = listaMov || [];
          this._renderizarHistorico();
        },
        (err) => console.warn('Erro ao observar movimentações:', err)
      );
      if (typeof unsubMov === 'function') this._unsubs.push(unsubMov);
    }
  }

  async _cadastrarNovoInsumo(dados) {
    if (!this.pode('estoque.editar')) {
      this.view.mostrarToast('Seu perfil só pode visualizar o estoque.', 'error');
      return;
    }
    try {
      const criado = await this.repository.cadastrarNovoInsumo({
        ...dados,
        responsavel: this.usuarioAtivo,
      });

      this.view.limparFormularioNovoInsumo?.();
      this.view.mostrarToast(`"${criado.nome}" cadastrado com sucesso.`, 'success');
    } catch (err) {
      this.view.mostrarToast(err?.message || 'Não foi possível cadastrar o insumo.', 'error');
    }
  }

  async _editarInsumo(dados) {
    if (!this.pode('estoque.editar')) {
      this.view.mostrarToast('Seu perfil só pode visualizar o estoque.', 'error');
      return;
    }
    try {
      await this.repository.editarInsumo({
        ...dados,
        responsavel: this.usuarioAtivo,
      });
      this.view.fecharModalEdicaoInsumo();
      this.view.mostrarToast('Dados do insumo/lote atualizados com sucesso.', 'success');
    } catch (err) {
      this.view.mostrarToast(err?.message || 'Erro ao editar insumo.', 'error');
    }
  }

  async _solicitarExclusao({ tipo = 'insumo', insumoId }) {
    if (!this.pode('exclusoes.solicitar')) {
      this.view.mostrarToast('Seu perfil não pode enviar solicitações de exclusão.', 'error');
      return;
    }
    const item = this.itens.find((i) => String(i.id) === String(insumoId));
    if (!item) return;

    const rotulo = tipo === 'lote' ? `o lote atual de "${item.nome}"` : `o insumo "${item.nome}"`;
    if (!window.confirm(`Enviar solicitação à confeiteira para excluir ${rotulo}?`)) return;
    const motivo = window.prompt('Informe o motivo para a confeiteira avaliar:', '') ?? '';

    try {
      const res = await this.store.solicitarExclusao({
        tipo,
        colecao: 'insumos',
        alvoId: item.id,
        alvoNome: item.nome,
        codigoLote: item.codigoLote || '',
        motivo,
      });
      this.view.mostrarToast(
        res?.jaExistia
          ? 'Já existe uma solicitação pendente para este item.'
          : 'Solicitação enviada à confeiteira com sucesso!',
        res?.jaExistia ? 'warning' : 'success'
      );
    } catch (err) {
      this.view.mostrarToast(err?.message || 'Erro ao solicitar exclusão.', 'error');
    }
  }

  async _registrarMovimentoRf07(dados) {
    if (!this.pode('estoque.editar')) {
      this.view.mostrarToast('Seu perfil só pode visualizar o estoque.', 'error');
      return;
    }
    try {
      const op = String(dados?.operacao || '').trim().toLowerCase();
      const obs = String(dados?.observacao || '').trim();
      if (op === 'descarte' && !obs) {
        this.view.mostrarToast(
          'Informe o motivo do descarte (ex.: vencido, avaria) no campo Observação.',
          'error'
        );
        return;
      }

      const registro = await this.repository.registrarMovimentoManualRf07({
        ...dados,
        observacao: obs,
        responsavel: this.usuarioAtivo,
      });

      this.view.limparFormularioLote();
      this.view.mostrarToast(
        `Estoque de "${registro.insumoNome}" atualizado para ${registro.saldoPosterior} ${registro.unidade}.`,
        'success'
      );
    } catch (err) {
      this.view.mostrarToast(
        err?.message || 'Não foi possível salvar a movimentação de estoque.',
        'error'
      );
    }
  }

  async _sair() {
    try {
      if (typeof this.store.sair === 'function') {
        await this.store.sair();
      }
    } finally {
      irParaArquivoView('login.html');
    }
  }

  _renderizarHistorico() {
    const formatados = this.movimentos.map((m) => {
      const op = String(m.operacao || '');
      const ehEntrada = op.startsWith('entrada') || op.startsWith('estorno');
      const ehSaida =
        op === 'descarte' ||
        op === 'baixa' ||
        op.startsWith('saida') ||
        op === 'baixa_producao';
      const sinal = ehEntrada ? '+' : ehSaida ? '-' : '=';

      return {
        dataHora: m.dataHora || '-',
        operacao: op,
        insumoNome: m.insumoNome || m.produtoNome || '-',
        movimentoFormatado: `${sinal} ${
          m.quantidadePadrao ?? m.quantidadeInformada ?? 0
        } ${m.unidade || ''}`,
        saldoFinalFormatado: `${m.saldoPosterior ?? 0} ${m.unidade || ''}`,
        validade: m.validade || m.dataValidade || '-',
        observacao: m.observacao || '-',
        responsavel: m.responsavel || 'Equipe',
      };
    });

    this.view.renderizarHistoricoMovimentacoes(formatados);
  }

  renderizar() {
    const estoque = new Estoque(this.itens);
    const alertasRf09 = estoque.verificarItensCriticos(7);

    let criticosCount = 0;
    let validadeCount = 0;
    let vencidosCount = 0;
    let regularesCount = 0;

    const linhasPreparadas = this.itens.map((item) => {
      const sit = item.obterResumoSituacao(7);
      const vencido =
        typeof sit.diasParaVencer === 'number' &&
        sit.diasParaVencer < 0 &&
        Number(item.saldoAtual ?? 0) > 0;

      if (sit.critico) criticosCount += 1;
      if (sit.alertaValidade) validadeCount += 1;
      if (vencido) vencidosCount += 1;
      if (!sit.critico && !sit.alertaValidade) regularesCount += 1;

      return {
        id: item.id,
        nome: item.nome,
        tipo: item.tipo,
        saldoAtual: item.saldoAtual,
        unidadePadrao: item.unidadePadrao,
        dataValidade: item.dataValidade || '',
        codigoLote: item.codigoLote || '',
        saldoFormatado: `${item.saldoAtual} ${item.unidadePadrao}`,
        minimoFormatado:
          item.limiteMinimo > 0 ? `${item.limiteMinimo} ${item.unidadePadrao}` : '-',
        validadeFormatada: sit.validadeTexto,
        nivel: sit.nivel,
        rotuloSituacao: sit.rotulo,
        critico: sit.critico,
        alertaValidade: sit.alertaValidade,
        vencido,
        diasParaVencer: sit.diasParaVencer,
      };
    });

    const linhasFiltradas = linhasPreparadas.filter((linha) => {
      if (
        this.filtros.busca &&
        !linha.nome.toLowerCase().includes(this.filtros.busca) &&
        !String(linha.codigoLote || '').toLowerCase().includes(this.filtros.busca)
      ) {
        return false;
      }
      if (this.filtros.status === 'critico') return linha.critico;
      if (this.filtros.status === 'validade') return linha.alertaValidade;
      if (this.filtros.status === 'vencido') return linha.vencido;
      if (this.filtros.status === 'ok') return !linha.critico && !linha.alertaValidade;
      return true;
    });

    this.view.renderizarKpis({
      total: this.itens.length,
      criticos: criticosCount,
      validade: validadeCount,
      vencidos: vencidosCount,
      regulares: regularesCount,
    });

    this.view.renderizarAlertasRf09(alertasRf09);
    this.view.renderizarTabelaInsumos(linhasFiltradas);
    this._renderizarHistorico();
  }

  destruir() {
    while (this._unsubs.length > 0) {
      const fn = this._unsubs.pop();
      if (typeof fn === 'function') fn();
    }
  }
}
