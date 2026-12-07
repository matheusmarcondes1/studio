/* 1.3.0: o banco de imagens maior e mais visual. A galeria em mosaico
   (os tipos, os filtros, a busca, as coleções e as favoritas, o "usada
   em" com o aviso de repetição), o detalhe, as fotos da equipe (o envio
   com o consentimento, o link assinado, levar para fora), a busca nos
   bancos (Iconify e os vídeos do Pexels), a avaliação em #/banco/avaliar
   com os tipos novos, o seletor do criador (só imagens, com o id e o
   caminho guardados na peça) e quem só entra. */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';

const PNG2x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mNk+M9Qz8DAwMAAAA0AAf9V8ZxzAAAAAElFTkSuQmCC', 'base64');
const SVG_ICONE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="#000"/></svg>';

export default async function(){
  const t = teste('banco de imagens');
  const browser = await navegador();
  const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(500); };
  const itens = p => p.locator('.bc-mosaico .bc-item').count();
  const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
  const escritas = (p, tabela) => p.evaluate(n => (window.__escritas || []).filter(x => x.tabela === n), tabela);
  const rotas = async page => {
    await page.route('https://api.iconify.design/search**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ icons: ['tabler:brain', 'lucide:brain'], total: 2 }) }));
    await page.route('https://api.iconify.design/*/*.svg', r => r.fulfill({ contentType: 'image/svg+xml', body: SVG_ICONE }));
    await page.route('https://api.pexels.com/videos/search**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ videos: [
      { id: 77, url: 'https://www.pexels.com/video/eeg-no-laboratorio-77/', image: 'https://images.pexels.com/videos/77/p.jpg', duration: 12, width: 3840, height: 2160, user: { name: 'Lu' },
        video_files: [{ link: 'https://videos.pexels.com/video-files/77/4k.mp4', file_type: 'video/mp4', width: 3840, height: 2160 },
          { link: 'https://videos.pexels.com/video-files/77/hd.mp4', file_type: 'video/mp4', width: 1920, height: 1080 },
          { link: 'https://videos.pexels.com/video-files/77/sd.mp4', file_type: 'video/mp4', width: 640, height: 360 }] }] }) }));
    await page.route('https://images.pexels.com/**', r => r.fulfill({ contentType: 'image/png', body: PNG2x1 }));
  };
  try {
    const { page: p, erros } = await abrir(browser, 'banco', { banco13: true }, { rotas });
    await pronta(p, '.bc-mosaico');

    /* a galeria: só o aprovado, de todos os tipos */
    t.igual(await itens(p), 9, 'o mosaico mostra as 9 aprovadas (3 fotos de antes e 6 dos tipos novos), sem a fila');
    t.ok((await p.locator('.cab').textContent()).includes('Avaliar') && (await p.locator('.cab a:has-text("Avaliar") .n').textContent()) === '6',
      'o cabeçalho leva à avaliação, com o número da fila');
    t.ok(await p.evaluate(() => document.querySelector('#lt-nav .lt-sec[data-r="banco"] .lt-filho[data-sub="galeria"]')?.getAttribute('aria-current') === 'page'),
      'o menu marca Banco de imagens › Galeria');
    const tipos = await p.locator('.bc-tipos button').allTextContents();
    t.ok(/Vídeos\s*1/.test(tipos.join('|')) && /Ícones\s*1/.test(tipos.join('|')) && /Áudios\s*1/.test(tipos.join('|')), 'as abas por tipo, com a contagem');
    await p.click('.bc-tipos button:has-text("Vídeos")');
    t.igual(await itens(p), 1, 'só os vídeos');
    t.ok((await p.locator('.bc-item .bc-selo').first().textContent()).includes('0:14'), 'com a duração');
    await p.click('.bc-tipos button:has-text("Tudo")');
    await p.click('.bc-fams button[aria-label="Íris"]');
    t.igual(await p.locator('.bc-item .bc-abre').getAttribute('aria-label'), 'Cérebro em 3D', 'a família de cor (a paleta da aprovação)');
    await p.click('.bc-fams button:has-text("Limpar filtros")');
    await p.selectOption('#bc-orient', 'paisagem');
    t.igual(await itens(p), 2, 'a orientação: paisagem');
    await p.selectOption('#bc-orient', '');
    await p.selectOption('#bc-origem', 'propria');
    t.igual(await itens(p), 2, 'a origem: as da equipe');
    t.ok((await p.locator('.bc-item img').first().getAttribute('src')).startsWith('data:image/svg'), 'a imagem das da equipe vem pelo link assinado do bucket privado');
    await p.selectOption('#bc-origem', '');
    await p.fill('#bc-q', 'eeg'); await p.waitForTimeout(400);
    t.igual(await itens(p), 1, 'a busca acha pela tag, sem diferenciar maiúscula');
    await p.fill('#bc-q', ''); await p.waitForTimeout(400);
    await p.selectOption('#bc-col', 'col1');
    t.igual(await itens(p), 2, 'a coleção Cybathlon 2026');
    t.ok((await p.locator('.bc-col-cab').textContent()).includes('Zurique'), 'com o nome e a descrição');
    await p.selectOption('#bc-col', '');

    /* o aviso de repetição: a POST-5 usou a foto há 3 dias */
    const usada = p.locator('.bc-item', { has: p.locator('[aria-label="Monitor com sinais vitais em verde"]') });
    t.ok((await usada.locator('.bc-recente').textContent()).includes('usada há 3 d'), 'a foto usada há pouco traz o aviso no mosaico');
    await usada.locator('.bc-abre').click();
    await p.locator('#bc-det').waitFor();
    t.ok((await p.locator('#bc-det .aviso-box.warn').textContent()).includes('há 3 dias'), 'e no detalhe');
    t.igual(await p.locator('#bc-det .bc-usos a').getAttribute('href'), '#/POST-5', 'Usada em: o link da publicação');

    /* favoritas e coleções, no detalhe */
    await p.click('#bc-det button:has-text("Pôr nas favoritas")');
    const fav = await escritas(p, 'foto_favoritas');
    t.ok(fav.length === 1 && fav[0].op === 'insert' && fav[0].dados.registro === 4, 'pôr nas favoritas grava a de quem está logado');
    await p.locator('#bc-det button:has-text("Favorita")').waitFor();
    await p.check('#bc-det .bc-det-cols input[type=checkbox]');
    await p.waitForFunction(() => (window.__escritas || []).some(e => e.tabela === 'foto_colecao_itens' && e.op === 'insert'));
    await p.fill('#bc-col-nova', 'LABBIO'); await p.click('#bc-det button:has-text("Criar")');
    await p.waitForFunction(() => (window.__escritas || []).some(e => e.tabela === 'foto_colecoes' && e.op === 'insert'));
    const cols = await escritas(p, 'foto_colecoes');
    t.ok(cols[0].dados.nome === 'LABBIO' && cols[0].dados.criado_por === 4, 'criar uma coleção nova, no nome de quem cria');
    await p.locator('#bc-det .bc-det-cols label:has-text("LABBIO") input:checked').waitFor();
    t.ok(true, 'e a foto já entra nela');
    await p.click('#modal .bc-det-acoes button:has-text("Favorita")');   /* tira das favoritas */
    await p.locator('#bc-det button:has-text("Pôr nas favoritas")').waitFor();
    await p.keyboard.press('Escape');
    await p.locator('#modal.open').waitFor({ state: 'detached' }).catch(() => {});
    await p.waitForFunction(() => !document.querySelector('#modal.open'));
    await p.click('.bc-item .bc-fav >> nth=0');
    await p.selectOption('#bc-col', 'favoritas');
    t.igual(await itens(p), 1, 'o coração no mosaico, e o filtro Minhas favoritas');
    await p.selectOption('#bc-col', '');

    /* a da equipe: levar para fora; sem consentimento, não sai */
    await p.locator('.bc-abre[aria-label="O Demo Day"]').click(); await p.locator('#bc-det').waitFor();
    t.ok(await p.locator('#bc-det button:has-text("Levar para fora")').isDisabled(), 'sem saber se quem aparece autorizou, não leva para fora');
    t.ok((await p.locator('#bc-det').textContent()).includes('Não sei se autorizou'), 'e o detalhe diz');
    await p.click('#bc-det button:has-text("Editar")');
    await p.check('input[name="bc-e-c"][value="autorizado"]');
    await p.click('#modal button:has-text("Salvar")');
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'foto_consentimento_definir'));
    t.igual((await rpcs(p, 'foto_consentimento_definir'))[0], { p_foto: 'be2', p_consentimento: 'autorizado' }, 'a gestão corrige o consentimento');
    await p.locator('#bc-det').waitFor();
    await p.click('#bc-det button:has-text("Levar para fora")');
    await p.click('#modal-c button.solid, .confirma button.solid, #modal button.solid').catch(() => {});
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'foto_publicar_fora'));
    const up = await p.evaluate(() => window.__uploads.find(u => u.bucket === 'banco-publico'));
    t.ok(up && up.caminho === 'k1/02-demo.jpg', 'a cópia vai para o bucket público');
    const fora = (await rpcs(p, 'foto_publicar_fora'))[0];
    t.ok(fora.p_foto === 'be2' && /\/object\/public\/banco-publico\/k1\/02-demo\.jpg$/.test(fora.p_imagem), 'e o banco recebe o endereço público');
    await p.locator('#bc-det button:has-text("Tirar de fora")').waitFor();
    t.ok(true, 'depois, o detalhe oferece tirar de fora');
    await p.keyboard.press('Escape');

    /* enviar da equipe */
    await p.click('.cab button:has-text("Enviar da equipe")');
    await p.setInputFiles('#modal input[type=file]', [{ name: 'Bancada LABBIO.png', mimeType: 'image/png', buffer: PNG2x1 },
      { name: 'som.mp3', mimeType: 'audio/mpeg', buffer: Buffer.alloc(256, 7) }]);
    t.igual(await p.locator('#bc-envio li').count(), 2, 'os arquivos escolhidos aparecem na lista');
    await p.click('#bc-en-ok');
    await p.locator('.toast', { hasText: 'Diga se aparece alguém' }).waitFor();
    t.ok(!(await p.evaluate(() => (window.__uploads || []).some(u => u.bucket === 'banco'))), 'foto sem o consentimento: nada sobe');
    await p.check('input[name="bc-en-c"][value="sem_pessoas"]');
    await p.fill('#bc-en-tags', 'LABBIO, bancada');
    await p.click('#bc-en-ok');
    await p.locator('.toast', { hasText: 'foram para a avaliação' }).waitFor({ timeout: 15000 });
    const ups = await p.evaluate(() => window.__uploads.filter(u => u.bucket === 'banco'));
    t.ok(ups.length === 2 && /^equipe\/[0-9a-z-]+\/01-bancada-labbio\.png$/.test(ups[0].caminho) && /\/02-som\.mp3$/.test(ups[1].caminho),
      'os arquivos sobem para o bucket privado, na pasta do envio, com o nome limpo');
    const env = (await rpcs(p, 'fotos_enviar'))[0].p_itens;
    t.ok(env[0].tipo === 'foto' && env[0].largura === 2 && env[0].altura === 1 && /^#[0-9A-F]{6}$/.test(env[0].cor) && env[0].consentimento === 'sem_pessoas'
      && env[0].descricao === 'Bancada LABBIO' && env[0].tags.join() === 'LABBIO,bancada', 'a foto leva as medidas, a cor dominante, o consentimento e as tags');
    t.ok(env[1].tipo === 'audio' && env[1].arquivo === ups[1].caminho, 'o áudio vai como áudio');
    t.ok((await p.locator('.cab a:has-text("Avaliar") .n').textContent()) === '8', 'a fila cresce');

    /* buscar nos bancos: o Iconify, sem chave */
    await p.click('.cab button:has-text("Buscar nos bancos")');
    t.ok(await p.locator('#bc-b-fonte option[value="pixabay"]').isDisabled(), 'sem a chave do Pixabay, o banco fica desligado');
    await p.selectOption('#bc-b-fonte', 'iconify');
    await p.fill('#bc-b-q', 'brain'); await p.click('#modal button:has-text("Buscar")');
    await p.locator('#bc-b-res .cr-us-f').first().waitFor();
    t.igual(await p.locator('#bc-b-res .cr-us-f').count(), 2, 'os ícones dos conjuntos de licença aberta');
    await p.click('#bc-b-res .cr-us-f >> nth=1');
    await p.click('#bc-b-ok');
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'fotos_adicionar'));
    const ad = (await rpcs(p, 'fotos_adicionar'))[0].p_fotos[0];
    t.ok(ad.banco === 'iconify' && ad.banco_id === 'lucide:brain' && ad.tipo === 'icone' && ad.licenca === 'ISC (Lucide)'
      && ad.imagem === 'https://api.iconify.design/lucide/brain.svg', 'o ícone vai para a avaliação, com a licença do conjunto');
    /* os vídeos do Pexels, com a chave */
    await p.evaluate(() => { window.state.studioCfg.pexels_chave = 'k'; });
    await p.click('.cab button:has-text("Buscar nos bancos")');
    await p.selectOption('#bc-b-fonte', 'pexels-video');
    await p.fill('#bc-b-q', 'eeg'); await p.click('#modal button:has-text("Buscar")');
    await p.locator('#bc-b-res .cr-us-f').first().waitFor();
    await p.click('#bc-b-res .cr-us-f >> nth=0'); await p.click('#bc-b-ok');
    await p.waitForFunction(() => (window.__rpcs || []).filter(x => x.nome === 'fotos_adicionar').length === 2);
    const vd = (await rpcs(p, 'fotos_adicionar'))[1].p_fotos[0];
    t.ok(vd.tipo === 'video' && vd.banco_id === 'v77' && vd.midia === 'https://videos.pexels.com/video-files/77/hd.mp4' && vd.duracao === 12
      && vd.largura === 1920 && vd.descricao === 'eeg no laboratorio', 'o vídeo do Pexels: o arquivo em Full HD, a duração e as medidas');

    /* a avaliação: #/banco/avaliar, com a da equipe pelo link assinado */
    await ir(p, '#/banco/avaliar'); await pronta(p, '#ft-pilha');
    t.ok(await p.evaluate(() => document.querySelector('#lt-nav .lt-sec[data-r="banco"] .lt-filho[data-sub="avaliar"]')?.getAttribute('aria-current') === 'page'),
      'o menu marca a Avaliação');
    t.ok((await p.locator('#ft-pilha .ft-cartao:not(.atras) img.ft-foto').getAttribute('src')).startsWith('data:image/svg'), 'a da equipe, na avaliação, vem pelo link assinado');
    t.ok(await p.locator('.cab a:has-text("Galeria")').count() === 1, 'e a avaliação volta à galeria');

    /* o seletor do criador: só imagens; a da equipe guarda o caminho */
    await ir(p, '#/criar/livre'); await pronta(p, '#cr-cv');
    await p.evaluate(() => crGaleria('foto'));
    await p.locator('#ft-esc .cr-us-f').first().waitFor();
    t.igual(await p.locator('#ft-esc .cr-us-f').count(), 6, 'a galeria do criador traz só fotos e ilustrações (sem vídeo, ícone, áudio)');
    await p.click('#ft-esc .cr-us-f[title="A bancada do LABBIO"]');
    await p.waitForFunction(() => Object.values(criador.imgs).some(i => i.bancoCaminho));
    const ser = await p.evaluate(() => Object.values(crSerializa().fotos));
    t.ok(ser.length === 1 && ser[0].foto_id === 'be1' && ser[0].banco_caminho === 'equipe/k1/01-labbio.jpg' && ser[0].url === null && / \/ NeuroDynamics$/.test(ser[0].credito),
      'a peça guarda o id e o caminho, não o link assinado (que vence)');
    t.igual(erros, [], 'sem erro no console (admin)');
    await p.context().close();

    /* quem só entra */
    const b = await abrir(browser, 'banco', { banco13: true, conta: 'bruno' });
    await pronta(b.page, '.bc-mosaico');
    t.igual(await b.page.locator('.cab button:has-text("Buscar nos bancos")').count(), 0, 'quem só entra não busca nos bancos');
    t.igual(await b.page.locator('.cab button:has-text("Enviar da equipe")').count(), 1, 'mas envia as fotos da equipe');
    await b.page.locator('.bc-abre[aria-label="A bancada do LABBIO"]').click(); await b.page.locator('#bc-det').waitFor();
    t.igual(await b.page.locator('#bc-det button:is(:has-text("Editar"), :has-text("Levar para fora"), :has-text("Tirar do banco"))').count(), 0,
      'nem edita, nem tira, nem leva para fora');
    t.igual(await b.page.locator('#bc-det button:has-text("Pôr nas favoritas")').count(), 1, 'mas marca as suas favoritas');
    t.igual(b.erros, [], 'sem erro no console (quem só entra)');
    await b.page.context().close();
  } finally { await browser.close(); }
  return t.fim();
}
