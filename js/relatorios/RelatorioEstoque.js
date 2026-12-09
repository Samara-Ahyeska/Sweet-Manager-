// js/relatorios/RelatorioEstoque.js
// Relatório SÓ de estoque: vencidos, descartados, utilizados e repostos.
import { normalizarInsumoBanco } from '../model/ReceitaFactory.js';

// Campos onde a data do movimento pode estar gravada (o primeiro que for legível vale).
const CAMPOS_DATA = [
  'criadoEm', 'createdAt', 'timestamp', 'registradoEm', 'dataHoraISO',
  'dataHora', 'dataMovimento', 'dataOperacao', 'data',
];

const ESTILO_DASH_ID = 'dash-relatorio-estoque-style';

export function normalizarTexto(texto) {
  return String(texto ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// Aceita Timestamp do Firestore, Date, número, ISO ("2026-12-06T10:00") e "06/12/2026 10:00".
export function converterParaData(valor) {
  if (!valor) return null;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor;
  if (typeof valor.toDate === 'function') return converterParaData(valor.toDate());
  if (typeof valor === 'object' && typeof valor.seconds === 'number') {
    return new Date(valor.seconds * 1000);
  }
  if (typeof valor === 'number') {
    const d = new Date(valor < 1e12 ? valor * 1000 : valor);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof valor === 'string') {
    const s = valor.trim();
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2}))?/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0));
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function classificarOperacao(operacao) {
  const o = normalizarTexto(operacao);
  if (/descart|perda|quebra|vencid|estrag/.test(o)) return 'descartado';
  if (/entrada|reposi|compra|recebimento/.test(o)) return 'reposto';
  if (/baixa|saida|consumo|uso|utiliz|producao/.test(o)) return 'utilizado';
  return 'outro';
}

function nomeDaPessoa(r) {
  if (!r) return '';
  if (typeof r === 'object') return r.nome || r.email || '';
  return String(r);
}

export function lerMovimento(m = {}) {
  const data = CAMPOS_DATA.map((campo) => converterParaData(m[campo])).find(Boolean) || null;
  const quantidade = Number(m.quantidadePadrao ?? m.quantidadeInformada ?? m.quantidade ?? 0);
  return {
    data,
    operacao: String(m.operacao || ''),
    categoria: classificarOperacao(m.operacao),
    item: String(m.insumoNome || m.produtoNome || m.nome || m.insumoId || m.produtoId || '-'),
    quantidade: Number.isFinite(quantidade) ? quantidade : 0,
    unidade: String(m.unidade || m.unidadePadrao || ''),
    responsavel: nomeDaPessoa(m.responsavel),
    motivo: String(m.motivo || m.observacao || m.obs || m.justificativa || ''),
  };
}

export function totaisPorItem(registros = []) {
  const mapa = new Map();
  for (const r of registros) {
    const chave = `${r.item}|${r.unidade}`;
    const atual = mapa.get(chave) || { item: r.item, unidade: r.unidade, quantidade: 0, registros: 0 };
    atual.quantidade += r.quantidade;
    atual.registros += 1;
    mapa.set(chave, atual);
  }
  return [...mapa.values()].sort((a, b) => b.quantidade - a.quantidade);
}

export function montarRelatorioEstoque({ movimentos = [], insumos = [], de = null, ate = null, hoje = new Date() } = {}) {
  const lidos = movimentos.map(lerMovimento);
  const semData = lidos.filter((m) => !m.data).length;

  const noPeriodo = lidos.filter((m) => {
    if (!de && !ate) return true;
    if (!m.data) return false;
    if (de && m.data < de) return false;
    if (ate && m.data > ate) return false;
    return true;
  });

  const porCategoria = (categoria) => {
    const registros = noPeriodo
      .filter((m) => m.categoria === categoria)
      .sort((a, b) => (b.data?.getTime() || 0) - (a.data?.getTime() || 0));
    return { registros, totais: totaisPorItem(registros) };
  };

  // Vencidos: itens que continuam no estoque (saldo > 0) com a validade já passada.
  const inicioHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const vencidos = insumos
    .map(normalizarInsumoBanco)
    .map((i) => ({ ...i, _validade: converterParaData(i.validade) }))
    .filter((i) => i._validade && i._validade < inicioHoje && i.saldoAtual > 0)
    .map((i) => ({
      item: i.nome,
      tipo: i.tipo === 'embalagem' ? 'Embalagem' : 'Matéria-prima',
      saldo: i.saldoAtual,
      unidade: i.unidadePadrao,
      validade: i._validade,
      diasVencido: Math.round((inicioHoje - i._validade) / 86400000),
    }))
    .sort((a, b) => b.diasVencido - a.diasVencido);

  const descartados = porCategoria('descartado');
  const utilizados = porCategoria('utilizado');
  const repostos = porCategoria('reposto');

  return {
    periodo: { de, ate },
    geradoEm: hoje,
    semData,
    totalMovimentos: lidos.length,
    resumo: {
      vencidos: vencidos.length,
      descartados: descartados.registros.length,
      utilizados: utilizados.registros.length,
      repostos: repostos.registros.length,
    },
    vencidos,
    descartados,
    utilizados,
    repostos,
  };
}

