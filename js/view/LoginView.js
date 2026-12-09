// js/view/LoginView.js
export class LoginView {
  constructor(doc = document) {
    this.doc = doc;
    this.form = doc.getElementById('form-login');
    this.inputEmail = doc.getElementById('login-email');
    this.inputSenha = doc.getElementById('login-senha');
    this.btnEntrar = doc.getElementById('btn-login');
    this.btnEsqueci = doc.getElementById('btn-esqueci');
    this.aviso = doc.getElementById('login-aviso');
  }

  mostrarAviso(texto, tipo = 'erro') {
    if (!this.aviso) return;
    this.aviso.textContent = texto;
    this.aviso.className = `auth-aviso ${tipo}`;
  }

  esconderAviso() {
    if (!this.aviso) return;
    this.aviso.textContent = '';
    this.aviso.className = 'auth-aviso hidden';
  }

  definirCarregando(carregando) {
    if (!this.btnEntrar) return;
    this.btnEntrar.disabled = carregando;
    this.btnEntrar.textContent = carregando ? 'Entrando...' : 'Entrar';
  }

  obterCredenciais() {
    return {
      email: (this.inputEmail?.value || '').trim(),
      senha: this.inputSenha?.value || '',
    };
  }

  limparSenhaEFocar() {
    if (this.inputSenha) {
      this.inputSenha.value = '';
      this.inputSenha.focus();
    }
  }

  bindEventos({ onSubmit, onEsqueciSenha } = {}) {
    this.form?.addEventListener('submit', (e) => {
      e.preventDefault();
      onSubmit?.(this.obterCredenciais());
    });

    this.btnEsqueci?.addEventListener('click', () => {
      onEsqueciSenha?.((this.inputEmail?.value || '').trim());
    });
  }
}
