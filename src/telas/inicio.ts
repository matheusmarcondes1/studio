/* ============================================================
   INÍCIO (#/) · o painel
   Os números do Instagram no período (7, 14 ou 30 dias, terminando
   ontem): seguidores e os novos, o alcance (o total da Meta, não a
   soma dos dias) com a comparação com o período anterior, as
   visualizações e as interações, e o último post. Abaixo, o que vem:
   os próximos posts do calendário e o que espera a sua aprovação.
   Sem a conta conectada, o painel diz como conectar.
   ============================================================ */
import { $, esc, cabecalho, ic, fmtD, primeiroNome, toast } from '../nucleo/soma.js';
import { REDES, rotuloStatus } from '../nucleo/vocabulario';
import { state, sb } from '../nucleo/estado';
import { podeAprovarStudio, souAdmin } from '../nucleo/casca';
import { lerPainel, chamar, ErroStudio, type Painel, type Totais } from '../instagram/api';
import { colunas, linha, fmt, fmtPct, type Ponto } from '../graficos/graficos';

const CHAVE_PERIODO = 'studio.periodo';
const periodo = (): number => { try { const v = Number(localStorage.getItem(CHAVE_PERIODO)); return [7, 14, 30].includes(v) ? v : 7; } catch { return 7; } };
const diaCurto = (iso: string) => { const [, m, d] = iso.split('-'); return `${d}/${m}`; };

interface Pub { id: string; codigo: string; titulo: string; status: string; data_publicacao: string | null; redes: string[] | null;
  responsavel: number | null; enviado_por: number | null; versao: number; publicar_auto?: boolean | null; publicacao_estado?: string | null; publicacao_erro?: string | null }

export async function telaInicio(): Promise<void> {
  const dias = periodo();
  const eu = state.membros.find(m => m.registro === state.perfil?.registro);
  const h = new Date().getHours(), saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  $('#main').innerHTML = cabecalho({ espaco: 'Studio', titulo: `${saud}, ${primeiroNome(eu?.nome || state.perfil?.nome || '')}.`.replace(', .', '.'),
    lead: '<span id="ig-lead">Carregando os números…</span>',
    acoes: [`<div class="seg ig-seg" role="radiogroup" aria-label="Período">${[7, 14, 30].map(n =>
        `<button type="button" role="radio" aria-checked="${n === dias}" class="${n === dias ? 'on' : ''}" onclick="igPeriodo(${n})">${n} dias</button>`).join('')}</div>`,
      podeAprovarStudio() ? `<button class="btn ghost" id="ig-atualizar" onclick="igAtualizar()">${ic('repetir')} Atualizar agora</button>` : ''] })
    + `<nav class="mesa-editorial" aria-label="Produção editorial"><h2>Mesa editorial</h2><div>
      <a href="#/pautas">Pesquisar pautas</a><a href="#/modelos">Escolher modelo</a><a href="#/banco/equipe">Mídia da equipe</a></div></nav>
      <div id="ig-painel" class="ig-painel"><div class="carregando"><span class="spin"></span> Carregando…</div></div>`;
  const [painel, pubs] = await Promise.all([
    lerPainel(dias).catch((e: ErroStudio) => e),
    Promise.resolve(sb.from('studio_publicacoes').select('*')  /* '*': as colunas da 1.2.0 (publicar_auto…) entram sem quebrar quem ainda não migrou */
      .neq('status', 'arquivada').order('data_publicacao', { ascending: true })).then(r => (r.data || []) as Pub[], () => [] as Pub[])
  ]);
  const aprov = await Promise.resolve(sb.from('studio_aprovacoes').select('publicacao_id,versao,registro,decisao')).then(r => r.data || [], () => []);
  desenhar(painel, pubs, aprov as { publicacao_id: string; versao: number; registro: number; decisao: string }[]);
}

function delta(atual?: number | null, antes?: number | null, rotulo = ''): string {
  if (atual == null || antes == null || antes === 0) return `<span class="ig-delta neutro">${esc(rotulo ? 'sem ' + rotulo + ' para comparar' : '')}</span>`;
  const p = (atual - antes) / antes * 100, sobe = p >= 0;
  return `<span class="ig-delta ${sobe ? 'sobe' : 'desce'}"><span aria-hidden="true">${sobe ? '▲' : '▼'}</span> ${esc(fmtPct(Math.abs(p)))}
    <span class="muted">${esc(rotulo)}</span></span>`;
}

