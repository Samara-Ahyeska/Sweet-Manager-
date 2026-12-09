// js/login.js — Ponto de entrada MVC da tela de Login
import { LoginView } from './view/LoginView.js';
import { LoginController } from './controller/LoginController.js';

const view = new LoginView(document);
const controller = new LoginController(view);
controller.inicializar();
