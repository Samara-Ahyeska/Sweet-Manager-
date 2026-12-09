// js/service/SolicitacaoExclusaoRepository.js
// Fluxo de exclusão com aprovação:
// O Auxiliar solicita exclusão referente a: receitas, fichas técnicas, lotes e insumos.
// A Confeiteira recebe notificação em tempo real e aprova ou recusa.
import { db } from '../config/firebaseConfig.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { pode } from '../model/Perfis.js';

export const COLECAO_SOLICITACOES = 'solicitacoes_exclusao';

// Tipos permitidos para solicitação de exclusão pelo auxiliar:
// - fichas_tecnicas (receita ou ficha_tecnica)
// - insumos (exclusão completa do insumo OU baixa/exclusão do lote atual do insumo)
// - estoque (produto acabado)
export const TIPOS_EXCLUSAO = Object.freeze({
  receita: { colecao: 'fichas_tecnicas', rotulo: 'a receita' },
  ficha_tecnica: { colecao: 'fichas_tecnicas', rotulo: 'a ficha técnica' },
  insumo: { colecao: 'insumos', rotulo: 'o insumo' },
  lote: { colecao: 'insumos', rotulo: 'o lote de estoque' },
  produto: { colecao: 'estoque', rotulo: 'o produto' },
});

function milissegundos(ts) {
  return typeof ts?.toMillis === 'function' ? ts.toMillis() : 0;
}

function dadosPessoa(usuario) {
  return {
    uid: usuario?.uid || '',
    nome: usuario?.nome || usuario?.email || 'Equipe',
    perfil: usuario?.perfil || '',
  };
}

export class SolicitacaoExclusaoRepository {
  async solicitar({ tipo = 'receita', colecao = '', alvoId, alvoNome = '', motivo = '', codigoLote = '' }, usuario) {
    if (!pode(usuario?.perfil, 'exclusoes.solicitar')) {
      throw new Error('Somente o auxiliar solicita exclusão à confeiteira.');
    }

    let tipoResolvido = tipo;
    if (!TIPOS_EXCLUSAO[tipoResolvido]) {
      if (colecao === 'fichas_tecnicas') tipoResolvido = 'receita';
      else if (colecao === 'insumos') tipoResolvido = 'insumo';
      else if (colecao === 'estoque') tipoResolvido = 'produto';
    }

    const configTipo = TIPOS_EXCLUSAO[tipoResolvido];
    if (!configTipo) {
      throw new Error('Este tipo de item não pode ser excluído por solicitação.');
    }

    const colecaoAlvo = colecao || configTipo.colecao;
    const alvo = String(alvoId || '').trim();
    if (!alvo) throw new Error('Item inválido para solicitação de exclusão.');

    const existentes = await getDocs(
      query(
        collection(db, COLECAO_SOLICITACOES),
        where('solicitante.uid', '==', usuario.uid),
        where('tipo', '==', tipoResolvido),
        where('alvoId', '==', alvo),
        where('status', '==', 'pendente')
      )
    );
    if (!existentes.empty) return { id: existentes.docs[0].id, jaExistia: true };

    const ref = doc(collection(db, COLECAO_SOLICITACOES));
    await setDoc(ref, {
      id: ref.id,
      colecao: colecaoAlvo,
      tipo: tipoResolvido,
      alvoId: alvo,
      alvoNome: String(alvoNome || alvo),
      codigoLote: String(codigoLote || '').trim(),
      motivo: String(motivo || '').trim(),
      status: 'pendente',
      solicitante: dadosPessoa(usuario),
      vistoPeloSolicitante: false,
      criadoEm: serverTimestamp(),
    });
    return { id: ref.id, jaExistia: false };
  }

  observarPendentes(onAtualizar, onErro) {
    return onSnapshot(
      query(collection(db, COLECAO_SOLICITACOES), where('status', '==', 'pendente')),
      (snap) => {
        const lista = snap.docs
          .map((d) => ({ ...d.data(), id: d.id }))
          .sort((a, b) => milissegundos(b.criadoEm) - milissegundos(a.criadoEm));
        onAtualizar(lista);
      },
      (err) => {
        console.error('Erro ao observar solicitações pendentes:', err);
        if (onErro) onErro(err);
      }
    );
  }

  observarMinhas(uid, onAtualizar, onErro) {
    return onSnapshot(
      query(collection(db, COLECAO_SOLICITACOES), where('solicitante.uid', '==', uid)),
      (snap) => {
        const lista = snap.docs
          .map((d) => ({ ...d.data(), id: d.id }))
          .sort((a, b) => milissegundos(b.criadoEm) - milissegundos(a.criadoEm))
          .slice(0, 25);
        onAtualizar(lista);
      },
      (err) => {
        console.error('Erro ao observar minhas solicitações:', err);
        if (onErro) onErro(err);
      }
    );
  }

