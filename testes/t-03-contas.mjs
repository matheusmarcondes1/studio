/* As contas da equipe em cada rede (Configurações › Contas da equipe): o
   usuário, que entra no rodapé das artes, e o link, que o Full mailer do
   SOMA põe no rodapé dos e-mails. Veio do bloco "Studio" de
   membro/testes/emails.mjs (2.31.1), quando o Studio saiu do SOMA. */
import { navegador, abrir, pronta, teste } from './ajuda.mjs';

export default async function(){
  const t = teste('contas');
  const browser = await navegador();
  try {
    const { page: p, erros } = await abrir(browser, 'config/contas');
    await pronta(p, '#lk-linkedin');
    const aviso = async () => ((await p.locator('.toast').last().textContent().catch(() => '')) || '').trim();
    const escritas = tab => p.evaluate(x => (window.__escritas || []).filter(e => e.tabela === x), tab);
    t.ok((await p.inputValue('#lk-linkedin')) === 'https://www.linkedin.com/company/neurodynamics'
      && (await p.getAttribute('#lk-instagram', 'placeholder')) === 'https://www.instagram.com/neurodynamics.dev', 'ao lado do usuário, o link de cada rede');
    await p.fill('#ct-youtube', '@nrotv'); await p.waitForTimeout(150);
    t.igual(await p.getAttribute('#lk-youtube', 'placeholder'), 'https://www.youtube.com/@nrotv', 'o placeholder mostra o link que sai do usuário');
    await p.fill('#lk-site', 'neurodynamics.dev'); await p.click('#st-cfg button:has-text("Salvar")'); await p.waitForTimeout(400);
    t.ok((await aviso()).includes('O link de Site precisa começar com https://'), 'link sem https:// é recusado');
    await p.fill('#lk-site', 'https://neurodynamics.dev'); await p.click('#st-cfg button:has-text("Salvar")'); await p.waitForTimeout(800);
    const sv = (await escritas('studio_config')).at(-1);
    t.ok(sv?.op === 'update' && sv.dados.contas.youtube === '@nrotv'
      && sv.dados.links.site === 'https://neurodynamics.dev' && sv.dados.links.linkedin === 'https://www.linkedin.com/company/neurodynamics', 'salvar grava usuários e links');
    t.igual(erros, [], 'sem erro de página');
    await p.context().close();
  } finally { await browser.close(); }
  return t.fim();
}
