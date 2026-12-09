// js/service/ProducaoEncomendaService.js
import { converterParaUnidadePadrao } from '../model/ReceitaFactory.js';

export const STATUS_PERMITIDOS_CONFEITEIRA = ['Em produção', 'Pronto', 'Cancelado'];

function normalizarTexto(texto) {
  return String(texto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizarNucleo(texto) {
  const stopWords = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'recheado', 'recheada', 'gourmet']);
  return normalizarTexto(texto)
    .replace(/[^a-z0-9]+/g, '_')
    .split('_')
    .filter((p) => p && !stopWords.has(p))
    .join('_');
}

export function pedidoEhEncomenda(pedido) {
  if (!pedido || typeof pedido !== 'object') return false;
  if (pedido.emEncomenda === true || pedido.encomenda === true || pedido.contemEncomenda === true) {
    const lista = Array.isArray(pedido.produtos) ? pedido.produtos : Array.isArray(pedido.itens) ? pedido.itens : [];
    if (lista.some((p) => Boolean(p?.emEncomenda || p?.encomenda || Number(p?.quantidadeEncomenda || 0) > 0))) {
      return true;
    }
  }

  const tipo = normalizarTexto(pedido.tipoAtendimento || pedido.tipo || pedido.tipoPedido);
  const lista = Array.isArray(pedido.produtos)
    ? pedido.produtos
    : Array.isArray(pedido.itens)
      ? pedido.itens
      : [];

  if (lista.some((prod) => Boolean(prod?.emEncomenda || prod?.encomenda || Number(prod?.quantidadeEncomenda || 0) > 0))) {
    return true;
  }

  return tipo === 'encomenda' && pedido.status === 'Recebido';
}

export class ProducaoEncomendaService {
  encontrarReceitaDoItem(item, receitas = []) {
    const candidatoId =
      item?.receitaId || item?.produtoCodigo || item?.fichaId || item?.produtoId || item?.id || '';

    if (candidatoId) {
      const porId = receitas.find(
        (r) =>
          String(r.id) === String(candidatoId) ||
          String(r.receitaId) === String(candidatoId)
      );
      if (porId) return porId;
    }

    const nomeItem = normalizarTexto(item?.nome || item?.nomeProduto || item?.produtoNome);
    if (!nomeItem) return null;

    const exata =
      receitas.find((r) => normalizarTexto(r.nome) === nomeItem) ||
      receitas.find((r) => normalizarTexto(r.nome).includes(nomeItem)) ||
      receitas.find((r) => nomeItem.includes(normalizarTexto(r.nome)));
    if (exata) return exata;

    const nucleoItem = normalizarNucleo(nomeItem);
    if (nucleoItem) {
      return receitas.find((r) => normalizarNucleo(r.nome) === nucleoItem) || null;
    }
    return null;
  }

  _converterConsumoParaUnidadeEstoque(qtdInformada, unidadeInformada, unidadeEstoque) {
    const qtd = Number(qtdInformada || 0);
    if (!Number.isFinite(qtd) || qtd <= 0) return 0;

    const unInf = String(unidadeInformada || '').trim();
    const unEst = String(unidadeEstoque || '').trim();
    if (!unInf || !unEst || unInf.toLowerCase() === unEst.toLowerCase()) {
      return Number(qtd.toFixed(4));
    }

    return Number(converterParaUnidadePadrao(qtd, unInf, unEst).toFixed(4));
  }

