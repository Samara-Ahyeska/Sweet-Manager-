# Manual de Instalação e Uso — SweetManager

**Disciplina:** Engenharia de Software 3 (TCD)  
**Sistema:** SweetManager — Gestão Integrada de Confeitaria (MVC + Factory Method + Firebase)

---

## 1. Requisitos do Ambiente
Para executar o sistema localmente, é necessário ter instalado:
- **Node.js** (versão 18 ou superior) — disponível em https://nodejs.org
- **Navegador Web moderno** (Google Chrome, Microsoft Edge ou Firefox)
- **Conexão com a internet** (para autenticação no Firebase Auth e sincronização em tempo real com o Cloud Firestore)

---

## 2. Como Obter e Instalar o Projeto

1. **Baixe ou extraia** a pasta do projeto `SweetManager` em seu computador.
2. **Abra o terminal** (PowerShell, Prompt de Comando ou Terminal do VS Code) dentro da pasta do projeto:
   ```powershell
   cd caminho\para\SweetManager
   ```
3. **Instale as dependências** (necessário para a suíte de testes Cypress):
   ```powershell
   npm install
   ```

---

## 3. Como Iniciar o Sistema

No terminal, dentro da pasta `SweetManager`, execute:
```powershell
node server.mjs
```
Você verá a confirmação de que o servidor local está rodando em:
- **http://localhost:3000**

> **Importante:** Mantenha o terminal aberto enquanto estiver utilizando o sistema e acesse sempre via `http://localhost:3000` (não abra os arquivos `.html` dando duplo clique diretamente pelo Explorador de Arquivos).

---

## 4. Como Acessar Cada Perfil

O sistema utiliza autenticação por sessão independente por aba (`browserSessionPersistence`), permitindo abrir **várias abas simultaneamente com perfis diferentes**:

### 4.1. Equipe da Confeitaria (Confeiteira, Auxiliar e Atendente)
- Acesse: **http://localhost:3000/view/login.html**
- Faça login com o e-mail e senha do perfil desejado:
  - **Confeiteira:** acesso a Fichas Técnicas, Simulador de Lotes, Produção/Encomendas, Relatórios (Produção e Estoque), Lista de Compras, consulta de Estoque e Gestão de Equipe.
  - **Auxiliar de Confeitaria:** acesso a Estoque/Validades, cadastro/edição de Fichas Técnicas, Lista de Compras e solicitação de exclusões.
  - **Atendente:** acesso exclusivo à tela de Pedidos e Balcão (`view/pedidos.html`).

### 4.2. Portal do Cliente (RF01)
- Acesse: **http://localhost:3000/view/cliente-login.html**
- Na aba **Criar Conta**, o cliente informa Nome, CPF, WhatsApp/Telefone, Endereço, Cidade, E-mail e Senha.
- Após o cadastro (ou login na aba **Entrar**), o cliente visualiza o **Cardápio com fotos**, seleciona as quantidades, envia pedidos/encomendas e acompanha o status em tempo real na aba **Meus Pedidos** (*Recebido → Em produção → Pronto → Entregue*).
- Clientes **não têm acesso** à tela de login da equipe.

---

## 5. Como Executar os Testes Automatizados

### 5.1. Testes Unitários e de Integridade MVC (Node.js)
```powershell
npm test
```

### 5.2. Testes no Cypress (Unitários, Integração e E2E)
Com o servidor `node server.mjs` rodando em um terminal, abra outro terminal e execute:
```powershell
npx cypress open
```
Selecione **E2E Testing** e escolha a suíte desejada:
- `01-testes-unitarios.cy.js` — Testes Unitários (RBAC, Factories, cálculos e validações)
- `02-testes-integracao.cy.js` — Testes de Integração (interação entre Model, Factory, Service e Relatórios)
- `fluxo-sweetmanager.cy.js` — Testes E2E ponta a ponta no navegador

---

## 6. Solução de Problemas Comuns
- **Porta 3000 ocupada:** feche outro terminal que já esteja executando `node server.mjs` e execute novamente.
- **Erro de permissão no banco ao cadastrar cliente:** verifique se o computador está conectado à internet e se as regras do Cloud Firestore permitem criação do próprio documento em `usuarios/{uid}`.
- **Para encerrar o servidor:** pressione `Ctrl + C` no terminal.
