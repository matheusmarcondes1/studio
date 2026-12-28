/* ============================================================
   INÍCIO (#/) · o painel
   Três perguntas, de cima para baixo:
   1. Por onde andam as peças: o caminho das ideias até o Instagram, com
      um traço por peça e o fio correndo onde há o que passar.
   2. Como vai a conta no período (7, 14 ou 30 dias, terminando ontem):
      seguidores, alcance (o total da Meta, não a soma dos dias),
      engajamento e o último post, contra o período anterior e contra a
      meta de cada um (o rosto ao lado do número).
   3. O que vem: os próximos 7 dias, um traço por hora, o que saiu na
      data nos últimos 30 dias e o que espera a sua aprovação.
   Sem a conta conectada, o painel diz como conectar.
   ============================================================ */
import { $, esc, ic, fmtD, primeiroNome, toast } from '../nucleo/soma.js';
import { REDES, STATUS, rotuloStatus } from '../nucleo/vocabulario';
import { state, sb } from '../nucleo/estado';
import { podeAprovarStudio, souAdmin, contarNoMenu } from '../nucleo/casca';
import { lerPainel, lerArrancada, lerTendencias, lerCronograma, lerNaIdade, chamar, ErroStudio, type Painel, type Totais, type ArrancadaLida, type Cronograma } from '../instagram/api';
import { mediaPorMinuto, mediaAte, fmtRitmo } from '../instagram/interacoes';
import { formatoDe, marcaComNome } from '../instagram/formatos';
import { daConta, doCronograma, doUltimoPost, doRitmo, escrever, avaliar, arredondar, type DaConta, type DoPost, type Indicador } from '../instagram/metas';
import { rosto, marcaDaMeta, type Contexto } from './satisfacao';
import { colunas, linha, regua, fmt, fmtPct, type Ponto } from '../graficos/graficos';

const CHAVE_PERIODO = 'studio.periodo', CRONO = 30;   /* o cronograma é medido em 30 dias, seja qual for o período da conta */
const periodo = (): number => { try { const v = Number(localStorage.getItem(CHAVE_PERIODO)); return [7, 14, 30].includes(v) ? v : 7; } catch { return 7; } };
const diaCurto = (iso: string) => { const [, m, d] = iso.split('-'); return `${d}/${m}`; };

interface Pub { id: string; codigo: string; titulo: string; status: string; data_publicacao: string | null; redes: string[] | null;
  responsavel: number | null; enviado_por: number | null; versao: number; publicar_auto?: boolean | null; publicacao_estado?: string | null; publicacao_erro?: string | null }

/* cada número contra o próprio histórico; nulo sem a migração 1.10.0, e a tela fica sem os rostos */
interface Metas { conta: Record<DaConta, Indicador> | null; post: Partial<Record<DoPost, Indicador>>; de?: string; crono: Cronograma | null; ctx: Contexto }

export async function telaInicio(): Promise<void> {
  const dias = periodo();
  const eu = state.membros.find(m => m.registro === state.perfil?.registro);
  const h = new Date().getHours(), saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  $('#main').innerHTML = UI.cab({ titulo: `${saud}, ${primeiroNome(eu?.nome || state.perfil?.nome || '')}.`.replace(', .', '.'),
    guiaHtml: '<span id="ig-lead">Carregando…</span>',
    acoes: podeAprovarStudio() ? [`<button class="btn ghost" id="ig-atualizar" onclick="igAtualizar()">${UI.ic('atualizar')} Atualizar agora</button>`] : [] })
    + `<div id="ig-painel" class="ig-painel" aria-busy="true">${UI.esqueleto(5)}</div>`;
  const [painel, arranque, tend, crono, idade, pubs] = await Promise.all([
    lerPainel(dias).catch((e: ErroStudio) => e),
    /* sem a migração da 1.9.0, o último post fica sem as curtidas por minuto */
    lerArrancada(365).catch(() => null),
    lerTendencias('dias', dias).catch(() => null), lerCronograma(CRONO).catch(() => null), lerNaIdade().catch(() => null),
    Promise.resolve(sb.from('studio_publicacoes').select('*')  /* '*': as colunas da 1.2.0 (publicar_auto…) entram sem quebrar quem ainda não migrou */
      .neq('status', 'arquivada').order('data_publicacao', { ascending: true })).then(r => (r.data || []) as Pub[], () => [] as Pub[])
  ]);
  const aprov = await Promise.resolve(sb.from('studio_aprovacoes').select('publicacao_id,versao,registro,decisao')).then(r => r.data || [], () => []);
  const m: Metas = { conta: tend ? daConta(tend) : null, post: idade ? doUltimoPost(idade) : {}, de: idade?.post?.media_id, crono, ctx: { crono: crono?.dias === dias ? crono : null, arranque } };
  desenhar(painel, arranque, m, pubs, aprov as { publicacao_id: string; versao: number; registro: number; decisao: string }[]);
}

