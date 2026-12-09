// js/compras.js — página "Lista de Compras"
import { db } from './config/firebaseConfig.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { AuthService } from './service/AuthService.js';
import { SolicitacaoExclusaoRepository } from './service/SolicitacaoExclusaoRepository.js';
import { ajustarNavegacao, ajustarTitulos, exigirAcesso } from './auth/Acesso.js';
import { montarBarraUsuario } from './auth/BarraUsuario.js';
import { estadoParaSalvar, formatarQuantidade, montarListaCompras, renderizarCompras } from './relatorios/ListaCompras.js';
import { carregarJsPdf, construirPdfListaCompras } from './relatorios/PdfRelatorio.js';

document.documentElement.style.visibility = 'hidden';
const usuario = await exigirAcesso('compras', AuthService);

if (usuario) {
  document.documentElement.style.visibility = '';
  ajustarNavegacao(usuario);
  ajustarTitulos(usuario);
  montarBarraUsuario({
    usuario,
    repositorioExclusoes: new SolicitacaoExclusaoRepository(),
    aoSair: () => AuthService.sair(),
  });
  iniciar();
}

function iniciar() {
  const REF_LISTA = doc(db, 'listas_compra', 'atual');
  const aviso = document.getElementById('aviso-geral');
  const corpo = document.getElementById('tbody-compras');
  const btnPdf = document.getElementById('btn-pdf');

  let insumos = [];
  let linhas = [];
  let temporizador = null;

  const mostrarAviso = (texto, tipo = 'erro') => {
    aviso.textContent = texto;
    aviso.className = `aviso ${tipo}`;
    aviso.hidden = !texto;
  };

  // salva (com pequena espera) o que a equipe preencheu, para não perder ao recarregar
  function agendarSalvar() {
    clearTimeout(temporizador);
    temporizador = setTimeout(async () => {
      try {
        await setDoc(REF_LISTA, {
          itens: estadoParaSalvar(linhas),
          atualizadoEm: serverTimestamp(),
          atualizadoPor: usuario.nome,
        });
      } catch (err) {
        console.error('Erro ao salvar a lista de compras:', err);
        mostrarAviso('Não foi possível salvar as quantidades no banco (elas continuam na tela).');
      }
    }, 800);
  }

  async function carregar() {
    mostrarAviso('Carregando...', 'ok');
    try {
      const [snapInsumos, snapLista] = await Promise.all([
        getDocs(collection(db, 'insumos')),
        getDoc(REF_LISTA),
      ]);
      insumos = snapInsumos.docs.map((d) => ({ id: d.id, ...d.data() }));
      const salvos = snapLista.exists() ? snapLista.data().itens || {} : {};
      linhas = montarListaCompras(insumos, salvos);
      renderizarCompras(document, linhas);
      mostrarAviso('');
    } catch (err) {
      console.error(err);
      mostrarAviso(
        err.code === 'permission-denied'
          ? 'Sem permissão para ler o estoque. Confira as regras do Firestore.'
          : `Não foi possível carregar: ${err.message}`
      );
    }
  }

  corpo.addEventListener('input', (e) => {
    const tr = e.target.closest('tr');
    const linha = linhas.find((l) => l.id === tr?.dataset.id);
    if (!linha || !e.target.classList.contains('inp-comprar')) return;
    const valor = Number(String(e.target.value).replace(',', '.'));
    linha.comprar = Number.isFinite(valor) && valor >= 0 ? valor : 0;
    const spanPrint = tr.querySelector('.qtd-comprar-print');
    if (spanPrint) spanPrint.textContent = formatarQuantidade(linha.comprar, linha.unidade);
    agendarSalvar();
  });

  corpo.addEventListener('change', (e) => {
    const tr = e.target.closest('tr');
    const linha = linhas.find((l) => l.id === tr?.dataset.id);
    if (!linha || !e.target.classList.contains('chk-incluir')) return;
    linha.incluir = e.target.checked;
    tr.classList.toggle('linha-nao-incluida', !linha.incluir);
    const chkPrint = tr.querySelector('td:first-child .so-impressao');
    if (chkPrint) chkPrint.textContent = linha.incluir ? '[ x ]' : '[   ]';
    const total = linhas.filter((l) => l.incluir && l.comprar > 0).length;
    document.getElementById('resumo-compras').textContent =
      `${linhas.length} item(ns) abaixo do estoque mínimo · ${total} na lista de compra`;
    agendarSalvar();
  });

  document.getElementById('btn-sugestao').addEventListener('click', () => {
    linhas = montarListaCompras(insumos, {}); // volta à sugestão: comprar o que falta para o mínimo
    renderizarCompras(document, linhas);
    agendarSalvar();
  });
  document.getElementById('btn-recarregar').addEventListener('click', carregar);

  btnPdf.addEventListener('click', async () => {
    if (!linhas.some((l) => l.incluir && l.comprar > 0)) {
      mostrarAviso('Nenhum item marcado com quantidade maior que zero para comprar.');
      return;
    }
    btnPdf.disabled = true;
    btnPdf.textContent = 'Gerando PDF...';
    try {
      const JsPDF = await carregarJsPdf();
      const pdf = construirPdfListaCompras(JsPDF, linhas, { geradoPor: usuario.nome });
      const d = new Date();
      const dois = (n) => String(n).padStart(2, '0');
      pdf.save(`lista-de-compras_${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}.pdf`);
      mostrarAviso('');
    } catch (err) {
      console.error(err);
      mostrarAviso(`${err.message} Você também pode usar "Imprimir" e escolher "Salvar como PDF".`);
    } finally {
      btnPdf.disabled = false;
      btnPdf.textContent = 'Exportar PDF';
    }
  });

  document.getElementById('btn-imprimir').addEventListener('click', () => window.print());

  carregar();
}