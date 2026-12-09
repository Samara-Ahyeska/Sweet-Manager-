// js/relatorio-estoque.js — página "Relatório de Estoque"
import { db } from './config/firebaseConfig.js';
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { AuthService } from './service/AuthService.js';
import { SolicitacaoExclusaoRepository } from './service/SolicitacaoExclusaoRepository.js';
import { ajustarNavegacao, ajustarTitulos, exigirAcesso } from './auth/Acesso.js';
import { montarBarraUsuario } from './auth/BarraUsuario.js';
import { montarRelatorioEstoque, renderizarRelatorioEstoque } from './relatorios/RelatorioEstoque.js';
import { carregarJsPdf, construirPdfRelatorioEstoque } from './relatorios/PdfRelatorio.js';

document.documentElement.style.visibility = 'hidden';
const usuario = await exigirAcesso('relatorioEstoque', AuthService);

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

function dataParaCampo(d) {
  const dois = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

function iniciar() {
  const inputDe = document.getElementById('filtro-de');
  const inputAte = document.getElementById('filtro-ate');
  const aviso = document.getElementById('aviso-geral');
  const btnPdf = document.getElementById('btn-pdf');
  const modoDepuracao = new URLSearchParams(window.location.search).has('debug');

  const hoje = new Date();
  const inicio = new Date(hoje);
  inicio.setDate(inicio.getDate() - 30);
  inputDe.value = dataParaCampo(inicio);
  inputAte.value = dataParaCampo(hoje);

  let movimentos = [];
  let insumos = [];
  let relatorioAtual = null;

  const mostrarAviso = (texto, erro = true) => {
    aviso.textContent = texto;
    aviso.className = `aviso ${erro ? 'erro' : 'ok'}`;
    aviso.hidden = !texto;
  };

  // período escolhido (do início do dia "de" até o fim do dia "até")
  function periodo() {
    const de = inputDe.value ? new Date(`${inputDe.value}T00:00:00`) : null;
    const ate = inputAte.value ? new Date(`${inputAte.value}T23:59:59`) : null;
    return { de, ate };
  }

  function gerar() {
    const { de, ate } = periodo();
    if (de && ate && de > ate) {
      mostrarAviso('A data inicial não pode ser depois da data final.');
      return;
    }
    mostrarAviso('');
    relatorioAtual = montarRelatorioEstoque({ movimentos, insumos, de, ate });
    renderizarRelatorioEstoque(document, relatorioAtual);
  }

  async function carregar() {
    mostrarAviso('Carregando dados...', false);
    try {
      const [snapMov, snapIns] = await Promise.all([
        getDocs(collection(db, 'movimentacoes_estoque')),
        getDocs(collection(db, 'insumos')),
      ]);
      movimentos = snapMov.docs.map((d) => ({ id: d.id, ...d.data() }));
      insumos = snapIns.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (modoDepuracao) {
        console.log('Exemplo de movimentação (para conferir os nomes dos campos):', movimentos[0]);
        console.log('Exemplo de insumo:', insumos[0]);
      }
      gerar();
    } catch (err) {
      console.error(err);
      mostrarAviso(
        err.code === 'permission-denied'
          ? 'Sem permissão para ler os dados de estoque. Confira as regras do Firestore.'
          : `Não foi possível carregar os dados: ${err.message}`
      );
    }
  }

  document.getElementById('btn-atualizar').addEventListener('click', gerar);
  document.getElementById('btn-recarregar').addEventListener('click', carregar);
  [inputDe, inputAte].forEach((el) => el.addEventListener('change', gerar));

  btnPdf.addEventListener('click', async () => {
    if (!relatorioAtual) return;
    btnPdf.disabled = true;
    btnPdf.textContent = 'Gerando PDF...';
    try {
      const JsPDF = await carregarJsPdf();
      const doc = construirPdfRelatorioEstoque(JsPDF, relatorioAtual, { geradoPor: usuario.nome });
      doc.save(`relatorio-estoque_${dataParaCampo(new Date())}.pdf`);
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