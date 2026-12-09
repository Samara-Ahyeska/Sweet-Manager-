// js/model/ProducaoFactory.js
// Padrão de Projeto: Factory Method aplicado às Ordens/Lotes em Produção (persistidos no Firestore).

// Product base
export class OrdemProducao {
  constructor({
    id = '',
    origem = 'avulso', // 'pedido' | 'avulso'
    pedidoId = null,
    pedidoNumero = null,
    clienteNome = '',
    receitaId = '',
    receitaNome = '',
    produtoNomeLimpo = '',
    rendimentoUnid = 'unid.',
    lotes = 1,
    quantidadePedida = 0,
    unidadesProduzidas = 0,
    sobraEstoque = 0,
    custoTotal = 0,
    receitaEsperada = 0,
    lucroBruto = 0,
    margem = 0,
    itensResumo = [],
    insumosConsumidos = [],
    status = 'Em produção',
    iniciadoEm = null,
    iniciadoPor = '',
  } = {}) {
    this.id = String(id || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    this.origem = origem;
    this.pedidoId = pedidoId !== null && pedidoId !== undefined && pedidoId !== '' ? String(pedidoId) : null;
    this.pedidoNumero = pedidoNumero ?? this.pedidoId;
    this.clienteNome = String(clienteNome || '').trim();
    this.receitaId = String(receitaId || '').trim();
    this.receitaNome = String(receitaNome || produtoNomeLimpo || 'Produção').trim();
    this.produtoNomeLimpo = String(produtoNomeLimpo || receitaNome || 'Produto').trim();
    this.rendimentoUnid = String(rendimentoUnid || 'unid.').trim();
    this.lotes = Math.max(1, Number(lotes || 1));
    this.quantidadePedida = Math.max(0, Number(quantidadePedida || 0));
    this.unidadesProduzidas = Math.max(1, Number(unidadesProduzidas || 1));
    this.sobraEstoque = Math.max(0, Number(sobraEstoque ?? 0));
    this.custoTotal = Number(Number(custoTotal || 0).toFixed(2));
    this.receitaEsperada = Number(Number(receitaEsperada || 0).toFixed(2));
    this.lucroBruto = Number(Number(lucroBruto ?? this.receitaEsperada - this.custoTotal).toFixed(2));
    this.margem = Number(margem || 0);
    this.itensResumo = Array.isArray(itensResumo) ? itensResumo : [];
    this.insumosConsumidos = Array.isArray(insumosConsumidos) ? insumosConsumidos : [];
    this.status = status; // 'Em produção' | 'Pronto' | 'Cancelado'
    this.iniciadoEm = iniciadoEm || new Date().toISOString();
    this.iniciadoPor = String(iniciadoPor || 'Confeiteira');
    this.insumosJaBaixadosNoInicio = true;
  }

  toJSON() {
    return {
      id: this.id,
      origem: this.origem,
      pedidoId: this.pedidoId,
      pedidoNumero: this.pedidoNumero,
      clienteNome: this.clienteNome,
      receitaId: this.receitaId,
      receitaNome: this.receitaNome,
      produtoNomeLimpo: this.produtoNomeLimpo,
      rendimentoUnid: this.rendimentoUnid,
      lotes: this.lotes,
      quantidadePedida: this.quantidadePedida,
      unidadesProduzidas: this.unidadesProduzidas,
      sobraEstoque: this.sobraEstoque,
      custoTotal: this.custoTotal,
      receitaEsperada: this.receitaEsperada,
      lucroBruto: this.lucroBruto,
      margem: this.margem,
      itensResumo: this.itensResumo,
      insumosConsumidos: this.insumosConsumidos,
      status: this.status,
      iniciadoEm: this.iniciadoEm,
      iniciadoPor: this.iniciadoPor,
      insumosJaBaixadosNoInicio: this.insumosJaBaixadosNoInicio,
    };
  }
}

// Concrete Products
export class OrdemProducaoPedido extends OrdemProducao {
  constructor(dados = {}) {
    super({ ...dados, origem: 'pedido' });
  }
}

export class OrdemProducaoAvulsa extends OrdemProducao {
  constructor(dados = {}) {
    super({
      ...dados,
      origem: 'avulso',
      pedidoId: null,
      quantidadePedida: 0,
      sobraEstoque: dados.unidadesProduzidas,
    });
  }
}

// Creator abstrato (Factory Method GoF)
export class OrdemProducaoCreator {
  criarOrdem(_dados) {
    throw new Error('Implemente criarOrdem() na subclasse concreta.');
  }
}

export class OrdemProducaoPedidoCreator extends OrdemProducaoCreator {
  criarOrdem({ avaliacaoPedido, receitas = [], responsavel = null }) {
    const { pedido, itensAvaliados = [], consumoConsolidado = [] } = avaliacaoPedido;
    const pedidoId = String(pedido.docId || pedido.id);
    const numero = pedido.numero ?? pedido.id;

    let totalLotes = 0;
    let totalUnidadesProduzidas = 0;
    let totalQuantidadePedida = 0;
    let totalReceitaEsperada = 0;

    const itensResumo = itensAvaliados.map((item) => {
      const rec = receitas.find((r) => String(r.id) === String(item.receitaEncontradaId));
      const lotes = Math.max(1, Number(item.lotesNecessarios || 1));
      const rend = Math.max(1, Number(rec?.rendimentoQtd || item.quantidade || 1));
      const produzidas = lotes * rend;
      const pedidas = Math.max(1, Number(item.quantidade || 1));
      const sobra = Math.max(0, produzidas - pedidas);
      const precoUnit = Number(rec?.precoUnitario || item.precoUnitario || 0);

      totalLotes += lotes;
      totalUnidadesProduzidas += produzidas;
      totalQuantidadePedida += pedidas;
      totalReceitaEsperada += Number((produzidas * precoUnit).toFixed(2));

      return {
        receitaId: rec?.id || item.receitaEncontradaId || '',
        nome: rec?.nome || item.nome || 'Produto',
        lotes,
        quantidadePedida: pedidas,
        unidadesProduzidas: produzidas,
        sobraEstoque: sobra,
        unidade: rec?.rendimentoUnid || item.unidade || 'unid.',
      };
    });

    const custoTotal = Number(
      consumoConsolidado.reduce((s, c) => s + Number(c.custoEstimado || 0), 0).toFixed(2)
    );
    const lucroBruto = Number((totalReceitaEsperada - custoTotal).toFixed(2));
    const margem =
      totalReceitaEsperada > 0
        ? Math.round(((totalReceitaEsperada - custoTotal) / totalReceitaEsperada) * 100)
        : 0;

    const primeiro = itensResumo[0] || {};
    const tituloItens = itensResumo.map((i) => `${i.quantidadePedida}× ${i.nome}`).join(', ');

    return new OrdemProducaoPedido({
      id: `ped_${pedidoId}`,
      pedidoId,
      pedidoNumero: numero,
      clienteNome: pedido.cliente || pedido.nomeCliente || 'Cliente',
      receitaId: primeiro.receitaId || '',
      receitaNome: `Pedido #${numero} · ${tituloItens || primeiro.nome || 'Encomenda'}`,
      produtoNomeLimpo: primeiro.nome || 'Encomenda',
      rendimentoUnid: primeiro.unidade || 'unid.',
      lotes: totalLotes || 1,
      quantidadePedida: totalQuantidadePedida,
      unidadesProduzidas: totalUnidadesProduzidas || totalQuantidadePedida || 1,
      sobraEstoque: Math.max(0, totalUnidadesProduzidas - totalQuantidadePedida),
      custoTotal,
      receitaEsperada: totalReceitaEsperada,
      lucroBruto,
      margem,
      itensResumo,
      insumosConsumidos: consumoConsolidado.map((c) => ({
        insumoId: c.insumoId,
        nome: c.nome,
        unidadeConsumo: c.unidadePadrao || c.unidadeConsumo,
        quantidadeConsumida: c.quantidadeConsumida,
      })),
      iniciadoPor: responsavel?.nome || 'Confeiteira',
    });
  }
}

export class OrdemProducaoAvulsaCreator extends OrdemProducaoCreator {
  criarOrdem({ receita, lotes = 1, responsavel = null }) {
    const qtdLotes = Math.max(1, Math.floor(Number(lotes || 1)));
    const sim = receita.simularLotes(qtdLotes);
    if (!sim.podeProduzir) {
      throw new Error(`Insumos insuficientes para produzir ${qtdLotes} lote(s) de "${receita.nome}".`);
    }

    return new OrdemProducaoAvulsa({
      id: `lote_${receita.id}_${Date.now()}`,
      receitaId: receita.id,
      receitaNome: `${receita.nome} (${qtdLotes} ${qtdLotes === 1 ? 'lote' : 'lotes'})`,
      produtoNomeLimpo: receita.nome,
      rendimentoUnid: receita.rendimentoUnid,
      lotes: qtdLotes,
      unidadesProduzidas: sim.unidadesProduzidas,
      sobraEstoque: sim.unidadesProduzidas,
      custoTotal: sim.custoTotal,
      receitaEsperada: sim.receitaEsperada,
      lucroBruto: sim.lucroBruto,
      margem: sim.margem,
      itensResumo: [
        {
          receitaId: receita.id,
          nome: receita.nome,
          lotes: qtdLotes,
          quantidadePedida: 0,
          unidadesProduzidas: sim.unidadesProduzidas,
          sobraEstoque: sim.unidadesProduzidas,
          unidade: receita.rendimentoUnid,
        },
      ],
      insumosConsumidos: sim.insumos.map((i) => ({
        insumoId: i.insumoId,
        nome: i.nome,
        unidadeConsumo: i.unidadeExibicao || i.unidadePadrao,
        quantidadeConsumida: i.consumoNecessario,
      })),
      iniciadoPor: responsavel?.nome || 'Confeiteira',
    });
  }
}

export class ProducaoFactory {
  static criarDePedido(avaliacaoPedido, receitas = [], responsavel = null) {
    return new OrdemProducaoPedidoCreator().criarOrdem({ avaliacaoPedido, receitas, responsavel });
  }

  static criarDeLoteAvulso(receita, lotes = 1, responsavel = null) {
    return new OrdemProducaoAvulsaCreator().criarOrdem({ receita, lotes, responsavel });
  }

  static reidratar(dados = {}) {
    return dados.origem === 'pedido' || dados.pedidoId
      ? new OrdemProducaoPedido(dados)
      : new OrdemProducaoAvulsa(dados);
  }
}
