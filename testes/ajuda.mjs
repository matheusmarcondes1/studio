/* O que todo teste de navegador do Studio usa: o Chromium do ambiente,
   a página aberta no build de teste, sem rede (as fontes do Google, as
   imagens do brand e as bibliotecas do cdnjs saem daqui). */
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
export const BASE = 'http://127.0.0.1:8771/';
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const LIBS = {
  'jszip': require.resolve('jszip/dist/jszip.min.js'),
  'jspdf': require.resolve('jspdf/dist/jspdf.umd.min.js')
};

/* No ambiente de desenvolvimento, o Chromium já vem em /opt/pw-browsers;
   no CI, o do playwright install (CHROMIUM_PATH vazio). */
export async function navegador(){
  const caminho = process.env.CHROMIUM_PATH ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : '');
  return chromium.launch(caminho ? { executablePath: caminho } : {});
}

/* Os testes rodam vários ao mesmo tempo, então uma espera fixa (waitForTimeout) pode
   acabar antes de a página ter a vez no processador. Aqui, depois do tempo pedido,
   ela ainda espera a página ficar ociosa três vezes seguidas (no máximo 5 s a mais). */
export function esperarOciosa(page){
  const espera = page.waitForTimeout.bind(page);
  page.waitForTimeout = async ms => {
    await espera(ms);
    await page.evaluate(() => new Promise(ok => {
      setTimeout(ok, 5000); let n = 0;
      const passo = () => { if (++n > 3) ok(); else requestIdleCallback(() => requestAnimationFrame(passo)); };
      passo();
    })).catch(() => {});   /* a página navegou ou fechou no meio */
  };
}

/* abre o Studio em #/<hash>, com as escolhas do Supabase falso */
export async function abrir(browser, hash = '', teste = {}, opcoes = {}){
  const ctx = await browser.newContext({ viewport: opcoes.viewport || { width: 1440, height: 900 }, deviceScaleFactor: 1, ...(opcoes.ctx || {}) });
  const page = await ctx.newPage(); esperarOciosa(page);
  const erros = [];
  page.on('pageerror', e => erros.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) erros.push(m.text()); });
  await page.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('https://fonts.gstatic.com/**', r => r.abort());
  await page.route('https://brand.neurodynamics.dev/**', r => r.fulfill({ contentType: 'image/png', body: PNG1 }));
  await page.route('https://raw.githubusercontent.com/**', r => r.fulfill({ status: 404, body: '' }));
  await page.route('https://images.unsplash.com/**', r => r.fulfill({ contentType: 'image/png', body: PNG1 }));
  await page.route('https://cdnjs.cloudflare.com/**', r => {
    const u = r.request().url();
    const k = Object.keys(LIBS).find(n => u.includes(n));
    return k ? r.fulfill({ contentType: 'text/javascript', body: readFileSync(LIBS[k], 'utf8') }) : r.abort();
  });
  if (opcoes.rotas) await opcoes.rotas(page);
  await page.addInitScript(t => { window.__teste = t; }, teste);
  await page.goto(BASE + (hash ? '#/' + hash.replace(/^#?\/?/, '') : ''));
  return { page, ctx, erros };
}

/* espera a tela assentar: o #main com algo que não seja "carregando" */
export async function pronta(page, seletor){
  if (seletor) await page.locator(seletor).first().waitFor({ timeout: 10000 });
  await page.waitForFunction(() => !document.querySelector('#main .carregando'), null, { timeout: 10000 });
}

export function teste(nome){
  let n = 0;
  return {
    ok(cond, msg){ assert.ok(cond, msg); n++; },
    igual(a, b, msg){ assert.deepEqual(a, b, msg); n++; },
    fim(){ console.log(`  ✓ ${nome}: ${n} verificações`); return n; }
  };
}
export { assert };
