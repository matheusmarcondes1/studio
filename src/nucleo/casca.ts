/* ============================================================
   CASCA · o que envolve as telas do Studio
   O menu lateral (o mesmo desenho do SOMA: recolhe para um trilho,
   vira gaveta no celular), o roteador por hash, a busca (/ ou
   Ctrl/⌘ K), o login com a conta da equipe, o tema e a abertura da
   sessão. As telas são do legado (mod-studio, mod-criador,
   mod-fotos) e dos módulos novos (src/telas/).
   ============================================================ */
import { state, sb } from './estado';
import { $, esc, ic, cabecalho, fechaModal, filtrarSimples, avatarFoto, estouEmAlgum, toast } from './soma.js';
import { carregarModulo } from './legado';
import { LOGO_URL, LOGO_BRANCO_URL, SOMA_URL, VERSAO } from '../config';

/* ---------------- papéis e permissões ----------------
   A barreira de verdade é a RLS do banco. O Studio pergunta ao banco
   (studio_pode_acessar, studio_pode_aprovar, studio_gestor) e usa a
   resposta para decidir o que mostra. Sem as funções no banco, cai na
   mesma conta que o SOMA fazia no navegador. */
export const papeisDaConta = (): string[] => state.perfil?.papeis || [state.perfil?.papel || 'leitura'];
export const tenhoPapel = (p: string) => papeisDaConta().includes(p) || papeisDaConta().includes('admin');
export const souAdmin = () => papeisDaConta().includes('admin');
export const can = () => tenhoPapel('pessoal');
export const podeAprovarStudio = () => state.pode.aprovar;
export const podeStudio = () => state.pode.acessar;
export const podeGerirStudio = () => state.pode.gestor;

async function perguntarPermissoes(): Promise<void> {
  const rpc = (n: string) => sb.rpc(n).then(r => r, () => ({ data: null, error: { message: 'rede' } }));
  const [a, b, c] = await Promise.all([rpc('studio_pode_acessar'), rpc('studio_pode_aprovar'), rpc('studio_gestor')]);
  if (!a.error && !b.error){
    state.pode = { acessar: a.data === true, aprovar: b.data === true, gestor: c.error ? b.data === true : c.data === true };
    return;
  }
  /* sem a v23 no banco: a conta de antes, como a casca do SOMA fazia */
  const cfg = state.studioCfg;
  const aprovar = souAdmin() || tenhoPapel('lideranca') || estouEmAlgum(cfg?.grupos_aprovadores);
  state.pode = { acessar: aprovar || estouEmAlgum(cfg?.grupos_acesso), aprovar, gestor: aprovar };
}

/* A configuração do Studio (uma linha). '*' de propósito, como no SOMA:
   uma coluna nova não derruba quem ainda não aplicou a migração. */
export function carregarStudioConfig(): Promise<void> {
  return Promise.resolve(sb.from('studio_config').select('*').maybeSingle())
    .then(r => { state.studioCfg = r.error ? null : (r.data || null); desenharMenu(); },
          () => { state.studioCfg = null; });
}
function carregarGrupos(): Promise<void> {
  const cols = 'id,nome,prefixo,cor,ativo,ordem';
  const pedir = (c: string) => Promise.resolve(sb.from('grupos').select(c).order('ordem').order('nome'));
  return pedir(cols + ',pai_id')
    .then(r => r.error ? pedir(cols) : r)
    .then(r => { state.grupos = ((r.data || []) as unknown as typeof state.grupos).filter(g => g.ativo !== false); },
          () => {});
}

/* ---------------- o roteador ----------------
   #/<r>/<sub>/<sub2>. As telas do legado recebem os mesmos argumentos
   que recebiam no SOMA (pageStudio(sub, sub2), sem o "studio" da
   frente); as novas registram-se em TELAS. */