function delta(atual?: number | null, antes?: number | null, rotulo = ''): string {
  if (atual == null || antes == null || antes === 0) return `<span class="ig-delta neutro">${rotulo ? 'sem período anterior' : ''}</span>`;
  const p = (atual - antes) / antes * 100, sobe = p >= 0;
  return `<span class="ig-delta ${sobe ? 'sobe' : 'desce'}"><span aria-hidden="true">${sobe ? '▲' : '▼'}</span> ${esc(fmtPct(Math.abs(p)))}
    <span class="ig-ante">${esc(rotulo)}</span></span>`;
}

function desenhar(p: Painel | ErroStudio, arranque: ArrancadaLida | null, m: Metas, pubs: Pub[], aprov: { publicacao_id: string; versao: number; registro: number; decisao: string }[]): void {
  const el = $('#ig-painel'); if (!el) return;
  const eu = state.perfil?.registro;
  const agora = Date.now();
  const proximos = pubs.filter(x => x.data_publicacao && new Date(x.data_publicacao).getTime() >= agora - 3600e3 && x.status !== 'publicada').slice(0, 6);
  const semana = proximos.filter(x => new Date(x.data_publicacao as string).getTime() < agora + 7 * 86400e3);
  const esperando = podeAprovarStudio() ? pubs.filter(x => x.status === 'aprovacao' && x.enviado_por !== eu
    && !aprov.some(a => a.publicacao_id === x.id && a.versao === x.versao && a.registro === eu && a.decisao === 'aprovada')) : [];
  const falhas = pubs.filter(x => x.publicacao_estado === 'falhou');
  contarNoMenu('quadro', esperando.length, 'esperando a sua aprovação');
  $('#ig-lead').textContent = [
    semana.length ? `${semana.length} ${semana.length === 1 ? 'post programado' : 'posts programados'} para os próximos 7 dias` : 'Nada programado para os próximos 7 dias',
    esperando.length ? `${esperando.length} esperando a sua aprovação` : (podeAprovarStudio() ? 'nenhuma peça esperando você' : '')
  ].filter(Boolean).join(', ') + '.';

  let numeros = '';
  if (p instanceof ErroStudio){
    numeros = UI.nota(p.status === 'sem_migracao' ? 'atencao' : 'erro', `<p>${esc(p.message)}</p>`);
  } else if (!p.integracao){
    numeros = `<section class="card ig-conectar">${ic('instagram')}<div><h2>Instagram</h2>
      <p>Nenhuma conta conectada.</p></div>${souAdmin() ? '<a class="btn solid" href="#/config/integracoes">Conectar a conta</a>' : UI.info('Quem conecta é o admin, em Configurações, Integrações.', 'Quem conecta')}</section>`;
  } else {
    numeros = tiles(p, arranque, m);
  }
  const i = !(p instanceof ErroStudio) ? p.integracao : null;
  el.removeAttribute('aria-busy');
  el.innerHTML = fluxo(pubs, i, esperando.length, falhas.length) + numeros + `<div class="ig-2col${esperando.length || falhas.length || avisos(i) ? '' : ' so'}">
    <section class="card ig-proximos"><header class="ig-cab"><h2>Próximos 7 dias</h2><a class="btn ghost mini" href="#/calendario">${ic('cal')} Calendário</a></header>
      ${semanaEmTracos(semana)}${cumprido(m)}
      ${proximos.length > semana.length ? `<h3 class="ig-rot">Depois</h3><ul class="ig-lista">${proximos.slice(semana.length).map(x => itemPub(x)).join('')}</ul>` : ''}</section>
    ${esperando.length || falhas.length || avisos(i) ? `<section class="card ig-voce"><header class="ig-cab"><h2>Para você</h2></header>
      ${esperando.length ? `<h3 class="ig-rot">Esperando a sua aprovação</h3><ul class="ig-lista">${esperando.slice(0, 5).map(x => itemPub(x)).join('')}</ul>` : ''}
      ${falhas.length ? `<h3 class="ig-rot">Não publicou</h3><ul class="ig-lista">${falhas.map(x => itemPub(x)).join('')}</ul>` : ''}
      ${avisos(i)}</section>` : ''}
  </div>`;
}

