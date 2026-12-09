// js/model/EstoqueModel.js
// Padrão de Projeto: Factory Method aplicado a Itens de Estoque (Matéria-Prima e Embalagem).

const FATORES_UNIDADE = {
  kg: { base: 'g', fator: 1000 },
  g: { base: 'g', fator: 1 },
  L: { base: 'ml', fator: 1000 },
  l: { base: 'ml', fator: 1000 },
  ml: { base: 'ml', fator: 1 },
  un: { base: 'un', fator: 1 },
};

export function converterUnidadeEstoque(quantidade, deUnidade, paraUnidade) {
  const qtd = Number(quantidade || 0);
  if (!deUnidade || !paraUnidade || deUnidade === paraUnidade) return qtd;

  const origem = FATORES_UNIDADE[deUnidade] || FATORES_UNIDADE[String(deUnidade).toLowerCase()];
  const destino = FATORES_UNIDADE[paraUnidade] || FATORES_UNIDADE[String(paraUnidade).toLowerCase()];
  if (!origem || !destino || origem.base !== destino.base) return qtd;

  const emBase = qtd * origem.fator;
  return Number((emBase / destino.fator).toFixed(4));
}

// Product base
export class ItemEstoque {
  constructor(dados = {}) {
    this.id = String(dados.id ?? dados.docId ?? '');
    this.nome = String(dados.nome || 'Insumo sem nome').trim();
    this.tipo = dados.tipo === 'embalagem' ? 'embalagem' : 'materia-prima';
    this.unidadePadrao = dados.unidadePadrao || dados.unidade || 'un';
    this.saldoAtual = Number(
      dados.saldoAtual ?? dados.saldoEstoque ?? dados.estoque ?? dados.quantidade ?? 0
    );
    this.limiteMinimo = Number(dados.limiteMinimo ?? dados.estoqueMinimo ?? 0);
    this.custoPorUnidadePadrao = Number(
      dados.custoPorUnidadePadrao ?? dados.custoUnitario ?? 0
    );
    this.dataValidade = dados.dataValidade || dados.validade || '';
    this.codigoLote = String(dados.codigoLote || '').trim();
  }

  estaEmEstoqueCritico() {
    if (this.saldoAtual <= 0) return true;
    return this.limiteMinimo > 0 && this.saldoAtual <= this.limiteMinimo;
  }

  avaliarValidade(diasLimite = 7, dataReferencia = new Date()) {
    if (!this.dataValidade) {
      return { status: 'sem_data', diasRestantes: null, texto: 'Sem validade' };
    }

    const hoje = new Date(dataReferencia);
    hoje.setHours(0, 0, 0, 0);

    const dataStr = String(this.dataValidade).slice(0, 10);
    const dtVal = new Date(`${dataStr}T00:00:00`);
    if (Number.isNaN(dtVal.getTime())) {
      return { status: 'sem_data', diasRestantes: null, texto: dataStr };
    }

    const diffDias = Math.ceil((dtVal - hoje) / (1000 * 60 * 60 * 24));
    if (diffDias < 0) {
      return {
        status: 'vencido',
        diasRestantes: diffDias,
        texto: `${dataStr} (Vencido há ${Math.abs(diffDias)}d)`,
      };
    }
    if (diffDias < diasLimite) {
      return {
        status: 'proximo',
        diasRestantes: diffDias,
        texto: `${dataStr} (Vence em ${diffDias}d)`,
      };
    }
    return { status: 'ok', diasRestantes: diffDias, texto: dataStr };
  }

  obterResumoSituacao(diasLimite = 7) {
    const val = this.avaliarValidade(diasLimite);
    const critico = this.estaEmEstoqueCritico();

    if (this.saldoAtual <= 0) {
      return {
        nivel: 'critico',
        rotulo: 'Sem saldo',
        critico: true,
        alertaValidade: val.status !== 'ok' && val.status !== 'sem_data',
        validadeTexto: val.texto,
        diasParaVencer: val.diasRestantes,
      };
    }
    if (val.status === 'vencido') {
      return {
        nivel: 'critico',
        rotulo: 'Lote vencido',
        critico,
        alertaValidade: true,
        validadeTexto: val.texto,
        diasParaVencer: val.diasRestantes,
      };
    }
    if (critico && val.status === 'proximo') {
      return {
        nivel: 'critico',
        rotulo: 'Crítico + Vencendo',
        critico: true,
        alertaValidade: true,
        validadeTexto: val.texto,
        diasParaVencer: val.diasRestantes,
      };
    }
    if (critico) {
      return {
        nivel: 'alerta',
        rotulo: 'Estoque baixo',
        critico: true,
        alertaValidade: false,
        validadeTexto: val.texto,
        diasParaVencer: val.diasRestantes,
      };
    }
    if (val.status === 'proximo') {
      return {
        nivel: 'alerta',
        rotulo: `Vence em ${val.diasRestantes}d`,
        critico: false,
        alertaValidade: true,
        validadeTexto: val.texto,
        diasParaVencer: val.diasRestantes,
      };
    }
    return {
      nivel: 'ok',
      rotulo: 'Regular',
      critico: false,
      alertaValidade: false,
      validadeTexto: val.texto,
      diasParaVencer: val.diasRestantes,
    };
  }

