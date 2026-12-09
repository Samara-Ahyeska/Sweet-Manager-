// js/service/AuthService.js
// Autenticação por e-mail/senha (Firebase Auth) + perfil validado na coleção "usuarios".
import { auth, db } from '../config/firebaseConfig.js';
import { doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { normalizarPerfil, perfilValido } from '../model/Perfis.js';
import { PessoaFactory } from '../model/PessoaModels.js';

export const COLECAO_USUARIOS = 'usuarios';
const CHAVE_SESSAO = 'sweetmanager_usuario';

function traduzirErroAuth(err) {
  switch (err?.code) {
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-email':
      return 'E-mail ou senha incorretos.';
    case 'auth/user-disabled':
      return 'Este acesso foi desativado. Fale com a confeiteira.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Faça login na aba Entrar.';
    case 'auth/weak-password':
      return 'A senha deve ter pelo menos 6 caracteres.';
    case 'auth/network-request-failed':
      return 'Sem conexão com a internet.';
    default:
      return err?.message || 'Não foi possível entrar.';
  }
}

async function carregarUsuario(fbUser) {
  const snap = await getDoc(doc(db, COLECAO_USUARIOS, fbUser.uid));
  const dados = snap.exists() ? snap.data() : null;
  const perfilNorm = normalizarPerfil(dados?.perfil);

  if (!dados || dados.ativo === false || !perfilValido(perfilNorm)) {
    throw new Error('Seu acesso ainda não foi liberado ou está desativado. Fale com a confeiteira.');
  }

  const ator = PessoaFactory.criar({
    uid: fbUser.uid,
    id: fbUser.uid,
    nome: dados.nome || fbUser.displayName || fbUser.email,
    email: fbUser.email,
    perfil: perfilNorm,
    ativo: true,
  });

  const usuario = {
    ...ator.toJSON(),
    telefone: dados.telefone || '',
    endereco: dados.endereco || '',
    cidade: dados.cidade || '',
  };
  sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(usuario));
  return usuario;
}

function primeiroEstado() {
  return new Promise((resolve) => {
    const cancelar = onAuthStateChanged(auth, (fbUser) => {
      cancelar();
      resolve(fbUser);
    });
  });
}

export const AuthService = {
  auth,

  async entrar(email, senha) {
    await setPersistence(auth, browserSessionPersistence);
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, String(email || '').trim(), senha);
    } catch (err) {
      throw new Error(traduzirErroAuth(err));
    }
    try {
      return await carregarUsuario(cred.user);
    } catch (err) {
      await signOut(auth);
      sessionStorage.removeItem(CHAVE_SESSAO);
      throw err;
    }
  },

  async cadastrarCliente({ nome, cpf = '', email, senha, telefone, endereco = '', cidade = '' }) {
    await setPersistence(auth, browserSessionPersistence);
    let cred;
    try {
      cred = await createUserWithEmailAndPassword(auth, String(email || '').trim(), senha);
    } catch (err) {
      throw new Error(traduzirErroAuth(err));
    }

    const uid = cred.user.uid;
    const nomeLimpo = String(nome || '').trim();
    const cpfDigitos = String(cpf || '').replace(/\D/g, '');
    const cpfFormatado =
      cpfDigitos.length === 11
        ? `${cpfDigitos.slice(0, 3)}.${cpfDigitos.slice(3, 6)}.${cpfDigitos.slice(6, 9)}-${cpfDigitos.slice(9)}`
        : String(cpf || '').trim();
    const telLimpo = String(telefone || '').trim();
    const emailLimpo = String(email || '').trim().toLowerCase();

    await setDoc(doc(db, COLECAO_USUARIOS, uid), {
      uid,
      nome: nomeLimpo,
      cpf: cpfFormatado,
      cpfDigitos,
      email: emailLimpo,
      telefone: telLimpo,
      endereco: String(endereco || '').trim(),
      cidade: String(cidade || '').trim(),
      perfil: 'cliente',
      ativo: true,
      criadoEm: serverTimestamp(),
    });

    await setDoc(doc(db, 'clientes', uid), {
      nome: nomeLimpo,
      nomeBusca: nomeLimpo.toLowerCase(),
      cpf: cpfFormatado,
      cpfDigitos,
      email: emailLimpo,
      telefone: telLimpo,
      telefoneDigitos: telLimpo.replace(/\D/g, ''),
      endereco: String(endereco || '').trim(),
      cidade: String(cidade || '').trim(),
      criadoEm: serverTimestamp(),
    }).catch(() => {});

    return await carregarUsuario(cred.user);
  },

  async obterUsuarioAtual() {
    const fbUser = auth.currentUser || (await primeiroEstado());
    if (!fbUser) return null;
    try {
      return await carregarUsuario(fbUser);
    } catch (err) {
      console.warn('Acesso não liberado:', err.message);
      await signOut(auth);
      sessionStorage.removeItem(CHAVE_SESSAO);
      return null;
    }
  },

  async sair() {
    sessionStorage.removeItem(CHAVE_SESSAO);
    await signOut(auth);
  },

  async recuperarSenha(email) {
    try {
      await sendPasswordResetEmail(auth, String(email || '').trim());
    } catch (err) {
      throw new Error(traduzirErroAuth(err));
    }
  },
};
