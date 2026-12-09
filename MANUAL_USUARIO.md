# Manual do Usuário — SweetManager

Bem-vindo ao **SweetManager**! Este guia foi escrito em linguagem simples para ajudar qualquer pessoa — mesmo sem experiência em informática — a usar o sistema da confeitaria no dia a dia.

---

## 1. Como Abrir o Sistema
1. Abra o navegador de internet (Google Chrome, Edge ou Firefox).
2. Digite na barra de endereços lá em cima:
   - **Se você é Cliente:** `http://localhost:3000/view/cliente-login.html`
   - **Se você faz parte da Equipe (Confeiteira, Auxiliar ou Atendente):** `http://localhost:3000/view/login.html`

> **Dica:** Você pode deixar várias abas abertas ao mesmo tempo, cada uma com um usuário diferente.

---

## 2. Guia do Cliente (Cardápio e Encomendas)

### 2.1. Primeiro Acesso (Criar Conta)
1. Acesse `http://localhost:3000/view/cliente-login.html`.
2. Clique na aba **Criar Conta**.
3. Preencha seus dados: **Nome Completo**, **CPF**, **WhatsApp/Telefone**, **Endereço**, **Cidade**, **E-mail** e crie uma **Senha** (mínimo de 6 caracteres).
4. Clique em **Criar Conta e Ver Cardápio**. Você já entrará automaticamente no cardápio!

### 2.2. Próximos Acessos (Entrar)
1. Na aba **Entrar**, digite seu **E-mail** e sua **Senha**.
2. Clique em **Entrar no Cardápio**.

### 2.3. Como Fazer um Pedido ou Encomenda
1. Na aba **Cardápio**, veja as fotos, nomes e preços dos doces, bolos e tortas disponíveis.
   - Você pode usar a barra de busca ou escolher uma categoria (Bolos, Tortas, Doces, Pães).
2. Em cada produto desejado, clique no botão **`+`** para aumentar a quantidade (ou **`−`** para diminuir).
   - Se aparecer o aviso *"Quantidade indisponível a pronta entrega. O pedido será realizado como encomenda."*, não se preocupe: você pode continuar normalmente e seu pedido será enviado como **encomenda**.
3. No quadro **Sua Encomenda** (à direita), confira os itens e o valor total.
4. Se desejar, escreva detalhes no campo **Observações** (ex.: *"sem lactose"*, *"escrever Parabéns"*, horário desejado).
5. Clique em **Enviar Pedido**.

### 2.4. Como Acompanhar o Status do Seu Pedido
1. Clique na aba **Meus Pedidos** (no topo do cardápio).
2. Cada pedido mostra uma barra colorida que atualiza sozinha conforme a confeitaria avança:
   - **Recebido:** seu pedido chegou para a equipe.
   - **Em produção:** a confeiteira já está preparando seu pedido.
   - **Pronto:** seu pedido está pronto para retirada/entrega!
   - **Entregue:** pedido finalizado.

---

## 3. Guia da Atendente (Balcão e Pedidos)
1. Faça login em `http://localhost:3000/view/login.html` com seu e-mail e senha de Atendente.
2. Você irá direto para a tela de **Pedidos e Balcão**:
   - **Novo Pedido:** selecione o cliente (ou cadastre um novo clicando no botão de cadastro), escolha os produtos, informe a modalidade (**Pronta entrega** ou **Encomenda**), escreva observações se houver e confirme o lançamento.
   - **Acompanhar e Entregar:** na lista de pedidos em andamento, marque o pedido como **Entregue** quando o cliente retirar, ou **Cancelar** caso necessário.

---

## 4. Guia da Auxiliar de Confeitaria (Estoque e Validades)
1. Faça login em `http://localhost:3000/view/login.html` com seu e-mail e senha de Auxiliar.
2. **Estoque e Lotes:**
   - Cadastre novos ingredientes (matéria-prima ou embalagem) informando quantidade, estoque mínimo e data de validade.
   - Registre entradas (reposição) e saídas/descartes quando necessário.
   - Fique atenta aos **alertas** de produtos próximos ao vencimento (menos de 7 dias), vencidos ou com estoque baixo.
3. **Lista de Compras:** acesse a aba **Lista de Compras** para ver automaticamente quais ingredientes precisam ser comprados e imprima a lista se quiser.
4. **Receitas:** você pode cadastrar e editar receitas; caso precise excluir algum item, clique em **Solicitar Exclusão** para que a Confeiteira aprove.

---

## 5. Guia da Confeiteira (Produção, Receitas, Relatórios e Equipe)
1. Faça login em `http://localhost:3000/view/login.html` com seu e-mail e senha de Confeiteira.
2. **Fichas Técnicas e Simulador de Lotes:**
   - Cadastre, edite ou exclua receitas com seus ingredientes e custos.
   - Use o **Simulador de Lotes** para escolher quantos lotes deseja produzir (ex.: 2x, 3x) — o sistema calcula automaticamente se há ingredientes suficientes no estoque.
3. **Aba Em Produção e Encomendas:**
   - Visualize as encomendas enviadas pelos clientes e pela atendente.
   - Ao clicar para **Iniciar Produção**, o sistema desconta os ingredientes do estoque automaticamente (e avisa caso falte algum insumo).
   - Quando terminar o preparo, marque o pedido como **Pronto** (o cliente verá a atualização na hora!).
4. **Relatórios:** acesse **Relatório de Produção** e **Relatório de Estoque** para ver gráficos e exportar relatórios em PDF.
5. **Equipe e Aprovações:** na aba **Equipe**, cadastre novos funcionários ou altere permissões; no sininho de notificações no topo, aprove ou recuse solicitações de exclusão da Auxiliar.

---

## 6. Como Sair do Sistema com Segurança
Sempre que terminar de usar o sistema, clique no botão **Sair** no canto superior direito da tela.