export interface Rota { r: string; sub: string | null; sub2: string | null }
export function route(): Rota {
  const h = (location.hash || '#/').replace(/^#\/?/, '').split('?')[0];
  const [r = '', sub = '', sub2 = ''] = h.split('/');
  return { r: decodeURIComponent(r), sub: sub || null, sub2: sub2 || null };
}

type Desenho = (rt: Rota) => unknown;
interface Tela { desenha: Desenho; permite?: () => boolean; secao: string }
const TELAS = new Map<string, Tela>();
export function registrarTela(r: string, tela: Tela) { TELAS.set(r, tela); }

/* o legado: pageStudio(sub, sub2) desenha quadro, calendário, ideias,
   criador, modelos, banco, uma publicação e as configurações */
export const legado = (sec: string): Tela => ({ secao: sec, desenha: async (rt) => {
  await carregarModulo('studio');
  const w = window as unknown as { pageStudio: (a: string | null, b: string | null) => unknown };
  return w.pageStudio(rt.r === 'quadro' ? null : rt.r, rt.sub);
} });
for (const r of ['quadro', 'calendario', 'ideias', 'criar', 'modelos', 'banco', 'config']) registrarTela(r, legado(r));

function telaDe(rt: Rota): Tela | null {
  if (/^post-\d+$/i.test(rt.r)) return legado('quadro');
  return TELAS.get(rt.r) || null;
}
const secaoDe = (rt: Rota) => telaDe(rt)?.secao ?? '';

let desenhando = 0;
let ultimoEndereco = "";
export async function render(rt: Rota = route()): Promise<void> {
  const eu = ++desenhando;
  const tela = telaDe(rt);
  const main = $('#main');
  marcarMenu(rt);
  fecharMenu();
  if (!tela){
    main.innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Nada neste endereço',
      lead: `<a href="#/">Voltar ao início</a>.` });
  } else if (tela.permite && !tela.permite()){
    main.innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Sem acesso a esta tela',
      lead: 'Esta parte do Studio é da gestão da comunicação: quem aprova as publicações e o admin.' });
  } else {
    try { await tela.desenha(rt); }
    catch (e){
      if (eu !== desenhando) return;
      console.error(e);
      main.innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Não carregou',
        lead: `Esta tela não pôde ser aberta (${esc((e as Error).message)}). Verifique a conexão e recarregue a página.` });
    }
  }
  if (eu !== desenhando) return;
  marcarMenu(route());
  const titulo = main.querySelector('h1');
  document.title = (titulo?.textContent?.trim() || 'Início') + ' · Studio';
  if (ultimoEndereco !== location.href) main.focus({ preventScroll: true });
  ultimoEndereco = location.href;
}
window.addEventListener('hashchange', () => {
  if (!state.perfil || !state.pode.acessar) return;
  /* o link de redefinição de senha não é rota */
  if (/access_token=|type=recovery/.test(location.hash)) return;
  render(route());
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
});

/* ---------------- o menu lateral ----------------
   O mesmo desenho do menu do SOMA (ds/neuro.css e soma-base.css): cada
   linha com ícone; recolhido, o trilho mostra o rótulo ao passar o
   mouse. O Studio tem poucas telas, então quase não há subitens. */
interface Item { r?: string; rot?: string; ic?: string; divisor?: string; fora?: string;
  filhos?: { sub: string; rot: string }[]; quando?: () => boolean }
const ARVORE: Item[] = [
  { r: '', rot: 'Início', ic: 'inicio' },
  { divisor: 'Planejamento' },
  { r: 'quadro', rot: 'Quadro', ic: 'quadro' },
  { r: 'calendario', rot: 'Calendário', ic: 'cal' },
  { r: 'ideias', rot: 'Ideias', ic: 'lampada' },
  { divisor: 'Criação' },
  { r: 'criar', rot: 'Criar publicação', ic: 'plus' },
  { r: 'modelos', rot: 'Modelos', ic: 'molde' },
  { r: 'banco', rot: 'Banco de imagens', ic: 'galeria', filhos: [{ sub: 'galeria', rot: 'Galeria' }, { sub: 'avaliar', rot: 'Avaliação' }] },
  { divisor: 'Publicação e resultados' },
  { r: 'feed', rot: 'Prévia do feed', ic: 'imagem' },
  { r: 'publicados', rot: 'Publicados', ic: 'grade' },
  { r: 'analytics', rot: 'Analytics', ic: 'grafico' },
  { divisor: 'Ajustes' },
  { r: 'config', rot: 'Configurações', ic: 'engrenagem', filhos: [
    { sub: 'acesso', rot: 'Acesso e aprovação' }, { sub: 'contas', rot: 'Contas da equipe' },
    { sub: 'integracoes', rot: 'Integrações' }, { sub: 'recursos', rot: 'Recursos de imagem' }] },
  { divisor: 'Plataformas' },
  { rot: 'SOMA', ic: 'externo', fora: SOMA_URL },
  { rot: 'Brand', ic: 'marca', fora: 'https://brand.neurodynamics.dev' }
];