// ---------- formatação ----------
const dois = (n) => String(n).padStart(2, '0');
export const formatarData = (d) => (d ? `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}` : '—');
export const formatarDataHora = (d) => (d ? `${formatarData(d)} ${dois(d.getHours())}:${dois(d.getMinutes())}` : 'sem data');
export const formatarQuantidade = (v, unidade = '') =>
  `${Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${unidade}`.trim();

function esc(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// ---------- dashboard (SVG + CSS, sem bibliotecas externas) ----------
function arredondarTopo(valor) {
  const v = Math.max(Number(valor) || 0, 1e-9);
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const bonito = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return bonito * exp;
}

function garantirEstilosDashboard(doc) {
  if (doc.getElementById(ESTILO_DASH_ID)) return;
  const style = doc.createElement('style');
  style.id = ESTILO_DASH_ID;
  style.textContent = `
    .dash-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; margin: 16px 0; }
    .dash-card { cursor: pointer; transition: transform .15s ease, box-shadow .15s ease; }
    .dash-card:hover { transform: translateY(-2px); }
    .dash-card h3 { margin: 0 0 2px; font-size: 1rem; }
    .dash-sub { margin: 0 0 10px; font-size: .8rem; opacity: .7; }
    .dash-svg { width: 100%; height: auto; display: block; }
    .dash-svg text { fill: currentColor; opacity: .65; font-size: 10px; }
    .dash-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: .78rem; margin-top: 8px; }
    .dash-dot { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: middle; }
    .dash-bar-row { display: grid; grid-template-columns: minmax(95px, 35%) 1fr auto; gap: 8px; align-items: center; margin: 9px 0; font-size: .85rem; }
    .dash-bar-nome { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dash-bar-track { background: rgba(128,128,128,.18); border-radius: 999px; height: 12px; overflow: hidden; }
    .dash-bar-fill { height: 100%; border-radius: 999px; }
    .dash-rosca-wrap { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
    .dash-rosca-wrap svg { width: 150px; height: 150px; flex: 0 0 auto; }
    .dash-rosca-legenda { flex: 1 1 140px; font-size: .85rem; }
    .dash-rosca-legenda div { display: flex; justify-content: space-between; gap: 10px; margin: 5px 0; }
    .dash-vazio { grid-column: 1 / -1; cursor: default; transform: none; }
    .dash-modal-backdrop[hidden] { display: none; }
    .dash-modal-backdrop {
      position: fixed; inset: 0; z-index: 1200;
      display: flex; align-items: center; justify-content: center;
      padding: 20px; background: rgba(0, 0, 0, .55);
    }
    .dash-modal-dialog {
      position: relative; width: min(920px, 96vw); max-height: 90vh; overflow: auto;
      background: var(--surface, #fff); color: var(--text, #2b2118);
      border: 1px solid var(--border, #eadfd2); border-radius: 16px;
      padding: 20px 24px 24px; box-shadow: 0 20px 50px rgba(0, 0, 0, .3);
    }
    .dash-modal-fechar {
      position: sticky; top: 0; float: right; z-index: 2;
      border: 1px solid var(--border, #eadfd2); background: var(--surface, #fff);
      color: inherit; border-radius: 999px; width: 34px; height: 34px;
      font-size: 1.1rem; line-height: 1; cursor: pointer;
    }
    .dash-modal-corpo .dash-card { cursor: default; transform: none; box-shadow: none; border: 0; padding: 0; margin: 0; }
    .dash-modal-corpo .dash-svg { max-height: 58vh; }
    .dash-modal-corpo .dash-rosca-wrap svg { width: 230px; height: 230px; }
    .dash-modal-corpo .dash-bar-row { font-size: .98rem; margin: 12px 0; }
    .dash-modal-corpo .dash-bar-track { height: 16px; }
  `;
  doc.head.appendChild(style);
}

function agruparPorDia(relatorio) {
  const todos = [
    ...(relatorio.repostos?.registros || []).map((r) => ({ ...r, _tipo: 'reposto' })),
    ...(relatorio.utilizados?.registros || []).map((r) => ({ ...r, _tipo: 'utilizado' })),
    ...(relatorio.descartados?.registros || []).map((r) => ({ ...r, _tipo: 'descartado' })),
  ].filter((r) => r.data instanceof Date && !Number.isNaN(r.data.getTime()));

  const mapa = new Map();
  for (const r of todos) {
    const chave = `${r.data.getFullYear()}-${dois(r.data.getMonth() + 1)}-${dois(r.data.getDate())}`;
    const rotulo = `${dois(r.data.getDate())}/${dois(r.data.getMonth() + 1)}`;
    if (!mapa.has(chave)) {
      mapa.set(chave, { rotulo, reposto: 0, saida: 0, registros: 0 });
    }
    const dia = mapa.get(chave);
    const qtd = Number(r.quantidade) || 0;
    if (r._tipo === 'reposto') {
      dia.reposto += qtd;
    } else {
      dia.saida += qtd;
    }
    dia.registros += 1;
  }

  return [...mapa.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, v]) => {
      const totalQtd = v.reposto + v.saida;
      const aproveitamento = totalQtd > 0 ? Math.round((v.reposto / totalQtd) * 100) : 0;
      return { ...v, aproveitamento };
    })
    .slice(-10);
}

