/* ============================================================
   METAS · cada indicador contra o próprio histórico
   A meta é a mediana das janelas do mesmo tamanho nos 12 meses de
   antes. Igual ou acima é satisfatório; abaixo, não. Zero nunca é
   satisfatório, mesmo quando a mediana também é zero. Com uma janela só
   de histórico, ou nenhuma, não há julgamento.
   Aqui só há contas: o rosto e a análise são de src/telas/satisfacao.ts,
   e as janelas vêm de db/studio-1.10.0_tendencias.sql.
   Nenhuma observação diz causa. Cada uma tem uma amostra mínima, e sem
   ela não aparece.
   ============================================================ */
import { pontos, somarDias, diaDaSemana, emBrasilia, type Arrancada, type Contagem, type Pesos, type Tipo } from './interacoes';
import { formatoDe, nomeDoFormato, type Formato } from './formatos';
import type { Tendencias, JanelaLida, Cronograma, Marcada, NaIdade, PostNaIdade, Dentro, DiaDaConta, PostDaJanela, PostCurto } from './api';

export type Unidade = 'n' | 'saldo' | '%' | 'ritmo' | 'semana';
export type Escala = 'periodo' | 'semana' | 'mes' | 'dia' | 'post';
export type Medida = 'saldo' | 'alcance' | 'engajamento' | 'visualizacoes' | 'interacoes' | 'engajadas' | 'ritmo' | 'posts' | 'aderencia' | 'pontos' | Tipo;
export interface Janela { de: string; ate: string; valor: number; titulo?: string; link?: string | null; formato?: Formato; /** no numerador e no denominador, quando é uma taxa */ parte?: number; todo?: number }
export interface Indicador {
  medida: Medida; nome: string; un: Unidade; escala: Escala; dias: number;
  atual: Janela | null; /** da mais nova à mais antiga */ antes: Janela[]; /** a mesma época do ano anterior */ ano: Janela | null;
  /** alcance e contas engajadas: o total da Meta ou a soma dos dias, dos dois lados da comparação */ conta?: 'total' | 'soma' }

