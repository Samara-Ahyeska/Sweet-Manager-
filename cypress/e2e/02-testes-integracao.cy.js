// cypress/e2e/02-testes-integracao.cy.js
// TESTES DE INTEGRAÇÃO NO CYPRESS — Com painel visual para acompanhamento passo a passo

import { PERFIS, podeAcessarPagina } from '../../js/model/Perfis.js';
import { validarCliente } from '../../js/model/ClienteModel.js';
import { Estoque } from '../../js/model/EstoqueModel.js';
import { PedidoFactory } from '../../js/model/PedidoFactory.js';
import { INSUMOS_BASE, RECEITAS_INICIAIS, ReceitaFactory } from '../../js/model/ReceitaFactory.js';
import {
  OrdemProducaoAvulsa,
  OrdemProducaoPedido,
  ProducaoFactory,
} from '../../js/model/ProducaoFactory.js';
import { ProducaoEncomendaService } from '../../js/service/ProducaoEncomendaService.js';
import { montarListaCompras, itensParaCompra } from '../../js/relatorios/ListaCompras.js';

function exibirPainelIntegracao(titulo, modulos, detalhes) {
  cy.document().then((doc) => {
    doc.body.innerHTML = `
      <div style="font-family: 'Segoe UI', sans-serif; padding: 32px; background: #f5f5f5; min-height: 100vh; box-sizing: border-box;">
        <div style="max-width: 820px; margin: 0 auto; background: #ffffff; border: 2px solid #000; border-radius: 10px; padding: 24px;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 16px;">
            <span style="font-size: 13px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase;">SweetManager — Teste de Integração</span>
            <span style="background: #16a34a; color: #fff; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700;">✔ INTEGRADO</span>
          </div>
          <h2 style="margin: 0 0 6px; font-size: 20px; color: #000;">${titulo}</h2>
          <p style="margin: 0 0 18px; color: #444; font-size: 14px;"><strong>Módulos integrados:</strong> ${modulos}</p>
          <ul style="margin: 0; padding-left: 20px; line-height: 1.8; font-size: 14px; color: #111;">
            ${detalhes.map((d) => `<li>${d}</li>`).join('')}
          </ul>
        </div>
      </div>
    `;
  });
  cy.wait(2200);
}

