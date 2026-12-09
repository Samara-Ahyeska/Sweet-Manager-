// js/view/ClienteSeletorView.js
import {
  formatarCpf,
  formatarTelefone,
  normalizarBusca,
  somenteDigitos,
  validarCliente,
} from '../model/ClienteModel.js';

const MAX_RESULTADOS = 8;

export class ClienteSeletorView {
  constructor({ doc = document, onSelecionar, onCadastrar, onMensagem } = {}) {
    this.doc = doc;
    this.onSelecionar = onSelecionar || (() => {});
    this.onCadastrar =
      onCadastrar ||
      (async () => {
        throw new Error('Cadastro de clientes indisponível.');
      });
    this.onMensagem = onMensagem || (() => {});

    this.clientes = [];
    this.selecionado = null;

    const faltando = [];
    const $ = (id, obrigatorio = true) => {
      const el = doc.getElementById(id);
      if (!el && obrigatorio) faltando.push(id);
      return el;
    };

    this.inputNome = $('nome-cliente');
    this.buscaWrapEl = $('cliente-busca-wrap');
    this.buscaEl = $('cliente-busca');
    this.listaEl = $('cliente-lista');
    this.btnNovoEl = $('btn-novo-cliente');
    this.escolhidoEl = $('cliente-escolhido');
    this.escolhidoNomeEl = $('cliente-escolhido-nome');
    this.escolhidoContatoEl = $('cliente-escolhido-contato');
    this.btnTrocarEl = $('btn-trocar-cliente');

    this.modalEl = $('modal-cliente');
    this.formEl = $('form-cliente');
    this.fNome = $('cliente-nome');
    this.fEndereco = $('cliente-endereco', false);
    this.fIdade = $('cliente-idade', false);
    this.fCidade = $('cliente-cidade', false);
    this.fTelefone = $('cliente-telefone');
    this.fCpf = $('cliente-cpf', false);
    this.fEmail = $('cliente-email', false);
    this.fObs = $('cliente-obs', false);
    this.erroEl = $('cliente-erro');
    this.btnSalvarEl = $('btn-salvar-cliente');
    this.btnCancelarEl = $('btn-cancelar-cliente');
    this.btnFecharModalEl = $('btn-fechar-modal-cliente');

    if (faltando.length > 0) {
      throw new Error(
        `Seletor de cliente: elementos ausentes em pedidos.html (${faltando.join(', ')}).`
      );
    }

    this._ligarEventos();
  }

  definirClientes(lista = []) {
    this.clientes = Array.isArray(lista) ? lista : [];
    if (this.selecionado) {
      const atualizado = this.clientes.find((c) => c.id === this.selecionado.id);
      if (atualizado) this._mostrarEscolhido(atualizado, false);
    }
    if (!this.listaEl.classList.contains('hidden')) this._renderizarLista();
  }

  selecionar(cliente) {
    if (!cliente) return;
    this._mostrarEscolhido(cliente, true);
    this.onSelecionar(cliente);
  }

  limpar() {
    this.selecionado = null;
    this.inputNome.value = '';
    this.escolhidoEl.classList.add('hidden');
    this.buscaWrapEl.classList.remove('hidden');
    this.buscaEl.value = '';
    this._fecharLista();
  }

  focar() {
    if (this.selecionado) this.btnTrocarEl.focus();
    else this.buscaEl.focus();
  }