  toJSON() {
    return {
      id: this.id,
      nome: this.nome,
      tipo: this.tipo,
      unidadePadrao: this.unidadePadrao,
      unidade: this.unidadePadrao,
      saldoAtual: this.saldoAtual,
      saldoEstoque: this.saldoAtual,
      estoque: this.saldoAtual,
      limiteMinimo: this.limiteMinimo,
      estoqueMinimo: this.limiteMinimo,
      custoPorUnidadePadrao: this.custoPorUnidadePadrao,
      custoUnitario: this.custoPorUnidadePadrao,
      dataValidade: this.dataValidade,
      validade: this.dataValidade,
      codigoLote: this.codigoLote,
    };
  }
}

// Concrete Products
export class ItemMateriaPrima extends ItemEstoque {
  constructor(dados = {}) {
    super({ ...dados, tipo: 'materia-prima' });
    this.perecivel = true;
  }
}

export class ItemEmbalagem extends ItemEstoque {
  constructor(dados = {}) {
    super({ ...dados, tipo: 'embalagem', unidadePadrao: dados.unidadePadrao || 'un' });
    this.perecivel = false;
  }
}

// Creator abstrato (Factory Method)
export class ItemEstoqueCreator {
  criarItem(_dados) {
    throw new Error('Implemente criarItem() na subclasse.');
  }

  prepararNovoCadastro(dados = {}) {
    const nome = String(dados.nome || '').trim();
    if (!nome) throw new Error('Informe o nome do insumo ou embalagem.');
    return this.criarItem({ ...dados, nome });
  }
}

// Concrete Creators
export class MateriaPrimaCreator extends ItemEstoqueCreator {
  criarItem(dados = {}) {
    return new ItemMateriaPrima(dados);
  }
}

export class EmbalagemCreator extends ItemEstoqueCreator {
  criarItem(dados = {}) {
    return new ItemEmbalagem(dados);
  }
}

export class EstoqueFactory {
  static obterCreator(tipo = 'materia-prima') {
    return tipo === 'embalagem' ? new EmbalagemCreator() : new MateriaPrimaCreator();
  }

  static criarItem(dados = {}) {
    return EstoqueFactory.obterCreator(dados.tipo).criarItem(dados);
  }
}

export class Estoque {
  constructor(itens = []) {
    this.produtos_Estoque = itens.map((i) =>
      i instanceof ItemEstoque ? i : EstoqueFactory.criarItem(i)
    );
    this.relatorios_historicos = [];
  }

  verificarDisponibilidadeItens(itensNecessarios = []) {
    return itensNecessarios.every((req) => {
      const item = this.produtos_Estoque.find(
        (i) => String(i.id) === String(req.insumoId)
      );
      return item && item.saldoAtual >= Number(req.quantidade || 0);
    });
  }

  verificarItensCriticos(diasLimite = 7) {
    const alertas = [];

    for (const item of this.produtos_Estoque) {
      if (item.estaEmEstoqueCritico()) {
        alertas.push({
          id: item.id,
          insumoId: item.id,
          nome: item.nome,
          codigoLote: item.codigoLote,
          tipo: 'estoque_minimo',
          severidade: item.saldoAtual <= 0 ? 'critico' : 'alerta',
          rotulo: item.saldoAtual <= 0 ? 'Sem saldo' : 'Estoque baixo',
          detalhe: `Saldo: ${item.saldoAtual} ${item.unidadePadrao} (mínimo: ${item.limiteMinimo} ${item.unidadePadrao})`,
        });
      }

      const val = item.avaliarValidade(diasLimite);
      if (val.status === 'vencido' && item.saldoAtual > 0) {
        alertas.push({
          id: item.id,
          insumoId: item.id,
          nome: item.nome,
          codigoLote: item.codigoLote,
          tipo: 'validade',
          severidade: 'critico',
          rotulo: 'Vencido',
          detalhe: `Lote vencido há ${Math.abs(val.diasRestantes)} dia(s) (${item.dataValidade})`,
        });
      } else if (val.status === 'proximo' && item.saldoAtual > 0) {
        alertas.push({
          id: item.id,
          insumoId: item.id,
          nome: item.nome,
          codigoLote: item.codigoLote,
          tipo: 'validade',
          severidade: 'alerta',
          rotulo: `Vence em ${val.diasRestantes}d`,
          detalhe: `Validade próxima: ${item.dataValidade}`,
        });
      }
    }

    return alertas;
  }
}
