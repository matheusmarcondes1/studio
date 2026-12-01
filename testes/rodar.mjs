/* Roda os testes de navegador: gera o build de teste (o Supabase falso
   no lugar do de verdade), serve e executa cada testes/t-*.mjs, em
   ordem. Sai 1 se algum falhar. */
import { execSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { servir } from './servir.mjs';

const aqui = fileURLToPath(new URL('.', import.meta.url));
if (!process.argv.includes('--sem-build')) execSync('npx vite build --mode teste', { cwd: aqui + '..', stdio: 'ignore' });
const srv = await servir(8771);
const filtro = process.argv.slice(2).filter(a => !a.startsWith('--'));
const arquivos = readdirSync(aqui).filter(f => /^t-.*\.mjs$/.test(f) && (!filtro.length || filtro.some(x => f.includes(x)))).sort();
let falhas = 0, total = 0;
for (const f of arquivos){
  try { const m = await import(pathToFileURL(aqui + f).href); total += (await m.default()) || 0; }
  catch (e){ falhas++; console.error(`  ✗ ${f}\n${e.stack || e}`); }
}
srv.close();
console.log(`\n${arquivos.length - falhas} de ${arquivos.length} arquivos de teste passaram (${total} verificações).`);
process.exit(falhas ? 1 : 0);
