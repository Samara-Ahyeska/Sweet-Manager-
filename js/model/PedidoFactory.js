// js/model/PedidoFactory.js
// Padrão de Projeto: Factory Method aplicado aos Itens de Pedido e Pedidos (Pronta entrega e Encomenda).

export const CATALOGO_CONFEITARIA = [
  {
    id: 1,
    codigo: 'torta_limao',
    nome: 'Torta Limão Siciliano',
    descricao: 'Massa amanteigada crocante, creme de limão siciliano e merengue leve.',
    preco: 55.0,
    preco_unidade: 55.0,
    custoProducao: 21.0,
    validade: '2026-12-16T18:00:00',
    categoria: 'Torta',
    estoque: 8,
  },
  {
    id: 2,
    codigo: 'brigadeiro_gourmet',
    nome: 'Brigadeiro Gourmet',
    descricao: 'Doce artesanal feito com chocolate nobre e granulado belga.',
    preco: 4.5,
    preco_unidade: 4.5,
    custoProducao: 1.6,
    validade: '2026-12-18T18:00:00',
    categoria: 'Doce',
    estoque: 120,
  },
  {
    id: 3,
    codigo: 'croissant_amanteigado',
    nome: 'Croissant Amanteigado',
    descricao: 'Massa folhada fermentada com manteiga extra e miolo aerado.',
    preco: 12.0,
    preco_unidade: 12.0,
    custoProducao: 4.8,
    validade: '2026-12-13T20:00:00',
    categoria: 'Folhado',
    estoque: 0,
  },
  {
    id: 4,
    codigo: 'bolo_cenoura',
    nome: 'Bolo de Cenoura',
    descricao: 'Bolo fofinho de cenoura fresca com cobertura cremosa de chocolate.',
    preco: 38.0,
    preco_unidade: 38.0,
    custoProducao: 14.2,
    validade: '2026-12-15T18:00:00',
    categoria: 'Bolo',
    estoque: 6,
  },
  {
    id: 5,
    codigo: 'cupcake_red_velvet',
    nome: 'Cupcake Red Velvet',
    descricao: 'Massa aveludada com toque de cacau e cobertura de cream cheese.',
    preco: 9.0,
    preco_unidade: 9.0,
    custoProducao: 3.4,
    validade: '2026-12-15T18:00:00',
    categoria: 'Doce',
    estoque: 24,
  },
  {
    id: 6,
    codigo: 'pao_de_mel',
    nome: 'Pão de Mel',
    descricao: 'Bolinho condimentado com mel puro, recheado e banhado em chocolate.',
    preco: 7.0,
    preco_unidade: 7.0,
    custoProducao: 2.5,
    validade: '2026-12-20T18:00:00',
    categoria: 'Doce',
    estoque: 3,
  },
];

export function obterDataLocalISO(data = new Date()) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function normalizarCatalogoEstoque(registrosEstoque = [], catalogoBase = CATALOGO_CONFEITARIA) {
  const mapaFinal = new Map();

  for (const base of catalogoBase) {
    mapaFinal.set(base.codigo, {
      ...base,
      preco: Number(base.preco ?? base.preco_unidade ?? 0),
      preco_unidade: Number(base.preco_unidade ?? base.preco ?? 0),
      custoProducao: Number(base.custoProducao ?? 0),
      estoque: Number(base.estoque ?? 0),
    });
  }

  if (Array.isArray(registrosEstoque)) {
    for (const doc of registrosEstoque) {
      if (!doc || typeof doc !== 'object') continue;
      const codigo = String(doc.codigo || doc.id || '').trim();
      if (!codigo) continue;

      const existente = mapaFinal.get(codigo);
      const nome = String(doc.nome || existente?.nome || '').trim();
      const precoRaw =
        doc.preco !== undefined && doc.preco !== null
          ? Number(doc.preco)
          : doc.preco_unidade !== undefined && doc.preco_unidade !== null
            ? Number(doc.preco_unidade)
            : existente?.preco;

      if (!nome || precoRaw === undefined || Number.isNaN(precoRaw)) continue;

      const saldoBruto = doc.quantidadeDisponivel ?? doc.estoque ?? existente?.estoque ?? 0;
      const saldoNum = Number(saldoBruto);

      mapaFinal.set(codigo, {
        ...(existente || {}),
        codigo,
        nome,
        descricao: doc.descricao || existente?.descricao || '',
        preco: precoRaw,
        preco_unidade: precoRaw,
        custoProducao: Number(doc.custoProducao ?? existente?.custoProducao ?? 0),
        validade: doc.validade || existente?.validade || null,
        categoria: doc.categoria || existente?.categoria || 'Doce',
        estoque: Number.isNaN(saldoNum) ? 0 : saldoNum,
      });
    }
  }

  return Array.from(mapaFinal.values());
}