/* ---------------- escrever ---------------- */
const f1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }), f0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
export function arredondar(v: number, un: Unidade): number { const c = un === '%' || un === 'semana' ? 10 : un === 'ritmo' ? (Math.abs(v) < .01 ? 1000 : 100) : 1; return Math.round(v * c) / c || 0; }
export function escrever(v: number | null | undefined, un: Unidade): string {
  if (v == null) return '—'; const n = arredondar(v, un);
  if (un === '%') return f1.format(n) + '%';
  if (un === 'semana') return f1.format(n);
  if (un === 'ritmo') return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: n ? 2 : 0, maximumFractionDigits: 3 }).format(n);
  return (un === 'saldo' && n > 0 ? '+' : '') + f0.format(n);
}
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], SEMANA = ['', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
/** 03/02, com o ano quando não é o de ref */
export const data = (d: string, ref: string): string => `${d.slice(8)}/${d.slice(5, 7)}${d.slice(0, 4) === ref.slice(0, 4) ? '' : '/' + d.slice(2, 4)}`;
const fimDoMes = (d: string) => somarDias(d, 1).slice(8) === '01';
export function quando(j: Janela, e: Escala, ref: string): string {
  if (e === 'post') return data(j.de, ref);
  if (e === 'dia') return `${SEMANA[diaDaSemana(j.de)]}, ${data(j.de, ref)}`;
  if (e === 'mes') { const m = MESES[Number(j.de.slice(5, 7)) - 1] + (j.de.slice(0, 4) === ref.slice(0, 4) ? '' : ` de ${j.de.slice(0, 4)}`); return fimDoMes(j.ate) ? m : `1 a ${Number(j.ate.slice(8))} de ${m}`; }
  return j.de === j.ate ? data(j.de, ref) : `${data(j.de, ref)} a ${data(j.ate, ref)}`;
}
/** 12 períodos, 4 semanas, 1 mês, 9 terças, 20 posts */
export function contar(n: number, i: Indicador): string {
  const dia = i.atual ? SEMANA[diaDaSemana(i.atual.de)] : 'dia', um = { periodo: 'período', semana: 'semana', mes: 'mês', dia, post: 'post' }[i.escala];
  return `${f0.format(n)} ${n === 1 ? um : i.escala === 'mes' ? 'meses' : um + 's'}`;
}

/* ---------------- a meta ---------------- */
export function mediana(l: number[]): number | null {
  if (!l.length) return null; const o = [...l].sort((a, b) => a - b), m = o.length >> 1; return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}
export type ChaveBase = 'historico' | '90' | 'anterior' | 'ano' | 'formato' | 'melhor';
export interface Base { chave: ChaveBase; nome: string; nota: string; valor: number }
const dias = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);
/** até onde vai o histórico: 12 meses, 4 meses, 45 dias, 3 anos */
export function extensao(i: Indicador): string {
  const n = i.atual && i.antes.length ? dias(i.antes[i.antes.length - 1].de, i.atual.de) : 0, m = Math.round(n / 30.4);
  return n < 61 ? `${n} ${n === 1 ? 'dia' : 'dias'}` : m < 18 ? `${m === 11 || m === 13 ? 12 : m} meses` : `${f1.format(Math.round(n / 182.5) / 2)} anos`;
}
/** as bases de comparação que este indicador tem. A primeira é a meta */
export function bases(i: Indicador): Base[] {
  const a = i.atual, l: Base[] = []; if (!a) return l;
  const v = (x: Janela[]) => mediana(x.map(j => j.valor)) as number, ref = a.ate, nomes = { periodo: 'Período', semana: 'Semana', mes: 'Mês', dia: 'Dia', post: 'Post' }, u = i.antes[0];
  if (i.antes.length >= 2) l.push({ chave: 'historico', nome: `Mediana de ${extensao(i)}`, nota: `${contar(i.antes.length, i)} desde ${data(i.antes[i.antes.length - 1].de, ref)}`, valor: v(i.antes) });
  const r = i.antes.filter(j => dias(j.de, a.de) <= 90);
  if (i.dias <= 30 && r.length >= 2 && r.length < i.antes.length) l.push({ chave: '90', nome: 'Mediana de 90 dias', nota: contar(r.length, i), valor: v(r) });
  const fmt = i.antes.filter(j => j.formato && j.formato === a.formato);
  if (a.formato && fmt.length >= 2 && fmt.length < i.antes.length) l.push({ chave: 'formato', nome: `Mediana de ${nomeDoFormato(a.formato, true).toLowerCase()}`, nota: contar(fmt.length, i), valor: v(fmt) });
  /* a anterior só vale se for mesmo a que vem antes: com um buraco no meio, não é */
  if (u && (i.escala === 'post' || dias(u.ate, a.de) <= (i.escala === 'dia' ? 7 : i.escala === 'periodo' ? 1 : 31))) l.push({ chave: 'anterior', nome: `${nomes[i.escala]} anterior`, nota: quando(u, i.escala, ref) + (u.titulo ? `, ${u.titulo.slice(0, 40)}` : ''), valor: u.valor });
  if (i.ano) l.push({ chave: 'ano', nome: 'Um ano antes', nota: quando(i.ano, i.escala, ref), valor: i.ano.valor });
  if (i.antes.length >= 2) { const m = i.antes.reduce((x, y) => y.valor > x.valor ? y : x); l.push({ chave: 'melhor', nome: `Melhor ${nomes[i.escala].toLowerCase()}`, nota: quando(m, i.escala, ref) + (m.titulo ? `, ${m.titulo.slice(0, 40)}` : ''), valor: m.valor }); }
  return l;
}
export type Situacao = 'bom' | 'ruim' | 'sem';
export interface Avaliacao { situacao: Situacao; valor: number | null; base: Base | null; /** quanto passa ou falta, de 0 a 1; null quando a meta é zero */ dif: number | null; seta: 'sobe' | 'desce' | 'igual' | null }
/* o número escrito é o que se compara: 4,3% contra 4,3% está na meta */
export const alcancou = (v: number, meta: number, un: Unidade): boolean => arredondar(v, un) > 0 && arredondar(v, un) >= arredondar(meta, un);
export function avaliar(i: Indicador | null | undefined, chave: ChaveBase = 'historico'): Avaliacao {
  const a = i?.atual; if (!i || !a) return { situacao: 'sem', valor: null, base: null, dif: null, seta: null };
  const l = bases(i), b = l.find(x => x.chave === chave) || null, u = l.find(x => x.chave === 'anterior'), va = arredondar(a.valor, i.un), vu = u ? arredondar(u.valor, i.un) : 0, vb = b ? arredondar(b.valor, i.un) : 0;
  const passo = u ? (va - vu) / Math.max(Math.abs(vu), i.un === 'saldo' ? 1 : 1e-9) : 0;
  return { situacao: !b ? 'sem' : alcancou(a.valor, b.valor, i.un) ? 'bom' : 'ruim', valor: a.valor, base: b, dif: b && vb ? (va - vb) / Math.abs(vb) : null, seta: !u ? null : passo > .03 ? 'sobe' : passo < -.03 ? 'desce' : 'igual' };
}
/** a distância, por extenso: 8% acima; em taxas, pontos percentuais */
export function distancia(v: number, base: number, un: Unidade): string {
  const a = arredondar(v, un), b = arredondar(base, un), d = arredondar(a - b, un); if (!d) return 'igual';
  if (un === '%') return `${f1.format(Math.abs(d))} p.p. ${d > 0 ? 'acima' : 'abaixo'}`;
  if (un === 'saldo' || !b) return `${escrever(Math.abs(d), un === 'saldo' ? 'n' : un)} ${d > 0 ? 'acima' : 'abaixo'}`;
  const p = Math.abs(d / b) * 100; return `${p < 1 ? 'menos de 1' : f0.format(p)}% ${d > 0 ? 'acima' : 'abaixo'}`;
}