export function desenharMenu(): void {
  const nav = $('#lt-nav'); if (!nav || !state.perfil) return;
  nav.innerHTML = ARVORE.filter(it => !it.quando || it.quando()).map(it => {
    if (it.divisor) return `<div class="lt-divisor">${esc(it.divisor)}</div>`;
    const href = it.fora || '#/' + (it.r || '');
    const fora = it.fora ? ' target="_blank" rel="noopener"' : '';
    const filhos = it.filhos || [];
    const linhas = filhos.map(f => `<a class="lt-filho" href="#/${it.r}/${esc(f.sub)}" data-sub="${esc(f.sub)}"><span class="nm">${esc(f.rot)}</span></a>`).join('');
    return `<div class="lt-sec" data-r="${esc(it.r ?? '')}"${it.fora ? ' data-fora="1"' : ''}>
        <div class="lt-linha">
          <a class="lt-item${filhos.length ? ' tem-filhos' : ''}" href="${esc(href)}"${fora}>${ic(it.ic || 'inicio')}<span class="lt-rot">${esc(it.rot || '')}</span></a>
          ${filhos.length ? `<button class="lt-seta" type="button" onclick="alternarSecao('${it.r}')"
            aria-controls="lt-sub-${it.r}" aria-expanded="false" aria-label="Opções de ${esc(it.rot || '')}">${ic('chevron')}</button>` : ''}
        </div>
        <div class="lt-sub${filhos.length ? '' : ' lt-dica'}" id="lt-sub-${esc(it.r ?? 'x')}">
          <div class="lt-voo"><a class="lt-voo-tit" href="${esc(href)}" tabindex="-1"${fora}>${esc(it.rot || '')}</a>${linhas}</div>
        </div>
      </div>`;
  }).join('');
  marcarMenu();
}

