/* 1.1.0: o Instagram conectado e os números. O painel do início (os
   totais do período e a comparação, os gráficos com a dica e a tabela,
   o último post, os próximos posts, o que espera a aprovação), os
   publicados (filtros, ordem, tabela, CSV, vincular), o analytics, a
   prévia do feed e Configurações › Integrações (conectar, testar,
   desconectar), como admin e como quem só entra no Studio. */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';

export default async function(){
  const t = teste('instagram');
  const browser = await navegador();
  const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(500); };
  try {
    /* ---- o painel ---- */
    {
      const { page: p, erros } = await abrir(browser, '', {}, { ctx: { acceptDownloads: true } });
      await pronta(p, '.ig-tiles');
      t.ok(/^Boa (tarde|noite)|^Bom dia/.test(await p.locator('#main h1').textContent()), 'a saudação com o nome');
      t.ok((await p.locator('#ig-lead').textContent()).includes('esperando a sua aprovação'), 'o resumo diz o que espera a aprovação');
      const valores = await p.locator('.ig-valor').allTextContents();
      t.igual(valores.slice(0, 2), ['1.240', '1.530'], 'seguidores e alcance do período (o total da Meta)');
      const delta = await p.locator('.ig-tile[aria-label="Alcance"] .ig-delta').textContent();
      t.ok(/▲\s*19,5%/.test(delta) && delta.includes('7 dias anteriores'), 'o alcance compara com os 7 dias anteriores: ' + delta.trim());
      t.ok(await p.locator('.ig-tile[aria-label="Engajamento"] .ig-delta.desce').count() === 1, 'as interações caíram: a seta para baixo');
      t.ok((await p.locator('.ig-ultimo').textContent()).includes('POST-5'), 'o último post leva ao POST-5');
      t.ok(await p.locator('.ig-proximos li').count() >= 2, 'os próximos posts');
      t.ok(await p.locator('.ig-proximos').getByText('Publica sozinho').count() >= 1, 'a aprovada com o Instagram diz que publica sozinha');
      /* o gráfico: a dica e a tabela */
      const col = p.locator('.ig-tile[aria-label="Seguidores"] .gr-m').nth(3);
      await col.hover();
      await p.locator('.gr-dica:not([hidden])').waitFor();
      t.ok(/novos seguidores/.test(await p.locator('.gr-dica').textContent()), 'passar o mouse na coluna mostra o valor');
      await p.locator('.ig-tile[aria-label="Alcance"] .gr-tab summary').click();
      t.igual(await p.locator('.ig-tile[aria-label="Alcance"] .gr-tab tbody tr').count(), 7, 'a tabela do gráfico tem os 7 dias');
      await p.locator('.ig-tile[aria-label="Alcance"] .gr-m').nth(2).focus();
      t.ok(!(await p.locator('.gr-dica').isHidden()), 'o foco do teclado também mostra a dica');
      /* o período */
      await p.click('.ig-seg button:has-text("14 dias")'); await pronta(p, '.ig-tiles');
      t.igual((await p.locator('.ig-valor').allTextContents())[1], '2.690', '14 dias: o total de 14');
      t.ok((await p.locator('.ig-tile[aria-label="Alcance"] .ig-delta').textContent()).includes('sem'), 'sem o anterior, o painel diz que não compara');
      await p.click('.ig-seg button:has-text("7 dias")'); await pronta(p, '.ig-tiles');
      /* atualizar agora */
      await p.click('#ig-atualizar');
      await p.waitForFunction(() => (window.__invocacoes || []).some(x => x.nome === 'studio-instagram' && x.corpo.acao === 'sincronizar'));
      await p.locator('.toast', { hasText: 'Números atualizados' }).waitFor();
      t.ok(true, 'Atualizar agora coleta pela Edge Function');

      /* ---- publicados ---- */
      await ir(p, '#/publicados'); await pronta(p, '.pub-grade');
      t.igual(await p.locator('.pub-card').count(), 8, 'os oito posts da conta, também os de fora');
      await p.click('.seg[aria-label="tipo"] button:has-text("Reels")');
      t.igual(await p.locator('.pub-card').count(), 2, 'filtrar Reels');
      await p.click('.seg[aria-label="tipo"] button:has-text("Todos")');
      await p.click('.seg[aria-label="origem"] button:has-text("Do Studio")');
      t.igual(await p.locator('.pub-card .cab-cod').allTextContents(), ['POST-5'], 'só o que veio do Studio');
      await p.click('.seg[aria-label="origem"] button:has-text("Todos")');
      await p.selectOption('#pub-ordem', 'alcance');
      t.ok((await p.locator('.pub-card .pub-leg').first().textContent()).includes('implante coclear'), 'ordenar por alcance');
      await p.click('.seg[aria-label="vista"] button:has-text("Tabela")');
      t.igual(await p.locator('.pub-tabela tbody tr').count(), 8, 'a vista de tabela');
      const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Baixar CSV")')]);
      t.ok(/^instagram-publicados-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()), 'o CSV dos publicados');
      await p.click('.seg[aria-label="vista"] button:has-text("Grade")');
      await p.locator('.pub-card', { hasText: 'trainees' }).locator('button:has-text("Vincular")').click();
      await p.locator('#modal.open').waitFor();
      await p.selectOption('#pv-pub', 'p6');
      await p.click('#modal button.solid');
      await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_ig_vincular'));
      const v = await p.evaluate(() => window.__stubDados.studio_ig_midias.find(m => m.media_id === 'm6'));
      t.ok(v.publicacao_id === 'p6' && v.vinculo === 'manual', 'vincular um post de fora a uma publicação');

      /* ---- analytics ---- */
      await ir(p, '#/analytics'); await pronta(p, '.an-grade');
      t.igual(await p.locator('.an-grade > .card').count(), 6, 'pilar, formato, dia, horário, seguidores, público');
      t.ok(await p.locator('.an-grade .card').first().locator('.gr-m').count() >= 2, 'as barras por pilar');
      await p.selectOption('#an-medida', 'engajamento');
      t.ok((await p.locator('.an-grade .card').first().textContent()).includes('Taxa de engajamento'), 'comparar pela taxa de engajamento');
      t.igual(await p.locator('.an-melhores li').count(), 6, 'os seis melhores posts');
      const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Baixar CSV")')]);
      t.ok(dl2.suggestedFilename() === 'instagram-analytics-90-dias.csv', 'o CSV do analytics');

      /* ---- prévia do feed ---- */
      await ir(p, '#/feed'); await pronta(p, '.feed-grade');
      t.ok(await p.locator('.feed-it.prog').count() >= 2, 'o programado aparece em cima, com a data');
      t.ok(await p.locator('.feed-it:not(.prog)').count() === 7, 'e os publicados, sem os stories');
      await p.click('.seg button:has-text("Só o aprovado")'); await pronta(p, '.feed-grade');
      t.ok(await p.locator('.feed-it.prog.st-producao, .feed-it.prog.st-aprovacao').count() === 0, 'só o aprovado: sai o que está em produção e em aprovação');

      /* ---- integrações ---- */
      await ir(p, '#/config/integracoes'); await pronta(p, '.int-conta');
      t.ok((await p.locator('.int-conta').textContent()).includes('@neurodynamics.dev'), 'a conta conectada');
      t.ok((await p.locator('.int-conta').textContent()).includes('vence em'), 'e a validade do token');
      await p.click('.int-conta button:has-text("Testar")');
      await p.locator('.toast', { hasText: '2 de 50' }).waitFor();
      t.ok(true, 'testar mostra a cota de publicação');
      await p.click('.int-conta button:has-text("Desconectar")');
      await p.click('#modal button.solid'); await p.locator('#int-token').waitFor();
      t.ok(await p.locator('#int-token').getAttribute('type') === 'password', 'desconectado, o formulário pede o token (campo de senha)');
      await p.fill('#int-token', 'ruim-token-que-nao-vale-nada');
      await p.click('#int-conectar');
      await p.locator('.toast', { hasText: 'não aceitou' }).waitFor();
      t.ok(true, 'um token que a Meta recusa: o aviso');
      await p.check('input[name="int-cam"][value="facebook_login"]');
      t.ok(await p.locator('#int-conta-fld').isVisible(), 'o login do Facebook pede o id da conta');
      await p.check('input[name="int-cam"][value="instagram_login"]');
      await p.fill('#int-token', 'IGAA-token-bom-0123456789');
      await p.click('#int-conectar');
      await p.locator('.int-conta h3', { hasText: 'conectado' }).waitFor();
      const inv = await p.evaluate(() => window.__invocacoes.filter(x => x.nome === 'studio-instagram').map(x => x.corpo.acao + (x.corpo.escopo ? ':' + x.corpo.escopo : '')));
      t.ok(inv.includes('conectar') && inv.includes('sincronizar:tudo'), 'conectar e, logo depois, a primeira coleta (tudo)');
      const tokensNaTela = await p.evaluate(() => document.body.innerHTML.includes('IGAA-token-bom'));
      t.ok(!tokensNaTela, 'o token não fica na tela');
      t.igual(erros, [], 'sem erro no console (admin)');
      await p.context().close();
    }
    /* ---- sem a conta conectada ---- */
    {
      const { page: p } = await abrir(browser, '', { semInstagram: true });
      await pronta(p, '.ig-conectar');
      t.ok(await p.locator('.ig-conectar a[href="#/config/integracoes"]').count() === 1, 'sem conta, o painel leva a conectar');
      await p.context().close();
    }
    /* ---- quem só entra no Studio ---- */
    {
      const { page: p, erros } = await abrir(browser, '', { conta: 'bruno' });
      await pronta(p, '.ig-tiles');
      t.igual(await p.locator('#ig-atualizar').count(), 0, 'quem só entra vê os números, sem Atualizar agora');
      await ir(p, '#/publicados'); await pronta(p, '.pub-grade');
      t.igual(await p.locator('.pub-card button:has-text("Vincular")').count(), 0, 'nem vincula');
      await ir(p, '#/config/integracoes'); await pronta(p, '.int-conta');
      t.igual(await p.locator('.int-conta button').count(), 0, 'nem testa, coleta ou desconecta');
      t.igual(erros, [], 'sem erro no console (quem só entra)');
      await p.context().close();
    }
    /* ---- celular ---- */
    {
      const { page: p } = await abrir(browser, '', {}, { viewport: { width: 390, height: 844 } });
      await pronta(p, '.ig-tiles');
      const larg = await p.evaluate(() => document.documentElement.scrollWidth);
      t.ok(larg <= 390, 'o painel no celular sem rolagem horizontal (' + larg + ')');
      await ir(p, '#/publicados'); await pronta(p, '.pub-grade');
      t.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'os publicados também');
      await ir(p, '#/analytics'); await pronta(p, '.an-grade');
      t.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'e o analytics');
      await p.context().close();
    }
  } finally { await browser.close(); }
  return t.fim();
}