/* ---------------- montar cada indicador ---------------- */
const janela = (j: JanelaLida, valor: number | null | undefined, parte?: number, todo?: number): Janela | null => valor == null || !Number.isFinite(valor) ? null : { de: j.de, ate: j.ate, valor, ...(todo != null ? { parte, todo } : {}) };
const ESCALA = { dias: 'periodo', semana: 'semana', mes: 'mes', dia: 'dia' } as const;
function montar(t: Tendencias, medida: Medida, nome: string, un: Unidade, f: (j: JanelaLida) => Janela | null, conta?: 'total' | 'soma'): Indicador {
  const l = t.janelas.map(j => ({ k: j.k, j: f(j) })), de = (k: number) => l.find(x => x.k === k)?.j || null;
  return { medida, nome, un, escala: ESCALA[t.modo], dias: t.modo === 'dias' ? t.dias : t.modo === 'mes' ? 30 : t.modo === 'semana' ? 7 : 1, atual: de(0),
    antes: l.filter(x => x.k > 0 && x.j).sort((a, b) => a.k - b.k).map(x => x.j as Janela), ano: de(t.modo === 'dias' ? -1 : t.modo === 'mes' ? 12 : 52), ...(conta && t.modo !== 'dia' ? { conta } : {}) };
}
/* o total da Meta com o total, ou a soma dos dias com a soma: a que tiver histórico */
function qualConta(t: Tendencias, k: 'alcance' | 'engajadas'): 'total' | 'soma' {
  const s = `${k}_dias` as const, a = t.janelas.find(j => j.k === 0), nT = t.janelas.filter(j => j.k > 0 && j[k] != null).length, nS = t.janelas.filter(j => j.k > 0 && j[s] != null).length;
  if (a?.[k] == null) return 'soma'; if (a[s] == null) return 'total';
  return nT >= 2 && nT * 2 >= nS || nS < 2 ? 'total' : 'soma';
}
export type DaConta = 'saldo' | 'alcance' | 'engajamento' | 'visualizacoes' | 'interacoes' | 'engajadas' | 'ritmo';
/** os sete indicadores que vêm da conta */
export function daConta(t: Tendencias): Record<DaConta, Indicador> {
  const cA = qualConta(t, 'alcance'), cE = qualConta(t, 'engajadas'), alc = (j: JanelaLida) => cA === 'total' ? j.alcance : j.alcance_dias, inter = (j: JanelaLida) => j.interacoes ?? j.interacoes_dias, a = t.janelas.find(j => j.k === 0);
  const saiu = a?.deixaram != null;   /* sem quem deixou de seguir, a conta é só dos novos, em todas as janelas */
  return {
    saldo: montar(t, 'saldo', saiu ? 'Saldo de seguidores' : 'Seguidores novos', 'saldo', j => janela(j, j.novos == null || (saiu && j.deixaram == null) ? null : j.novos - (saiu ? j.deixaram as number : 0))),
    alcance: montar(t, 'alcance', 'Alcance', 'n', j => janela(j, alc(j)), cA),
    engajamento: montar(t, 'engajamento', 'Engajamento', '%', j => { const n = inter(j), d = alc(j); return n == null || !d ? null : janela(j, n / d * 100, n, d); }, cA),
    visualizacoes: montar(t, 'visualizacoes', 'Visualizações', 'n', j => janela(j, j.visualizacoes ?? j.visualizacoes_dias)),
    interacoes: montar(t, 'interacoes', 'Interações', 'n', j => janela(j, inter(j))),
    engajadas: montar(t, 'engajadas', 'Contas engajadas', 'n', j => janela(j, cE === 'total' ? j.engajadas : j.engajadas_dias), cE),
    ritmo: montar(t, 'ritmo', 'Curtidas por minuto nas 12 primeiras horas', 'ritmo', j => janela(j, j.ritmo, undefined, j.ritmo_posts))
  };
}
/** os pontos (com os pesos da equipe) e cada tipo de interação */
export function deInteracoes(t: Tendencias, p: Pesos): Record<'pontos' | Tipo, Indicador> {
  const um = (k: Tipo, nome: string) => montar(t, k, nome, 'n', j => janela(j, j[k]));
  return { pontos: montar(t, 'pontos', 'Pontos', 'n', j => janela(j, pontos(j, p))), curtidas: um('curtidas', 'Curtidas'), comentarios: um('comentarios', 'Comentários'), salvos: um('salvos', 'Salvamentos'), compartilhamentos: um('compartilhamentos', 'Compartilhamentos') };
}
/** posts por semana e o que saiu na data marcada */
export function doCronograma(c: Cronograma): { posts: Indicador; aderencia: Indicador } {
  const t: Tendencias = { status: 'ok', modo: 'dias', dias: c.dias, ate: c.ate, aberta: false, janelas: c.janelas as JanelaLida[] }, x = (j: JanelaLida) => j as unknown as Cronograma['janelas'][number];
  return { posts: montar(t, 'posts', 'Posts por semana', 'semana', j => janela(j, x(j).posts == null ? null : (x(j).posts as number) / c.dias * 7, x(j).posts, c.dias)),
    aderencia: montar(t, 'aderencia', 'No prazo', '%', j => x(j).marcados ? janela(j, (x(j).no_prazo || 0) / (x(j).marcados as number) * 100, x(j).no_prazo || 0, x(j).marcados) : null) };
}
const doPost = (p: PostCurto, valor: number | null | undefined, extra: Partial<Janela> = {}): Janela | null => { const d = emBrasilia(p.publicado_em).dia; return valor == null || !Number.isFinite(valor) ? null : { de: d, ate: d, valor, titulo: p.titulo || 'Sem legenda', link: p.link, formato: formatoDe(p), ...extra }; };
const maisNovo = (a: PostCurto, b: PostCurto) => b.publicado_em.localeCompare(a.publicado_em);
const listaDePosts = (medida: Medida, nome: string, un: Unidade, atual: Janela | null, outros: (Janela | null)[]): Indicador => ({ medida, nome, un, escala: 'post', dias: 0, atual, antes: outros.filter((x): x is Janela => !!x), ano: null });
export type DoPost = 'engajamento' | 'alcance' | 'interacoes' | 'salvos' | 'compartilhamentos';
/** o último post contra os outros, cada um lido na mesma idade */
export function doUltimoPost(n: NaIdade): Record<DoPost, Indicador> {
  const l = [...n.outros].sort(maisNovo), um = (k: DoPost, nome: string, un: Unidade, f: (p: PostNaIdade) => Janela | null) => listaDePosts(k, nome, un, n.post ? f(n.post) : null, l.map(f));
  return { engajamento: um('engajamento', 'Engajamento do post', '%', p => p.alcance && p.interacoes != null ? doPost(p, p.interacoes / p.alcance * 100, { parte: p.interacoes, todo: p.alcance }) : null),
    alcance: um('alcance', 'Alcance do post', 'n', p => doPost(p, p.alcance)), interacoes: um('interacoes', 'Interações do post', 'n', p => doPost(p, p.interacoes)),
    salvos: um('salvos', 'Salvamentos do post', 'n', p => doPost(p, p.salvos)), compartilhamentos: um('compartilhamentos', 'Compartilhamentos do post', 'n', p => doPost(p, p.compartilhamentos)) };
}
/** curtidas por minuto que um post tinha com o mesmo tempo no ar */
export function ritmoAte(x: Arrancada, minutos: number): number | null {
  if (minutos >= 720) return x.completo ? x.por_minuto : null;
  const m = Math.max(1, minutos), i = Math.min(11, Math.floor(m / 60)), a = x.curva[i], b = x.curva[i + 1]; return a == null || b == null ? null : (a + (b - a) * (m / 60 - i)) / m;
}
export function doRitmo<T extends PostCurto & Arrancada>(l: T[], media: string): Indicador {
  const p = l.find(x => x.media_id === media), m = p ? p.completo ? 720 : p.minutos : 0;
  return listaDePosts('ritmo', 'Curtidas por minuto do post', 'ritmo', p ? doPost(p, p.por_minuto) : null, p ? l.filter(x => x !== p && x.completo && x.publicado_em < p.publicado_em).sort(maisNovo).map(x => doPost(x, ritmoAte(x, m))) : []);
}

