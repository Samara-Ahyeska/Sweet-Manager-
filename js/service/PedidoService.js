// js/service/PedidoService.js
// Serviço de Pedidos no Firestore:
// - Decrementa produtos em estoque assim que o pedido é aceito/lançado;
// - Em caso de cancelamento, retorna ao estoque os produtos prontos E também os insumos abatidos caso estivesse em produção.
import { db } from '../config/firebaseConfig.js';
import {
  collection,
  doc,
  getDocs,
  updateDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { converterParaUnidadePadrao } from '../model/ReceitaFactory.js';

const COLECAO_PEDIDOS = 'pedidos';
const COLECAO_ESTOQUE = 'estoque';
const COLECAO_INSUMOS = 'insumos';
const COLECAO_MOVIMENTACOES = 'movimentacoes_estoque';
const COLECAO_ORDENS_PRODUCAO = 'ordens_producao';
const CONTADOR_PEDIDOS_REF = doc(db, 'contadores', 'pedidos');

function slugificar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export class PedidoService {
  static escutarPedidosEmTempoReal(onDados, onErro) {
    const q = query(collection(db, COLECAO_PEDIDOS), orderBy('id', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const pedidos = snapshot.docs.map((documento) => ({
          ...documento.data(),
          docId: documento.id,
          id: Number(documento.data().id ?? documento.id),
          itens: Array.isArray(documento.data().itens) ? documento.data().itens : [],
          Status: documento.data().Status || documento.data().status || 'Recebido',
          status: documento.data().status || documento.data().Status || 'Recebido',
        }));
        onDados(pedidos);
      },
      (erro) => {
        if (onErro) onErro(erro);
      }
    );
  }

  static escutarProximoNumeroPedido(onProximoNumero, onErro) {
    return onSnapshot(
      CONTADOR_PEDIDOS_REF,
      (docSnap) => {
        const ultimoId = docSnap.exists() ? Number(docSnap.data().ultimoId || 0) : 0;
        onProximoNumero(ultimoId + 1);
      },
      (erro) => {
        if (onErro) onErro(erro);
      }
    );
  }

  static escutarProdutosEmEstoque(onEstoque, onErro) {
    return onSnapshot(
      collection(db, COLECAO_ESTOQUE),
      (snapshot) => {
        const itensEstoque = snapshot.docs.map((documento) => ({
          id: documento.id,
          ...documento.data(),
        }));
        onEstoque(itensEstoque);
      },
      (erro) => {
        if (onErro) onErro(erro);
      }
    );
  }

  // Salva o pedido aceito e já decrementa do estoque todos os itens disponíveis em pronta entrega
  static async salvarComAutoincremento(pedido, catalogoReferencia = []) {
    let pedidoSalvo = null;

    await runTransaction(db, async (transaction) => {
      const contadorSnap = await transaction.get(CONTADOR_PEDIDOS_REF);
      const ultimoId = contadorSnap.exists() ? Number(contadorSnap.data().ultimoId || 0) : 0;
      const novoId = ultimoId + 1;

      const leiturasEstoque = [];
      for (const item of pedido.itens) {
        const estRef = doc(db, COLECAO_ESTOQUE, String(item.produtoCodigo));
        const estSnap = await transaction.get(estRef);
        const prodRefCatalogo = catalogoReferencia.find((p) => p.codigo === item.produtoCodigo);

        leiturasEstoque.push({
          item,
          estRef,
          estSnap,
          prodRefCatalogo,
        });
      }

      let abateuAlgumEstoque = false;

      for (const { item, estRef, estSnap, prodRefCatalogo } of leiturasEstoque) {
        const baseDoc = estSnap.exists() ? estSnap.data() : {};
        const saldoAtual = estSnap.exists()
          ? Number(baseDoc.quantidadeDisponivel ?? baseDoc.estoque ?? 0)
          : Number(prodRefCatalogo?.estoque ?? 0);

        const qtdTotal = Number(item.quantidade || 0);
        const qtdAbater =
          item.quantidadeEstoque !== undefined
            ? Number(item.quantidadeEstoque)
            : item.encomenda
              ? 0
              : qtdTotal;

        if (!item.encomenda && qtdTotal > saldoAtual) {
          throw new Error(
            `Estoque insuficiente para ${item.produtoNome}. Disponível: ${saldoAtual} unid.`
          );
        }

        if (qtdAbater > saldoAtual) {
          throw new Error(
            `Saldo em estoque mudou para ${item.produtoNome}. Disponível agora: ${saldoAtual} unid.`
          );
        }

        const novoSaldo = Math.max(0, Number((saldoAtual - qtdAbater).toFixed(2)));
        if (qtdAbater > 0) abateuAlgumEstoque = true;

        transaction.set(
          estRef,
          {
            ...baseDoc,
            codigo: baseDoc.codigo || item.produtoCodigo,
            nome: baseDoc.nome || prodRefCatalogo?.nome || item.produtoNome,
            preco: baseDoc.preco ?? prodRefCatalogo?.preco ?? item.precoUnitario,
            preco_unidade:
              baseDoc.preco_unidade ??
              baseDoc.preco ??
              prodRefCatalogo?.preco ??
              item.precoUnitario,
            categoria: baseDoc.categoria || prodRefCatalogo?.categoria || item.categoria,
            quantidadeDisponivel: novoSaldo,
            estoque: novoSaldo,
            saldoAtual: novoSaldo,
            quantidade: novoSaldo,
            atualizadoEm: new Date().toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
          { merge: true }
        );

        if (qtdAbater > 0) {
          const movRef = doc(collection(db, COLECAO_MOVIMENTACOES));
          transaction.set(movRef, {
            produtoId: String(item.produtoCodigo),
            produtoNome: item.produtoNome,
            operacao: 'saida_pedido_aceito',
            pedidoId: String(novoId),
            saldoAnterior: saldoAtual,
            quantidadeInformada: qtdAbater,
            quantidadePadrao: qtdAbater,
            saldoPosterior: novoSaldo,
            unidade: 'unid.',
            observacao: `Baixa automática ao aceitar Pedido nº ${novoId}`,
            responsavel: 'Atendimento',
            criadoEm: serverTimestamp(),
          });
        }
      }

      const novoPedidoRef = doc(db, COLECAO_PEDIDOS, String(novoId));
      const payload = {
        ...pedido,
        id: novoId,
        estoqueAbatido: abateuAlgumEstoque,
        estoqueEstornado: false,
        Status: pedido.Status || pedido.status || 'Recebido',
        status: pedido.status || pedido.Status || 'Recebido',
        itens: pedido.itens.map((item) => ({ ...item })),
      };

      transaction.set(CONTADOR_PEDIDOS_REF, { ultimoId: novoId }, { merge: true });
      transaction.set(novoPedidoRef, payload);
      pedidoSalvo = payload;
    });

    return pedidoSalvo;
  }

  static async atualizarStatus(id, novoStatus, extras = {}) {
    const docRef = doc(db, COLECAO_PEDIDOS, String(id));
    await updateDoc(docRef, {
      status: novoStatus,
      Status: novoStatus,
      ...extras,
      atualizadoEm: new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
  }

  // Cancela pedido e estorna tanto produtos acabados (se abatidos do estoque no aceite)
  // quanto insumos de produção (se o pedido já havia sido movido para "Em produção")
  // e encerra a ordem na aba "Em Produção" caso exista.
  static async cancelarPedidoComEstorno(id, motivo, insumosExtras = [], responsavel = null) {
    const motivoLimpo = String(motivo || '').trim() || 'Cancelado pela equipe';
    const pedidoIdStr = String(id).trim();
    const pedidoRef = doc(db, COLECAO_PEDIDOS, pedidoIdStr);
    const ordemProdRef = doc(db, COLECAO_ORDENS_PRODUCAO, `ped_${pedidoIdStr}`);

    const snapInsumos = await getDocs(collection(db, COLECAO_INSUMOS));
    const docsInsumos = snapInsumos.docs.map((d) => ({
      id: d.id,
      ref: d.ref,
      data: d.data() || {},
    }));

    let produtosEstornados = 0;
    let insumosEstornados = 0;

    await runTransaction(db, async (transaction) => {
      const pedidoSnap = await transaction.get(pedidoRef);
      if (!pedidoSnap.exists()) {
        throw new Error(`Pedido nº ${id} não encontrado.`);
      }

      const pedidoData = pedidoSnap.data() || {};
      if (pedidoData.status === 'Cancelado') {
        throw new Error(`O pedido nº ${id} já está cancelado.`);
      }

      const ordemSnap = await transaction.get(ordemProdRef);

      // 1) Preparar leituras de produtos prontos a devolver
      const deveEstornarProdutos =
        Boolean(pedidoData.estoqueAbatido) && !Boolean(pedidoData.estoqueEstornado);
      const mapaProdutosEstorno = new Map();

      if (deveEstornarProdutos && Array.isArray(pedidoData.itens)) {
        for (const item of pedidoData.itens) {
          const cod = item.produtoCodigo || item.receitaId;
          if (!cod) continue;
          const qtdEstornar =
            item.quantidadeEstoque !== undefined
              ? Number(item.quantidadeEstoque)
              : item.encomenda
                ? 0
                : Number(item.quantidade || 0);

          if (qtdEstornar <= 0) continue;

          const atual = mapaProdutosEstorno.get(cod) || {
            nome: item.produtoNome || item.nome,
            preco: item.precoUnitario || item.preco,
            categoria: item.categoria,
            quantidade: 0,
          };
          atual.quantidade += qtdEstornar;
          mapaProdutosEstorno.set(cod, atual);
        }
      }

      const leiturasProdutos = [];
      for (const [produtoCodigo, info] of mapaProdutosEstorno.entries()) {
        const prodEstRef = doc(db, COLECAO_ESTOQUE, String(produtoCodigo));
        const prodEstSnap = await transaction.get(prodEstRef);
        leiturasProdutos.push({ produtoCodigo, info, prodEstRef, prodEstSnap });
      }

      // 2) Preparar leituras de insumos a devolver (se pedido estava Em produção e insumos foram abatidos)
      const listaInsumosOrigem =
        Array.isArray(pedidoData.insumosAbatidos) && pedidoData.insumosAbatidos.length > 0
          ? pedidoData.insumosAbatidos
          : ordemSnap.exists() && Array.isArray(ordemSnap.data()?.insumosConsumidos)
            ? ordemSnap.data().insumosConsumidos
            : Array.isArray(insumosExtras)
              ? insumosExtras
              : [];

      const deveEstornarInsumos =
        !pedidoData.insumosEstornado &&
        (Boolean(pedidoData.insumosAbatido) ||
          pedidoData.status === 'Em produção' ||
          listaInsumosOrigem.length > 0) &&
        pedidoData.status !== 'Pronto' &&
        pedidoData.status !== 'Entregue';

      const leiturasInsumos = [];
      if (deveEstornarInsumos && listaInsumosOrigem.length > 0) {
        for (const mov of listaInsumosOrigem) {
          const qtdRaw = Number(mov.quantidadeConsumida ?? mov.quantidade ?? 0);
          if (!Number.isFinite(qtdRaw) || qtdRaw <= 0) continue;
          const idSlug = slugificar(mov.insumoId);
          const nomeSlug = slugificar(mov.nome);
          const encontrado = docsInsumos.find(
            (d) =>
              String(d.id) === String(mov.insumoId) ||
              (idSlug && slugificar(d.id) === idSlug) ||
              (nomeSlug && slugificar(d.data.nome) === nomeSlug)
          );
          if (!encontrado) continue;
          const insSnap = await transaction.get(encontrado.ref);
          if (insSnap.exists()) {
            leiturasInsumos.push({ mov, ref: encontrado.ref, snap: insSnap });
          }
        }
      }

      // 3) Escritas: devolver produtos prontos ao estoque
      for (const { produtoCodigo, info, prodEstRef, prodEstSnap } of leiturasProdutos) {
        const baseDoc = prodEstSnap.exists() ? prodEstSnap.data() : {};
        const saldoAtual = prodEstSnap.exists()
          ? Number(baseDoc.quantidadeDisponivel ?? baseDoc.estoque ?? 0)
          : 0;
        const novoSaldo = Number((saldoAtual + info.quantidade).toFixed(2));

        transaction.set(
          prodEstRef,
          {
            ...baseDoc,
            codigo: baseDoc.codigo || produtoCodigo,
            nome: baseDoc.nome || info.nome,
            preco: baseDoc.preco ?? info.preco,
            categoria: baseDoc.categoria || info.categoria,
            quantidadeDisponivel: novoSaldo,
            estoque: novoSaldo,
            saldoAtual: novoSaldo,
            quantidade: novoSaldo,
            atualizadoEm: new Date().toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
          { merge: true }
        );

        const movRef = doc(collection(db, COLECAO_MOVIMENTACOES));
        transaction.set(movRef, {
          produtoId: String(produtoCodigo),
          produtoNome: info.nome || produtoCodigo,
          operacao: 'entrada_estorno_pedido',
          pedidoId: pedidoIdStr,
          saldoAnterior: saldoAtual,
          quantidadeInformada: info.quantidade,
          quantidadePadrao: info.quantidade,
          saldoPosterior: novoSaldo,
          unidade: 'unid.',
          observacao: `Retorno ao estoque por cancelamento do Pedido nº ${pedidoIdStr}: ${motivoLimpo}`,
          responsavel: responsavel?.nome || 'Equipe',
          criadoEm: serverTimestamp(),
        });

        produtosEstornados += 1;
      }

      // 4) Escritas: devolver insumos ao estoque
      for (const { mov, ref, snap } of leiturasInsumos) {
        const dados = snap.data() || {};
        const saldoAtual = Number(dados.saldoAtual ?? dados.saldoEstoque ?? dados.estoque ?? 0);
        const unBanco = dados.unidadePadrao || dados.unidade || mov.unidadeConsumo || 'g';
        const unConsumo = mov.unidadeConsumo || unBanco;
        const qtdRaw = Number(mov.quantidadeConsumida ?? mov.quantidade ?? 0);
        const qtdConvertida = Number(
          converterParaUnidadePadrao(qtdRaw, unConsumo, unBanco).toFixed(4)
        );
        const novoSaldo = Number((saldoAtual + qtdConvertida).toFixed(4));

        transaction.update(ref, {
          saldoAtual: novoSaldo,
          saldoEstoque: novoSaldo,
          estoque: novoSaldo,
          quantidade: novoSaldo,
          atualizadoEm: serverTimestamp(),
        });

        const movRef = doc(collection(db, COLECAO_MOVIMENTACOES));
        transaction.set(movRef, {
          insumoId: ref.id,
          insumoNome: dados.nome || mov.nome || 'Insumo',
          operacao: 'entrada_estorno_cancelamento',
          pedidoId: pedidoIdStr,
          saldoAnterior: saldoAtual,
          quantidadePadrao: qtdConvertida,
          saldoPosterior: novoSaldo,
          unidade: unBanco,
          observacao: `Estorno de insumos por cancelamento do Pedido nº ${pedidoIdStr}: ${motivoLimpo}`,
          responsavel: responsavel?.nome || 'Equipe',
          criadoEm: serverTimestamp(),
        });

        insumosEstornados += 1;
      }

      // 5) Atualizar ordem de produção ativa caso exista
      if (ordemSnap.exists() && ordemSnap.data()?.status === 'Em produção') {
        transaction.update(ordemProdRef, {
          status: 'Cancelado',
          canceladoEm: new Date().toISOString(),
          motivoCancelamento: motivoLimpo,
          atualizadoEm: serverTimestamp(),
        });
      }

      // 6) Atualizar status do pedido para Cancelado
      transaction.update(pedidoRef, {
        status: 'Cancelado',
        Status: 'Cancelado',
        veredito: false,
        motivoCancelamento: motivoLimpo,
        estoqueEstornado: deveEstornarProdutos ? true : Boolean(pedidoData.estoqueEstornado),
        insumosEstornado: insumosEstornados > 0 ? true : Boolean(pedidoData.insumosEstornado),
        canceladoPor: responsavel?.nome || 'Equipe',
        canceladoEm: new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    });

    return {
      estornou: produtosEstornados > 0 || insumosEstornados > 0,
      produtosEstornados,
      insumosEstornados,
      ingredientesAtualizados: produtosEstornados + insumosEstornados,
    };
  }
}