const menuLat = { abertas: new Set<string>(), fechadas: new Set<string>(), secao: null as string | null };
export function marcarMenu(rt: Rota = route()): void {
  const atualSec = secaoDe(rt);
  if (atualSec !== menuLat.secao){ menuLat.fechadas.clear(); menuLat.secao = atualSec; }
  document.querySelectorAll<HTMLElement>('#lt-nav .lt-sec').forEach(sec => {
    if (sec.dataset.fora) return;
    const k = sec.dataset.r || '';
    const ativa = k === atualSec;
    const filhos = [...sec.querySelectorAll<HTMLAnchorElement>('.lt-filho')];
    const aberta = filhos.length > 0 && ((ativa && !menuLat.fechadas.has(k)) || menuLat.abertas.has(k));
    sec.classList.toggle('ativa', ativa);
    sec.classList.toggle('aberta', aberta);
    sec.querySelector('.lt-seta')?.setAttribute('aria-expanded', String(aberta));
    const sub = String(rt.sub || (filhos[0]?.dataset.sub ?? '')).toLowerCase();
    const atual = ativa ? filhos.find(a => a.dataset.sub === sub) : null;
    filhos.forEach(a => a === atual ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    const item = sec.querySelector('.lt-item');
    if (ativa && !filhos.length) item?.setAttribute('aria-current', 'page');
    else item?.removeAttribute('aria-current');
  });
  const marca = $('#lt-marca');
  if (marca) atualSec === '' ? marca.setAttribute('aria-current', 'page') : marca.removeAttribute('aria-current');
}
export function alternarSecao(k: string): void {
  const sec = document.querySelector(`#lt-nav .lt-sec[data-r="${k}"]`); if (!sec) return;
  if (sec.classList.contains('aberta')){
    menuLat.abertas.delete(k);
    if (sec.classList.contains('ativa')) menuLat.fechadas.add(k);
  } else { menuLat.abertas.add(k); menuLat.fechadas.delete(k); }
  marcarMenu();
}

/* recolher e a gaveta do celular, como no SOMA */
const CHAVE_MENU = 'nd.menu';
const MQ_MOVEL = window.matchMedia('(max-width:900px)');
let tMenuLateral = 0;
function menuComecaRecolhido(): boolean {
  try { const v = localStorage.getItem(CHAVE_MENU); if (v) return v === 'recolhido'; } catch (e){ /* privado */ }
  return window.innerWidth < 1280;
}
export function alternarLateral(recolher?: boolean): void {
  const escolha = typeof recolher !== 'boolean';
  const rec = escolha ? !document.body.classList.contains('lt-recolhida') : recolher;
  if (escolha) document.body.classList.add('lt-animando');
  document.body.classList.toggle('lt-recolhida', rec);
  if (escolha) try { localStorage.setItem(CHAVE_MENU, rec ? 'recolhido' : 'aberto'); } catch (e){ /* privado */ }
  const b = $('#lt-recolher');
  if (b){ b.setAttribute('aria-expanded', String(!rec));
    b.setAttribute('aria-label', rec ? 'Expandir o menu' : 'Recolher o menu');
    b.title = rec ? 'Expandir o menu' : 'Recolher o menu'; }
  clearTimeout(tMenuLateral);
  tMenuLateral = window.setTimeout(() => {
    document.body.classList.remove('lt-animando');
    window.dispatchEvent(new Event('resize'));
  }, 260);
}
function sincronizarGaveta(): void {
  const hd = $('#hd') as HTMLElement | null; if (!hd) return;
  hd.inert = MQ_MOVEL.matches && !document.body.classList.contains('menu-open');
}
export function alternarGaveta(): void {
  const aberta = document.body.classList.toggle('menu-open');
  const b = $('#burger');
  b?.setAttribute('aria-expanded', String(aberta));
  b?.setAttribute('aria-label', aberta ? 'Fechar o menu' : 'Abrir o menu');
  sincronizarGaveta();
  if (aberta) document.querySelector<HTMLElement>('#hd .lt-item[aria-current], #lt-marca')?.focus();
}
export function fecharMenu(): void {
  document.body.classList.remove('menu-open');
  const b = $('#burger');
  b?.setAttribute('aria-expanded', 'false'); b?.setAttribute('aria-label', 'Abrir o menu');
  sincronizarGaveta();
}
MQ_MOVEL.addEventListener('change', () => { fecharMenu(); sincronizarGaveta(); });

/* ---------------- tema ---------------- */
const CHAVE_TEMA = 'nd.tema';
export const temaAtual = () => document.documentElement.dataset.tema === 'claro' ? 'claro' : 'escuro';
export function aplicarTema(t: 'claro' | 'escuro'): void {
  document.querySelectorAll<HTMLImageElement>('#logo-login,.lt-imagotipo').forEach(img => img.src = t === 'claro' ? LOGO_URL : LOGO_BRANCO_URL);
  document.querySelectorAll<HTMLImageElement>('.lt-simbolo').forEach(img => img.src = 'https://brand.neurodynamics.dev/assets/icon-square-solid-' + (t === 'claro' ? 'black' : 'white') + '.png');
  if (t === 'claro') document.documentElement.dataset.tema = 'claro';
  else delete document.documentElement.dataset.tema;
  const outro = t === 'claro' ? 'escuro' : 'claro';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'claro' ? '#E8EDEB' : '#050807'); // auditar: ok, theme-color exige valor literal
  const b = $('#lt-tema');
  if (b){ b.setAttribute('aria-label', `Usar o tema ${outro}`); b.title = `Tema ${outro}`; }
  const v = $('#lt-tema-voo .nm'); if (v) v.textContent = `Tema ${outro}`;
}
export function alternarTema(): void {
  const t = temaAtual() === 'claro' ? 'escuro' : 'claro';
  aplicarTema(t);
  try { localStorage.setItem(CHAVE_TEMA, t); } catch (e){ /* privado */ }
}

