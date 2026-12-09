// js/service/PedidosEncomendaRepository.js
import { PEDIDOS_INICIAIS } from '../model/ReceitaFactory.js';
import { db } from '../config/firebaseConfig.js';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

export const COLECAO_PEDIDOS = 'pedidos';

function normalizarStatus(statusBruto) {
  const s = String(statusBruto || 'Recebido').trim().toLowerCase();
  if (s === 'recebido' || s === 'pendente' || s === 'novo') return 'Recebido';
  if (s === 'em producao' || s === 'em produção' || s === 'producao' || s === 'produção' || s === 'em preparo') {
    return 'Em produção';
  }
  if (s === 'pronto' || s === 'finalizado' || s === 'concluido' || s === 'concluído') {
    return 'Pronto';
  }
  if (s === 'entregue') return 'Entregue';
  if (s === 'cancelado' || s === 'cancelada') return 'Cancelado';
  return String(statusBruto || 'Recebido').trim();
}

function extrairHorarioPedido(raw = {}) {
  const candidatosString = [
    raw.horario,
    raw.criadoEm,
    raw.hora,
    raw.horaPedido,
    raw.horarioPedido,
  ];

  for (const val of candidatosString) {
    if (typeof val === 'string' && val.trim() && val.trim() !== '--:--') {
      const matchHora = val.match(/\b(\d{1,2}:\d{2})\b/);
      return matchHora ? matchHora[1].padStart(5, '0') : val.trim();
    }
  }

  const candidatosData = [raw.data_emissao, raw.createdAt, raw.timestamp];
  for (const campo of candidatosData) {
    if (!campo) continue;
    if (typeof campo?.toDate === 'function') {
      const d = campo.toDate();
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      }
    }
    if (typeof campo === 'string') {
      const d = new Date(campo);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      }
    }
  }

  return '--:--';
}

export class PedidosEncomendaRepository {
  constructor() {
    this.unsub = null;
  }

  normalizarPedido(docId, raw = {}) {
    const id = String(raw.id ?? docId).trim();
    const docRefId = String(docId).trim();
    const numero = raw.numero ?? id;

    const origemItens = Array.isArray(raw.itens) && raw.itens.length > 0
      ? raw.itens
      : Array.isArray(raw.produtos)
        ? raw.produtos
        : [];

    const pedidoEmEncomenda =
      raw.emEncomenda === true ||
      raw.encomenda === true ||
      raw.contemEncomenda === true ||
      String(raw.tipoAtendimento || raw.tipo || raw.tipoPedido || '')
        .trim()
        .toLowerCase() === 'encomenda';

    const produtosNormalizados = origemItens.map((item, idx) => {
      const qtdEncExplicita = Number(item.quantidadeEncomenda ?? 0);
      const itemEmEncomenda =
        qtdEncExplicita > 0 ||
        item.emEncomenda === true ||
        item.encomenda === true ||
        (item.quantidadeEstoque === undefined && pedidoEmEncomenda);

      const nomeProduto = String(
        item.produtoNome || item.nome || item.receitaNome || `Item ${idx + 1}`
      ).trim();

      const receitaId = String(
        item.produtoCodigo || item.receitaId || item.idReceita || item.produtoId || item.id || ''
      ).trim();

      // Para produção da encomenda, produz-se a quantidade que faltava no estoque (quantidadeEncomenda)
      const qtdTotal = Math.max(1, Number(item.quantidade ?? item.qtd ?? 1) || 1);
      const quantidadeParaProduzir = qtdEncExplicita > 0 ? qtdEncExplicita : qtdTotal;

      const unidade = String(item.unidade || 'unid.').trim();

      return {
        ...item,
        receitaId,
        produtoCodigo: receitaId,
        nome: nomeProduto,
        produtoNome: nomeProduto,
        quantidade: itemEmEncomenda ? quantidadeParaProduzir : qtdTotal,
        quantidadeTotalPedido: qtdTotal,
        quantidadeEncomenda: itemEmEncomenda ? quantidadeParaProduzir : 0,
        unidade,
        emEncomenda: itemEmEncomenda,
      };
    });

    const horario = extrairHorarioPedido(raw);
    const statusNorm = normalizarStatus(raw.status ?? raw.Status);

    return {
      ...raw,
      id,
      docId: docRefId,
      numero,
      cliente: String(raw.nomeCliente || raw.cliente || raw.clienteNome || 'Cliente').trim(),
      nomeCliente: String(raw.nomeCliente || raw.cliente || 'Cliente').trim(),
      horario,
      status: statusNorm,
      Status: statusNorm,
      emEncomenda: pedidoEmEncomenda || produtosNormalizados.some((p) => p.emEncomenda),
      produtos: produtosNormalizados,
      itens: origemItens.length > 0 ? origemItens : produtosNormalizados,
    };
  }

  async atualizarStatusPedido(pedidoId, novoStatus, extras = {}) {
    const statusNormalizado = normalizarStatus(novoStatus);
    const refDoc = doc(db, COLECAO_PEDIDOS, String(pedidoId).trim());

    const payload = {
      status: statusNormalizado,
      Status: statusNormalizado,
      ...extras,
      atualizadoEm: serverTimestamp(),
    };

    if (statusNormalizado === 'Cancelado') {
      payload.canceladoEm = serverTimestamp();
      payload.canceladoPor = extras.canceladoPor || 'Confeiteira';
    } else if (statusNormalizado === 'Pronto') {
      payload.finalizadoEm = serverTimestamp();
    }

    await updateDoc(refDoc, payload);
  }

  observarPedidos(onAtualizar, onErro) {
    try {
      const colRef = collection(db, COLECAO_PEDIDOS);

      this.unsub = onSnapshot(
        colRef,
        (snapshot) => {
          const pedidosBanco = snapshot.docs
            .map((docSnap) => this.normalizarPedido(docSnap.id, docSnap.data()))
            .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
          onAtualizar(pedidosBanco, { origem: 'firestore', total: pedidosBanco.length });
        },
        (err) => {
          if (onErro) onErro(err);
        }
      );

      return () => {
        if (typeof this.unsub === 'function') {
          this.unsub();
          this.unsub = null;
        }
      };
    } catch (err) {
      if (onErro) onErro(err);
      const listaLocal = PEDIDOS_INICIAIS.map((p) => this.normalizarPedido(p.id, p));
      onAtualizar(listaLocal, { origem: 'fallback-local' });
      return () => {};
    }
  }
}
