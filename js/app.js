// js/app.js
// Ponto de entrada MVC unificado para as telas principais (Confeiteira/Auxiliar, Estoque e Pedidos).
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { db } from './config/firebaseConfig.js';
import { ConfeiteiraController } from './controller/ConfeiteiraController.js';
import { ConfeiteiraView } from './view/ConfeiteiraView.js';
import { PedidoController } from './controller/PedidoController.js';
import { PedidoView } from './view/PedidoView.js';
import { EstoqueController } from './controller/EstoqueController.js';
import { EstoqueView } from './view/EstoqueView.js';
import { EstoqueMateriaPrimaRepository } from './service/EstoqueMateriaPrimaRepository.js';
import { PedidosEncomendaRepository } from './service/PedidosEncomendaRepository.js';
import { OrdemProducaoRepository } from './service/OrdemProducaoRepository.js';
import { PedidoService } from './service/PedidoService.js';
import { AuthService } from './service/AuthService.js';
import { ClienteRepository } from './service/ClienteRepository.js';
import { SolicitacaoExclusaoRepository } from './service/SolicitacaoExclusaoRepository.js';
import { ajustarNavegacao, ajustarTitulos, exigirAcesso, tornarSomenteLeitura } from './auth/Acesso.js';
import { montarBarraUsuario } from './auth/BarraUsuario.js';
import { pode } from './model/Perfis.js';
import { irParaArquivoView } from './rotas.js';
import {
  INSUMOS_BASE,
  RECEITAS_INICIAIS,
  normalizarInsumoBanco,
} from './model/ReceitaFactory.js';

document.documentElement.style.visibility = 'hidden';

const COLECAO_FICHAS_TECNICAS = 'fichas_tecnicas';
const COLECAO_PRODUTOS_ESTOQUE = 'estoque';
const COLECAO_RELATORIOS_PRODUCAO = 'relatorios_producao';
const DOC_RELATORIO_ATUAL = 'atual';
const LIMITE_HISTORICO_RELATORIO = 300;

let aplicacaoIniciada = false;

function sanitizarDocumentoFirestore(obj) {
  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizarDocumentoFirestore(item));
  }
  if (obj && typeof obj === 'object' && !(obj instanceof Date)) {
    const limpo = {};
    for (const [chave, valor] of Object.entries(obj)) {
      if (valor === undefined) continue;
      limpo[chave] = sanitizarDocumentoFirestore(valor);
    }
    return limpo;
  }
  return obj;
}

// Protege o repositório de estoque contra alterações manuais por perfis sem 'estoque.editar' (ex.: confeiteira).
function protegerRepositorioEstoque(repo, usuario) {
  for (const nome of ['cadastrarNovoInsumo', 'editarInsumo', 'registrarMovimentoManualRf07']) {
    const original = typeof repo[nome] === 'function' ? repo[nome].bind(repo) : null;
    if (!original) continue;
    repo[nome] = (...args) => {
      if (!pode(usuario?.perfil, 'estoque.editar')) {
        return Promise.reject(new Error('Seu perfil só tem permissão para visualizar o estoque.'));
      }
      return original(...args);
    };
  }
}

