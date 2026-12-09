// js/service/UsuarioRepository.js
// Gestão de equipe exclusiva da confeiteira (Factory Method + app Firebase secundário para não deslogar).
import { db, firebaseConfig } from '../config/firebaseConfig.js';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { deleteApp, initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { normalizarPerfil, perfilValido, pode } from '../model/Perfis.js';
import { PessoaFactory } from '../model/PessoaModels.js';
import { COLECAO_USUARIOS } from './AuthService.js';

function traduzirErro(err) {
  switch (err?.code) {
    case 'auth/email-already-in-use':
      return 'Já existe um acesso cadastrado com esse e-mail.';
    case 'auth/invalid-email':
      return 'E-mail inválido.';
    case 'auth/weak-password':
      return 'Senha fraca: use pelo menos 6 caracteres.';
    case 'permission-denied':
      return 'Sem permissão no Firestore para gerenciar a equipe.';
    default:
      return err?.message || 'Não foi possível concluir a operação.';
  }
}

function exigirPermissaoEquipe(usuarioExecutor) {
  if (!usuarioExecutor || !pode(usuarioExecutor.perfil, 'equipe.gerenciar')) {
    throw new Error('Somente a confeiteira pode cadastrar ou gerenciar membros da equipe.');
  }
}

export class UsuarioRepository {
  observarUsuarios(onAtualizar, onErro) {
    return onSnapshot(
      collection(db, COLECAO_USUARIOS),
      (snap) => {
        const lista = snap.docs
          .map((d) => {
            const data = d.data() || {};
            return {
              ...data,
              uid: d.id,
              perfil: normalizarPerfil(data.perfil),
              ativo: data.ativo !== false,
            };
          })
          .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
        onAtualizar(lista);
      },
      (err) => {
        console.error('Erro ao observar usuários:', err);
        if (onErro) onErro(err);
      }
    );
  }

  async criarUsuario({ nome, email, senha, perfil }, criadoPor) {
    exigirPermissaoEquipe(criadoPor);

    const nomeLimpo = String(nome || '').trim();
    const emailLimpo = String(email || '').trim().toLowerCase();
    const perfilNorm = normalizarPerfil(perfil);

    if (nomeLimpo.length < 2) throw new Error('Informe o nome completo (mín. 2 caracteres).');
    if (!emailLimpo || !/^\S+@\S+\.\S+$/.test(emailLimpo)) throw new Error('Informe um e-mail válido.');
    if (String(senha || '').length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
    if (!perfilValido(perfilNorm)) throw new Error('Selecione um perfil válido.');

    // Valida via Factory Method de Pessoa antes de criar no Firebase Auth
    const ator = PessoaFactory.criar({
      nome: nomeLimpo,
      email: emailLimpo,
      perfil: perfilNorm,
      ativo: true,
    });

    const appSecundario = initializeApp(firebaseConfig, `cadastro-${Date.now()}`);
    let uid;
    try {
      const authSecundario = getAuth(appSecundario);
      const cred = await createUserWithEmailAndPassword(authSecundario, ator.email, senha);
      uid = cred.user.uid;
      await signOut(authSecundario);
    } catch (err) {
      throw new Error(traduzirErro(err));
    } finally {
      await deleteApp(appSecundario).catch(() => {});
    }

    try {
      await setDoc(doc(db, COLECAO_USUARIOS, uid), {
        uid,
        nome: ator.nome,
        email: ator.email,
        perfil: ator.perfil,
        ativo: true,
        criadoEm: serverTimestamp(),
        criadoPor: criadoPor?.uid || null,
        criadoPorNome: criadoPor?.nome || 'Confeiteira',
      });
    } catch (err) {
      throw new Error(
        `A conta de login foi criada, mas o perfil não pôde ser salvo (${traduzirErro(err)}).`
      );
    }
    return uid;
  }

  async definirAtivo(uid, ativo, executor) {
    exigirPermissaoEquipe(executor);
    if (uid === executor.uid) {
      throw new Error('Você não pode desativar o seu próprio acesso.');
    }
    await updateDoc(doc(db, COLECAO_USUARIOS, uid), {
      ativo: Boolean(ativo),
      atualizadoEm: serverTimestamp(),
    });
  }

  async alterarPerfil(uid, perfil, executor) {
    exigirPermissaoEquipe(executor);
    if (uid === executor.uid) {
      throw new Error('Você não pode alterar o seu próprio perfil.');
    }
    const perfilNorm = normalizarPerfil(perfil);
    if (!perfilValido(perfilNorm)) throw new Error('Perfil inválido.');
    await updateDoc(doc(db, COLECAO_USUARIOS, uid), {
      perfil: perfilNorm,
      atualizadoEm: serverTimestamp(),
    });
  }
}