function desenhar(p: Painel | ErroStudio, pubs: Pub[], aprov: { publicacao_id: string; versao: number; registro: number; decisao: string }[]): void {
  const el = $('#ig-painel'); if (!el) return;
  const eu = state.perfil?.registro;
  const agora = Date.now();
  const proximos = pubs.filter(x => x.data_publicacao && new Date(x.data_publicacao).getTime() >= agora - 3600e3 && x.status !== 'publicada');
  const semana = proximos.filter(x => new Date(x.data_publicacao as string).getTime() < agora + 7 * 86400e3);
  const esperando = podeAprovarStudio() ? pubs.filter(x => x.status === 'aprovacao' && x.enviado_por !== eu
    && !aprov.some(a => a.publicacao_id === x.id && a.versao === x.versao && a.registro === eu && a.decisao === 'aprovada')) : [];
  const falhas = pubs.filter(x => x.publicacao_estado === 'falhou');
  $('#ig-lead').textContent = [
    semana.length ? `${semana.length} ${semana.length === 1 ? 'post programado' : 'posts programados'} para os próximos 7 dias` : 'Nada programado para os próximos 7 dias',
    esperando.length ? `${esperando.length} esperando a sua aprovação` : (podeAprovarStudio() ? 'nenhuma peça esperando você' : '')
  ].filter(Boolean).join(', ') + '.';

  let numeros = '';
  if (p instanceof ErroStudio){
    numeros = `<div class="aviso-box ${p.status === 'sem_migracao' ? 'warn' : 'err'}">${esc(p.message)}</div>`;
  } else if (!p.integracao){
    numeros = `<section class="card ig-conectar">${ic('instagram')}<div><h3>Conecte o Instagram</h3>
      <p class="small muted">Com a conta conectada, o painel mostra os seguidores, o alcance e o engajamento, e o Studio publica sozinho o que foi aprovado.</p>
      ${souAdmin() ? `<a class="btn solid mini" href="#/config/integracoes">Conectar a conta</a>` : '<p class="small">Quem conecta é o admin, em Configurações › Integrações.</p>'}</div></section>`;
  } else {
    numeros = tiles(p);
  }
  const i = !(p instanceof ErroStudio) ? p.integracao : null;
  el.innerHTML = numeros + `<div class="ig-2col">
    <section class="card ig-proximos"><header class="ig-cab"><h3>Próximos posts</h3><a class="mini" href="#/calendario">${ic('cal')} Calendário</a></header>
      ${proximos.length ? `<ul class="ig-lista">${proximos.slice(0, 6).map(x => itemPub(x)).join('')}</ul>` : '<p class="small muted">Nada com data marcada. As ideias e o que está em produção estão no <a href="#/quadro">quadro</a>.</p>'}</section>
    <section class="card"><header class="ig-cab"><h3>Para você</h3></header>
      ${esperando.length ? `<p class="ig-rot">Esperando a sua aprovação</p><ul class="ig-lista">${esperando.slice(0, 5).map(x => itemPub(x)).join('')}</ul>` : ''}
      ${falhas.length ? `<p class="ig-rot">Não publicou</p><ul class="ig-lista">${falhas.map(x => itemPub(x)).join('')}</ul>` : ''}
      ${i ? estadoConta(i) : ''}
      ${!esperando.length && !falhas.length && !i ? '<p class="small muted">Nada esperando por você.</p>' : ''}</section>
  </div>`;
}

