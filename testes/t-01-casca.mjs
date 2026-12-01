/* A casca do Studio: login com a conta da equipe, quem entra e quem não
   entra, o menu, as rotas sem /studio, o legado carregando sob demanda,
   a busca e as notas de versão. */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';

export default async function(){
  const t = teste('casca');
  const browser = await navegador();
  try {
    /* sem sessão: o login, com a conta do SOMA */
    {
      const { page, erros } = await abrir(browser, 'quadro', { semSessao: true });
      await page.locator('#v-login:not([hidden])').waitFor();
      t.ok(await page.locator('#lg-login h1').textContent() === 'Studio', 'o login diz Studio');
      t.ok((await page.locator('#lg-login .hint').textContent()).includes('mesma do SOMA'), 'o login diz que a conta é a do SOMA');
      await page.fill('#l-email', 'ana@neurodynamics.dev'); await page.fill('#l-senha', 'errada');
      await page.click('#l-btn');
      await page.locator('#l-erro').filter({ hasText: 'incorretos' }).waitFor();
      t.ok(true, 'senha errada avisa');
      await page.fill('#l-senha', 'certa');
      await page.click('#l-btn');
      await pronta(page, '#st-kanban');
      t.ok(await page.locator('#hd').isVisible(), 'depois do login, o menu aparece');
      t.igual(erros, [], 'sem erro no console');
      await page.context().close();
    }

    /* a Ana (admin) no quadro: as cinco colunas, o menu marcando Quadro */
    {
      const { page, erros } = await abrir(browser, 'quadro');
      await pronta(page, '#st-kanban');
      const colunas = await page.locator('#st-kanban .st-col').count();
      t.igual(colunas, 5, 'o quadro tem as cinco colunas');
      t.ok(await page.locator('#st-kanban').getByText('Aniversário da Carla').isVisible(), 'as publicações do banco aparecem');
      t.igual(await page.locator('#lt-nav .lt-sec[data-r="quadro"] .lt-item').getAttribute('aria-current'), 'page', 'o menu marca o Quadro');
      const hrefs = await page.locator('#main a[href^="#/"]').evaluateAll(as => as.map(a => a.getAttribute('href')));
      t.ok(hrefs.length > 0 && hrefs.every(h => !h.startsWith('#/studio')), 'nenhum link do quadro leva a #/studio');
      const clique = await page.locator('.st-card[data-id="p2"]').getAttribute('onclick');
      t.ok(clique.includes("'#/POST-2'"), 'o cartão leva a #/POST-2');

      /* a publicação: o código, o plano, a aprovação */
      await page.goto(page.url().replace(/#.*$/, '#/POST-3'));
      await pronta(page, '.cab-cod');
      t.igual(await page.locator('.cab-cod').first().textContent(), 'POST-3', 'a publicação abre pelo código');
      t.igual(await page.locator('#lt-nav .lt-sec[data-r="quadro"] .lt-item').getAttribute('aria-current'), 'page', 'a publicação acende o Quadro');
      t.igual(await page.locator('.cab-voltar').getAttribute('href'), '#/quadro', 'voltar leva ao quadro');

      /* o criador, carregado sob demanda */
      await page.goto(page.url().replace(/#.*$/, '#/criar/livre'));
      await pronta(page, '#cr-cv');
      t.ok(await page.evaluate(() => typeof crPinta === 'function'), 'o criador carregou');
      t.ok(await page.evaluate(() => document.querySelector('script[src*="mod-criador-"]') !== null), 'o criador veio com o hash no nome');

      /* as configurações, sem a imprensa do site */
      await page.goto(page.url().replace(/#.*$/, '#/config/acesso'));
      await pronta(page, '#st-cfg');
      const abas = await page.locator('#main .abas a').allTextContents();
      t.ok(!abas.some(a => /imprensa/i.test(a)), 'a imprensa saiu das configurações');
      t.ok(abas.some(a => /recursos/i.test(a)), 'os recursos de imagem continuam');

      /* o banco de imagens */
      await page.goto(page.url().replace(/#.*$/, '#/banco'));
      await page.locator('.bc-mosaico, .bc-tela .vazio').first().waitFor({ timeout: 10000 });
      t.ok(true, 'o banco de imagens abre na galeria (1.3.0)');
      await page.goto(page.url().replace(/#.*$/, '#/banco/avaliar'));
      await page.locator('.ft-av, .ft-cartao, .ft-vazio, .ft-fila').first().waitFor({ timeout: 10000 });
      t.ok(await page.evaluate(() => typeof fotoBancoImagens === 'function'), 'e a avaliação, a de sempre, em #/banco/avaliar');

      /* a busca */
      await page.keyboard.press('/');
      await page.locator('#paleta:not([hidden])').waitFor();
      await page.keyboard.type('model');
      t.ok(await page.locator('#pl-res .pl-item').first().textContent().then(x => /Modelos/.test(x)), 'a busca acha a tela de modelos');
      await page.keyboard.press('Escape');

      /* as notas de versão */
      await page.goto(page.url().replace(/#.*$/, '#/versoes'));
      await pronta(page, '.sv-nota');
      t.ok((await page.locator('.sv-nota').first().textContent()).includes('1.'), 'as notas de versão aparecem');
      t.igual(erros, [], 'sem erro no console');
      await page.context().close();
    }

    /* o Bruno só entra: não vê o botão de aprovar */
    {
      const { page } = await abrir(browser, 'POST-3', { conta: 'bruno' });
      await pronta(page, '.cab-cod');
      t.igual(await page.locator('button', { hasText: /^\s*Aprovar\s*$/ }).count(), 0, 'quem só entra não aprova');
      t.ok((await page.locator('#u-papel').textContent()) === 'Comunicação', 'o menu diz o papel');
      await page.context().close();
    }

    /* o Diego está fora dos grupos do Studio */
    {
      const { page } = await abrir(browser, 'quadro', { conta: 'diego' });
      await page.locator('#v-aviso:not([hidden])').waitFor();
      t.ok((await page.locator('#v-aviso h1').textContent()).includes('comunicação'), 'fora dos grupos, a tela explica');
      t.ok(await page.locator('#hd').isHidden(), 'e o menu não aparece');
      await page.context().close();
    }

    /* conta encerrada */
    {
      const { page } = await abrir(browser, 'quadro', { encerrada: true });
      await page.locator('#v-aviso:not([hidden])').waitFor();
      t.igual(await page.locator('#v-aviso h1').textContent(), 'Acesso encerrado', 'conta encerrada não entra');
      await page.context().close();
    }

    /* no celular: a gaveta */
    {
      const { page } = await abrir(browser, 'quadro', {}, { viewport: { width: 390, height: 844 } });
      await pronta(page, '#st-kanban');
      t.ok(await page.locator('#topo-m').isVisible(), 'no celular, a barra de topo aparece');
      await page.click('#burger');
      t.ok(await page.evaluate(() => document.body.classList.contains('menu-open')), 'o botão abre a gaveta');
      const largura = await page.evaluate(() => document.documentElement.scrollWidth);
      t.ok(largura <= 390, 'sem rolagem horizontal no celular (' + largura + ')');
      await page.context().close();
    }
  } finally { await browser.close(); }
  return t.fim();
}
