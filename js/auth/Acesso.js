// js/auth/Acesso.js
// Guardião de rotas e permissões por perfil, compatível com localhost em qualquer porta/pasta.
import {
  PAGINAS,
  normalizarPerfil,
  paginaDoArquivo,
  paginaInicial,
  pode,
  podeAcessarPagina,
} from '../model/Perfis.js';
import { irParaArquivoView, resolverCaminhoView } from '../rotas.js';

function arquivoAtual() {
  const raw = window.location.pathname.split('/').pop() || '';
  return raw || 'index.html';
}

export async function exigirAcesso(pagina, authService) {
  const usuario = await authService.obterUsuarioAtual();

  if (!usuario) {
    irParaArquivoView('login.html', { next: arquivoAtual() });
    return null;
  }

  const perfil = normalizarPerfil(usuario.perfil);
  usuario.perfil = perfil;

  if (!podeAcessarPagina(perfil, pagina)) {
    irParaArquivoView(paginaInicial(perfil), { aviso: 'sem-acesso' });
    return null;
  }

  return usuario;
}

export function ajustarNavegacao(usuario, doc = document) {
  const perfil = normalizarPerfil(usuario?.perfil);

  doc.querySelectorAll('nav a[href]').forEach((link) => {
    const pagina = paginaDoArquivo(link.getAttribute('href'));
    if (pagina) {
      if (!podeAcessarPagina(perfil, pagina)) {
        link.remove();
      } else {
        link.href = resolverCaminhoView(PAGINAS[pagina].arquivo);
        if (pagina === 'estoque' && !pode(perfil, 'estoque.editar')) {
          link.textContent = 'Estoque (consulta)';
        }
      }
    }
  });

  const nav = doc.querySelector('header nav') || doc.querySelector('nav');
  if (!nav) return;

  const atual = paginaDoArquivo(arquivoAtual());
  const presentes = new Set(
    [...nav.querySelectorAll('a[href]')]
      .map((a) => paginaDoArquivo(a.getAttribute('href')))
      .filter(Boolean)
  );

  const classePadrao =
    nav.querySelector('.nav-link') && !nav.querySelector('.nav-btn') ? 'nav-link' : 'nav-btn';

  for (const [pagina, info] of Object.entries(PAGINAS)) {
    if (pagina === atual || presentes.has(pagina)) continue;
    if (!podeAcessarPagina(perfil, pagina)) continue;

    const link = doc.createElement('a');
    link.href = resolverCaminhoView(info.arquivo);
    link.className = `${classePadrao}${pagina === atual ? ' active' : ''}`;
    if (pagina === atual) link.setAttribute('aria-current', 'page');
    link.textContent =
      pagina === 'estoque' && !pode(perfil, 'estoque.editar')
        ? 'Estoque (consulta)'
        : info.titulo;
    nav.appendChild(link);
  }
}

export function ajustarTitulos(usuario, doc = document) {
  const perfil = normalizarPerfil(usuario?.perfil);
  if (perfil === 'confeiteira') return;
  const novo = 'Receitas e Fichas Técnicas';
  doc.querySelectorAll('header *, .subbar-modulos *').forEach((el) => {
    if (
      el.children.length === 0 &&
      (el.textContent.trim() === 'Painel da Confeiteira' ||
        el.textContent.trim() === 'Receitas e Encomendas')
    ) {
      el.textContent = novo;
    }
  });
  const h1Rec = doc.getElementById('titulo-receitas');
  if (h1Rec) h1Rec.textContent = novo;
  if (/Painel da Confeiteira|Confeiteira/i.test(doc.title)) {
    doc.title = `SweetManager — ${novo}`;
  }
}

export function tornarSomenteLeitura(elemento, mensagem, doc = document) {
  if (!elemento) return;
  elemento.inert = true;
  elemento.classList.add('somente-leitura');
  elemento.style.opacity = '0.58';

  const aviso = doc.createElement('p');
  aviso.className = 'aviso-somente-leitura';
  aviso.setAttribute('role', 'note');
  aviso.textContent = mensagem;
  aviso.style.cssText =
    'margin:0 0 10px;padding:8px 12px;border-radius:10px;font-size:.84rem;font-weight:600;background:rgba(202,138,4,.15);color:inherit;';
  elemento.insertAdjacentElement('beforebegin', aviso);
}

export { PAGINAS };