/* ---------------- observações ---------------- */
/** quantas janelas seguidas, com a de agora, estão do mesmo lado da meta */
export function sequencia(i: Indicador, meta: number): { n: number; desde: Janela } | null {
  if (!i.atual) return null; const lado = alcancou(i.atual.valor, meta, i.un); let n = 1;
  for (const j of i.antes) { if (alcancou(j.valor, meta, i.un) !== lado) break; n++; }
  return n >= 3 ? { n, desde: i.antes[n - 2] } : null;
}
/** a inclinação da série inteira (Theil–Sen), quando a direção não é acaso (Kendall, 90%) e a mudança passa de 10% */
export function inclinacao(i: Indicador): { mudou: number; n: number } | null {
  const y = i.atual ? [i.atual, ...i.antes].map(j => j.valor).reverse() : [], n = y.length; if (n < 6) return null;
  const s: number[] = []; let k = 0; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { s.push((y[b] - y[a]) / (b - a)); k += Math.sign(y[b] - y[a]); }
  if ((Math.abs(k) - 1) / Math.sqrt(n * (n - 1) * (2 * n + 5) / 18) < 1.645) return null;
  const b = mediana(s) as number, a = mediana(y.map((v, x) => v - b * x)) as number, fim = a + b * (n - 1); if (a <= 0 || fim < 0) return null;
  const m = (fim - a) / a; return Math.abs(m) >= .1 ? { mudou: m, n } : null;
}
/** o lugar entre as janelas: 1 é a maior */
export function lugar(i: Indicador): { n: number; de: number } | null {
  return i.atual && i.antes.length >= 4 ? { n: 1 + i.antes.filter(j => arredondar(j.valor, i.un) > arredondar(i.atual!.valor, i.un)).length, de: i.antes.length + 1 } : null;
}
const NO_DIA: Partial<Record<Medida, (d: DiaDaConta, p: Pesos) => number | null | undefined>> = { alcance: d => d.alcance, visualizacoes: d => d.visualizacoes, interacoes: d => d.interacoes, engajadas: d => d.engajadas,
  saldo: d => d.novos == null ? null : d.novos - (d.deixaram || 0), pontos: (d, p) => pontos(d as Contagem, p), curtidas: d => d.curtidas, comentarios: d => d.comentarios, salvos: d => d.salvos, compartilhamentos: d => d.compartilhamentos };
