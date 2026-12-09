// js/auth/BarraUsuario.js
// Barra superior de usuário: nome + perfil, botão Sair e sino de notificações de exclusão
// (posicionamento inteligente na viewport para nunca cortar nas bordas da tela).
import { ROTULOS_PERFIL, normalizarPerfil, pode } from '../model/Perfis.js';
import { irParaArquivoView } from '../rotas.js';

const ESTILO_ID = 'barra-usuario-style';

const ROTULOS_TIPO = {
  receita: 'a receita',
  ficha_tecnica: 'a ficha técnica',
  insumo: 'o insumo',
  lote: 'o lote de estoque',
  produto: 'o produto',
};
const ROTULOS_STATUS = { pendente: 'Aguardando', aprovada: 'Aprovada', recusada: 'Recusada' };

function esc(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function formatarData(ts) {
  const d = typeof ts?.toDate === 'function' ? ts.toDate() : null;
  return d
    ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '';
}

function injetarEstilos(doc) {
  if (doc.getElementById(ESTILO_ID)) return;
  const style = doc.createElement('style');
  style.id = ESTILO_ID;
  style.textContent = `
    .ub { position: relative; display: flex; align-items: center; gap: 10px; margin-left: auto; }
    .ub-usuario { display: flex; flex-direction: column; line-height: 1.15; text-align: right; font-size: .84rem; }
    .ub-usuario small { opacity: .65; font-size: .72rem; }
    .ub button { font: inherit; cursor: pointer; }
    .ub-sair, .ub-sino { border: 1px solid var(--border, #eadfd2); background: var(--surface, #fff); color: inherit; border-radius: 999px; padding: 6px 13px; font-size: .8rem; font-weight: 600; }
    .ub-sair:hover, .ub-sino:hover { background: var(--primary-soft, #fdf1e8); }
    .ub-sino { position: relative; padding: 6px 10px; }
    .ub-badge { position: absolute; top: -6px; right: -6px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 999px; background: #c2410c; color: #fff; font-size: .68rem; line-height: 18px; text-align: center; }
    .ub-painel {
      position: fixed;
      top: 60px;
      left: 12px;
      z-index: 2000;
      width: min(390px, calc(100vw - 24px));
      max-height: min(72vh, calc(100vh - 80px));
      overflow-y: auto;
      padding: 14px 16px;
      background: var(--surface, #fff);
      color: var(--text, #2b2118);
      border: 1px solid var(--border, #eadfd2);
      border-radius: 14px;
      box-shadow: 0 14px 36px rgba(0,0,0,.2);
      text-align: left;
      word-break: break-word;
    }
    .ub-painel[hidden], .ub-badge[hidden], .ub-sino[hidden], .ub-aviso[hidden] { display: none !important; }
    .ub-painel h3 { margin: 0 0 8px; font-size: .95rem; }
    .ub-lista { list-style: none; margin: 0; padding: 0; }
    .ub-item { padding: 10px 0; border-top: 1px solid var(--border, #eadfd2); font-size: .85rem; }
    .ub-item:first-child { border-top: 0; }
    .ub-item small { display: block; opacity: .75; margin-top: 3px; }
    .ub-acoes { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
    .ub-acoes button { padding: 6px 12px; border-radius: 8px; border: 1px solid var(--border, #eadfd2); background: transparent; color: inherit; font-size: .78rem; font-weight: 600; }
    .ub-acoes .ub-aprovar { background: #c2410c; border-color: #c2410c; color: #fff; }
    .ub-acoes button:disabled { opacity: .6; cursor: wait; }
    .ub-status { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: .7rem; font-weight: 700; }
    .ub-status.st-pendente { background: rgba(202,138,4,.18); color: #854d0e; }
    .ub-status.st-aprovada { background: rgba(21,128,61,.18); color: #166534; }
    .ub-status.st-recusada { background: rgba(185,28,28,.16); color: #991b1b; }
    .ub-vazio { opacity: .7; font-size: .85rem; margin: 6px 0; }
    .ub-aviso { margin: 0 0 8px; padding: 6px 10px; border-radius: 8px; font-size: .8rem; background: rgba(21,128,61,.14); }
    .ub-aviso.erro { background: rgba(185,28,28,.14); }
  `;
  doc.head.appendChild(style);
}

function ocultarBlocoUsuarioAntigo(header, raiz, usuario) {
  header.querySelectorAll('button, a').forEach((el) => {
    if (raiz.contains(el)) return;
    if (el.textContent.trim().toLowerCase() !== 'sair') return;

    const pai = el.parentElement;
    const seguro =
      pai &&
      pai !== header &&
      !pai.contains(raiz) &&
      !pai.querySelector('nav, h1, h2, [class*="brand"]');
    if (seguro) {
      pai.style.display = 'none';
      return;
    }

    el.style.display = 'none';
    const nome = String(usuario.nome || '').toLowerCase();
    [...(pai?.children || [])].forEach((irmao) => {
      if (irmao === el || irmao.contains(raiz) || raiz.contains(irmao)) return;
      if (irmao.tagName === 'NAV' || irmao.querySelector('nav')) return;
      const texto = irmao.textContent.trim().toLowerCase();
      if (texto && nome && texto.includes(nome)) irmao.style.display = 'none';
    });
  });
}

export function montarBarraUsuario({ doc = document, usuario, repositorioExclusoes, aoSair }) {
  injetarEstilos(doc);
  const header = doc.querySelector('header');
  if (!header) return { destruir() {} };

  doc.getElementById('barra-usuario')?.remove();
  const alvo = header.querySelector('.topbar-content, .topbar-inner') || header;

  const perfil = normalizarPerfil(usuario.perfil);
  const aprova = pode(perfil, 'exclusoes.aprovar');
  const solicita = pode(perfil, 'exclusoes.solicitar');
  const temSino = Boolean(repositorioExclusoes) && (aprova || solicita);

  const raiz = doc.createElement('div');
  raiz.id = 'barra-usuario';
  raiz.className = 'ub';
  raiz.innerHTML = `
    ${temSino ? `<button type="button" class="ub-sino" title="Solicitações de exclusão" aria-label="Notificações de exclusão" aria-expanded="false">🔔<span class="ub-badge" hidden>0</span></button>` : ''}
    <div class="ub-usuario"><strong>${esc(usuario.nome)}</strong><small>${esc(ROTULOS_PERFIL[perfil] || perfil)}</small></div>
    <button type="button" class="ub-sair">Sair</button>
    ${temSino ? `<section class="ub-painel" hidden aria-label="Notificações">
      <h3>${aprova ? 'Solicitações de exclusão (Auxiliar)' : 'Minhas solicitações de exclusão'}</h3>
      <p class="ub-aviso" hidden role="status"></p>
      <ul class="ub-lista"></ul>
    </section>` : ''}
  `;
  alvo.appendChild(raiz);

  ocultarBlocoUsuarioAntigo(header, raiz, usuario);
  const Observador = doc.defaultView?.MutationObserver ?? globalThis.MutationObserver;
  const observador = Observador
    ? new Observador(() => ocultarBlocoUsuarioAntigo(header, raiz, usuario))
    : null;
  observador?.observe(header, { childList: true, subtree: true, characterData: true });

  raiz.querySelector('.ub-sair').addEventListener('click', async () => {
    try {
      await aoSair();
    } finally {
      irParaArquivoView('login.html');
    }
  });

  let unsub = null;
  let aoRedimensionar = null;

  if (temSino) {
    const sino = raiz.querySelector('.ub-sino');
    const badge = raiz.querySelector('.ub-badge');
    const painel = raiz.querySelector('.ub-painel');
    const lista = raiz.querySelector('.ub-lista');
    const aviso = raiz.querySelector('.ub-aviso');
    let itens = [];

    // Calcula coordenadas dentro da viewport para nunca cortar à esquerda nem à direita
    const posicionarPainel = () => {
      if (painel.hidden) return;
      const win = doc.defaultView || window;
      const margem = 12;
      const vw = win.innerWidth || doc.documentElement.clientWidth || 1024;
      const vh = win.innerHeight || doc.documentElement.clientHeight || 768;
      const larguraPainel = Math.min(390, Math.max(260, vw - margem * 2));

      const rectAncora = raiz.getBoundingClientRect();
      const rectSino = sino.getBoundingClientRect();

      let top = Math.round(Math.max(rectSino.bottom, rectAncora.bottom) + 8);
      if (top > vh - 140) top = Math.max(margem, vh - 260);

      // Tenta alinhar pela direita da barra do usuário; se faltar espaço à esquerda, prende em 12px
      let left = Math.round(rectAncora.right - larguraPainel);
      if (left + larguraPainel > vw - margem) {
        left = vw - margem - larguraPainel;
      }
      if (left < margem) {
        left = margem;
      }

      painel.style.width = `${larguraPainel}px`;
      painel.style.top = `${top}px`;
      painel.style.left = `${left}px`;
      painel.style.maxHeight = `${Math.max(180, vh - top - margem)}px`;
    };

    aoRedimensionar = () => posicionarPainel();
    (doc.defaultView || window).addEventListener('resize', aoRedimensionar);
    (doc.defaultView || window).addEventListener('scroll', aoRedimensionar, { passive: true });

    const mostrarAviso = (texto, erro = false) => {
      aviso.textContent = texto;
      aviso.classList.toggle('erro', erro);
      aviso.hidden = false;
      clearTimeout(mostrarAviso.timer);
      mostrarAviso.timer = setTimeout(() => (aviso.hidden = true), 5000);
    };

    const naoVistas = () =>
      itens.filter((s) => s.status !== 'pendente' && !s.vistoPeloSolicitante);

    const atualizarBadge = () => {
      const total = aprova ? itens.length : naoVistas().length;
      badge.textContent = String(total);
      badge.hidden = total === 0;
    };

    const renderizar = () => {
      if (itens.length === 0) {
        lista.innerHTML = `<li class="ub-vazio">${aprova ? 'Nenhuma solicitação de exclusão pendente.' : 'Você ainda não enviou solicitações de exclusão.'}</li>`;
        return;
      }
      lista.innerHTML = itens
        .map((s) => {
          const tipo = ROTULOS_TIPO[s.tipo] || 'o item';
          const loteDetalhe = s.codigoLote ? ` (Lote: ${s.codigoLote})` : '';
          const quando = formatarData(s.criadoEm);
          if (aprova) {
            return `<li class="ub-item" data-id="${esc(s.id)}">
              <div><strong>${esc(s.solicitante?.nome || 'Auxiliar')}</strong> solicitou excluir ${tipo} <strong>${esc(s.alvoNome)}${esc(loteDetalhe)}</strong></div>
              <small>${esc(quando)}${s.motivo ? ` · Motivo: ${esc(s.motivo)}` : ''}</small>
              <div class="ub-acoes">
                <button type="button" class="ub-aprovar" data-acao="aprovar">Aprovar exclusão</button>
                <button type="button" data-acao="recusar">Recusar</button>
              </div>
            </li>`;
          }
          return `<li class="ub-item">
            <div>Excluir ${tipo} <strong>${esc(s.alvoNome)}${esc(loteDetalhe)}</strong> <span class="ub-status st-${esc(s.status)}">${esc(ROTULOS_STATUS[s.status] || s.status)}</span></div>
            <small>${esc(quando)}${s.status === 'recusada' && s.motivoRecusa ? ` · Motivo da recusa: ${esc(s.motivoRecusa)}` : ''}</small>
          </li>`;
        })
        .join('');
    };

    const aoReceber = (lista2) => {
      itens = lista2;
      atualizarBadge();
      if (!painel.hidden) {
        renderizar();
        posicionarPainel();
      }
    };

    unsub = aprova
      ? repositorioExclusoes.observarPendentes(aoReceber, () => {})
      : repositorioExclusoes.observarMinhas(usuario.uid, aoReceber, () => {});

    sino.addEventListener('click', async (e) => {
      e.stopPropagation();
      const abrir = painel.hidden;
      painel.hidden = !abrir;
      sino.setAttribute('aria-expanded', String(abrir));
      if (!abrir) return;
      renderizar();
      posicionarPainel();
      if (solicita) {
        const ids = naoVistas().map((s) => s.id);
        repositorioExclusoes.marcarComoVistas(ids).catch(() => {});
      }
    });

    doc.addEventListener('click', (e) => {
      if (!raiz.contains(e.target)) {
        painel.hidden = true;
        sino.setAttribute('aria-expanded', 'false');
      }
    });

    lista.addEventListener('click', async (e) => {
      const botao = e.target.closest('button[data-acao]');
      if (!botao) return;
      const item = botao.closest('.ub-item');
      const solicitacao = itens.find((s) => s.id === item?.dataset.id);
      if (!solicitacao) return;

      const tipo = ROTULOS_TIPO[solicitacao.tipo] || 'o item';
      const botoes = item.querySelectorAll('button');
      try {
        if (botao.dataset.acao === 'aprovar') {
          if (!window.confirm(`Confirmar a exclusão de ${tipo} "${solicitacao.alvoNome}"?`)) return;
          botoes.forEach((b) => (b.disabled = true));
          await repositorioExclusoes.aprovar(solicitacao, usuario);
          mostrarAviso(`Exclusão de "${solicitacao.alvoNome}" aprovada e aplicada.`);
        } else {
          const motivo = window.prompt('Motivo da recusa (opcional):', '');
          if (motivo === null) return;
          botoes.forEach((b) => (b.disabled = true));
          await repositorioExclusoes.recusar(solicitacao, usuario, motivo);
          mostrarAviso('Solicitação recusada.');
        }
      } catch (err) {
        botoes.forEach((b) => (b.disabled = false));
        mostrarAviso(err?.message || 'Não foi possível concluir a ação.', true);
      }
    });
  }

  return {
    destruir() {
      observador?.disconnect();
      if (aoRedimensionar) {
        (doc.defaultView || window).removeEventListener('resize', aoRedimensionar);
        (doc.defaultView || window).removeEventListener('scroll', aoRedimensionar);
      }
      if (typeof unsub === 'function') unsub();
      raiz.remove();
    },
  };
}
