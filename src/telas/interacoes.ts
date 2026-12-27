/* ============================================================
   INTERAÇÕES (#/interacoes) · quando as pessoas respondem
   Três escalas da mesma pergunta, da mais longa à mais curta:
     1. o mês: um círculo por dia, com o raio na medida dos pontos do
        dia (cada interação vezes o peso do seu tipo). Escolher um dia
        abre o que o compõe e leva a semana junto. Os pesos ficam à
        vista, ao lado do que eles mudam, e quem gere o Studio os salva.
     2. a semana, hora a hora: quando os posts saíram e quando as pessoas
        interagiram; a semana típica junta as últimas oito.
     3. as primeiras 12 horas de cada post, em curtidas por minuto.
   As contas estão em src/instagram/interacoes.ts; os dados, em
   db/studio-1.9.0_interacoes.sql.
   ============================================================ */
import { $, esc, ic, toast } from '../nucleo/soma.js';
import { podeGerirStudio } from '../nucleo/casca';
import { lerMes, lerSemana, lerArrancada, salvarPesos, ErroStudio, type MesLido, type SemanaLida, type ArrancadaLida, type PostCurto } from '../instagram/api';
import { TIPOS, lerPesos, pesoDigitado, pontos, quantas, somar, emBrasilia, diaDaSemana, somarDias, somarMeses, segundaDe, diasDoMes, grade, pico, faixaForte, diaForte,
  mediaPorMinuto, ritmoMedio, ritmoPorHora, mediaAte, parteDas12h, fmtRitmo, umaACada, type Contagem, type Pesos, type Tipo } from '../instagram/interacoes';
import { colunas, mes, semana, regua, fmt, fmtPct, type DiaDaSemana, type DiaDoMes } from '../graficos/graficos';

const SEMANAS = 8, CABEM = 6;
const inM = { mes: null as MesLido | null, dia: null as string | null, pesos: lerPesos(), doBanco: lerPesos(), digitado: {} as Partial<Record<Tipo, string>>,
  semana: null as SemanaLida | null, segunda: null as string | null, tipica: false, dias: 90, arranque: null as ArrancadaLida | null, todos: false };
let pedido = 0;   /* a resposta que chega atrasada não apaga a mais nova */

