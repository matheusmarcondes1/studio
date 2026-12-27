/* ============================================================
   CASCA · o que envolve as telas do Studio
   A barra do alto e o menu (os blocos da NRO UI, como no SOMA: recolhe
   para um trilho, vira gaveta no celular), o roteador por hash, a busca (/ ou
   Ctrl/⌘ K), o login com a conta da equipe, o tema e a abertura da
   sessão. As telas são do legado (mod-studio, mod-criador,
   mod-fotos) e dos módulos novos (src/telas/).
   ============================================================ */
import { state, sb } from './estado';
import { $, esc, cabecalho, filtrarSimples, estouEmAlgum, toast } from './soma.js';
import { carregarModulo } from './legado';
import { BRAND_URL, SOMA_URL, VERSAO } from '../config';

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
export async function render(rt: Rota = route()): Promise<void> {
  const tela = telaDe(rt);
  const main = $('#main');
  marcarMenu(rt);
  fecharMenu();
  /* a aba do navegador diz a tela */
  const item = ARVORE.flatMap(b => b.itens).find(i => i.r === secaoDe(rt)), sub = String(rt.sub || '').toLowerCase();
  const nome = item?.filhos?.find(f => f.sub === sub)?.rot || (/^post-\d+$/.test(sub) ? sub.toUpperCase() : item?.rot);
  document.title = nome ? `${nome} | Studio` : 'Studio | NeuroDynamics';
  if (!tela){
    main.innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Nada neste endereço',
      lead: `<a href="#/">Voltar ao início</a>.` });
    return;
  }
  if (tela.permite && !tela.permite()){
    main.innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Sem acesso a esta tela',
      lead: 'Esta parte do Studio é da gestão da comunicação: quem aprova as publicações e o admin.' });
    return;
  }
  const eu = ++desenhando;
  try { await tela.desenha(rt); }
  catch (e){
    if (eu !== desenhando) return;
    console.error(e);
    main.innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Não carregou',
      lead: `Esta tela não pôde ser aberta (${esc((e as Error).message)}). Verifique a conexão e recarregue a página.` });
  }
  if (eu === desenhando) marcarMenu(route());
}
window.addEventListener('hashchange', () => {
  if (!state.perfil || !state.pode.acessar) return;
  /* o link de redefinição de senha não é rota */
  if (/access_token=|type=recovery/.test(location.hash)) return;
  render(route());
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
});

/* ---------------- o menu ----------------
   Os mesmos blocos do SOMA (n-trilho, n-espaco, n-filhos). Os nomes lt-*
   são os ganchos dos testes e do legado. */
interface Item { r: string; rot: string; ic: string; filhos?: { sub: string; rot: string }[] }
const ARVORE: { nome?: string; itens: Item[] }[] = [
  { itens: [{ r: '', rot: 'Início', ic: 'inicio' }] },
  { nome: 'Publicações', itens: [
    { r: 'quadro', rot: 'Quadro', ic: 'quadro' },
    { r: 'calendario', rot: 'Calendário', ic: 'agenda' },
    { r: 'ideias', rot: 'Ideias', ic: 'ideia' }] },
  { nome: 'Criação', itens: [
    { r: 'criar', rot: 'Criar publicação', ic: 'mais' },
    { r: 'modelos', rot: 'Modelos', ic: 'publicacao' },
    { r: 'banco', rot: 'Banco de imagens', ic: 'galeria', filhos: [{ sub: 'galeria', rot: 'Galeria' }, { sub: 'avaliar', rot: 'Avaliação' }] }] },
  { nome: 'Desempenho', itens: [
    { r: 'publicados', rot: 'Publicados', ic: 'megafone' },
    { r: 'analytics', rot: 'Analytics', ic: 'relatorio' },
    { r: 'interacoes', rot: 'Interações', ic: 'historico' },
    { r: 'feed', rot: 'Prévia do feed', ic: 'grade' }] },
  { nome: 'Ajustes', itens: [
    { r: 'config', rot: 'Configurações', ic: 'ajustes', filhos: [
      { sub: 'acesso', rot: 'Acesso e aprovação' }, { sub: 'contas', rot: 'Contas da equipe' },
      { sub: 'integracoes', rot: 'Integrações' }, { sub: 'recursos', rot: 'Recursos de imagem' }] }] }
];

