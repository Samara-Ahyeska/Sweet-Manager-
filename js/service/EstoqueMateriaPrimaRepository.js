// js/service/EstoqueMateriaPrimaRepository.js
import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { db } from '../config/firebaseConfig.js';
import { Estoque, EstoqueFactory, converterUnidadeEstoque } from '../model/EstoqueModel.js';
import { INSUMOS_BASE } from '../model/ReceitaFactory.js';

const COLECAO_INSUMOS = 'insumos';
const COLECAO_ESTOQUE_PRODUTOS = 'estoque';
const COLECAO_MOVIMENTACOES = 'movimentacoes_estoque';

function normalizarChave(texto) {
  return String(texto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function normalizarNucleoProduto(texto) {
  const stopWords = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'recheado', 'recheada']);
  return normalizarChave(texto)
    .split('_')
    .filter((parte) => parte && !stopWords.has(parte))
    .join('_');
}

export function avaliarAlertasEstoqueEValidade(insumos = [], diasLimite = 7) {
  const estoque = new Estoque(insumos);
  return estoque.verificarItensCriticos(diasLimite);
}

export class EstoqueMateriaPrimaRepository {
  constructor(firestore = db) {
    this.db = firestore;
    this.colInsumos = collection(this.db, COLECAO_INSUMOS);
    this.colEstoqueProdutos = collection(this.db, COLECAO_ESTOQUE_PRODUTOS);
    this.colMovimentacoes = collection(this.db, COLECAO_MOVIMENTACOES);
    this._semeandoInsumos = false;
  }