function graficoRepostosSaidas(dias) {
  const W = 560, H = 250;
  const m = { t: 14, r: 12, b: 34, l: 52 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const maxBruto = Math.max(1, ...dias.flatMap((d) => [d.reposto, d.saida]));
  const max = arredondarTopo(maxBruto);
  const y = (v) => m.t + ih - (v / max) * ih;
  const base = m.t + ih;
  const rotuloEixo = (v) => (max < 10 ? v.toFixed(1) : String(Math.round(v)));

  const grade = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const v = max * f;
      return `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" stroke-opacity=".12" />
              <text x="${m.l - 6}" y="${y(v) + 3}" text-anchor="end">${rotuloEixo(v)}</text>`;
    })
    .join('');

  const groupW = iw / dias.length;
  const bw = Math.min(24, groupW * 0.34);

  const barras = dias
    .map((d, i) => {
      const x0 = m.l + groupW * i + groupW / 2;
      const rH = Math.max(0, base - y(d.reposto));
      const sH = Math.max(0, base - y(d.saida));
      return `
        <rect x="${x0 - bw - 1}" y="${y(d.reposto)}" width="${bw}" height="${rH}" rx="3" fill="#c2410c">
          <title>${esc(d.rotulo)}\nRepostos: ${d.reposto}</title>
        </rect>
        <rect x="${x0 + 1}" y="${y(d.saida)}" width="${bw}" height="${sH}" rx="3" fill="#15803d">
          <title>${esc(d.rotulo)}\nUtilizados / Descartados: ${d.saida}</title>
        </rect>
        <text x="${x0}" y="${H - 14}" text-anchor="middle">${esc(d.rotulo)}</text>`;
    })
    .join('');

  return `
    <article class="card dash-card" tabindex="0" role="button" aria-label="Ampliar gráfico Repostos por Saídas por dia">
      <h3>Repostos × Saídas por dia</h3>
      <p class="dash-sub">Últimos ${dias.length} dia(s) com movimentação no período (clique para ampliar)</p>
      <svg class="dash-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de barras com repostos e saídas por dia">
        ${grade}${barras}
      </svg>
      <div class="dash-legend">
        <span><i class="dash-dot" style="background:#c2410c"></i>Repostos</span>
        <span><i class="dash-dot" style="background:#15803d"></i>Utilizados / Descartados</span>
      </div>
    </article>`;
}

