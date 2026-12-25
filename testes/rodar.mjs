/* Roda os testes de navegador: gera o build de teste (o Supabase falso
   no lugar do de verdade), serve e executa cada testes/t-*.mjs e cada
   testes/soma/*.mjs num processo próprio, vários ao mesmo tempo (um por
   núcleo, no máximo quatro). Sai 1 se algum falhar.
   Uso: node testes/rodar.mjs [filtro…] [--sem-build] [--serie] */
import { execSync, spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { servir } from './servir.mjs';

const aqui = fileURLToPath(new URL('.', import.meta.url));

/* o processo de um t-*.mjs: importa, roda o default e sai */
const um = process.argv.find(a => a.startsWith('--um='));
if (um){
  try { await (await import(pathToFileURL(aqui + um.slice(5)).href)).default(); process.exit(0); }
  catch (e){ console.error(e.stack || e); process.exit(1); }
}

if (!process.argv.includes('--sem-build')) execSync('npx vite build --mode teste', { cwd: aqui + '..', stdio: 'ignore' });
const srv = await servir(8771);
const filtro = process.argv.slice(2).filter(a => !a.startsWith('--'));
const passa = f => !filtro.length || filtro.some(x => f.includes(x));
const doStudio = readdirSync(aqui).filter(f => /^t-.*\.mjs$/.test(f) && passa(f)).sort();
/* os testes que vieram do SOMA (testes/soma/): scripts que saem com 1 se algo falhar */
const doSoma = readdirSync(aqui + 'soma').filter(f => f.endsWith('.mjs') && f !== 'compat.mjs').map(f => 'soma/' + f).filter(passa).sort();
/* os do SOMA são os mais demorados: entram primeiro na fila, o maior na frente */
const PRIMEIROS = ['soma/studio.mjs', 'soma/studio-artes.mjs', 'soma/fotos.mjs'];
const peso = f => { const i = PRIMEIROS.indexOf(f); return i < 0 ? PRIMEIROS.length : i; };
const fila = [...doSoma, ...doStudio].sort((a, b) => peso(a) - peso(b));
const vagas = process.argv.includes('--serie') ? 1 : Math.min(4, availableParallelism());
let falhas = 0, total = 0;

/* assíncrono: o servidor de teste mora neste processo e precisa responder */
function processo(f){
  return new Promise(ok => {
    const inicio = Date.now();
    const c = spawn(process.execPath, f.startsWith('soma/') ? [aqui + f] : [aqui + 'rodar.mjs', '--um=' + f]); let out = '';
    c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
    const tempo = setTimeout(() => c.kill(), 300000);
    c.on('close', status => { clearTimeout(tempo); ok({ status, out, seg: ((Date.now() - inicio) / 1000).toFixed(1) }); });
  });
}
async function vaga(){
  for (let f; (f = fila.shift());){
    const { status, out, seg } = await processo(f);
    if (f.startsWith('soma/')){
      const oks = (out.match(/^\s+ok\s/gm) || []).length, fal = (out.match(/^FALHA/gm) || []).length;
      total += oks;
      if (status === 0) console.log(`  ✓ ${f}: ${oks} verificações (${seg} s)`);
      else { falhas++; console.error(`  ✗ ${f} (${fal} falha(s), ${seg} s)\n` + out.split('\n').filter(l => /^FALHA|Error|at /.test(l)).slice(0, 30).join('\n')); }
    } else {
      const m = out.match(/✓ (.+): (\d+) verificações/);
      total += Number(m?.[2] || 0);
      if (status === 0) console.log(`  ✓ ${m?.[1] || f}: ${m?.[2] || 0} verificações (${seg} s)`);
      else { falhas++; console.error(`  ✗ ${f} (${seg} s)\n${out.trim()}`); }
    }
  }
}
await Promise.all(Array.from({ length: vagas }, vaga));
srv.close();
const n = doStudio.length + doSoma.length;
console.log(`\n${n - falhas} de ${n} arquivos de teste passaram (${total} verificações).`);
process.exit(falhas ? 1 : 0);
