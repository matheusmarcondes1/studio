/* Um servidor estático para dist-teste/ (o build com o Supabase falso).
   Uso: node testes/servir.mjs [porta]  (8771 por padrão) */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../dist-teste/', import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json', '.map': 'application/json' };

export function servir(porta = 8771){
  const srv = createServer(async (req, res) => {
    try {
      let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (caminho.endsWith('/')) caminho += 'index.html';
      const arq = normalize(join(RAIZ, caminho));
      if (!arq.startsWith(RAIZ)) { res.writeHead(403).end(); return; }
      await stat(arq);
      res.writeHead(200, { 'Content-Type': TIPOS[extname(arq)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(await readFile(arq));
    } catch { res.writeHead(404).end('não encontrado'); }
  });
  return new Promise(ok => srv.listen(porta, '127.0.0.1', () => ok(srv)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) servir(Number(process.argv[2]) || 8771).then(() => console.log('dist-teste em http://127.0.0.1:' + (Number(process.argv[2]) || 8771)));
