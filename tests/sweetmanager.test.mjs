// tests/sweetmanager.test.mjs
// Suíte de Testes Automatizados (Unitários + Integração + HTTP localhost)
// Ferramenta: Node.js Test Runner nativo (node:test + node:assert/strict) — zero dependências externas.
// Execução: npm test   OU   node --test tests/sweetmanager.test.mjs

import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PERFIS, pode, podeAcessarPagina, paginaInicial } from '../js/model/Perfis.js';
import {
  Atendente,
  AuxiliarConfeiteira,
  Cliente,
  Confeiteira,
  PessoaFactory,
} from '../js/model/PessoaModels.js';
import {
  Estoque,
  EstoqueFactory,
  ItemEmbalagem,
  ItemMateriaPrima,
  converterUnidadeEstoque,
} from '../js/model/EstoqueModel.js';
import {
  ItemBalcaoExpresso,
  ItemConfeitariaFina,
  PedidoEncomenda,
  PedidoFactory,
  PedidoProntaEntrega,
} from '../js/model/PedidoFactory.js';
import {
  INSUMOS_BASE,
  RECEITAS_INICIAIS,
  ReceitaBolo,
  ReceitaDoce,
  ReceitaFactory,
  ReceitaTorta,
  converterParaUnidadePadrao,
} from '../js/model/ReceitaFactory.js';
import {
  OrdemProducaoAvulsa,
  OrdemProducaoPedido,
  ProducaoFactory,
} from '../js/model/ProducaoFactory.js';
import { validarCliente } from '../js/model/ClienteModel.js';
import { ProducaoEncomendaService } from '../js/service/ProducaoEncomendaService.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

// ============================================================================
// BLOCO 1: TESTES UNITÁRIOS — CONTROLE DE ACESSO POR PERFIL (RNF03 / RNF04)
// ============================================================================
describe('1. Controle de Acesso por Perfil (RBAC — RNF03 / RNF04)', () => {
  test('CT-01: Confeiteira gerencia equipe, exclui receitas, vê relatórios, mas NÃO modifica estoque manualmente', () => {
    assert.equal(pode(PERFIS.CONFEITEIRA, 'equipe.gerenciar'), true);
    assert.equal(pode(PERFIS.CONFEITEIRA, 'receitas.excluirDireto'), true);
    assert.equal(pode(PERFIS.CONFEITEIRA, 'receitas.editar'), true);
    assert.equal(pode(PERFIS.CONFEITEIRA, 'producao.executar'), true);
    assert.equal(pode(PERFIS.CONFEITEIRA, 'relatorio.producao'), true);
    assert.equal(podeAcessarPagina(PERFIS.CONFEITEIRA, 'relatorioEstoque'), true);
    assert.equal(podeAcessarPagina(PERFIS.CONFEITEIRA, 'estoque'), true);
    assert.equal(pode(PERFIS.CONFEITEIRA, 'estoque.editar'), false);
    assert.equal(podeAcessarPagina(PERFIS.CONFEITEIRA, 'pedidos'), false);
  });

  test('CT-02: Atendente tem acesso EXCLUSIVO à tela de Pedidos', () => {
    assert.equal(paginaInicial(PERFIS.ATENDENTE), 'pedidos.html');
    assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'pedidos'), true);
    assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'confeiteira'), false);
    assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'estoque'), false);
    assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'equipe'), false);
    assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'relatorioEstoque'), false);
    assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'compras'), false);
  });

  test('CT-03: Auxiliar cadastra/edita receitas, fichas, lotes e insumos e solicita exclusão, sem acesso a encomendas ou equipe', () => {
    assert.equal(pode(PERFIS.AUXILIAR, 'receitas.editar'), true);
    assert.equal(pode(PERFIS.AUXILIAR, 'estoque.editar'), true);
    assert.equal(pode(PERFIS.AUXILIAR, 'exclusoes.solicitar'), true);
    assert.equal(pode(PERFIS.AUXILIAR, 'receitas.excluirDireto'), false);
    assert.equal(pode(PERFIS.AUXILIAR, 'encomendas.gerenciar'), false);
    assert.equal(pode(PERFIS.AUXILIAR, 'producao.executar'), false);
    assert.equal(pode(PERFIS.AUXILIAR, 'equipe.gerenciar'), false);
    assert.equal(podeAcessarPagina(PERFIS.AUXILIAR, 'equipe'), false);
    assert.equal(podeAcessarPagina(PERFIS.AUXILIAR, 'pedidos'), false);
  });
});

