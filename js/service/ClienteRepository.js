// js/service/ClienteRepository.js
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { db } from '../config/firebaseConfig.js';
import { validarCliente } from '../model/ClienteModel.js';

export const COLECAO_CLIENTES = 'clientes';

function nomeDoResponsavel(responsavel) {
  if (!responsavel) return null;
  if (typeof responsavel === 'string') return responsavel;
  return responsavel.nome || responsavel.email || responsavel.uid || null;
}

function normalizarDocumentoCliente(docId, data = {}) {
  const { criadoEm, ...resto } = data;
  const id = String(resto.id ?? docId).trim();
  const idadeBruta = resto.idade ?? resto.Idade ?? null;
  const idade =
    idadeBruta === '' || idadeBruta === null || idadeBruta === undefined
      ? null
      : Number(idadeBruta);

  return {
    ...resto,
    id,
    nome: String(resto.nome ?? '').trim(),
    endereco: String(resto.endereco ?? resto.Endereco ?? '').trim(),
    idade: Number.isFinite(idade) ? idade : null,
    cidade: String(resto.cidade ?? resto.Cidade ?? '').trim(),
    telefone: String(resto.telefone ?? '').trim(),
    cpf: String(resto.cpf ?? '').trim(),
  };
}

export class ClienteRepository {
  // Escuta a coleção "clientes" em tempo real (ordenada por nome).
  observarClientes(onAtualizar, onErro) {
    return onSnapshot(
      collection(db, COLECAO_CLIENTES),
      (snap) => {
        const lista = snap.docs
          .map((d) => normalizarDocumentoCliente(d.id, d.data()))
          .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
        onAtualizar(lista);
      },
      (err) => {
        console.error('Erro ao observar clientes:', err);
        if (onErro) onErro(err);
      }
    );
  }

  // Cadastra um cliente. Se já existir um com o mesmo telefone, devolve o existente.
  async cadastrarCliente(dados, responsavel = null) {
    const validacao = validarCliente(dados);
    if (!validacao.ok) {
      throw new Error(validacao.erros.join(' '));
    }

    const { telefoneDigitos } = validacao.dados;
    if (telefoneDigitos) {
      const existentes = await getDocs(
        query(collection(db, COLECAO_CLIENTES), where('telefoneDigitos', '==', telefoneDigitos))
      );
      if (!existentes.empty) {
        const d = existentes.docs[0];
        return { cliente: normalizarDocumentoCliente(d.id, d.data()), existente: true };
      }
    }

    const ref = doc(collection(db, COLECAO_CLIENTES));
    const registro = {
      ...validacao.dados,
      id: ref.id,
      criadoEm: serverTimestamp(),
      criadoPor: nomeDoResponsavel(responsavel),
    };

    await setDoc(ref, registro);

    const { criadoEm, ...clienteSemTimestamp } = registro;
    return { cliente: clienteSemTimestamp, existente: false };
  }
}