function graficoProporcaoReposicao(dias) {
  const W = 560, H = 250;
  const m = { t: 14, r: 16, b: 34, l: 44 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const y = (v) => m.t + ih - (Math.max(0, Math.min(100, v)) / 100) * ih;
  const x = (i) => m.l + (iw * (i + 0.5)) / dias.length;

  const grade = [0, 25, 50, 75, 100]
    .map(
      (v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" stroke-opacity=".12" />
              <text x="${m.l - 6}" y="${y(v) + 3}" text-anchor="end">${v}%</text>`
    )
    .join('');

  const pontos = dias.map((d, i) => `${x(i)},${y(d.aproveitamento)}`).join(' ');
  const circulos = dias
    .map(
      (d, i) => `
      <circle cx="${x(i)}" cy="${y(d.aproveitamento)}" r="4" fill="#2563eb">
        <title>${esc(d.rotulo)}\nProporção de reposição: ${d.aproveitamento}%</title>
      </circle>
      <text x="${x(i)}" y="${H - 14}" text-anchor="middle">${esc(d.rotulo)}</text>`
    )
    .join('');

  return `
    <article class="card dash-card" tabindex="0" role="button" aria-label="Ampliar gráfico Proporção de reposição por dia">
      <h3>Proporção de reposição por dia (%)</h3>
      <p class="dash-sub">Repostos sobre o volume movimentado nos últimos ${dias.length} dia(s) (clique para ampliar)</p>
      <svg class="dash-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de linha com a proporção de reposição por dia">
        ${grade}
        <polyline points="${pontos}" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        ${circulos}
      </svg>
    </article>`;
}

function graficoBarrasUtilizados(totaisUtilizados = []) {
  const lista = totaisUtilizados.slice(0, 8);
  const max = Math.max(1, ...lista.map((i) => Number(i.quantidade) || 0));

  const linhas = lista.length
    ? lista
        .map(
          (i) => `
        <div class="dash-bar-row">
          <span class="dash-bar-nome" title="${esc(i.item)}">${esc(i.item)}</span>
          <span class="dash-bar-track"><span class="dash-bar-fill" style="display:block;width:${((Number(i.quantidade) || 0) / max) * 100}%;background:#c2410c"></span></span>
          <strong>${esc(formatarQuantidade(i.quantidade, i.unidade))}</strong>
        </div>`
        )
        .join('')
    : '<p class="muted-text">Nenhum insumo utilizado no período.</p>';

  return `
    <article class="card dash-card" tabindex="0" role="button" aria-label="Ampliar gráfico Itens mais utilizados">
      <h3>Itens mais utilizados</h3>
      <p class="dash-sub">Volume acumulado no período (até 8 itens · clique para ampliar)</p>
      ${linhas}
    </article>`;
}

function graficoRoscaOcorrencias(resumo = {}) {
  const categorias = [
    { nome: 'Utilizados', qtd: Number(resumo.utilizados || 0), cor: '#c2410c' },
    { nome: 'Repostos', qtd: Number(resumo.repostos || 0), cor: '#15803d' },
    { nome: 'Descartados', qtd: Number(resumo.descartados || 0), cor: '#2563eb' },
    { nome: 'Vencidos', qtd: Number(resumo.vencidos || 0), cor: '#a21caf' },
  ].filter((c) => c.qtd > 0);

  const total = categorias.reduce((s, c) => s + c.qtd, 0);
  if (total === 0) {
    return `
      <article class="card dash-card dash-vazio">
        <h3>Participação por ocorrência</h3>
        <p class="muted-text">Sem registros de estoque para exibir.</p>
      </article>`;
  }

  let acumulado = 0;
  const segmentos = categorias
    .map((c) => {
      const pct = (c.qtd / total) * 100;
      const seg = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${c.cor}" stroke-width="6"
          stroke-dasharray="${pct} ${100 - pct}" stroke-dashoffset="${25 - acumulado}">
          <title>${esc(c.nome)}: ${c.qtd} (${Math.round(pct)}%)</title></circle>`;
      acumulado += pct;
      return seg;
    })
    .join('');

  const legenda = categorias
    .map(
      (c) => `
      <div>
        <span><i class="dash-dot" style="background:${c.cor}"></i>${esc(c.nome)}</span>
        <strong>${c.qtd} (${Math.round((c.qtd / total) * 100)}%)</strong>
      </div>`
    )
    .join('');

  return `
    <article class="card dash-card" tabindex="0" role="button" aria-label="Ampliar gráfico Participação por ocorrência">
      <h3>Participação por ocorrência</h3>
      <p class="dash-sub">Distribuição de registros e itens vencidos (clique para ampliar)</p>
      <div class="dash-rosca-wrap">
        <svg viewBox="0 0 42 42" role="img" aria-label="Gráfico de rosca com a participação por ocorrência no estoque">
          <circle cx="21" cy="21" r="15.9155" fill="none" stroke="currentColor" stroke-opacity=".1" stroke-width="6" />
          ${segmentos}
          <text x="21" y="22" text-anchor="middle" style="font-size:7px;font-weight:700;opacity:1">${total}</text>
          <text x="21" y="27.5" text-anchor="middle" style="font-size:3.2px">itens</text>
        </svg>
        <div class="dash-rosca-legenda">${legenda}</div>
      </div>
    </article>`;
}

function habilitarAmpliacaoDashboard(doc, dash) {
  let backdrop = doc.getElementById('dash-modal-ampliado');
  if (!backdrop) {
    backdrop = doc.createElement('div');
    backdrop.id = 'dash-modal-ampliado';
    backdrop.className = 'dash-modal-backdrop';
    backdrop.hidden = true;
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Gráfico ampliado');
    backdrop.innerHTML = `
      <div class="dash-modal-dialog">
        <button type="button" class="dash-modal-fechar" aria-label="Fechar visualização ampliada">×</button>
        <div class="dash-modal-corpo"></div>
      </div>
    `;
    doc.body.appendChild(backdrop);

    const fechar = () => {
      backdrop.hidden = true;
      backdrop.querySelector('.dash-modal-corpo').innerHTML = '';
    };

    backdrop.querySelector('.dash-modal-fechar').addEventListener('click', fechar);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) fechar();
    });
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !backdrop.hidden) fechar();
    });
  }

  if (dash.dataset.zoomBound === '1') return;
  dash.dataset.zoomBound = '1';

  const abrirCard = (card) => {
    if (!card || card.classList.contains('dash-vazio')) return;
    const corpo = backdrop.querySelector('.dash-modal-corpo');
    const clone = card.cloneNode(true);
    clone.removeAttribute('tabindex');
    clone.removeAttribute('role');
    corpo.innerHTML = '';
    corpo.appendChild(clone);
    backdrop.hidden = false;
  };

  dash.addEventListener('click', (e) => {
    abrirCard(e.target.closest('.dash-card'));
  });

  dash.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const card = e.target.closest('.dash-card');
      if (!card || card.classList.contains('dash-vazio')) return;
      e.preventDefault();
      abrirCard(card);
    }
  });
}

