// js/model/ReceitaFactory.js
// Padrão de Projeto: Factory Method aplicado às Receitas e Fichas Técnicas por Categoria.

export const INSUMOS_BASE = [
  { id: 'farinha_de_trigo', nome: 'Farinha de trigo', tipo: 'materia-prima', unidadePadrao: 'g', custoPorUnidadePadrao: 0.005, saldoEstoque: 12500, estoqueMinimo: 2000, validade: '2027-04-15' },
  { id: 'chocolate_70', nome: 'Chocolate 70%', tipo: 'materia-prima', unidadePadrao: 'g', custoPorUnidadePadrao: 0.04, saldoEstoque: 3200, estoqueMinimo: 800, validade: '2027-03-20' },
  { id: 'manteiga', nome: 'Manteiga', tipo: 'materia-prima', unidadePadrao: 'g', custoPorUnidadePadrao: 0.032, saldoEstoque: 1500, estoqueMinimo: 1600, validade: '2027-02-10' },
  { id: 'ovos', nome: 'Ovos', tipo: 'materia-prima', unidadePadrao: 'un', custoPorUnidadePadrao: 0.9, saldoEstoque: 30, estoqueMinimo: 12, validade: '2027-01-14' },
  { id: 'acucar_refinado', nome: 'Açúcar refinado', tipo: 'materia-prima', unidadePadrao: 'g', custoPorUnidadePadrao: 0.0045, saldoEstoque: 8000, estoqueMinimo: 1500, validade: '2027-08-01' },
  { id: 'leite', nome: 'Leite', tipo: 'materia-prima', unidadePadrao: 'ml', custoPorUnidadePadrao: 0.0045, saldoEstoque: 2000, estoqueMinimo: 1000, validade: '2027-01-25' },
  { id: 'fermento', nome: 'Fermento químico', tipo: 'materia-prima', unidadePadrao: 'g', custoPorUnidadePadrao: 0.04, saldoEstoque: 180, estoqueMinimo: 100, validade: '2027-05-10' },
  { id: 'morangos', nome: 'Morangos frescos', tipo: 'materia-prima', unidadePadrao: 'g', custoPorUnidadePadrao: 0.024, saldoEstoque: 2600, estoqueMinimo: 500, validade: '2026-12-20' },
  { id: 'creme_leite', nome: 'Creme de leite', tipo: 'materia-prima', unidadePadrao: 'ml', custoPorUnidadePadrao: 0.012, saldoEstoque: 2400, estoqueMinimo: 600, validade: '2027-01-18' },
  { id: 'mel_puro', nome: 'Mel puro', tipo: 'materia-prima', unidadePadrao: 'g', custoPorUnidadePadrao: 0.028, saldoEstoque: 1800, estoqueMinimo: 400, validade: '2027-09-30' },
  { id: 'especiarias', nome: 'Mix de especiarias', tipo: 'materia-prima', unidadePadrao: 'g', custoPorUnidadePadrao: 0.035, saldoEstoque: 600, estoqueMinimo: 150, validade: '2027-06-20' },
  { id: 'caixa_bolo_12f', nome: 'Caixa para bolo (12 fatias)', tipo: 'embalagem', unidadePadrao: 'un', custoPorUnidadePadrao: 4.5, saldoEstoque: 40, estoqueMinimo: 10, validade: '2028-01-01' },
  { id: 'caixa_torta_10f', nome: 'Caixa para torta (10 fatias)', tipo: 'embalagem', unidadePadrao: 'un', custoPorUnidadePadrao: 4.2, saldoEstoque: 35, estoqueMinimo: 10, validade: '2028-01-01' },
  { id: 'saquinho_pao_mel', nome: 'Saquinho individual pão de mel', tipo: 'embalagem', unidadePadrao: 'un', custoPorUnidadePadrao: 0.35, saldoEstoque: 300, estoqueMinimo: 50, validade: '2028-01-01' },
];

