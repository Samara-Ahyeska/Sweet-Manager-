import { randomInt } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const PERFIS = ['confeiteira', 'auxiliar', 'atendente'];
const ROTULOS = { confeiteira: 'Confeiteira', auxiliar: 'Auxiliar de Confeiteira', atendente: 'Atendente' };
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; // sem 0/O, 1/l/I
const simular = process.argv.includes('--simular');
const arquivoLista = process.argv.find((a) => a.endsWith('.json') && !a.includes('serviceAccount')) || 'usuarios.json';

export function gerarSenha(tamanho = 12) {
  let senha = '';
  for (let i = 0; i < tamanho; i += 1) senha += ALFABETO[randomInt(ALFABETO.length)];
  return senha;
}

export function validarLista(lista) {
  const erros = [];
  const vistos = new Set();
  if (!Array.isArray(lista) || lista.length === 0) {
    return ['O arquivo precisa conter uma lista com pelo menos uma pessoa.'];
  }
  lista.forEach((u, i) => {
    const onde = `Item ${i + 1}`;
    const email = String(u?.email || '').trim().toLowerCase();
    if (String(u?.nome || '').trim().length < 2) erros.push(`${onde}: informe o nome.`);
    if (!/^\S+@\S+\.\S+$/.test(email)) erros.push(`${onde}: e-mail inválido (${u?.email}).`);
    if (email.endsWith('@seudominio.com')) erros.push(`${onde}: troque o e-mail de exemplo (${email}) pelo e-mail real da pessoa.`);
    if (!PERFIS.includes(u?.perfil)) erros.push(`${onde}: perfil deve ser ${PERFIS.join(', ')} (veio "${u?.perfil}").`);
    if (u?.senha && String(u.senha).length < 6) erros.push(`${onde}: a senha precisa ter pelo menos 6 caracteres.`);
    if (vistos.has(email)) erros.push(`${onde}: e-mail repetido (${email}).`);
    vistos.add(email);
  });
  return erros;
}

function imprimirTabela(linhas) {
  const cab = ['Perfil', 'Nome', 'E-mail', 'Senha provisória', 'Situação'];
  const dados = linhas.map((l) => [ROTULOS[l.perfil], l.nome, l.email, l.senha, l.situacao]);
  const larguras = cab.map((c, i) => Math.max(c.length, ...dados.map((d) => String(d[i]).length)));
  const fmt = (cols) => cols.map((c, i) => String(c).padEnd(larguras[i])).join('  |  ');
  console.log(`\n${fmt(cab)}\n${larguras.map((l) => '-'.repeat(l)).join('--+--')}`);
  dados.forEach((d) => console.log(fmt(d)));
  console.log('');
}

async function principal() {
  if (!existsSync(arquivoLista)) {
    console.error(`Arquivo ${arquivoLista} não encontrado. Copie usuarios.exemplo.json para usuarios.json e preencha.`);
    process.exit(1);
  }

  const lista = JSON.parse(readFileSync(arquivoLista, 'utf8'));
  const erros = validarLista(lista);
  if (erros.length > 0) {
    console.error('Corrija o arquivo antes de continuar:\n- ' + erros.join('\n- '));
    process.exit(1);
  }

  const pessoas = lista.map((u) => ({
    nome: String(u.nome).trim(),
    email: String(u.email).trim().toLowerCase(),
    perfil: u.perfil,
    senha: u.senha ? String(u.senha) : gerarSenha(),
  }));

  if (simular) {
    console.log('SIMULAÇÃO: nada foi criado. Seria criado:');
    imprimirTabela(pessoas.map((p) => ({ ...p, senha: '(gerada ao criar)', situacao: 'a criar' })));
    return;
  }

  if (!existsSync('serviceAccountKey.json')) {
    console.error('Falta o arquivo serviceAccountKey.json (veja o passo 2 no topo deste script).');
    process.exit(1);
  }

  const { default: admin } = await import('firebase-admin');
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(readFileSync('serviceAccountKey.json', 'utf8'))) });
  const auth = admin.auth();
  const db = admin.firestore();

  const resultado = [];
  for (const p of pessoas) {
    let uid;
    let situacao;
    let senhaMostrada = p.senha;
    try {
      const existente = await auth.getUserByEmail(p.email).catch((e) => (e.code === 'auth/user-not-found' ? null : Promise.reject(e)));
      if (existente) {
        uid = existente.uid;
        situacao = 'já existia (senha mantida)';
        senhaMostrada = '(não alterada)';
      } else {
        const criado = await auth.createUser({ email: p.email, password: p.senha, displayName: p.nome });
        uid = criado.uid;
        situacao = 'criado';
      }

      await db.collection('usuarios').doc(uid).set(
        {
          nome: p.nome,
          email: p.email,
          perfil: p.perfil,
          ativo: true,
          criadoEm: admin.firestore.FieldValue.serverTimestamp(),
          criadoPor: 'script',
        },
        { merge: true }
      );
    } catch (err) {
      situacao = `ERRO: ${err.message}`;
      senhaMostrada = '-';
    }
    resultado.push({ ...p, senha: senhaMostrada, situacao });
  }

  imprimirTabela(resultado);
  console.log('Guarde as senhas agora: elas não ficam salvas em lugar nenhum.');
  if (resultado.some((r) => r.situacao.startsWith('ERRO'))) process.exitCode = 1;
}

// só executa quando chamado direto (permite importar as funções em testes)
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  principal().catch((err) => {
    console.error('Falha inesperada:', err.message);
    process.exit(1);
  });
}