export class ProdutoModelo {
  constructor(dados = {}) {
    this.id = Number(dados.id || 0);
    this.codigo = String(dados.codigo || '');
    this.nome = String(dados.nome || '').trim();
    this.descricao = String(dados.descricao || '').trim();
    this.categoria = String(dados.categoria || 'Doce').trim();
    this.preco_unidade = Number(dados.preco_unidade ?? dados.preco ?? 0);
    this.preco = this.preco_unidade;
    this.custoProducao = Number(dados.custoProducao ?? 0);
    this.validade = dados.validade || null;
  }

  CalcularMargemdeLucro() {
    if (this.preco_unidade <= 0) return 0;
    return Number((((this.preco_unidade - this.custoProducao) / this.preco_unidade) * 100).toFixed(2));
  }
}

// Product abstrato de Item de Pedido
export class ItemPedidoBase {
  constructor({
    produtoCodigo,
    produtoNome,
    descricao = '',
    categoria,
    quantidade,
    precoUnitario,
    custoProducao = 0,
    validade = null,
    estoqueDisponivel = 0,
    permitirExcedenteEncomenda = false,
    encomenda = false,
  }) {
    const qtdTotal = Number(quantidade);
    const estoqueDisp = Math.max(0, Number(estoqueDisponivel ?? 0));

    let qtdEstoque = 0;
    let qtdEncomenda = 0;

    if (permitirExcedenteEncomenda) {
      qtdEstoque = Math.min(qtdTotal, estoqueDisp);
      qtdEncomenda = Math.max(0, qtdTotal - qtdEstoque);
    } else if (encomenda) {
      qtdEstoque = 0;
      qtdEncomenda = qtdTotal;
    } else {
      qtdEstoque = qtdTotal;
      qtdEncomenda = 0;
    }

    this.produtoCodigo = produtoCodigo;
    this.receitaId = produtoCodigo;
    this.produtoNome = produtoNome;
    this.nome = produtoNome;
    this.descricao = descricao;
    this.categoria = categoria;
    this.quantidade = qtdTotal;
    this.qtd = qtdTotal;
    this.quantidadeEstoque = qtdEstoque;
    this.quantidadeEncomenda = qtdEncomenda;
    this.precoUnitario = Number(precoUnitario);
    this.preco_unidade = this.precoUnitario;
    this.custoProducao = Number(custoProducao);
    this.validade = validade;
    this.subtotal = Number((this.quantidade * this.precoUnitario).toFixed(2));
    this.encomenda = Boolean(encomenda) || qtdEncomenda > 0;
    this.emEncomenda = this.encomenda;
  }
}

// Concrete Products de Item de Pedido
export class ItemConfeitariaFina extends ItemPedidoBase {
  constructor(dados) {
    super(dados);
    this.embalagem = 'Caixa Térmica Reforçada';
    this.prioridade = this.encomenda ? 'Encomenda Planejada' : 'Preparo Artesanal';
  }
}

export class ItemBalcaoExpresso extends ItemPedidoBase {
  constructor(dados) {
    super(dados);
    this.embalagem = 'Embalagem Padrão Balcão';
    this.prioridade = this.encomenda ? 'Encomenda Planejada' : 'Pronta entrega';
  }
}

