// Servidor simples para testar no computador: node servir.mjs → http://localhost:8080
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const raiz = new URL('./web/', import.meta.url).pathname;
createServer(async (q, r) => {
  let c = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (c.endsWith('/')) c += 'index.html';
  try { const d = await readFile(join(raiz, c)); r.writeHead(200, { 'content-type': tipos[extname(c)] ?? 'application/octet-stream' }); r.end(d); }
  catch { r.writeHead(404); r.end(); }
}).listen(process.env.PORT ?? 8080, '127.0.0.1');
