# Suíte de Testes Automatizados no Cypress — SweetManager

Este diretório reúne os testes automatizados executados com **Cypress 16**, cobrindo os três níveis da Pirâmide de Testes (**Unitários**, **Integração** e **E2E — Ponta a Ponta**), servindo também como **suíte de regressão** após alterações no código.

---

## Como Executar

1. Inicie o servidor local na raiz do projeto:
   ```powershell
   node server.mjs
   ```
2. Em outro terminal, abra o Cypress em modo interativo (visual):
   ```powershell
   npx cypress open
   ```
   Selecione **E2E Testing**, escolha o navegador e clique no arquivo de teste desejado.

3. Para rodar todos os testes em modo headless (terminal / regressão):
   ```powershell
   npx cypress run
   ```

---

## 1. Testes Unitários no Cypress

**Arquivo:** `cypress/e2e/01-testes-unitarios.cy.js`  
Testa funções, classes, validações e o padrão **Factory Method (GoF)** de forma isolada (sem depender de tela ou banco), exibindo um painel visual passo a passo na tela do Cypress:

- **UNIT-01 (`Perfis.js` — RBAC):** verifica as permissões isoladas da Confeiteira, Atendente e Auxiliar (quem pode gerenciar equipe, editar estoque, excluir receitas e acessar pedidos).
- **UNIT-02 (`PessoaFactory`):** valida que a Factory instancia corretamente `Confeiteira`, `AuxiliarConfeiteira`, `Atendente` e `Cliente`.
- **UNIT-03 (`EstoqueFactory` + `converterUnidadeEstoque`):** testa a criação de `ItemMateriaPrima` (perecível) vs `ItemEmbalagem`, detecção de estoque crítico e conversão `500g → 0.5kg`.
- **UNIT-04 (`ReceitaFactory` + `simularLotes`):** testa a instanciação de `ReceitaBolo`, `ReceitaTorta` e `ReceitaDoce` e o cálculo de viabilidade ao simular `2 lotes` (aprovado) vs `50 lotes` (bloqueado).
- **UNIT-05 (`PedidoFactory`):** testa a criação de `PedidoProntaEntrega` e `PedidoEncomenda`, cálculo de `valorTotal` e persistência do campo `observacoes` (RF01).
- **UNIT-06 (`ClienteModel`):** testa a formatação de telefone/CPF e a validação de campos obrigatórios (`validarCliente`).

---

## 2. Testes de Integração no Cypress

**Arquivo:** `cypress/e2e/02-testes-integracao.cy.js`  
Verifica a comunicação entre **múltiplos módulos trabalhando juntos** (Model + Factory + Service + Relatórios), também com painel visual passo a passo:

- **INT-01 (`ReceitaFactory` + `ProducaoEncomendaService` + `ProducaoFactory`):** avalia uma encomenda de 20 bolos, calcula que são necessários 2 lotes (24 unidades), gera a `OrdemProducaoPedido` com sobra de 4 unidades para o estoque pronto e cria uma `OrdemProducaoAvulsa` com status `"Em produção"`.
- **INT-02 (`Perfis` + `ClienteModel` + `PedidoFactory`):** simula o fluxo integrado da Atendente: verifica permissão RBAC na tela de pedidos, valida os dados do cliente e gera o `PedidoEncomenda` com observação RF01.
- **INT-03 (`Estoque` + Motor de Alertas RF09):** integra a lista de insumos com o monitoramento de estoque crítico e validade (`verificarItensCriticos`), disparando alertas de `estoque_minimo` e `Vencido`.
- **INT-04 (`Estoque` + `ListaCompras.js`):** integra o saldo de insumos com o gerador de lista de compras (`montarListaCompras` + `itensParaCompra`), filtrando apenas os itens que precisam de reposição.

---

## 3. Testes E2E (Ponta a Ponta) no Cypress

**Arquivo:** `cypress/e2e/fluxo-sweetmanager.cy.js`  
Simula o usuário real navegando na aplicação completa (`http://localhost:3000`) integrada ao **Firebase Auth** e **Cloud Firestore**:

- **Limpeza de sessão (`beforeEach`):** limpa o IndexedDB (`firebaseLocalStorageDb`) entre testes para garantir login limpo em cada perfil.
- **Autenticação por perfil:** realiza login real com credenciais configuradas em `cypress.env.json` e valida o redirecionamento RBAC.
- **Cadastro e salvamento de receita (Confeiteira):** preenche o formulário de Ficha Técnica na tela `view/confeiteira.html` e salva a receita.
- **Dashboards de Relatórios:** navega pelas abas de **Relatório de Estoque** e **Relatório de Produção**, aguardando a renderização dos gráficos e dashboards para acompanhamento visual.

---

## 4. Testes de Regressão

A qualquer alteração no código-fonte, reexecutar os três arquivos acima (`npx cypress run` ou `npx cypress open`) garante **teste de regressão** completo: valida que novas mudanças não quebraram regras de negócio, integrações entre módulos nem fluxos reais de tela.
