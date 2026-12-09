// js/equipe.js — Ponto de entrada MVC da gestão de equipe (somente Confeiteira)
import { AuthService } from './service/AuthService.js';
import { SolicitacaoExclusaoRepository } from './service/SolicitacaoExclusaoRepository.js';
import { ajustarNavegacao, exigirAcesso } from './auth/Acesso.js';
import { montarBarraUsuario } from './auth/BarraUsuario.js';
import { EquipeView } from './view/EquipeView.js';
import { EquipeController } from './controller/EquipeController.js';

document.documentElement.style.visibility = 'hidden';

const usuario = await exigirAcesso('equipe', AuthService);
if (usuario) {
  document.documentElement.style.visibility = '';
  ajustarNavegacao(usuario);
  montarBarraUsuario({
    usuario,
    repositorioExclusoes: new SolicitacaoExclusaoRepository(),
    aoSair: () => AuthService.sair(),
  });

  const view = new EquipeView(document);
  const controller = new EquipeController(view, usuario);
  controller.inicializar();
  window.addEventListener('beforeunload', () => controller.destruir());
}
