/* ============================================================
   O BANCO DE IMAGENS (#/banco) · 1.3.0
   A galeria do que foi aprovado, em mosaico: fotos, vídeos (b-roll),
   ilustrações e 3D, ícones, áudios e marcas. O crédito aparece ao
   passar o mouse. Filtra por tipo, tema, família de cor, orientação,
   origem e coleção (as favoritas de cada um são uma coleção), e busca
   por texto e tag. O detalhe mostra a peça grande, a licença, em que
   publicações o item entrou (com o aviso quando saiu há pouco) e as
   coleções.

   Quem entra no Studio envia as fotos da equipe (com o autor e o
   consentimento de quem aparece; o arquivo vai para o bucket privado
   "banco") e monta coleções; tudo que chega vai para a avaliação
   (#/banco/avaliar, a de sempre). O admin busca nos bancos: Unsplash,
   Pexels (fotos e vídeos), Pixabay (fotos, ilustrações e vídeos) e
   Iconify (ícones de licença aberta). A gestão edita, tira do banco e
   leva uma da equipe para fora (o brand, o site).

   Precisa da migração db/studio-1.3.0_banco.sql; sem ela, a galeria
   abre com as fotos de antes e avisa o que falta.
   ============================================================ */
import { $, esc, norm, cabecalho, ic, toast, abreModal, fechaModal, confirma, copiar, fmtD, spec, dica, motivoRPC } from '../nucleo/soma.js';
import { sb, state } from '../nucleo/estado';
import { podeGerirStudio, souAdmin } from '../nucleo/casca';

/* ---------------- os dados ---------------- */
export interface Item {
  id: string; banco: string; banco_id: string; pagina?: string | null; imagem?: string | null; midia?: string | null; arquivo?: string | null;
  descricao: string; tema?: string | null; tags?: string[]; autor?: string | null; licenca?: string | null; origem?: string; status: string;
  tipo?: string; largura?: number | null; altura?: number | null; duracao?: number | null; cor?: string | null; orientacao?: string | null;
  publica?: boolean; consentimento?: string | null; paleta?: string | null; enquadramento?: string | null; decidida_em?: string | null; criado_em?: string;
}
interface Tema { chave: string; nome: string; familia: string }
interface Colecao { id: string; nome: string; descricao?: string | null; criado_por?: number | null }
interface Uso { codigo: string; titulo: string; status: string; data?: string | null }

export const TIPOS: [string, string, string][] = [['foto', 'Fotos', 'imagem'], ['video', 'Vídeos', 'filme'], ['ilustracao', 'Ilustrações e 3D', 'cubo'],
  ['icone', 'Ícones', 'icone'], ['audio', 'Áudios', 'musica'], ['marca', 'Marcas', 'selo']];
export const ORIGENS: Record<string, string> = { unsplash: 'Unsplash', pexels: 'Pexels', pixabay: 'Pixabay', iconify: 'Iconify', propria: 'Da equipe', link: 'Link' };
export const FAMILIAS: [string, string][] = [['cortex', 'Cortex'], ['ion', 'Ion'], ['neuron', 'Neuron'], ['glia', 'Glia'], ['retina', 'Retina'], ['nexo', 'Nexo'],
  ['dendrito', 'Dendrito'], ['lumen', 'Lúmen'], ['ritmo', 'Ritmo'], ['impulso', 'Impulso'], ['plexo', 'Plexo'], ['iris', 'Íris']];
const ORIENT: [string, string][] = [['', 'Todas'], ['retrato', 'Retrato'], ['quadrado', 'Quadrado'], ['paisagem', 'Paisagem']];
const CONSENT: Record<string, string> = { sem_pessoas: 'Não aparece ninguém', autorizado: 'Quem aparece autorizou', nao_sei: 'Não sei se autorizou' };
const RECENTE_DIAS = 30;      /* a mesma foto saiu há menos que isto: avisa */
const PAGINA = 120;

const bc = {
  itens: [] as Item[], temas: [] as Tema[], colecoes: [] as Colecao[], colItens: [] as { colecao_id: string; foto_id: string }[],
  favs: new Set<string>(), usos: {} as Record<string, Uso[]>, assinadas: {} as Record<string, string>, fila: 0, semMigracao: false,
  f: { tipo: '', tema: '', familia: '', orientacao: '', origem: '', colecao: '', q: '' }, mostrar: PAGINA,
  busca: { fonte: 'unsplash', q: '', pagina: 1, res: [] as Achado[], marcadas: new Set<number>(), total: 1 },
  envio: [] as File[]
};

const tipoDe = (f: Item) => f.tipo || 'foto';
const temaDe = (k?: string | null): Tema => bc.temas.find(t => t.chave === k) || { chave: k || '', nome: 'Sem tema', familia: 'cortex' };
export const familiaDe = (f: Item) => f.paleta || temaDe(f.tema).familia || 'cortex';
const meuRegistro = () => state.perfil?.registro ?? null;
/* quantos dias de calendário se passaram (ontem é 1, qualquer que seja a hora) */
const diasDesde = (iso?: string | null) => {
  if (!iso) return null;
  const meiaNoite = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((meiaNoite(new Date()) - meiaNoite(new Date(iso))) / 864e5);
};
const seg = (s?: number | null) => s == null ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/* o endereço para mostrar: o do CDN do banco (com a largura), o assinado (as da equipe) ou nada */
export function comLargura(url: string, w: number): string {
  try {
    const u = new URL(url);
    if (u.hostname === 'images.unsplash.com'){ u.searchParams.set('auto', 'format'); u.searchParams.set('fit', 'max'); u.searchParams.set('q', '80'); u.searchParams.set('w', String(w)); }
    else if (u.hostname === 'images.pexels.com'){ u.searchParams.set('auto', 'compress'); u.searchParams.set('cs', 'tinysrgb'); u.searchParams.set('w', String(w)); }
    return u.toString();
  } catch { return url; }
}
function verDe(f: Item, w = 640): string | null {
  if (bc.assinadas[f.id] && !(f.publica && f.imagem)) return bc.assinadas[f.id];
  if (f.imagem) return comLargura(f.imagem, w);
  if (f.banco === 'unsplash') return `https://unsplash.com/photos/${encodeURIComponent(f.banco_id)}/download?w=${w}`;
  if (f.banco === 'pexels' && tipoDe(f) === 'foto') return `https://images.pexels.com/photos/${encodeURIComponent(f.banco_id)}/pexels-photo-${encodeURIComponent(f.banco_id)}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;
  return null;
}
const paginaDe = (f: Item) => f.pagina || (f.banco === 'unsplash' ? `https://unsplash.com/photos/${encodeURIComponent(f.banco_id)}`
  : f.banco === 'pexels' ? `https://www.pexels.com/photo/${encodeURIComponent(f.banco_id)}/` : f.imagem || f.midia || null);