/* ---- 1. o caminho das peças ----
   Um traço por peça. O fio corre quando há o que passar adiante, e
   aparece cortado antes do Instagram quando a conta não está ligada ou
   quando algo não saiu. */
const DIA = 86400e3;
function fluxo(pubs: Pub[], conta: Painel['integracao'] | null, espera: number, falhas: number): string {
  const de = (st: string) => pubs.filter(x => x.status === st), agora = Date.now();
  const etapas = STATUS.filter(([k]) => k !== 'publicada').map(([k, nome]) => {
    const l = de(k), atras = l.filter(x => x.data_publicacao && new Date(x.data_publicacao).getTime() < agora - 3600e3).length;
    const prox = l.map(x => x.data_publicacao).filter(Boolean).map(x => new Date(x as string)).filter(x => x.getTime() >= agora).sort((a, b) => a.getTime() - b.getTime())[0];
    const nota = atras ? `${atras} com a data vencida` : k === 'aprovacao' && espera ? `${espera} com você` : prox ? `sai ${prox.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.,', ',')}` : k === 'ideia' && l.length ? 'sem data' : '';
    return { k, nome, n: l.length, dif: atras || (k === 'aprovacao' ? espera : 0), nota, tom: atras ? 'erro' : k === 'aprovacao' && espera ? 'atencao' : '' };
  });
  const teto = Math.max(12, ...etapas.map(e => e.n));
  const mes = de('publicada').filter(x => x.data_publicacao && new Date(x.data_publicacao).getTime() > agora - 30 * DIA).length;
  const cortado = !conta || falhas > 0;
  const fio = (a: string, b: string, vivo: boolean, corte = false) => UI.fios({ fios: [{ de: a, para: b, estado: corte ? 'cortado' : vivo ? 'vivo' : 'parado' }] });
  return `<nav class="n-sinoptico ig-fluxo" data-sinoptico aria-label="Peças por etapa">${etapas.map((e, i) => `<a class="ig-etapa" data-no="${e.k}" href="#/${e.k === 'ideia' ? 'ideias' : 'quadro'}"${e.tom ? ` data-tom="${e.tom}"` : ''}>
      <span>${esc(e.nome)}</span><b>${e.n}</b><em>${esc(e.nota)}</em>${UI.barrinhas({ forma: 'regua', v: e.n, ate: teto, casas: teto, altura: 18,
        /* só os vencidos (ou os que esperam por você) mudam de cor */
        ...(e.dif ? { porRisco: true, inverso: true, zonas: [[teto, 'gr-forte'], [teto * (e.dif - 1) / (teto - 1) + .01, e.tom]] } : { tom: 'gr-forte' }) })}</a>
      ${i < etapas.length - 1 ? fio(e.k, etapas[i + 1].k, e.n > 0) : fio(e.k, 'instagram', e.n > 0, cortado)}`).join('')}
    <a class="ig-etapa" data-no="instagram" href="#/publicados"${cortado ? ' data-tom="atencao"' : ''}><span>${conta?.usuario ? '@' + esc(conta.usuario) : 'Instagram'}</span><b>${mes}</b>
      <em>${falhas ? `${falhas} não ${falhas === 1 ? 'saiu' : 'saíram'}` : !conta ? 'sem conta' : 'em 30 dias'}</em>${UI.barrinhas({ forma: 'regua', v: mes, ate: Math.max(12, mes), casas: Math.max(12, mes), tom: 'gr-forte', altura: 18 })}</a></nav>`;
}