// ============================================================================
// BLOCO 2: TESTES UNITÁRIOS — PADRÃO FACTORY METHOD (RNF08)
// ============================================================================
describe('2. Padrão de Projeto Factory Method (RNF08)', () => {
  test('CT-04: PessoaFactory instancia corretamente Confeiteira, Auxiliar, Atendente e Cliente', () => {
    assert.ok(PessoaFactory.criar({ nome: 'Marla', email: 'm@t.com', perfil: 'confeiteira' }) instanceof Confeiteira);
    assert.ok(PessoaFactory.criar({ nome: 'Ana', email: 'a@t.com', perfil: 'auxiliar' }) instanceof AuxiliarConfeiteira);
    assert.ok(PessoaFactory.criar({ nome: 'Elias', email: 'e@t.com', perfil: 'atendente' }) instanceof Atendente);
    assert.ok(PessoaFactory.criar({ nome: 'Ulisses', perfil: 'cliente' }) instanceof Cliente);
  });

  test('CT-05: EstoqueFactory diferencia Matéria-Prima (perecível) de Embalagem', () => {
    const mp = EstoqueFactory.criarItem({ nome: 'Farinha', tipo: 'materia-prima', unidadePadrao: 'g', saldoAtual: 5000 });
    const emb = EstoqueFactory.criarItem({ nome: 'Caixa Bolo', tipo: 'embalagem', saldoAtual: 30 });
    assert.ok(mp instanceof ItemMateriaPrima);
    assert.equal(mp.perecivel, true);
    assert.ok(emb instanceof ItemEmbalagem);
    assert.equal(emb.perecivel, false);
  });

  test('CT-06: ReceitaFactory instancia subclasses por categoria (Bolo, Torta, Doce)', () => {
    assert.ok(ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[0], INSUMOS_BASE) instanceof ReceitaBolo);
    assert.ok(ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[1], INSUMOS_BASE) instanceof ReceitaTorta);
    assert.ok(ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[2], INSUMOS_BASE) instanceof ReceitaDoce);
  });
});

