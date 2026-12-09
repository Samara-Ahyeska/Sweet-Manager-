// js/view/ClienteLojaView.js
// Camada View (MVC) da vitrine do Cliente (RF01):
// - Exibe somente produtos disponíveis do banco de dados com imagens;
// - Permite escolher quantidades e solicitar pedido por encomenda para aprovação da Confeiteira.

const IMAGENS_PRODUTOS = {
  bolo_chocolate: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=80',
  bolo_cenoura: 'https://images.unsplash.com/photo-1621303837174-89787a7d4729?auto=format&fit=crop&w=600&q=80',
  bolo_ninho: 'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=600&q=80',
  bolo_red_velvet: 'https://images.unsplash.com/photo-1616541823729-00fe0aacd32c?auto=format&fit=crop&w=600&q=80',
  torta_limao: 'https://images.unsplash.com/photo-1519915028121-7d3463d20b13?auto=format&fit=crop&w=600&q=80',
  torta_morango: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=600&q=80',
  brigadeiro: 'https://images.unsplash.com/photo-1541783245831-57d6fb0926d3?auto=format&fit=crop&w=600&q=80',
  pao: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
  Bolo: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=80',
  Torta: 'https://images.unsplash.com/photo-1519915028121-7d3463d20b13?auto=format&fit=crop&w=600&q=80',
  Doce: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=600&q=80',
  'Pão': 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
};