function renderizarDashboardEstoque(doc, relatorio) {
  const kpis = doc.getElementById('kpis-estoque');
  if (!kpis) return;
  garantirEstilosDashboard(doc);

  let dash = doc.getElementById('dashboard-estoque');
  if (!dash) {
    dash = doc.createElement('section');
    dash.id = 'dashboard-estoque';
    dash.className = 'dash-grid';
    dash.setAttribute('aria-label', 'Gráficos do relatório de estoque');
    kpis.insertAdjacentElement('afterend', dash);
  }

  const dias = agruparPorDia(relatorio);
  const temAlgumDado =
    dias.length > 0 ||
    (relatorio.utilizados?.totais?.length || 0) > 0 ||
    Number(relatorio.resumo?.vencidos || 0) > 0 ||
    Number(relatorio.resumo?.descartados || 0) > 0 ||
    Number(relatorio.resumo?.repostos || 0) > 0;

  if (!temAlgumDado) {
    dash.innerHTML = `
      <article class="card dash-card dash-vazio">
        <h3>Gráficos de estoque</h3>
        <p class="muted-text">Nenhum registro encontrado no período para montar os gráficos.</p>
      </article>`;
    return;
  }

  const diasParaGrafico =
    dias.length > 0
      ? dias
      : [{ rotulo: 'Hoje', reposto: 0, saida: 0, aproveitamento: 0 }];

  dash.innerHTML = [
    graficoRepostosSaidas(diasParaGrafico),
    graficoProporcaoReposicao(diasParaGrafico),
    graficoBarrasUtilizados(relatorio.utilizados?.totais || []),
    graficoRoscaOcorrencias(relatorio.resumo || {}),
  ].join('');

  habilitarAmpliacaoDashboard(doc, dash);
}