function criarStoreUnificada(usuarioAtivo) {
  const estoqueRepo = new EstoqueMateriaPrimaRepository();
  const pedidosRepo = new PedidosEncomendaRepository();
  const ordensProdRepo = new OrdemProducaoRepository();
  const clienteRepo = new ClienteRepository();
  const exclusoesRepo = new SolicitacaoExclusaoRepository();

  protegerRepositorioEstoque(estoqueRepo, usuarioAtivo);

  const observarInsumos = (onAtualizar, onErro) =>
    estoqueRepo.observarInsumos(onAtualizar, onErro);

  const cadastrarNovoInsumo = (payload) => estoqueRepo.cadastrarNovoInsumo(payload);
  const editarInsumo = (payload) => estoqueRepo.editarInsumo(payload);
  const registrarMovimentoManualRf07 = (payload) =>
    estoqueRepo.registrarMovimentoManualRf07(payload);

  const atualizarEstoqueProduto = (payload) =>
    estoqueRepo.atualizarEstoqueProdutoFinal({
      ...payload,
      responsavel: payload?.responsavel || usuarioAtivo,
    });

  const sincronizarConclusaoProducao = (producaoConcluida) =>
    estoqueRepo.sincronizarConclusaoProducao(producaoConcluida, usuarioAtivo);

  const observarFichasTecnicas = (onAtualizar, onErro) =>
    onSnapshot(
      collection(db, COLECAO_FICHAS_TECNICAS),
      (snap) => {
        const lista = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));
        onAtualizar(lista);
      },
      (err) => {
        console.error('Erro ao observar coleção fichas_tecnicas:', err);
        if (onErro) onErro(err);
      }
    );

  const observarProdutosEstoque = (onAtualizar, onErro) =>
    onSnapshot(
      collection(db, COLECAO_PRODUTOS_ESTOQUE),
      (snap) => {
        onAtualizar(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => {
        console.error('Erro ao observar coleção estoque:', err);
        if (onErro) onErro(err);
      }
    );

  const listarFichasTecnicas = async () => {
    const snap = await getDocs(collection(db, COLECAO_FICHAS_TECNICAS));
    return snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
  };

  const salvarFichaTecnica = async (ficha) => {
    if (!pode(usuarioAtivo?.perfil, 'receitas.editar')) {
      throw new Error('Seu perfil não tem permissão para salvar fichas técnicas.');
    }
    const idDoc = String(ficha?.id || ficha?.receitaId || '').trim();
    if (!idDoc) throw new Error('Identificador da ficha técnica inválido.');

    const payload = sanitizarDocumentoFirestore({
      ...ficha,
      id: idDoc,
      receitaId: idDoc,
      atualizadoEm: serverTimestamp(),
    });

    await setDoc(doc(db, COLECAO_FICHAS_TECNICAS, idDoc), payload, { merge: true });
  };

  const salvarFichasTecnicasEmLote = async (fichas = []) => {
    const batch = writeBatch(db);
    let total = 0;
    for (const ficha of fichas) {
      const idDoc = String(ficha?.id || ficha?.receitaId || '').trim();
      if (!idDoc) continue;
      const payload = sanitizarDocumentoFirestore({
        ...ficha,
        id: idDoc,
        receitaId: idDoc,
        atualizadoEm: serverTimestamp(),
      });
      batch.set(doc(db, COLECAO_FICHAS_TECNICAS, idDoc), payload, { merge: true });
      total += 1;
    }
    if (total > 0) await batch.commit();
    return total;
  };

  const observarRelatorioProducao = (onAtualizar, onErro) =>
    onSnapshot(
      doc(db, COLECAO_RELATORIOS_PRODUCAO, DOC_RELATORIO_ATUAL),
      (snap) => onAtualizar(snap.exists() ? snap.data() : null),
      (err) => {
        console.error('Erro ao observar relatório de produção:', err);
        if (onErro) onErro(err);
      }
    );

  const salvarRelatorioProducao = async (relatorio) => {
    const historico = Array.isArray(relatorio?.historico)
      ? relatorio.historico.slice(0, LIMITE_HISTORICO_RELATORIO)
      : [];
    const payload = sanitizarDocumentoFirestore({
      ...relatorio,
      historico,
      atualizadoEm: serverTimestamp(),
    });
    await setDoc(doc(db, COLECAO_RELATORIOS_PRODUCAO, DOC_RELATORIO_ATUAL), payload);
  };

  const observarPedidos = (onAtualizar, onErro) =>
    pedidosRepo.observarPedidos(onAtualizar, onErro);

  const atualizarStatusPedido = (pedidoId, novoStatus, extras) =>
    pedidosRepo.atualizarStatusPedido(pedidoId, novoStatus, extras);

  const observarOrdensEmProducao = (onAtualizar, onErro) =>
    ordensProdRepo.observarOrdensEmProducao(onAtualizar, onErro);

  const iniciarOrdemProducao = (ordemModelo, pedidoDoc = null) =>
    ordensProdRepo.iniciarOrdemComBaixaInsumos(ordemModelo, pedidoDoc, usuarioAtivo);

  const concluirOrdemProducao = (ordemId, pedidoId = null) =>
    ordensProdRepo.concluirOrdem(ordemId, pedidoId);

  const cancelarLoteProducao = (ordem, motivo) =>
    ordensProdRepo.cancelarLoteAvulsoComEstorno(ordem, motivo, usuarioAtivo);

  const cancelarPedido = (id, motivo = 'Cancelado pela equipe', insumosExtras = []) =>
    PedidoService.cancelarPedidoComEstorno(id, motivo, insumosExtras, usuarioAtivo);

  const excluirFichaTecnica = async (id) => {
    if (!pode(usuarioAtivo?.perfil, 'receitas.excluirDireto')) {
      throw new Error('Seu perfil precisa solicitar a exclusão à confeiteira.');
    }
    await deleteDoc(doc(db, COLECAO_FICHAS_TECNICAS, String(id)));
  };

  const solicitarExclusao = async (dados) => {
    if (!pode(usuarioAtivo?.perfil, 'exclusoes.solicitar')) {
      throw new Error('Seu perfil não pode solicitar exclusões.');
    }
    return exclusoesRepo.solicitar(dados, usuarioAtivo);
  };

  return {
    usuarioAtivo,
    pode: (acao) => pode(usuarioAtivo?.perfil, acao),
    sair: () => AuthService.sair(),
    exclusoesRepository: exclusoesRepo,
    excluirFichaTecnica,
    solicitarExclusao,
    estoqueRepository: estoqueRepo,
    pedidosRepository: pedidosRepo,
    ordensProducaoRepository: ordensProdRepo,
    insumos: INSUMOS_BASE.map(normalizarInsumoBanco),
    fichasTecnicas: RECEITAS_INICIAIS,
    pedidos: [],
    observarInsumos,
    observarEstoqueCompleto: observarInsumos,
    cadastrarNovoInsumo,
    editarInsumo,
    registrarMovimentoManualRf07,
    atualizarEstoqueProduto,
    sincronizarConclusaoProducao,
    observarFichasTecnicas,
    observarProdutosEstoque,
    listarFichasTecnicas,
    salvarFichaTecnica,
    salvarFichasTecnicasEmLote,
    observarRelatorioProducao,
    salvarRelatorioProducao,
    observarClientes: (onAtualizar, onErro) => clienteRepo.observarClientes(onAtualizar, onErro),
    cadastrarCliente: (dados) => clienteRepo.cadastrarCliente(dados, usuarioAtivo),
    observarPedidos,
    atualizarStatusPedido,
    observarOrdensEmProducao,
    iniciarOrdemProducao,
    concluirOrdemProducao,
    cancelarLoteProducao,
    escutarPedidosEmTempoReal: PedidoService.escutarPedidosEmTempoReal,
    escutarProximoNumeroPedido: PedidoService.escutarProximoNumeroPedido,
    escutarProdutosEmEstoque: PedidoService.escutarProdutosEmEstoque,
    salvarPedido: PedidoService.salvarComAutoincremento,
    cancelarPedido,
  };
}

async function iniciarAplicacao() {
  if (aplicacaoIniciada) return;

  const ehTelaPedidos = Boolean(document.getElementById('grade-produtos'));
  const ehTelaConfeiteira = Boolean(document.getElementById('modulo-receitas'));
  const ehTelaEstoque = Boolean(document.getElementById('tbody-estoque-insumos'));

  if (!ehTelaPedidos && !ehTelaConfeiteira && !ehTelaEstoque) {
    document.documentElement.style.visibility = '';
    return;
  }

  aplicacaoIniciada = true;

  const pagina = ehTelaPedidos ? 'pedidos' : ehTelaEstoque ? 'estoque' : 'confeiteira';
  let usuario = null;
  try {
    usuario = await exigirAcesso(pagina, AuthService);
  } catch (erro) {
    console.error('Falha ao verificar o acesso:', erro);
    irParaArquivoView('login.html');
    return;
  }
  if (!usuario) return;
  document.documentElement.style.visibility = '';

  const store = criarStoreUnificada(usuario);

  ajustarNavegacao(usuario);
  ajustarTitulos(usuario);
  montarBarraUsuario({
    usuario,
    repositorioExclusoes: store.exclusoesRepository,
    aoSair: () => store.sair(),
  });

  if (ehTelaEstoque && !pode(usuario.perfil, 'estoque.editar')) {
    document
      .querySelectorAll('main form')
      .forEach((form) =>
        tornarSomenteLeitura(form, 'Modo consulta: a confeiteira visualiza o estoque, sem modificá-lo.')
      );
  }

  if (ehTelaPedidos) {
    const viewPedido = new PedidoView(document);
    const controllerPedido = new PedidoController(viewPedido, store);
    controllerPedido.inicializar();
    return;
  }

  if (ehTelaEstoque) {
    const viewEstoque = new EstoqueView(document);
    try {
      const controllerEstoque = new EstoqueController(viewEstoque, store);
      controllerEstoque.inicializar();
      window.addEventListener('beforeunload', () => controllerEstoque.destruir());
    } catch (err) {
      console.error('Erro ao inicializar o módulo de estoque:', err);
      viewEstoque.mostrarToast(
        err?.message || 'Não foi possível inicializar o módulo de estoque.',
        'error'
      );
    }
    return;
  }

  if (ehTelaConfeiteira) {
    const viewConfeiteira = new ConfeiteiraView(document);
    try {
      const controllerConfeiteira = new ConfeiteiraController(viewConfeiteira, store);
      controllerConfeiteira.inicializar();
      window.addEventListener('beforeunload', () => controllerConfeiteira.destruir());
    } catch (err) {
      console.error('Erro ao inicializar o módulo da confeiteira:', err);
      viewConfeiteira.mostrarToast(
        err?.message || 'Não foi possível inicializar a aplicação.',
        'error'
      );
    }
  }
}

const iniciar = () =>
  iniciarAplicacao().catch((erro) => console.error('Erro ao iniciar a aplicação:', erro));

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciar);
} else {
  iniciar();
}
