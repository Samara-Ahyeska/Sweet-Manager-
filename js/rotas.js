// js/rotas.js
// Resolução universal de rotas para funcionar em qualquer servidor localhost
// (Node server.mjs, VS Code Live Server, npx serve, python -m http.server),
// esteja o usuário em /index.html ou em /view/*.html.

export const ARQUIVOS_PAGINA = Object.freeze({
  home: 'login.html',
  login: 'login.html',
  confeiteira: 'confeiteira.html',
  estoque: 'estoque.html',
  pedidos: 'pedidos.html',
  relatorioEstoque: 'relatorio-estoque.html',
  compras: 'compras.html',
  equipe: 'equipe.html',
});

export function resolverCaminhoView(arquivoHtml, parametros = {}) {
  const limpo = String(arquivoHtml || 'login.html')
    .replace(/^\/+/, '')
    .replace(/^\.\//, '')
    .replace(/^view\//, '');

  const pathname = window.location.pathname || '';
  const estaDentroDeView = /\/view(\/|$)/i.test(pathname);
  const base = estaDentroDeView ? `./${limpo}` : `./view/${limpo}`;

  const entries = Object.entries(parametros || {}).filter(
    ([, v]) => v !== undefined && v !== null && v !== ''
  );
  const query = entries.length > 0 ? `?${new URLSearchParams(entries).toString()}` : '';
  return `${base}${query}`;
}

export function irParaArquivoView(arquivoHtml, parametros = {}) {
  window.location.replace(resolverCaminhoView(arquivoHtml, parametros));
}

export function irPara(nomeRota, parametros = {}) {
  const arquivo = ARQUIVOS_PAGINA[nomeRota] || ARQUIVOS_PAGINA.login;
  irParaArquivoView(arquivo, parametros);
}
