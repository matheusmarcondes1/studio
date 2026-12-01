/* ============================================================
   A REVISÃO DA ARTE (1.4.0), na página do POST-N
   O painel que o legado (stPublicacao) chama, abaixo da arte:
   - os COMENTÁRIOS NO PONTO: "Comentar na arte" e um clique na imagem
     marca o lugar (a lâmina, x e y); os pinos aparecem numerados sobre
     a arte, e a lista diz quem disse, em que versão, e resolve um por
     um. Ao devolver, quem aprova escolhe os que vão junto.
   - as VERSÕES: as anteriores, guardadas pelo banco, com a primeira
     lâmina; comparar com a atual, lado a lado, e voltar a uma (vira
     versão nova e passa pela aprovação).
   ============================================================ */
import { $, esc, ic, toast, confirma, fmtDT, abreModal, fechaModal, motivoRPC } from '../nucleo/soma.js';
import { sb, state } from '../nucleo/estado';
import { podeGerirStudio, podeAprovarStudio } from '../nucleo/casca';

interface Imagem { caminho: string; largura?: number; altura?: number; publicar?: string }
interface Pub { id: string; codigo: string; versao: number; status: string; imagens?: Imagem[]; legenda?: string | null; publicacao_estado?: string | null }
interface Comentario { id: string; publicacao_id: string; versao: number; lamina: number; x: number | null; y: number | null; texto: string;
  registro: number | null; nome: string | null; criado_em: string; resolvido_em: string | null; resolvido_por: string | null; devolvido_em: string | null }
interface Versao { publicacao_id: string; versao: number; imagens: Imagem[]; peca: unknown; legenda: string | null; video: { caminho: string } | null; guardada_em?: string; criado_em?: string }

const rv = { pub: null as Pub | null, coments: [] as Comentario[], versoes: [] as Versao[], comentando: false, semMigracao: false, urls: {} as Record<string, string> };
const w = window as unknown as { stCar?: (d: number | null, i?: number) => void; stRecarregarTela: () => Promise<void>; studioM?: { carI?: number } };

async function assinadas(cams: string[]): Promise<void> {
  const faltam = [...new Set(cams.filter(c => c && !rv.urls[c]))];
  if (!faltam.length) return;
  const { data } = await sb.storage.from('studio').createSignedUrls(faltam, 3600);
  (data || []).forEach((d: { path: string | null; signedUrl: string }) => { if (d.path && d.signedUrl) rv.urls[d.path] = d.signedUrl; });
}

export async function painelRevisao(pub: Pub, el: HTMLElement): Promise<void> {
  rv.pub = pub; rv.comentando = false;
  const [c, v] = await Promise.all([
    sb.from('studio_comentarios').select('*').eq('publicacao_id', pub.id).order('criado_em'),
    sb.from('studio_versoes').select('*').eq('publicacao_id', pub.id).order('versao', { ascending: false })
  ]);
  rv.semMigracao = !!(c.error || v.error);
  rv.coments = (c.data || []) as Comentario[];
  rv.versoes = ((v.data || []) as Versao[]).filter(x => x.versao < pub.versao);
  await assinadas(rv.versoes.flatMap(x => (x.imagens || []).map(i => i.caminho)));
  desenhar(el);
  pinos();
}

const daVersao = () => rv.coments.filter(c => c.versao === rv.pub?.versao);
const abertos = () => daVersao().filter(c => !c.resolvido_em);