export const RECEITAS_INICIAIS = [
  {
    id: 'bolo_chocolate_belga',
    nome: 'Bolo de chocolate belga',
    descricao: 'Bolo artesanal com chocolate 70%, massa úmida e caixa para 12 fatias.',
    categoria: 'Bolos',
    rendimentoQtd: 12,
    rendimentoUnid: 'fatias',
    tempoExecucao: '1h20',
    precoUnitario: 7.5,
    margemAlvo: 61,
    validade: '2026-12-20',
    alertaReposicao: '',
    ingredientes: [
      { insumoId: 'farinha_de_trigo', tipo: 'materia-prima', quantidade: 300, unidade: 'g' },
      { insumoId: 'chocolate_70', tipo: 'materia-prima', quantidade: 200, unidade: 'g' },
      { insumoId: 'manteiga', tipo: 'materia-prima', quantidade: 150, unidade: 'g' },
      { insumoId: 'ovos', tipo: 'materia-prima', quantidade: 4, unidade: 'un' },
      { insumoId: 'acucar_refinado', tipo: 'materia-prima', quantidade: 250, unidade: 'g' },
      { insumoId: 'leite', tipo: 'materia-prima', quantidade: 200, unidade: 'ml' },
      { insumoId: 'fermento', tipo: 'materia-prima', quantidade: 10, unidade: 'g' },
      { insumoId: 'caixa_bolo_12f', tipo: 'embalagem', quantidade: 1, unidade: 'un' },
    ],
    modoPreparo:
      '1. Pré-aqueça o forno a 180°C. Unte e enfarinhe uma forma.\n2. Derreta o chocolate com a manteiga em banho-maria.\n3. Bata ovos com açúcar até dobrar de volume.\n4. Misture todos os ingredientes e asse por 40 minutos.',
  },
  {
    id: 'torta_de_morango',
    nome: 'Torta de morango',
    descricao: 'Torta de 10 fatias com base amanteigada, creme e morangos frescos.',
    categoria: 'Tortas',
    rendimentoQtd: 10,
    rendimentoUnid: 'fatias',
    tempoExecucao: '1h10',
    precoUnitario: 7.5,
    margemAlvo: 62,
    validade: '2026-12-18',
    alertaReposicao: '',
    ingredientes: [
      { insumoId: 'farinha_de_trigo', tipo: 'materia-prima', quantidade: 260, unidade: 'g' },
      { insumoId: 'manteiga', tipo: 'materia-prima', quantidade: 120, unidade: 'g' },
      { insumoId: 'ovos', tipo: 'materia-prima', quantidade: 2, unidade: 'un' },
      { insumoId: 'acucar_refinado', tipo: 'materia-prima', quantidade: 180, unidade: 'g' },
      { insumoId: 'creme_leite', tipo: 'materia-prima', quantidade: 400, unidade: 'ml' },
      { insumoId: 'morangos', tipo: 'materia-prima', quantidade: 500, unidade: 'g' },
      { insumoId: 'caixa_torta_10f', tipo: 'embalagem', quantidade: 1, unidade: 'un' },
    ],
    modoPreparo:
      '1. Prepare a massa amanteigada e asse até dourar.\n2. Prepare o creme de confeiteiro com creme de leite e açúcar.\n3. Finalize com morangos frescos selecionados sobre a base fria.',
  },
  {
    id: 'pao_de_mel_recheado',
    nome: 'Pão de mel recheado',
    descricao: 'Pães de mel com especiarias e cobertura de chocolate embalados individualmente.',
    categoria: 'Pães',
    rendimentoQtd: 20,
    rendimentoUnid: 'unid.',
    tempoExecucao: '45min',
    precoUnitario: 6.5,
    margemAlvo: 64,
    validade: '2026-12-25',
    alertaReposicao: '',
    ingredientes: [
      { insumoId: 'farinha_de_trigo', tipo: 'materia-prima', quantidade: 350, unidade: 'g' },
      { insumoId: 'mel_puro', tipo: 'materia-prima', quantidade: 220, unidade: 'g' },
      { insumoId: 'chocolate_70', tipo: 'materia-prima', quantidade: 250, unidade: 'g' },
      { insumoId: 'especiarias', tipo: 'materia-prima', quantidade: 15, unidade: 'g' },
      { insumoId: 'fermento', tipo: 'materia-prima', quantidade: 12, unidade: 'g' },
      { insumoId: 'saquinho_pao_mel', tipo: 'embalagem', quantidade: 20, unidade: 'un' },
    ],
    modoPreparo:
      '1. Misture mel puro, especiarias e ingredientes secos até obter massa homogênea.\n2. Asse em formas individuais e, após esfriar, banhe no chocolate derretido.',
  },
];