/** o dia que mais pesou, quando passa de 1,8 vez um dia comum */
export function diaMaior(i: Indicador, l: DiaDaConta[], p: Pesos): { dia: string; valor: number; vezes: number } | null {
  const f = NO_DIA[i.medida]; if (!f) return null;
  const v = l.map(d => ({ dia: d.dia, valor: f(d, p) })).filter((x): x is { dia: string; valor: number } => x.valor != null); if (v.length < 7) return null;
  const m = mediana(v.map(x => x.valor)) as number, x = v.reduce((a, b) => b.valor > a.valor ? b : a); return m > 0 && x.valor >= 1.8 * m ? { ...x, vezes: x.valor / m } : null;
}
type DaJanela = PostDaJanela & { por_minuto?: number };
/* quanto um post pesa em cada indicador; null quando o indicador não se divide por post */
const NO_POST: Partial<Record<Medida, (d: DaJanela, p: Pesos) => number | null | undefined>> = { alcance: d => d.alcance, visualizacoes: d => d.visualizacoes, interacoes: d => d.interacoes, engajadas: d => d.interacoes, engajamento: d => d.interacoes,
  saldo: d => d.seguiram, pontos: (d, p) => pontos(d, p), curtidas: d => d.curtidas, comentarios: d => d.comentarios, salvos: d => d.salvos, compartilhamentos: d => d.compartilhamentos, ritmo: d => d.por_minuto };