  async aprovar(solicitacao, usuario) {
    if (!pode(usuario?.perfil, 'exclusoes.aprovar')) {
      throw new Error('Somente a confeiteira pode aprovar exclusões.');
    }

    const tipo = solicitacao.tipo || 'receita';
    const colecao = solicitacao.colecao || TIPOS_EXCLUSAO[tipo]?.colecao;
    if (!colecao) {
      throw new Error('Coleção inválida na solicitação.');
    }

    // Caso especial: exclusão de LOTE de um insumo -> zera o saldo do lote atual, limpa código/validade e registra movimento
    if (tipo === 'lote' && colecao === 'insumos') {
      const insumoRef = doc(db, 'insumos', solicitacao.alvoId);
      const solRef = doc(db, COLECAO_SOLICITACOES, solicitacao.id);
      const movRef = doc(collection(db, 'movimentacoes_estoque'));

      await runTransaction(db, async (tx) => {
        const insSnap = await tx.get(insumoRef);
        if (insSnap.exists()) {
          const dados = insSnap.data() || {};
          const saldoAnterior = Number(dados.saldoAtual ?? dados.estoque ?? dados.saldoEstoque ?? 0);
          tx.update(insumoRef, {
            saldoAtual: 0,
            saldoEstoque: 0,
            estoque: 0,
            quantidade: 0,
            codigoLote: '',
            dataValidade: '',
            atualizadoEm: serverTimestamp(),
          });
          tx.set(movRef, {
            insumoId: solicitacao.alvoId,
            insumoNome: dados.nome || solicitacao.alvoNome || 'Insumo',
            operacao: 'descarte',
            saldoAnterior,
            quantidadeInformada: saldoAnterior,
            quantidadePadrao: saldoAnterior,
            saldoPosterior: 0,
            unidade: dados.unidadePadrao || dados.unidade || 'un',
            codigoLote: solicitacao.codigoLote || dados.codigoLote || '',
            observacao: `Exclusão de lote aprovada pela confeiteira${solicitacao.motivo ? `: ${solicitacao.motivo}` : ''}`,
            responsavel: usuario?.nome || 'Confeiteira',
            criadoEm: serverTimestamp(),
          });
        }
        tx.update(solRef, {
          status: 'aprovada',
          decididoPor: dadosPessoa(usuario),
          decididoEm: serverTimestamp(),
        });
      });
      return;
    }

    // Exclusão definitiva do documento (receita, ficha técnica, insumo ou produto)
    const alvoRef = doc(db, colecao, solicitacao.alvoId);
    const alvoSnap = await getDoc(alvoRef);
    const batch = writeBatch(db);

    if (alvoSnap.exists()) {
      if (colecao === 'insumos') {
        const dados = alvoSnap.data() || {};
        const saldoAnterior = Number(dados.saldoAtual ?? dados.estoque ?? 0);
        const movRef = doc(collection(db, 'movimentacoes_estoque'));
        batch.set(movRef, {
          insumoId: solicitacao.alvoId,
          insumoNome: dados.nome || solicitacao.alvoNome || 'Insumo',
          operacao: 'descarte',
          saldoAnterior,
          quantidadeInformada: saldoAnterior,
          quantidadePadrao: saldoAnterior,
          saldoPosterior: 0,
          unidade: dados.unidadePadrao || dados.unidade || 'un',
          observacao: `Insumo excluído após aprovação da confeiteira${solicitacao.motivo ? `: ${solicitacao.motivo}` : ''}`,
          responsavel: usuario?.nome || 'Confeiteira',
          criadoEm: serverTimestamp(),
        });
      }
      batch.delete(alvoRef);
    }

    batch.update(doc(db, COLECAO_SOLICITACOES, solicitacao.id), {
      status: 'aprovada',
      decididoPor: dadosPessoa(usuario),
      decididoEm: serverTimestamp(),
    });

    await batch.commit();
  }

  async recusar(solicitacao, usuario, motivo = '') {
    if (!pode(usuario?.perfil, 'exclusoes.aprovar')) {
      throw new Error('Somente a confeiteira pode recusar solicitações.');
    }
    const batch = writeBatch(db);
    batch.update(doc(db, COLECAO_SOLICITACOES, solicitacao.id), {
      status: 'recusada',
      motivoRecusa: String(motivo || '').trim(),
      decididoPor: dadosPessoa(usuario),
      decididoEm: serverTimestamp(),
    });
    await batch.commit();
  }

  async marcarComoVistas(ids = []) {
    if (ids.length === 0) return;
    const batch = writeBatch(db);
    for (const id of ids) {
      batch.update(doc(db, COLECAO_SOLICITACOES, id), { vistoPeloSolicitante: true });
    }
    await batch.commit();
  }
}