// ---------- tela ----------
const SECOES = [
  { chave: 'descartados', titulo: 'Descartados', vazio: 'Nenhum descarte no período.' },
  { chave: 'utilizados', titulo: 'Utilizados', vazio: 'Nenhuma utilização no período.' },
  { chave: 'repostos', titulo: 'Repostos', vazio: 'Nenhuma reposição no período.' },
];

export function renderizarRelatorioEstoque(doc, relatorio) {
  const { resumo } = relatorio;

  doc.getElementById('kpis-estoque').innerHTML = [
    ['VENCIDOS (EM ESTOQUE)', resumo.vencidos],
    ['DESCARTADOS', resumo.descartados],
    ['UTILIZADOS', resumo.utilizados],
    ['REPOSTOS', resumo.repostos],
  ]
    .map(([rotulo, valor]) => `<div class="kpi"><span class="kpi-rotulo">${rotulo}</span><strong class="kpi-valor">${valor}</strong></div>`)
    .join('');

  renderizarDashboardEstoque(doc, relatorio);

  const aviso = doc.getElementById('aviso-sem-data');
  if (aviso) {
    const temPeriodo = Boolean(relatorio.periodo.de || relatorio.periodo.ate);
    aviso.hidden = !(temPeriodo && relatorio.semData > 0);
    aviso.textContent = `${relatorio.semData} registro(s) de movimentação não têm data legível e ficaram de fora do período.`;
  }

  const blocos = [];

  // Vencidos
  blocos.push(`
    <section class="card" aria-labelledby="t-vencidos">
      <h2 id="t-vencidos">Vencidos <span class="contagem">${relatorio.vencidos.length}</span></h2>
      <p class="sub">Itens com validade vencida que ainda constam no estoque (situação de hoje, não depende do período).</p>
      ${relatorio.vencidos.length === 0
        ? '<p class="vazio">Nenhum item vencido em estoque.</p>'
        : `<div class="tabela-wrap"><table><thead><tr><th>Item</th><th>Tipo</th><th>Saldo</th><th>Validade</th><th>Vencido há</th></tr></thead><tbody>${relatorio.vencidos
            .map((v) => `<tr><td>${esc(v.item)}</td><td>${esc(v.tipo)}</td><td>${esc(formatarQuantidade(v.saldo, v.unidade))}</td><td>${formatarData(v.validade)}</td><td>${v.diasVencido} dia(s)</td></tr>`)
            .join('')}</tbody></table></div>`}
    </section>`);

  for (const { chave, titulo, vazio } of SECOES) {
    const { registros, totais } = relatorio[chave];
    blocos.push(`
    <section class="card" aria-labelledby="t-${chave}">
      <h2 id="t-${chave}">${titulo} <span class="contagem">${registros.length}</span></h2>
      ${registros.length === 0
        ? `<p class="vazio">${vazio}</p>`
        : `<h3>Total por item</h3>
      <div class="tabela-wrap"><table><thead><tr><th>Item</th><th>Quantidade</th><th>Registros</th></tr></thead><tbody>${totais
          .map((t) => `<tr><td>${esc(t.item)}</td><td>${esc(formatarQuantidade(t.quantidade, t.unidade))}</td><td>${t.registros}</td></tr>`)
          .join('')}</tbody></table></div>
      <h3>Registros</h3>
      <div class="tabela-wrap"><table><thead><tr><th>Data e hora</th><th>Item</th><th>Quantidade</th><th>Responsável</th><th>Motivo</th></tr></thead><tbody>${registros
          .map((r) => `<tr><td>${formatarDataHora(r.data)}</td><td>${esc(r.item)}</td><td>${esc(formatarQuantidade(r.quantidade, r.unidade))}</td><td>${esc(r.responsavel || '—')}</td><td>${esc(r.motivo || '—')}</td></tr>`)
          .join('')}</tbody></table></div>`}
    </section>`);
  }

  doc.getElementById('secoes-estoque').innerHTML = blocos.join('');
}