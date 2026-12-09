// js/relatorios/PdfRelatorio.js
// Geração de PDF no navegador (jsPDF + AutoTable): Relatório de Estoque, Lista de Compras e Ficha Técnica.
import {
  formatarData,
  formatarDataHora,
  formatarQuantidade as quantidadeEstoque,
} from './RelatorioEstoque.js';
import { formatarQuantidade as quantidadeCompra, itensParaCompra } from './ListaCompras.js';
import { formatarQuantidadeUnidade } from '../model/ReceitaFactory.js';

const CDN_JSPDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const CDN_AUTOTABLE = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js';
const COR_PRIMARIA = [200, 109, 59];

function carregarScript(url) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = url;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Não foi possível carregar a biblioteca de PDF. Confira a internet.'));
    document.head.appendChild(s);
  });
}

export async function carregarJsPdf() {
  if (!window.jspdf?.jsPDF) await carregarScript(CDN_JSPDF);
  const JsPDF = window.jspdf?.jsPDF;
  if (!JsPDF) throw new Error('Biblioteca de PDF indisponível.');
  if (typeof new JsPDF().autoTable !== 'function') await carregarScript(CDN_AUTOTABLE);
  if (typeof new JsPDF().autoTable !== 'function') throw new Error('Plugin de tabelas do PDF indisponível.');
  return JsPDF;
}

const MARGEM = 40;

function iniciar(JsPDF, tituloDoc, linhasInfo) {
  const doc = new JsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...COR_PRIMARIA);
  doc.text('SweetManager', MARGEM, 48);
  doc.setFontSize(14);
  doc.setTextColor(40, 30, 25);
  doc.text(tituloDoc, MARGEM, 68);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(110, 95, 85);
  linhasInfo.forEach((linha, i) => doc.text(linha, MARGEM, 84 + i * 12));
  return { doc, y: 84 + linhasInfo.length * 12 + 14 };
}