  async semearInsumosIniciaisSeVazio() {
    if (this._semeandoInsumos) return;
    this._semeandoInsumos = true;
    try {
      const snap = await getDocs(this.colInsumos);
      if (!snap.empty) return;
      const batch = writeBatch(this.db);
      for (const item of INSUMOS_BASE) {
        const ref = doc(this.db, COLECAO_INSUMOS, item.id);
        batch.set(ref, {
          id: item.id,
          nome: item.nome,
          tipo: item.tipo || 'materia-prima',
          unidadePadrao: item.unidadePadrao,
          unidade: item.unidadePadrao,
          saldoAtual: item.saldoEstoque,
          saldoEstoque: item.saldoEstoque,
          estoque: item.saldoEstoque,
          quantidade: item.saldoEstoque,
          limiteMinimo: item.estoqueMinimo,
          estoqueMinimo: item.estoqueMinimo,
          custoPorUnidadePadrao: item.custoPorUnidadePadrao,
          custoUnitario: item.custoPorUnidadePadrao,
          dataValidade: item.validade || '',
          validade: item.validade || '',
          codigoLote: 'LOTE-INICIAL',
          criadoEm: serverTimestamp(),
          atualizadoEm: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      console.warn('Não foi possível semear insumos iniciais:', err);
    } finally {
      this._semeandoInsumos = false;
    }
  }

  async listarInsumos() {
    const snap = await getDocs(this.colInsumos);
    return snap.docs.map((d) => EstoqueFactory.criarItem({ id: d.id, ...d.data() }).toJSON());
  }

  observarInsumos(onAtualizar, onErro) {
    return onSnapshot(
      this.colInsumos,
      (snap) => {
        if (snap.empty) {
          this.semearInsumosIniciaisSeVazio();
        }
        const lista = snap.docs.map((d) =>
          EstoqueFactory.criarItem({ id: d.id, ...d.data() }).toJSON()
        );
        onAtualizar(lista);
      },
      (err) => {
        console.error(`Erro ao ler coleção "${COLECAO_INSUMOS}" no Firestore:`, err);
        if (onErro) onErro(err);
      }
    );
  }

  observarEstoque(onAtualizar, onErro) {
    return this.observarInsumos(onAtualizar, onErro);
  }

  observarMovimentacoesRecentes(onAtualizar, onErro, maxItens = 30) {
    const q = query(
      this.colMovimentacoes,
      orderBy('criadoEm', 'desc'),
      limit(maxItens)
    );
    return onSnapshot(
      q,
      (snap) => {
        const lista = snap.docs.map((d) => {
          const data = d.data();
          const dt = data.criadoEm?.toDate ? data.criadoEm.toDate() : null;
          return {
            id: d.id,
            ...data,
            dataHora: dt ? dt.toLocaleString('pt-BR') : 'Agora',
          };
        });
        onAtualizar(lista);
      },
      (err) => {
        if (onErro) onErro(err);
      }
    );
  }

  async cadastrarNovoInsumo({
    nome,
    tipo = 'materia-prima',
    unidadePadrao = 'g',
    saldoInicial = 0,
    custoTotalCompra = 0,
    limiteMinimo = 0,
    dataValidade = '',
    codigoLote = '',
    responsavel = null,
  }) {
    const nomeLimpo = String(nome || '').trim();
    if (!nomeLimpo) {
      throw new Error('Informe o nome do insumo ou embalagem.');
    }

    const saldo = Math.max(0, Number(saldoInicial || 0));
    const custoCompra = Math.max(0, Number(custoTotalCompra || 0));
    const minimo = Math.max(0, Number(limiteMinimo || 0));
    const custoPorUnidade =
      saldo > 0 && custoCompra > 0
        ? Number((custoCompra / saldo).toFixed(6))
        : custoCompra;

    // Usa Factory Method para instanciar Matéria-Prima ou Embalagem
    const itemModelo = EstoqueFactory.obterCreator(tipo).prepararNovoCadastro({
      nome: nomeLimpo,
      tipo,
      unidadePadrao,
      saldoAtual: saldo,
      limiteMinimo: minimo,
      custoPorUnidadePadrao: custoPorUnidade,
      dataValidade,
      codigoLote,
    });

    const novoDoc = {
      ...itemModelo.toJSON(),
      criadoEm: serverTimestamp(),
      atualizadoEm: serverTimestamp(),
    };
    delete novoDoc.id;

    const ref = await addDoc(this.colInsumos, novoDoc);

    if (saldo > 0) {
      await addDoc(this.colMovimentacoes, {
        insumoId: ref.id,
        insumoNome: itemModelo.nome,
        operacao: 'entrada',
        saldoAnterior: 0,
        quantidadeInformada: saldo,
        quantidadePadrao: saldo,
        saldoPosterior: saldo,
        unidade: itemModelo.unidadePadrao,
        validade: dataValidade || '',
        codigoLote: itemModelo.codigoLote,
        observacao: 'Cadastro inicial de insumo',
        responsavel: responsavel?.nome || responsavel?.email || 'Equipe',
        criadoEm: serverTimestamp(),
      });
    }

    return EstoqueFactory.criarItem({ id: ref.id, ...novoDoc }).toJSON();
  }

  async editarInsumo({
    insumoId,
    nome,
    tipo,
    custoPorUnidadePadrao,
    limiteMinimo,
    dataValidade,
    codigoLote,
    responsavel = null,
  }) {
    if (!insumoId) throw new Error('Insumo inválido para edição.');
    const ref = doc(this.db, COLECAO_INSUMOS, String(insumoId));
    const campos = { atualizadoEm: serverTimestamp() };

    if (nome !== undefined && String(nome).trim()) campos.nome = String(nome).trim();
    if (tipo === 'embalagem' || tipo === 'materia-prima') campos.tipo = tipo;
    if (custoPorUnidadePadrao !== undefined && custoPorUnidadePadrao !== '' && !Number.isNaN(Number(custoPorUnidadePadrao))) {
      campos.custoPorUnidadePadrao = Math.max(0, Number(custoPorUnidadePadrao));
      campos.custoUnitario = campos.custoPorUnidadePadrao;
    }
    if (limiteMinimo !== undefined && limiteMinimo !== '' && !Number.isNaN(Number(limiteMinimo))) {
      campos.limiteMinimo = Math.max(0, Number(limiteMinimo));
      campos.estoqueMinimo = campos.limiteMinimo;
    }
    if (dataValidade !== undefined) {
      campos.dataValidade = dataValidade;
      campos.validade = dataValidade;
    }
    if (codigoLote !== undefined) {
      campos.codigoLote = String(codigoLote).trim();
    }

    await updateDoc(ref, campos);
    return { insumoId, atualizadoPor: responsavel?.nome || 'Auxiliar' };
  }

  async registrarMovimentoManualRf07({
    operacao = 'entrada',
    insumoId,
    quantidade,
    unidade,
    custoTotalCompra = '',
    dataValidade = '',
    limiteMinimo = '',
    codigoLote = '',
    observacao = '',
    responsavel = null,
  }) {
    if (!insumoId) throw new Error('Selecione um insumo ou embalagem.');
    const qtdInformada = Number(quantidade);
    const opNormalizada = String(operacao || 'entrada').trim().toLowerCase();

    if (
      Number.isNaN(qtdInformada) ||
      qtdInformada < 0 ||
      (opNormalizada !== 'ajuste' && qtdInformada <= 0)
    ) {
      throw new Error('Informe uma quantidade válida para o lançamento.');
    }

    const insumoRef = doc(this.db, COLECAO_INSUMOS, String(insumoId));
    const movRef = doc(this.colMovimentacoes);

    return runTransaction(this.db, async (tx) => {
      const snap = await tx.get(insumoRef);
      if (!snap.exists()) {
        throw new Error('Insumo não encontrado no banco de dados.');
      }

      const dadosAtuais = snap.data();
      const unidadePadrao = dadosAtuais.unidadePadrao || dadosAtuais.unidade || 'un';
      const saldoAnterior = Number(
        dadosAtuais.saldoAtual ?? dadosAtuais.saldoEstoque ?? dadosAtuais.estoque ?? 0
      );
      const qtdConvertida = converterUnidadeEstoque(
        qtdInformada,
        unidade || unidadePadrao,
        unidadePadrao
      );

      let novoSaldo = saldoAnterior;
      if (opNormalizada === 'entrada') {
        novoSaldo = Number((saldoAnterior + qtdConvertida).toFixed(4));
      } else if (opNormalizada === 'ajuste') {
        novoSaldo = Number(qtdConvertida.toFixed(4));
      } else if (opNormalizada === 'descarte' || opNormalizada === 'baixa' || opNormalizada === 'saida') {
        if (qtdConvertida > saldoAnterior) {
          throw new Error(
            `Saldo insuficiente para baixa (disponível: ${saldoAnterior} ${unidadePadrao}).`
          );
        }
        novoSaldo = Number(Math.max(0, saldoAnterior - qtdConvertida).toFixed(4));
      }

      const camposAtualizados = {
        saldoAtual: novoSaldo,
        saldoEstoque: novoSaldo,
        estoque: novoSaldo,
        quantidade: novoSaldo,
        atualizadoEm: serverTimestamp(),
      };

      if (opNormalizada === 'entrada' && custoTotalCompra !== '' && Number(custoTotalCompra) > 0 && qtdConvertida > 0) {
        const novoCustoUnit = Number((Number(custoTotalCompra) / qtdConvertida).toFixed(6));
        camposAtualizados.custoPorUnidadePadrao = novoCustoUnit;
        camposAtualizados.custoUnitario = novoCustoUnit;
      }

      if (dataValidade) {
        camposAtualizados.dataValidade = dataValidade;
        camposAtualizados.validade = dataValidade;
      }
      if (codigoLote) camposAtualizados.codigoLote = codigoLote;
      if (
        limiteMinimo !== '' &&
        limiteMinimo !== null &&
        !Number.isNaN(Number(limiteMinimo))
      ) {
        camposAtualizados.limiteMinimo = Number(limiteMinimo);
        camposAtualizados.estoqueMinimo = Number(limiteMinimo);
      }

      tx.update(insumoRef, camposAtualizados);

      const registroMov = {
        insumoId: String(insumoId),
        insumoNome: dadosAtuais.nome || 'Insumo',
        operacao: opNormalizada,
        saldoAnterior,
        quantidadeInformada: qtdInformada,
        quantidadePadrao: qtdConvertida,
        saldoPosterior: novoSaldo,
        unidade: unidadePadrao,
        validade: dataValidade || dadosAtuais.dataValidade || '',
        codigoLote: codigoLote || dadosAtuais.codigoLote || '',
        observacao,
        responsavelUid: responsavel?.uid || responsavel?.id || '',
        responsavel: responsavel?.nome || responsavel?.email || 'Equipe',
        responsavelPerfil: responsavel?.perfil || '',
        criadoEm: serverTimestamp(),
      };

      tx.set(movRef, registroMov);
      return registroMov;
    });
  }

  async executarBaixaAutomaticaEstoque(
    movimentacoes = [],
    referenciaId = '',
    responsavel = null
  ) {
    if (!Array.isArray(movimentacoes) || movimentacoes.length === 0) return;

    const snapTodosInsumos = await getDocs(this.colInsumos);
    const docsInsumos = snapTodosInsumos.docs.map((d) => ({
      id: d.id,
      ref: doc(this.db, COLECAO_INSUMOS, d.id),
      data: d.data() || {},
    }));

    return runTransaction(this.db, async (tx) => {
      const leituras = [];

      for (const mov of movimentacoes) {
        const consumoInformado = Number(mov.quantidadeConsumida ?? mov.quantidade ?? 0);
        if (!Number.isFinite(consumoInformado) || consumoInformado <= 0) continue;

        const movIdSlug = normalizarChave(mov.insumoId);
        const movNomeSlug = normalizarChave(mov.nome);

        const encontrado = docsInsumos.find(
          (item) =>
            String(item.id) === String(mov.insumoId) ||
            (movIdSlug && normalizarChave(item.id) === movIdSlug) ||
            (movNomeSlug && normalizarChave(item.data.nome) === movNomeSlug)
        );

        if (!encontrado) {
          throw new Error(`Insumo "${mov.nome || mov.insumoId}" não encontrado no estoque.`);
        }

        const snap = await tx.get(encontrado.ref);
        if (!snap.exists()) {
          throw new Error(`Insumo "${mov.nome || mov.insumoId}" não encontrado.`);
        }

        const data = snap.data() || {};
        const unEstoque = data.unidadePadrao || data.unidade || 'un';
        const unConsumo = mov.unidadeConsumo || mov.unidadePadrao || mov.unidade || unEstoque;
        const saldoAtual = Number(
          data.saldoAtual ?? data.saldoEstoque ?? data.estoque ?? 0
        );
        const consumoNaUnidadeEstoque = Number(
          converterUnidadeEstoque(consumoInformado, unConsumo, unEstoque).toFixed(4)
        );

        if (saldoAtual < consumoNaUnidadeEstoque) {
          throw new Error(
            `Estoque insuficiente de "${data.nome}". Disponível: ${saldoAtual} ${unEstoque}, necessário: ${consumoNaUnidadeEstoque} ${unEstoque}.`
          );
        }

        leituras.push({
          ref: encontrado.ref,
          data,
          saldoAtual,
          consumo: consumoNaUnidadeEstoque,
          unEstoque,
        });
      }

      for (const item of leituras) {
        const novoSaldo = Number(Math.max(0, item.saldoAtual - item.consumo).toFixed(4));
        tx.update(item.ref, {
          saldoAtual: novoSaldo,
          saldoEstoque: novoSaldo,
          estoque: novoSaldo,
          quantidade: novoSaldo,
          atualizadoEm: serverTimestamp(),
        });

        const movRef = doc(this.colMovimentacoes);
        tx.set(movRef, {
          insumoId: item.ref.id,
          insumoNome: item.data.nome || 'Insumo',
          operacao: 'baixa_producao',
          referenciaId: String(referenciaId || ''),
          saldoAnterior: item.saldoAtual,
          quantidadePadrao: item.consumo,
          saldoPosterior: novoSaldo,
          unidade: item.unEstoque,
          observacao: `Baixa automática para produção (${referenciaId || 'lote'})`,
          responsavel: responsavel?.nome || 'Confeiteira',
          criadoEm: serverTimestamp(),
        });
      }
    });
  }

  async devolverInsumosLoteCancelado(
    movimentacoes = [],
    referenciaId = '',
    responsavel = null
  ) {
    if (!Array.isArray(movimentacoes) || movimentacoes.length === 0) return;

    const snapTodosInsumos = await getDocs(this.colInsumos);
    const docsInsumos = snapTodosInsumos.docs.map((d) => ({
      id: d.id,
      ref: doc(this.db, COLECAO_INSUMOS, d.id),
      data: d.data() || {},
    }));

    return runTransaction(this.db, async (tx) => {
      const leituras = [];

      for (const mov of movimentacoes) {
        const qtdInformada = Number(mov.quantidadeConsumida ?? mov.quantidade ?? 0);
        if (!Number.isFinite(qtdInformada) || qtdInformada <= 0) continue;

        const movIdSlug = normalizarChave(mov.insumoId || mov.id);
        const movNomeSlug = normalizarChave(mov.nome || mov.insumoNome);

        const encontrado = docsInsumos.find(
          (item) =>
            String(item.id) === String(mov.insumoId || mov.id) ||
            (movIdSlug && normalizarChave(item.id) === movIdSlug) ||
            (movNomeSlug && normalizarChave(item.data.nome) === movNomeSlug)
        );

        if (!encontrado) continue;

        const snap = await tx.get(encontrado.ref);
        if (!snap.exists()) continue;

        const data = snap.data() || {};
        const unEstoque = data.unidadePadrao || data.unidade || 'un';
        const unOrigem = mov.unidadeConsumo || mov.unidadePadrao || mov.unidade || unEstoque;
        const saldoAtual = Number(
          data.saldoAtual ?? data.saldoEstoque ?? data.estoque ?? 0
        );
        const devolucaoNaUnidadeEstoque = Number(
          converterUnidadeEstoque(qtdInformada, unOrigem, unEstoque).toFixed(4)
        );

        leituras.push({
          ref: encontrado.ref,
          data,
          saldoAtual,
          devolucao: devolucaoNaUnidadeEstoque,
          unEstoque,
        });
      }

      for (const item of leituras) {
        const novoSaldo = Number((item.saldoAtual + item.devolucao).toFixed(4));
        tx.update(item.ref, {
          saldoAtual: novoSaldo,
          saldoEstoque: novoSaldo,
          estoque: novoSaldo,
          quantidade: novoSaldo,
          atualizadoEm: serverTimestamp(),
        });

        const movRef = doc(this.colMovimentacoes);
        tx.set(movRef, {
          insumoId: item.ref.id,
          insumoNome: item.data.nome || 'Insumo',
          operacao: 'entrada_estorno_producao',
          referenciaId: String(referenciaId || ''),
          saldoAnterior: item.saldoAtual,
          quantidadePadrao: item.devolucao,
          saldoPosterior: novoSaldo,
          unidade: item.unEstoque,
          observacao: `Retorno ao estoque por produção cancelada (${referenciaId || 'lote'})`,
          responsavel: responsavel?.nome || 'Confeiteira',
          criadoEm: serverTimestamp(),
        });
      }
    });
  }

  async _localizarDocProdutoEstoque(snap, { receitaId = '', produtoNome = '' }) {
    const alvoSlug = normalizarChave(receitaId);
    const nomeSlug = normalizarChave(produtoNome);
    const nucleoAlvo = normalizarNucleoProduto(produtoNome || receitaId);

    return snap.docs.find((d) => {
      const dados = d.data() || {};
      const docSlug = normalizarChave(d.id);
      const codSlug = normalizarChave(dados.codigo);
      const recSlug = normalizarChave(dados.receitaId || dados.produtoId);
      const itemNomeSlug = normalizarChave(dados.nome || dados.produtoNome);
      const nucleoDoc = normalizarNucleoProduto(dados.nome || dados.produtoNome || d.id);

      return (
        (alvoSlug && (docSlug === alvoSlug || codSlug === alvoSlug || recSlug === alvoSlug)) ||
        (nomeSlug &&
          (itemNomeSlug === nomeSlug ||
            itemNomeSlug.includes(nomeSlug) ||
            nomeSlug.includes(itemNomeSlug))) ||
        (nucleoAlvo && nucleoDoc && nucleoAlvo === nucleoDoc)
      );
    });
  }

  async atualizarEstoqueProdutoFinal({
    receitaId = '',
    produtoNome = '',
    quantidadeAdicionada = 0,
    precoUnitario = null,
    categoria = '',
    unidade = 'unid.',
    responsavel = null,
  }) {
    const qtdAdd = Number(quantidadeAdicionada || 0);
    if (!Number.isFinite(qtdAdd) || qtdAdd <= 0) return null;

    const snap = await getDocs(this.colEstoqueProdutos);
    const docEncontrado = await this._localizarDocProdutoEstoque(snap, {
      receitaId,
      produtoNome,
    });

    if (docEncontrado) {
      const dados = docEncontrado.data() || {};
      const saldoAnterior = Number(
        dados.quantidadeDisponivel ?? dados.estoque ?? dados.saldoAtual ?? dados.quantidade ?? 0
      );
      const novoSaldo = Number((saldoAnterior + qtdAdd).toFixed(4));
      const payloadUpdate = {
        codigo: dados.codigo || docEncontrado.id,
        quantidadeDisponivel: novoSaldo,
        estoque: novoSaldo,
        saldoAtual: novoSaldo,
        quantidade: novoSaldo,
        atualizadoEm: serverTimestamp(),
      };
      if (precoUnitario && Number(precoUnitario) > 0 && !dados.preco) {
        payloadUpdate.preco = Number(precoUnitario);
        payloadUpdate.preco_unidade = Number(precoUnitario);
      }

      await updateDoc(doc(this.db, COLECAO_ESTOQUE_PRODUTOS, docEncontrado.id), payloadUpdate);

      await addDoc(this.colMovimentacoes, {
        produtoId: docEncontrado.id,
        receitaId: String(receitaId || dados.receitaId || ''),
        produtoNome: dados.nome || produtoNome || docEncontrado.id,
        operacao: 'entrada_producao',
        saldoAnterior,
        quantidadeInformada: qtdAdd,
        quantidadePadrao: qtdAdd,
        saldoPosterior: novoSaldo,
        unidade: dados.unidadePadrao || dados.unidade || unidade,
        observacao: 'Entrada de unidades produzidas no estoque pronto',
        responsavel: responsavel?.nome || 'Confeiteira',
        criadoEm: serverTimestamp(),
      });

      return { id: docEncontrado.id, saldoAnterior, novoSaldo };
    }

    const alvoSlug = normalizarChave(receitaId);
    const nucleoAlvo = normalizarNucleoProduto(produtoNome || receitaId);
    const codigoDoc = alvoSlug || nucleoAlvo || '';
    const nomeFinal = String(produtoNome || receitaId || 'Produto Acabado').trim();
    const preco = precoUnitario && Number(precoUnitario) > 0 ? Number(precoUnitario) : 7.5;
    const novoDoc = {
      codigo: codigoDoc,
      receitaId: String(receitaId || ''),
      nome: nomeFinal,
      categoria: categoria || 'Doce',
      preco,
      preco_unidade: preco,
      tipo: 'produto-final',
      unidadePadrao: unidade,
      unidade,
      quantidadeDisponivel: qtdAdd,
      estoque: qtdAdd,
      saldoAtual: qtdAdd,
      quantidade: qtdAdd,
      criadoEm: serverTimestamp(),
      atualizadoEm: serverTimestamp(),
    };

    const refCriada = codigoDoc
      ? doc(this.db, COLECAO_ESTOQUE_PRODUTOS, codigoDoc)
      : doc(this.colEstoqueProdutos);

    await setDoc(refCriada, novoDoc, { merge: true });

    await addDoc(this.colMovimentacoes, {
      produtoId: refCriada.id,
      receitaId: String(receitaId || ''),
      produtoNome: nomeFinal,
      operacao: 'entrada_producao',
      saldoAnterior: 0,
      quantidadeInformada: qtdAdd,
      quantidadePadrao: qtdAdd,
      saldoPosterior: qtdAdd,
      unidade,
      observacao: 'Entrada de unidades produzidas no estoque pronto',
      responsavel: responsavel?.nome || 'Confeiteira',
      criadoEm: serverTimestamp(),
    });

    return { id: refCriada.id, saldoAnterior: 0, novoSaldo: qtdAdd };
  }

  async sincronizarConclusaoProducao(producaoConcluida = {}, responsavel = null) {
    if (!producaoConcluida || typeof producaoConcluida !== 'object') return;

    const jaBaixou = Boolean(
      producaoConcluida.pularBaixaInsumos || producaoConcluida.insumosJaBaixadosNoInicio
    );
    const consumidos = Array.isArray(producaoConcluida.insumosConsumidos)
      ? producaoConcluida.insumosConsumidos
      : [];

    if (!jaBaixou && consumidos.length > 0) {
      await this.executarBaixaAutomaticaEstoque(
        consumidos,
        producaoConcluida.pedidoId || producaoConcluida.receitaId || '',
        responsavel
      );
    }

    // Adiciona ao estoque de produtos prontos as sobras de pedidos (ex.: lote rendeu 12, cliente pediu 10 -> +2)
    // ou todas as unidades quando foi produção de lote avulso.
    const itensResumo = Array.isArray(producaoConcluida.itensResumo)
      ? producaoConcluida.itensResumo
      : [];

    if (itensResumo.length > 0) {
      for (const item of itensResumo) {
        const qtdParaEstoque = producaoConcluida.pedidoId
          ? Number(item.sobraEstoque || 0)
          : Number(item.unidadesProduzidas || 0);
        if (qtdParaEstoque > 0) {
          await this.atualizarEstoqueProdutoFinal({
            receitaId: item.receitaId || producaoConcluida.receitaId || '',
            produtoNome: item.nome || producaoConcluida.produtoNomeLimpo || '',
            quantidadeAdicionada: qtdParaEstoque,
            unidade: item.unidade || producaoConcluida.rendimentoUnid || 'unid.',
            responsavel,
          });
        }
      }
      return;
    }

    const temPedido = Boolean(producaoConcluida.pedidoId);
    const unidadesProduzidas = Number(producaoConcluida.unidadesProduzidas || 0);
    const quantidadePedida = Number(producaoConcluida.quantidadePedida || 0);
    const sobraCalculada =
      producaoConcluida.sobraEstoque !== undefined
        ? Number(producaoConcluida.sobraEstoque || 0)
        : temPedido
          ? Math.max(0, unidadesProduzidas - quantidadePedida)
          : unidadesProduzidas;

    const unidadesAdd = temPedido ? sobraCalculada : unidadesProduzidas;
    const nomeProduto =
      producaoConcluida.produtoNomeLimpo ||
      producaoConcluida.produtoNome ||
      producaoConcluida.receitaNome ||
      '';

    if (unidadesAdd > 0 && (producaoConcluida.receitaId || nomeProduto)) {
      await this.atualizarEstoqueProdutoFinal({
        receitaId: producaoConcluida.receitaId || '',
        produtoNome: nomeProduto,
        quantidadeAdicionada: unidadesAdd,
        unidade: producaoConcluida.rendimentoUnid || 'unid.',
        responsavel,
      });
    }
  }
}
