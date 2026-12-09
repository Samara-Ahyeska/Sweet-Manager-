// js/relatorios/ListaCompras.js
// Lista de compras: matéria-prima e embalagem com estoque BAIXO ou CRÍTICO (por saldo, não por validade).
import { normalizarInsumoBanco } from '../model/ReceitaFactory.js';

export const ORDEM_SITUACAO = { 'Sem saldo': 0, 'Crítico': 1, 'Baixo': 2 };

export function situacaoDoEstoque(saldo, minimo) {
  if (saldo <= 0) return 'Sem saldo';
  if (saldo <= minimo * 0.5) return 'Crítico';
  return 'Baixo';
}

export function formatarQuantidade(valor, unidade = '') {
  const n = Number(valor || 0);
  let texto = `${n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${unidade}`.trim();
  if ((unidade === 'g' || unidade === 'ml') && n >= 1000) {
    const grande = unidade === 'g' ? 'kg' : 'L';
    texto += ` (${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${grande})`;
  }
  return texto;
}

// "salvos": { [insumoId]: { comprar, incluir } } — o que a equipe já preencheu.
export function montarListaCompras(insumosBrutos = [], salvos = {}) {
  return insumosBrutos
    .map(normalizarInsumoBanco)
    .filter((i) => i.limiteMinimo > 0 && i.saldoAtual <= i.limiteMinimo)
    .map((i) => {
      const falta = Math.max(0, Number((i.limiteMinimo - i.saldoAtual).toFixed(3)));
      const salvo = salvos?.[i.id];
      const comprar = Number(salvo?.comprar);
      return {
        id: i.id,
        nome: i.nome,
        tipo: i.tipo === 'embalagem' ? 'Embalagem' : 'Matéria-prima',
        unidade: i.unidadePadrao,
        saldo: i.saldoAtual,
        minimo: i.limiteMinimo,
        falta,
        situacao: situacaoDoEstoque(i.saldoAtual, i.limiteMinimo),
        comprar: Number.isFinite(comprar) && salvo?.comprar !== undefined ? comprar : falta, // sugestão = o que falta
        incluir: salvo?.incluir !== false,
      };
    })
    .sort((a, b) => ORDEM_SITUACAO[a.situacao] - ORDEM_SITUACAO[b.situacao] || b.falta - a.falta);
}

export function itensParaCompra(linhas = []) {
  return linhas.filter((l) => l.incluir && Number(l.comprar) > 0);
}

export function estadoParaSalvar(linhas = []) {
  const itens = {};
  for (const l of linhas) itens[l.id] = { comprar: Number(l.comprar) || 0, incluir: Boolean(l.incluir) };
  return itens;
}

function esc(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function renderizarCompras(doc, linhas) {
  const corpo = doc.getElementById('tbody-compras');
  const vazio = doc.getElementById('compras-vazio');
  const tabela = doc.getElementById('tabela-compras');

  vazio.hidden = linhas.length > 0;
  tabela.hidden = linhas.length === 0;

  corpo.innerHTML = linhas
    .map(
      (l) => `<tr data-id="${esc(l.id)}" class="${l.incluir ? '' : 'linha-nao-incluida'}">
        <td><input type="checkbox" class="chk-incluir" ${l.incluir ? 'checked' : ''} aria-label="Incluir ${esc(l.nome)} na compra" /><span class="so-impressao">${l.incluir ? '[ x ]' : '[   ]'}</span></td>
        <td><strong>${esc(l.nome)}</strong><small class="tipo">${esc(l.tipo)}</small></td>
        <td><span class="selo sit-${esc(l.situacao.toLowerCase().replace(' ', '-'))}">${esc(l.situacao)}</span></td>
        <td>${esc(formatarQuantidade(l.saldo, l.unidade))}</td>
        <td>${esc(formatarQuantidade(l.minimo, l.unidade))}</td>
        <td><strong>${esc(formatarQuantidade(l.falta, l.unidade))}</strong></td>
        <td class="col-comprar">
          <input type="number" class="inp-comprar nao-imprimir" min="0" step="any" value="${l.comprar}" aria-label="Quantidade a comprar de ${esc(l.nome)}" />
          <span class="unid nao-imprimir">${esc(l.unidade)}</span>
          <strong class="qtd-comprar-print so-impressao">${esc(formatarQuantidade(l.comprar, l.unidade))}</strong>
        </td>
      </tr>`
    )
    .join('');

  const selecionados = itensParaCompra(linhas).length;
  doc.getElementById('resumo-compras').textContent = linhas.length
    ? `${linhas.length} item(ns) abaixo do estoque mínimo · ${selecionados} na lista de compra`
    : '';
}