function titulo(doc, y, textoTitulo) {
  if (y > doc.internal.pageSize.getHeight() - 110) {
    doc.addPage();
    y = 50;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(40, 30, 25);
  doc.text(textoTitulo, MARGEM, y);
  return y + 8;
}

function tabela(doc, y, head, body, extras = {}) {
  doc.autoTable({
    startY: y,
    head: [head],
    body,
    margin: { left: MARGEM, right: MARGEM },
    styles: { fontSize: 8.5, cellPadding: 4, textColor: [40, 30, 25] },
    headStyles: { fillColor: COR_PRIMARIA, textColor: 255 },
    alternateRowStyles: { fillColor: [250, 245, 238] },
    ...extras,
  });
  return doc.lastAutoTable.finalY + 18;
}

function texto(doc, y, conteudo) {
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(110, 95, 85);
  doc.text(conteudo, MARGEM, y + 8);
  return y + 26;
}

function numerarPaginas(doc) {
  const total = doc.internal.getNumberOfPages();
  const { width, height } = doc.internal.pageSize;
  for (let i = 1; i <= total; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(140, 125, 115);
    doc.text(`Página ${i} de ${total}`, width - MARGEM, height - 20, { align: 'right' });
  }
}

function periodoTexto({ de, ate }) {
  if (!de && !ate) return 'Período: todo o histórico';
  return `Período: ${de ? formatarData(de) : 'início'} a ${ate ? formatarData(ate) : 'hoje'}`;
}

export function construirPdfRelatorioEstoque(JsPDF, relatorio, { geradoPor = '' } = {}) {
  const { doc, y: y0 } = iniciar(JsPDF, 'Relatório de Estoque', [
    periodoTexto(relatorio.periodo),
    `Gerado em ${formatarDataHora(relatorio.geradoEm)}${geradoPor ? ` por ${geradoPor}` : ''}`,
  ]);
  let y = y0;

  y = titulo(doc, y, 'Resumo');
  y = tabela(doc, y, ['Situação', 'Quantidade'], [
    ['Vencidos (ainda em estoque)', String(relatorio.resumo.vencidos)],
    ['Descartados (registros no período)', String(relatorio.resumo.descartados)],
    ['Utilizados (registros no período)', String(relatorio.resumo.utilizados)],
    ['Repostos (registros no período)', String(relatorio.resumo.repostos)],
  ]);

  y = titulo(doc, y, 'Vencidos');
  if (relatorio.vencidos.length === 0) {
    y = texto(doc, y, 'Nenhum item vencido em estoque.');
  } else {
    y = tabela(
      doc, y,
      ['Item', 'Tipo', 'Saldo', 'Validade', 'Vencido há'],
      relatorio.vencidos.map((v) => [v.item, v.tipo, quantidadeEstoque(v.saldo, v.unidade), formatarData(v.validade), `${v.diasVencido} dia(s)`])
    );
  }

  for (const [chave, rotulo] of [['descartados', 'Descartados'], ['utilizados', 'Utilizados'], ['repostos', 'Repostos']]) {
    const { registros, totais } = relatorio[chave];
    y = titulo(doc, y, rotulo);
    if (registros.length === 0) {
      y = texto(doc, y, 'Nenhum registro no período.');
      continue;
    }
    y = tabela(
      doc, y,
      ['Item', 'Quantidade total', 'Registros'],
      totais.map((t) => [t.item, quantidadeEstoque(t.quantidade, t.unidade), String(t.registros)])
    );
    y = tabela(
      doc, y,
      ['Data e hora', 'Item', 'Quantidade', 'Responsável', 'Motivo'],
      registros.map((r) => [formatarDataHora(r.data), r.item, quantidadeEstoque(r.quantidade, r.unidade), r.responsavel || '-', r.motivo || '-'])
    );
  }

  numerarPaginas(doc);
  return doc;
}

export function construirPdfListaCompras(JsPDF, linhas, { geradoPor = '', geradoEm = new Date() } = {}) {
  const itens = itensParaCompra(linhas);
  const { doc, y: y0 } = iniciar(JsPDF, 'Lista de Compras', [
    `Gerada em ${formatarDataHora(geradoEm)}${geradoPor ? ` por ${geradoPor}` : ''}`,
    `${itens.length} item(ns) para comprar`,
  ]);

  tabela(
    doc, y0,
    ['', 'Item', 'Tipo', 'Situação', 'Em estoque', 'Mínimo', 'Falta p/ mínimo', 'A comprar'],
    itens.map((l) => [
      '[   ]', l.nome, l.tipo, l.situacao,
      quantidadeCompra(l.saldo, l.unidade), quantidadeCompra(l.minimo, l.unidade),
      quantidadeCompra(l.falta, l.unidade), quantidadeCompra(l.comprar, l.unidade),
    ]),
    { columnStyles: { 0: { cellWidth: 26 } }, styles: { fontSize: 8, cellPadding: 4, textColor: [40, 30, 25] } }
  );

  numerarPaginas(doc);
  return doc;
}

// ---------- ficha técnica & simulação de lotes ----------
export function construirPdfFichaTecnica(JsPDF, receita, simulacao, { geradoPor = '', geradoEm = new Date() } = {}) {
  const fmtMoeda = (v) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;
  const lotes = simulacao?.lotes || 1;
  const unidades = simulacao?.unidadesProduzidas || receita.rendimentoQtd;

  const { doc, y: y0 } = iniciar(JsPDF, `Ficha Técnica — ${receita.nome}`, [
    `Categoria: ${receita.categoria} · Rendimento base: ${receita.rendimentoQtd} ${receita.rendimentoUnid} · Tempo: ${receita.tempoExecucao}`,
    `Simulação: ${lotes} lote(s) (${unidades} ${receita.rendimentoUnid}) · Status: ${simulacao?.podeProduzir ? 'Produzível' : 'Estoque insuficiente'}`,
    `Gerada em ${formatarDataHora(geradoEm)}${geradoPor ? ` por ${geradoPor}` : ''}`,
  ]);

  let y = y0;

  y = titulo(doc, y, 'Resumo Financeiro da Simulação');
  y = tabela(doc, y, ['Indicador', 'Valor'], [
    ['Lotes simulados', `${lotes} lote(s) (${unidades} ${receita.rendimentoUnid})`],
    ['Custo total dos insumos e embalagens', fmtMoeda(simulacao?.custoTotal ?? receita.custoTotal)],
    ['Receita esperada', fmtMoeda(simulacao?.receitaEsperada ?? receita.receitaEsperada)],
    ['Lucro bruto estimado', fmtMoeda(simulacao?.lucroBruto ?? receita.lucroBruto)],
    ['Margem estimada', `${simulacao?.margem ?? receita.margemLucro}%`],
  ]);

  y = titulo(doc, y, 'Ingredientes e Impacto no Estoque');
  const insumosLista = simulacao?.insumos || receita.ingredientesDetalhados || [];
  y = tabela(
    doc,
    y,
    ['Ingrediente / Embalagem', 'Qtd Necessária', 'Custo', 'Estoque Atual', 'Situação'],
    insumosLista.map((i) => [
      i.nome,
      `${i.consumoNecessario ?? i.quantidadeInformada} ${i.unidadeExibicao || i.unidadeInformada}`,
      fmtMoeda(i.custoLoteItem ?? i.custoInsumo),
      formatarQuantidadeUnidade(i.saldoNaUnidadeEstoque ?? i.saldoEstoque, i.unidadePadrao),
      (i.temSaldoSuficiente ?? i.suficienteParaLote) ? 'Suficiente' : 'Insuficiente',
    ])
  );

  if (receita.modoPreparo) {
    y = titulo(doc, y, 'Modo de Preparo');
    const etapas = String(receita.modoPreparo)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    y = tabela(
      doc,
      y,
      ['Etapa', 'Descrição'],
      etapas.map((etapa, idx) => [String(idx + 1), etapa.replace(/^\d+[\).\-\s]+/, '')])
    );
  }

  numerarPaginas(doc);
  return doc;
}
