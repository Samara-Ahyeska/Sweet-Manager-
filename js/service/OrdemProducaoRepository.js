// js/service/OrdemProducaoRepository.js
// Persistência no Firestore de todas as ordens/lotes em produção (aba fixada "Em Produção").
// Garante que se a confeiteira deslogar e logar novamente, todos os pedidos e lotes em produção
// continuam disponíveis para marcar como Prontos ou Cancelar (com retorno de insumos ao estoque).
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { db } from '../config/firebaseConfig.js';
import { ProducaoFactory } from '../model/ProducaoFactory.js';
import { converterParaUnidadePadrao } from '../model/ReceitaFactory.js';

export const COLECAO_ORDENS_PRODUCAO = 'ordens_producao';
const COLECAO_INSUMOS = 'insumos';
const COLECAO_PEDIDOS = 'pedidos';
const COLECAO_MOVIMENTACOES = 'movimentacoes_estoque';

function slugificar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export class OrdemProducaoRepository {
  constructor(firestore = db) {
    this.db = firestore;
    this.colOrdens = collection(this.db, COLECAO_ORDENS_PRODUCAO);
  }

  observarOrdensEmProducao(onAtualizar, onErro) {
    const q = query(this.colOrdens, where('status', '==', 'Em produção'));
    return onSnapshot(
      q,
      (snap) => {
        const lista = snap.docs
          .map((d) => ProducaoFactory.reidratar({ ...d.data(), id: d.id }).toJSON())
          .sort((a, b) => String(b.iniciadoEm || '').localeCompare(String(a.iniciadoEm || '')));
        onAtualizar(lista);
      },
      (err) => {
        console.error('Erro ao observar ordens em produção:', err);
        if (onErro) onErro(err);
      }
    );
  }

  // Inicia produção (de Pedido ou de Lote Avulso), decrementa insumos atomicamente e grava na aba Em Produção
  async iniciarOrdemComBaixaInsumos(ordemModelo, pedidoDoc = null, responsavel = null) {
    const ordem = ordemModelo?.toJSON ? ordemModelo.toJSON() : ordemModelo;
    const movimentacoes = Array.isArray(ordem.insumosConsumidos) ? ordem.insumosConsumidos : [];

    const snapInsumos = await getDocs(collection(this.db, COLECAO_INSUMOS));
    const docsInsumos = snapInsumos.docs.map((d) => ({
      id: d.id,
      ref: d.ref,
      data: d.data() || {},
    }));

    const ordemRef = doc(this.db, COLECAO_ORDENS_PRODUCAO, String(ordem.id));
    const pedidoId = pedidoDoc ? String(pedidoDoc.docId || pedidoDoc.id || '').trim() : ordem.pedidoId;
    const pedidoRef = pedidoId ? doc(this.db, COLECAO_PEDIDOS, String(pedidoId)) : null;

    await runTransaction(this.db, async (tx) => {
      if (pedidoRef) {
        const pedSnap = await tx.get(pedidoRef);
        if (!pedSnap.exists()) {
          throw new Error(`Pedido #${pedidoId} não encontrado no banco.`);
        }
        const statusAtual = pedSnap.data()?.status || pedSnap.data()?.Status;
        if (statusAtual === 'Em produção') {
          throw new Error(`O pedido #${pedidoId} já está em produção.`);
        }
        if (statusAtual === 'Pronto' || statusAtual === 'Cancelado' || statusAtual === 'Entregue') {
          throw new Error(`O pedido #${pedidoId} já está "${statusAtual}".`);
        }
      }

      const leituras = [];
      for (const mov of movimentacoes) {
        const qtdRaw = Number(mov.quantidadeConsumida ?? mov.quantidade ?? 0);
        if (!Number.isFinite(qtdRaw) || qtdRaw <= 0) continue;

        const idSlug = slugificar(mov.insumoId);
        const nomeSlug = slugificar(mov.nome);
        const encontrado = docsInsumos.find(
          (item) =>
            String(item.id) === String(mov.insumoId) ||
            (idSlug && slugificar(item.id) === idSlug) ||
            (nomeSlug && slugificar(item.data.nome) === nomeSlug)
        );
        if (!encontrado) {
          throw new Error(`Insumo "${mov.nome || mov.insumoId}" não encontrado no estoque.`);
        }

        const insSnap = await tx.get(encontrado.ref);
        if (!insSnap.exists()) {
          throw new Error(`Insumo "${mov.nome || mov.insumoId}" não encontrado.`);
        }

        const dados = insSnap.data() || {};
        const unBanco = dados.unidadePadrao || dados.unidade || 'g';
        const unConsumo = mov.unidadeConsumo || unBanco;
        const saldoAtual = Number(
          dados.saldoAtual ?? dados.saldoEstoque ?? dados.estoque ?? dados.quantidade ?? 0
        );
        const consumoPadrao = Number(
          converterParaUnidadePadrao(qtdRaw, unConsumo, unBanco).toFixed(4)
        );

        if (saldoAtual < consumoPadrao) {
          throw new Error(
            `Insumo insuficiente: "${dados.nome || mov.nome}" (disponível: ${saldoAtual} ${unBanco}, necessário: ${consumoPadrao} ${unBanco}).`
          );
        }

        leituras.push({
          ref: encontrado.ref,
          dados,
          unBanco,
          saldoAtual,
          consumoPadrao,
        });
      }

      const insumosAbatidosNormalizados = [];

      for (const item of leituras) {
        const novoSaldo = Number(Math.max(0, item.saldoAtual - item.consumoPadrao).toFixed(4));
        tx.update(item.ref, {
          saldoAtual: novoSaldo,
          saldoEstoque: novoSaldo,
          estoque: novoSaldo,
          quantidade: novoSaldo,
          atualizadoEm: serverTimestamp(),
        });

        insumosAbatidosNormalizados.push({
          insumoId: item.ref.id,
          nome: item.dados.nome || 'Insumo',
          unidadeConsumo: item.unBanco,
          quantidadeConsumida: item.consumoPadrao,
        });

        const movRef = doc(collection(this.db, COLECAO_MOVIMENTACOES));
        tx.set(movRef, {
          insumoId: item.ref.id,
          insumoNome: item.dados.nome || 'Insumo',
          operacao: 'baixa_producao',
          pedidoId: pedidoId ? String(pedidoId) : '',
          ordemProducaoId: String(ordem.id),
          saldoAnterior: item.saldoAtual,
          quantidadePadrao: item.consumoPadrao,
          saldoPosterior: novoSaldo,
          unidade: item.unBanco,
          observacao: pedidoId
            ? `Baixa para produção do Pedido #${ordem.pedidoNumero || pedidoId}`
            : `Baixa para produção de ${ordem.lotes} lote(s) de ${ordem.produtoNomeLimpo}`,
          responsavel: responsavel?.nome || 'Confeiteira',
          criadoEm: serverTimestamp(),
        });
      }

      const payloadOrdem = {
        ...ordem,
        status: 'Em produção',
        insumosJaBaixadosNoInicio: true,
        insumosConsumidos:
          insumosAbatidosNormalizados.length > 0
            ? insumosAbatidosNormalizados
            : ordem.insumosConsumidos,
        atualizadoEm: serverTimestamp(),
      };

      tx.set(ordemRef, payloadOrdem);

      if (pedidoRef) {
        const previsao = new Date(Date.now() + 90 * 60 * 1000).toISOString();
        tx.update(pedidoRef, {
          status: 'Em produção',
          Status: 'Em produção',
          veredito: true,
          previsaoConfeitaria: previsao,
          iniciadoEm: ordem.iniciadoEm,
          ordemProducaoId: String(ordem.id),
          insumosAbatidos: payloadOrdem.insumosConsumidos,
          insumosAbatido: true,
          insumosEstornado: false,
          atualizadoEm: serverTimestamp(),
        });
      }
    });

    return ordem;
  }

  // Marca ordem de produção (e o pedido vinculado, se houver) como Pronto
  async concluirOrdem(ordemId, pedidoId = null) {
    const ordemRef = doc(this.db, COLECAO_ORDENS_PRODUCAO, String(ordemId));
    await setDoc(
      ordemRef,
      {
        status: 'Pronto',
        finalizadoEm: new Date().toISOString(),
        atualizadoEm: serverTimestamp(),
      },
      { merge: true }
    );

    if (pedidoId) {
      const pedidoRef = doc(this.db, COLECAO_PEDIDOS, String(pedidoId));
      await updateDoc(pedidoRef, {
        status: 'Pronto',
        Status: 'Pronto',
        finalizadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      }).catch(() => {});
    }
  }

  // Cancela lote avulso em produção e devolve todos os insumos ao estoque
  async cancelarLoteAvulsoComEstorno(ordem, motivo = 'Produção de lote cancelada', responsavel = null) {
    const ordemRef = doc(this.db, COLECAO_ORDENS_PRODUCAO, String(ordem.id));
    const snapInsumos = await getDocs(collection(this.db, COLECAO_INSUMOS));
    const docsInsumos = snapInsumos.docs.map((d) => ({
      id: d.id,
      ref: d.ref,
      data: d.data() || {},
    }));

    const consumidos = Array.isArray(ordem.insumosConsumidos) ? ordem.insumosConsumidos : [];
    let devolvidos = 0;

    await runTransaction(this.db, async (tx) => {
      const ordSnap = await tx.get(ordemRef);
      if (ordSnap.exists() && ordSnap.data()?.status === 'Cancelado') {
        return;
      }

      const leituras = [];
      for (const mov of consumidos) {
        const qtdRaw = Number(mov.quantidadeConsumida ?? mov.quantidade ?? 0);
        if (!Number.isFinite(qtdRaw) || qtdRaw <= 0) continue;

        const idSlug = slugificar(mov.insumoId);
        const nomeSlug = slugificar(mov.nome);
        const encontrado = docsInsumos.find(
          (item) =>
            String(item.id) === String(mov.insumoId) ||
            (idSlug && slugificar(item.id) === idSlug) ||
            (nomeSlug && slugificar(item.data.nome) === nomeSlug)
        );
        if (!encontrado) continue;
        const insSnap = await tx.get(encontrado.ref);
        if (insSnap.exists()) {
          leituras.push({ mov, ref: encontrado.ref, snap: insSnap });
        }
      }

      for (const { mov, ref, snap } of leituras) {
        const dados = snap.data() || {};
        const saldoAtual = Number(dados.saldoAtual ?? dados.saldoEstoque ?? dados.estoque ?? 0);
        const unBanco = dados.unidadePadrao || dados.unidade || mov.unidadeConsumo || 'g';
        const unConsumo = mov.unidadeConsumo || unBanco;
        const qtdRaw = Number(mov.quantidadeConsumida ?? mov.quantidade ?? 0);
        const qtdConvertida = Number(
          converterParaUnidadePadrao(qtdRaw, unConsumo, unBanco).toFixed(4)
        );
        const novoSaldo = Number((saldoAtual + qtdConvertida).toFixed(4));

        tx.update(ref, {
          saldoAtual: novoSaldo,
          saldoEstoque: novoSaldo,
          estoque: novoSaldo,
          quantidade: novoSaldo,
          atualizadoEm: serverTimestamp(),
        });

        const movRef = doc(collection(this.db, COLECAO_MOVIMENTACOES));
        tx.set(movRef, {
          insumoId: ref.id,
          insumoNome: dados.nome || mov.nome || 'Insumo',
          operacao: 'entrada_estorno_producao',
          ordemProducaoId: String(ordem.id),
          saldoAnterior: saldoAtual,
          quantidadePadrao: qtdConvertida,
          saldoPosterior: novoSaldo,
          unidade: unBanco,
          observacao: `${motivo} (${ordem.receitaNome || ordem.produtoNomeLimpo})`,
          responsavel: responsavel?.nome || 'Confeiteira',
          criadoEm: serverTimestamp(),
        });
        devolvidos += 1;
      }

      tx.set(
        ordemRef,
        {
          ...ordem,
          status: 'Cancelado',
          motivoCancelamento: motivo,
          canceladoEm: new Date().toISOString(),
          atualizadoEm: serverTimestamp(),
        },
        { merge: true }
      );
    });

    return { devolvidos };
  }
}