function desenhar(el: HTMLElement = $('#rv-painel')): void {
  const pub = rv.pub; if (!pub || !el) return;
  if (rv.semMigracao){
    el.innerHTML = `<h3>${ic('versoes')} Revisão</h3><p class="small muted">As versões e os comentários na arte precisam da migração <code>db/studio-1.4.0_revisao.sql</code>.</p>`;
    return;
  }
  const atual = daVersao(), antigos = rv.coments.filter(c => c.versao !== pub.versao);
  const temArte = !!pub.imagens?.length;
  const linha = (c: Comentario, n: number | null) => `<li class="rv-c${c.resolvido_em ? ' ok' : ''}" data-id="${esc(c.id)}">
      ${n != null ? `<button type="button" class="rv-num" onclick="rvIrAoComentario('${esc(c.id)}')" aria-label="Ver o comentário ${n} na arte">${n}</button>` : ''}
      <div><p>${esc(c.texto)}</p><span class="small muted">${esc(c.nome || 'Alguém')}, ${esc(fmtDT(c.criado_em))} · lâmina ${c.lamina + 1}${c.x == null ? ' (a lâmina inteira)' : ''}${c.devolvido_em ? ' · foi na devolução' : ''}
        ${c.resolvido_em ? ` · <b>resolvido</b> por ${esc(c.resolvido_por || '')}` : ''}</span></div>
      <div class="rv-acoes">
        <button class="btn ghost mini" onclick="rvResolver('${esc(c.id)}', ${!c.resolvido_em})">${c.resolvido_em ? 'Reabrir' : `${ic('check')} Resolver`}</button>
        ${podeGerirStudio() || c.registro === state.perfil?.registro ? `<button class="icon-btn" aria-label="Apagar o comentário" onclick="rvApagar('${esc(c.id)}')">${ic('trash')}</button>` : ''}
      </div></li>`;
  const numero = new Map(atual.map((c, i) => [c.id, i + 1]));
  el.innerHTML = `<div class="rv-cab"><h3>${ic('comentario_ponto')} Comentários na arte</h3>
      ${temArte ? `<button class="btn ${rv.comentando ? 'solid' : 'ghost'} mini" id="rv-comentar" aria-pressed="${rv.comentando}" onclick="rvComentando()">${ic('comentario_ponto')} ${rv.comentando ? 'Clique na arte…' : 'Comentar na arte'}</button>` : ''}</div>
    ${atual.length ? `<ol class="rv-lista">${atual.map(c => linha(c, numero.get(c.id) ?? null)).join('')}</ol>`
      : `<p class="small muted">${temArte ? 'Nenhum comentário nesta versão. Clique em Comentar na arte e depois no ponto exato.' : 'Quando houver arte, dá para comentar no ponto exato.'}</p>`}
    ${antigos.length ? `<details class="rv-antigos"><summary class="small">${antigos.length} ${antigos.length === 1 ? 'comentário' : 'comentários'} de versões anteriores</summary>
      <ol class="rv-lista">${antigos.map(c => linha(c, null).replace('<div><p>', `<div><p><span class="pill">v${c.versao}</span> `)).join('')}</ol></details>` : ''}
    <div class="rv-cab rv-vs"><h3>${ic('versoes')} Versões</h3></div>
    <ul class="rv-versoes">
      <li class="rv-v atual"><span class="rv-v-mini">${pub.imagens?.[0] ? `<img src="${esc(rv.urls[pub.imagens[0].caminho] || '')}" alt="" data-cam="${esc(pub.imagens[0].caminho)}">` : ''}</span>
        <div><b>Versão ${pub.versao}</b> <span class="pill p-ok">atual</span><span class="small muted"> ${pub.imagens?.length || 0} ${pub.imagens?.length === 1 ? 'imagem' : 'imagens'}</span></div></li>
      ${rv.versoes.map(v => `<li class="rv-v"><span class="rv-v-mini">${v.imagens?.[0] ? `<img src="${esc(rv.urls[v.imagens[0].caminho] || '')}" alt="">` : ''}</span>
        <div><b>Versão ${v.versao}</b><span class="small muted"> ${v.imagens?.length || 0} ${v.imagens?.length === 1 ? 'imagem' : 'imagens'}${v.guardada_em || v.criado_em ? ', até ' + esc(fmtDT((v.guardada_em || v.criado_em) as string)) : ''}</span></div>
        <div class="rv-acoes"><button class="btn ghost mini" onclick="rvComparar(${v.versao})">Comparar</button>
          ${['publicada', 'arquivada'].includes(pub.status) ? '' : `<button class="btn ghost mini" onclick="rvVoltar(${v.versao})">${ic('refazer')} Voltar a esta</button>`}</div></li>`).join('')}
    </ul>
    ${!rv.versoes.length ? '<p class="small muted">Ainda sem versões anteriores. Cada vez que a arte ou a legenda mudam, a de antes fica aqui.</p>' : ''}`;
  /* a miniatura da atual: o legado já assinou; aqui só copia */
  const im = el.querySelector<HTMLImageElement>('.rv-v.atual img');
  if (im && !im.getAttribute('src')){ const cam = im.dataset.cam || ''; assinadas([cam]).then(() => { im.src = rv.urls[cam] || ''; }); }
}

