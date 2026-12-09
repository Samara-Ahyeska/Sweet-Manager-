// tests/validar-mvc-factories.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PERFIS, pode, podeAcessarPagina } from '../js/model/Perfis.js';
import {
  Atendente,
  AuxiliarConfeiteira,
  Cliente,
  Confeiteira,
  PessoaFactory,
} from '../js/model/PessoaModels.js';
import {
  EstoqueFactory,
  ItemEmbalagem,
  ItemMateriaPrima,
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
} from '../js/model/ReceitaFactory.js';
import {
  OrdemProducaoAvulsa,
  OrdemProducaoPedido,
  ProducaoFactory,
} from '../js/model/ProducaoFactory.js';
import { ProducaoEncomendaService } from '../js/service/ProducaoEncomendaService.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

function listarArquivosJs(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    if (nome === 'node_modules' || nome === '_backup' || nome.startsWith('.')) continue;
    const caminho = join(dir, nome);
    const st = statSync(caminho);
    if (st.isDirectory()) saida.push(...listarArquivosJs(caminho));
    else if (/\.(m?js)$/i.test(nome)) saida.push(caminho);
  }
  return saida;
}

// 1) Verificação de sintaxe em 100% dos arquivos JS
const todosJs = listarArquivosJs(ROOT);
for (const arq of todosJs) {
  execFileSync(process.execPath, ['--check', arq], { stdio: 'pipe' });
}
console.log(`✓ Sintaxe validada em ${todosJs.length} módulos JavaScript.`);

// 2) Verificação de ausência de arquivos .js dentro de view/css
const arqsCssDir = readdirSync(join(ROOT, 'view', 'css'));
assert.equal(
  arqsCssDir.filter((f) => f.endsWith('.js')).length,
  0,
  'Não deve haver arquivos .js misturados em view/css/'
);
console.log('✓ Estrutura MVC limpa (nenhum JS dentro de view/css/).');

// 3) Validação das regras de RBAC (Perfis e Permissões)
// Confeiteira
assert.equal(pode(PERFIS.CONFEITEIRA, 'equipe.gerenciar'), true);
assert.equal(pode(PERFIS.CONFEITEIRA, 'estoque.editar'), false); // Confeiteira NÃO modifica estoque
assert.equal(podeAcessarPagina(PERFIS.CONFEITEIRA, 'estoque'), true); // Consegue consultar
assert.equal(podeAcessarPagina(PERFIS.CONFEITEIRA, 'relatorioEstoque'), true); // Relatório de estoque
assert.equal(pode(PERFIS.CONFEITEIRA, 'relatorio.producao'), true); // Relatório de produção
assert.equal(pode(PERFIS.CONFEITEIRA, 'receitas.excluirDireto'), true); // Exclui receita
assert.equal(pode(PERFIS.CONFEITEIRA, 'receitas.editar'), true); // Edita ficha técnica
assert.equal(podeAcessarPagina(PERFIS.CONFEITEIRA, 'pedidos'), false); // Pedidos é do atendente

// Atendente: só tem acesso a pedidos
assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'pedidos'), true);
assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'confeiteira'), false);
assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'estoque'), false);
assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'equipe'), false);
assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'relatorioEstoque'), false);
assert.equal(podeAcessarPagina(PERFIS.ATENDENTE, 'compras'), false);

// Auxiliar: cadastra/edita receitas, fichas, lotes e insumos; solicita exclusão à confeiteira; sem acesso a encomendas/produção/equipe/pedidos
assert.equal(pode(PERFIS.AUXILIAR, 'equipe.gerenciar'), false);
assert.equal(podeAcessarPagina(PERFIS.AUXILIAR, 'equipe'), false);
assert.equal(podeAcessarPagina(PERFIS.AUXILIAR, 'pedidos'), false);
assert.equal(pode(PERFIS.AUXILIAR, 'receitas.editar'), true);
assert.equal(pode(PERFIS.AUXILIAR, 'receitas.excluirDireto'), false);
assert.equal(pode(PERFIS.AUXILIAR, 'estoque.editar'), true);
assert.equal(pode(PERFIS.AUXILIAR, 'exclusoes.solicitar'), true);
assert.equal(pode(PERFIS.AUXILIAR, 'encomendas.gerenciar'), false);
assert.equal(pode(PERFIS.AUXILIAR, 'producao.executar'), false);
assert.equal(pode(PERFIS.AUXILIAR, 'relatorio.producao'), false);
console.log('✓ Regras de acesso por perfil (Confeiteira, Atendente, Auxiliar) validadas.');