  _esc(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  _ligarEventos() {
    this.buscaEl.addEventListener('input', () => this._abrirLista());
    this.buscaEl.addEventListener('focus', () => this._abrirLista());
    this.buscaEl.addEventListener('keydown', (e) => this._aoTeclar(e));

    this.listaEl.addEventListener('mousedown', (e) => {
      const item = e.target.closest('li[data-id]');
      if (!item) return;
      e.preventDefault();
      const cliente = this.clientes.find((c) => c.id === item.dataset.id);
      if (cliente) this.selecionar(cliente);
    });

    this.btnNovoEl.addEventListener('click', () => this.abrirCadastro(this.buscaEl.value));
    this.btnTrocarEl.addEventListener('click', () => {
      this.limpar();
      this.onSelecionar(null);
      this.buscaEl.focus();
    });

    this.doc.addEventListener('click', (e) => {
      if (!this.buscaWrapEl.contains(e.target)) this._fecharLista();
    });

    this.fTelefone.addEventListener('input', () => {
      this.fTelefone.value = formatarTelefone(this.fTelefone.value);
    });

    if (this.fCpf) {
      this.fCpf.addEventListener('input', () => {
        this.fCpf.value = formatarCpf(this.fCpf.value);
      });
    }

    this.formEl.addEventListener('submit', (e) => this._submeterCadastro(e));
    this.btnCancelarEl.addEventListener('click', () => this.fecharCadastro());
    this.btnFecharModalEl.addEventListener('click', () => this.fecharCadastro());
    this.modalEl.addEventListener('mousedown', (e) => {
      if (e.target === this.modalEl) this.fecharCadastro();
    });
    this.modalEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.fecharCadastro();
    });
  }

  _filtrar() {
    const termo = normalizarBusca(this.buscaEl.value);
    const digitos = somenteDigitos(this.buscaEl.value);
    const lista = !termo
      ? this.clientes
      : this.clientes.filter(
          (c) =>
            normalizarBusca(c.nome).includes(termo) ||
            normalizarBusca(c.cidade).includes(termo) ||
            (digitos.length >= 3 &&
              (String(c.telefoneDigitos || somenteDigitos(c.telefone)).includes(digitos) ||
                String(c.cpfDigitos || somenteDigitos(c.cpf)).includes(digitos)))
        );
    return lista.slice(0, MAX_RESULTADOS);
  }

  _abrirLista() {
    this._renderizarLista();
    this.listaEl.classList.remove('hidden');
    this.buscaEl.setAttribute('aria-expanded', 'true');
  }

  _fecharLista() {
    this.listaEl.classList.add('hidden');
    this.buscaEl.setAttribute('aria-expanded', 'false');
  }

  _renderizarLista() {
    const resultados = this._filtrar();
    if (resultados.length === 0) {
      this.listaEl.innerHTML =
        '<li class="cliente-lista-vazio">Nenhum cliente encontrado. Use "+ Novo cliente".</li>';
      return;
    }
    this.listaEl.innerHTML = resultados
      .map(
        (c) => `
        <li role="option" data-id="${this._esc(c.id)}">
          <span>${this._esc(c.nome)}${c.cidade ? ` · ${this._esc(c.cidade)}` : ''}</span>
          <span class="cliente-contato">${this._esc(c.telefone || c.cpf || '')}</span>
        </li>`
      )
      .join('');
  }

  _aoTeclar(e) {
    if (e.key === 'Escape') {
      this._fecharLista();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const resultados = this._filtrar();
      if (resultados.length === 1) this.selecionar(resultados[0]);
    }
  }

  _mostrarEscolhido(cliente, notificarCampo) {
    this.selecionado = cliente;
    this.inputNome.value = cliente.nome || '';
    if (notificarCampo) {
      this.inputNome.dispatchEvent(new Event('input', { bubbles: true }));
    }
    this.escolhidoNomeEl.textContent = cliente.nome || '';
    this.escolhidoContatoEl.textContent = [
      cliente.telefone,
      cliente.cidade,
      cliente.endereco,
      cliente.cpf ? `CPF: ${cliente.cpf}` : '',
      cliente.email,
    ]
      .filter(Boolean)
      .join(' · ');
    this.escolhidoEl.classList.remove('hidden');
    this.buscaWrapEl.classList.add('hidden');
    this._fecharLista();
  }

  abrirCadastro(textoBusca = '') {
    this.formEl.reset();
    this.erroEl.classList.add('hidden');

    const texto = String(textoBusca || '').trim();
    if (texto) {
      if (/^[\d\s().+-]+$/.test(texto)) this.fTelefone.value = formatarTelefone(texto);
      else this.fNome.value = texto;
    }

    this._fecharLista();
    this.modalEl.classList.remove('hidden');
    (this.fNome.value ? this.fTelefone : this.fNome).focus();
  }

  fecharCadastro() {
    this.modalEl.classList.add('hidden');
  }

  _mostrarErroModal(mensagem) {
    this.erroEl.textContent = mensagem;
    this.erroEl.classList.remove('hidden');
  }

  _definirSalvando(salvando) {
    this.btnSalvarEl.disabled = salvando;
    this.btnCancelarEl.disabled = salvando;
    this.btnSalvarEl.textContent = salvando ? 'Salvando...' : 'Salvar e selecionar';
  }

  async _submeterCadastro(e) {
    e.preventDefault();
    const dados = {
      nome: this.fNome.value,
      endereco: this.fEndereco ? this.fEndereco.value : '',
      idade: this.fIdade ? this.fIdade.value : '',
      cidade: this.fCidade ? this.fCidade.value : '',
      telefone: this.fTelefone.value,
      cpf: this.fCpf ? this.fCpf.value : '',
      email: this.fEmail ? this.fEmail.value : '',
      observacoes: this.fObs ? this.fObs.value : '',
    };

    const validacao = validarCliente(dados);
    if (!validacao.ok) {
      this._mostrarErroModal(validacao.erros.join(' '));
      return;
    }

    this.erroEl.classList.add('hidden');
    this._definirSalvando(true);
    try {
      const resultado = await this.onCadastrar(dados);
      const cliente = resultado?.cliente || resultado;
      this.fecharCadastro();
      this.selecionar(cliente);
      this.onMensagem(
        resultado?.existente
          ? `Já existia um cliente com esse telefone (${cliente.nome}). Ele foi selecionado.`
          : `Cliente "${cliente.nome}" cadastrado e selecionado.`,
        'success'
      );
    } catch (err) {
      this._mostrarErroModal(err?.message || 'Não foi possível cadastrar o cliente.');
    } finally {
      this._definirSalvando(false);
    }
  }
}
