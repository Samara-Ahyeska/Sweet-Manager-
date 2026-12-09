// cypress/e2e/01-testes-unitarios.cy.js
// TESTES UNITÁRIOS NO CYPRESS — Com painel visual para acompanhamento passo a passo

import { PERFIS, pode, podeAcessarPagina, paginaInicial } from '../../js/model/Perfis.js';
import {
  Atendente,
  AuxiliarConfeiteira,
  Cliente,
  Confeiteira,
  PessoaFactory,
} from '../../js/model/PessoaModels.js';
import {
  EstoqueFactory,
  ItemMateriaPrima,
  ItemEmbalagem,
  converterUnidadeEstoque,
} from '../../js/model/EstoqueModel.js';
import {
  ItemBalcaoExpresso,
  ItemConfeitariaFina,
  PedidoEncomenda,
  PedidoFactory,
  PedidoProntaEntrega,
} from '../../js/model/PedidoFactory.js';
import {
  INSUMOS_BASE,
  RECEITAS_INICIAIS,
  ReceitaBolo,
  ReceitaDoce,
  ReceitaFactory,
  ReceitaTorta,
} from '../../js/model/ReceitaFactory.js';
import {
  validarCliente,
  formatarTelefone,
  formatarCpf,
} from '../../js/model/ClienteModel.js';

function exibirPainel(titulo, subtitulo, detalhes) {
  cy.document().then((doc) => {
    doc.body.innerHTML = `
      <div style="font-family: 'Segoe UI', sans-serif; padding: 32px; background: #f5f5f5; min-height: 100vh; box-sizing: border-box;">
        <div style="max-width: 780px; margin: 0 auto; background: #ffffff; border: 2px solid #000; border-radius: 10px; padding: 24px;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 16px;">
            <span style="font-size: 13px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase;">SweetManager — Teste Unitário</span>
            <span style="background: #16a34a; color: #fff; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700;">✔ PASSOU</span>
          </div>
          <h2 style="margin: 0 0 6px; font-size: 20px; color: #000;">${titulo}</h2>
          <p style="margin: 0 0 18px; color: #444; font-size: 14px;">${subtitulo}</p>
          <ul style="margin: 0; padding-left: 20px; line-height: 1.8; font-size: 14px; color: #111;">
            ${detalhes.map((d) => `<li>${d}</li>`).join('')}
          </ul>
        </div>
      </div>
    `;
  });
  cy.wait(1800);
}