/* ---- 3. a semana: 7 dias de 24 traços, um por hora ---- */
function semanaEmTracos(semana: Pub[]): string {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0); const h = new Date().getHours();
  return `<ol class="ig-semana">${Array.from({ length: 7 }, (_, k) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + k), l = semana.filter(x => new Date(x.data_publicacao as string).toDateString() === d.toDateString());
    const horas = new Map(l.map(x => [new Date(x.data_publicacao as string).getHours(), x.status]));
    return `<li class="${k ? '' : 'hoje'}${l.length ? ' tem' : ''}"><p><b>${esc(k ? d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') : 'hoje')}</b> ${d.getDate()}</p>
      <div class="ig-horas" aria-hidden="true">${Array.from({ length: 24 }, (_, j) => `<i${horas.has(j) ? ` class="st-${esc(horas.get(j) as string)}"` : !k && j < h ? ' class="foi"' : !k && j === h ? ' class="agora"' : ''}></i>`).join('')}</div>
      ${l.length ? `<ul>${l.map(x => itemPub(x, true)).join('')}</ul>` : '<span class="sr">nada marcado</span>'}</li>`; }).join('')}</ol>`;
}

/* ---- o cronograma até aqui: o que saiu na data e quanto se publica ---- */
function cumprido(m: Metas): string {
  if (!m.crono) return ''; const { posts, aderencia } = doCronograma(m.crono), ctx = { crono: m.crono, arranque: m.ctx.arranque }, a = aderencia.atual;
  const um = (id: string, i: Indicador, nota: string) => { const v = avaliar(i); return `<div><dt>${esc(i.nome)}</dt><dd><b>${esc(escrever(v.valor, i.un))}</b>${rosto(id, i, ctx)}</dd><dd class="ig-sub">${esc(nota)}</dd></div>`; };
  const meta = (i: Indicador) => { const b = avaliar(i).base; return b ? `meta ${escrever(b.valor, i.un)}` : 'sem histórico'; };
  return `<h3 class="ig-rot">Últimos ${CRONO} dias</h3><dl class="ig-cumprido">${um('crono-aderencia', aderencia, a ? `${fmt(a.parte)} de ${fmt(a.todo)} na data, ${meta(aderencia)}` : 'nada marcado')}${um('crono-posts', posts, posts.atual ? `${fmt(posts.atual.parte)} ${posts.atual.parte === 1 ? 'post' : 'posts'}, ${meta(posts)}` : 'nenhum post')}</dl>`;
}

/* ---- 2. a conta ---- */
/* o número contra a meta: a mesma escala, com ela num traço alto. Sem meta, contra o período anterior */
function contra(atual?: number | null, antes?: number | null, rotulo = '', meta: number | null = null): string {
  const r = meta || antes; return r ? regua(atual, Math.max(atual || 0, r) * 1.15, { meta: r, rotulo: `${rotulo}: ${fmt(atual)}, ${meta ? 'a meta é' : 'antes'} ${fmt(r)}`, altura: 16 }) : '';
}
/* as curtidas por minuto do último post contra a meta ou, sem ela, a média dos outros; em curso, no mesmo tempo no ar */
function ritmoDo(a: ArrancadaLida | null, id: string | undefined, metas: Metas): string {
  const x = a?.posts.find(q => q.media_id === id); if (!a || !x) return '';
  const i = metas.crono ? doRitmo(a.posts, x.media_id) : null, meta = avaliar(i).base?.valor;
  const outros = a.posts.filter(q => q !== x), v = arredondar(x.por_minuto, 'ritmo'), m = meta != null ? arredondar(meta, 'ritmo') : (x.completo ? mediaPorMinuto(outros) : mediaAte(outros, x.minutos));
  return `<div class="ig-taxa"><p class="ig-num"><b>${esc(fmtRitmo(x.por_minuto))}</b><span class="ig-sub">curtidas por minuto ${x.completo ? 'em 12 horas' : 'até agora'}${m != null ? `, ${meta != null ? 'meta' : 'média'} ${esc(fmtRitmo(m))}${x.completo ? '' : ' nesse tempo'}` : ''}</span>${rosto('post-ritmo', i, metas.ctx)}</p>${regua(v, Math.max(v, m || 0) * 1.15 || 1, { meta: m, rotulo: `Curtidas por minuto: ${fmtRitmo(x.por_minuto)}` })}</div>`;
}
function tiles(p: Painel, arranque: ArrancadaLida | null, m: Metas): string {
  const t: Totais = p.totais || {}, a: Totais | null = p.anterior, n = p.periodo.dias;
  const serie = p.serie || [], u = p.ultimo_post;
  const novos: Ponto[] = serie.map(s => ({ rotulo: diaCurto(s.dia), valor: s.novos, dica: `${fmt(s.novos)} novos seguidores` }));
  const alcance: Ponto[] = serie.map(s => ({ rotulo: diaCurto(s.dia), valor: s.alcance, dica: `${fmt(s.alcance)} de alcance` }));
  const taxa = (x?: { interacoes?: number | null; alcance?: number | null } | null) => x?.alcance && x.interacoes != null ? x.interacoes / x.alcance * 100 : null;
  const r = (k: DaConta) => rosto('conta-' + k, m.conta?.[k], m.ctx), doPost = m.de && m.de === u?.media_id ? m.post : {}, rp = (k: DoPost) => rosto('post-' + k, doPost[k], m.ctx);
  const tx = taxa(t), txU = taxa(u), mE = marcaDaMeta(m.conta?.engajamento), txA = mE ?? taxa(a), nomeA = mE != null ? 'meta' : 'antes', mU = marcaDaMeta(doPost.engajamento), teto = Math.max(10, Math.ceil(Math.max(tx || 0, txA || 0) * 1.25 / 5) * 5);
  return `<section class="ig-conta" aria-labelledby="ig-conta-t"><header class="ig-cab"><h2 id="ig-conta-t">${esc(p.integracao?.usuario ? '@' + p.integracao.usuario : 'A conta')}</h2>
      <span class="ig-periodo">${esc(diaCurto(p.periodo.de))} a ${esc(diaCurto(p.periodo.ate))}</span>
      <div class="seg ig-seg" role="radiogroup" aria-label="Período">${[7, 14, 30].map(d => `<button type="button" role="radio" aria-checked="${d === n}" class="${d === n ? 'on' : ''}" onclick="igPeriodo(${d})">${d} dias</button>`).join('')}</div></header>
  <div class="ig-tiles">
    <section class="card ig-tile ig-destaque" aria-label="Seguidores"><h3>Seguidores${r('saldo')}</h3>
      <p class="ig-num"><b class="ig-valor">${esc(fmt(p.seguidores.atual))}</b><span class="ig-sub">${p.seguidores.novos != null ? `<b>+${esc(fmt(p.seguidores.novos))}</b> novos` : ''}${p.seguidores.deixaram ? `, ${esc(fmt(p.seguidores.deixaram))} saíram` : ''}</span></p>
      ${colunas(novos, { titulo: 'Novos seguidores por dia', altura: 120, rotulosX: 'pontas', unidades: true, vazio: 'A série começa na primeira coleta.' })}
    </section>
    <section class="card ig-tile ig-larga" aria-label="Alcance"><h3>Alcance${r('alcance')}</h3>
      <p class="ig-num"><b class="ig-valor">${esc(fmt(t.alcance, true))}</b><span class="ig-sub">${delta(t.alcance, a?.alcance, `que nos ${n} dias anteriores`)}</span></p>
      ${linha(alcance, { titulo: 'Alcance por dia', altura: 120, rotulosX: n > 14 ? 'alguns' : 'todos', vazio: 'A série começa na primeira coleta.' })}
    </section>
    <section class="card ig-tile ig-eng" aria-label="Engajamento"><h3>Engajamento${UI.info(`Interações sobre contas alcançadas. O traço alto é ${mE != null ? 'a meta: a mediana do histórico' : 'o período anterior'}.`, 'Sobre o engajamento')}${r('engajamento')}</h3>
      <div class="ig-eng-corpo">${UI.instrumento({ arco: true, valor: tx == null ? '—' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(tx), un: tx == null ? '' : '%', nota: txA != null ? `${nomeA} ${fmtPct(txA)}` : 'das contas alcançadas',
          grafico: UI.barrinhas({ forma: 'arco', v: tx || 0, ate: teto, tom: 'gr-forte', marcas: [[0, '0'], ...(txA != null ? [[txA, '', 'tinta']] as [number, string, string][] : []), [teto, teto + '%']], rotulo: `Engajamento: ${fmtPct(tx)}${txA != null ? `, ${nomeA} ${fmtPct(txA)}` : ''}` }) })}
        <div class="ig-medidas">
          <div><p class="ig-num"><b class="ig-valor">${esc(fmt(t.visualizacoes, true))}</b><span class="ig-sub">visualizações ${delta(t.visualizacoes, a?.visualizacoes)}</span>${r('visualizacoes')}</p>${contra(t.visualizacoes, a?.visualizacoes, 'Visualizações', marcaDaMeta(m.conta?.visualizacoes))}</div>
          <div><p class="ig-num"><b class="ig-valor">${esc(fmt(t.interacoes, true))}</b><span class="ig-sub">interações ${delta(t.interacoes, a?.interacoes)}</span>${r('interacoes')}</p>${contra(t.interacoes, a?.interacoes, 'Interações', marcaDaMeta(m.conta?.interacoes))}</div>
          ${t.contas_engajadas != null ? `<div><p class="ig-num"><b class="ig-valor">${esc(fmt(t.contas_engajadas, true))}</b><span class="ig-sub">contas engajadas</span>${r('engajadas')}</p>${contra(t.contas_engajadas, a?.contas_engajadas, 'Contas engajadas', marcaDaMeta(m.conta?.engajadas))}</div>` : ''}
        </div></div>
    </section>
    <section class="card ig-tile ig-ultimo" aria-label="Último post"><h3>Último post</h3>
      ${u ? `<div class="ig-ult">
          ${u.miniatura || u.media_url ? `<img src="${esc(u.miniatura || u.media_url || '')}" alt="" loading="lazy">` : `<span class="ig-ult-vazio">${ic('imagem')}</span>`}
          <div><p class="ig-leg">${esc((u.titulo_studio || u.legenda || 'Sem legenda').slice(0, 90))}</p>
            <p class="ig-sub">${u.codigo ? `<a class="cab-cod" href="#/${esc(u.codigo)}">${esc(u.codigo)}</a> ` : ''}${marcaComNome(formatoDe(u))}${u.publicado_em ? `, ${esc(fmtD(u.publicado_em))}` : ''}</p></div></div>
        ${txU != null ? `<div class="ig-taxa"><p class="ig-num"><b>${esc(fmtPct(txU))}</b><span class="ig-sub">de engajamento${mU != null ? `, meta ${esc(fmtPct(mU))}` : tx != null ? `, a conta tem ${esc(fmtPct(tx))}` : ''}</span>${rp('engajamento')}</p>${regua(txU, Math.max(teto, Math.ceil(Math.max(txU, mU || 0) / 5) * 5), { meta: mU ?? tx, rotulo: `Engajamento do post: ${fmtPct(txU)}` })}</div>` : ''}
        ${ritmoDo(arranque, u.media_id, m)}
        <dl class="ig-mini"><div><dt>Alcance</dt><dd>${esc(fmt(u.alcance))}${rp('alcance')}</dd></div><div><dt>Interações</dt><dd>${esc(fmt(u.interacoes))}${rp('interacoes')}</dd></div>
          <div><dt>Salvos</dt><dd>${esc(fmt(u.salvos))}${rp('salvos')}</dd></div><div><dt>Compartilhamentos</dt><dd>${esc(fmt(u.compartilhamentos))}${rp('compartilhamentos')}</dd></div></dl>
        ${u.link ? `<a class="btn ghost mini" href="${esc(u.link)}" target="_blank" rel="noopener">${ic('externo')} Abrir no Instagram</a>` : ''}`
      : '<p class="ig-sub">Nenhum post coletado.</p>'}
    </section>
  </div></section>`;
}

function itemPub(x: Pub, curto = false): string {
  const auto = x.publicar_auto !== false && (x.redes || []).includes('instagram'), d = x.data_publicacao ? new Date(x.data_publicacao) : null;
  const hora = d?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const quando = !d ? 'sem data' : curto ? hora : `${d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })} ${hora}`;
  return `<li><a href="#/${esc(x.codigo)}">
    <span class="ig-quando">${esc(quando)} <span class="cab-cod">${esc(x.codigo)}</span></span>
    <span class="ig-tit">${esc(x.titulo)}</span>
    <span class="ig-meta"><span class="ig-st st-${esc(x.status)}">${esc(rotuloStatus(x.status))}</span>${(x.redes || []).map(r => `<span class="ig-rede" title="${esc(REDES[r]?.l || r)}">${esc(REDES[r]?.s || r)}</span>`).join('')}
      ${x.publicacao_estado === 'falhou' ? `<span class="pill p-bad" title="${esc(x.publicacao_erro || '')}">Não publicou</span>`
        : x.status === 'pronta' && auto ? '<span class="ig-auto" title="O Studio publica no Instagram na hora marcada">Publica sozinho</span>' : ''}</span></a></li>`;
}

/* o que a conta pede: um erro da coleta ou o token perto do fim */
function avisos(i: Painel['integracao'] | null): string {
  if (!i) return '';
  const vence = i.token_expira_em ? Math.round((new Date(i.token_expira_em).getTime() - Date.now()) / DIA) : null;
  return (i.ultimo_erro ? UI.nota('erro', `<p>${esc(i.ultimo_erro)}</p>`) : '')
    + (vence != null && vence <= 14 ? UI.nota('atencao', `<p>O token da Meta vence em ${vence} ${vence === 1 ? 'dia' : 'dias'}. <a href="#/config/integracoes">Integrações</a></p>`) : '');
}

/* os botões do topo */
export function igPeriodo(n: number): void {
  try { localStorage.setItem(CHAVE_PERIODO, String(n)); } catch { /* privado */ }
  telaInicio();
}
export async function igAtualizar(): Promise<void> {
  const b = $('#ig-atualizar') as HTMLButtonElement | null; if (b){ b.disabled = true; b.classList.add('rodando'); }
  try {
    const r = await chamar<{ posts?: number; metricas?: number }>('sincronizar', { escopo: 'diario' });
    toast(`Números atualizados: ${r.posts ?? 0} posts, ${r.metricas ?? 0} com métricas novas.`);
    await telaInicio();
  } catch (e){ toast((e as Error).message, true); if (b){ b.disabled = false; b.classList.remove('rodando'); } }
}
Object.assign(window, { igPeriodo, igAtualizar });