// 4) Validação do Padrão Factory Method em todas as entidades
const conf = PessoaFactory.criar({ nome: 'Maria', email: 'm@t.com', perfil: 'confeiteira' });
const aux = PessoaFactory.criar({ nome: 'João', email: 'j@t.com', perfil: 'auxiliar' });
const atend = PessoaFactory.criar({ nome: ' Carla', email: 'c@t.com', perfil: 'atendente' });
const cli = PessoaFactory.criar({ nome: 'Pedro', perfil: 'cliente' });
assert.ok(conf instanceof Confeiteira);
assert.ok(aux instanceof AuxiliarConfeiteira);
assert.ok(atend instanceof Atendente);
assert.ok(cli instanceof Cliente);

const mp = EstoqueFactory.criarItem({ nome: 'Farinha', tipo: 'materia-prima', unidadePadrao: 'g', saldoAtual: 1000 });
const emb = EstoqueFactory.criarItem({ nome: 'Caixa Bolo', tipo: 'embalagem', saldoAtual: 20 });
assert.ok(mp instanceof ItemMateriaPrima);
assert.ok(emb instanceof ItemEmbalagem);

const itemFino = PedidoFactory.criarItemPedido({
  produtoCodigo: 'bolo_chocolate_belga',
  produtoNome: 'Bolo de chocolate belga',
  categoria: 'Bolo',
  quantidade: 2,
  precoUnitario: 45,
  estoqueDisponivel: 5,
});
const itemBalcao = PedidoFactory.criarItemPedido({
  produtoCodigo: 'brigadeiro_gourmet',
  produtoNome: 'Brigadeiro Gourmet',
  categoria: 'Doce',
  quantidade: 10,
  precoUnitario: 4.5,
  estoqueDisponivel: 3,
  permitirExcedenteEncomenda: true,
  encomenda: true,
});
assert.ok(itemFino instanceof ItemConfeitariaFina);
assert.ok(itemBalcao instanceof ItemBalcaoExpresso);
assert.equal(itemBalcao.quantidadeEstoque, 3); // Abate os 3 em estoque imediatamente
assert.equal(itemBalcao.quantidadeEncomenda, 7); // Envia os 7 excedentes para encomenda

const pedPronto = PedidoFactory.criarPedido({
  clienteId: 'cli_1',
  nomeCliente: 'Ana',
  tipoAtendimento: 'Pronta entrega',
  itens: [itemFino],
});
const pedEnc = PedidoFactory.criarPedido({
  clienteId: 'cli_1',
  nomeCliente: 'Ana',
  tipoAtendimento: 'Encomenda',
  itens: [itemBalcao],
});
assert.ok(pedPronto instanceof PedidoProntaEntrega);
assert.equal(pedPronto.status, 'Pronto');
assert.equal(pedPronto.estoqueAbatido, true);
assert.ok(pedEnc instanceof PedidoEncomenda);
assert.equal(pedEnc.status, 'Recebido');
assert.equal(pedEnc.contemEncomenda, true);

const recBolo = ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[0], INSUMOS_BASE);
const recTorta = ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[1], INSUMOS_BASE);
const recPao = ReceitaFactory.enriquecerReceita(RECEITAS_INICIAIS[2], INSUMOS_BASE);
assert.ok(recBolo instanceof ReceitaBolo);
assert.ok(recTorta instanceof ReceitaTorta);
assert.ok(recPao instanceof ReceitaDoce);
console.log('✓ Padrão Factory Method validado em Pessoa, Estoque, Pedido e Receita.');

// 5) Simulador de Produção de Lote (múltiplos lotes + validação de saldo)
assert.ok(recBolo.maxLotesProduziveis > 1, 'Bolo inicial deve permitir simular múltiplos lotes');
const sim3 = recBolo.simularLotes(3);
assert.equal(sim3.lotes, 3);
assert.equal(sim3.unidadesProduzidas, 36);
assert.equal(sim3.podeProduzir, true);

const simExcesso = recBolo.simularLotes(50);
assert.equal(simExcesso.podeProduzir, false, '50 lotes deve acusar falta de insumos');