describe('Testes Unitários — Regras de Negócio e Factory Method (SweetManager)', () => {
  it('UNIT-01: Perfis (RBAC) — valida permissões da Confeiteira, Atendente e Auxiliar', () => {
    cy.log('Validando regras de acesso RBAC (Perfis.js)...');
    expect(pode(PERFIS.CONFEITEIRA, 'equipe.gerenciar')).to.equal(true);
    expect(pode(PERFIS.CONFEITEIRA, 'producao.executar')).to.equal(true);
    expect(pode(PERFIS.CONFEITEIRA, 'estoque.editar')).to.equal(false);

    expect(paginaInicial(PERFIS.ATENDENTE)).to.equal('pedidos.html');
    expect(podeAcessarPagina(PERFIS.ATENDENTE, 'pedidos')).to.equal(true);
    expect(podeAcessarPagina(PERFIS.ATENDENTE, 'equipe')).to.equal(false);

    expect(pode(PERFIS.AUXILIAR, 'estoque.editar')).to.equal(true);
    expect(pode(PERFIS.AUXILIAR, 'exclusoes.solicitar')).to.equal(true);
    expect(pode(PERFIS.AUXILIAR, 'receitas.excluirDireto')).to.equal(false);

    exibirPainel('UNIT-01: Controle de Acesso (RBAC)', 'Módulo testado: js/model/Perfis.js', [
      'Confeiteira: gerencia equipe e produção, sem editar estoque manualmente.',
      'Atendente: página inicial pedidos.html, sem acesso à tela de equipe.',
      'Auxiliar: edita estoque e solicita exclusão, sem excluir receitas diretamente.',
    ]);
  });

  it('UNIT-02: PessoaFactory — instancia corretamente cada perfil de usuário e cliente', () => {
    cy.log('Testando Factory Method em PessoaModels.js...');
    const conf = PessoaFactory.criar({ nome: 'Samara', email: 's@t.com', perfil: 'confeiteira' });
    const aux = PessoaFactory.criar({ nome: 'Ana', email: 'a@t.com', perfil: 'auxiliar' });
    const atend = PessoaFactory.criar({ nome: 'Juliana', email: 'j@t.com', perfil: 'atendente' });
    const cli = PessoaFactory.criar({ nome: 'Maria', telefone: '34999881234', perfil: 'cliente' });

    expect(conf).to.be.instanceOf(Confeiteira);
    expect(aux).to.be.instanceOf(AuxiliarConfeiteira);
    expect(atend).to.be.instanceOf(Atendente);
    expect(cli).to.be.instanceOf(Cliente);

    exibirPainel('UNIT-02: PessoaFactory (Factory Method)', 'Módulo testado: js/model/PessoaModels.js', [
      'perfil "confeiteira" → instância de Confeiteira',
      'perfil "auxiliar" → instância de AuxiliarConfeiteira',
      'perfil "atendente" → instância de Atendente',
      'perfil "cliente" → instância de Cliente',
    ]);
  });

  it('UNIT-03: EstoqueFactory e conversão de unidades — diferencia Matéria-Prima de Embalagem', () => {
    cy.log('Testando EstoqueFactory e converterUnidadeEstoque...');
    const mp = EstoqueFactory.criarItem({
      nome: 'Farinha de Trigo',
      tipo: 'materia-prima',
      unidadePadrao: 'g',
      saldoAtual: 2000,
      limiteMinimo: 5000,
    });
    const emb = EstoqueFactory.criarItem({
      nome: 'Caixa Bolo 25cm',
      tipo: 'embalagem',
      saldoAtual: 30,
      limiteMinimo: 10,
    });

    expect(mp).to.be.instanceOf(ItemMateriaPrima);
    expect(mp.perecivel).to.equal(true);
    expect(mp.estaEmEstoqueCritico()).to.equal(true);

    expect(emb).to.be.instanceOf(ItemEmbalagem);
    expect(emb.perecivel).to.equal(false);
    expect(emb.estaEmEstoqueCritico()).to.equal(false);

    expect(converterUnidadeEstoque(500, 'g', 'kg')).to.equal(0.5);

    exibirPainel('UNIT-03: EstoqueFactory e Conversão', 'Módulo testado: js/model/EstoqueModel.js', [
      'Farinha de Trigo → ItemMateriaPrima (perecível = true, estoque crítico = true)',
      'Caixa Bolo 25cm → ItemEmbalagem (perecível = false, estoque crítico = false)',
      'Conversão de unidade: 500 g = 0.5 kg',
    ]);
  });

  it('UNIT-04: ReceitaFactory — instancia subclasses (Bolo, Torta, Doce) e simula múltiplos lotes', () => {
    cy.log('Testando ReceitaFactory e simulador de lotes...');
    const recBolo = ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[0], INSUMOS_BASE);
    const recTorta = ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[1], INSUMOS_BASE);
    const recDoce = ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[2], INSUMOS_BASE);

    expect(recBolo).to.be.instanceOf(ReceitaBolo);
    expect(recTorta).to.be.instanceOf(ReceitaTorta);
    expect(recDoce).to.be.instanceOf(ReceitaDoce);

    const sim2 = recBolo.simularLotes(2);
    expect(sim2.lotes).to.equal(2);
    expect(sim2.unidadesProduzidas).to.equal(24);
    expect(sim2.podeProduzir).to.equal(true);

    const sim50 = recBolo.simularLotes(50);
    expect(sim50.podeProduzir).to.equal(false);

    exibirPainel('UNIT-04: ReceitaFactory e Simulador de Lotes', 'Módulo testado: js/model/ReceitaFactory.js', [
      'Subclasses instanciadas: ReceitaBolo, ReceitaTorta e ReceitaDoce',
      'Simulação 2 lotes: 24 unidades → podeProduzir = true',
      'Simulação 50 lotes: excede estoque → podeProduzir = false',
    ]);
  });

  it('UNIT-05: PedidoFactory — cria PedidoProntaEntrega e PedidoEncomenda com observações (RF01)', () => {
    cy.log('Testando PedidoFactory e campo observacoes (RF01)...');
    const itemPronto = PedidoFactory.criarItemPedido({
      produtoCodigo: 'bolo_cenoura',
      produtoNome: 'Bolo de Cenoura',
      categoria: 'Bolo',
      quantidade: 2,
      precoUnitario: 38.0,
      estoqueDisponivel: 6,
    });
    expect(itemPronto).to.be.instanceOf(ItemConfeitariaFina);

    const pronta = PedidoFactory.criarPedido({
      clienteId: 'cli_1',
      nomeCliente: 'Maria Silva',
      tipoAtendimento: 'Pronta entrega',
      observacoes: 'Embalar para presente',
      itens: [itemPronto],
    });
    expect(pronta).to.be.instanceOf(PedidoProntaEntrega);
    expect(pronta.observacoes).to.equal('Embalar para presente');
    expect(pronta.valorTotal).to.equal(76.0);

    const itemEnc = PedidoFactory.criarItemPedido({
      produtoCodigo: 'brigadeiro_gourmet',
      produtoNome: 'Brigadeiro Gourmet',
      categoria: 'Doce',
      quantidade: 10,
      precoUnitario: 4.5,
      estoqueDisponivel: 3,
      permitirExcedenteEncomenda: true,
      encomenda: true,
    });
    expect(itemEnc).to.be.instanceOf(ItemBalcaoExpresso);

    const encomenda = PedidoFactory.criarPedido({
      clienteId: 'cli_1',
      nomeCliente: 'Maria Silva',
      tipoAtendimento: 'Encomenda',
      observacoes: 'Sem lactose, laço rosa',
      itens: [itemEnc],
    });
    expect(encomenda).to.be.instanceOf(PedidoEncomenda);
    expect(encomenda.observacoes).to.equal('Sem lactose, laço rosa');
    expect(encomenda.contemEncomenda).to.equal(true);

    exibirPainel('UNIT-05: PedidoFactory e RF01', 'Módulo testado: js/model/PedidoFactory.js', [
      'PedidoProntaEntrega: 2x Bolo de Cenoura = R$ 76,00 | Obs: "Embalar para presente"',
      'PedidoEncomenda: 10x Brigadeiro Gourmet | Obs: "Sem lactose, laço rosa"',
      'Factory separa corretamente ItemConfeitariaFina e ItemBalcaoExpresso',
    ]);
  });

  it('UNIT-06: ClienteModel — valida dados obrigatórios e formata telefone/CPF', () => {
    cy.log('Testando validações e máscaras em ClienteModel.js...');
    expect(formatarTelefone('34999881234')).to.equal('(34) 99988-1234');
    expect(formatarCpf('12345678901')).to.equal('123.456.789-01');

    const valido = validarCliente({
      nome: 'Maria Silva',
      telefone: '(34) 99988-1234',
      endereco: 'Rua das Flores, 120',
      idade: 28,
      cidade: 'Patrocínio',
    });
    const invalido = validarCliente({ nome: 'A', telefone: '123' });

    expect(valido.ok).to.equal(true);
    expect(invalido.ok).to.equal(false);

    exibirPainel('UNIT-06: ClienteModel (Validação e Máscaras)', 'Módulo testado: js/model/ClienteModel.js', [
      'Telefone formatado: (34) 99988-1234',
      'CPF formatado: 123.456.789-01',
      'Cliente completo → ok = true | Cliente incompleto → ok = false',
    ]);
  });
});