describe('Testes de Integração — Interação entre Módulos (SweetManager)', () => {
  it('INT-01: ReceitaFactory + ProducaoEncomendaService + ProducaoFactory — avalia encomenda e gera ordem', () => {
    cy.log('Integrando ReceitaFactory → ProducaoEncomendaService → ProducaoFactory...');
    const recBolo = ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[0], INSUMOS_BASE);
    const service = new ProducaoEncomendaService();

    const avaliacoes = service.avaliarPedidosEmEncomenda(
      [
        {
          id: '105',
          cliente: 'Marina Rocha',
          status: 'Recebido',
          emEncomenda: true,
          produtos: [
            { receitaId: 'bolo_chocolate_belga', nome: 'Bolo de chocolate belga', quantidade: 20, emEncomenda: true },
          ],
        },
      ],
      [recBolo]
    );

    expect(avaliacoes[0].todosProduziveis).to.equal(true);
    expect(avaliacoes[0].itensAvaliados[0].lotesNecessarios).to.equal(2);

    const ordemPed = ProducaoFactory.criarDePedido(avaliacoes[0], [recBolo], { nome: 'Samara' });
    expect(ordemPed).to.be.instanceOf(OrdemProducaoPedido);
    expect(ordemPed.unidadesProduzidas).to.equal(24);
    expect(ordemPed.sobraEstoque).to.equal(4);

    const ordemAvulsa = ProducaoFactory.criarDeLoteAvulso(recBolo, 2, { nome: 'Samara' });
    expect(ordemAvulsa).to.be.instanceOf(OrdemProducaoAvulsa);
    expect(ordemAvulsa.status).to.equal('Em produção');

    exibirPainelIntegracao(
      'INT-01: Avaliação de Encomenda → Ordem de Produção',
      'ReceitaFactory + ProducaoEncomendaService + ProducaoFactory',
      [
        'Encomenda #105 (20 bolos) avaliada: todosProduziveis = true, lotesNecessarios = 2',
        'OrdemProducaoPedido criada: 24 unidades produzidas (20 pedido + 4 sobra para estoque)',
        'OrdemProducaoAvulsa criada com status inicial "Em produção"',
      ]
    );
  });

  it('INT-02: Perfis (RBAC) + ClienteModel + PedidoFactory — fluxo completo de registro de encomenda', () => {
    cy.log('Integrando Perfis (RBAC) → ClienteModel → PedidoFactory...');
    expect(podeAcessarPagina(PERFIS.ATENDENTE, 'pedidos')).to.equal(true);

    const cliente = validarCliente({
      nome: 'Carlos Eduardo',
      telefone: '34991234567',
      endereco: 'Av. Faria Pereira, 500',
      idade: 32,
      cidade: 'Patrocínio',
    });
    expect(cliente.ok).to.equal(true);

    const item = PedidoFactory.criarItemPedido({
      produtoCodigo: 'bolo_red_velvet',
      produtoNome: 'Bolo Red Velvet',
      categoria: 'Bolo',
      quantidade: 1,
      precoUnitario: 140,
      estoqueDisponivel: 0,
      permitirExcedenteEncomenda: true,
      encomenda: true,
    });

    const pedido = PedidoFactory.criarPedido({
      clienteId: 'cli_200',
      nomeCliente: cliente.dados.nome,
      tipoAtendimento: 'Encomenda',
      observacoes: 'Escrever Parabéns no topo',
      itens: [item],
    });

    expect(pedido.nomeCliente).to.equal('Carlos Eduardo');
    expect(pedido.observacoes).to.equal('Escrever Parabéns no topo');
    expect(pedido.valorTotal).to.equal(140);

    exibirPainelIntegracao(
      'INT-02: Registro Completo de Encomenda pela Atendente',
      'Perfis (RBAC) + ClienteModel + PedidoFactory',
      [
        'Permissão RBAC verificada: Atendente autorizada na tela de Pedidos',
        'Cliente "Carlos Eduardo" validado com sucesso pelo ClienteModel',
        'PedidoEncomenda criado: R$ 140,00 | Observação RF01: "Escrever Parabéns no topo"',
      ]
    );
  });

  it('INT-03: Estoque + Monitoramento de Validade e Estoque Mínimo (RF09)', () => {
    cy.log('Integrando Estoque com motor de alertas RF09...');
    const estoque = new Estoque([
      { id: '1', nome: 'Manteiga', saldoAtual: 400, limiteMinimo: 600, dataValidade: '2028-01-01', unidadePadrao: 'g' },
      { id: '2', nome: 'Leite', saldoAtual: 1000, limiteMinimo: 500, dataValidade: '2020-01-01', unidadePadrao: 'ml' },
    ]);

    const alertas = estoque.verificarItensCriticos(7);
    expect(alertas.some((a) => a.nome === 'Manteiga' && a.tipo === 'estoque_minimo')).to.equal(true);
    expect(alertas.some((a) => a.nome === 'Leite' && a.rotulo === 'Vencido')).to.equal(true);

    exibirPainelIntegracao(
      'INT-03: Monitoramento de Estoque Crítico e Validade',
      'EstoqueModel + Motor de Alertas (RF09)',
      [
        'Manteiga (400g / mín 600g) → alerta "estoque_minimo" disparado',
        'Leite (validade 2020-01-01) → alerta "Vencido" disparado',
      ]
    );
  });

  it('INT-04: Estoque + ListaCompras — identifica insumos críticos e gera lista de reposição', () => {
    cy.log('Integrando Estoque com ListaCompras.js...');
    const insumos = [
      { id: 'mp-1', nome: 'Leite Condensado', saldoAtual: 2, limiteMinimo: 10, unidadePadrao: 'un' },
      { id: 'mp-2', nome: 'Chocolate 50%', saldoAtual: 15, limiteMinimo: 5, unidadePadrao: 'kg' },
    ];

    const lista = montarListaCompras(insumos);
    const comprar = itensParaCompra(lista);

    expect(comprar.length).to.equal(1);
    expect(comprar[0].nome).to.equal('Leite Condensado');

    exibirPainelIntegracao(
      'INT-04: Estoque → Geração Automática de Lista de Compras',
      'EstoqueModel + js/relatorios/ListaCompras.js',
      [
        'Leite Condensado (saldo 2 / mín 10) → incluído automaticamente na lista de compras',
        'Chocolate 50% (saldo 15 / mín 5) → ignorado (estoque saudável)',
      ]
    );
  });
});
