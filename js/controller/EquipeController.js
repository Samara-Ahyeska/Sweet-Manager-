// js/controller/EquipeController.js
import { UsuarioRepository } from '../service/UsuarioRepository.js';
import { pode } from '../model/Perfis.js';

export class EquipeController {
  constructor(view, usuarioAtual, repository = new UsuarioRepository()) {
    this.view = view;
    this.usuarioAtual = usuarioAtual;
    this.repository = repository;
    this._unsub = null;
  }

  inicializar() {
    if (!pode(this.usuarioAtual?.perfil, 'equipe.gerenciar')) {
      this.view.mostrarAviso('Apenas a confeiteira pode cadastrar ou gerenciar a equipe.', 'erro');
      return;
    }

    this.view.bindEventos({
      onCriar: (dados) => this._criarUsuario(dados),
      onAlterarPerfil: (uid, novoPerfil) => this._alterarPerfil(uid, novoPerfil),
      onAlternarAtivo: (uid, novoAtivo) => this._definirAtivo(uid, novoAtivo),
    });

    this._unsub = this.repository.observarUsuarios(
      (lista) => this.view.renderizarUsuarios(lista, this.usuarioAtual.uid),
      (err) => this.view.mostrarAviso(`Não foi possível carregar a equipe: ${err.message}`, 'erro')
    );
  }

  async _criarUsuario(dados) {
    this.view.definirCriando(true);
    this.view.mostrarAviso('');
    try {
      await this.repository.criarUsuario(dados, this.usuarioAtual);
      this.view.limparFormulario();
      this.view.mostrarAviso(
        `Acesso criado com sucesso para "${dados.nome.trim()}" (${dados.email.trim()}).`,
        'sucesso'
      );
    } catch (err) {
      this.view.mostrarAviso(err?.message || 'Erro ao criar acesso.', 'erro');
    } finally {
      this.view.definirCriando(false);
    }
  }

  async _alterarPerfil(uid, novoPerfil) {
    try {
      await this.repository.alterarPerfil(uid, novoPerfil, this.usuarioAtual);
      this.view.mostrarAviso('Perfil atualizado com sucesso.', 'sucesso');
    } catch (err) {
      this.view.mostrarAviso(err?.message || 'Erro ao atualizar perfil.', 'erro');
    }
  }

  async _definirAtivo(uid, novoAtivo) {
    try {
      await this.repository.definirAtivo(uid, novoAtivo, this.usuarioAtual);
      this.view.mostrarAviso(
        novoAtivo ? 'Acesso reativado com sucesso.' : 'Acesso desativado.',
        'sucesso'
      );
    } catch (err) {
      this.view.mostrarAviso(err?.message || 'Erro ao alterar situação do acesso.', 'erro');
    }
  }

  destruir() {
    if (typeof this._unsub === 'function') this._unsub();
  }
}