/* os pinos sobre a arte (só os da versão atual, abertos e resolvidos) */
function pinos(): void {
  const figs = [...document.querySelectorAll<HTMLElement>('#st-car figure')];
  figs.forEach((f, i) => {
    f.classList.add('rv-fig'); f.querySelectorAll('.rv-pino').forEach(x => x.remove());
    daVersao().forEach((c, n) => {
      if (c.lamina !== i || c.x == null || c.y == null) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'rv-pino' + (c.resolvido_em ? ' ok' : ''); b.textContent = String(n + 1);
      b.style.left = (c.x * 100) + '%'; b.style.top = (c.y * 100) + '%'; b.title = c.texto; b.setAttribute('aria-label', `Comentário ${n + 1}: ${c.texto}`);
      b.onclick = ev => { ev.stopPropagation(); rvIrAoComentario(c.id); };
      f.appendChild(b);
    });
    if (!f.dataset.rv){ f.dataset.rv = '1'; f.addEventListener('click', ev => cliqueNaArte(ev, i, f)); }
  });
}
export function rvComentando(): void {
  rv.comentando = !rv.comentando;
  document.querySelector('#st-car')?.classList.toggle('rv-mirando', rv.comentando);
  desenhar();
}
function cliqueNaArte(ev: MouseEvent, lamina: number, f: HTMLElement): void {
  if (!rv.comentando) return;
  const img = f.querySelector('img'); if (!img) return;
  const r = img.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
  abreModal(`<h3>${ic('comentario_ponto')} Comentar na lâmina ${lamina + 1}</h3>
    <div class="fld"><label for="rv-txt">O que mudar ali</label><textarea id="rv-txt" rows="3" placeholder="Ex.: trocar “órtese” por “exoesqueleto”; o crédito da foto está ilegível."></textarea></div>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="rvComentar(${lamina}, ${x.toFixed(4)}, ${y.toFixed(4)})">Comentar</button></div>`);
  setTimeout(() => ($('#rv-txt') as HTMLTextAreaElement)?.focus(), 30);
}
export async function rvComentar(lamina: number, x: number | null, y: number | null): Promise<void> {
  const texto = ($('#rv-txt') as HTMLTextAreaElement)?.value.trim();
  if (!texto) return toast('Escreva o comentário.', true);
  const { data, error } = await sb.rpc('studio_comentar', { p: { publicacao_id: rv.pub?.id, texto, lamina, x, y } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'O comentário não entrou'), true);
  fechaModal(); toast('Comentário na arte.');
  rv.comentando = false; document.querySelector('#st-car')?.classList.remove('rv-mirando');
  await recarregarComentarios();
}
async function recarregarComentarios(): Promise<void> {
  const { data } = await sb.from('studio_comentarios').select('*').eq('publicacao_id', rv.pub?.id).order('criado_em');
  rv.coments = (data || []) as Comentario[];
  desenhar(); pinos();
}
export function rvIrAoComentario(id: string): void {
  const c = rv.coments.find(x => x.id === id); if (!c) return;
  w.stCar?.(null, c.lamina);
  document.querySelectorAll('.rv-pino.foco, .rv-c.foco').forEach(x => x.classList.remove('foco'));
  const li = document.querySelector(`.rv-c[data-id="${CSS.escape(id)}"]`); li?.classList.add('foco');
  const n = daVersao().indexOf(c);
  if (n >= 0) document.querySelectorAll<HTMLElement>('#st-car figure')[c.lamina]?.querySelectorAll('.rv-pino')
    .forEach(p => { if (p.textContent === String(n + 1)) p.classList.add('foco'); });
}
export async function rvResolver(id: string, resolvido: boolean): Promise<void> {
  const { data, error } = await sb.rpc('studio_comentario_resolver', { p_id: id, p_resolvido: resolvido });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não salvou'), true);
  toast(resolvido ? 'Resolvido.' : 'Reaberto.'); await recarregarComentarios();
}
export async function rvApagar(id: string): Promise<void> {
  if (!await confirma('Apagar este comentário?', 'Apagar')) return;
  const { data, error } = await sb.rpc('studio_comentario_apagar', { p_id: id });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não apagou'), true);
  await recarregarComentarios();
}

