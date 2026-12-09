// js/view/EquipeView.js
import { ROTULOS_PERFIL } from '../model/Perfis.js';

export class EquipeView {
  constructor(doc = document) {
    this.doc = doc;
    this.form = doc.getElementById('form-equipe');
    this.tbody = doc.getElementById('tbody-equipe');
    this.aviso = doc.getElementById('equipe-aviso');
    this.btnCriar = doc.getElementById('btn-criar-acesso');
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

  mostrarAviso(texto, tipo = 'erro') {
    if (!this.aviso) return;
    if (!texto) {
      this.aviso.className = 'auth-aviso hidden';
      this.aviso.textContent = '';
      return;
    }
    this.aviso.textContent = texto;
    this.aviso.className = `auth-aviso ${tipo}`;
  }

  definirCriando(criando) {
    if (!this.btnCriar) return;
    this.btnCriar.disabled = criando;
    this.btnCriar.textContent = criando ? 'Criando acesso...' : 'Cadastrar membro da equipe';
  }

  limparFormulario() {
    this.form?.reset();
  }

  renderizarUsuarios(lista = [], uidAtual = '') {
    if (!this.tbody) return;
    if (!lista.length) {
      this.tbody.innerHTML =
        '<tr><td colspan="4" style="opacity:.7">Nenhum membro da equipe encontrado.</td></tr>';
      return;
    }

    this.tbody.innerHTML = lista
      .map((u) => {
        const ehEu = u.uid === uidAtual;
        const ativo = u.ativo !== false;
        const opcoes = Object.entries(ROTULOS_PERFIL)
          .map(
            ([valor, rotulo]) =>
              `<option value="${valor}" ${u.perfil === valor ? 'selected' : ''}>${rotulo}</option>`
          )
          .join('');

        return `
          <tr data-uid="${this._esc(u.uid)}" data-ativo="${ativo ? '1' : '0'}">
            <td>
              <strong>${this._esc(u.nome || 'Sem nome')}</strong>
              ${ehEu ? ' <small style="opacity:.7">(você)</small>' : ''}
            </td>
            <td>${this._esc(u.email)}</td>
            <td>
              <select class="eq-troca-perfil" ${ehEu ? 'disabled' : ''} aria-label="Perfil de ${this._esc(u.nome)}">
                ${opcoes}
              </select>
            </td>
            <td>
              <button
                type="button"
                class="auth-btn auth-btn-pequeno eq-alternar"
                ${ehEu ? 'disabled' : ''}
              >
                ${ativo ? '● Ativo · Desativar' : '○ Inativo · Reativar'}
              </button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  bindEventos({ onCriar, onAlterarPerfil, onAlternarAtivo } = {}) {
    this.form?.addEventListener('submit', (e) => {
      e.preventDefault();
      onCriar?.({
        nome: this.doc.getElementById('eq-nome')?.value || '',
        email: this.doc.getElementById('eq-email')?.value || '',
        senha: this.doc.getElementById('eq-senha')?.value || '',
        perfil: this.doc.getElementById('eq-perfil')?.value || 'auxiliar',
      });
    });

    this.tbody?.addEventListener('change', (e) => {
      const select = e.target.closest('.eq-troca-perfil');
      if (!select) return;
      const uid = select.closest('tr')?.dataset.uid;
      if (uid) onAlterarPerfil?.(uid, select.value);
    });

    this.tbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('.eq-alternar');
      if (!btn) return;
      const tr = btn.closest('tr');
      const uid = tr?.dataset.uid;
      const estavaAtivo = tr?.dataset.ativo === '1';
      if (uid) onAlternarAtivo?.(uid, !estavaAtivo);
    });
  }
}