/* ---------------- a busca (/ ou Ctrl/⌘ K) ---------------- */
interface ItemBusca { titulo: string; sub?: string; codigo?: string; href?: string; acao?: () => void }
interface FonteBusca { fonte: string; rotulo?: string; buscar: (t: string) => ItemBusca[] }
const FONTES_BUSCA: FonteBusca[] = [];
export function registrarBusca(f: FonteBusca): void {
  const ix = FONTES_BUSCA.findIndex(x => x.fonte === f.fonte);
  if (ix >= 0) FONTES_BUSCA[ix] = f; else FONTES_BUSCA.push(f);
}
const acoesDaCasca = (): ItemBusca[] => ARVORE.flatMap(it => {
  if (!it.rot || it.fora || (it.quando && !it.quando())) return [];
  const href = '#/' + (it.r || '');
  return [
    { titulo: it.rot, sub: 'Tela do Studio', href },
    ...(it.filhos || []).map(f => ({ titulo: f.rot, sub: it.rot!, href: href + '/' + f.sub }))
  ];
}).concat([{ titulo: 'Notas de versão do Studio', sub: 'O que mudou em cada versão', href: '#/versoes' }]);
let focoAntesDaBusca: HTMLElement | null = null;
let plSel = 0, plItens: ItemBusca[] = [];
export function abrirPaleta(): void {
  const p = $('#paleta'); if (!p) return;
  if (p.hidden) focoAntesDaBusca = document.activeElement as HTMLElement;
  p.hidden = false;
  const q = $('#pl-q') as HTMLInputElement; q.value = ''; q.focus();
  buscarNaPaleta();
}
export function fecharPaleta(): void {
  const p = $('#paleta'); if (!p || p.hidden) return;
  p.hidden = true;
  focoAntesDaBusca?.focus({ preventScroll: true });
  focoAntesDaBusca = null;
}
export function buscarNaPaleta(): void {
  const termo = ($('#pl-q') as HTMLInputElement).value.trim();
  const grupos: { rotulo: string; itens: ItemBusca[] }[] = [];
  const acoes = filtrarSimples(acoesDaCasca(), termo, 6) as ItemBusca[];
  if (acoes.length) grupos.push({ rotulo: 'Ir para', itens: acoes });
  for (const f of FONTES_BUSCA){
    if (!termo) continue;
    let itens: ItemBusca[] = [];
    try { itens = f.buscar(termo) || []; } catch (e){ console.error('busca em ' + f.fonte, e); }
    if (itens.length) grupos.push({ rotulo: f.rotulo || f.fonte, itens: itens.slice(0, 8) });
  }
  plItens = grupos.flatMap(g => g.itens);
  plSel = 0;
  const el = $('#pl-res');
  if (!plItens.length){
    el.innerHTML = `<div class="pl-vazio">${termo ? 'Nada encontrado para <b>' + esc(termo) + '</b>.' : 'Digite para buscar telas e publicações.'}</div>`;
    return;
  }
  let i = 0;
  el.innerHTML = grupos.map(g => `<div class="pl-grp">${esc(g.rotulo)}</div>` + g.itens.map(it => {
    const ix = i++;
    return `<button class="pl-item${ix === 0 ? ' sel' : ''}" data-ix="${ix}" onclick="abrirDaPaleta(${ix})">
      ${it.codigo ? `<span class="cod">${esc(it.codigo)}</span>` : ''}
      <span class="tx"><span class="tt">${esc(it.titulo)}</span>${it.sub ? `<span class="sb">${esc(it.sub)}</span>` : ''}</span></button>`;
  }).join('')).join('');
}
function marcarPaleta(): void {
  document.querySelectorAll('#pl-res .pl-item').forEach((b, k) => b.classList.toggle('sel', k === plSel));
  document.querySelector('#pl-res .pl-item.sel')?.scrollIntoView({ block: 'nearest' });
}
export function teclaPaleta(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown'){ e.preventDefault(); plSel = Math.min(plSel + 1, plItens.length - 1); marcarPaleta(); }
  else if (e.key === 'ArrowUp'){ e.preventDefault(); plSel = Math.max(plSel - 1, 0); marcarPaleta(); }
  else if (e.key === 'Enter'){ e.preventDefault(); abrirDaPaleta(plSel); }
  else if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); fecharPaleta(); }
}
export function abrirDaPaleta(ix: number): void {
  const it = plItens[ix]; if (!it) return;
  fecharPaleta();
  if (it.acao) it.acao(); else if (it.href) location.hash = it.href.replace(/^#/, '');
}

document.addEventListener('keydown', e => {
  if (e.key === 'Tab' && !$('#paleta').hidden){
    const controles = document.querySelectorAll<HTMLElement>('#paleta input, #paleta button');
    const primeiro = controles[0], ultimo = controles[controles.length - 1];
    if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
  }
  if (e.key === 'Enter' && !($('#v-login') as HTMLElement).hidden){
    const modo = (e.target as HTMLElement)?.closest?.('.lg-modo') || document.querySelector('.lg-modo:not([hidden])');
    const botao = modo?.querySelector<HTMLButtonElement>('.lg-go');
    if (botao && !botao.disabled) botao.click();
  }
  if (e.key === 'Escape'){
    if (!$('#paleta').hidden) { fecharPaleta(); return; }
    if (document.body.classList.contains('menu-open')) { fecharMenu(); $('#burger')?.focus(); return; }
    fechaModal();
  }
  if (!state.perfil) return;
  const alvo = e.target as HTMLElement;
  const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(alvo?.tagName) || alvo?.isContentEditable;
  if ((e.key === '/' && !digitando) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')){
    e.preventDefault(); abrirPaleta();
  }
});

/* ---------------- login ----------------
   A conta é a da equipe, a mesma do SOMA. Criar conta continua no SOMA:
   quem chega aqui já é membro. */
let recuperandoSenha = false;
const URL_APP = () => location.origin + location.pathname.replace(/index\.html$/, '');
export function lgModo(m: string): void {
  ['login', 'reset', 'novasenha', 'ok'].forEach(x => { const el = $('#lg-' + x); if (el) el.hidden = (x !== m); });
  document.querySelectorAll('.lg-err').forEach(e => e.textContent = '');
  const foco: Record<string, string> = { login: '#l-email', reset: '#rs-email', novasenha: '#ns-senha' };
  if (foco[m]) ($(foco[m]) as HTMLElement | null)?.focus();
}
const lgErro = (id: string, msg: string) => { $('#' + id).textContent = msg; };
function lgOk(titulo: string, txt: string): void { $('#lgok-t').textContent = titulo; $('#lgok-p').textContent = txt; lgModo('ok'); }
const valor = (s: string) => ($(s) as HTMLInputElement).value;

export async function entrar(): Promise<void> {
  lgErro('l-erro', ''); ($('#l-btn') as HTMLButtonElement).disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: valor('#l-email').trim(), password: valor('#l-senha') });
  ($('#l-btn') as HTMLButtonElement).disabled = false;
  if (error){ lgErro('l-erro', 'E-mail ou senha incorretos. A conta é a mesma do SOMA; se esqueceu a senha, use "Esqueci minha senha" abaixo.'); return; }
  ($('#v-login') as HTMLElement).hidden = true;
  await abrirStudio();
}
export async function pedirReset(): Promise<void> {
  const email = valor('#rs-email').trim().toLowerCase();
  if (!email) return lgErro('rs-erro', 'Informe o e-mail da conta.');
  ($('#rs-btn') as HTMLButtonElement).disabled = true; lgErro('rs-erro', '');
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: URL_APP() });
  ($('#rs-btn') as HTMLButtonElement).disabled = false;
  if (error) return lgErro('rs-erro', 'Não foi possível enviar agora: ' + (error.message || 'tente de novo em instantes.'));
  lgOk('Link enviado', `Se ${email} tiver conta, o link de redefinição chega em instantes (confira o spam). Abra-o neste mesmo navegador para definir a nova senha.`);
}
export async function salvarNovaSenha(): Promise<void> {
  const p1 = valor('#ns-senha'), p2 = valor('#ns-senha2');
  if (p1.length < 8) return lgErro('ns-erro', 'A senha precisa ter pelo menos 8 caracteres.');
  if (p1 !== p2) return lgErro('ns-erro', 'As senhas não conferem.');
  ($('#ns-btn') as HTMLButtonElement).disabled = true; lgErro('ns-erro', '');
  const { error } = await sb.auth.updateUser({ password: p1 });
  ($('#ns-btn') as HTMLButtonElement).disabled = false;
  if (error) return lgErro('ns-erro', 'Não foi possível salvar: ' + (error.message || 'peça um novo link em "Esqueci minha senha".'));
  recuperandoSenha = false;
  history.replaceState(null, '', location.pathname + location.search);
  toast('Senha atualizada.');
  ($('#v-login') as HTMLElement).hidden = true;
  await abrirStudio();
}
export async function sair(): Promise<void> {
  await sb.auth.signOut(); location.hash = ''; location.reload();
}

