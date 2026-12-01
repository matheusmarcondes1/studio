/* 1.6.0: o kit para montar vídeos. Na POST-1 (Reels, sem arte): o
   roteiro, as barras de nome, os vídeos e a trilha do banco, salvar e
   baixar o ZIP (a capa, as cartelas, as barras transparentes, o
   encerramento, o sting, os itens do banco, a legenda .srt, o roteiro,
   os créditos e o LEIAME). */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';

const MP4 = Buffer.from('000000186674797069736f6d0000020069736f6d69736f32', 'hex');
export default async function(){
  const t = teste('kit de vídeo');
  const browser = await navegador();
  const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
  try {
    const rotas = async page => {
      await page.route('https://brand.neurodynamics.dev/assets/sting/**', r => r.fulfill({ contentType: 'video/mp4', body: MP4, headers: { 'Access-Control-Allow-Origin': '*' } }));
      await page.route('https://cdn.pixabay.com/**', r => r.fulfill({ contentType: 'video/mp4', body: MP4, headers: { 'Access-Control-Allow-Origin': '*' } }));
      await page.route('https://exemplo.org/**', r => r.abort());
    };
    const { page: p, erros } = await abrir(browser, 'POST-1', { banco13: true }, { rotas, ctx: { acceptDownloads: true } });
    await pronta(p, '#kt-painel h3');
    t.ok((await p.locator('#kt-or').inputValue()) === '9x16', 'Reels: 9:16');
    t.igual(await p.locator('#kt-painel').count(), 1, 'a publicação de Reels tem o kit');
    await p.fill('#kt-rot', 'A bancada — Aqui é onde tudo começa.\nO teste — Antes de ir para a pista, medimos tudo.');
    await p.fill('#kt-pes', 'Ana Figueiredo — Gerente de projeto\nBruno Tavares — Pesquisador');
    await p.click('#kt-painel button:has-text("Escolher no banco")');
    await p.locator('.kt-lista').waitFor();
    t.igual(await p.locator('.kt-lista li').count(), 2, 'o banco oferece só os vídeos e as trilhas aprovados');
    await p.locator('.kt-lista input').nth(0).check(); await p.locator('.kt-lista input').nth(1).check();
    await p.click('#modal button:has-text("Usar no kit")');
    await p.locator('#kt-painel .chip').nth(1).waitFor();
    t.ok((await p.locator('#kt-rot').inputValue()).includes('A bancada'), 'escolher no banco não perde o roteiro');
    await p.click('#kt-painel button:has-text("Salvar o kit")');
    await p.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_kit_salvar'));
    const sv = (await rpcs(p, 'studio_kit_salvar'))[0];
    t.ok(sv.p_id === 'p1' && sv.p_kit.orientacao === '9x16' && sv.p_kit.banco.length === 2 && /Gerente/.test(sv.p_kit.pessoas), 'salvar o kit: o roteiro, as pessoas e os itens');

    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#kt-baixar')]);
    t.igual(d.suggestedFilename(), 'post-1-kit-video.zip', 'baixar o kit: um ZIP');
    const z = await JSZip.loadAsync(readFileSync(await d.path()));
    const nomes = Object.keys(z.files).filter(n => !n.endsWith('/'));
    t.ok(nomes.includes('capa.png') && nomes.includes('encerramento.png'), 'a capa (nova, sem arte) e o encerramento');
    t.igual(nomes.filter(n => n.startsWith('cartelas/')).sort(), ['cartelas/take-01-a-bancada.png', 'cartelas/take-02-o-teste.png'], 'uma cartela por take');
    t.igual(nomes.filter(n => n.startsWith('barras/')).length, 2, 'uma barra de nome por pessoa');
    const png = await z.file('barras/nome-01-ana-figueiredo.png').async('uint8array');
    t.ok(png[25] === 6, 'a barra de nome em PNG com transparência (RGBA)');
    const dim = b => [(b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]];
    t.igual(dim(await z.file('cartelas/take-01-a-bancada.png').async('uint8array')), [1080, 1920], 'as cartelas em 1080 × 1920');
    t.ok(nomes.includes('sting/NeuroDynamics-sting-escuro-9x16-4K.mp4'), 'o sting escuro, 9:16, do manual');
    t.ok(nomes.some(n => /^banco\/01-ondas-de-eeg-num-monitor\.mp4$/.test(n)), 'o vídeo do banco');
    const srt = await z.file('legenda.srt').async('string');
    t.ok(/^1\n00:00:00,000 --> 00:00:02,000\nAqui é onde tudo começa\.\n\n2\n00:00:02,300 --> /.test(srt), 'a legenda .srt, com os tempos');
    t.ok((await z.file('roteiro.md').async('string')).includes('## Take 2: O teste'), 'o roteiro');
    const cred = await z.file('creditos.txt').async('string');
    t.ok(/Ondas de EEG num monitor: Ana Lab; Licença de conteúdo do Pixabay/.test(cred) && /Trilha calma, piano: Lia Sons; CC BY 4\.0/.test(cred), 'os créditos e as licenças');
    const leia = await z.file('LEIAME.md').async('string');
    t.ok(/Áreas seguras/.test(leia) && /Trilha calma, piano: baixe em https:\/\/exemplo\.org\/trilha\.mp3/.test(leia), 'o LEIAME: a ordem, as áreas seguras e o que não veio');
    t.ok((await p.locator('#kt-prog').textContent()).includes('ficou de fora'), 'e a tela avisa o que ficou de fora');
    t.igual(erros, [], 'sem erro no console (kit)');
    await p.context().close();

    /* uma publicação de imagem não tem o kit */
    const i = await abrir(browser, 'POST-2');
    await pronta(i.page, '#fo-painel h3');
    t.igual(await i.page.locator('#kt-painel').count(), 0, 'uma publicação de imagem não tem o kit');
    await i.page.context().close();
  } finally { await browser.close(); }
  return t.fim();
}
