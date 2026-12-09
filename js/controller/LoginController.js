// js/controller/LoginController.js
import { AuthService } from '../service/AuthService.js';
import { PAGINAS, paginaDoArquivo, paginaInicial, podeAcessarPagina } from '../model/Perfis.js';
import { irParaArquivoView } from '../rotas.js';

export class LoginController {
  constructor(view, authService = AuthService) {
    this.view = view;
    this.authService = authService;
  }

  _destinoAposLogin(usuario) {
    const next = new URLSearchParams(window.location.search).get('next') || '';
    const pagina = paginaDoArquivo(next);
    if (pagina && podeAcessarPagina(usuario.perfil, pagina)) {
      return PAGINAS[pagina].arquivo;
    }
    return paginaInicial(usuario.perfil);
  }

  async inicializar() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('aviso') === 'sem-acesso') {
      this.view.mostrarAviso('Seu perfil não tem permissão para acessar aquela página.', 'info');
    }

    this.view.bindEventos({
      onSubmit: (cred) => this._entrar(cred),
      onEsqueciSenha: (email) => this._recuperarSenha(email),
    });

    const usuario = await this.authService.obterUsuarioAtual().catch(() => null);
    if (usuario && usuario.perfil !== 'cliente') {
      irParaArquivoView(this._destinoAposLogin(usuario));
    }
  }

  async _entrar({ email, senha }) {
    if (!email || !senha) {
      this.view.mostrarAviso('Informe e-mail e senha.');
      return;
    }

    this.view.definirCarregando(true);
    this.view.esconderAviso();

    try {
      const usuario = await this.authService.entrar(email, senha);
      if (usuario.perfil === 'cliente') {
        await this.authService.sair();
        this.view.mostrarAviso('Acesso exclusivo da equipe. Clientes devem entrar pelo Portal do Cliente.');
        this.view.definirCarregando(false);
        this.view.limparSenhaEFocar();
        return;
      }
      irParaArquivoView(this._destinoAposLogin(usuario));
    } catch (err) {
      this.view.mostrarAviso(err?.message || 'Não foi possível realizar o login.');
      this.view.definirCarregando(false);
      this.view.limparSenhaEFocar();
    }
  }

  async _recuperarSenha(email) {
    if (!email) {
      this.view.mostrarAviso('Digite seu e-mail acima para receber o link de redefinição.', 'info');
      this.view.inputEmail?.focus();
      return;
    }

    try {
      await this.authService.recuperarSenha(email);
      this.view.mostrarAviso(
        'Se esse e-mail estiver cadastrado, você receberá o link para criar uma nova senha.',
        'sucesso'
      );
    } catch (err) {
      this.view.mostrarAviso(err?.message || 'Não foi possível enviar o e-mail de redefinição.');
    }
  }
}