/* ---------------- a sessão ---------------- */
function mostrarCasca(sim: boolean): void {
  ['#studio-salto', '#hd', '#topo-m', '#main'].forEach(s => { const e = $(s) as HTMLElement | null; if (e) e.hidden = !sim; });
  sincronizarGaveta();
}
function telaSemAcesso(titulo: string, texto: string): void {
  mostrarCasca(false);
  const v = $('#v-aviso') as HTMLElement;
  v.querySelector('h1')!.textContent = titulo;
  v.querySelector('p')!.innerHTML = texto;
  v.hidden = false;
}

export async function abrirStudio(): Promise<void> {
  const { data: { user } } = await sb.auth.getUser();
  if (!user){ ($('#v-login') as HTMLElement).hidden = false; lgModo('login'); return; }
  const [ativa, papeis] = await Promise.all([
    sb.rpc('conta_ativa').then(r => r, () => ({ data: null, error: null })),
    sb.rpc('papeis_atuais').then(r => r, () => ({ data: null, error: { message: 'rede' } }))]);
  if (ativa.data === false){
    telaSemAcesso('Acesso encerrado', `Esta conta não está ativa na equipe. O SOMA explica o que vale para ela: <a href="${SOMA_URL}">membro.neurodynamics.dev</a>.`);
    return;
  }
  const [p, m] = await Promise.all([
    sb.from('perfis').select('id,nome,email,papel,registro').eq('id', user.id).single(),
    sb.from('membros').select('registro,nome,cargo,departamento,status,grupos,foto_url,email_nro').order('nome')]);
  if (p.error){ toast('Não foi possível carregar o seu perfil: ' + p.error.message, true); return; }
  const lista = !papeis.error && Array.isArray(papeis.data) && papeis.data.length ? papeis.data as string[]
    : [...new Set([p.data.papel || 'leitura', 'leitura'])];
  state.perfil = { ...p.data, papeis: lista };
  state.membros = m.data || [];
  await Promise.all([carregarGrupos(), carregarStudioConfig()]);
  await perguntarPermissoes();
  state.studioPronto = Promise.resolve();
  if (!state.pode.acessar){
    telaSemAcesso('O Studio é da comunicação',
      `Entra quem está num dos grupos do Studio (os de acesso e os aprovadores, escolhidos em Studio › Configurações) e o admin. `
      + `Para pedir o acesso, fale com quem gere a comunicação ou peça pelo SOMA, em <a href="${SOMA_URL}#/servicos">Serviços</a>.`
      + `<br><br><button class="btn ghost" onclick="sair()">Sair da conta</button>`);
    return;
  }
  montarCasca();
  mostrarCasca(true);
  await render(route());
}

