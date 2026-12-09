// cypress/e2e/fluxo-sweetmanager.cy.js
// Testes E2E (Ponta a Ponta) na interface visual do Cypress — ritmo pausado (5s por etapa) para apresentação/gravação.
//
// Pré-requisito: servidor rodando em http://localhost:3000 (`node server.mjs`)
// Para abrir a interface interativa do Cypress: `npm run cypress`

const PAUSA_ETAPA = 5000;     // 5 segundos em cada etapa padrão
const PAUSA_DASHBOARD = 7000; // 7 segundos nos dashboards de relatórios

describe('SweetManager — Fluxo E2E na Interface (ritmo de apresentação)', () => {
  // Limpa a sessão persistida do Firebase Auth (IndexedDB) antes de cada teste
  // para garantir que todo caso comece sempre deslogado na tela de Login.
  beforeEach(() => {
    cy.window().then((win) => {
      win.sessionStorage.clear();
      win.localStorage.clear();
      return new Cypress.Promise((resolve) => {
        if (!win.indexedDB) return resolve();
        const req = win.indexedDB.deleteDatabase('firebaseLocalStorageDb');
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    });
  });

  it('CT-E2E-01: Carrega a tela de Login e valida credenciais vazias', () => {
    cy.visit('/');
    cy.contains('SweetManager').should('be.visible');
    cy.wait(PAUSA_ETAPA);

    cy.get('#btn-login').click();
    cy.get('#login-aviso')
      .should('be.visible')
      .and('contain', 'Informe e-mail e senha');
    cy.wait(PAUSA_ETAPA);
  });

  it('CT-E2E-02: Bloqueia acesso direto a páginas protegidas sem login (RNF03)', () => {
    cy.visit('/view/confeiteira.html');
    cy.url().should('include', 'login.html');
    cy.wait(PAUSA_ETAPA);

    cy.visit('/view/equipe.html');
    cy.url().should('include', 'login.html');
    cy.wait(PAUSA_ETAPA);

    cy.visit('/view/pedidos.html');
    cy.url().should('include', 'login.html');
    cy.wait(PAUSA_ETAPA);
  });

  it('CT-E2E-03: Executa o fluxo completo na interface visual de testes de componente/integração', () => {
    cy.visit('/testes-fluxo.html');
    cy.contains('SweetManager — Interface Visual de Testes Automatizados').should('be.visible');
    cy.wait(PAUSA_ETAPA);

    cy.get('#btn-rodar').click();

    cy.get('#kpi-pass', { timeout: 20000 }).should('have.text', '12');
    cy.get('#kpi-fail').should('have.text', '0');
    cy.wait(PAUSA_ETAPA);
  });

  it('CT-E2E-04: Login real da Confeiteira -> Cadastrar Receita -> Simulador -> Em Produção -> Dashboards -> Equipe -> Estoque', () => {
    cy.readFile('cypress.env.json').then((cred) => {
      const email = cred?.CONFEITEIRA_EMAIL || 'confeiteira@teste.com';
      const senha = cred?.CONFEITEIRA_SENHA || '';

      if (!senha) {
        cy.log('Preencha CONFEITEIRA_SENHA no arquivo cypress.env.json para rodar o login real.');
        cy.wait(PAUSA_ETAPA);
        return;
      }

      // Etapa 1: Login
      cy.visit('/');
      cy.get('#login-email').clear().type(email, { delay: 60 });
      cy.get('#login-senha').clear().type(senha, { log: false, delay: 60 });
      cy.wait(PAUSA_ETAPA);
      cy.get('#btn-login').click();

      // Etapa 2: Painel da Confeiteira
      cy.url({ timeout: 20000 }).should('include', 'confeiteira');
      cy.contains('Painel da Confeiteira', { timeout: 15000 }).should('be.visible');
      cy.wait(PAUSA_ETAPA);

      // Etapa 3: Cadastrar uma Receita nova e Salvar (passo a passo devagar)
      cy.get('button[data-modulo="adicionar-receita"]').click();
      cy.contains('Cadastrar / Editar Receita').should('be.visible');
      cy.wait(2500);

      const nomeReceitaTeste = `Bolo Teste Cypress ${Date.now().toString().slice(-3)}`;
      cy.get('#rec-nome').clear().type(nomeReceitaTeste, { delay: 75 });
      cy.wait(1200);
      cy.get('#rec-categoria').select('Bolos');
      cy.get('#rec-rendimento-qtd').clear().type('12', { delay: 100 });
      cy.get('#rec-tempo').clear().type('1h10', { delay: 80 });
      cy.get('#rec-margem-alvo').clear().type('60', { delay: 100 });
      cy.wait(1500);

      // Preenche quantidade do primeiro ingrediente e modo de preparo
      cy.get('#lista-ingredientes-rec .ing-qtd').first().clear().type('300', { delay: 100 });
      cy.wait(1200);
      cy.get('#rec-preparo')
        .clear()
        .type('1. Pré-aqueça o forno a 180°C.\n2. Misture os ingredientes e asse por 40 minutos.', { delay: 45 });
      cy.wait(3000);

      // Salva a receita e aguarda redirecionar para a Ficha Técnica
      cy.get('#form-nova-receita button[type="submit"]').click();
      cy.contains('salvas com sucesso', { timeout: 10000 }).should('be.visible');
      cy.wait(PAUSA_ETAPA);

      // Etapa 4: Ficha Técnica e Simulador de Múltiplos Lotes
      cy.contains('SIMULADOR DE PRODUÇÃO').should('be.visible');
      cy.get('#slider-simulador-lotes').scrollIntoView({ duration: 600 });
      cy.wait(PAUSA_ETAPA);

      // Etapa 5: Aba Fixada Em Produção
      cy.get('button[data-modulo="em-producao"]').click();
      cy.contains('Em Produção').should('be.visible');
      cy.wait(PAUSA_ETAPA);

      // Etapa 6: Relatório de Produção (mostra Dashboard com 7 segundos)
      cy.get('button[data-modulo="relatorio"]').click();
      cy.contains('Relatório de Produção').should('be.visible');
      cy.get('#dashboard-relatorio', { timeout: 10000 }).scrollIntoView({ duration: 800 }).should('be.visible');
      cy.wait(PAUSA_DASHBOARD);

      // Etapa 7: Relatório de Estoque (mostra Dashboard com 7 segundos)
      cy.contains('nav a', 'Relatório de Estoque').click();
      cy.url().should('include', 'relatorio-estoque');
      cy.get('#dashboard-estoque', { timeout: 15000 }).scrollIntoView({ duration: 800 }).should('be.visible');
      cy.wait(PAUSA_DASHBOARD);

      // Etapa 8: Gestão de Equipe (exclusivo da Confeiteira)
      cy.contains('nav a', 'Equipe').click();
      cy.url().should('include', 'equipe');
      cy.contains('Cadastrar Membro da Equipe').should('be.visible');
      cy.wait(PAUSA_ETAPA);

      // Etapa 9: Estoque (modo consulta para Confeiteira)
      cy.contains('nav a', 'Estoque').click();
      cy.url().should('include', 'estoque');
      cy.get('.coluna-formularios-estoque').should('not.be.visible');
      cy.wait(PAUSA_ETAPA);
    });
  });
});