/* ---------------- as versões ---------------- */
export function rvComparar(versao: number): void {
  const pub = rv.pub, v = rv.versoes.find(x => x.versao === versao); if (!pub || !v) return;
  const atual = pub.imagens || [], antes = v.imagens || [], n = Math.max(atual.length, antes.length);
  const img = (x?: Imagem) => x ? `<img src="${esc(rv.urls[x.caminho] || '')}" alt="" loading="lazy">` : '<div class="rv-sem">sem lâmina</div>';
  assinadas(atual.map(x => x.caminho)).then(() => document.querySelectorAll<HTMLImageElement>('.rv-cmp img[data-cam]').forEach(i => { i.src = rv.urls[i.dataset.cam || ''] || ''; }));
  const legMudou = (v.legenda || '') !== (pub.legenda || '');
  abreModal(`<h3>Versão ${versao} × versão ${pub.versao} (atual)</h3>
    <div class="rv-cmp"><div class="rv-cmp-cab"><b>Versão ${versao}</b><b>Versão ${pub.versao}, atual</b></div>
      ${Array.from({ length: n }, (_, i) => `<div class="rv-cmp-linha"><span class="rv-cmp-n">${String(i + 1).padStart(2, '0')}</span>
        ${img(antes[i])}${atual[i] ? `<img data-cam="${esc(atual[i].caminho)}" src="${esc(rv.urls[atual[i].caminho] || '')}" alt="" loading="lazy">` : img()}</div>`).join('')}
      <div class="rv-cmp-cab"><b>Legenda${legMudou ? '' : ' (igual)'}</b><b></b></div>
      <div class="rv-cmp-leg"><p>${esc(v.legenda || '—')}</p><p${legMudou ? ' class="mudou"' : ''}>${esc(pub.legenda || '—')}</p></div></div>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Fechar</button>
      ${['publicada', 'arquivada'].includes(pub.status) ? '' : `<button class="btn solid" onclick="rvVoltar(${versao})">${ic('refazer')} Voltar à versão ${versao}</button>`}</div>`, 'imenso');
}
export async function rvVoltar(versao: number): Promise<void> {
  const pub = rv.pub; if (!pub) return;
  if (!await confirma(`Voltar à versão ${versao}? A arte e a legenda dela viram a versão ${pub.versao + 1}${pub.status === 'pronta' ? ', e a publicação volta para aprovação' : ''}. A atual fica guardada nas versões.`, 'Voltar')) return;
  const { data, error } = await sb.rpc('studio_versao_restaurar', { p_id: pub.id, p_versao: versao });
  const MOT: Record<string, string> = { igual: 'Essa versão é igual à atual.', publicada: 'Uma publicação publicada não volta de versão.', publicando: 'Está saindo no Instagram agora; espere terminar.' };
  if (error || data?.status !== 'ok') return toast(MOT[data?.status] || motivoRPC(data, error, 'Não voltou'), true);
  toast(`Voltou: agora é a versão ${data.versao}${data.situacao === 'aprovacao' && pub.status === 'pronta' ? ', em aprovação' : ''}.`);
  await w.stRecarregarTela();
}

/* ---------------- a devolução leva os comentários marcados ---------------- */
export function rvDevolverHTML(): string {
  const l = abertos(); if (!l.length) return '';
  const numero = new Map(daVersao().map((c, i) => [c.id, i + 1]));
  return `<fieldset class="rv-dev"><legend class="small">Os comentários na arte que vão junto</legend>
    ${l.map(c => `<label class="cr-chave"><input type="checkbox" name="rv-dev" value="${esc(c.id)}" checked> ${numero.get(c.id)}. ${esc(c.texto)} <span class="small muted">(lâmina ${c.lamina + 1})</span></label>`).join('')}</fieldset>`;
}
export function rvDevolverEscolhidos(): { ids: string[]; texto: string } {
  const ids = [...document.querySelectorAll<HTMLInputElement>('input[name="rv-dev"]:checked')].map(i => i.value);
  const numero = new Map(daVersao().map((c, i) => [c.id, i + 1]));
  const texto = ids.map(id => rv.coments.find(c => c.id === id)).filter(Boolean)
    .map(c => `${numero.get(c!.id)}. Lâmina ${c!.lamina + 1}: ${c!.texto}`).join('\n');
  return { ids, texto };
}
export async function rvMarcarDevolvidos(ids: string[]): Promise<void> {
  if (!ids.length || !podeAprovarStudio()) return;
  await sb.rpc('studio_comentarios_devolver', { p_ids: ids });
}

Object.assign(window, { rvComentando, rvComentar, rvIrAoComentario, rvResolver, rvApagar, rvComparar, rvVoltar,
  rvDevolverHTML, rvDevolverEscolhidos, rvMarcarDevolvidos });
