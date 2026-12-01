/* O legado no Studio: o que mod-studio, mod-criador e mod-fotos faziam no
   SOMA continua fazendo aqui. A importação por IA (o contrato JSON do
   criador, o mesmo teste do SOMA), salvar uma peça no quadro, aprovar
   e o calendário. */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';

export default async function(){
  const t = teste('legado');
  const browser = await navegador();
  try {
    const { page, erros } = await abrir(browser, 'criar/livre');
    await pronta(page, '#cr-cv');

    /* a importação por IA: o mesmo contrato e as mesmas recusas do SOMA */
    const r = await page.evaluate(() => {
      const amostra = JSON.parse(crREADME().match(/Formato: (\{[^\n]+\})\./)[1]);
      const valido = crLerIA(JSON.stringify(amostra));
      const recusados = [];
      for (const patch of [{ versao: 2 }, { tema: 'synapse' }, { modelo: '__proto__' }, { laminas: [] }, { laminas: [{ layout: 'capa', campos: { script: 'alert(1)' } }] }]){
        try { crLerIA(JSON.stringify({ ...amostra, ...patch })); recusados.push(false); } catch { recusados.push(true); }
      }
      return { valido: valido.peca.laminas.length === 1 && valido.peca.estilo.tema === 'cortex', recusados,
        markdown: crLerIA('```json\n' + JSON.stringify(amostra) + '\n```').titulo === amostra.titulo };
    });
    t.ok(r.valido, 'o JSON de exemplo do README importa');
    t.ok(r.markdown, 'o Markdown com bloco JSON importa');
    t.igual(r.recusados, [true, true, true, true, true], 'as cinco formas inválidas são recusadas');

    /* as logos do criador vêm de /marcas, servidas pelo Studio */
    const marcas = await page.evaluate(() => Object.values(CR_MARCAS));
    t.ok(marcas.every(m => m.startsWith('marcas/')), 'as logos moram em marcas/');
    const status = await page.evaluate(async (m) => (await fetch(m)).status, marcas[0]);
    t.igual(status, 200, 'a logo existe no build');

    /* salvar no quadro: o plano e as artes no bucket studio */
    await page.evaluate(() => { criador.titulo = 'Peça de teste do Studio'; });
    await page.evaluate(() => crModalSalvar());
    await page.locator('#modal.open').waitFor();
    const titulo = page.locator('#modal input[id$="titulo"], #modal #sp-titulo').first();
    if (await titulo.count()) await titulo.fill('Peça de teste do Studio');
    await page.locator('#modal button.solid').first().click();
    await page.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_publicacao_salvar' && x.p?.imagens), null, { timeout: 15000 });
    const subidas = await page.evaluate(() => (window.__uploads || []).filter(u => u.bucket === 'studio'));
    t.ok(subidas.length >= 1, 'a arte subiu para o bucket studio');
    t.ok(/^pn\d+\/arte-/.test(subidas[subidas.length - 1].caminho), 'na pasta da publicação nova');

    /* a aprovação: a Ana aprova a POST-3 (quem mandou foi o Bruno) */
    await page.goto(page.url().replace(/#.*$/, '#/POST-3'));
    await pronta(page, '.cab-cod');
    await page.locator('button', { hasText: /^\s*Aprovar\s*$/ }).first().click();
    await page.locator('#modal.open').waitFor();
    await page.locator('#modal button.solid').first().click();
    await page.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_decidir'));
    const st = await page.evaluate(() => window.__stubDados.studio_publicacoes.find(p => p.id === 'p3').status);
    t.igual(st, 'pronta', 'aprovada, a publicação fica pronta');

    /* o calendário: o mês, com as publicações */
    await page.goto(page.url().replace(/#.*$/, '#/calendario'));
    await pronta(page, '.calm');
    t.ok(await page.locator('.calm-chip').count() >= 1, 'o calendário mostra as publicações');
    t.igual(erros, [], 'sem erro no console');
    await page.context().close();
  } finally { await browser.close(); }
  return t.fim();
}