function obterImagemProduto(produto) {
  if (produto.imagemUrl && /^https?:\/\//i.test(produto.imagemUrl)) {
    return produto.imagemUrl;
  }
  const nome = String(produto.nome || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (nome.includes('chocolate')) return IMAGENS_PRODUTOS.bolo_chocolate;
  if (nome.includes('cenoura')) return IMAGENS_PRODUTOS.bolo_cenoura;
  if (nome.includes('ninho') || nome.includes('morango')) return IMAGENS_PRODUTOS.bolo_ninho;
  if (nome.includes('red velvet') || nome.includes('velvet')) return IMAGENS_PRODUTOS.bolo_red_velvet;
  if (nome.includes('limao')) return IMAGENS_PRODUTOS.torta_limao;
  if (nome.includes('torta')) return IMAGENS_PRODUTOS.torta_morango;
  if (nome.includes('brigadeiro') || nome.includes('trufa')) return IMAGENS_PRODUTOS.brigadeiro;
  if (nome.includes('pao') || nome.includes('croissant')) return IMAGENS_PRODUTOS.pao;
  return IMAGENS_PRODUTOS[produto.categoria] || IMAGENS_PRODUTOS.Doce;
}

export class ClienteLojaView {
  constructor() {
    this.gridProdutos = document.getElementById('cliente-grid-produtos');
    this.inputBusca = document.getElementById('cliente-busca');
    this.selectCategoria = document.getElementById('cliente-categoria');
    this.listaResumo = document.getElementById('cliente-resumo-itens');
    this.totalEl = document.getElementById('cliente-total');
    this.contadorEl = document.getElementById('cliente-qtd-itens');
    this.formEncomenda = document.getElementById('form-encomenda-cliente');
    this.inputNome = document.getElementById('cliente-nome');
    this.inputTelefone = document.getElementById('cliente-telefone');
    this.inputObservacoes = document.getElementById('cliente-observacoes');
    this.btnEnviar = document.getElementById('btn-enviar-encomenda');
    this.feedbackEl = document.getElementById('cliente-feedback');
    this.statusBancoEl = document.getElementById('cliente-status-banco');
    this.tabCardapio = document.getElementById('tab-cardapio');
    this.tabMeusPedidos = document.getElementById('tab-meus-pedidos');
    this.badgeMeusPedidos = document.getElementById('badge-meus-pedidos');
    this.secCardapio = document.getElementById('sec-cardapio');
    this.secMeusPedidos = document.getElementById('sec-meus-pedidos');
    this.listaMeusPedidos = document.getElementById('lista-meus-pedidos');
  }

  _esc(texto) {
    return String(texto ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  _moeda(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  atualizarStatusBanco(texto, ok = true) {
    if (!this.statusBancoEl) return;
    this.statusBancoEl.textContent = texto;
    this.statusBancoEl.className = ok ? 'status-pill status-ok' : 'status-pill status-warn';
  }

  renderizarProdutos(produtos = [], quantidades = new Map()) {
    if (!this.gridProdutos) return;
    if (!produtos.length) {
      this.gridProdutos.innerHTML = `
        <div class="vazio-card">
          <p>Nenhum produto disponível encontrado no momento.</p>
        </div>`;
      return;
    }

    this.gridProdutos.innerHTML = produtos
      .map((p) => {
        const qtd = Number(quantidades.get(p.codigo) || 0);
        const estoque = Number(p.estoque || 0);
        const excedeEstoque = qtd > 0 && qtd > estoque;
        const img = obterImagemProduto(p);
        const desc = p.descricao || `Delícia artesanal da categoria ${p.categoria || 'Confeitaria'}.`;
        return `
          <article class="produto-card" data-codigo="${this._esc(p.codigo)}">
            <div class="produto-img-wrap">
              <img src="${this._esc(img)}" alt="${this._esc(p.nome)}" loading="lazy" />
              <span class="produto-badge">${this._esc(p.categoria || 'Confeitaria')}</span>
            </div>
            <div class="produto-info">
              <h3>${this._esc(p.nome)}</h3>
              <p class="produto-desc">${this._esc(desc)}</p>
              <div class="produto-meta">
                <span class="produto-preco">${this._moeda(p.preco)}</span>
                ${estoque <= 0 ? '<span class="produto-disp">Disponível sob encomenda</span>' : ''}
              </div>
              ${
                excedeEstoque
                  ? '<div style="margin-top:4px; padding:6px 8px; border-radius:8px; background:#fef3c7; border:1px solid #f59e0b; color:#92400e; font-size:0.78rem; font-weight:600;">Quantidade indisponível a pronta entrega. O pedido será realizado como encomenda.</div>'
                  : ''
              }
              <div class="qtd-controle">
                <button type="button" class="btn-qtd" data-acao="menos" data-codigo="${this._esc(p.codigo)}" aria-label="Diminuir">−</button>
                <input type="number" min="0" max="999" class="input-qtd" data-codigo="${this._esc(p.codigo)}" value="${qtd}" aria-label="Quantidade de ${this._esc(p.nome)}" />
                <button type="button" class="btn-qtd" data-acao="mais" data-codigo="${this._esc(p.codigo)}" aria-label="Aumentar">+</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  renderizarResumo(itensSelecionados = [], valorTotal = 0) {
    const totalUnidades = itensSelecionados.reduce((acc, it) => acc + Number(it.quantidade || 0), 0);
    if (this.contadorEl) this.contadorEl.textContent = `${totalUnidades} ${totalUnidades === 1 ? 'item' : 'itens'}`;
    if (this.totalEl) this.totalEl.textContent = this._moeda(valorTotal);

    if (!this.listaResumo) return;
    if (!itensSelecionados.length) {
      this.listaResumo.innerHTML = '<li class="resumo-vazio">Selecione as quantidades nos produtos ao lado para montar sua encomenda.</li>';
      return;
    }

    this.listaResumo.innerHTML = itensSelecionados
      .map(
        (it) => `
        <li class="resumo-item">
          <div>
            <strong>${it.quantidade}x ${this._esc(it.nome)}</strong>
            <small>${this._moeda(it.preco)} / un</small>
          </div>
          <span>${this._moeda(it.preco * it.quantidade)}</span>
        </li>`
      )
      .join('');
  }

  obterDadosFormulario() {
    return {
      nome: String(this.inputNome?.value || '').trim(),
      telefone: String(this.inputTelefone?.value || '').trim(),
      observacoes: String(this.inputObservacoes?.value || '').trim(),
    };
  }

  limparFormulario() {
    if (this.inputObservacoes) this.inputObservacoes.value = '';
  }

  definirEnviando(enviando) {
    if (!this.btnEnviar) return;
    this.btnEnviar.disabled = Boolean(enviando);
    this.btnEnviar.textContent = enviando ? 'Enviando pedido...' : 'Enviar Pedido';
  }

  mostrarFeedback(mensagem, tipo = 'sucesso') {
    if (!this.feedbackEl) return;
    this.feedbackEl.hidden = false;
    this.feedbackEl.className = `cliente-feedback ${tipo}`;
    this.feedbackEl.textContent = mensagem;
  }

  trocarAba(aba) {
    const ehCardapio = aba === 'cardapio';
    this.tabCardapio?.classList.toggle('ativa', ehCardapio);
    this.tabMeusPedidos?.classList.toggle('ativa', !ehCardapio);
    this.secCardapio?.classList.toggle('oculto', !ehCardapio);
    this.secMeusPedidos?.classList.toggle('oculto', ehCardapio);
  }

  renderizarMeusPedidos(pedidos = []) {
    if (this.badgeMeusPedidos) this.badgeMeusPedidos.textContent = String(pedidos.length);
    if (!this.listaMeusPedidos) return;

    if (!pedidos.length) {
      this.listaMeusPedidos.innerHTML = `
        <div class="vazio-card">
          <p>Você ainda não possui pedidos registrados. Escolha seus produtos na aba <strong>Cardápio</strong>!</p>
        </div>`;
      return;
    }

    const etapas = ['Recebido', 'Em produção', 'Pronto', 'Entregue'];

    const normalizarIndice = (statusBruto) => {
      const s = String(statusBruto || 'Recebido')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (s.includes('cancel')) return -1;
      if (s.includes('entreg')) return 3;
      if (s.includes('pront')) return 2;
      if (s.includes('produc') || s.includes('prepar')) return 1;
      return 0;
    };

    this.listaMeusPedidos.innerHTML = pedidos
      .map((p) => {
        const idx = normalizarIndice(p.status || p.Status);
        const itensHtml = (p.itens || [])
          .map((it) => `${it.quantidade || 1}x ${this._esc(it.produtoNome || it.nome || 'Produto')}`)
          .join(' • ');
        const total = Number(p.valorTotal ?? p.total ?? 0);

        const barraStatus =
          idx === -1
            ? '<div class="track-cancelado">Pedido Cancelado</div>'
            : `<div class="pedido-track-steps">
                ${etapas
                  .map((etapa, i) => {
                    const cls = i < idx ? 'concluido' : i === idx ? 'atual' : '';
                    const icone = i < idx ? '✔ ' : i === idx ? '● ' : '';
                    return `<div class="track-step ${cls}">${icone}${etapa}</div>`;
                  })
                  .join('')}
              </div>`;

        return `
          <article class="pedido-track-card">
            <div class="pedido-track-hdr">
              <div>
                <strong style="font-size:1.05rem; color:#4a2e1c;">Pedido #${this._esc(p.id)}</strong>
                <span style="margin-left:8px; font-size:0.82rem; color:#7c6252;">${this._esc(p.tipoAtendimento || (p.emEncomenda ? 'Encomenda' : 'Pronta entrega'))}</span>
              </div>
              <strong style="color:#9c4a24;">${this._moeda(total)}</strong>
            </div>
            <div style="font-size:0.9rem; color:#2f241d; margin-bottom:6px;">${itensHtml || 'Itens do pedido'}</div>
            ${p.observacoes ? `<div style="font-size:0.82rem; color:#7c6252;">Obs.: ${this._esc(p.observacoes)}</div>` : ''}
            ${barraStatus}
          </article>
        `;
      })
      .join('');
  }

  bindEventos({ onBuscar, onAlterarCategoria, onAlterarQuantidade, onEnviarEncomenda }) {
    this.tabCardapio?.addEventListener('click', () => this.trocarAba('cardapio'));
    this.tabMeusPedidos?.addEventListener('click', () => this.trocarAba('pedidos'));
    this.inputBusca?.addEventListener('input', (e) => onBuscar(e.target.value));
    this.selectCategoria?.addEventListener('change', (e) => onAlterarCategoria(e.target.value));

    this.gridProdutos?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-qtd');
      if (!btn) return;
      const codigo = btn.dataset.codigo;
      const delta = btn.dataset.acao === 'mais' ? 1 : -1;
      onAlterarQuantidade(codigo, { delta });
    });

    this.gridProdutos?.addEventListener('change', (e) => {
      const input = e.target.closest('.input-qtd');
      if (!input) return;
      const valor = Math.max(0, Math.floor(Number(input.value) || 0));
      onAlterarQuantidade(input.dataset.codigo, { valor });
    });

    this.formEncomenda?.addEventListener('submit', (e) => {
      e.preventDefault();
      onEnviarEncomenda();
    });
  }
}
