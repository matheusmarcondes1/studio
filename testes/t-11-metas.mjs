/* 1.10.0: tendência e satisfação. O rosto em cada indicador do Início, de
   Interações, do Analytics e na barra do Calendário (verde na meta, vermelho
   abaixo, neutro sem histórico) e a análise que ele abre: outra base muda o
   rosto só dentro dela. Sem a migração, sem conta e sem histórico; teclado,
   celular e por cima do relatório do dia. */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';

const n = s => Number(String(s).replace(/[^\d,−-]/g, '').replace('−', '-').replace(',', '.'));
/* cada rosto da tela, pelo que o leitor de tela ouve */
const rostos = p => p.$$eval('button[id^="mt-"]', l => l.map(b => { const f = b.matches('.rosto') ? b : b.querySelector('.rosto'), r = b.getBoundingClientRect(), s = q => b.querySelector(q)?.textContent, t = b.getAttribute('aria-label') || `${s('.mt-nome')}: ${s('b')}${s('.sr').replace(/^, (na meta|abaixo da meta)/, (_, x) => `, ${x}, que é ${s('small').replace('meta ', '')}`).replace(/^\./, `, ${s('small')}.`)}`;
  return { id: b.id.slice(3), nome: t, sit: ['bom', 'ruim', 'sem'].find(c => f.classList.contains(c)), seta: !!f.querySelector('.rosto-seta'), cor: getComputedStyle(f.querySelector('circle')).fill, boca: f.querySelectorAll('path')[1].getAttribute('d'), w: r.width, h: r.height }; }));
/* a situação conferida nos números escritos: igual ou acima da meta é verde */
const confere = r => { const m = r.nome.match(/: (.+?), (na meta|abaixo da meta), que é (.+?)(?:, (?:subindo|caindo|estável))?\. Ver análise$/); if (!m) return r.sit === 'sem' && /sem histórico|sem leitura/.test(r.nome); const ok = n(m[1]) > 0 && n(m[1]) >= n(m[3]); return ok === (r.sit === 'bom') && ok === (m[2] === 'na meta'); };