const ordemAvulsa = ProducaoFactory.criarDeLoteAvulso(recBolo, 2, { nome: 'Confeiteira' });
assert.ok(ordemAvulsa instanceof OrdemProducaoAvulsa);
assert.equal(ordemAvulsa.lotes, 2);
assert.equal(ordemAvulsa.unidadesProduzidas, 24);
assert.equal(ordemAvulsa.status, 'Em produção');

const prodService = new ProducaoEncomendaService();
const avaliacoes = prodService.avaliarPedidosEmEncomenda(
  [
    {
      id: '101',
      cliente: 'Marina',
      status: 'Recebido',
      emEncomenda: true,
      produtos: [
        { receitaId: 'bolo_chocolate_belga', nome: 'Bolo de chocolate belga', quantidade: 20, emEncomenda: true },
      ],
    },
  ],
  [recBolo, recTorta, recPao]
);
assert.equal(avaliacoes.length, 1);
assert.equal(avaliacoes[0].todosProduziveis, true);
assert.equal(avaliacoes[0].itensAvaliados[0].lotesNecessarios, 2); // 20 fatias / 12 por lote = 2 lotes

const ordemPedido = ProducaoFactory.criarDePedido(avaliacoes[0], [recBolo], { nome: 'Confeiteira' });
assert.ok(ordemPedido instanceof OrdemProducaoPedido);
assert.equal(ordemPedido.pedidoId, '101');
assert.equal(ordemPedido.unidadesProduzidas, 24);
assert.equal(ordemPedido.sobraEstoque, 4);
console.log('✓ Simulador de múltiplos lotes e Ordens de Produção validados.');

// 6) Teste HTTP real no servidor localhost (server.mjs) — pula apenas se o ambiente bloquear socket TCP
if (!process.argv.includes('--skip-http')) {
  const testPort = 3456;
  const proc = spawn(process.execPath, [join(ROOT, 'server.mjs')], {
    env: { ...process.env, PORT: String(testPort) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolveReady, rejectReady) => {
    const timer = setTimeout(() => rejectReady(new Error('Timeout ao iniciar server.mjs')), 4000);
    proc.stdout.on('data', (chunk) => {
      if (String(chunk).includes('SweetManager MVC rodando')) {
        clearTimeout(timer);
        resolveReady();
      }
    });
    proc.on('error', rejectReady);
  });

  try {
    const rotasParaTestar = [
      '/',
      '/index.html',
      '/view/login.html',
      '/view/confeiteira.html',
      '/view/estoque.html',
      '/view/pedidos.html',
      '/view/equipe.html',
      '/view/relatorio-estoque.html',
      '/view/compras.html',
      '/confeiteira',
      '/equipe',
      '/pedidos',
      '/estoque',
      '/js/app.js',
      '/js/login.js',
      '/js/equipe.js',
      '/js/view/ConfeiteiraView.js',
      '/js/controller/ConfeiteiraController.js',
      '/view/css/confeiteira.css',
      '/view/css/auth.css',
      '/view/css/style.css',
    ];

    for (const rota of rotasParaTestar) {
      const resp = await fetch(`http://127.0.0.1:${testPort}${rota}`);
      assert.equal(resp.status, 200, `Rota ${rota} deveria retornar 200, retornou ${resp.status}`);
    }
    console.log(`✓ Servidor localhost testado com sucesso em ${rotasParaTestar.length} rotas HTTP (200 OK).`);
  } finally {
    proc.kill();
  }
}

// 7) Valida que todas as tags <script src> e <link href> dos HTMLs apontam para arquivos existentes
const htmlFiles = [
  join(ROOT, 'index.html'),
  ...readdirSync(join(ROOT, 'view'))
    .filter((f) => f.endsWith('.html'))
    .map((f) => join(ROOT, 'view', f)),
];

for (const htmlPath of htmlFiles) {
  const html = readFileSync(htmlPath, 'utf8');
  const dirBase = join(htmlPath, '..');
  const refs = [...html.matchAll(/(?:src|href)="(\.[^"?#]+)"/g)].map((m) => m[1]);
  for (const rel of refs) {
    const alvo = resolve(dirBase, rel);
    assert.equal(
      statSync(alvo).isFile(),
      true,
      `Referência quebrada em ${htmlPath}: ${rel}`
    );
  }
}
console.log(`✓ Todas as referências relativas de scripts/CSS/links em ${htmlFiles.length} arquivos HTML estão íntegras.`);
console.log('\n🎉 TODOS OS TESTES PASSARAM COM SUCESSO!');