export const PEDIDOS_INICIAIS = [];

export const RELATORIO_INICIAL = {
  custoTotalProduzido: 0,
  totalUnidadesRetornadas: 0,
  aproveitamentoPercentual: 100,
  receitaTotalGerada: 0,
  consumoPorInsumo: {},
  producoesPorReceita: {},
  historico: [],
};

export function slugificarChave(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

const ALIASES_INSUMOS = {
  farinha_trigo: ['farinha de trigo', 'farinha_de_trigo', 'farinha_trigo', 'farinha'],
  farinha_de_trigo: ['farinha de trigo', 'farinha_de_trigo', 'farinha_trigo', 'farinha'],
  mel_puro: ['mel puro', 'mel_puro', 'mel'],
  chocolate_70: ['chocolate 70', 'chocolate_70', 'chocolate_amargo', 'chocolate'],
  especiarias: ['mix de especiarias', 'especiarias'],
  fermento: ['fermento quimico', 'fermento_quimico', 'fermento'],
  saquinho_pao_mel: ['saquinho individual pao de mel', 'saquinho_pao_mel', 'saquinho'],
};

export function encontrarInsumoCorrespondente(listaInsumos, insumoIdAlvo) {
  const alvoId = String(insumoIdAlvo || '').trim();
  const alvoSlug = slugificarChave(alvoId);
  const aliases = (ALIASES_INSUMOS[alvoSlug] || []).map(slugificarChave);

  const direto = listaInsumos.find((item) => {
    const idStr = String(item.id || '').trim();
    const idSlug = slugificarChave(idStr);
    const nomeSlug = slugificarChave(item.nome);
    return (
      idStr === alvoId ||
      idSlug === alvoSlug ||
      nomeSlug === alvoSlug ||
      aliases.includes(nomeSlug) ||
      aliases.includes(idSlug)
    );
  });
  if (direto) return direto;

  if (alvoSlug) {
    return listaInsumos.find((item) => {
      const nomeSlug = slugificarChave(item.nome);
      return (
        nomeSlug.includes(alvoSlug) ||
        alvoSlug.includes(nomeSlug) ||
        aliases.some((a) => nomeSlug.includes(a) || a.includes(nomeSlug))
      );
    });
  }

  return undefined;
}

export function converterParaUnidadePadrao(quantidade, unidadeInformada, unidadePadrao) {
  const qtd = Number(quantidade || 0);
  if (Number.isNaN(qtd) || qtd <= 0) return 0;

  const un = String(unidadeInformada || unidadePadrao || '').toLowerCase().trim();
  const padrao = String(unidadePadrao || '').toLowerCase().trim();

  if (un === padrao) return qtd;
  if ((un === 'kg' || un === 'l') && (padrao === 'g' || padrao === 'ml')) {
    return qtd * 1000;
  }
  if ((un === 'g' || un === 'ml') && (padrao === 'kg' || padrao === 'l')) {
    return qtd / 1000;
  }
  return qtd;
}

export function formatarQuantidadeUnidade(qtdPadrao, unidadePadrao) {
  const valor = Number(qtdPadrao || 0);
  const un = String(unidadePadrao || 'un').trim();
  if (un === 'g' && valor >= 1000) {
    return `${Number((valor / 1000).toFixed(2)).toLocaleString('pt-BR')}kg`;
  }
  if (un === 'ml' && valor >= 1000) {
    return `${Number((valor / 1000).toFixed(2)).toLocaleString('pt-BR')}L`;
  }
  if (un === 'un') {
    return `${Number(valor.toFixed(2)).toLocaleString('pt-BR')} un.`;
  }
  return `${Number(valor.toFixed(2)).toLocaleString('pt-BR')}${un}`;
}

export function calcularPrecoUnitarioPorMargem(custoUnitario, margemPercentual) {
  const custo = Math.max(0, Number(custoUnitario || 0));
  const margem = Math.min(95, Math.max(0, Number(margemPercentual || 0)));
  if (margem >= 100) return custo;
  const divisor = 1 - margem / 100;
  if (divisor <= 0) return custo;
  return Number((custo / divisor).toFixed(2));
}

export function normalizarInsumoBanco(insumo) {
  const saldoBruto =
    insumo?.saldoAtual ?? insumo?.saldoEstoque ?? insumo?.estoque ?? insumo?.quantidade ?? 0;
  const custoBruto =
    insumo?.custoPorUnidadePadrao ?? insumo?.custoUnitario ?? 0;
  const minimoBruto =
    insumo?.limiteMinimo ?? insumo?.estoqueMinimo ?? 0;
  const unidade = insumo?.unidadePadrao || insumo?.unidade || 'un';
  const nomeBruto = String(insumo?.nome || insumo?.id || '');
  const ehEmbalagem =
    insumo?.tipo === 'embalagem' ||
    /caixa|embalagem|saquinho|pote|fita|sacola|forma descartavel/i.test(nomeBruto);
  const tipo = ehEmbalagem ? 'embalagem' : 'materia-prima';

  const saldo = Number(saldoBruto);
  const custo = Number(custoBruto);
  const minimo = Number(minimoBruto);

  return {
    ...insumo,
    id: String(insumo?.id || insumo?.docId || ''),
    nome: nomeBruto,
    tipo,
    unidadePadrao: unidade,
    unidade,
    custoPorUnidadePadrao: Number.isFinite(custo) ? custo : 0,
    custoUnitario: Number.isFinite(custo) ? custo : 0,
    saldoEstoque: Number.isFinite(saldo) ? saldo : 0,
    saldoAtual: Number.isFinite(saldo) ? saldo : 0,
    estoque: Number.isFinite(saldo) ? saldo : 0,
    quantidade: Number.isFinite(saldo) ? saldo : 0,
    estoqueMinimo: Number.isFinite(minimo) ? minimo : 0,
    limiteMinimo: Number.isFinite(minimo) ? minimo : 0,
    validade: insumo?.dataValidade || insumo?.validade || null,
    dataValidade: insumo?.dataValidade || insumo?.validade || '',
    codigoLote: String(insumo?.codigoLote || '').trim(),
  };
}

export function normalizarPedidoBanco(pedido) {
  const brutoItens = Array.isArray(pedido?.produtos)
    ? pedido.produtos
    : Array.isArray(pedido?.itens)
      ? pedido.itens
      : [];

  return {
    ...pedido,
    id: String(pedido?.id || pedido?.docId || ''),
    cliente: String(pedido?.cliente || pedido?.nomeCliente || 'Cliente Balcão'),
    horario: String(pedido?.horario || pedido?.criadoEm || '--:--'),
    status: String(pedido?.status || pedido?.Status || 'Recebido'),
    Status: String(pedido?.Status || pedido?.status || 'Recebido'),
    data_emissao: pedido?.data_emissao || null,
    Previsao_retirada: pedido?.Previsao_retirada || null,
    previsaoConfeitaria: pedido?.previsaoConfeitaria || null,
    veredito: pedido?.veredito ?? null,
    produtos: brutoItens.map((item) => ({
      ...item,
      receitaId: String(item.receitaId || item.fichaId || item.produtoCodigo || item.produtoId || item.id || ''),
      nome: String(item.nome || item.nomeProduto || item.produtoNome || item.receitaId || ''),
      quantidade: Math.max(1, Number(item.quantidadeEncomenda || item.quantidade || item.qtd || 1)),
      quantidadeTotalPedido: Math.max(1, Number(item.quantidade ?? item.qtd ?? 1)),
      unidade: item.unidade || 'unid.',
      emEncomenda: Boolean(item.emEncomenda ?? item.encomenda ?? true),
    })),
  };
}

// Product base de Receita / Ficha Técnica
export class ReceitaModelo {
  constructor(dados, catalogoInsumos = INSUMOS_BASE) {
    this.id = String(dados.id || dados.receitaId || '');
    this.receitaId = this.id;
    this.nome = String(dados.nome || dados.nomeProduto || '').trim();
    this.nomeProduto = this.nome;
    this.descricao = String(dados.descricao || '').trim();
    this.categoria = dados.categoria || 'Bolos';
    this.validade = dados.validade || null;
    this.rendimentoQtd = Math.max(1, Number(dados.rendimentoQtd ?? dados.rendimento?.quantidade ?? 1));
    this.rendimentoUnid = dados.rendimentoUnid ?? dados.rendimento?.unidade ?? 'unid.';
    this.rendimento = {
      quantidade: this.rendimentoQtd,
      unidade: this.rendimentoUnid,
    };
    this.tempoExecucao = String(dados.tempoExecucao || '45min').trim();
    this.alertaReposicaoManual = String(dados.alertaReposicao || '').trim();
    this.modoPreparo = String(dados.modoPreparo || '').trim();
    this.margemAlvo = dados.margemAlvo ?? 60;

    const origemItens = Array.isArray(dados.ingredientes)
      ? dados.ingredientes
      : Array.isArray(dados.composicao)
        ? dados.composicao
        : [];

    this.ingredientes = origemItens.map((item) => ({
      insumoId: item.insumoId || item.id,
      tipo: item.tipo === 'embalagem' ? 'embalagem' : 'materia-prima',
      quantidade: Number(item.quantidade ?? item.quantidadePorLote ?? 0),
      unidade: item.unidade || 'g',
    }));

    const listaInsumos =
      Array.isArray(catalogoInsumos) && catalogoInsumos.length > 0
        ? catalogoInsumos.map(normalizarInsumoBanco)
        : INSUMOS_BASE.map(normalizarInsumoBanco);

    this.ingredientesDetalhados = this.ingredientes.map((ing) => {
      const insumoRef =
        encontrarInsumoCorrespondente(listaInsumos, ing.insumoId) ||
        normalizarInsumoBanco({
          id: ing.insumoId,
          nome: ing.nome || ing.insumoId,
          tipo: ing.tipo,
          unidadePadrao: ing.unidade || 'g',
          custoPorUnidadePadrao: Number(ing.custoUnitario || 0.01),
          saldoEstoque: 0,
        });

      const qtdInformada = Math.max(0, Number(ing.quantidade || 0));
      const unidadeInformada = ing.unidade || insumoRef.unidadePadrao;
      const unidadeEstoque = insumoRef.unidadePadrao || 'g';

      const saldoBrutoEstoque = Number(
        insumoRef.saldoAtual ?? insumoRef.saldoEstoque ?? 0
      );
      const minimoBrutoEstoque = Number(
        insumoRef.limiteMinimo ?? insumoRef.estoqueMinimo ?? 0
      );
      const saldoConvertidoParaReceita = converterParaUnidadePadrao(
        saldoBrutoEstoque,
        unidadeEstoque,
        unidadeInformada
      );

      const qtdPadrao = converterParaUnidadePadrao(
        qtdInformada,
        unidadeInformada,
        unidadeEstoque
      );
      const custoInsumo = Number(
        (qtdPadrao * Number(insumoRef.custoPorUnidadePadrao || 0)).toFixed(2)
      );

      const estoqueBaixoAlerta =
        minimoBrutoEstoque > 0 && saldoBrutoEstoque <= minimoBrutoEstoque;

      const lotesMaximosInsumo =
        qtdInformada > 0 ? Math.floor(saldoConvertidoParaReceita / qtdInformada) : 999;

      return {
        insumoId: insumoRef.id,
        nome: insumoRef.nome,
        tipo: insumoRef.tipo || ing.tipo || 'materia-prima',
        quantidadeInformada: qtdInformada,
        quantidadePorLote: qtdInformada,
        unidadeInformada,
        unidade: unidadeInformada,
        unidadePadrao: unidadeEstoque,
        quantidadePadrao: qtdPadrao,
        custoInsumo,
        custoUnitario: insumoRef.custoPorUnidadePadrao,
        saldoEstoque: saldoConvertidoParaReceita,
        saldoNaUnidadeEstoque: saldoBrutoEstoque,
        estoqueMinimoNaUnidadeEstoque: minimoBrutoEstoque,
        estoqueBaixoAlerta,
        lotesMaximosInsumo,
        suficienteParaLote: saldoConvertidoParaReceita >= qtdInformada,
      };
    });

    this.composicao = this.ingredientesDetalhados;

    // Calcula quantos lotes completos o estoque atual comporta
    if (this.ingredientesDetalhados.length === 0) {
      this.maxLotesProduziveis = 0;
    } else {
      this.maxLotesProduziveis = Math.max(
        0,
        Math.min(...this.ingredientesDetalhados.map((i) => i.lotesMaximosInsumo))
      );
    }

    // Gera alerta automático de reposição para itens com estoque baixo (igual ao protótipo!)
    const itensEstoqueBaixo = this.ingredientesDetalhados.filter(
      (i) => i.estoqueBaixoAlerta || !i.suficienteParaLote
    );
    if (this.alertaReposicaoManual) {
      this.alertaReposicao = this.alertaReposicaoManual;
    } else if (itensEstoqueBaixo.length > 0) {
      const nomes = itensEstoqueBaixo.map((i) => i.nome).join(', ');
      this.alertaReposicao = `${nomes} com estoque baixo — pedido de reposição sugerido`;
    } else {
      this.alertaReposicao = '';
    }

    this.custoTotal = Number(
      this.ingredientesDetalhados
        .reduce((soma, item) => soma + item.custoInsumo, 0)
        .toFixed(2)
    );
    this.custoTotalLote = this.custoTotal;
    this.custoUnitario = Number((this.custoTotal / this.rendimentoQtd).toFixed(2));
    this.custoProducao = this.custoUnitario;

    const precoSugerido = calcularPrecoUnitarioPorMargem(
      this.custoUnitario,
      this.margemAlvo
    );
    const precoInformado = Number(dados.precoUnitario);
    this.precoUnitario =
      !Number.isNaN(precoInformado) && precoInformado > 0
        ? Number(precoInformado.toFixed(2))
        : precoSugerido;
    this.preco_unidade = this.precoUnitario;

    this.receitaEsperada = Number((this.precoUnitario * this.rendimentoQtd).toFixed(2));
    this.lucroBruto = Number((this.receitaEsperada - this.custoTotal).toFixed(2));
    this.margemLucro = this.CalcularMargemdeLucro();

    const semSaldo = this.ingredientesDetalhados.some((i) => i.saldoEstoque <= 0);
    const insuficiente = this.ingredientesDetalhados.some((i) => !i.suficienteParaLote);

    if (semSaldo) {
      this.statusDisponibilidade = 'Sem estoque';
    } else if (insuficiente) {
      this.statusDisponibilidade = 'Estoque baixo';
    } else {
      this.statusDisponibilidade = 'Produzível';
    }
  }

  CalcularMargemdeLucro() {
    if (this.receitaEsperada <= 0) return 0;
    return Math.round(((this.receitaEsperada - this.custoTotal) / this.receitaEsperada) * 100);
  }

  simularLotes(lotes = 1) {
    const qtdLotes = Math.max(1, Math.floor(Number(lotes || 1)));
    const unidadesProduzidas = this.rendimentoQtd * qtdLotes;
    const custoTotalLote = Number((this.custoTotal * qtdLotes).toFixed(2));
    const receitaEsperadaLote = Number((this.receitaEsperada * qtdLotes).toFixed(2));
    const lucroBrutoLote = Number((receitaEsperadaLote - custoTotalLote).toFixed(2));
    const margemLote =
      receitaEsperadaLote > 0
        ? Math.round(((receitaEsperadaLote - custoTotalLote) / receitaEsperadaLote) * 100)
        : 0;

    const insumosLote = this.ingredientesDetalhados.map((ing) => {
      const consumoNecessario = Number((ing.quantidadeInformada * qtdLotes).toFixed(4));
      const custoLoteItem = Number((ing.custoInsumo * qtdLotes).toFixed(2));
      const saldoAposConsumo = Number((ing.saldoEstoque - consumoNecessario).toFixed(4));
      const temSaldoSuficiente = ing.saldoEstoque >= consumoNecessario;

      // Converte saldo após consumo para unidade do estoque para checar se ficará abaixo do mínimo
      const saldoAposNaUnidadeEstoque = converterParaUnidadePadrao(
        Math.max(0, saldoAposConsumo),
        ing.unidadeInformada,
        ing.unidadePadrao
      );
      const ficaraAbaixoMinimo =
        ing.estoqueBaixoAlerta ||
        (ing.estoqueMinimoNaUnidadeEstoque > 0 &&
          saldoAposNaUnidadeEstoque <= ing.estoqueMinimoNaUnidadeEstoque);

      return {
        ...ing,
        unidadeExibicao: ing.unidadeInformada,
        consumoNecessario,
        custoLoteItem,
        saldoAposConsumo,
        temSaldoSuficiente,
        ficaraAbaixoMinimo,
      };
    });

    const podeProduzir = insumosLote.length > 0 && insumosLote.every((item) => item.temSaldoSuficiente);

    return {
      lotes: qtdLotes,
      maxLotesProduziveis: this.maxLotesProduziveis,
      unidadesProduzidas,
      custoTotal: custoTotalLote,
      receitaEsperada: receitaEsperadaLote,
      lucroBruto: lucroBrutoLote,
      margem: margemLote,
      insumos: insumosLote,
      podeProduzir,
    };
  }
}

// Concrete Products por Categoria de Confeitaria
export class ReceitaBolo extends ReceitaModelo {
  constructor(dados, catalogo) {
    super({ ...dados, rendimentoUnid: dados.rendimentoUnid || 'fatias' }, catalogo);
    this.tipoFicha = 'Confeitaria — Bolos';
  }
}

export class ReceitaTorta extends ReceitaModelo {
  constructor(dados, catalogo) {
    super({ ...dados, rendimentoUnid: dados.rendimentoUnid || 'fatias' }, catalogo);
    this.tipoFicha = 'Confeitaria — Tortas';
  }
}

export class ReceitaDoce extends ReceitaModelo {
  constructor(dados, catalogo) {
    super({ ...dados, rendimentoUnid: dados.rendimentoUnid || 'unid.' }, catalogo);
    this.tipoFicha = 'Confeitaria — Doces & Pães';
  }
}

// Creator abstrato (Factory Method GoF)
export class ReceitaCreator {
  criarModelo(_dados, _catalogo) {
    throw new Error('Implemente criarModelo() na subclasse concreta.');
  }

  validarECriar(dados, catalogoInsumos = INSUMOS_BASE) {
    const nome = String(dados?.nome || dados?.nomeProduto || '').trim();
    if (!nome) {
      throw new Error('Informe o nome da receita ou ficha técnica.');
    }
    const rendimento = Number(dados.rendimentoQtd ?? dados.rendimento?.quantidade);
    if (!Number.isInteger(rendimento) || rendimento <= 0) {
      throw new Error('O rendimento deve ser um número inteiro maior que zero.');
    }
    const origem = Array.isArray(dados.ingredientes)
      ? dados.ingredientes
      : Array.isArray(dados.composicao)
        ? dados.composicao
        : [];

    const ingredientesValidos = origem.filter(
      (i) => i.insumoId && Number(i.quantidade ?? i.quantidadePorLote) > 0
    );
    if (ingredientesValidos.length === 0) {
      throw new Error('Adicione ao menos um ingrediente ou embalagem com quantidade maior que zero.');
    }

    const slug =
      dados.id ||
      `${slugificarChave(nome)}_${Date.now().toString().slice(-4)}`;

    return this.criarModelo(
      {
        ...dados,
        id: slug,
        nome,
        rendimentoQtd: rendimento,
        ingredientes: ingredientesValidos,
      },
      catalogoInsumos
    );
  }
}

// Concrete Creators
export class ReceitaBoloCreator extends ReceitaCreator {
  criarModelo(dados, catalogo) {
    return new ReceitaBolo(dados, catalogo);
  }
}

export class ReceitaTortaCreator extends ReceitaCreator {
  criarModelo(dados, catalogo) {
    return new ReceitaTorta(dados, catalogo);
  }
}

export class ReceitaDoceCreator extends ReceitaCreator {
  criarModelo(dados, catalogo) {
    return new ReceitaDoce(dados, catalogo);
  }
}

// Fachada Factory
export class ReceitaFactory {
  static obterCreator(categoria) {
    const cat = slugificarChave(categoria);
    if (cat.includes('bolo')) return new ReceitaBoloCreator();
    if (cat.includes('torta')) return new ReceitaTortaCreator();
    return new ReceitaDoceCreator();
  }

  static enriquecerReceita(dados, catalogoInsumos = INSUMOS_BASE) {
    const creator = ReceitaFactory.obterCreator(dados?.categoria);
    return creator.criarModelo(dados, catalogoInsumos);
  }

  static criarReceita(dados, catalogoInsumos = INSUMOS_BASE) {
    const creator = ReceitaFactory.obterCreator(dados?.categoria);
    return creator.validarECriar(dados, catalogoInsumos);
  }
}