  avaliarPedidosEmEncomenda(pedidos = [], receitas = []) {
    return (pedidos || [])
      .filter((ped) => pedidoEhEncomenda(ped) || ped.status === 'Em produção')
      .map((pedido) => {
        const listaProdutos = Array.isArray(pedido.produtos)
          ? pedido.produtos
          : Array.isArray(pedido.itens)
            ? pedido.itens
            : [];

        const filtradosEncomenda = listaProdutos.filter(
          (prod) => Boolean(prod?.emEncomenda || prod?.encomenda || Number(prod?.quantidadeEncomenda || 0) > 0)
        );
        const itensEncomenda = filtradosEncomenda.length > 0 ? filtradosEncomenda : listaProdutos;

        const consumoConsolidadoMap = new Map();

        const itensAvaliados = itensEncomenda.map((item) => {
          const receita = this.encontrarReceitaDoItem(item, receitas);
          const rendimentoBase = Math.max(1, Number(receita?.rendimentoQtd || 1));
          const qtdPedido = Math.max(
            1,
            Number(item?.quantidadeEncomenda || item?.quantidade || item?.qtd || 1)
          );
          const lotesNecessarios = Math.max(1, Math.ceil(qtdPedido / rendimentoBase));
          const simulacao = receita ? receita.simularLotes(lotesNecessarios) : null;

          const insumosItem = (simulacao?.insumos || []).map((ing) => {
            const unEstoque = ing.unidadePadrao || ing.unidade || 'un';
            const unReceita = ing.unidadeInformada || ing.unidade || unEstoque;
            const qtdConsumidaNaUnidadeEstoque = this._converterConsumoParaUnidadeEstoque(
              ing.consumoNecessario,
              unReceita,
              unEstoque
            );
            const saldoDisponivelEstoque = Number(
              ing.saldoNaUnidadeEstoque ??
                this._converterConsumoParaUnidadeEstoque(ing.saldoEstoque, unReceita, unEstoque)
            );
            const custoEst = Number(
              (qtdConsumidaNaUnidadeEstoque * Number(ing.custoUnitario || 0)).toFixed(2)
            );

            return {
              insumoId: ing.insumoId,
              nome: ing.nome,
              tipo: ing.tipo || 'materia-prima',
              unidadePadrao: unEstoque,
              unidadeConsumo: unEstoque,
              quantidadeConsumida: qtdConsumidaNaUnidadeEstoque,
              custoEstimado: custoEst,
              saldoDisponivel: saldoDisponivelEstoque,
              temSaldoSuficiente: saldoDisponivelEstoque >= qtdConsumidaNaUnidadeEstoque,
            };
          });

          for (const cons of insumosItem) {
            const atual = consumoConsolidadoMap.get(cons.insumoId) || {
              insumoId: cons.insumoId,
              nome: cons.nome,
              tipo: cons.tipo,
              unidadePadrao: cons.unidadePadrao,
              unidadeConsumo: cons.unidadePadrao,
              quantidadeConsumida: 0,
              custoEstimado: 0,
              saldoDisponivel: cons.saldoDisponivel,
              temSaldoSuficiente: true,
            };

            atual.quantidadeConsumida = Number(
              (atual.quantidadeConsumida + cons.quantidadeConsumida).toFixed(4)
            );
            atual.custoEstimado = Number(
              (atual.custoEstimado + cons.custoEstimado).toFixed(2)
            );
            atual.temSaldoSuficiente = atual.saldoDisponivel >= atual.quantidadeConsumida;

            consumoConsolidadoMap.set(cons.insumoId, atual);
          }

          const podeProduzirItem =
            Boolean(simulacao) && insumosItem.every((i) => i.temSaldoSuficiente);

          return {
            ...item,
            nome: item.nome || item.produtoNome || receita?.nome || 'Item',
            quantidade: qtdPedido,
            unidade: receita?.rendimentoUnid || item.unidade || 'unid.',
            precoUnitario: Number(receita?.precoUnitario || item.precoUnitario || 0),
            receitaEncontradaId: receita?.id || '',
            lotesNecessarios,
            podeProduzir: podeProduzirItem,
            insumosConsumidos: insumosItem,
          };
        });

        const consumoConsolidado = Array.from(consumoConsolidadoMap.values());
        const todosProduziveis =
          itensAvaliados.length > 0 &&
          itensAvaliados.every((i) => i.podeProduzir) &&
          consumoConsolidado.every((c) => c.temSaldoSuficiente);

        const faltantes = consumoConsolidado
          .filter((c) => !c.temSaldoSuficiente)
          .map((c) => `${c.nome} (precisa ${c.quantidadeConsumida}${c.unidadePadrao}, tem ${c.saldoDisponivel}${c.unidadePadrao})`);

        return {
          pedido,
          itensAvaliados,
          consumoConsolidado,
          todosProduziveis,
          faltantes,
        };
      });
  }

