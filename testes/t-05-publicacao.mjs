/* 1.2.0: a publicação automática, só do que foi aprovado. O painel do
   Instagram na página da publicação (agendada, as checagens, publicar
   agora, não publicou, manual), o publicar sozinho, o vídeo do Reels, o
   JPEG de publicação que o criador e Subir artes prontas geram ao lado
   do PNG, e a chave geral e o ensaio nas integrações. */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';

export default async function(){
  const t = teste('publicação');
  const browser = await navegador();
  const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(600); };
  try {
    const { page: p, erros } = await abrir(browser, 'POST-4');
    await pronta(p, '#ig-pub h3');
    /* POST-4: aprovada, stories, com o Instagram; a arte é PNG sem o JPEG de publicação */
    t.ok((await p.locator('#ig-pub').textContent()).includes('Agendada'), 'aprovada e com o Instagram: agendada');
    t.ok((await p.locator('#ig-pub .aviso-box.warn').textContent()).includes('só aceita JPEG'), 'a checagem: PNG sem o JPEG de publicação');
    t.igual(await p.locator('#ig-pub button:has-text("Publicar agora")').count(), 0, 'com a checagem pendente, não oferece publicar agora');
    /* com o JPEG, pode publicar agora */
    await p.evaluate(() => { const x = window.__stubDados.studio_publicacoes.find(y => y.id === 'p4'); x.imagens[0].publicar = 'p4/arte-c-01.pub.jpg'; });
    await ir(p, '#/quadro'); await ir(p, '#/POST-4'); await pronta(p, '#ig-pub h3');
    t.igual(await p.locator('#ig-pub .aviso-box.warn').count(), 0, 'com o JPEG, as checagens passam');
    await p.click('#ig-pub button:has-text("Publicar agora")');
    await p.locator('#modal.open').waitFor();
    t.ok((await p.locator('#modal').textContent()).includes('não apaga'), 'publicar agora pergunta antes, e diz que não tem volta');
    await p.click('#modal button.solid');
    await p.locator('.toast', { hasText: 'Publicada no Instagram' }).waitFor();
    const inv = await p.evaluate(() => window.__invocacoes.filter(x => x.corpo?.acao === 'publicar').map(x => x.corpo.publicacao_id));
    t.igual(inv, ['p4'], 'chama a Edge Function para esta publicação');
    t.ok(await p.evaluate(() => (window.__rpcs || []).some(x => x.nome === 'studio_pub_tentar_de_novo')), 'depois de pôr a vez no banco');
    await pronta(p, '#ig-pub h3');
    t.ok((await p.locator('#ig-pub').textContent()).includes('Publicada'), 'a página mostra publicada');
    t.ok(await p.locator('#ig-pub a[href="https://www.instagram.com/p/NOVO/"]').count() === 1, 'com o link do post');

    /* publicar sozinho: desligar numa que está em produção */
    await ir(p, '#/POST-2'); await pronta(p, '#ig-pub h3');
    t.ok((await p.locator('#ig-pub').textContent()).includes('Quando for aprovada, sai sozinha'), 'em produção: sai quando for aprovada');
    await p.uncheck('#ig-pub input[type=checkbox]');
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_publicacao_auto' && x.p?.p_publicar_auto === false));
    await pronta(p, '#ig-pub h3');
    t.ok((await p.locator('#ig-pub').textContent()).includes('Publicação manual'), 'desligado, a publicação é manual');

    /* não publicou */
    await p.evaluate(() => Object.assign(window.__stubDados.studio_publicacoes.find(y => y.id === 'p6'), {
      status: 'pronta', publicacao_estado: 'falhou', publicacao_tentativas: 3, publicacao_erro: 'A Meta recusou o arquivo.', publicar_auto: true,
      imagens: [{ caminho: 'p6/arte-01.jpg', largura: 1440, altura: 1800, tipo: 'image/jpeg' }] }));
    await ir(p, '#/POST-6'); await pronta(p, '#ig-pub h3');
    t.ok((await p.locator('#ig-pub .aviso-box.err').textContent()).includes('A Meta recusou o arquivo'), 'não publicou: o motivo');
    t.igual(await p.locator('#ig-pub button:has-text("Tentar de novo agora")').count(), 1, 'e tentar de novo');

    /* o Reels: o vídeo final */
    await ir(p, '#/POST-1'); await pronta(p, '#ig-pub h3');
    t.ok((await p.locator('#ig-pub').textContent()).includes('O vídeo do Reels'), 'o Reels pede o vídeo');
    await p.setInputFiles('#ig-pub input[type=file]', { name: 'reels.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(2048, 1) });
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_publicacao_auto' && x.p?.p_video));
    const up = await p.evaluate(() => window.__uploads.find(u => /video-/.test(u.caminho)));
    t.ok(up && up.bucket === 'studio' && /^p1\/video-[a-z0-9]+\.mp4$/.test(up.caminho), 'o vídeo sobe para a pasta da publicação');
    await pronta(p, '#ig-pub h3');
    t.ok((await p.locator('#ig-pub').textContent()).includes('Trocar o vídeo'), 'e aparece na página');

    /* o criador: a peça sem foto sai em PNG, e o JPEG de publicação vai junto */
    await ir(p, '#/criar/livre'); await pronta(p, '#cr-cv');
    await p.evaluate(() => { criador.titulo = 'Peça sem foto'; });
    await p.evaluate(() => crModalSalvar());
    await p.locator('#modal.open').waitFor();
    const titulo = p.locator('#modal #sp-titulo'); if (await titulo.count()) await titulo.fill('Peça sem foto');
    await p.locator('#modal button.solid').first().click();
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_publicacao_salvar' && x.p?.imagens?.length), null, { timeout: 20000 });
    const ims = await p.evaluate(() => window.__rpcs.filter(x => x.nome === 'studio_publicacao_salvar' && x.p?.imagens).pop().p.imagens);
    t.ok(/\.png$/.test(ims[0].caminho) && /\.pub\.jpg$/.test(ims[0].publicar), 'o PNG ganha o JPEG de publicação');
    const jpg = await p.evaluate(c => window.__uploads.find(u => u.caminho === c), ims[0].publicar);
    t.ok(jpg && jpg.tipo === 'image/jpeg', 'e o JPEG sobe como image/jpeg');

    /* a chave geral e o ensaio */
    await ir(p, '#/config/integracoes'); await pronta(p, '#int-auto');
    await p.check('#int-ensaio');
    await p.waitForFunction(() => (window.__escritas || []).some(e => e.tabela === 'studio_config' && e.dados?.publicacao_ensaio === true));
    await p.uncheck('#int-auto');
    await p.waitForFunction(() => (window.__escritas || []).some(e => e.tabela === 'studio_config' && e.dados?.publicacao_auto === false));
    t.ok(true, 'o ensaio e a chave geral gravam em studio_config');
    await ir(p, '#/POST-2'); await pronta(p, '#ig-pub h3');
    await p.check('#ig-pub input[type=checkbox]');
    await pronta(p, '#ig-pub h3');
    t.ok((await p.locator('#ig-pub').textContent()).includes('desligada em Configurações'), 'com a chave desligada, a página avisa');
    t.igual(erros, [], 'sem erro no console (admin)');
    await p.context().close();

    /* quem só entra */
    const b = await abrir(browser, 'POST-4', { conta: 'bruno' });
    await b.page.evaluate(() => { const x = window.__stubDados.studio_publicacoes.find(y => y.id === 'p4'); x.imagens[0].publicar = 'p4/a.pub.jpg'; });
    await ir(b.page, '#/quadro'); await ir(b.page, '#/POST-4'); await pronta(b.page, '#ig-pub h3');
    t.igual(await b.page.locator('#ig-pub button:has-text("Publicar agora")').count(), 0, 'quem só entra não publica agora');
    await ir(b.page, '#/config/integracoes'); await pronta(b.page, '#int-auto');
    t.ok(await b.page.locator('#int-auto').isDisabled(), 'nem mexe na chave geral');
    await b.page.context().close();
  } finally { await browser.close(); }
  return t.fim();
}