/* ---------------- carregar ---------------- */
export async function telaBanco(secao: string | null = null, colecao: string | null = null): Promise<void> {
  if (secao === 'equipe' || secao === 'galeria' || secao === 'colecao') {
    bc.f = { tipo: '', tema: '', familia: '', orientacao: '', origem: secao === 'equipe' ? 'propria' : '', colecao: secao === 'colecao' ? colecao || '' : '', q: '' };
    bc.mostrar = PAGINA;
  }
  $('#main').innerHTML = topo() + '<div id="bc-corpo" class="bc-tela"><div class="carregando"><span class="spin"></span> Carregando o banco…</div></div>';
  try { await carregar(); }
  catch (e){ $('#bc-corpo').innerHTML = `<div class="aviso-box err">O banco de imagens não abriu: ${esc((e as Error).message)}.
    <br><span class="small">Faltam as migrações do banco de imagens (db/2.24.0 a 2.26.0, no SOMA)?</span></div>`; return; }
  $('#main').innerHTML = topo() + '<div id="bc-corpo" class="bc-tela"></div>';
  desenhar();
}
function topo(): string {
  return cabecalho({ espaco: 'Studio', titulo: 'Banco de imagens',
    lead: `Fotos, vídeos, ilustrações, ícones, áudios e marcas aprovados para as peças da NeuroDynamics. ${dica('Tudo que entra passa pela avaliação. O criador usa as fotos daqui; o brand e o Claude leem as fotos aprovadas pela função fotos_banco_publico (as da equipe, só quando a gestão leva para fora).')}`,
    acoes: [
      `<a class="btn ghost" href="#/banco/avaliar">${ic('check')} Avaliar${bc.fila ? ` <span class="n">${bc.fila}</span>` : ''}</a>`,
      `<button class="btn ghost" onclick="bcEnviar()">${ic('subir')} Enviar da equipe</button>`,
      souAdmin() ? `<button class="btn ghost" onclick="bcBuscar()">${ic('lupa')} Buscar nos bancos</button>` : ''
    ] });
}
async function carregar(): Promise<void> {
  const [temas, itens, fila] = await Promise.all([
    sb.from('foto_temas').select('chave,nome,familia,ordem').order('ordem'),
    sb.from('fotos').select('*').eq('status', 'aprovada').order('decidida_em', { ascending: false }),
    sb.from('fotos').select('id').eq('status', 'fila')
  ]);
  if (itens.error) throw itens.error;
  bc.temas = (temas.data || []) as Tema[];
  bc.itens = (itens.data || []) as Item[];
  bc.fila = (fila.data || []).length;
  /* a 1.3.0: sem ela, as tabelas novas não existem */
  const [cols, colItens, favs, usos] = await Promise.all([
    sb.from('foto_colecoes').select('id,nome,descricao,criado_por').order('nome'),
    sb.from('foto_colecao_itens').select('colecao_id,foto_id'),
    sb.from('foto_favoritas').select('foto_id').eq('registro', meuRegistro()),
    sb.rpc('fotos_usos')
  ]);
  bc.semMigracao = !!cols.error || !bc.itens.every(f => 'tipo' in f) && bc.itens.length > 0;
  bc.colecoes = (cols.data || []) as Colecao[];
  bc.colItens = (colItens.data || []) as typeof bc.colItens;
  bc.favs = new Set(((favs.data || []) as { foto_id: string }[]).map(x => x.foto_id));
  bc.usos = usos.data?.status === 'ok' ? usos.data.usos || {} : {};
  await assinar(bc.itens);
}
/* as da equipe moram no bucket privado: um link assinado por uma hora */
export async function assinar(lista: Item[]): Promise<void> {
  const faltam = lista.filter(f => f.banco === 'propria' && f.arquivo && !(f.publica && f.imagem) && !bc.assinadas[f.id]);
  if (!faltam.length) return;
  const { data } = await sb.storage.from('banco').createSignedUrls(faltam.map(f => f.arquivo as string), 3600);
  (data || []).forEach((d: { path: string | null; signedUrl: string }) => {
    const f = faltam.find(x => x.arquivo === d.path); if (f && d.signedUrl) bc.assinadas[f.id] = d.signedUrl; });
}

/* ---------------- filtrar ---------------- */
function naColecao(f: Item, c: string): boolean {
  if (!c) return true;
  if (c === 'favoritas') return bc.favs.has(f.id);
  return bc.colItens.some(x => x.colecao_id === c && x.foto_id === f.id);
}
function filtrados(ignorar = ''): Item[] {
  const F = bc.f, termos = norm(F.q).trim().split(/\s+/).filter(Boolean);
  return bc.itens.filter(f => (ignorar === 'tipo' || !F.tipo || tipoDe(f) === F.tipo)
    && (!F.tema || f.tema === F.tema) && (!F.familia || familiaDe(f) === F.familia)
    && (!F.orientacao || f.orientacao === F.orientacao) && (!F.origem || f.banco === F.origem)
    && naColecao(f, F.colecao)
    && (!termos.length || termos.every(t => norm([f.descricao, f.autor, temaDe(f.tema).nome, ORIGENS[f.banco], ...(f.tags || [])].join(' ')).includes(t))));
}
const ultimoUso = (id: string) => (bc.usos[id] || []).map(u => u.data).filter(Boolean).sort().pop() || null;