function montarCasca(): void {
  const eu = state.membros.find(x => x.registro === state.perfil?.registro);
  const nome = eu?.nome || state.perfil?.nome || state.perfil?.email || 'Você';
  $('#u-nome').textContent = nome;
  $('#u-nome-voo').textContent = nome;
  $('#u-papel').textContent = state.pode.aprovar ? 'Aprova publicações' : 'Comunicação';
  $('#lt-avatar').innerHTML = avatarFoto(eu || { nome, registro: null }, 28, 11);
  $('#lt-versao').textContent = 'Studio ' + VERSAO;
  desenharMenu();
}

export async function boot(): Promise<void> {
  aplicarTema(temaAtual());
  alternarLateral(menuComecaRecolhido());
  const logo = $('#logo-login') as HTMLImageElement | null;
  if (logo) logo.src = temaAtual() === 'claro' ? LOGO_URL : LOGO_BRANCO_URL;
  recuperandoSenha = location.hash.includes('type=recovery');
  sb.auth.onAuthStateChange((ev) => {
    if (ev === 'PASSWORD_RECOVERY'){ recuperandoSenha = true; ($('#v-login') as HTMLElement).hidden = false; lgModo('novasenha'); }
  });
  if (recuperandoSenha){
    ($('#v-login') as HTMLElement).hidden = false; lgModo('novasenha'); return;
  }
  const { data: { session } } = await sb.auth.getSession();
  if (session) await abrirStudio();
  else { ($('#v-login') as HTMLElement).hidden = false; lgModo('login'); }
}
