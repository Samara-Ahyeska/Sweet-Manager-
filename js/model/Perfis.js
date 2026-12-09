// js/model/Perfis.js
// Definição centralizada de perfis (atores) e controle de acesso (RBAC).

export const PERFIS = Object.freeze({
  CONFEITEIRA: 'confeiteira',
  AUXILIAR: 'auxiliar',
  ATENDENTE: 'atendente',
  CLIENTE: 'cliente',
});

export const ROTULOS_PERFIL = Object.freeze({
  confeiteira: 'Confeiteira',
  auxiliar: 'Auxiliar de Confeiteira',
  atendente: 'Atendente',
  cliente: 'Cliente',
});

export function normalizarPerfil(perfilBruto) {
  const p = String(perfilBruto || '').trim().toLowerCase();
  if (p === 'auxiliar_confeiteira' || p === 'auxiliar') return PERFIS.AUXILIAR;
  if (p === 'confeiteira') return PERFIS.CONFEITEIRA;
  if (p === 'atendente') return PERFIS.ATENDENTE;
  if (p === 'cliente') return PERFIS.CLIENTE;
  return p;
}

// Páginas do sistema (todas servidas de /view/*.html ou rotas equivalentes).
export const PAGINAS = Object.freeze({
  confeiteira: { arquivo: 'confeiteira.html', titulo: 'Painel da Confeiteira' },
  estoque: { arquivo: 'estoque.html', titulo: 'Estoque e Lotes' },
  pedidos: { arquivo: 'pedidos.html', titulo: 'Pedidos e Balcão' },
  relatorioEstoque: { arquivo: 'relatorio-estoque.html', titulo: 'Relatório de Estoque' },
  compras: { arquivo: 'compras.html', titulo: 'Lista de Compras' },
  equipe: { arquivo: 'equipe.html', titulo: 'Equipe' },
  cliente: { arquivo: 'cliente.html', titulo: 'Cardápio e Encomendas' },
});

// Quem pode acessar cada página (a primeira é a página inicial do perfil).
// - Confeiteira: receitas/ficha técnica/produção/encomendas/relatório produção, consulta estoque, relatório estoque, compras, equipe.
// - Auxiliar: receitas/ficha técnica (sem encomendas/produção/relatório produção), estoque e lotes (cadastra/edita/solicita exclusão), lista de compras.
// - Atendente: somente pedidos.
// - Cliente: somente vitrine de cardápio e encomendas (RF01).
export const ACESSO_PAGINAS = Object.freeze({
  confeiteira: ['confeiteira', 'estoque', 'relatorioEstoque', 'compras', 'equipe'],
  auxiliar: ['confeiteira', 'estoque', 'compras'],
  atendente: ['pedidos'],
  cliente: ['cliente'],
});

// Matriz de ações permitidas por perfil.
export const ACOES = Object.freeze({
  // Atendente: único com acesso a pedidos
  'pedidos.acessar': ['atendente'],
  'pedidos.criar': ['atendente'],
  'pedidos.cancelar': ['atendente'],
  'pedidos.entregar': ['atendente'],
  'clientes.gerenciar': ['atendente'],

  // Receitas e fichas técnicas
  'receitas.cadastrar': ['confeiteira', 'auxiliar'],
  'receitas.editar': ['confeiteira', 'auxiliar'],
  'receitas.excluirDireto': ['confeiteira'],

  // Produção, encomendas e relatórios
  'producao.executar': ['confeiteira'],
  'encomendas.gerenciar': ['confeiteira'],
  'relatorio.producao': ['confeiteira'],
  'relatorio.estoque': ['confeiteira'],

  // Estoque e insumos/lotes: confeiteira NÃO modifica manualmente; auxiliar cadastra e edita
  'estoque.visualizar': ['confeiteira', 'auxiliar'],
  'estoque.editar': ['auxiliar'],

  // Lista de compras
  'compras.editar': ['confeiteira', 'auxiliar'],

  // Solicitações de exclusão (receitas, fichas técnicas, lotes e insumos)
  'exclusoes.solicitar': ['auxiliar'],
  'exclusoes.aprovar': ['confeiteira'],

  // Gestão de equipe: somente confeiteira
  'equipe.gerenciar': ['confeiteira'],

  // Portal do cliente (RF01): visualizar cardápio disponível e solicitar encomenda
  'cliente.encomendar': ['cliente'],
});

export function perfilValido(perfil) {
  const norm = normalizarPerfil(perfil);
  return Object.prototype.hasOwnProperty.call(ACESSO_PAGINAS, norm);
}

export function podeAcessarPagina(perfil, pagina) {
  const norm = normalizarPerfil(perfil);
  return perfilValido(norm) && ACESSO_PAGINAS[norm].includes(pagina);
}

export function pode(perfil, acao) {
  const norm = normalizarPerfil(perfil);
  return Boolean(ACOES[acao] && ACOES[acao].includes(norm));
}

export function paginaInicial(perfil) {
  const norm = normalizarPerfil(perfil);
  const chave = perfilValido(norm) ? ACESSO_PAGINAS[norm][0] : null;
  return chave ? PAGINAS[chave].arquivo : 'login.html';
}

export function paginaDoArquivo(nomeArquivo) {
  const alvo = String(nomeArquivo || '')
    .split('?')[0]
    .split('#')[0]
    .split('/')
    .pop()
    .replace(/\.html$/i, '');

  if (!alvo || alvo === 'index' || alvo === 'login') return null;

  const achada = Object.entries(PAGINAS).find(
    ([chave, info]) =>
      info.arquivo.replace(/\.html$/i, '') === alvo || chave.toLowerCase() === alvo.toLowerCase()
  );
  return achada ? achada[0] : null;
}