// ============================================================================
// BLOCO 3: TESTES FUNCIONAIS — PEDIDOS, FICHAS TÉCNICAS E SIMULADOR (RF01-RF09)
// ============================================================================
describe('3. Regras de Negócio: Pedidos, Ficha Técnica, Simulador e Alertas (RF01–RF09)', () => {
  test('CT-07 (RF01): Cadastro de pedido Pronta Entrega com observações do preparo e baixa imediata prevista', () => {
    const item = PedidoFactory.criarItemPedido({
      produtoCodigo: 'bolo_cenoura',
      produtoNome: 'Bolo de Cenoura',
      categoria: 'Bolo',
      quantidade: 2,
      precoUnitario: 38.0,
      estoqueDisponivel: 6,
    });
    assert.ok(item instanceof ItemConfeitariaFina);
    assert.equal(item.quantidadeEstoque, 2);
    assert.equal(item.quantidadeEncomenda, 0);

    const pedido = PedidoFactory.criarPedido({
      clienteId: 'cli_1',
      nomeCliente: 'Ulisses',
      tipoAtendimento: 'Pronta entrega',
      observacoes: 'Embalar para presente',
      itens: [item],
    });
    assert.ok(pedido instanceof PedidoProntaEntrega);
    assert.equal(pedido.observacoes, 'Embalar para presente');
    assert.equal(pedido.status, 'Pronto');
    assert.equal(pedido.estoqueAbatido, true);
    assert.equal(pedido.valorTotal, 76.0);
  });

  test('CT-08 (RF01/RF06): Pedido em Encomenda divide corretamente quantidade em estoque vs excedente para produção', () => {
    const item = PedidoFactory.criarItemPedido({
      produtoCodigo: 'brigadeiro_gourmet',
      produtoNome: 'Brigadeiro Gourmet',
      categoria: 'Doce',
      quantidade: 10,
      precoUnitario: 4.5,
      estoqueDisponivel: 3,
      permitirExcedenteEncomenda: true,
      encomenda: true,
    });
    assert.ok(item instanceof ItemBalcaoExpresso);
    assert.equal(item.quantidadeEstoque, 3);
    assert.equal(item.quantidadeEncomenda, 7);

    const pedido = PedidoFactory.criarPedido({
      clienteId: 'cli_1',
      nomeCliente: 'Ulisses',
      tipoAtendimento: 'Encomenda',
      itens: [item],
    });
    assert.ok(pedido instanceof PedidoEncomenda);
    assert.equal(pedido.status, 'Recebido');
    assert.equal(pedido.contemEncomenda, true);
  });

  test('CT-09 (RF04/RF05): Simulador de Produção de Lote permite múltiplos lotes quando há insumos e bloqueia quando excede', () => {
    const recBolo = ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[0], INSUMOS_BASE);
    assert.ok(recBolo.maxLotesProduziveis >= 2, 'Deve comportar mais de 1 lote');

    const sim2 = recBolo.simularLotes(2);
    assert.equal(sim2.lotes, 2);
    assert.equal(sim2.unidadesProduzidas, 24);
    assert.equal(sim2.podeProduzir, true);
    assert.equal(sim2.custoTotal, Number((recBolo.custoTotal * 2).toFixed(2)));

    const sim50 = recBolo.simularLotes(50);
    assert.equal(sim50.podeProduzir, false);
  });

  test('CT-10 (RF05/RF06): Avaliação de encomenda e geração de Ordem de Produção (Aba Em Produção)', () => {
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

    assert.equal(avaliacoes[0].todosProduziveis, true);
    assert.equal(avaliacoes[0].itensAvaliados[0].lotesNecessarios, 2);

    const ordemPed = ProducaoFactory.criarDePedido(avaliacoes[0], [recBolo], { nome: 'Marla' });
    assert.ok(ordemPed instanceof OrdemProducaoPedido);
    assert.equal(ordemPed.unidadesProduzidas, 24);
    assert.equal(ordemPed.sobraEstoque, 4); // 24 produzidas - 20 pedidas = 4 vão para o estoque pronto

    const ordemAvulsa = ProducaoFactory.criarDeLoteAvulso(recBolo, 2, { nome: 'Marla' });
    assert.ok(ordemAvulsa instanceof OrdemProducaoAvulsa);
    assert.equal(ordemAvulsa.status, 'Em produção');
  });

  test('CT-11 (RF09): Monitoramento de Estoque Crítico e Validade (< 7 dias e vencidos)', () => {
    const estoque = new Estoque([
      { id: '1', nome: 'Manteiga', saldoAtual: 400, limiteMinimo: 600, dataValidade: '2028-01-01', unidadePadrao: 'g' },
      { id: '2', nome: 'Leite', saldoAtual: 1000, limiteMinimo: 500, dataValidade: '2020-01-01', unidadePadrao: 'ml' },
    ]);
    const alertas = estoque.verificarItensCriticos(7);
    assert.equal(alertas.some((a) => a.nome === 'Manteiga' && a.tipo === 'estoque_minimo'), true);
    assert.equal(alertas.some((a) => a.nome === 'Leite' && a.rotulo === 'Vencido'), true);
  });

  test('CT-12: Conversão de unidades (kg <-> g, L <-> ml) e validação de cadastro de Cliente', () => {
    assert.equal(converterUnidadeEstoque(1.5, 'kg', 'g'), 1500);
    assert.equal(converterParaUnidadePadrao(500, 'ml', 'L'), 0.5);

    const cliOk = validarCliente({
      nome: 'Ulisses Silva',
      endereco: 'Rua J, 525',
      idade: 26,
      cidade: 'Paracatu',
      telefone: '38999998888',
    });
    assert.equal(cliOk.ok, true);
    assert.equal(cliOk.dados.telefone, '(38) 99999-8888');
  });
});

