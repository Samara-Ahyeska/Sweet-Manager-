// js/model/PessoaModels.js
// Padrão de Projeto: Factory Method aplicado à criação dos Atores/Pessoas do sistema.
import { PERFIS, ROTULOS_PERFIL, normalizarPerfil, pode } from './Perfis.js';

export const PERFIS_SISTEMA = Object.freeze({
  CONFEITEIRA: PERFIS.CONFEITEIRA,
  AUXILIAR: PERFIS.AUXILIAR,
  ATENDENTE: PERFIS.ATENDENTE,
  CLIENTE: 'cliente',
});

// Product abstrato
export class Pessoa {
  constructor({
    id = '',
    uid = '',
    nome = '',
    endereco = '',
    idade = null,
    cidade = '',
    telefone = '',
    cpf = '',
    email = '',
    perfil = '',
    ativo = true,
  } = {}) {
    if (new.target === Pessoa) {
      throw new Error('Pessoa é uma classe abstrata e deve ser criada via Factory Method.');
    }
    this.id = String(id || uid || '');
    this.uid = String(uid || id || '');
    this.nome = String(nome || '').trim();
    this.endereco = String(endereco || '').trim();
    this.idade = idade !== null && idade !== '' ? Number(idade) : null;
    this.cidade = String(cidade || '').trim();
    this.telefone = String(telefone || '').trim();
    this.cpf = String(cpf || '').trim();
    this.email = String(email || '').trim().toLowerCase();
    this.perfil = perfil;
    this.ativo = Boolean(ativo);
  }

  podeExecutar(acao) {
    return pode(this.perfil, acao);
  }

  obterRotuloPerfil() {
    return ROTULOS_PERFIL[this.perfil] || 'Cliente';
  }

  toJSON() {
    return {
      id: this.id,
      uid: this.uid,
      nome: this.nome,
      endereco: this.endereco,
      idade: this.idade,
      cidade: this.cidade,
      telefone: this.telefone,
      cpf: this.cpf,
      email: this.email,
      perfil: this.perfil,
      ativo: this.ativo,
    };
  }
}

// Concrete Products
export class Confeiteira extends Pessoa {
  constructor(dados = {}) {
    super({ ...dados, perfil: PERFIS_SISTEMA.CONFEITEIRA });
    this.idConfeiteira = dados.idConfeiteira || this.id;
  }
}

export class AuxiliarConfeiteira extends Pessoa {
  constructor(dados = {}) {
    super({ ...dados, perfil: PERFIS_SISTEMA.AUXILIAR });
    this.idAuxConfeiteira = dados.idAuxConfeiteira || this.id;
  }
}

export class Atendente extends Pessoa {
  constructor(dados = {}) {
    super({ ...dados, perfil: PERFIS_SISTEMA.ATENDENTE });
    this.idAtendente = dados.idAtendente || this.id;
  }
}

export class Cliente extends Pessoa {
  constructor(dados = {}) {
    super({ ...dados, perfil: PERFIS_SISTEMA.CLIENTE });
    this.idCliente = dados.idCliente || this.id;
  }

  toJSON() {
    return {
      ...super.toJSON(),
      idCliente: this.idCliente,
    };
  }
}

// Creator abstrato (Factory Method GoF)
export class AtorCreator {
  constructor() {
    if (new.target === AtorCreator) {
      throw new Error('AtorCreator é abstrato. Use uma subclasse concreta.');
    }
  }

  // Factory Method a ser implementado pelas subclasses
  criarAtor(_dados) {
    throw new Error('O método criarAtor() deve ser implementado pela subclasse.');
  }

  registrar(dados = {}) {
    const ator = this.criarAtor(dados);
    if (!ator.nome || ator.nome.length < 2) {
      throw new Error('O nome da pessoa precisa ter pelo menos 2 caracteres.');
    }
    return ator;
  }
}

// Concrete Creators
export class ConfeiteiraCreator extends AtorCreator {
  criarAtor(dados = {}) {
    return new Confeiteira(dados);
  }
}

export class AuxiliarCreator extends AtorCreator {
  criarAtor(dados = {}) {
    return new AuxiliarConfeiteira(dados);
  }
}

export class AtendenteCreator extends AtorCreator {
  criarAtor(dados = {}) {
    return new Atendente(dados);
  }
}

export class ClienteCreator extends AtorCreator {
  criarAtor(dados = {}) {
    return new Cliente(dados);
  }
}

// Fachada seletora dos Concrete Creators por perfil
export class PessoaFactory {
  static obterCreator(perfil) {
    const norm = normalizarPerfil(perfil);
    switch (norm) {
      case PERFIS_SISTEMA.CONFEITEIRA:
        return new ConfeiteiraCreator();
      case PERFIS_SISTEMA.AUXILIAR:
        return new AuxiliarCreator();
      case PERFIS_SISTEMA.ATENDENTE:
        return new AtendenteCreator();
      case PERFIS_SISTEMA.CLIENTE:
        return new ClienteCreator();
      default:
        throw new Error(`Perfil de usuário inválido: "${perfil}".`);
    }
  }

  static criar(dados = {}) {
    const creator = PessoaFactory.obterCreator(dados.perfil);
    return creator.criarAtor(dados);
  }
}

export function criarAtorPorPerfil(dados = {}) {
  return PessoaFactory.criar(dados);
}