// Creator abstrato de Item de Pedido (Factory Method)
export class ItemPedidoCreator {
  criarItem(_dados) {
    throw new Error('Implemente criarItem() na subclasse concreta.');
  }

  construir(dados) {
    const qtdNum = Number(dados.quantidade);
    const precoNum = Number(dados.precoUnitario ?? dados.preco_unidade);

    if (!dados.produtoCodigo) {
      throw new Error('Selecione um produto da confeitaria.');
    }
    if (!Number.isInteger(qtdNum) || qtdNum <= 0) {
      throw new Error('A quantidade deve ser um número inteiro de pelo menos 1.');
    }
    if (Number.isNaN(precoNum) || precoNum <= 0) {
      throw new Error('Preço unitário inválido.');
    }

    return this.criarItem({
      ...dados,
      quantidade: qtdNum,
      precoUnitario: precoNum,
      estoqueDisponivel: dados.estoqueDisponivel ?? 0,
      permitirExcedenteEncomenda: Boolean(dados.permitirExcedenteEncomenda),
      encomenda: Boolean(dados.encomenda),
    });
  }
}

// Concrete Creators de Item de Pedido
export class ItemConfeitariaFinaCreator extends ItemPedidoCreator {
  criarItem(dados) {
    return new ItemConfeitariaFina(dados);
  }
}

export class ItemBalcaoExpressoCreator extends ItemPedidoCreator {
  criarItem(dados) {
    return new ItemBalcaoExpresso(dados);
  }
}

// Product de Pedido e subclasses concretas
export class Pedido {
  constructor({
    id = null,
    nomeCliente = '',
    clienteId = null,
    clienteTelefone = '',
    clienteEmail = '',
    tipoAtendimento = 'Pronta entrega',
    observacoes = '',
    itens = [],
    Previsao_retirada = null,
    previsaoConfeitaria = null,
  }) {
    const agora = new Date();
    this.id = id !== null ? Number(id) : null;
    this.nomeCliente = String(nomeCliente || '').trim() || 'Cliente Balcão';
    this.cliente = this.nomeCliente;
    this.clienteId = clienteId ? String(clienteId) : null;
    this.clienteTelefone = String(clienteTelefone || '').trim();
    this.clienteEmail = String(clienteEmail || '').trim();
    this.tipoAtendimento = tipoAtendimento === 'Encomenda' ? 'Encomenda' : 'Pronta entrega';
    this.observacoes = String(observacoes || '').trim();
    this.itens = Array.isArray(itens) ? [...itens] : [];
    this.data_emissao = agora.toISOString();
    this.Previsao_retirada =
      Previsao_retirada || new Date(agora.getTime() + 2 * 60 * 60 * 1000).toISOString();
    this.previsaoConfeitaria =
      previsaoConfeitaria || new Date(agora.getTime() + 90 * 60 * 1000).toISOString();
    this.contemEncomenda = this.itens.some(
      (item) => Boolean(item.encomenda) || Number(item.quantidadeEncomenda || 0) > 0
    );
    this.emEncomenda = this.tipoAtendimento === 'Encomenda' || this.contemEncomenda;
    // Se não há nenhum item de encomenda (tudo já disponível no estoque), o pedido já fica Pronto para retirada!
    const statusInicial = this.contemEncomenda ? 'Recebido' : 'Recebido';
    this.Status = statusInicial;
    this.status = statusInicial;
    this.veredito = null;
    this.vereditoRegistradoEm = null;
    this.quantidadeTotalItens = this.itens.reduce((soma, item) => soma + Number(item.quantidade), 0);
    this.valorTotal = this.calcular_total();
    this.estoqueAbatido = this.itens.some(
      (item) => Number(item.quantidadeEstoque ?? 0) > 0
    );
    this.estoqueEstornado = false;
    this.insumosAbatido = false;
    this.insumosEstornado = false;
    this.insumosAbatidos = [];
    this.motivoCancelamento = '';
    this.dataCriacao = obterDataLocalISO(agora);
    this.criadoEm = agora.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    this.horario = this.criadoEm;
  }