  validarEAtualizarStatusPedido(pedido, novoStatus, avaliacaoPedido) {
    if (!pedido) {
      return { ok: false, tipo: 'error', mensagem: 'Pedido não encontrado.' };
    }

    const identificador = pedido.numero ?? pedido.id;
    const statusAtual = String(pedido.status || pedido.Status || 'Recebido');

    if (!STATUS_PERMITIDOS_CONFEITEIRA.includes(novoStatus)) {
      return {
        ok: false,
        tipo: 'error',
        mensagem:
          'Status inválido. A confeiteira só pode alterar para: Em produção, Pronto ou Cancelado.',
      };
    }

    if (novoStatus === 'Em produção' && statusAtual !== 'Recebido') {
      return {
        ok: false,
        tipo: 'warning',
        mensagem: `O pedido #${identificador} (${statusAtual}) já foi processado.`,
      };
    }

    if (statusAtual === 'Pronto' || statusAtual === 'Cancelado' || statusAtual === 'Entregue') {
      return {
        ok: false,
        tipo: 'warning',
        mensagem: `O pedido #${identificador} já está "${statusAtual}" e não pode mudar para "${novoStatus}".`,
      };
    }

    if (novoStatus === 'Em produção') {
      if (!avaliacaoPedido || !avaliacaoPedido.todosProduziveis) {
        const semReceita = (avaliacaoPedido?.itensAvaliados || []).some(
          (i) => !i.receitaEncontradaId
        );
        const motivo = semReceita
          ? `Cadastre os ingredientes na Ficha Técnica dos itens do pedido #${identificador} antes de produzir.`
          : `Insumos insuficientes para o pedido #${identificador}: ${(avaliacaoPedido?.faltantes || []).join(', ')}.`;

        return {
          ok: false,
          statusSugerido: 'Cancelado',
          tipo: 'error',
          mensagem: motivo,
        };
      }

      return {
        ok: true,
        statusSugerido: 'Em produção',
        tipo: 'success',
        mensagem: `Pedido #${identificador} movido para "Em produção" e insumos abatidos do estoque!`,
      };
    }

    if (novoStatus === 'Pronto') {
      if (statusAtual !== 'Em produção') {
        return {
          ok: false,
          tipo: 'warning',
          mensagem: `O pedido #${identificador} precisa estar "Em produção" antes de ir para "Pronto".`,
        };
      }

      return {
        ok: true,
        statusSugerido: 'Pronto',
        tipo: 'success',
        mensagem: `Pedido #${identificador} marcado como "Pronto" para entrega!`,
      };
    }

    return {
      ok: true,
      statusSugerido: 'Cancelado',
      tipo: 'warning',
      mensagem: `Pedido #${identificador} apto para cancelamento.`,
    };
  }

  registrarConclusaoNoRelatorio(ordemConcluida, relatorio) {
    const consumidos = Array.isArray(ordemConcluida.insumosConsumidos)
      ? ordemConcluida.insumosConsumidos
      : [];

    for (const cons of consumidos) {
      const qtd = Number(cons.quantidadeConsumida || 0);
      const chave = cons.insumoId || cons.id;
      if (chave && qtd > 0) {
        relatorio.consumoPorInsumo[chave] = Number(
          (Number(relatorio.consumoPorInsumo[chave] || 0) + qtd).toFixed(4)
        );
      }
    }

    const unidadesRetornadas = Number(ordemConcluida.unidadesProduzidas || 0);
    relatorio.custoTotalProduzido = Number(
      (Number(relatorio.custoTotalProduzido || 0) + Number(ordemConcluida.custoTotal || 0)).toFixed(2)
    );
    relatorio.receitaTotalGerada = Number(
      (Number(relatorio.receitaTotalGerada || 0) + Number(ordemConcluida.receitaEsperada || 0)).toFixed(2)
    );
    relatorio.totalUnidadesRetornadas =
      Number(relatorio.totalUnidadesRetornadas || 0) + unidadesRetornadas;

    const itensResumo =
      Array.isArray(ordemConcluida.itensResumo) && ordemConcluida.itensResumo.length > 0
        ? ordemConcluida.itensResumo
        : [
            {
              receitaId: ordemConcluida.receitaId,
              nome: ordemConcluida.produtoNomeLimpo || ordemConcluida.receitaNome,
              lotes: ordemConcluida.lotes || 1,
              unidadesProduzidas: unidadesRetornadas,
              unidade: ordemConcluida.rendimentoUnid || 'unid.',
            },
          ];

    for (const item of itensResumo) {
      const recId = item.receitaId || ordemConcluida.receitaId || 'avulso';
      const prev = relatorio.producoesPorReceita[recId] || {
        nome: item.nome || ordemConcluida.produtoNomeLimpo || recId,
        rendimentoUnid: item.unidade || ordemConcluida.rendimentoUnid || 'unid.',
        vezes: 0,
        unidades: 0,
      };
      prev.vezes += Number(item.lotes || 1);
      prev.unidades += Number(item.unidadesProduzidas || 0);
      relatorio.producoesPorReceita[recId] = prev;
    }

    const agora = new Date();
    const dataISO = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
    const finalizadaEm = agora.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    relatorio.historico.unshift({
      ...ordemConcluida,
      status: 'Pronto',
      dataFinalizacao: dataISO,
      finalizadaEm,
      finalizadaEmCompleta: agora.toISOString(),
    });
  }
}
