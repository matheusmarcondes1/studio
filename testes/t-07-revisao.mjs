/* 1.4.0: os modelos novos, as versões navegáveis, o comentário no ponto
   exato da arte (com a devolução levando os marcados) e a edição direta
   no slide do criador. */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';

export default async function(){
  const t = teste('revisão e modelos');
  const browser = await navegador();
  const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(600); };
  const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
  try {
    const { page: p, erros } = await abrir(browser, 'POST-2', { revisao14: true });
    await pronta(p, '#rv-painel .rv-versoes');

    /* as versões */
    t.ok((await p.locator('#rv-painel .rv-v.atual').textContent()).includes('Versão 2'), 'a versão atual');
    t.igual(await p.locator('#rv-painel .rv-v:not(.atual)').count(), 1, 'e a anterior, guardada');
    await p.click('#rv-painel button:has-text("Comparar")');
    await p.locator('#modal .rv-cmp').waitFor();
    t.ok((await p.locator('#modal h3').textContent()).includes('Versão 1 × versão 2'), 'comparar: lado a lado');
    t.ok((await p.locator('#modal .rv-cmp-leg').textContent()).includes('Parabéns, Carla!') && await p.locator('#modal .rv-cmp-leg p.mudou').count() === 1,
      'com a legenda de cada uma, marcando a que mudou');
    await p.click('#modal button:has-text("Voltar à versão 1")');
    await p.locator('#modal button.solid:has-text("Voltar")').click();
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_versao_restaurar'));
    t.igual((await rpcs(p, 'studio_versao_restaurar'))[0], { p_id: 'p2', p_versao: 1 }, 'voltar chama o banco com a versão');
    await p.locator('.toast', { hasText: 'agora é a versão 3' }).waitFor();
    await pronta(p, '#rv-painel .rv-versoes');
    t.ok((await p.locator('#rv-painel .rv-v.atual').textContent()).includes('Versão 3') && await p.locator('#rv-painel .rv-v:not(.atual)').count() === 2,
      'vira a versão 3, e a 2 fica guardada');

    /* o comentário no ponto: na POST-3, em aprovação */
    await ir(p, '#/POST-3'); await pronta(p, '#rv-painel .rv-lista');
    t.igual(await p.locator('#rv-painel .rv-lista > .rv-c').count(), 2, 'os comentários da versão atual');
    t.igual(await p.locator('#st-car figure .rv-pino').count(), 1, 'o que tem ponto vira um pino sobre a arte');
    await p.click('#rv-comentar');
    t.ok(await p.locator('#st-car.rv-mirando').count() === 1, 'comentar na arte: o cursor mira');
    await p.locator('#st-car figure.on img').scrollIntoViewIfNeeded();
    const box = await p.locator('#st-car figure.on img').boundingBox();
    await p.mouse.click(box.x + box.width * .5, box.y + box.height * .25);
    await p.locator('#rv-txt').fill('O título está apertado aqui');
    await p.click('#modal button:has-text("Comentar")');
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_comentar'));
    const c = (await rpcs(p, 'studio_comentar'))[0];
    t.ok(c.publicacao_id === 'p3' && c.lamina === 0 && Math.abs(c.x - .5) < .02 && Math.abs(c.y - .25) < .02 && c.texto === 'O título está apertado aqui',
      'o comentário leva a lâmina e o ponto clicado (de 0 a 1)');
    await p.locator('#st-car figure .rv-pino:has-text("3")').waitFor();
    t.ok(true, 'e o pino 3 aparece onde foi clicado');
    await p.click('#rv-painel .rv-c:has-text("crédito") button:has-text("Resolver")');
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_comentario_resolver'));
    await p.locator('#rv-painel .rv-c.ok').waitFor();
    t.ok((await p.locator('#rv-painel .rv-c.ok').textContent()).includes('resolvido'), 'resolver um por um');

    /* devolver leva os marcados (Ana aprova; a POST-3 foi mandada pelo Bruno) */
    await p.click('button:has-text("Devolver")');
    await p.locator('#modal .rv-dev').waitFor();
    t.igual(await p.locator('#modal input[name="rv-dev"]').count(), 2, 'a devolução oferece os comentários abertos (o resolvido não)');
    await p.uncheck('#modal input[name="rv-dev"] >> nth=1');
    await p.click('#modal button.solid:has-text("Devolver")');
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_decidir'));
    const dec = (await rpcs(p, 'studio_decidir'))[0];
    t.ok(dec.decisao === 'devolver' && /Na arte:\n1\. Lâmina 1: Trocar órtese por exoesqueleto/.test(dec.parecer) && !/apertado/.test(dec.parecer),
      'sem texto escrito, o parecer leva só os marcados, com o número e a lâmina');
    t.igual((await rpcs(p, 'studio_comentarios_devolver'))[0], { p_ids: ['c1'] }, 'e eles ficam marcados como devolvidos');
    t.igual(erros, [], 'sem erro no console (revisão)');
    await p.context().close();

    /* os modelos novos: abrem e desenham */
    const m = await abrir(browser, 'modelos');
    await pronta(m.page, '.cr-card');
    for (const id of ['mascaras', 'sequencia_stories', 'pergunta', 'contagem', 'destaque', 'mito_verdade', 'a_ou_b', 'linha_tempo', 'termo', 'checklist',
      'problema_solucao', 'grafico', 'ficha_projeto', 'equipe_projeto', 'citacao_artigo', 'agenda_semana', 'resultado', 'kit_reels'])
      if (!await m.page.locator(`.cr-card[href="#/criar/${id}"]`).count()) throw new Error('falta o modelo ' + id);
    t.ok(true, 'os 18 modelos novos estão na galeria');
    await m.page.waitForFunction(() => document.querySelectorAll('.cr-card-prev canvas').length >= document.querySelectorAll('.cr-card-prev').length, null, { timeout: 30000 });
    t.ok(true, 'e cada um desenha a sua prévia');
    /* as máscaras, em todos os arranjos e no banner */
    await ir(m.page, '#/criar/mascaras'); await pronta(m.page, '#cr-cv');
    const tamanhos = await m.page.evaluate(() => {
      const out = [];
      for (const [t, k] of [['feed', 'baixo'], ['feed', 'cima'], ['feed', 'moldura'], ['feed', 'cartao'], ['quadrado', 'lado'], ['stories', 'baixo'], ['banner', 'lado']]){
        const peca = JSON.parse(JSON.stringify(criador.peca)); peca.tamanho = t; peca.laminas[0].campos.mascara = k;
        const cv = document.createElement('canvas'); crPinta(cv, peca, 0, .25, {}); out.push(cv.width + 'x' + cv.height);
      }
      return out;
    });
    t.igual(tamanhos.at(-1), '396x99', 'o banner do LinkedIn sai em 1584 × 396');

    /* a edição direta no slide */
    await ir(m.page, '#/criar/a_ou_b'); await pronta(m.page, '#cr-cv');
    const area = await m.page.evaluate(() => { const a = criador.areas.find(x => x.chave === 'titulo'); const cv = document.querySelector('#cr-cv');
      const r = cv.getBoundingClientRect(), f = r.width / cv.width; return { x: r.left + (a.x + (a.x2 - a.x) / 2) * f, y: r.top + (a.y + (a.y2 - a.y) / 2) * f }; });
    await m.page.mouse.click(area.x, area.y);   /* a prévia do criador fica no alto: está na tela */
    await m.page.locator('#cr-ed-slide').waitFor();
    t.igual(await m.page.locator('#cr-ed-slide').inputValue(), 'TC ou ressonância?', 'clicar no título da prévia abre o editor ali, com o texto');
    await m.page.locator('#cr-ed-slide').fill('Raio X ou ultrassom?');
    t.ok(await m.page.evaluate(() => crLamina().campos.titulo === 'Raio X ou ultrassom?' && document.querySelector('#crc-titulo').value === 'Raio X ou ultrassom?'),
      'o que se digita vai para o campo e para o painel');
    await m.page.keyboard.press('Escape');
    t.igual(await m.page.locator('#cr-ed-slide').count(), 0, 'Esc fecha o editor');
    const lado = await m.page.evaluate(() => { const a = criador.areas.find(x => x.chave === 'b_txt'); return !!a; });
    t.ok(lado, 'os campos de cada lado também têm a sua área');
    t.igual(m.erros, [], 'sem erro no console (modelos)');
    await m.page.context().close();
  } finally { await browser.close(); }
  return t.fim();
}
