/* 1.9.0: quando as pessoas interagem (#/interacoes). O mês (o raio na
   medida dos pontos, o dia escolhido, os pesos), a semana hora a hora e
   a semana típica, as curtidas por minuto das primeiras 12 horas, o CSV,
   quem só entra no Studio, sem a migração, sem leitura e no celular. */
import { readFileSync } from 'node:fs';
import { navegador, abrir, pronta, teste } from './ajuda.mjs';

const n = t => Number(String(t).replace(/\./g, '').replace(',', '.'));

export default async function(){
  const t = teste('interacoes');
  const browser = await navegador();
  const rpcs = (p, nome) => p.evaluate(x => (window.__rpcs || []).filter(r => r.nome === x).map(r => r.p), nome);
  try {
    {
      const { page: p, erros } = await abrir(browser, 'interacoes', { postRecente: true }, { ctx: { acceptDownloads: true } });
      await pronta(p, '.in-posts li'); await pronta(p, '.gr-sem');
      t.ok(await p.locator('#lt-nav .lt-item[aria-current="page"]', { hasText: 'Interações' }).count() === 1, 'a tela está no menu, em Desempenho');

      /* ---- o mês ---- */
      const hoje = new Date(Date.now() - 3 * 3600e3), noMes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 0)).getUTCDate();
      t.igual(await p.locator('.gr-dia').count(), noMes, 'um dia por casa');
      t.ok(await p.locator('#in-cal .icon-btn[aria-label="Próximo mês"]').isDisabled(), 'não há mês depois deste');
      await p.click('#in-cal .icon-btn[aria-label="Mês anterior"]');
      await p.waitForFunction(() => !document.querySelector('.gr-dia.futuro') && document.querySelectorAll('.gr-dia.hoje').length === 0);
      const dias = await p.$$eval('.gr-dia', l => l.map(b => ({ v: Number(b.querySelector('b').textContent.replace('.', '')), r: Number(b.style.getPropertyValue('--r')), w: b.querySelector('.gr-dia-disco i')?.offsetWidth || 0, melhor: b.classList.contains('melhor') })));
      const mx = Math.max(...dias.map(d => d.v));
      t.ok(dias.filter(d => d.v / mx > .06).every(d => Math.abs(d.r - d.v / mx) < .01), 'o raio é proporcional aos pontos do dia');
      const [a, b] = dias.filter(d => d.v / mx > .2).sort((x, y) => y.v - x.v);
      t.ok(Math.abs(b.w / a.w - b.v / a.v) < .04, `e o círculo desenhado também (${b.w}/${a.w} px para ${b.v}/${a.v} pontos)`);
      t.ok(/^[a-zçá]+, \d+ de [a-zç]+: \d+ pontos\. \d+ curtidas/.test(await p.locator('.gr-dia.melhor .sr').textContent()), 'e o leitor de tela ouve o dia por inteiro');
      t.ok(dias.some(d => d.melhor && d.r === 1), 'o maior dia enche a casa');
      const saiu = await p.locator('.gr-dia-posts i').count();
      t.ok(saiu >= 7 && saiu <= 11, 'um traço por post que saiu: ' + saiu);

      /* os pesos */
      const linhas = () => p.$$eval('.in-pesos tbody tr:not(.in-barra)', l => l.map(tr => [...tr.children].map(c => c.querySelector('input')?.value ?? c.textContent)));
      const total = async () => n(await p.locator('#in-dia .ig-valor').textContent());
      let l = await linhas();
      t.igual(l.map(x => x[2]), ['1', '2', '3', '4'], 'os pesos: curtida 1, comentário 2, salvamento 3, compartilhamento 4');
      t.ok(l.every(x => n(x[1]) * n(x[2]) === n(x[3])), 'cada tipo vezes o seu peso');
      t.igual(await total(), l.reduce((s, x) => s + n(x[3]), 0), 'e o total é a soma');
      const antes = await total(), comp = n(l[3][1]);
      await p.fill('#in-p-compartilhamentos', '0,5');
      t.igual(await total(), Math.round(antes - comp * 3.5), 'mudar um peso refaz a conta na hora');
      t.ok(await p.evaluate(() => document.activeElement.id) === 'in-p-compartilhamentos', 'sem tirar o cursor do campo');
      t.igual((await rpcs(p, 'studio_ig_pesos_salvar')).length, 0, 'e sem salvar');
      await p.click('button:has-text("Desfazer")');
      t.igual(await total(), antes, 'desfazer volta ao que a equipe usa');
      await p.fill('#in-p-curtidas', '11');
      t.ok(await p.locator('#in-p-curtidas[aria-invalid="true"]').count() === 1 && await p.locator('button:has-text("Salvar pesos")').isDisabled(), 'acima de 10 não vale');
      await p.click('button:has-text("Desfazer")');
      await p.fill('#in-p-comentarios', '5'); await p.click('button:has-text("Salvar pesos")');
      await p.locator('.toast', { hasText: 'Pesos salvos' }).waitFor();
      t.igual((await rpcs(p, 'studio_ig_pesos_salvar'))[0], { p_pesos: { curtidas: 1, comentarios: 5, salvos: 3, compartilhamentos: 4 } }, 'a gestão salva os quatro');
      t.ok(await p.locator('button:has-text("Salvar pesos")').count() === 0, 'e o botão sai');

      /* o dia */
      await p.click('.gr-dia.melhor');
      t.ok(/^[A-ZÇÁ][a-zçáé]+, \d+ de /.test(await p.locator('#in-dia h2').textContent()), 'escolher um dia abre o detalhe dele');
      t.igual(await total(), n(await p.locator('.gr-dia[aria-pressed="true"] b').textContent()), 'com os pontos do dia');
      await p.waitForFunction(() => document.querySelector('.gr-sem-dia.on'));
      t.igual((await p.locator('.gr-sem-dia.on').textContent()).split(' ')[1], await p.locator('.gr-dia[aria-pressed="true"] .gr-dia-n').textContent(), 'e a semana vai para a dele');
      await p.click('button:has-text("Ver o mês")');
      t.ok(await p.locator('.in-fortes li').count() === 5, 'de volta ao mês, os cinco dias mais fortes');
      await p.locator('.gr-dia').first().focus(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight');
      t.igual(await p.evaluate(() => document.activeElement.querySelector('.gr-dia-n').textContent), '9', 'as setas andam pelo calendário: uma semana e um dia');
      t.ok(/pontos/.test(await p.locator('.gr-dica').textContent()), 'com a dica do dia');
      await p.click('#in-cal .gr-tab summary');
      t.ok(await p.locator('#in-cal .gr-tab tbody tr').count() >= 28, 'e a tabela do mês');
      const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Baixar CSV")')]);
      t.ok(/^instagram-interacoes-\d{4}-\d{2}\.csv$/.test(dl.suggestedFilename()), 'o CSV do mês');
      const csv = readFileSync(await dl.path(), 'utf8').split('\r\n');
      t.ok(csv[0].includes('dia;curtidas;comentarios;salvos;compartilhamentos;interacoes;pontos;posts') && csv.length >= 29, 'um dia por linha, com os quatro tipos');

      /* ---- a semana ---- */
      t.igual(await p.locator('.gr-sem .gr-m').count(), 168, 'sete dias de 24 horas');
      t.ok(await p.locator('.gr-saiu:not(.previsto)').count() >= 1, 'com a hora em que cada post saiu');
      t.igual(await p.locator('.in-fatos dt').allTextContents(), ['Hora mais ativa', 'Faixa mais ativa', 'Dia mais ativo', 'Posts nessa faixa'], 'e a resposta antes do desenho');
      await p.click('#in-sem .icon-btn[aria-label="Semana anterior"]'); await p.waitForTimeout(150);
      const ini = (await rpcs(p, 'studio_ig_semana')).map(x => x.p_inicio);
      t.ok(new Date(ini.at(-2)) - new Date(ini.at(-1)) === 7 * 86400e3, 'uma semana para trás');
      await p.click('button:has-text("Semana típica")'); await p.locator('#in-sem h2', { hasText: 'Semana típica' }).waitFor();
      t.igual((await rpcs(p, 'studio_ig_semana')).at(-1).p_semanas, 8, 'a semana típica: a média de oito');
      t.ok(await p.locator('.gr-saiu.previsto').count() >= 2 && (await p.locator('.in-legenda').textContent()).includes('programado'), 'com o que sai nos próximos 7 dias');

      /* ---- as primeiras 12 horas ---- */
      const media = await p.locator('.in-ritmo .ig-valor').textContent();
      t.ok(/^\d,\d{2,3}$/.test(media) && (await p.locator('.in-ritmo .ig-num').textContent()).includes('curtidas por minuto'), 'curtidas por minuto, em média: ' + media);
      t.igual(await p.locator('.in-ritmo .gr-m').count(), 12, 'uma coluna por hora depois de sair');
      t.igual(await p.locator('.in-posts li').count(), 6, 'os seis primeiros posts');
      t.ok((await p.locator('.in-posts li').first().textContent()).match(/em curso, 4\sh.*média em 4\sh/s), 'quem ainda não completou vem primeiro, contra a média no mesmo tempo');
      const ritmos = (await p.locator('.in-posts li .num b').allTextContents()).slice(1).map(n);
      t.igual(ritmos, [...ritmos].sort((x, y) => y - x), 'e os outros do mais rápido ao mais lento');
      await p.click('.in-mais');
      t.ok(await p.locator('.in-posts li').count() > 15, 'ver todos');
      await p.click('#in-arr .seg button:has-text("30 dias")'); await p.waitForFunction(() => document.querySelectorAll('.in-posts li').length <= 6);
      t.igual((await rpcs(p, 'studio_ig_arrancada')).at(-1).p_dias, 30, 'o período');
      /* no início, o último post */
      await p.evaluate(() => { location.hash = '#/'; }); await pronta(p, '.ig-tiles');
      t.ok((await p.locator('.ig-ultimo').textContent()).includes('curtidas por minuto'), 'o último post, no início, diz as curtidas por minuto');
      t.igual(erros, [], 'nenhum erro no console');
      await p.context().close();
    }
    /* ---- quem só entra no Studio ---- */
    {
      const { page: p } = await abrir(browser, 'interacoes', { conta: 'bruno' });
      await pronta(p, '.gr-mes');
      t.ok(await p.locator('.in-pesos input').count() === 0 && (await p.locator('.in-pesos tbody tr').first().textContent()).includes('1'), 'quem não gere o Studio lê os pesos, sem mudar');
      await p.context().close();
    }
    /* ---- sem a migração, e sem leitura ---- */
    {
      const { page: p } = await abrir(browser, 'interacoes', { semInteracoes: true });
      await p.locator('#in-corpo .n-nota, #in-corpo [data-tom="atencao"], #in-corpo p').first().waitFor();
      t.ok((await p.locator('#in-corpo').textContent()).includes('db/studio-1.9.0_interacoes.sql'), 'sem a migração, a tela diz qual falta');
      await p.evaluate(() => { location.hash = '#/'; }); await pronta(p, '.ig-tiles');
      t.ok(!(await p.locator('.ig-ultimo').textContent()).includes('por minuto'), 'e o início segue como antes');
      await p.context().close();
      const { page: q } = await abrir(browser, 'interacoes', { semLeituras: true });
      await q.locator('#in-corpo', { hasText: 'Nenhuma leitura' }).waitFor();
      t.ok(await q.locator('#in-corpo a[href="#/config/integracoes"]').count() === 1, 'sem leitura nenhuma, o caminho para as integrações');
      await q.context().close();
    }
    /* ---- no celular ---- */
    {
      const { page: p } = await abrir(browser, 'interacoes', {}, { viewport: { width: 390, height: 844 } });
      await pronta(p, '.in-posts li');
      t.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'no celular, nada passa da largura');
      await p.context().close();
    }
  } finally { await browser.close(); }
  return t.fim();
}
