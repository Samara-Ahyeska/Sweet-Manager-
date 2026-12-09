// server.mjs — Servidor HTTP local (localhost) sem dependências externas para o SweetManager MVC.
// Uso: node server.mjs (ou npm start) -> http://localhost:3000
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const REWRITES = {
  '/': '/index.html',
  '/login': '/view/login.html',
  '/login.html': '/view/login.html',
  '/confeiteira': '/view/confeiteira.html',
  '/confeiteira.html': '/view/confeiteira.html',
  '/estoque': '/view/estoque.html',
  '/estoque.html': '/view/estoque.html',
  '/pedidos': '/view/pedidos.html',
  '/pedidos.html': '/view/pedidos.html',
  '/relatorio-estoque': '/view/relatorio-estoque.html',
  '/relatorio-estoque.html': '/view/relatorio-estoque.html',
  '/compras': '/view/compras.html',
  '/compras.html': '/view/compras.html',
  '/equipe': '/view/equipe.html',
  '/equipe.html': '/view/equipe.html',
};

const server = createServer((req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);
    let pathname = decodeURIComponent(urlObj.pathname);

    if (REWRITES[pathname]) {
      pathname = REWRITES[pathname];
    }

    const candidato = normalize(join(ROOT, pathname));
    if (!candidato.startsWith(ROOT)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Acesso negado.');
      return;
    }

    let caminhoFinal = candidato;
    if (existsSync(caminhoFinal) && statSync(caminhoFinal).isDirectory()) {
      caminhoFinal = join(caminhoFinal, 'index.html');
    } else if (!existsSync(caminhoFinal) && existsSync(`${caminhoFinal}.html`)) {
      caminhoFinal = `${caminhoFinal}.html`;
    }

    if (!existsSync(caminhoFinal) || !statSync(caminhoFinal).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Arquivo não encontrado: ${pathname}`);
      return;
    }

    const ext = extname(caminhoFinal).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const conteudo = readFileSync(caminhoFinal);

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    res.end(conteudo);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Erro interno: ${err.message}`);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n🍰 SweetManager MVC rodando em: http://localhost:${PORT}\n`);
});