  calcular_total() {
    const total = Number(
      this.itens.reduce((soma, item) => soma + Number(item.subtotal || 0), 0).toFixed(2)
    );
    this.valorTotal = total;
    return total;
  }

  AtualizarStatus(novoStatus) {
    this.Status = String(novoStatus || '').trim();
    this.status = this.Status;
  }
}

export class PedidoProntaEntrega extends Pedido {
  constructor(dados) {
    super({ ...dados, tipoAtendimento: 'Pronta entrega' });
    // Itens em estoque são reservados/abatidos no ato da aceitação do pedido e já ficam prontos para entrega no balcão
    this.Status = 'Pronto';
    this.status = 'Pronto';
  }
}

export class PedidoEncomenda extends Pedido {
  constructor(dados) {
    super({ ...dados, tipoAtendimento: 'Encomenda' });
    // Se apesar de estar no modo Encomenda todos os itens saíram do estoque pronto, já fica Pronto; caso contrário aguarda produção ("Recebido")
    const precisaProduzir = this.itens.some(
      (i) => Boolean(i.encomenda) || Number(i.quantidadeEncomenda || 0) > 0
    );
    this.Status = precisaProduzir ? 'Recebido' : 'Pronto';
    this.status = this.Status;
  }
}

// Creator abstrato de Pedido (Factory Method)
export class PedidoCreator {
  criarInstanciaPedido(_dados) {
    throw new Error('Implemente criarInstanciaPedido() na subclasse concreta.');
  }

  gerarPedido(dados) {
    if (!Array.isArray(dados.itens) || dados.itens.length === 0) {
      throw new Error('Selecione ao menos um produto antes de lançar o pedido.');
    }
    if (!dados.clienteId || !String(dados.nomeCliente || '').trim()) {
      throw new Error('Selecione ou cadastre um cliente antes de lançar o pedido.');
    }
    if (
      dados.id !== null &&
      dados.id !== undefined &&
      (!Number.isInteger(Number(dados.id)) || Number(dados.id) <= 0)
    ) {
      throw new Error('Número de pedido inválido.');
    }
    return this.criarInstanciaPedido(dados);
  }
}

export class PedidoProntaEntregaCreator extends PedidoCreator {
  criarInstanciaPedido(dados) {
    return new PedidoProntaEntrega(dados);
  }
}

export class PedidoEncomendaCreator extends PedidoCreator {
  criarInstanciaPedido(dados) {
    return new PedidoEncomenda(dados);
  }
}

// Fachada Factory unificada compatível com os controllers
export class PedidoFactory {
  static criarProduto(dados) {
    return new ProdutoModelo(dados);
  }

  static obterItemCreator(categoria) {
    const cat = String(categoria || '').trim().toLowerCase();
    if (cat === 'bolo' || cat === 'bolos' || cat === 'torta' || cat === 'tortas') {
      return new ItemConfeitariaFinaCreator();
    }
    return new ItemBalcaoExpressoCreator();
  }

  static criarItemPedido(dados) {
    const creator = PedidoFactory.obterItemCreator(dados?.categoria);
    return creator.construir(dados);
  }

  static obterPedidoCreator(tipoAtendimento, itens = []) {
    const temEncomenda =
      tipoAtendimento === 'Encomenda' ||
      (Array.isArray(itens) &&
        itens.some((i) => Boolean(i.encomenda) || Number(i.quantidadeEncomenda || 0) > 0));

    return temEncomenda ? new PedidoEncomendaCreator() : new PedidoProntaEntregaCreator();
  }

  static criarPedido(dados) {
    const creator = PedidoFactory.obterPedidoCreator(dados?.tipoAtendimento, dados?.itens);
    return creator.gerarPedido(dados);
  }
}