// ============================================================================
// BLOCO 4: TESTES DE INTEGRIDADE DE ARQUITETURA MVC & SERVIDOR LOCALHOST
// ============================================================================
describe('4. Integridade MVC, HTML e Servidor HTTP (localhost)', () => {
  test('CT-13: Sintaxe válida em 100% dos módulos JavaScript e nenhum JS em view/css/', () => {
    const listarJs = (dir) => {
      const res = [];
      for (const nome of readdirSync(dir)) {
        if (nome === 'node_modules' || nome === '_backup' || nome.startsWith('.')) continue;
        const p = join(dir, nome);
        if (statSync(p).isDirectory()) res.push(...listarJs(p));
        else if (/\.(m?js)$/i.test(nome)) res.push(p);
      }
      return res;
    };
    const arquivos = listarJs(ROOT);
    for (const arq of arquivos) {
      execFileSync(process.execPath, ['--check', arq], { stdio: 'pipe' });
    }
    const jsEmCss = readdirSync(join(ROOT, 'view', 'css')).filter((f) => f.endsWith('.js'));
    assert.equal(jsEmCss.length, 0);
  });

  test('CT-14: Todos os links/scripts/CSS relativos nas páginas HTML existem', () => {
    const htmls = [
      join(ROOT, 'index.html'),
      ...readdirSync(join(ROOT, 'view'))
        .filter((f) => f.endsWith('.html'))
        .map((f) => join(ROOT, 'view', f)),
    ];
    for (const htmlPath of htmls) {
      const conteudo = readFileSync(htmlPath, 'utf8');
      const base = join(htmlPath, '..');
      const refs = [...conteudo.matchAll(/(?:src|href)="(\.[^"?#]+)"/g)].map((m) => m[1]);
      for (const rel of refs) {
        assert.equal(statSync(resolve(base, rel)).isFile(), true, `Quebrado em ${htmlPath}: ${rel}`);
      }
    }
  });

  test('CT-15: Servidor localhost (server.mjs) responde HTTP 200 OK em todas as rotas principais', async (t) => {
    const porta = 3457;
    const proc = spawn(process.execPath, [join(ROOT, 'server.mjs')], {
      env: { ...process.env, PORT: String(porta) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await new Promise((resolveReady, rejectReady) => {
      const timer = setTimeout(() => rejectReady(new Error('Timeout server.mjs')), 4000);
      proc.stdout.on('data', (chunk) => {
        if (String(chunk).includes('SweetManager MVC rodando')) {
          clearTimeout(timer);
          resolveReady();
        }
      });
      proc.on('error', rejectReady);
    });

    try {
      const rotas = [
        '/',
        '/view/login.html',
        '/view/confeiteira.html',
        '/view/estoque.html',
        '/view/pedidos.html',
        '/view/equipe.html',
        '/view/relatorio-estoque.html',
        '/view/compras.html',
        '/diagramas-tcd.html',
        '/js/app.js',
        '/view/css/topbar.css',
      ];
      for (const r of rotas) {
        const resp = await fetch(`http://127.0.0.1:${porta}${r}`);
        assert.equal(resp.status, 200, `Esperado 200 em ${r}, recebido ${resp.status}`);
      }
    } catch (err) {
      if (err?.cause?.code === 'EACCES') {
        t.skip('Socket TCP bloqueado no sandbox; execute fora do sandbox com `npm test`.');
        return;
      }
      throw err;
    } finally {
      proc.kill();
    }
  });
});
