/* Roda os testes de navegador: gera o build de teste (o Supabase falso
   no lugar do de verdade), serve e executa cada testes/t-*.mjs, em
   ordem. Sai 1 se algum falhar. */
import { execSync, spawn } from 'node:child_process';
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
/* os testes que vieram do SOMA (testes/soma/): scripts que saem com 1 se algo falhar */
const doSoma = readdirSync(aqui + 'soma').filter(f => f.endsWith('.mjs') && f !== 'compat.mjs' && (!filtro.length || filtro.some(x => ('soma/' + f).includes(x)))).sort();
for (const f of doSoma){
  /* assíncrono: o servidor de teste mora neste processo e precisa responder */
  const r = await new Promise(ok => {
    const c = spawn(process.execPath, [aqui + 'soma/' + f]); let out = '';
    c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
    const tempo = setTimeout(() => c.kill(), 300000);
    c.on('close', status => { clearTimeout(tempo); ok({ status, out }); });
  });
  const saida = r.out;
  const oks = (saida.match(/^\s+ok\s/gm) || []).length, fal = (saida.match(/^FALHA/gm) || []).length;
  total += oks;
  if (r.status === 0) console.log(`  ✓ soma/${f}: ${oks} verificações`);
  else { falhas++; console.error(`  ✗ soma/${f} (${fal} falha(s))\n` + saida.split('\n').filter(l => /^FALHA|Error|at /.test(l)).slice(0, 30).join('\n')); }
}
srv.close();
const n = arquivos.length + doSoma.length;
console.log(`\n${n - falhas} de ${n} arquivos de teste passaram (${total} verificações).`);
process.exit(falhas ? 1 : 0);