export default async function(){
  const t = teste('metas');
  const browser = await navegador();
  const folha = p => p.locator('dialog.n-folha[open], dialog[open].in-rel').last();
  try {
    {
      const { page: p, erros } = await abrir(browser);
      await pronta(p, '#mt-conta-alcance'); await p.locator('#mt-post-ritmo').waitFor();
      const l = await rostos(p), ids = l.map(r => r.id);
      for (const id of ['conta-saldo', 'conta-alcance', 'conta-engajamento', 'conta-visualizacoes', 'conta-interacoes', 'conta-engajadas', 'post-engajamento', 'post-ritmo', 'post-alcance', 'post-interacoes', 'post-salvos', 'post-compartilhamentos', 'crono-aderencia', 'crono-posts'])
        t.ok(ids.includes(id), 'o Início tem o rosto de ' + id);
      t.ok(l.every(confere), 'verde quando o número alcança a meta, vermelho quando não: ' + JSON.stringify(l.filter(r => !confere(r)).map(r => r.nome)));
      const bom = l.filter(r => r.sit === 'bom'), ruim = l.filter(r => r.sit === 'ruim');
      t.ok(bom.length && ruim.length && l.every(r => r.sit !== 'sem'), `com histórico, todos julgam: ${bom.length} na meta, ${ruim.length} abaixo`);
      t.ok(new Set(bom.map(r => r.cor)).size === 1 && new Set(ruim.map(r => r.cor)).size === 1 && bom[0].cor !== ruim[0].cor && bom[0].boca !== ruim[0].boca, 'a cor e o desenho do rosto mudam juntos');
      t.ok(l.every(r => r.seta), 'com a seta da tendência ao lado');
      t.ok(l.every(r => r.w >= 24 && r.h >= 24), 'e 24 px de área no ponteiro');

      /* ---- a análise ---- */
      await p.click('#mt-conta-alcance'); const f = folha(p); await f.locator('.mt-bases').waitFor();
      t.igual(await f.locator('h2').first().textContent(), 'Alcance', 'o rosto abre a análise do indicador');
      const topo = async () => (await f.locator('#mt-topo').innerText()).replace(/\s+/g, ' '), cara = async () => (await f.locator('#mt-topo .rosto').getAttribute('class')).replace(/rosto|grande/g, '').trim();
      t.ok(/^1\.530 \d+% acima da meta, [\d.]+ Mediana de 12 meses$/.test(await topo()), 'o valor, a distância e a meta: ' + await topo());
      const b = await f.locator('.mt-bases label').evaluateAll(x => x.map(e => ({ chave: e.querySelector('input').value, nome: e.querySelector('span').firstChild.textContent, valor: e.querySelector('b').textContent, dist: e.querySelector('em').textContent, on: e.querySelector('input').checked })));
      t.igual(b.map(x => x.chave), ['historico', '90', 'anterior', 'melhor'], 'as bases que há: sem um ano de história, não há "um ano antes"');
      t.ok(b[0].on && b[0].nome === 'Mediana de 12 meses, a meta', 'a primeira é a meta');
      t.ok(b.every(x => (n(x.valor) <= 1530) === /acima|igual/.test(x.dist)), 'a distância acompanha cada base');
      t.igual(b[2].valor, '1.280', 'o período anterior é o mesmo número da tela de antes');
      t.igual(await cara(), 'bom', 'na meta');
      await f.locator('.mt-bases input[value="melhor"]').check();
      t.igual(await cara(), 'ruim', 'contra o melhor período, o rosto muda');
      t.ok(/abaixo da base, [\d.]+ Melhor período/.test(await topo()) && (await f.locator('#mt-hist .fmt-legenda').textContent()).includes('Melhor período: ' + b[3].valor), 'com a distância e a linha do gráfico');
      t.ok(await p.locator('#mt-conta-alcance').evaluate(e => e.classList.contains('bom')), 'e o da tela continua contra a meta');
      t.igual(await f.locator('#mt-topo').getAttribute('aria-live'), 'polite', 'o leitor de tela ouve a troca');
      const hist = await f.locator('#mt-hist .gr-m').count();
      t.igual(hist, 47, 'uma barra por período: 46 de antes e o atual');
      t.ok(await f.locator('#mt-hist .gr-m.melhor').getAttribute('data-i') === String(hist - 1), 'o destaque é o atual, não o maior');
      t.ok(await f.locator('#mt-hist .gr-linha').count() === 1, 'com a linha da base');
      await f.locator('#mt-hist .gr-tab summary').click(); t.igual(await f.locator('#mt-hist tbody tr').count(), hist, 'e a tabela dos números');
      const fatos = await f.locator('#mt-dest .in-fatos dt').allTextContents(); await f.locator('#mt-dest .rel-origem').waitFor();
      t.ok(fatos.includes('Posição') && fatos.includes('Seguidos na meta'), 'os destaques: ' + fatos.join(', '));
      t.ok(await f.locator('#mt-dest .rel-origem li').count() === 3, 'e os posts que mais pesaram');
      t.ok(!/porque|por causa|graças|devido/i.test(await f.innerText()), 'nenhuma frase diz causa');
      await p.keyboard.press('Escape'); await f.waitFor({ state: 'detached' });
      t.igual(await p.evaluate(() => document.activeElement.id), 'mt-conta-alcance', 'fechar devolve o foco ao rosto');

      /* pelo teclado */
      await p.keyboard.press('Enter'); await folha(p).locator('.mt-bases').waitFor();
      t.igual(await folha(p).locator('h2').first().textContent(), 'Alcance', 'Enter também abre'); await p.keyboard.press('Escape'); await folha(p).waitFor({ state: 'detached' });

      /* o último post se compara na mesma idade */
      await p.click('#mt-post-engajamento'); const g = folha(p); await g.locator('.mt-bases').waitFor();
      t.ok(await g.locator('.mt-bases input[value="formato"]').count() === 1 && (await g.locator('.mt-bases').textContent()).includes('Post anterior'), 'o post tem a base do formato dele');
      await p.keyboard.press('Escape'); await g.waitFor({ state: 'detached' });

      /* a aderência diz a tolerância e o que atrasou */
      await p.click('#mt-crono-aderencia'); const a = folha(p); await a.locator('.mt-tarde').waitFor(); const tx = await a.innerText();
      t.ok(/no dia marcado ou até 2 horas da hora marcada, \d+ de \d+/.test(tx), 'a tolerância está escrita');
      const [, no, de] = tx.match(/marcada, (\d+) de (\d+)/).map(Number);
      t.igual(await a.locator('.mt-tarde li').count(), de - no, 'e cada um que não saiu no prazo está na lista');
      t.ok(/POST-6, venceu em .+ e não saiu/.test(tx), 'inclusive o que venceu e não saiu');
      t.igual(erros, [], 'sem erro no console'); await p.context().close();
    }
    {
      /* trocar o período refaz a comparação com períodos do mesmo tamanho */
      const { page: p } = await abrir(browser); await pronta(p, '#mt-conta-alcance');
      await p.click('button:has-text("30 dias")'); await p.waitForFunction(() => /30/.test(JSON.stringify((window.__rpcs || []).filter(r => r.nome === 'studio_ig_tendencias').at(-1)?.p || ''))); await p.waitForTimeout(400);
      await p.click('#mt-conta-alcance'); await folha(p).locator('.mt-bases').waitFor();
      t.ok(/\b1[0-2] períodos/.test(await folha(p).locator('.mt-bases').innerText()), '30 dias contra os períodos de 30 dias'); await p.context().close();
    }
    {
      /* ---- analytics ---- */
      const { page: p, erros } = await abrir(browser, 'analytics'); await pronta(p, '.an-metas');
      const l = await rostos(p), m = l.filter(r => r.id !== 'an-novos');
      t.igual(m.length, 9, 'nove indicadores no Analytics'); t.ok(l.every(confere), 'todos conferem com a meta escrita');
      t.igual((await p.locator('.an-metas .ig-cab .ig-sub').textContent()).trim(), `${m.filter(r => r.sit === 'bom').length} de 9 na meta`, 'com a conta no cabeçalho');
      t.ok(m.every(r => r.h >= 44), 'a linha inteira é o botão');
      await p.click('#mt-an-posts'); await folha(p).locator('.mt-bases').waitFor(); await folha(p).locator('.in-fatos').waitFor();
      t.ok((await folha(p).innerText()).includes('Falta para a meta'), 'abaixo da meta, quanto falta');
      await p.keyboard.press('Escape'); t.igual(erros, [], 'sem erro no console'); await p.context().close();
    }
    {
      /* ---- interações ---- */
      const { page: p, erros } = await abrir(browser, 'interacoes'); await pronta(p, '.in-posts li'); await p.locator('#mt-mes-pontos, #mt-in-pontos').first().waitFor();
      const l = await rostos(p); t.ok(l.length >= 12 && l.every(confere), `${l.length} rostos em Interações, todos conferem: ` + JSON.stringify(l.filter(r => !confere(r)).map(r => r.nome)));
      const pontos = l.find(r => /^Pontos: /.test(r.nome) && r.sit !== 'sem').id, antes = await p.locator('#mt-' + pontos).getAttribute('aria-label');
      await p.fill('#in-p-curtidas', '3'); await p.waitForTimeout(150);
      t.ok(await p.locator('#mt-' + pontos).getAttribute('aria-label') !== antes, 'mudar um peso refaz a meta com o mesmo peso');
      await p.click('button:has-text("Desfazer")');
      /* por cima do relatório do dia */
      await p.locator('.gr-dia:has(.gr-dia-posts i):not(.hoje)').first().click(); const dia = p.locator('dialog[open]').first(); await dia.locator('button.rosto').waitFor();
      await dia.locator('button.rosto').click(); await p.locator('dialog[open] .mt').waitFor();
      t.igual(await p.locator('dialog[open]').count(), 2, 'no relatório do dia, a análise abre por cima');
      t.ok(/mesmo dia da semana|segundas|terças|quartas|quintas|sextas|sábados|domingos/.test(await p.locator('dialog[open] .mt').innerText()), 'e o dia se compara com o mesmo dia da semana');
      await p.keyboard.press('Escape'); await p.locator('dialog[open] .mt').waitFor({ state: 'detached' });
      t.igual(await p.locator('dialog[open]').count(), 1, 'fechar volta ao relatório'); t.ok(await p.evaluate(() => document.activeElement.matches('button.rosto')), 'com o foco no rosto do dia');
      t.igual(erros, [], 'sem erro no console'); await p.context().close();
    }
    {
      /* ---- calendário ---- */
      const { page: p, erros } = await abrir(browser, 'calendario'); await p.locator('#cal-prazo button.rosto').waitFor();
      t.ok(/^No prazo em 30 dias \d+(,\d)?%/.test((await p.locator('#cal-prazo').innerText()).replace(/\s+/g, ' ')), 'a barra do calendário diz o que saiu no prazo');
      await p.click('#mt-cal-aderencia'); await folha(p).locator('.mt-tarde').waitFor(); await p.keyboard.press('Escape');
      const mes = await p.locator('.cal-tit').textContent(); await p.click('button[aria-label="Próximo mês"]'); await p.locator('#cal-prazo button.rosto').waitFor();
      t.ok(await p.locator('.cal-tit').textContent() !== mes, 'e continua ao mudar de mês'); t.igual(erros, [], 'sem erro no console'); await p.context().close();
    }
    {
      /* ---- sem histórico: a conta acabou de conectar ---- */
      const { page: p, erros } = await abrir(browser, '', { semHistorico: true }); await pronta(p, '#mt-conta-alcance');
      const l = (await rostos(p)).filter(r => r.id !== 'post-ritmo');
      t.ok(l.length === 13 && l.every(r => r.sit === 'sem' && /sem histórico para comparar/.test(r.nome) && !r.seta), 'sem histórico, o rosto é neutro e não há seta');
      await p.click('#mt-conta-alcance'); await folha(p).locator('.rel-origem').waitFor(); const tx = await folha(p).innerText();
      t.ok(/sem histórico para comparar/.test(tx) && !(await folha(p).locator('.mt-bases, #mt-hist').count()) && !/Seguidos|Posição|Em alta|Falta/.test(tx), 'a análise mostra o número e o que há na janela, sem julgar');
      t.igual(erros, [], 'sem erro no console'); await p.context().close();
    }
    {
      /* ---- sem conta conectada: o cronograma do Studio continua medido ---- */
      const { page: p, erros } = await abrir(browser, '', { semInstagram: true }); await pronta(p, '.ig-cumprido');
      t.igual((await rostos(p)).map(r => r.id), ['crono-aderencia', 'crono-posts'], 'sem conta, só os dois do cronograma');
      await p.click('#mt-crono-aderencia'); await folha(p).locator('.mt-topo').waitFor(); await p.keyboard.press('Escape');
      await p.goto(p.url().split('#')[0] + '#/analytics'); await pronta(p, '.an-metas');
      t.igual((await rostos(p)).filter(r => r.id !== 'an-novos').map(r => r.id), ['an-posts', 'an-aderencia'], 'e no Analytics também');
      t.ok(/7 sem leitura do Instagram/.test(await p.locator('.an-metas .ig-cab').textContent()), 'com a conta dos que faltam');
      t.igual(erros, [], 'sem erro no console'); await p.context().close();
    }
    {
      /* ---- um mês parado: nada marcado, nada publicado ---- */
      const { page: p, erros } = await abrir(browser, '', { semInstagram: true, cronograma: [{ posts: 0, marcados: 0 }, { posts: 2, marcados: 2, no_prazo: 1 }, { posts: 1, marcados: 1, no_prazo: 0 }] }); await pronta(p, '.ig-cumprido');
      const [a, x] = await rostos(p);
      t.ok(a.sit === 'sem' && /nada marcado/.test(await p.locator('.ig-cumprido').textContent()), 'nada marcado não é bom nem ruim');
      t.ok(x.sit === 'ruim' && /Posts por semana: 0, abaixo da meta, que é 0,4/.test(x.nome), 'nenhum post fica abaixo da meta: ' + x.nome);
      await p.click('#mt-crono-aderencia'); await folha(p).locator('.mt-topo').waitFor();
      t.ok(/Nada marcado nos últimos 30 dias\./.test(await folha(p).innerText()) && await folha(p).locator('#mt-hist .gr-m').count() === 2, 'a análise diz isso e mostra o que houve antes');
      t.igual(erros, [], 'sem erro no console'); await p.context().close();
    }
    {
      /* ---- sem a migração 1.10.0: as telas de antes ---- */
      for (const [rota, sel] of [['', '.ig-tile'], ['interacoes', '.in-posts li'], ['analytics', '.an-grade'], ['calendario', '#cal-prazo']]) {
        const { page: p, erros } = await abrir(browser, rota, { semMetas: true }); await pronta(p); await p.locator(sel).first().waitFor({ state: 'attached' }); await p.waitForTimeout(300);
        t.ok(!(await p.locator('.rosto, .an-metas, .ig-cumprido').count()) && !(await p.locator('#cal-prazo').count() && await p.locator('#cal-prazo').innerText()), `sem a migração, ${rota || 'início'} fica sem os rostos`);
        t.igual(erros, [], 'e sem erro no console'); await p.context().close();
      }
    }
    {
      /* ---- celular ---- */
      const { page: p } = await abrir(browser, '', {}, { viewport: { width: 390, height: 844 }, ctx: { hasTouch: true, isMobile: true } }); await pronta(p, '#mt-conta-alcance');
      const l = await rostos(p); t.ok(l.every(r => r.w >= 44 && r.h >= 44), 'no toque, 44 px de área');
      const cruza = await p.$$eval('button.rosto', b => { const r = b.map(x => x.getBoundingClientRect()); return r.some((a, i) => r.some((c, j) => j > i && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)); });
      t.ok(!cruza, 'sem uma área por cima da outra');
      t.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem rolagem lateral');
      await p.locator('#mt-conta-saldo').tap(); await folha(p).locator('.mt-bases').waitFor();
      await folha(p).locator('.rel-origem').waitFor(); await p.waitForFunction(() => document.querySelector('dialog[open]').getBoundingClientRect().right <= innerWidth + .5);
      t.igual(await folha(p).evaluate(d => [...d.querySelectorAll('.mt *')].filter(e => !e.closest('.sr, .n-gt-rola') && e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className)), [], 'a análise cabe na tela');
      await p.context().close();
    }
  } finally { await browser.close(); }
  return t.fim();
}
