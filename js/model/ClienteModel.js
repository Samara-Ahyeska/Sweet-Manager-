// js/model/ClienteModel.js

// Se quiser que o telefone seja opcional no cadastro, troque para false.
export const TELEFONE_OBRIGATORIO = true;

export function somenteDigitos(texto) {
  return String(texto ?? '').replace(/\D+/g, '');
}

export function normalizarBusca(texto) {
  return String(texto ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function formatarTelefone(valor) {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function formatarCpf(valor) {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

// Valida os dados do formulário e devolve o objeto pronto para gravar.
export function validarCliente(dados = {}) {
  const nome = String(dados.nome ?? '').trim().replace(/\s+/g, ' ');
  const endereco = String(dados.endereco ?? dados.Endereco ?? '').trim().replace(/\s+/g, ' ');
  const idadeBruta = dados.idade ?? dados.Idade ?? '';
  const idadeNum =
    idadeBruta === '' || idadeBruta === null || idadeBruta === undefined
      ? null
      : Number(idadeBruta);
  const cidade = String(dados.cidade ?? dados.Cidade ?? '').trim().replace(/\s+/g, ' ');
  const telefoneDigitos = somenteDigitos(dados.telefone);
  const cpfDigitos = somenteDigitos(dados.cpf);
  const email = String(dados.email ?? '').trim();
  const observacoes = String(dados.observacoes ?? '').trim();
  const erros = [];

  if (nome.length < 2) {
    erros.push('Informe o nome do cliente.');
  }

  if (endereco.length < 3) {
    erros.push('Informe o endereço do cliente.');
  }

  if (idadeNum === null || !Number.isInteger(idadeNum) || idadeNum < 0 || idadeNum > 130) {
    erros.push('Informe uma idade válida.');
  }

  if (cidade.length < 2) {
    erros.push('Informe a cidade do cliente.');
  }

  if (TELEFONE_OBRIGATORIO && telefoneDigitos.length === 0) {
    erros.push('Informe o telefone do cliente.');
  } else if (
    telefoneDigitos.length > 0 &&
    (telefoneDigitos.length < 10 || telefoneDigitos.length > 13)
  ) {
    erros.push('Telefone inválido. Use DDD + número (ex.: (38) 99999-8888).');
  }

  if (cpfDigitos.length > 0 && cpfDigitos.length !== 11) {
    erros.push('CPF inválido. Informe os 11 dígitos (ex.: 000.010.000-00).');
  }

  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    erros.push('E-mail inválido.');
  }

  return {
    ok: erros.length === 0,
    erros,
    dados: {
      nome,
      nomeBusca: normalizarBusca(nome),
      endereco,
      idade: idadeNum,
      cidade,
      telefone: telefoneDigitos ? formatarTelefone(telefoneDigitos) : '',
      telefoneDigitos,
      cpf: cpfDigitos ? formatarCpf(cpfDigitos) : '',
      cpfDigitos,
      email,
      observacoes,
    },
  };
}