function tiles(p: Painel): string {
  const t: Totais = p.totais || {}, a: Totais | null = p.anterior;
  const r = `os ${p.periodo.dias} dias anteriores`;
  const serie = p.serie || [];
  const novos: Ponto[] = serie.map(s => ({ rotulo: diaCurto(s.dia), valor: s.novos, dica: `${fmt(s.novos)} novos seguidores` }));
  const alcance: Ponto[] = serie.map(s => ({ rotulo: diaCurto(s.dia), valor: s.alcance, dica: `${fmt(s.alcance)} de alcance no dia` }));
  const u = p.ultimo_post;
  const conta = p.integracao?.usuario ? '@' + p.integracao.usuario : 'a conta';
  return `<p class="ig-periodo small muted">${esc(conta)}, de ${esc(fmtD(p.periodo.de))} a ${esc(fmtD(p.periodo.ate))}</p>
  <div class="ig-tiles">
    <section class="card ig-tile ig-destaque" aria-label="Seguidores">
      <span class="ig-tile-rot">Seguidores</span>
      <span class="ig-valor">${esc(fmt(p.seguidores.atual))}</span>
      <span class="ig-sub">${p.seguidores.novos != null ? `<b>+${esc(fmt(p.seguidores.novos))}</b> novos em ${p.periodo.dias} dias` : ''}${p.seguidores.deixaram ? `, ${esc(fmt(p.seguidores.deixaram))} deixaram de seguir` : ''}</span>
      ${colunas(novos, { titulo: 'Novos seguidores por dia', largura: 300, altura: 96, rotulosX: 'pontas', vazio: 'A série de novos seguidores aparece depois da primeira coleta.' })}
    </section>
    <section class="card ig-tile" aria-label="Alcance">
      <span class="ig-tile-rot">Alcance</span>
      <span class="ig-valor">${esc(fmt(t.alcance, true))}</span>
      <span class="ig-sub">contas alcançadas ${delta(t.alcance, a?.alcance, 'vs. ' + r)}</span>
      ${linha(alcance, { titulo: 'Alcance por dia', largura: 300, altura: 96, rotulosX: 'pontas', vazio: 'O alcance por dia aparece depois da primeira coleta.' })}
    </section>
    <section class="card ig-tile" aria-label="Engajamento">
      <span class="ig-tile-rot">Engajamento</span>
      <div class="ig-dois">
        <div><span class="ig-valor">${esc(fmt(t.visualizacoes, true))}</span><span class="ig-sub">visualizações ${delta(t.visualizacoes, a?.visualizacoes)}</span></div>
        <div><span class="ig-valor">${esc(fmt(t.interacoes, true))}</span><span class="ig-sub">interações ${delta(t.interacoes, a?.interacoes)}</span></div>
      </div>
      <p class="ig-sub">${t.alcance && t.interacoes != null ? `<b>${esc(fmtPct(t.interacoes / t.alcance * 100))}</b> das contas alcançadas interagiram` : ''}${t.contas_engajadas != null ? `, ${esc(fmt(t.contas_engajadas))} contas engajadas` : ''}</p>
    </section>
    <section class="card ig-tile ig-ultimo" aria-label="Último post">
      <span class="ig-tile-rot">Último post${u?.publicado_em ? ', ' + esc(fmtD(u.publicado_em)) : ''}</span>
      ${u ? `<div class="ig-ult">
          ${u.miniatura || u.media_url ? `<img src="${esc(u.miniatura || u.media_url || '')}" alt="" loading="lazy">` : `<span class="ig-ult-vazio">${ic('imagem')}</span>`}
          <div><p class="ig-leg">${esc((u.titulo_studio || u.legenda || 'Sem legenda').slice(0, 90))}</p>
            ${u.codigo ? `<a class="cab-cod" href="#/${esc(u.codigo)}">${esc(u.codigo)}</a>` : ''}</div></div>
        <dl class="ig-mini"><div><dt>Alcance</dt><dd>${esc(fmt(u.alcance))}</dd></div><div><dt>Interações</dt><dd>${esc(fmt(u.interacoes))}</dd></div>
          <div><dt>Salvos</dt><dd>${esc(fmt(u.salvos))}</dd></div><div><dt>Compartilh.</dt><dd>${esc(fmt(u.compartilhamentos))}</dd></div></dl>
        ${u.link ? `<a class="mini" href="${esc(u.link)}" target="_blank" rel="noopener">${ic('externo')} Abrir no Instagram</a>` : ''}`
      : '<p class="small muted">Nenhum post coletado ainda.</p>'}
    </section>
  </div>`;
}

function itemPub(x: Pub): string {
  const st = rotuloStatus(x.status);
  const auto = x.publicar_auto !== false && (x.redes || []).includes('instagram');
  const quando = x.data_publicacao ? new Date(x.data_publicacao).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'sem data';
  return `<li><a href="#/${esc(x.codigo)}">
    <span class="ig-quando">${esc(quando)}</span>
    <span class="ig-tit"><span class="cab-cod">${esc(x.codigo)}</span> ${esc(x.titulo)}</span>
    <span class="ig-meta">${(x.redes || []).map(r => `<span class="ig-rede">${esc(REDES[r]?.s || r)}</span>`).join('')}
      <span class="pill ig-st-${esc(x.status)}">${esc(st)}</span>
      ${x.publicacao_estado === 'falhou' ? `<span class="pill p-bad" title="${esc(x.publicacao_erro || '')}">Não publicou</span>`
        : x.status === 'pronta' && auto ? `<span class="pill p-ok" title="Aprovada: o Studio publica no Instagram na hora marcada">${ic('raio')} Publica sozinho</span>` : ''}</span></a></li>`;
}

function estadoConta(i: NonNullable<Painel['integracao']>): string {
  const vence = i.token_expira_em ? Math.round((new Date(i.token_expira_em).getTime() - Date.now()) / 86400e3) : null;
  return `<p class="ig-rot">A conta</p><div class="ig-conta">
    <span>${ic('instagram')} @${esc(i.usuario || '')}</span>
    <span class="small muted">${i.ultima_sincronizacao ? 'Números de ' + esc(new Date(i.ultima_sincronizacao).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) : 'Ainda sem coleta'}</span>
    ${i.ultimo_erro ? `<div class="aviso-box err small">${esc(i.ultimo_erro)}</div>` : ''}
    ${vence != null && vence <= 14 ? `<div class="aviso-box warn small">O token da Meta vence em ${vence} ${vence === 1 ? 'dia' : 'dias'}. A renovação é automática; se ela falhar, conecte de novo em <a href="#/config/integracoes">Integrações</a>.</div>` : ''}
  </div>`;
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