const DIAS = ['', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
const escreve = (dia: string, o: Intl.DateTimeFormatOptions) => new Date(dia + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC', ...o });
const nomeMes = (m: string) => escreve(m, { month: 'long' }), curto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const nomeDia = (d: string) => `${DIAS[diaDaSemana(d)]}, ${Number(d.slice(8))} de ${nomeMes(d)}`;
const horaDe = (iso: string) => { const i = emBrasilia(iso); return `${i.hora}h${i.minuto ? String(i.minuto).padStart(2, '0') : ''}`; };
const pts = (n: number | null | undefined) => `${fmt(n)} ${Math.round(n || 0) === 1 ? 'ponto' : 'pontos'}`;
const plural = (n: number, um: string, varios: string) => `${fmt(n)} ${n === 1 ? um : varios}`;
const parte = (n: number) => fmtPct(Math.round(n * 100));
const erroEm = (id: string, e: unknown) => { const el = $(id); if (el) el.innerHTML = UI.nota((e as ErroStudio).status === 'sem_migracao' ? 'atencao' : 'erro', `<p>${esc((e as Error).message)}</p>`); };
const contagem = (c: Contagem) => TIPOS.filter(([k]) => c[k]).map(([k, varios, um]) => plural(c[k] as number, um, varios.toLowerCase())).join(', ');

export async function telaInteracoes(): Promise<void> {
  $('#main').innerHTML = UI.cab({ titulo: 'Interações', info: 'Curtidas, comentários, salvamentos e compartilhamentos, em horário de Brasília. Um ponto é uma interação vezes o peso do seu tipo.',
    acoes: [`<button class="btn ghost" onclick="inCsv()">${UI.ic('baixar')} Baixar CSV</button>`] }) + `<div id="in-corpo">${UI.esqueleto(6)}</div>`;
  Object.assign(inM, { mes: null, dia: null, semana: null, segunda: null, arranque: null, digitado: {}, todos: false });
  try { receberMes(await lerMes(null)); } catch (e){ erroEm('#in-corpo', e); return; }
  if (!inM.mes?.desde){ $('#in-corpo').innerHTML = UI.vazio({ titulo: 'Nenhuma leitura do Instagram ainda.', acaoHtml: '<a class="btn ghost" href="#/config/integracoes">Integrações</a>' }); return; }
  $('#in-corpo').innerHTML = `<div class="in-mes"><section class="card" id="in-cal" aria-label="Mês"></section><section class="card" id="in-dia" aria-label="Detalhe"></section></div>
    <section class="card" id="in-sem" aria-label="Semana">${UI.esqueleto(4)}</section><section class="card" id="in-arr" aria-label="Primeiras 12 horas">${UI.esqueleto(4)}</section>`;
  desenharMes(); desenharDia();
  await Promise.all([buscarSemana(segundaDe(inM.mes.hoje)), buscarArranque()]);
}
function receberMes(m: MesLido): void { inM.mes = m; inM.doBanco = lerPesos(m.pesos); if (!Object.keys(inM.digitado).length) inM.pesos = { ...inM.doBanco }; }
const pagina = (rotulo: string, icone: string, acao: string, pode: boolean) => `<button type="button" class="icon-btn sm" aria-label="${rotulo}" title="${rotulo}" onclick="${acao}"${pode ? '' : ' disabled'}>${ic(icone)}</button>`;

/* ---------------- 1. o mês ---------------- */
function desenharMes(): void {
  const m = inM.mes, el = $('#in-cal'); if (!m || !el) return;
  const lidos = new Map(m.dias.map(d => [d.dia, d])), dados: DiaDoMes[] = diasDoMes(m.mes).map(dia => { const c = lidos.get(dia), v = pontos(c, inM.pesos), n = m.posts.filter(p => emBrasilia(p.publicado_em).dia === dia).length;
    return { dia, valor: v, rotulo: nomeDia(dia), futuro: dia > m.hoje, hoje: dia === m.hoje, escolhido: dia === inM.dia, posts: n,
      dica: c ? pts(v) : dia > m.hoje ? 'ainda não chegou' : 'sem leitura', nota: [c && v ? contagem(c) : '', n ? `${plural(n, 'post', 'posts')} no dia` : ''].filter(Boolean).join('. ') }; });
  const antes = !!m.desde && m.mes > m.desde, depois = somarMeses(m.mes, 1) <= m.hoje;
  el.innerHTML = `<header class="ig-cab"><h2>${esc(maiuscula(escreve(m.mes, { month: 'long', year: 'numeric' })))}${UI.info('O raio de cada círculo é proporcional aos pontos do dia, e o maior dia do mês enche a casa. Cada traço no alto é um post que saiu. O dia de hoje ainda está somando.', 'Sobre o calendário')}</h2>
      <span class="in-pag">${pagina('Mês anterior', 'back', 'inMes(-1)', antes)}${pagina('Próximo mês', 'chevron', 'inMes(1)', depois)}</span></header>
    ${mes(dados, { titulo: `Pontos por dia em ${nomeMes(m.mes)}`, aoEscolher: 'inDia', semanaDe: diaDaSemana, escreve: pts })}`;
}

function desenharDia(): void {
  const m = inM.mes, el = $('#in-dia'); if (!m || !el) return;
  const dia = inM.dia, lido = dia ? m.dias.find(d => d.dia === dia) : undefined, c = dia ? lido || {} : somar(m.dias), total = pontos(c, inM.pesos);
  const teto = Math.max(1, ...TIPOS.map(([k]) => (c[k] || 0) * inM.pesos[k])), gere = podeGerirStudio(), mexeu = TIPOS.some(([k]) => inM.pesos[k] !== inM.doBanco[k]), zerado = TIPOS.every(([k]) => !inM.pesos[k]);
  const ant = !dia && m.anterior ? pontos(m.anterior, inM.pesos) : null, dif = ant ? ((total || 0) - ant) / ant * 100 : null;
  const posts = dia ? m.posts.filter(p => emBrasilia(p.publicado_em).dia === dia) : [], fortes = dia ? [] : m.dias.map(d => ({ ...d, v: pontos(d, inM.pesos) || 0 })).filter(d => d.v).sort((a, b) => b.v - a.v).slice(0, 5);
  el.innerHTML = `<header class="ig-cab"><h2>${esc(maiuscula(dia ? nomeDia(dia) : nomeMes(m.mes)))}</h2>${dia ? `<button type="button" class="btn ghost mini" onclick="inDia('')">Ver o mês</button>` : ''}</header>
    <p class="ig-num"><b class="ig-valor">${esc(fmt(total, true))}</b><span class="ig-sub">pontos, de ${esc(plural(quantas(c), 'interação', 'interações'))}</span></p>
    ${dif != null ? `<p class="ig-sub"><span class="ig-delta ${dif >= 0 ? 'sobe' : 'desce'}"><span aria-hidden="true">${dif >= 0 ? '▲' : '▼'}</span> ${esc(fmtPct(Math.abs(dif)))}</span> ${dif >= 0 ? 'a mais' : 'a menos'} que em ${esc(nomeMes(m.anterior!.ate))}, até o dia ${Number(m.anterior!.ate.slice(8))}</p>` : ''}
    <table class="in-pesos"><thead><tr><th scope="col">Tipo</th><th scope="col" class="num">Quantas</th><th scope="col" class="num">Peso</th><th scope="col" class="num">Pontos</th></tr></thead>
      <tbody>${TIPOS.map(([k, nome]) => { const n = c[k], p = (n || 0) * inM.pesos[k], ruim = inM.digitado[k] != null && pesoDigitado(inM.digitado[k] as string) == null;
        return `<tr><th scope="row">${gere ? `<label for="in-p-${k}">${nome}</label>` : nome}</th><td class="num">${esc(fmt(n))}</td>
          <td class="num">${gere ? `<input id="in-p-${k}" inputmode="decimal" autocomplete="off" maxlength="4" value="${esc(inM.digitado[k] ?? String(inM.pesos[k]).replace('.', ','))}"${ruim ? ' aria-invalid="true"' : ''} aria-label="Peso de ${nome.toLowerCase()}" oninput="inPeso('${k}', this.value)">` : esc(String(inM.pesos[k]).replace('.', ','))}</td>
          <td class="num"><b>${esc(fmt(p))}</b></td></tr><tr class="in-barra" aria-hidden="true"><td colspan="4">${regua(p, teto, { tom: p === teto ? 'gr-forte' : 'gr-fraco', altura: 10 })}</td></tr>`; }).join('')}</tbody></table>
    ${gere && (mexeu || Object.keys(inM.digitado).length) ? `<div class="in-salvar"><button type="button" class="btn solid mini" onclick="inSalvar()"${mexeu && !zerado ? '' : ' disabled'}>Salvar pesos</button><button type="button" class="btn ghost mini" onclick="inDesfazer()">Desfazer</button>
      <span class="ig-sub">${zerado ? 'Algum peso precisa ser maior que zero.' : 'Vale para toda a equipe.'}</span></div>` : ''}
    ${dia ? `<h3 class="ig-rot">Posts do dia</h3>${posts.length ? `<ul class="in-lista">${posts.map(p => linhaPost(p, horaDe(p.publicado_em))).join('')}</ul>` : '<p class="ig-sub">Nenhum.</p>'}`
      : fortes.length ? `<h3 class="ig-rot">Dias mais fortes</h3><ol class="in-fortes">${fortes.map((d, i) => `<li><button type="button" onclick="inDia('${d.dia}')"><span>${esc(DIAS[diaDaSemana(d.dia)])}, ${Number(d.dia.slice(8))}</span><b>${esc(fmt(d.v))}</b>${regua(d.v, fortes[0].v, { tom: i ? 'gr-fraco' : 'gr-forte', altura: 10 })}</button></li>`).join('')}</ol>` : ''}`;
}
const miniatura = (p: PostCurto) => p.miniatura ? `<img src="${esc(p.miniatura)}" alt="" loading="lazy">` : `<span class="an-sem">${ic('imagem')}</span>`;
function linhaPost(p: PostCurto, quando: string): string {
  const t = esc((p.titulo || 'Sem legenda').slice(0, 90));
  return `<li>${miniatura(p)}<span class="tx">${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">${t}</a>` : t}<small>${esc(quando)}${p.codigo ? ` <a class="cab-cod" href="#/${esc(p.codigo)}">${esc(p.codigo)}</a>` : ''}</small></span></li>`;
}

/* ---------------- 2. a semana ---------------- */
async function buscarSemana(segunda: string): Promise<void> {
  const eu = ++pedido; inM.segunda = segunda; $('#in-sem')?.setAttribute('aria-busy', 'true');
  try {
    /* a semana típica termina na última que já fechou */
    const s = await lerSemana(inM.tipica ? somarDias(segundaDe(inM.mes!.hoje), -7) : segunda, inM.tipica ? SEMANAS : 1);
    if (eu !== pedido) return; inM.semana = s; desenharSemana();
  } catch (e){ if (eu === pedido) erroEm('#in-sem', e); }
  $('#in-sem')?.removeAttribute('aria-busy');
}
function desenharSemana(): void {
  const s = inM.semana, m = inM.mes, el = $('#in-sem'); if (!s || !m || !el) return;
  const g = grade(s.horas, inM.pesos), agora = emBrasilia(new Date()), lidas = new Map(s.horas.map(h => [h.dia + '-' + h.hora, h]));
  const p = pico(g), f = faixaForte(g), d = diaForte(g), instantes = s.posts.map(x => ({ x, i: emBrasilia(x.publicado_em) }));
  const naFaixa = f ? instantes.filter(({ i }) => (i.hora - f.de + 24) % 24 < 3).length : 0, fora = pontos(s.sem_hora, inM.pesos) || 0;
  const linhas: DiaDaSemana[] = Array.from({ length: 7 }, (_, k) => { const dia = somarDias(s.inicio, k), nome = DIAS[k + 1], tot = g[k].reduce((a, b) => a + b, 0), passou = (h: number) => inM.tipica || dia < agora.dia || (dia === agora.dia && h <= agora.hora);
    const saem = instantes.filter(({ i }) => i.semana === k + 1);
    return { rotulo: `<b>${nome.slice(0, 3)}</b>${inM.tipica ? '' : ` ${Number(dia.slice(8))}`}`, nome: inM.tipica ? nome : `${nome} ${Number(dia.slice(8))}`, destaque: !inM.tipica && dia === (inM.dia || (dia === m.hoje ? dia : '')),
      horas: g[k].map((v, h) => passou(h) ? v : null), total: dia > m.hoje && !inM.tipica ? '' : fmt(tot),
      dicas: g[k].map((v, h) => { const c = lidas.get(`${k + 1}-${h}`), l = saem.filter(({ i }) => i.hora === h).map(({ x, i }) => `${inM.tipica ? '' : `${i.hora}h${String(i.minuto).padStart(2, '0')}, `}${(x.titulo || 'Sem legenda').slice(0, 50)}`), prog = s.programados.filter(x => { const i = emBrasilia(x.data_publicacao); return i.semana === k + 1 && i.hora === h; });
        return [prog.length ? `programado: ${prog.map(x => x.titulo.slice(0, 50)).join('; ')}` : '', l.length ? `saiu: ${l.length > 2 ? plural(l.length, 'post', 'posts') : l.join('; ')}` : '', passou(h) ? c && v ? pts(v) + (inM.tipica ? ' em média' : '') : 'nenhuma interação' : prog.length ? '' : 'ainda não chegou'].filter(Boolean).join('. '); }),
      marcas: [...saem.map(({ i, x }) => ({ hora: i.hora, minuto: i.minuto, rotulo: horaDe(x.publicado_em) })),
        ...s.programados.map(x => ({ i: emBrasilia(x.data_publicacao), x })).filter(({ i }) => i.semana === k + 1).map(({ i, x }) => ({ hora: i.hora, minuto: i.minuto, rotulo: horaDe(x.data_publicacao), previsto: true }))] }; });
  const fim = somarDias(s.inicio, 6), hoje = segundaDe(m.hoje), h = (n: number) => n + 'h';
  const fato = (nome: string, valor: string, nota: string) => `<div><dt>${nome}</dt><dd>${esc(valor)}</dd><dd class="ig-sub">${esc(nota)}</dd></div>`;
  el.innerHTML = `<header class="ig-cab"><h2>${inM.tipica ? 'Semana típica' : `${Number(s.inicio.slice(8))}${s.inicio.slice(5, 7) === fim.slice(5, 7) ? '' : ` de ${esc(nomeMes(s.inicio))}`} a ${Number(fim.slice(8))} de ${esc(nomeMes(fim))}`}${UI.info(
        `Cada post é lido de hora em hora nas primeiras 48 horas, e o que chega entre duas leituras se divide entre elas. Depois disso a leitura é diária: essas interações contam no mês, não aqui.${inM.tipica ? ` A semana típica é a média das ${s.semanas} últimas semanas completas, com o que está programado para os próximos 7 dias.` : ''}`, 'Sobre a semana')}</h2>
      ${inM.tipica ? '' : `<span class="in-pag">${pagina('Semana anterior', 'back', 'inSemana(-7)', !!s.desde && s.inicio > s.desde)}${pagina('Próxima semana', 'chevron', 'inSemana(7)', s.inicio < hoje)}</span>`}
      <div class="seg" role="radiogroup" aria-label="Semana">${[['', 'Uma semana'], ['1', 'Semana típica']].map(([k, t]) => `<button type="button" role="radio" aria-checked="${!!k === inM.tipica}" class="${!!k === inM.tipica ? 'on' : ''}" onclick="inTipica(${!!k})">${t}</button>`).join('')}</div></header>
    ${p && f && d ? `<dl class="in-fatos">${fato('Hora mais ativa', `${DIAS[p.dia].slice(0, 3)}, ${h(p.hora)}`, pts(p.pontos) + (inM.tipica ? ' em média' : ''))}${fato('Faixa mais ativa', `${h(f.de)} às ${h(f.ate)}`, `${parte(f.parte)} dos pontos`)}${fato('Dia mais ativo', DIAS[d.dia], `${parte(d.parte)} dos pontos`)}
      ${fato('Posts nessa faixa', `${naFaixa} de ${s.posts.length}`, `${s.posts.length === 1 ? 'saiu' : 'saíram'} das ${h(f.de)} às ${h(f.ate)}`)}</dl>` : ''}
    ${semana(linhas, { titulo: inM.tipica ? 'Pontos por hora na semana típica' : 'Pontos por hora na semana', marcasSemNome: inM.tipica, vazio: 'Nenhuma interação lida de hora em hora nesta semana.' })}
    <p class="in-legenda"><span><i class="saiu"></i> post publicado</span>${s.programados.length ? '<span><i class="saiu previsto"></i> programado</span>' : ''}${fora ? `<span>${esc(pts(fora))} ${Math.round(fora) === 1 ? 'chegou' : 'chegaram'} depois das 48 horas, sem hora</span>` : ''}</p>`;
}

/* ---------------- 3. as primeiras 12 horas ---------------- */
async function buscarArranque(): Promise<void> {
  const el = $('#in-arr'); el?.setAttribute('aria-busy', 'true');
  const dias = inM.dias;
  try { const a = await lerArrancada(dias); if (dias !== inM.dias) return; inM.arranque = a; desenharArranque(); } catch (e){ erroEm('#in-arr', e); }
  el?.removeAttribute('aria-busy');
}
function desenharArranque(): void {
  const a = inM.arranque, el = $('#in-arr'); if (!a || !el) return;
  const media = mediaPorMinuto(a.posts), ritmo = ritmoMedio(a.posts), p12 = parteDas12h(a.posts), completos = a.posts.filter(p => p.completo);
  /* o que ainda está nas 12 horas vem primeiro; depois, do mais rápido ao mais lento */
  const l = [...a.posts].sort((x, y) => Number(x.completo) - Number(y.completo) || y.por_minuto - x.por_minuto), vis = inM.todos ? l : l.slice(0, CABEM);
  const teto = Math.max(.001, ...completos.map(p => p.por_minuto)), altura = Math.max(.001, ...a.posts.flatMap(p => ritmoPorHora(p.curva).map(v => v || 0)));
  el.innerHTML = `<header class="ig-cab"><h2>Primeiras 12 horas${UI.info('Curtidas por minuto: o que o post juntou até completar 12 horas, dividido por 720. Quem ainda não completou fica fora da média e se compara com ela no mesmo tempo no ar. Stories não têm curtidas.', 'Sobre as curtidas por minuto')}</h2>
      <div class="seg" role="radiogroup" aria-label="Período">${[30, 90, 180, 365].map(n => `<button type="button" role="radio" aria-checked="${n === inM.dias}" class="${n === inM.dias ? 'on' : ''}" onclick="inPeriodo(${n})">${n === 365 ? '1 ano' : n + ' dias'}</button>`).join('')}</div></header>
    ${!a.posts.length ? UI.vazio({ titulo: `Nenhum post com leitura nas primeiras 12 horas em ${inM.dias} dias.` }) : `<div class="in-arr">
      <div class="in-ritmo"><p class="ig-num"><b class="ig-valor">${esc(fmtRitmo(media))}</b><span class="ig-sub">${media == null ? 'nenhum post completou 12 horas' : `curtidas por minuto, ${esc(umaACada(media))}<br>média de ${esc(plural(completos.length, 'post', 'posts'))}`}</span></p>
        ${media == null ? '' : colunas(ritmo.map((v, i) => ({ rotulo: `${i + 1}ª`, valor: v, dica: `${fmtRitmo(v)} por minuto, ${plural(Math.round((v || 0) * 60), 'curtida', 'curtidas')}` })), { titulo: 'Curtidas por minuto em cada hora depois de sair', altura: 132, rotulosX: 'todos', escreve: fmtRitmo })}
        <p class="ig-sub">${[p12 != null ? `${parte(p12)} das curtidas de 48 horas chegam nas 12 primeiras.` : '', a.sem_leitura ? `${plural(a.sem_leitura, 'post', 'posts')} sem leitura nesse intervalo.` : ''].filter(Boolean).join(' ')}</p></div>
      <ol class="in-posts">${vis.map(p => { const i = emBrasilia(p.publicado_em), hs = Math.floor(p.minutos / 60), min = Math.round(p.minutos % 60);
        /* em curso, a comparação é com a média no mesmo tempo no ar */
        const meta = p.completo ? media : mediaAte(a.posts, p.minutos), lido = [hs ? `${hs}\u00a0h` : '', min ? `${min}\u00a0min` : ''].filter(Boolean).join('\u00a0'), t = p.completo ? teto : Math.max(p.por_minuto, meta || 0) * 1.1 || 1;
        return `<li>${miniatura(p)}<span class="tx">${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">${esc((p.titulo || 'Sem legenda').slice(0, 80))}</a>` : esc((p.titulo || 'Sem legenda').slice(0, 80))}
            <small>${esc(`${DIAS[i.semana].slice(0, 3)}, ${curto(i.dia)}, ${horaDe(p.publicado_em)}`)}${p.completo ? '' : ` <b class="in-curso">em curso, ${esc(lido)}</b>`}</small></span>
          <span class="in-curva" title="Curtidas em cada uma das 12 horas">${UI.barrinhas({ forma: 'historico', dados: ritmoPorHora(p.curva), casas: 12, de: 0, ate: altura, zonas: [[0, 'barra-vazia'], [1e-6, 'gr-fraco']], altura: 30 })}</span>
          <span class="num"><span><b>${esc(fmtRitmo(p.por_minuto))}</b> por minuto${!p.completo && meta != null ? `, a média em ${esc(lido)} é ${esc(fmtRitmo(meta))}` : ''}</span>${regua(p.por_minuto, t, { meta, tom: p.completo && p.por_minuto === teto ? 'gr-forte' : 'gr-fraco', rotulo: `${fmtRitmo(p.por_minuto)} por minuto${meta != null ? `, a média é ${fmtRitmo(meta)}` : ''}` })}</span></li>`; }).join('')}</ol></div>
      ${l.length > CABEM ? `<button type="button" class="btn ghost mini in-mais" onclick="inTodos()">${inM.todos ? 'Ver menos' : `Ver os ${l.length} posts`}</button>` : ''}`}`;
}

/* ---------------- o que os botões chamam ---------------- */
export async function inMes(n: number): Promise<void> {
  if (!inM.mes) return; $('#in-cal')?.setAttribute('aria-busy', 'true');
  try { receberMes(await lerMes(somarMeses(inM.mes.mes, n))); inM.dia = null; desenharMes(); desenharDia(); $(`#in-cal .icon-btn[onclick="inMes(${n})"]`)?.focus(); }
  catch (e){ toast((e as Error).message, true); }
  $('#in-cal')?.removeAttribute('aria-busy');
}
export function inDia(dia: string): void {
  inM.dia = dia && dia !== inM.dia ? dia : null; desenharMes(); desenharDia();
  $(`#in-cal .gr-dia[onclick*="${dia || inM.mes?.hoje}"]`)?.focus({ preventScroll: true });
  if (inM.dia && !inM.tipica && segundaDe(inM.dia) !== inM.segunda) buscarSemana(segundaDe(inM.dia)); else desenharSemana();
}
export function inPeso(k: Tipo, texto: string): void {
  const v = pesoDigitado(texto); inM.digitado[k] = texto; if (v != null) inM.pesos[k] = v;
  const antes = $(`#in-p-${k}`) as HTMLInputElement | null, cursor = antes?.selectionStart ?? texto.length;
  desenharMes(); desenharDia(); desenharSemana();
  const el = $(`#in-p-${k}`) as HTMLInputElement | null; el?.focus({ preventScroll: true }); el?.setSelectionRange(cursor, cursor);
}
export function inDesfazer(): void { inM.pesos = { ...inM.doBanco }; inM.digitado = {}; desenharMes(); desenharDia(); desenharSemana(); }
export async function inSalvar(): Promise<void> {
  const ruim = TIPOS.find(([k]) => inM.digitado[k] != null && pesoDigitado(inM.digitado[k] as string) == null);
  if (ruim) return toast(`Peso de ${ruim[1].toLowerCase()}: de 0 a 10.`, true);
  try { const r = await salvarPesos(inM.pesos as Pesos); inM.doBanco = lerPesos(r.pesos); inM.pesos = { ...inM.doBanco }; inM.digitado = {}; toast('Pesos salvos.'); desenharMes(); desenharDia(); desenharSemana(); }
  catch (e){ toast((e as Error).message, true); }
}
export function inSemana(n: number): void { if (!inM.segunda) return; if (inM.dia){ inM.dia = null; desenharMes(); desenharDia(); } buscarSemana(somarDias(inM.segunda, n)); }
export function inTipica(sim: boolean): void { inM.tipica = sim; buscarSemana(inM.dia ? segundaDe(inM.dia) : inM.segunda || segundaDe(inM.mes!.hoje)); }
export function inPeriodo(n: number): void { inM.dias = n; inM.todos = false; buscarArranque(); }
export function inTodos(): void { inM.todos = !inM.todos; desenharArranque(); $('.in-mais')?.focus(); }
export function inCsv(): void {
  const m = inM.mes; if (!m) return;
  const cel = (v: unknown) => { const s = v == null ? '' : String(v).replace('.', ','); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const linhas = [['dia', ...TIPOS.map(([k]) => k), 'interacoes', 'pontos', 'posts'], ...m.dias.map(d => [d.dia, ...TIPOS.map(([k]) => d[k]), quantas(d), Math.round((pontos(d, inM.pesos) || 0) * 10) / 10, m.posts.filter(p => emBrasilia(p.publicado_em).dia === d.dia).length])];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + linhas.map(r => r.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `instagram-interacoes-${m.mes.slice(0, 7)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
Object.assign(window, { inMes, inDia, inPeso, inDesfazer, inSalvar, inSemana, inTipica, inPeriodo, inTodos, inCsv });