/* ---------------- desenhar ---------------- */
function desenhar(): void {
  const F = bc.f, lista = filtrados(), porTipo = filtrados('tipo');
  const conta = (k: string) => porTipo.filter(f => tipoDe(f) === k).length;
  const opt = (v: string, l: string, atual: string) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(l)}</option>`;
  const algumFiltro = Object.values(F).some(Boolean);
  $('#bc-corpo').innerHTML = `
    ${bc.semMigracao ? `<div class="aviso-box warn small">Os tipos novos, as fotos da equipe, as coleções e as favoritas precisam da migração <code>db/studio-1.3.0_banco.sql</code>. Até lá, a galeria mostra as fotos de antes.</div>` : ''}
    <div class="seg bc-tipos" role="radiogroup" aria-label="Tipo">
      <button type="button" role="radio" aria-checked="${!F.tipo}" class="${!F.tipo ? 'on' : ''}" onclick="bcFiltro('tipo','')">Tudo <span class="n">${porTipo.length}</span></button>
      ${TIPOS.map(([k, l, i]) => `<button type="button" role="radio" aria-checked="${F.tipo === k}" class="${F.tipo === k ? 'on' : ''}" onclick="bcFiltro('tipo','${k}')">${ic(i)} ${esc(l)} <span class="n">${conta(k)}</span></button>`).join('')}
    </div>
    <div class="ferramentas bc-ferr">
      <div class="fld busca"><label for="bc-q">Buscar</label><input id="bc-q" type="search" value="${esc(F.q)}" placeholder="UTI, microscópio, equipe, EEG" oninput="bcBusca(this.value)" autocomplete="off"></div>
      <div class="fld"><label for="bc-tema">Tema</label><select id="bc-tema" onchange="bcFiltro('tema', this.value)">${opt('', 'Todos', F.tema)}${bc.temas.map(t => opt(t.chave, t.nome, F.tema)).join('')}</select></div>
      <div class="fld"><label for="bc-origem">Origem</label><select id="bc-origem" onchange="bcFiltro('origem', this.value)">${opt('', 'Todas', F.origem)}${Object.entries(ORIGENS).map(([k, l]) => opt(k, l, F.origem)).join('')}</select></div>
      <div class="fld"><label for="bc-orient">Orientação</label><select id="bc-orient" onchange="bcFiltro('orientacao', this.value)">${ORIENT.map(([k, l]) => opt(k, l, F.orientacao)).join('')}</select></div>
      <div class="fld"><label for="bc-col">Coleção</label><select id="bc-col" onchange="bcFiltro('colecao', this.value)">${opt('', 'Todas', F.colecao)}${opt('favoritas', 'Minhas favoritas', F.colecao)}
        ${bc.colecoes.map(c => opt(c.id, c.nome, F.colecao)).join('')}</select></div>
      <span class="total" aria-live="polite"><b>${lista.length}</b> ${lista.length === 1 ? 'item' : 'itens'}</span>
    </div>
    <div class="bc-fams" role="radiogroup" aria-label="Família de cor">
      <span class="rotulo">Família ${dica('A família de cor da marca: a paleta em que a foto foi aprovada ou, sem ela, a do tema.')}</span>
      ${FAMILIAS.map(([k, n]) => `<button type="button" role="radio" class="ft-pal f-${k}${F.familia === k ? ' on' : ''}" aria-checked="${F.familia === k}" title="${esc(n)}" aria-label="${esc(n)}" onclick="bcFiltro('familia','${F.familia === k ? '' : k}')"><span></span></button>`).join('')}
      ${algumFiltro ? '<button class="btn ghost mini" onclick="bcLimpar()">Limpar filtros</button>' : ''}
    </div>
    ${F.colecao && F.colecao !== 'favoritas' ? colecaoCab(F.colecao) : ''}
    ${lista.length ? `<div class="bc-mosaico">${lista.slice(0, bc.mostrar).map(cartao).join('')}</div>
      ${lista.length > bc.mostrar ? `<div class="bc-mais"><button class="btn ghost" onclick="bcMais()">Mostrar mais ${Math.min(PAGINA, lista.length - bc.mostrar)}</button></div>` : ''}`
      : `<div class="vazio"><p>${bc.itens.length ? 'Nada com esses filtros.' : 'O banco ainda está vazio. O que for aprovado na avaliação aparece aqui.'}</p>
        ${algumFiltro ? '<button class="btn ghost" onclick="bcLimpar()">Limpar filtros</button>' : `<a class="btn ghost" href="#/banco/avaliar">Abrir a avaliação</a>`}</div>`}`;
}
function colecaoCab(id: string): string {
  const c = bc.colecoes.find(x => x.id === id); if (!c) return '';
  const pode = c.criado_por === meuRegistro() || podeGerirStudio();
  return `<div class="bc-col-cab card"><div><h3>${esc(c.nome)}</h3>${c.descricao ? `<p class="small muted">${esc(c.descricao)}</p>` : ''}</div>
    ${pode ? `<button class="btn ghost mini" onclick="bcApagarColecao('${esc(c.id)}')">${ic('trash')} Apagar a coleção</button>` : ''}</div>`;
}
function cartao(f: Item): string {
  const t = tipoDe(f), src = verDe(f, 640), fav = bc.favs.has(f.id), uso = diasDesde(ultimoUso(f.id));
  const ar = f.largura && f.altura ? `aspect-ratio:${f.largura}/${f.altura};` : '';
  const midia = t === 'audio'
    ? `<div class="bc-audio f-${familiaDe(f)}">${ic('musica')}<b>${esc(f.descricao)}</b>${f.duracao ? `<span>${seg(f.duracao)}</span>` : ''}</div>`
    : src ? `<img loading="lazy" src="${esc(src)}" alt="${esc(f.descricao)}" style="${ar}"${t === 'icone' ? ' class="bc-icone"' : ''} onerror="bcImgFalhou(this, '${esc(f.id)}')">`
    : `<div class="bc-sem f-${familiaDe(f)}" style="${ar || 'aspect-ratio:4/5;'}">${ic(TIPOS.find(x => x[0] === t)?.[2] || 'imagem')}</div>`;
  return `<figure class="bc-item${t === 'icone' ? ' bc-item-icone' : ''}">
    <button type="button" class="bc-abre" onclick="bcDetalhe('${esc(f.id)}')" aria-label="${esc(f.descricao)}">${midia}</button>
    ${t === 'video' ? `<span class="bc-selo">${ic('play')} ${esc(seg(f.duracao))}</span>` : ''}
    ${uso != null && uso <= RECENTE_DIAS ? `<span class="bc-selo bc-recente" title="Saiu numa publicação há ${uso} ${uso === 1 ? 'dia' : 'dias'}">usada há ${uso} d</span>` : ''}
    <button type="button" class="bc-fav${fav ? ' on' : ''}" aria-pressed="${fav}" aria-label="${fav ? 'Tirar das favoritas' : 'Pôr nas favoritas'}" title="${fav ? 'Tirar das favoritas' : 'Favorita'}"
      onclick="bcFav('${esc(f.id)}')"${bc.semMigracao ? ' hidden' : ''}>${ic('coracao')}</button>
    <figcaption class="bc-cred">${esc(f.autor || ORIGENS[f.banco] || '')}${f.autor && ORIGENS[f.banco] ? ` · ${esc(ORIGENS[f.banco])}` : ''}</figcaption>
  </figure>`;
}

/* a imagem que não abriu (o endereço do banco mudou, a rede caiu): o lugar dela, na cor da família */
export function bcImgFalhou(img: HTMLImageElement, id: string): void {
  const f = bc.itens.find(x => x.id === id); if (!f || img.dataset.falhou) return;
  img.dataset.falhou = '1';
  const d = document.createElement('div');
  d.className = `bc-sem f-${familiaDe(f)}`; d.style.cssText = img.getAttribute('style') || 'aspect-ratio:4/5;';
  d.innerHTML = `${ic(TIPOS.find(x => x[0] === tipoDe(f))?.[2] || 'imagem')}<span class="small">${esc(f.descricao)}</span>`;
  img.replaceWith(d);
}

/* ---------------- os filtros ---------------- */
export function bcFiltro(k: keyof typeof bc.f, v: string): void { bc.f[k] = v; bc.mostrar = PAGINA; desenhar(); }
let tBusca = 0;
export function bcBusca(v: string): void {
  bc.f.q = v; clearTimeout(tBusca);
  tBusca = window.setTimeout(() => { desenhar(); const e = $('#bc-q') as HTMLInputElement; if (e){ e.focus(); e.setSelectionRange(e.value.length, e.value.length); } }, 220);
}
export function bcLimpar(): void { bc.f = { tipo: '', tema: '', familia: '', orientacao: '', origem: '', colecao: '', q: '' }; desenhar(); }
export function bcMais(): void { bc.mostrar += PAGINA; desenhar(); }

/* ---------------- favoritas e coleções ---------------- */
export async function bcFav(id: string): Promise<void> {
  const reg = meuRegistro(); if (reg == null) return;
  const on = bc.favs.has(id);
  const q = on ? sb.from('foto_favoritas').delete().eq('registro', reg).eq('foto_id', id) : sb.from('foto_favoritas').insert({ registro: reg, foto_id: id });
  const { error } = await q;
  if (error) return toast('Não salvou: ' + error.message, true);
  on ? bc.favs.delete(id) : bc.favs.add(id);
  if (document.querySelector('#modal.open #bc-det')) detalhe(id); else desenhar();
}
export async function bcColecaoItem(colecao: string, id: string, on: boolean): Promise<void> {
  const { error } = on ? await sb.from('foto_colecao_itens').insert({ colecao_id: colecao, foto_id: id, posto_por: meuRegistro() })
    : await sb.from('foto_colecao_itens').delete().eq('colecao_id', colecao).eq('foto_id', id);
  if (error) return toast('Não salvou: ' + error.message, true);
  bc.colItens = on ? [...bc.colItens, { colecao_id: colecao, foto_id: id }] : bc.colItens.filter(x => !(x.colecao_id === colecao && x.foto_id === id));
  toast(on ? `Na coleção ${bc.colecoes.find(c => c.id === colecao)?.nome || ''}.` : 'Saiu da coleção.');
}
export async function bcNovaColecao(id: string): Promise<void> {
  const el = $('#bc-col-nova') as HTMLInputElement, nome = el?.value.trim();
  if (!nome) return toast('Dê um nome à coleção.', true);
  const { data, error } = await sb.from('foto_colecoes').insert({ nome, criado_por: meuRegistro() }).select('id,nome,descricao,criado_por').single();
  if (error || !data) return toast('A coleção não foi criada: ' + (error?.message || ''), true);
  bc.colecoes = [...bc.colecoes, data as Colecao].sort((a, b) => a.nome.localeCompare(b.nome));
  await bcColecaoItem((data as Colecao).id, id, true);
  detalhe(id);
}
export async function bcApagarColecao(id: string): Promise<void> {
  const c = bc.colecoes.find(x => x.id === id); if (!c) return;
  if (!await confirma(`Apagar a coleção ${c.nome}? Os itens continuam no banco.`, 'Apagar')) return;
  const { error } = await sb.from('foto_colecoes').delete().eq('id', id);
  if (error) return toast('Não apagou: ' + error.message, true);
  bc.colecoes = bc.colecoes.filter(x => x.id !== id); bc.colItens = bc.colItens.filter(x => x.colecao_id !== id);
  bc.f.colecao = ''; toast('Coleção apagada.'); desenhar();
}

/* ---------------- o detalhe ---------------- */
export function bcDetalhe(id: string): void { detalhe(id); }
function detalhe(id: string): void {
  const f = bc.itens.find(x => x.id === id); if (!f) return;
  const t = tipoDe(f), src = verDe(f, 1600), fav = bc.favs.has(f.id), usos = bc.usos[f.id] || [], gestao = podeGerirStudio();
  const midiaSrc = t === 'video' || t === 'audio' ? (f.banco === 'propria' ? bc.assinadas[f.id] : f.midia) : null;
  const ver = t === 'video' ? `<video controls preload="metadata" ${src ? `poster="${esc(src)}"` : ''} src="${esc(midiaSrc || '')}"></video>`
    : t === 'audio' ? `<div class="bc-audio grande f-${familiaDe(f)}">${ic('musica')}<b>${esc(f.descricao)}</b></div><audio controls preload="metadata" src="${esc(midiaSrc || '')}"></audio>`
    : src ? `<img src="${esc(src)}" alt="${esc(f.descricao)}"${t === 'icone' ? ' class="bc-icone"' : ''}>` : '';
  const ultimo = diasDesde(ultimoUso(f.id));
  const medidas = [f.largura && f.altura ? `${f.largura} × ${f.altura}` : '', f.orientacao ? ({ retrato: 'retrato', paisagem: 'paisagem', quadrado: 'quadrado' } as Record<string, string>)[f.orientacao] : '',
    f.duracao ? seg(f.duracao) : ''].filter(Boolean).join(', ');
  const fonte = paginaDe(f);
  abreModal(`<div class="bc-det" id="bc-det">
    <div class="bc-det-ver">${ver}</div>
    <div class="bc-det-lado">
      <h3>${esc(f.descricao)}</h3>
      ${ultimo != null && ultimo <= RECENTE_DIAS ? `<div class="aviso-box warn small">Saiu numa publicação há ${ultimo} ${ultimo === 1 ? 'dia' : 'dias'}. Evite repetir em seguida.</div>` : ''}
      ${spec([['Tipo', esc(TIPOS.find(x => x[0] === t)?.[1].replace(/s$/, '').replace('Ilustrações e 3D', 'Ilustração ou 3D') || t)],
        ['Tema', esc(temaDe(f.tema).nome)], ['Família', `<span class="bc-fam-pill f-${familiaDe(f)}"><span></span>${esc(FAMILIAS.find(x => x[0] === familiaDe(f))?.[1] || '')}</span>`],
        ['Tags', (f.tags || []).map(x => `<span class="chip mini">${esc(x)}</span>`).join(' ') || '—'],
        ['Autor', esc(f.autor || '—')], ['Origem e licença', `${esc(ORIGENS[f.banco] || f.banco)}${f.licenca ? ', ' + esc(f.licenca) : ''}`],
        medidas ? ['Medidas', esc(medidas)] : null,
        f.cor ? ['Cor dominante', `<span class="bc-cor" style="background:${esc(f.cor)}"></span> ${esc(f.cor)}`] : null,
        f.banco === 'propria' ? ['Quem aparece', esc(CONSENT[f.consentimento || 'nao_sei'] || '—') + (f.publica ? ' · <b>vai para fora</b>' : ' · só no Studio')] : null,
        ['No banco desde', esc(fmtD(f.decidida_em) || '—')]])}
      <h4 class="bc-det-tit">Usada em</h4>
      ${usos.length ? `<ul class="bc-usos">${usos.sort((a, b) => String(b.data || '').localeCompare(String(a.data || ''))).map(u => `<li>
        <a href="#/${esc(u.codigo)}" onclick="fechaModal()">${esc(u.codigo)}</a> ${esc(u.titulo)} <span class="small muted">${u.data ? esc(fmtD(u.data)) : esc(u.status)}</span></li>`).join('')}</ul>`
        : '<p class="small muted">Ainda em nenhuma publicação.</p>'}
      ${bc.semMigracao ? '' : `<h4 class="bc-det-tit">Coleções</h4>
      <div class="bc-det-cols">${bc.colecoes.map(c => { const on = bc.colItens.some(x => x.colecao_id === c.id && x.foto_id === f.id);
        return `<label class="cr-chave"><input type="checkbox" ${on ? 'checked' : ''} onchange="bcColecaoItem('${esc(c.id)}','${esc(f.id)}',this.checked)"> ${esc(c.nome)}</label>`; }).join('')}
        <div class="bc-col-nova"><label class="sr" for="bc-col-nova">Nova coleção</label><input id="bc-col-nova" placeholder="Nova coleção: Cybathlon 2026"
          onkeydown="if(event.key==='Enter')bcNovaColecao('${esc(f.id)}')"><button class="btn ghost mini" onclick="bcNovaColecao('${esc(f.id)}')">${ic('plus')} Criar</button></div></div>`}
      <div class="acts bc-det-acoes">
        ${bc.semMigracao ? '' : `<button class="btn ghost mini${fav ? ' on' : ''}" aria-pressed="${fav}" onclick="bcFav('${esc(f.id)}')">${ic('coracao')} ${fav ? 'Favorita' : 'Pôr nas favoritas'}</button>`}
        ${fonte && f.banco !== 'propria' ? `<a class="btn ghost mini" href="${esc(fonte)}" target="_blank" rel="noopener">${ic('externo')} Abrir no ${esc(ORIGENS[f.banco] || 'banco')}</a>` : ''}
        ${f.banco !== 'propria' || f.publica ? `<button class="btn ghost mini" onclick="bcCopiarLink('${esc(f.id)}')">${ic('copy')} Copiar o link</button>` : ''}
        <button class="btn ghost mini" onclick="bcBaixar('${esc(f.id)}')">${ic('down')} Baixar</button>
        ${gestao ? `<button class="btn ghost mini" onclick="bcEditar('${esc(f.id)}')">${ic('pencil')} Editar</button>` : ''}
        ${gestao && f.banco === 'propria' ? (f.publica
          ? `<button class="btn ghost mini" onclick="bcFora('${esc(f.id)}', false)">Tirar de fora</button>`
          : `<button class="btn ghost mini" onclick="bcFora('${esc(f.id)}', true)" ${(f.consentimento || 'nao_sei') === 'nao_sei' ? 'disabled title="Sem saber se quem aparece autorizou, não sai do Studio"' : ''}>${ic('externo')} Levar para fora</button>`) : ''}
        ${gestao ? `<button class="btn ghost mini" onclick="bcTirar('${esc(f.id)}')">${ic('trash')} Tirar do banco</button>` : ''}
      </div>
    </div></div>`, 'largo');
}

/* o link e o arquivo: o do banco de origem; o das da equipe, assinado */
export function bcCopiarLink(id: string): void {
  const f = bc.itens.find(x => x.id === id); if (!f) return;
  const u = tipoDe(f) === 'video' || tipoDe(f) === 'audio' ? f.midia || f.imagem : f.imagem ? comLargura(f.imagem, 2400) : paginaDe(f);
  if (u) copiar(u);
}
export async function bcBaixar(id: string): Promise<void> {
  const f = bc.itens.find(x => x.id === id); if (!f) return;
  let url: string | null | undefined;
  if (f.banco === 'propria' && f.arquivo){
    const { data, error } = await sb.storage.from('banco').createSignedUrl(f.arquivo, 600, { download: f.arquivo.split('/').pop() });
    if (error) return toast('Não deu para baixar: ' + error.message, true);
    url = data?.signedUrl;
  } else url = tipoDe(f) === 'video' || tipoDe(f) === 'audio' ? f.midia : f.imagem ? comLargura(f.imagem, 4000) : null;
  if (!url) return toast(`Este item ainda não tem o arquivo. Abra no ${ORIGENS[f.banco] || 'banco'} e baixe de lá.`, true);
  if (f.banco === 'unsplash' && state.studioCfg?.unsplash_chave)
    fetch(`https://api.unsplash.com/photos/${encodeURIComponent(f.banco_id)}/download?client_id=${encodeURIComponent(state.studioCfg.unsplash_chave)}`).catch(() => {});
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = '';
  document.body.appendChild(a); a.click(); a.remove();
}