export const POR_POST: Partial<Record<Medida, string>> = { alcance: 'de alcance', visualizacoes: 'visualizações', interacoes: 'interações', engajadas: 'interações', engajamento: 'interações', saldo: 'seguiram', pontos: 'pontos', curtidas: 'curtidas', comentarios: 'comentários', salvos: 'salvamentos', compartilhamentos: 'compartilhamentos', ritmo: 'por minuto' };
/** os posts da janela, do que mais pesou ao que menos pesou */
export function postsQuePuxaram(i: Indicador, l: DaJanela[], p: Pesos, n = 3): { x: DaJanela; valor: number }[] {
  const f = NO_POST[i.medida]; if (!f) return [];
  const v = l.map(x => ({ x, valor: f(x, p) || 0 })).filter(x => x.valor > 0).sort((a, b) => b.valor - a.valor); return v.length >= 2 ? v.slice(0, n) : [];
}
/** o formato com a melhor média por post: dois posts dele, e outro formato para comparar */
export function formatoMaior(i: Indicador, l: DaJanela[], p: Pesos): { formato: Formato; posts: number; valor: number; outros: number } | null {
  const f = NO_POST[i.medida]; if (!f) return null;
  const v = l.map(x => ({ f: formatoDe(x), v: f(x, p), a: x.alcance })).filter((x): x is { f: Formato; v: number; a: number | null | undefined } => x.v != null && (i.medida !== 'engajamento' || !!x.a));
  /* no engajamento, a taxa do grupo: as interações somadas sobre o alcance somado */
  const m = (q: typeof v) => i.medida === 'engajamento' ? q.reduce((s, x) => s + x.v, 0) / q.reduce((s, x) => s + (x.a as number), 0) * 100 : q.reduce((s, x) => s + x.v, 0) / q.length;
  const g = [...new Set(v.map(x => x.f))].map(k => ({ formato: k, l: v.filter(x => x.f === k) })); if (g.length < 2) return null;
  const x = g.filter(q => q.l.length >= 2).map(q => ({ formato: q.formato, posts: q.l.length, valor: m(q.l), outros: m(v.filter(y => y.f !== q.formato)) })).sort((a, b) => b.valor - a.valor)[0];
  return x && x.valor >= x.outros * 1.1 ? x : null;
}
/** o maior intervalo entre um post e o seguinte, em dias */
export function maiorIntervalo(l: PostCurto[]): { dias: number; de: string; ate: string } | null {
  const d = l.map(p => emBrasilia(p.publicado_em).dia).sort(); if (d.length < 2) return null;
  return d.slice(1).map((ate, k) => ({ de: d[k], ate, dias: dias(d[k], ate) })).reduce((a, b) => b.dias > a.dias ? b : a);
}
/** o que falta para a meta, na unidade em que se age */
export function falta(i: Indicador, meta: number): string {
  const a = i.atual; if (!a || alcancou(a.valor, meta, i.un)) return '';
  const n = (v: number, um: string, varios: string) => `${f0.format(v)} ${v === 1 ? um : varios}`;
  if (i.medida === 'aderencia' && a.todo) return `${n(Math.max(1, Math.ceil(meta / 100 * a.todo - (a.parte || 0) - 1e-9)), 'post', 'posts')}`;
  if (i.medida === 'posts') return n(Math.max(1, Math.ceil(meta * (a.todo as number) / 7 - (a.parte || 0) - 1e-9)), 'post', 'posts');
  if (i.medida === 'engajamento' && a.todo) return n(Math.max(1, Math.ceil(meta / 100 * a.todo - (a.parte || 0))), 'interação', 'interações');
  if (i.un === 'ritmo') return `${escrever(arredondar(meta, 'ritmo') - arredondar(a.valor, 'ritmo'), 'ritmo')} por minuto`;
  return meta > 0 ? escrever(Math.max(1, arredondar(meta, i.un) - arredondar(a.valor, i.un)), 'n') : '';
}
export interface Observacao { chave: string; rotulo: string; valor: string; nota: string }
export interface Extra { dentro?: Dentro | null; pesos: Pesos; /** posts da janela contra a mediana das de antes */ volume?: { agora: number; costume: number; n: number } | null; ritmos?: Map<string, number> }
/** o que os números sustentam, do mais perto da meta ao detalhe */
export function observar(i: Indicador, meta: number | null, x: Extra): Observacao[] {
  const a = i.atual, l: Observacao[] = []; if (!a) return l;
  const mais = (chave: string, rotulo: string, valor: string, nota: string) => l.push({ chave, rotulo, valor, nota }), ref = a.ate;
  if (meta != null) {
    const f = falta(i, meta), s = sequencia(i, meta);
    if (f) mais('falta', 'Falta para a meta', f, i.medida === 'engajamento' && i.escala !== 'post' ? 'com o mesmo alcance' : i.medida === 'aderencia' ? `a mais no prazo, de ${f0.format(a.todo as number)} ${a.todo === 1 ? 'marcado' : 'marcados'}` : '');
    if (s) mais('sequencia', alcancou(a.valor, meta, i.un) ? 'Seguidos na meta' : 'Seguidos abaixo da meta', contar(s.n, i), `desde ${data(s.desde.de, ref)}`);
  }
  const t = inclinacao(i), p = lugar(i);
  if (t) mais('inclinacao', t.mudou > 0 ? 'Em alta' : 'Em queda', `${t.mudou > 0 ? '+' : '−'}${f0.format(Math.abs(t.mudou) * 100)}%`, `na tendência de ${contar(t.n, i)}`);
  if (p) mais('lugar', 'Posição', `${p.n}º de ${p.de}`, i.escala === 'post' ? 'entre os posts, do maior ao menor' : 'do maior ao menor');
  const posts: DaJanela[] = (x.dentro?.posts || []).map(q => ({ ...q, por_minuto: x.ritmos?.get(q.media_id) }));
  if (x.dentro && i.escala !== 'dia') {
    const d = diaMaior(i, x.dentro.dias, x.pesos), f = formatoMaior(i, posts, x.pesos), un: Unidade = i.medida === 'engajamento' ? '%' : i.un === 'ritmo' ? 'ritmo' : 'n';
    if (d) mais('dia', 'Dia mais forte', `${SEMANA[diaDaSemana(d.dia)]}, ${data(d.dia, ref)}`, `${escrever(d.valor, i.un)}, ${f1.format(d.vezes)} vezes um dia comum`);
    if (f) mais('formato', 'Formato que mais rendeu', nomeDoFormato(f.formato), `${escrever(f.valor, un)}${i.medida === 'engajamento' ? '' : ' por post'} em ${f.posts} posts, ${escrever(f.outros, un)} nos outros`);
    const v = i.medida === 'posts' ? maiorIntervalo(posts) : null;
    if (v && v.dias >= 2) mais('intervalo', 'Maior intervalo', `${v.dias} dias`, `sem post, de ${data(v.de, ref)} a ${data(v.ate, ref)}`);
  }
  if (x.volume && x.volume.n >= 4 && !['posts', 'aderencia'].includes(i.medida)) mais('volume', 'Posts no período', f0.format(x.volume.agora), `${f1.format(x.volume.costume)} é a mediana de ${contar(x.volume.n, i)}`);
  return l;
}
export function volumeDe(c: Cronograma | null | undefined): Extra['volume'] {
  const a = c?.janelas.find(j => j.k === 0)?.posts, l = (c?.janelas || []).filter(j => j.k > 0 && j.posts != null).map(j => j.posts as number); return a == null || !l.length ? null : { agora: a, costume: mediana(l) as number, n: l.length };
}
/** o que não saiu no prazo, com o atraso por extenso, do mais recente ao mais antigo */
export function atrasos(l: Marcada[], agora: string): { x: Marcada; texto: string }[] {
  const tempo = (ms: number) => { const h = Math.max(1, Math.round(Math.abs(ms) / 3600e3)), d = Math.round(h / 24); return h < 48 ? `${h} ${h === 1 ? 'hora' : 'horas'}` : `${d} dias`; }, q = (iso: string) => data(emBrasilia(iso).dia, agora.slice(0, 10));
  return l.filter(x => !x.no_prazo).sort((a, b) => b.marcada.localeCompare(a.marcada)).map(x => { const m = Date.parse(x.marcada);
    return { x, texto: x.remarcada ? `venceu em ${q(x.marcada)} e foi remarcada` : x.saiu ? `marcada para ${q(x.marcada)}, saiu ${tempo(Date.parse(x.saiu) - m)} ${Date.parse(x.saiu) < m ? 'antes' : 'depois'}` : `venceu em ${q(x.marcada)}, há ${tempo(Date.parse(agora) - m)}, e não saiu` }; });
}
