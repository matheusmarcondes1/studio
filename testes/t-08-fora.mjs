/* 1.5.0: editar fora. O SVG de cada lâmina (o texto como texto) e o
   pacote para editar, no criador; o Figma (conectar nas Integrações,
   ligar o frame, Puxar do Figma) e a volta do Canva (arrastar as artes
   prontas para a página da publicação). */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';
import JSZip from 'jszip';

export default async function(){
  const t = teste('editar fora');
  const browser = await navegador();
  const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(600); };
  const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
  const baixado = async (p, acao) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), acao()]); return { nome: d.suggestedFilename(), caminho: await d.path() }; };
  try {
    /* o SVG e o pacote */
    const { page: p, erros } = await abrir(browser, 'criar/projeto', {}, { ctx: { acceptDownloads: true } });
    await pronta(p, '#cr-cv'); await p.waitForTimeout(800);
    const svg = await p.evaluate(() => crSvgDaLamina(criador.peca, 0));
    t.ok(svg.startsWith('<?xml') && /<svg [^>]*width="1080" height="1350"/.test(svg), 'o SVG da lâmina, no tamanho da arte');
    t.ok(/<text [^>]*font-family="Archivo, sans-serif"[^>]*>Órion: instrumentação sem concessões<\/text>/.test(svg.replace(/\n/g, ' ')) || /<text[^>]*>Órion:/.test(svg),
      'com o título como texto, na fonte da marca');
    t.ok(/<rect [^>]*fill="#/.test(svg) && !/NaN/.test(svg), 'e as formas em vetor, sem número inválido');
    const valido = await p.evaluate(s => !new DOMParser().parseFromString(s, 'image/svg+xml').querySelector('parsererror'), svg);
    t.ok(valido, 'um SVG que o navegador (e o Figma) abre');
    await p.evaluate(() => crModalBaixar());
    await p.locator('#modal button:has-text("Pacote para editar")').waitFor();
    const zipSvg = await baixado(p, () => p.click('#modal button:has-text("SVG")'));
    t.ok(/-svg\.zip$/.test(zipSvg.nome), 'o carrossel: os SVGs num ZIP');
    const z1 = await JSZip.loadAsync((await import('node:fs')).readFileSync(zipSvg.caminho));
    t.igual(Object.keys(z1.files).filter(f => f.endsWith('.svg')).length, 6, 'um SVG por lâmina (6)');
    await p.evaluate(() => crModalBaixar()); await p.locator('#modal button:has-text("Pacote para editar")').waitFor();
    const pac = await baixado(p, () => p.click('#modal button:has-text("Pacote para editar")'));
    const z = await JSZip.loadAsync((await import('node:fs')).readFileSync(pac.caminho));
    const nomes = Object.keys(z.files);
    t.ok(/-para-editar\.zip$/.test(pac.nome), 'o pacote para editar');
    t.ok(nomes.filter(n => /^svg\/.*\.svg$/.test(n)).length === 6 && nomes.filter(n => /^png\/.*\.png$/.test(n)).length === 6 && nomes.some(n => /^pdf\/.*\.pdf$/.test(n)),
      'com os SVGs, os PNGs e o PDF');
    t.ok(nomes.some(n => /^logos\/logo-imagotipo-white\.svg$/.test(n)), 'as logos do manual');
    const leia = await z.file('LEIAME.md').async('string');
    t.ok(/## As cores desta peça/.test(leia) && /Archivo/.test(leia) && /Puxar do Figma/.test(leia) && /Trocar as artes/.test(leia), 'o LEIAME: as cores, as fontes e o caminho de volta');
    t.ok((await z.file('legenda.txt').async('string')).length > 10, 'e a legenda');
    t.igual(erros, [], 'sem erro no console (criador)');
    await p.context().close();

    /* o Figma, nas Integrações */
    const a = await abrir(browser, 'config/integracoes');
    await pronta(a.page, '#int-figma h3');
    t.ok((await a.page.locator('#int-figma').textContent()).includes('Conectar o Figma'), 'sem o Figma, o admin conecta');
    await a.page.fill('#fo-token', 'figd_um-token-pessoal-de-teste-0123');
    await a.page.click('#int-figma button:has-text("Conectar")');
    await a.page.locator('#int-figma h3:has-text("Figma conectado")').waitFor();
    t.ok((await a.page.locator('#int-figma').textContent()).includes('neurodynamics'), 'conectado, com a conta');
    t.ok(await a.page.evaluate(() => window.__invocacoes.some(x => x.corpo?.acao === 'figma_conectar' && x.corpo.token.startsWith('figd_'))), 'o token vai para a Edge Function (o Vault)');

    /* ligar o frame e puxar */
    await ir(a.page, '#/POST-4'); await pronta(a.page, '#fo-painel h3');
    await a.page.fill('#fo-figma', 'https://www.figma.com/design/AbCdEfGhIjKlMn/Studio');
    await a.page.click('#fo-painel button:has-text("Ligar")');
    await a.page.locator('.toast', { hasText: 'não é o link de um frame' }).waitFor();
    t.ok(true, 'um link sem o frame (node-id) não serve');
    await a.page.fill('#fo-figma', 'https://www.figma.com/design/AbCdEfGhIjKlMn/Studio?node-id=9-9&t=x');
    await a.page.click('#fo-painel button:has-text("Ligar")');
    await a.page.waitForFunction(() => (window.__rpcs || []).some(x => x.nome === 'studio_figma_vincular'));
    await pronta(a.page, '#fo-painel button:has-text("Puxar do Figma")');
    t.ok(await a.page.locator('#fo-painel a:has-text("Abrir o frame no Figma")').count() === 1, 'ligado: abrir no Figma e puxar');
    await a.page.click('#fo-painel button:has-text("Puxar do Figma")');
    await a.page.locator('#modal button.solid:has-text("Puxar")').click();
    await a.page.locator('.toast', { hasText: 'Do Figma: 2 lâminas' }).waitFor();
    t.ok(await a.page.evaluate(() => window.__invocacoes.some(x => x.corpo?.acao === 'figma_puxar' && x.corpo.publicacao_id === 'p4')), 'puxar chama a Edge Function para esta publicação');
    await pronta(a.page, '#rv-painel .rv-versoes');
    t.ok((await a.page.locator('.st-passos li.agora').textContent()).toLowerCase().includes('aprova'), 'a POST-4 estava aprovada: a arte do Figma volta para aprovação');
    t.ok(await a.page.locator('#rv-painel .rv-v:not(.atual)').count() >= 1, 'e a arte de antes fica nas versões');

    /* a volta do Canva: arrastar as artes prontas */
    await ir(a.page, '#/POST-2'); await pronta(a.page, '#fo-solta');
    await a.page.setInputFiles('#fo-solta input[type=file]', [{ name: 'canva-1.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') }]);
    await a.page.locator('#modal #sa-lista img[alt*="canva-1.png"]').waitFor({ timeout: 5000 });
    t.ok(true, 'arrastar para a página abre Trocar as artes, com o arquivo');
    t.igual(a.erros, [], 'sem erro no console (Figma e Canva)');
    await a.page.context().close();

    /* quem só entra não conecta o Figma */
    const b = await abrir(browser, 'config/integracoes', { conta: 'bruno' });
    await pronta(b.page, '#int-figma h3');
    t.ok((await b.page.locator('#int-figma').textContent()).includes('Quem conecta o Figma da equipe é o admin'), 'quem só entra não conecta o Figma');
    await b.page.context().close();
  } finally { await browser.close(); }
  return t.fim();
}