export function desenharMenu(): void {
  const nav = $('#lt-nav'); if (!nav || !state.perfil) return;
  nav.innerHTML = ARVORE.map(b => `<div class="n-bloco"${b.nome ? ` role="group" aria-label="${esc(b.nome)}"` : ''}>${b.nome ? `<span class="n-bloco-nome" aria-hidden="true">${esc(b.nome)}</span>` : ''}${b.itens.map(it => `
    <div class="lt-sec" data-r="${esc(it.r)}">
      <a class="n-espaco lt-item" href="#/${esc(it.r)}" data-dica-lado="direita">${UI.ic(it.ic)}<span class="rot lt-rot">${esc(it.rot)}</span></a>
      ${it.filhos ? `<div class="n-filhos" hidden>${it.filhos.map(f => `<a class="lt-filho" href="#/${it.r}/${esc(f.sub)}" data-sub="${esc(f.sub)}">${esc(f.rot)}</a>`).join('')}</div>` : ''}
    </div>`).join('')}</div>`).join('');
  marcarMenu();
}
export function marcarMenu(rt: Rota = route()): void {
  const atual = secaoDe(rt), fino = !!$('#app')?.classList.contains('fino') && !MQ_MOVEL.matches;
  document.querySelectorAll<HTMLElement>('#lt-nav .lt-sec').forEach(sec => {
    const aberto = sec.dataset.r === atual, item = sec.querySelector<HTMLElement>('.lt-item')!, caixa = sec.querySelector<HTMLElement>('.n-filhos');
    const filhos = [...sec.querySelectorAll<HTMLElement>('.lt-filho')], sub = String(rt.sub || (filhos[0]?.dataset.sub ?? '')).toLowerCase();
    const filho = aberto ? filhos.find(a => a.dataset.sub === sub) : undefined;
    if (caixa) caixa.hidden = !aberto;
    filhos.forEach(a => a === filho ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    item.classList.toggle('aberto', aberto);
    if (aberto && (!filho || fino)) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
    /* fino, o nome vem na dica e no rótulo para o leitor de tela */
    const nome = item.querySelector('.rot')!.textContent || '';
    if (fino){ item.dataset.dica = nome; item.setAttribute('aria-label', nome); } else { delete item.dataset.dica; item.removeAttribute('aria-label'); }
  });
}

/* quantas peças esperam a pessoa, ao lado do nome da tela */
export function contarNoMenu(r: string, n: number, oque: string): void {
  const a = document.querySelector<HTMLElement>(`#lt-nav .lt-sec[data-r="${r}"] .lt-item`); if (!a) return;
  a.querySelector('.n-n')?.remove();
  if (n) a.insertAdjacentHTML('beforeend', `<span class="n-n" title="${esc(oque)}">${n}<span class="sr"> ${esc(oque)}</span></span>`);
}

/* largo ou fino é escolha de cada pessoa e fica no navegador; no celular, gaveta */
const CHAVE_MENU = 'nd.menu';
const MQ_MOVEL = window.matchMedia('(max-width:900px)');
function menuComecaRecolhido(): boolean {
  try { const v = localStorage.getItem(CHAVE_MENU); if (v) return v === 'recolhido'; } catch (e){ /* privado */ }
  return window.innerWidth < 1180 && window.innerWidth > 900;
}
export function alternarLateral(recolher?: boolean): void {
  const app = $('#app') as HTMLElement, escolha = typeof recolher !== 'boolean';
  const rec = escolha ? !app.classList.contains('fino') : recolher;
  app.classList.toggle('fino', rec);
  if (escolha) try { localStorage.setItem(CHAVE_MENU, rec ? 'recolhido' : 'aberto'); } catch (e){ /* privado */ }
  const b = $('#lt-recolher') as HTMLElement, nome = rec ? 'Abrir o menu' : 'Recolher o menu';
  b.setAttribute('aria-expanded', String(!rec)); b.setAttribute('aria-label', nome); b.dataset.dica = nome;
  marcarMenu();
  window.setTimeout(() => window.dispatchEvent(new Event('resize')), 260); // o quadro e o criador se medem pela janela
}
function sincronizarGaveta(): void {
  const hd = $('#hd') as HTMLElement | null; if (hd) hd.inert = MQ_MOVEL.matches && !document.body.classList.contains('menu-open');
}
function gaveta(aberta: boolean): void {
  document.body.classList.toggle('menu-open', aberta); $('#app')?.classList.toggle('gaveta', aberta);
  const b = $('#burger');
  b?.setAttribute('aria-expanded', String(aberta)); b?.setAttribute('aria-label', aberta ? 'Fechar o menu' : 'Abrir o menu');
  sincronizarGaveta();
}
export function alternarGaveta(): void { gaveta(!document.body.classList.contains('menu-open')); }
export function fecharMenu(): void { gaveta(false); }
MQ_MOVEL.addEventListener('change', fecharMenu);

/* ---------------- plataformas, conta e aparência ---------------- */
export function abrirPlataformas(bt: HTMLElement): void {
  NRO.menu(bt, [{ titulo: 'Plataformas' },
    { texto: 'Studio', detalhe: 'Publicações e banco de imagens', marcado: true, fazer: () => { location.hash = '#/'; } },
    { texto: 'SOMA', detalhe: 'Pessoas, acessos e solicitações', href: SOMA_URL, fora: true },
    { texto: 'Projects', detalhe: 'Gestão de projetos', href: 'https://projects.neurodynamics.dev', fora: true },
    { texto: 'Brand', detalhe: 'Manual e peças da marca', href: BRAND_URL, fora: true }], { rotulo: 'Plataformas da NeuroDynamics' });
}
export function abrirConta(bt: HTMLElement): void {
  const eu = state.membros.find(m => m.registro === state.perfil?.registro);
  NRO.menu(bt, [
    { eu: { nome: $('#u-nome').textContent || '', foto_url: eu?.foto_url }, detalhe: state.perfil?.email || '', seloHtml: `<span class="n-tag">${esc($('#u-papel').textContent || '')}</span>` }, '-',
    { linha: 'Aparência', opcoes: [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Auto']], valor: NRO.temaEscolhido(), aoMudar: aplicarTema }, '-',
    { texto: 'Notas de versão', icone: 'historico', href: '#/versoes' },
    { texto: 'Sair', icone: 'sair', fazer: () => sair() }], { rotulo: 'Sua conta' });
}
export const temaAtual = () => document.documentElement.dataset.tema === 'claro' ? 'claro' : 'escuro';
export function aplicarTema(t?: string): void { if (t) NRO.tema(t); else NRO.aplicarTema(); vestirTema(); }
export function alternarTema(): void { aplicarTema(temaAtual() === 'claro' ? 'escuro' : 'claro'); }
function vestirTema(): void {
  const escuro = temaAtual() === 'escuro', b = $('#lt-tema') as HTMLElement | null, nome = `Mudar para o tema ${escuro ? 'claro' : 'escuro'}`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--fundo').trim());
  if (b){ b.innerHTML = UI.ic(escuro ? 'sol' : 'lua'); b.setAttribute('aria-label', nome); b.dataset.dica = nome; }
}
document.addEventListener('nro:tema', vestirTema);

/* ---------------- a busca (/ ou Ctrl/⌘ K) ---------------- */
interface ItemBusca { titulo: string; sub?: string; codigo?: string; href?: string; ic?: string; acao?: () => void }
interface FonteBusca { fonte: string; rotulo?: string; buscar: (t: string) => ItemBusca[] }
const FONTES_BUSCA: FonteBusca[] = [];
export function registrarBusca(f: FonteBusca): void {
  const ix = FONTES_BUSCA.findIndex(x => x.fonte === f.fonte);
  if (ix >= 0) FONTES_BUSCA[ix] = f; else FONTES_BUSCA.push(f);
}
const acoesDaCasca = (): ItemBusca[] => ARVORE.flatMap(b => b.itens.map(it => ({ titulo: it.rot, sub: b.nome, href: '#/' + it.r, ic: it.ic } as ItemBusca)))
  .concat([{ titulo: 'Notas de versão', href: '#/versoes', ic: 'historico' }]);
let plSel = 0, plItens: ItemBusca[] = [];
const paleta = () => $('#paleta') as HTMLDialogElement;
export function abrirPaleta(): void {
  fecharMenu(); if (!paleta().open) paleta().showModal();
  const q = $('#pl-q') as HTMLInputElement; q.value = ''; q.focus();
  buscarNaPaleta();
}
export function fecharPaleta(): void { if (paleta()?.open) paleta().close(); }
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
  plItens = grupos.flatMap(g => g.itens); plSel = 0;
  const el = $('#pl-res');
  if (!plItens.length){ el.innerHTML = UI.vazio({ titulo: `Nenhum resultado para “${termo}”.` }); return; }
  let i = 0;
  el.innerHTML = grupos.map(g => `<div role="group" aria-label="${esc(g.rotulo)}"><p class="grupo" aria-hidden="true">${esc(g.rotulo)}</p>${g.itens.map(it => {
    const ix = i++, sub = [it.codigo, it.sub].filter(Boolean).join(', ');
    return `<div role="option" id="pl-o${ix}" class="pl-item" onclick="abrirDaPaleta(${ix})">${UI.ic(it.ic || 'publicacao')}<span><b>${esc(it.titulo)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="faz">Abrir</span></div>`;
  }).join('')}</div>`).join('');
  marcarPaleta();
}
function marcarPaleta(): void {
  document.querySelectorAll('#pl-res .pl-item').forEach((b, k) => { b.setAttribute('aria-selected', String(k === plSel)); if (k === plSel) b.scrollIntoView({ block: 'nearest' }); });
  $('#pl-q')?.setAttribute('aria-activedescendant', 'pl-o' + plSel);
}
export function teclaPaleta(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown'){ e.preventDefault(); plSel = Math.min(plSel + 1, plItens.length - 1); marcarPaleta(); }
  else if (e.key === 'ArrowUp'){ e.preventDefault(); plSel = Math.max(plSel - 1, 0); marcarPaleta(); }
  else if (e.key === 'Enter'){ e.preventDefault(); abrirDaPaleta(plSel); }
}
export function abrirDaPaleta(ix: number): void {
  const it = plItens[ix]; if (!it) return;
  fecharPaleta();
  if (it.acao) it.acao(); else if (it.href) location.hash = it.href.replace(/^#/, '');
}

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !($('#v-login') as HTMLElement).hidden){
    const modo = (e.target as HTMLElement)?.closest?.('.lg-modo') || document.querySelector('.lg-modo:not([hidden])');
    const botao = modo?.querySelector<HTMLButtonElement>('.lg-go');
    if (botao && !botao.disabled) botao.click();
  }
  if (e.key === 'Escape') fecharMenu();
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
  ['#app', '#hd', '#main'].forEach(s => { const e = $(s) as HTMLElement | null; if (e) e.hidden = !sim; });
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
  $('#u-papel').textContent = state.pode.aprovar ? 'Aprova publicações' : 'Comunicação';
  $('#lt-avatar').innerHTML = UI.retrato(eu || { nome });
  $('#lt-versao').textContent = 'Studio ' + VERSAO;
  desenharMenu();
}

export async function boot(): Promise<void> {
  aplicarTema();
  alternarLateral(menuComecaRecolhido());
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