/* ---------------- a gestão: editar, levar para fora, tirar ---------------- */
export function bcEditar(id: string): void {
  const f = bc.itens.find(x => x.id === id); if (!f) return;
  abreModal(`<h3>${ic('pencil')} Editar</h3>
    <div class="fld"><label for="bc-e-d">Descrição</label><input id="bc-e-d" value="${esc(f.descricao)}"></div>
    <div class="fld"><label for="bc-e-t">Tema</label><select id="bc-e-t"><option value="">Sem tema</option>${bc.temas.map(t => `<option value="${esc(t.chave)}"${t.chave === f.tema ? ' selected' : ''}>${esc(t.nome)}</option>`).join('')}</select></div>
    <div class="fld"><label for="bc-e-tags">Tags, separadas por vírgula</label><input id="bc-e-tags" value="${esc((f.tags || []).join(', '))}"></div>
    <div class="fld"><label for="bc-e-a">Autor</label><input id="bc-e-a" value="${esc(f.autor || '')}"></div>
    ${f.banco === 'propria' ? `<fieldset class="fld"><legend class="small">Quem aparece</legend>${Object.entries(CONSENT).map(([k, l]) =>
      `<label class="cr-chave"><input type="radio" name="bc-e-c" value="${k}" ${(f.consentimento || 'nao_sei') === k ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</fieldset>` : ''}
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="bcDetalhe('${esc(f.id)}')">Cancelar</button>
      <button class="btn solid" onclick="bcSalvar('${esc(f.id)}')">Salvar</button></div>`);
}
export async function bcSalvar(id: string): Promise<void> {
  const f = bc.itens.find(x => x.id === id); if (!f) return;
  const v = (s: string) => ($(s) as HTMLInputElement).value;
  const tags = v('#bc-e-tags').split(',').map(x => x.trim()).filter(Boolean);
  const p = { id, descricao: v('#bc-e-d'), tema: v('#bc-e-t') || null, tags, autor: v('#bc-e-a') };
  const { data, error } = await sb.rpc('foto_salvar', { p });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não salvou'), true);
  Object.assign(f, { descricao: p.descricao.trim() || f.descricao, tema: p.tema, tags: [...new Set(tags)].slice(0, 12), autor: p.autor.trim() || null });
  const c = (document.querySelector('input[name="bc-e-c"]:checked') as HTMLInputElement)?.value;
  if (f.banco === 'propria' && c && c !== (f.consentimento || 'nao_sei')){
    const { data: d2, error: e2 } = await sb.rpc('foto_consentimento_definir', { p_foto: id, p_consentimento: c });
    if (e2 || d2?.status !== 'ok') return toast(motivoRPC(d2, e2, 'O consentimento não foi salvo'), true);
    f.consentimento = c; if (c === 'nao_sei'){ f.publica = false; f.imagem = null; }
  }
  toast('Salvo.'); detalhe(id); desenhar();
}
export async function bcFora(id: string, levar: boolean): Promise<void> {
  const f = bc.itens.find(x => x.id === id); if (!f || !f.arquivo) return;
  if (!levar){
    if (!await confirma('A foto sai do brand e do site (a função pública deixa de devolvê-la). No Studio, ela continua.', 'Tirar de fora')) return;
    const { data, error } = await sb.rpc('foto_publicar_fora', { p_foto: id, p_imagem: null });
    if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não saiu de fora'), true);
    if (f.imagem){ const cam = f.imagem.split('/banco-publico/')[1]; if (cam) sb.storage.from('banco-publico').remove([decodeURIComponent(cam)]).catch(() => {}); }
    f.publica = false; f.imagem = null; toast('Agora só no Studio.'); detalhe(id); return;
  }
  if (!await confirma('Levar para fora? A foto fica pública: o brand, o site e o Claude passam a vê-la, com o autor e a licença.', 'Levar para fora')) return;
  const { data: blob, error: e1 } = await sb.storage.from('banco').download(f.arquivo);
  if (e1 || !blob) return toast('Não deu para copiar o arquivo: ' + (e1?.message || ''), true);
  const cam = f.arquivo.replace(/^equipe\//, '');
  const { error: e2 } = await sb.storage.from('banco-publico').upload(cam, blob, { contentType: blob.type || 'image/jpeg', upsert: true, cacheControl: '31536000' });
  if (e2) return toast('Não deu para copiar o arquivo: ' + e2.message, true);
  const url = sb.storage.from('banco-publico').getPublicUrl(cam).data.publicUrl;
  const { data, error } = await sb.rpc('foto_publicar_fora', { p_foto: id, p_imagem: url });
  if (error || data?.status !== 'ok'){
    sb.storage.from('banco-publico').remove([cam]).catch(() => {});
    return toast(data?.status === 'sem_consentimento' ? 'Sem saber se quem aparece autorizou, não sai do Studio.' : motivoRPC(data, error, 'Não foi para fora'), true);
  }
  f.publica = true; f.imagem = url; toast('A foto foi para fora: o brand e o site já a veem.'); detalhe(id);
}
export async function bcTirar(id: string): Promise<void> {
  if (!await confirma('O item sai do banco e do criador. As publicações que já o usam não mudam.', 'Tirar do banco')) return;
  const { data, error } = await sb.rpc('foto_status_definir', { p_foto: id, p_status: 'descartada' });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não saiu do banco'), true);
  bc.itens = bc.itens.filter(x => x.id !== id); fechaModal(); toast('Saiu do banco.'); desenhar();
}

/* ============================================================
   ENVIAR DA EQUIPE
   O arquivo sobe para o bucket privado "banco" (equipe/<envio>/<nome>);
   as medidas, a duração e a cor dominante saem do próprio arquivo; o
   autor e o consentimento de quem aparece, do formulário. Vai para a
   avaliação, como o resto.
   ============================================================ */
const LIMITE: Record<string, number> = { image: 25, video: 200, audio: 50 };
export function bcEnviar(): void {
  if (bc.semMigracao) return toast('Enviar da equipe precisa da migração db/studio-1.3.0_banco.sql.', true);
  bc.envio = [];
  abreModal(`<h3>${ic('subir')} Enviar da equipe</h3>
    <p class="small muted">Fotos, vídeos, ilustrações, áudios ou logos de parceiros feitos pela equipe. Ficam só no Studio, num espaço privado, e passam pela avaliação. A gestão pode levar uma foto para fora (o brand, o site) quando quem aparece autorizou.</p>
    <label class="bc-solta" id="bc-solta" ondragover="event.preventDefault();this.classList.add('on')" ondragleave="this.classList.remove('on')"
      ondrop="event.preventDefault();this.classList.remove('on');bcArquivos(event.dataTransfer.files)">
      <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/svg+xml,video/mp4,video/quicktime,audio/mpeg,audio/wav,audio/x-wav,audio/mp4" hidden onchange="bcArquivos(this.files)">
      ${ic('subir')} <span>Arraste os arquivos ou <u>escolha</u>. JPEG, PNG, WebP, SVG (até 25 MB), MP4 ou MOV (até 200 MB), MP3, WAV ou M4A (até 50 MB).</span></label>
    <ul class="bc-envio" id="bc-envio"></ul>
    <div class="fld"><label for="bc-en-tipo">O que é</label><select id="bc-en-tipo">
      <option value="">Pelo arquivo: foto, vídeo ou áudio</option><option value="ilustracao">Ilustração ou 3D</option><option value="marca">Logo ou marca de parceiro</option></select></div>
    <fieldset class="fld" id="bc-en-cons"><legend class="small">Quem aparece nas fotos e nos vídeos ${dica('Obrigatório para fotos e vídeos. Sem a autorização de quem aparece, o item fica só no Studio e nunca vai para o brand ou o site.')}</legend>
      ${Object.entries(CONSENT).map(([k, l]) => `<label class="cr-chave"><input type="radio" name="bc-en-c" value="${k}"> ${esc(l)}</label>`).join('')}</fieldset>
    <div class="fld"><label for="bc-en-desc">Descrição ${dica('Vale para todos os arquivos deste envio. Sem descrição, usa o nome do arquivo.')}</label><input id="bc-en-desc" placeholder="A bancada do LABBIO"></div>
    <div class="fld"><label for="bc-en-tema">Tema</label><select id="bc-en-tema"><option value="">Sem tema</option>${bc.temas.map(t => `<option value="${esc(t.chave)}">${esc(t.nome)}</option>`).join('')}</select></div>
    <div class="fld"><label for="bc-en-tags">Tags, separadas por vírgula</label><input id="bc-en-tags" placeholder="LABBIO, bancada, EEG"></div>
    <div class="fld"><label for="bc-en-autor">Autor</label><input id="bc-en-autor" value="${esc(state.perfil?.nome || '')}"></div>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" id="bc-en-ok" onclick="bcEnviarOk()" disabled>Enviar para a avaliação</button></div>`, 'largo');
}
export function bcArquivos(lista: FileList | null): void {
  for (const a of Array.from(lista || [])){
    const g = a.type.split('/')[0];
    if (!LIMITE[g]){ toast(`${a.name}: esse tipo de arquivo não entra.`, true); continue; }
    if (a.size > LIMITE[g] * 1048576){ toast(`${a.name}: tem ${(a.size / 1048576).toFixed(0)} MB; o limite é ${LIMITE[g]} MB.`, true); continue; }
    if (bc.envio.length >= 50){ toast('No máximo 50 arquivos por envio.', true); break; }
    if (!bc.envio.some(x => x.name === a.name && x.size === a.size)) bc.envio.push(a);
  }
  const ul = $('#bc-envio');
  if (ul) ul.innerHTML = bc.envio.map((a, i) => `<li>${ic(a.type.startsWith('video') ? 'filme' : a.type.startsWith('audio') ? 'musica' : 'imagem')}
    <span>${esc(a.name)}</span><span class="small muted">${(a.size / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB</span>
    <button class="icon-btn" aria-label="Tirar ${esc(a.name)}" onclick="bcTiraArquivo(${i})">${ic('x')}</button></li>`).join('');
  const ok = $('#bc-en-ok') as HTMLButtonElement; if (ok){ ok.disabled = !bc.envio.length; ok.textContent = bc.envio.length ? `Enviar ${bc.envio.length} para a avaliação` : 'Enviar para a avaliação'; }
}
export function bcTiraArquivo(i: number): void { bc.envio.splice(i, 1); bcArquivos(null); }
const legivel = (nome: string) => { const s = nome.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Da equipe'; };
export const nomeLimpo = (nome: string) => {
  const m = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/^(.*?)(\.[a-z0-9]+)?$/);
  const base = (m?.[1] || 'arquivo').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'arquivo';
  return base + (m?.[2] || '');
};
/* as medidas, a duração e a cor dominante, do próprio arquivo */
export async function medir(a: File): Promise<{ largura?: number; altura?: number; duracao?: number; cor?: string }> {
  const url = URL.createObjectURL(a);
  try {
    if (a.type.startsWith('image/')){
      const img = await new Promise<HTMLImageElement>((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = falha; i.src = url; });
      const c = document.createElement('canvas'); c.width = 16; c.height = 16;
      const x = c.getContext('2d'); let cor: string | undefined;
      if (x){ x.drawImage(img, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0;
        for (let k = 0; k < d.length; k += 4){ r += d[k]; g += d[k + 1]; b += d[k + 2]; }
        const n = d.length / 4, h = (v: number) => Math.round(v / n).toString(16).padStart(2, '0'); cor = `#${h(r)}${h(g)}${h(b)}`.toUpperCase(); }
      return { largura: img.naturalWidth || undefined, altura: img.naturalHeight || undefined, cor };
    }
    const el = document.createElement(a.type.startsWith('video/') ? 'video' : 'audio');
    el.preload = 'metadata';
    await new Promise<void>(ok => { el.onloadedmetadata = () => ok(); el.onerror = () => ok(); el.src = url; setTimeout(ok, 4000); });
    const v = el as HTMLVideoElement;
    return { largura: v.videoWidth || undefined, altura: v.videoHeight || undefined, duracao: isFinite(el.duration) ? Math.round(el.duration * 10) / 10 : undefined };
  } catch { return {}; }
  finally { URL.revokeObjectURL(url); }
}
export async function bcEnviarOk(): Promise<void> {
  const tipoForcado = ($('#bc-en-tipo') as HTMLSelectElement).value;
  const cons = (document.querySelector('input[name="bc-en-c"]:checked') as HTMLInputElement)?.value || '';
  const tipos = bc.envio.map(a => tipoForcado || (a.type.startsWith('video') ? 'video' : a.type.startsWith('audio') ? 'audio' : 'foto'));
  if (tipos.some(t => t === 'foto' || t === 'video') && !cons) return toast('Diga se aparece alguém nas fotos e nos vídeos, e se autorizou.', true);
  const v = (s: string) => ($(s) as HTMLInputElement).value.trim();
  const desc = v('#bc-en-desc'), tema = v('#bc-en-tema'), autor = v('#bc-en-autor');
  const tags = v('#bc-en-tags').split(',').map(x => x.trim()).filter(Boolean);
  const b = $('#bc-en-ok') as HTMLButtonElement; b.disabled = true;
  const lote = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  const itens: Record<string, unknown>[] = [], subidos: string[] = [];
  for (const [i, a] of bc.envio.entries()){
    b.textContent = `Subindo ${i + 1} de ${bc.envio.length}…`;
    const cam = `equipe/${lote}/${String(i + 1).padStart(2, '0')}-${nomeLimpo(a.name)}`;
    const { error } = await sb.storage.from('banco').upload(cam, a, { contentType: a.type, cacheControl: '31536000' });
    if (error){ toast(`${a.name} não subiu: ${error.message}`, true); continue; }
    subidos.push(cam);
    itens.push({ arquivo: cam, tipo: tipos[i], descricao: desc || legivel(a.name), tema: tema || null, tags, autor: autor || null,
      consentimento: ['foto', 'video'].includes(tipos[i]) ? cons : (cons || null), ...(await medir(a)) });
  }
  if (!itens.length){ b.disabled = false; b.textContent = 'Enviar para a avaliação'; return; }
  const { data, error } = await sb.rpc('fotos_enviar', { p_itens: itens });
  if (error || data?.status !== 'ok'){
    sb.storage.from('banco').remove(subidos).catch(() => {});
    b.disabled = false; b.textContent = 'Enviar para a avaliação';
    return toast(motivoRPC(data, error, 'O envio não entrou'), true);
  }
  fechaModal();
  bc.fila += data.novas || 0;
  toast(`${data.novas} ${data.novas === 1 ? 'item foi' : 'itens foram'} para a avaliação.`);
  $('#main').innerHTML = topo() + '<div id="bc-corpo" class="bc-tela"></div>'; desenhar();
}

/* ============================================================
   BUSCAR NOS BANCOS (admin)
   Cada banco pela sua API, com a chave das configurações; o Iconify
   não pede chave e só traz conjuntos de licença aberta. O que for
   marcado vai para a avaliação, com o tipo, as medidas, a duração e o
   endereço do arquivo no CDN do banco.
   ============================================================ */
export interface Achado { banco: string; banco_id: string; tipo: string; pagina?: string; imagem?: string; midia?: string; mini: string;
  descricao: string; autor?: string | null; licenca?: string; largura?: number; altura?: number; duracao?: number; tags?: string[] }
export const FONTES: [string, string, string | null][] = [['unsplash', 'Unsplash (fotos)', 'unsplash_chave'], ['pexels', 'Pexels (fotos)', 'pexels_chave'],
  ['pexels-video', 'Pexels (vídeos)', 'pexels_chave'], ['pixabay', 'Pixabay (fotos)', 'pixabay_chave'], ['pixabay-ilustracao', 'Pixabay (ilustrações)', 'pixabay_chave'],
  ['pixabay-video', 'Pixabay (vídeos)', 'pixabay_chave'], ['iconify', 'Iconify (ícones)', null]];
export const ICONIFY_SETS: Record<string, string> = { lucide: 'ISC (Lucide)', tabler: 'MIT (Tabler Icons)', ph: 'MIT (Phosphor)' };
const chave = (k: string | null) => k ? (state.studioCfg as Record<string, string> | null)?.[k] || '' : 'livre';

export function bcBuscar(): void {
  if (!souAdmin()) return;
  const B = bc.busca;
  if (!chave(FONTES.find(f => f[0] === B.fonte)?.[2] ?? null)) B.fonte = 'iconify';
  abreModal(`<h3>${ic('lupa')} Buscar nos bancos</h3>
    <div class="ft-busca-linha">
      <div class="fld"><label for="bc-b-fonte">Banco</label><select id="bc-b-fonte" onchange="bcFonte(this.value)">${FONTES.map(([k, l, c]) =>
        `<option value="${k}"${B.fonte === k ? ' selected' : ''}${chave(c) ? '' : ' disabled'}>${esc(l)}${chave(c) ? '' : ' (sem chave)'}</option>`).join('')}</select></div>
      <div class="fld cresce"><label for="bc-b-q">Termo</label><input id="bc-b-q" placeholder="Em inglês rende mais: brain scan, lab" value="${esc(B.q)}" onkeydown="if(event.key==='Enter')bcBuscarIr(1)"></div>
      <button class="btn ghost" onclick="bcBuscarIr(1)">Buscar</button></div>
    ${FONTES.some(([, , c]) => !chave(c)) ? `<p class="mini muted">As chaves do Unsplash, do Pexels e do Pixabay ficam em <a href="#/config/contas" onclick="fechaModal()">Configurações › Contas</a>.</p>` : ''}
    <div id="bc-b-res" class="ft-bres"></div>
    <div class="ft-busca-pe">
      <div class="fld"><label for="bc-b-tema">Tema</label><select id="bc-b-tema"><option value="">Sem tema</option>${bc.temas.map(t => `<option value="${esc(t.chave)}">${esc(t.nome)}</option>`).join('')}</select></div>
      <div class="fld cresce"><label for="bc-b-tags">Tags, separadas por vírgula</label><input id="bc-b-tags" placeholder="laboratório, EEG"></div>
    </div>
    <details class="bc-link"><summary class="small">Áudio, vídeo ou imagem por link (com a licença)</summary>
      <div class="fld"><label for="bc-l-url">Endereço do arquivo</label><input id="bc-l-url" type="url" placeholder="https://…/trilha.mp3"></div>
      <div class="ft-busca-pe"><div class="fld"><label for="bc-l-tipo">Tipo</label><select id="bc-l-tipo">${TIPOS.filter(t => t[0] !== 'icone').map(([k, l]) => `<option value="${k}"${k === 'audio' ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="fld cresce"><label for="bc-l-lic">Licença</label><input id="bc-l-lic" placeholder="CC BY 4.0, uso comercial livre…"></div></div>
      <div class="ft-busca-pe"><div class="fld cresce"><label for="bc-l-desc">Descrição</label><input id="bc-l-desc" placeholder="Trilha calma, piano"></div>
        <div class="fld"><label for="bc-l-autor">Autor</label><input id="bc-l-autor"></div></div>
      <div class="acts"><button class="btn ghost mini" onclick="bcLinkOk()">Pôr para avaliar</button></div></details>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Fechar</button>
      <button class="btn solid" id="bc-b-ok" onclick="bcBuscarOk()" disabled>Pôr para avaliar</button></div>`, 'largo');
  if (B.res.length) desenharAchados();
  setTimeout(() => ($('#bc-b-q') as HTMLInputElement)?.focus(), 30);
}
export function bcFonte(k: string): void { bc.busca.fonte = k; bc.busca.res = []; bc.busca.marcadas = new Set(); const r = $('#bc-b-res'); if (r) r.innerHTML = ''; }

/* cada banco, na sua língua: o pedido e a resposta trazida para Achado */
export async function buscarNaFonte(fonte: string, q: string, pagina: number): Promise<{ res: Achado[]; total: number }> {
  const e = encodeURIComponent(q);
  const pedir = async (url: string, op?: RequestInit) => { const r = await fetch(url, op);
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'a chave foi recusada' : 'o banco respondeu ' + r.status); return r.json(); };
  if (fonte === 'unsplash'){
    const j = await pedir(`https://api.unsplash.com/search/photos?query=${e}&per_page=24&page=${pagina}&content_filter=high&client_id=${encodeURIComponent(chave('unsplash_chave'))}`);
    return { total: j.total_pages || 1, res: (j.results || []).map((p: any) => ({ banco: 'unsplash', banco_id: p.id, tipo: 'foto', pagina: p.links?.html, imagem: p.urls?.raw, mini: p.urls?.small,
      descricao: p.alt_description || p.description || q, autor: p.user?.name || null, largura: p.width, altura: p.height })) };
  }
  if (fonte === 'pexels' || fonte === 'pexels-video'){
    const video = fonte === 'pexels-video';
    const j = await pedir(`https://api.pexels.com/${video ? 'videos' : 'v1'}/search?query=${e}&per_page=24&page=${pagina}`, { headers: { Authorization: chave('pexels_chave') } });
    const total = j.next_page ? pagina + 1 : pagina;
    if (!video) return { total, res: (j.photos || []).map((p: any) => ({ banco: 'pexels', banco_id: String(p.id), tipo: 'foto', pagina: p.url, imagem: p.src?.original, mini: p.src?.medium,
      descricao: p.alt || q, autor: p.photographer || null, largura: p.width, altura: p.height })) };
    return { total, res: (j.videos || []).map((v: any) => {
      const arq = [...(v.video_files || [])].filter((x: any) => x.file_type === 'video/mp4' && x.width).sort((a: any, b: any) => Math.abs(a.width - 1920) - Math.abs(b.width - 1920))[0];
      return { banco: 'pexels', banco_id: 'v' + v.id, tipo: 'video', pagina: v.url, imagem: v.image, midia: arq?.link, mini: v.image,
        descricao: (v.url || '').split('/').filter(Boolean).pop()?.replace(/-\d+$/, '').replace(/-/g, ' ') || q, autor: v.user?.name || null,
        largura: arq?.width || v.width, altura: arq?.height || v.height, duracao: v.duration };
    }) };
  }
  if (fonte.startsWith('pixabay')){
    const k = encodeURIComponent(chave('pixabay_chave'));
    if (fonte === 'pixabay-video'){
      const j = await pedir(`https://pixabay.com/api/videos/?key=${k}&q=${e}&per_page=24&page=${pagina}&safesearch=true`);
      return { total: Math.ceil((j.totalHits || 0) / 24) || 1, res: (j.hits || []).map((v: any) => { const m = v.videos?.medium || v.videos?.small || {};
        return { banco: 'pixabay', banco_id: 'v' + v.id, tipo: 'video', pagina: v.pageURL, imagem: m.thumbnail, midia: m.url, mini: m.thumbnail || v.videos?.tiny?.thumbnail,
          descricao: v.tags || q, autor: v.user || null, largura: m.width, altura: m.height, duracao: v.duration, tags: String(v.tags || '').split(',').map((x: string) => x.trim()).filter(Boolean) }; }) };
    }
    const ilus = fonte === 'pixabay-ilustracao';
    const j = await pedir(`https://pixabay.com/api/?key=${k}&q=${e}&image_type=${ilus ? 'illustration' : 'photo'}&per_page=24&page=${pagina}&safesearch=true`);
    return { total: Math.ceil((j.totalHits || 0) / 24) || 1, res: (j.hits || []).map((p: any) => ({ banco: 'pixabay', banco_id: String(p.id), tipo: ilus ? 'ilustracao' : 'foto',
      pagina: p.pageURL, imagem: p.webformatURL, mini: p.previewURL || p.webformatURL, descricao: p.tags || q, autor: p.user || null,
      largura: p.imageWidth, altura: p.imageHeight, tags: String(p.tags || '').split(',').map((x: string) => x.trim()).filter(Boolean) })) };
  }
  /* o Iconify: só os conjuntos de licença aberta */
  const j = await pedir(`https://api.iconify.design/search?query=${e}&limit=96&start=${(pagina - 1) * 96}&prefixes=${Object.keys(ICONIFY_SETS).join(',')}`);
  return { total: j.total > pagina * 96 ? pagina + 1 : pagina, res: (j.icons || []).map((id: string) => { const [pre, nome] = id.split(':');
    const svg = `https://api.iconify.design/${pre}/${nome}.svg`;
    return { banco: 'iconify', banco_id: id, tipo: 'icone', pagina: `https://icon-sets.iconify.design/${pre}/${nome}/`, imagem: svg, mini: svg,
      descricao: nome.replace(/-/g, ' '), autor: null, licenca: ICONIFY_SETS[pre] || 'Licença aberta' }; }) };
}
export async function bcBuscarIr(pagina: number): Promise<void> {
  const B = bc.busca, q = ($('#bc-b-q') as HTMLInputElement)?.value.trim(); if (!q) return;
  B.fonte = ($('#bc-b-fonte') as HTMLSelectElement).value; B.q = q; B.pagina = pagina; B.marcadas = new Set();
  $('#bc-b-res').innerHTML = '<div class="carregando"><span class="spin"></span> Buscando…</div>';
  try { const r = await buscarNaFonte(B.fonte, q, pagina); B.res = r.res; B.total = r.total; desenharAchados(); }
  catch (e){ $('#bc-b-res').innerHTML = `<div class="aviso-box err">A busca falhou: ${esc((e as Error).message)}.</div>`; }
}
function desenharAchados(): void {
  const B = bc.busca, el = $('#bc-b-res'); if (!el) return;
  el.innerHTML = B.res.length ? `<div class="cr-us-grade${B.fonte === 'iconify' ? ' bc-icones' : ''}">${B.res.map((f, i) => `
      <button type="button" class="cr-us-f ft-bf${B.marcadas.has(i) ? ' on' : ''}" aria-pressed="${B.marcadas.has(i)}" onclick="bcMarca(${i})" title="${esc(f.descricao)}">
        <img src="${esc(f.mini)}" alt="" loading="lazy"><span>${esc(f.tipo === 'video' ? seg(f.duracao) + ' · ' + (f.autor || '') : f.autor || f.descricao)}</span><i class="ft-bf-ok">${ic('check')}</i></button>`).join('')}</div>
    <div class="cr-us-pag">${B.pagina > 1 ? `<button class="btn ghost mini" onclick="bcBuscarIr(${B.pagina - 1})">Anteriores</button>` : ''}
      ${B.pagina < B.total ? `<button class="btn ghost mini" onclick="bcBuscarIr(${B.pagina + 1})">Mais</button>` : ''}</div>`
    : '<div class="vazio"><p>Nada com essa busca. Tente em inglês, ou mais genérico.</p></div>';
  const ok = $('#bc-b-ok') as HTMLButtonElement;
  if (ok){ ok.disabled = !B.marcadas.size; ok.textContent = B.marcadas.size ? `Pôr ${B.marcadas.size} para avaliar` : 'Pôr para avaliar'; }
}
export function bcMarca(i: number): void { const s = bc.busca.marcadas; s.has(i) ? s.delete(i) : s.add(i); desenharAchados(); }
async function porParaAvaliar(lista: Record<string, unknown>[]): Promise<void> {
  const { data, error } = await sb.rpc('fotos_adicionar', { p_fotos: lista });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não entraram'), true);
  fechaModal();
  const n = (data.novas || 0) + (data.reativadas || 0), r = data.repetidas || 0;
  bc.fila += n;
  toast(n ? `${n} ${n === 1 ? 'item foi' : 'itens foram'} para a avaliação${r ? `; ${r} já ${r === 1 ? 'estava' : 'estavam'} no banco` : ''}.` : 'Esses itens já estavam no banco.');
  $('#main').innerHTML = topo() + '<div id="bc-corpo" class="bc-tela"></div>'; desenhar();
}
export async function bcBuscarOk(): Promise<void> {
  const B = bc.busca, tema = ($('#bc-b-tema') as HTMLSelectElement).value || null;
  const tags = ($('#bc-b-tags') as HTMLInputElement).value.split(',').map(x => x.trim()).filter(Boolean);
  const lista = [...B.marcadas].map(i => B.res[i]).filter(Boolean).map(({ mini, tags: t, ...f }) => ({ ...f, tema, tags: tags.length ? tags : (t || []).slice(0, 6), busca: B.q, origem: 'busca' }));
  if (lista.length) await porParaAvaliar(lista);
}
export async function bcLinkOk(): Promise<void> {
  const v = (s: string) => ($(s) as HTMLInputElement).value.trim();
  const url = v('#bc-l-url'), tipo = v('#bc-l-tipo'), lic = v('#bc-l-lic');
  if (!/^https:\/\//.test(url)) return toast('O endereço precisa começar com https://.', true);
  if (!lic) return toast('Diga a licença: sem ela, não dá para usar.', true);
  const imagem = ['foto', 'ilustracao', 'marca'].includes(tipo);
  await porParaAvaliar([{ banco: 'link', banco_id: url.split('?')[0], tipo, pagina: url, imagem: imagem ? url : undefined, midia: imagem ? undefined : url,
    licenca: lic, descricao: v('#bc-l-desc') || legivel(url.split('/').pop() || ''), autor: v('#bc-l-autor') || null,
    tema: ($('#bc-b-tema') as HTMLSelectElement).value || null, origem: 'link' }]);
}

Object.assign(window, { bcImgFalhou, bcFiltro, bcBusca, bcLimpar, bcMais, bcFav, bcColecaoItem, bcNovaColecao, bcApagarColecao, bcDetalhe, bcCopiarLink, bcBaixar,
  bcEditar, bcSalvar, bcFora, bcTirar, bcEnviar, bcArquivos, bcTiraArquivo, bcEnviarOk, bcBuscar, bcFonte, bcBuscarIr, bcMarca, bcBuscarOk, bcLinkOk });
