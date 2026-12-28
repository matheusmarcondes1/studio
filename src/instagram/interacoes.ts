/* ============================================================
   INTERAÇÕES · as contas da tela #/interacoes, sem tela

   O banco devolve contagens cruas (db/studio-1.9.0_interacoes.sql):
   curtidas, comentários, salvamentos e compartilhamentos, por dia e por
   hora. Aqui elas viram pontos, cada tipo vezes o seu peso, e a tela
   refaz a conta na hora em que alguém mexe num peso. Tudo em horário de
   Brasília, seja qual for o relógio de quem abre.
   ============================================================ */

export type Tipo = 'curtidas' | 'comentarios' | 'salvos' | 'compartilhamentos';
export type Contagem = Partial<Record<Tipo, number | null>>;
export type Pesos = Record<Tipo, number>;

/* do gesto mais leve ao que mais leva o post adiante */
export const TIPOS: [Tipo, string, string][] = [
  ['curtidas', 'Curtidas', 'curtida'], ['comentarios', 'Comentários', 'comentário'],
  ['salvos', 'Salvamentos', 'salvamento'], ['compartilhamentos', 'Compartilhamentos', 'compartilhamento']];
export const PESOS_PADRAO: Pesos = { curtidas: 1, comentarios: 2, salvos: 3, compartilhamentos: 4 };

/** os pesos do banco, com o padrão no que faltar */
export function lerPesos(p?: Partial<Record<Tipo, unknown>> | null): Pesos {
  return Object.fromEntries(TIPOS.map(([k]) => { const v = p?.[k]; return [k, typeof v === 'number' && v >= 0 && v <= 10 ? v : PESOS_PADRAO[k]]; })) as Pesos;
}
/** o que a pessoa digita: vírgula ou ponto, de 0 a 10, com uma casa. null quando não é um peso */
export function pesoDigitado(t: string): number | null {
  const s = t.trim().replace(',', '.'); if (!/^\d{1,2}(\.\d*)?$/.test(s)) return null;
  const v = Math.round(Number(s) * 10) / 10; return v <= 10 ? v : null;
}

/** soma ponderada: null quando nenhum tipo foi lido */
export function pontos(c: Contagem | null | undefined, p: Pesos): number | null {
  if (!c || TIPOS.every(([k]) => c[k] == null)) return null;
  return TIPOS.reduce((s, [k]) => s + (c[k] || 0) * p[k], 0);
}
/** quantas interações, sem peso */
export const quantas = (c?: Contagem | null): number => TIPOS.reduce((s, [k]) => s + (c?.[k] || 0), 0);
export function somar(l: Contagem[]): Contagem {
  return Object.fromEntries(TIPOS.map(([k]) => [k, l.some(c => c[k] != null) ? l.reduce((s, c) => s + (c[k] || 0), 0) : null]));
}

/* ---------------- o tempo, em Brasília ---------------- */
const RELOGIO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export interface Instante { dia: string; semana: number; hora: number; minuto: number }
export function emBrasilia(iso: string | Date): Instante {
  const p = Object.fromEntries(RELOGIO.formatToParts(new Date(iso)).map(x => [x.type, x.value])), dia = `${p.year}-${p.month}-${p.day}`;
  return { dia, semana: diaDaSemana(dia), hora: Number(p.hour), minuto: Number(p.minute) };
}
const meioDia = (dia: string) => new Date(dia + 'T12:00:00Z');
/** 1 é segunda, 7 é domingo */
export const diaDaSemana = (dia: string): number => (meioDia(dia).getUTCDay() + 6) % 7 + 1;
export function somarDias(dia: string, n: number): string { const d = meioDia(dia); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function somarMeses(mes: string, n: number): string { const d = meioDia(mes.slice(0, 7) + '-01'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); }
export const segundaDe = (dia: string): string => somarDias(dia, 1 - diaDaSemana(dia));
/** os dias do mês, em ordem */
export function diasDoMes(mes: string): string[] {
  const ini = mes.slice(0, 7) + '-01', fim = somarMeses(ini, 1), l: string[] = [];
  for (let d = ini; d < fim; d = somarDias(d, 1)) l.push(d);
  return l;
}

/* ---------------- a semana ---------------- */
export interface HoraLida extends Contagem { dia: number; hora: number }
export interface Pico { dia: number; hora: number; pontos: number }
export interface Faixa { de: number; ate: number; parte: number }
/** 7 linhas de 24 horas, em pontos */
export function grade(horas: HoraLida[], p: Pesos): number[][] {
  const g = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const h of horas) if (g[h.dia - 1]?.[h.hora] != null) g[h.dia - 1][h.hora] = pontos(h, p) || 0;
  return g;
}
export function pico(g: number[][]): Pico | null {
  let m: Pico | null = null;
  g.forEach((l, d) => l.forEach((v, h) => { if (v > 0 && v > (m?.pontos || 0)) m = { dia: d + 1, hora: h, pontos: v }; }));
  return m;
}
/** as horas seguidas que juntam mais pontos, somando os dias; a faixa pode atravessar a meia-noite */
export function faixaForte(g: number[][], tamanho = 3): Faixa | null {
  const h = Array.from({ length: 24 }, (_, i) => g.reduce((s, l) => s + l[i], 0)), total = h.reduce((a, b) => a + b, 0); if (!total) return null;
  let de = 0, mx = -1;
  for (let i = 0; i < 24; i++) { let s = 0; for (let j = 0; j < tamanho; j++) s += h[(i + j) % 24]; if (s > mx + 1e-9){ mx = s; de = i; } }
  return { de, ate: (de + tamanho) % 24, parte: mx / total };
}
export function diaForte(g: number[][]): { dia: number; parte: number } | null {
  const l = g.map(x => x.reduce((a, b) => a + b, 0)), total = l.reduce((a, b) => a + b, 0); if (!total) return null;
  const dia = l.indexOf(Math.max(...l)); return { dia: dia + 1, parte: l[dia] / total };
}

/* ---------------- um dia ---------------- */
/** a média de pontos dos dias dados; null com menos de uma semana, que não é base para comparar */
export function mediaDiaria(l: Contagem[], p: Pesos): number | null {
  const v = l.map(c => pontos(c, p)).filter((x): x is number => x != null); return v.length >= 7 ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
/** quanto cada tipo pesa no total, de 0 a 1 */
export function mistura(c: Contagem | null | undefined, p: Pesos): Record<Tipo, number> | null {
  const t = pontos(c, p); return t ? Object.fromEntries(TIPOS.map(([k]) => [k, (c![k] || 0) * p[k] / t])) as Record<Tipo, number> : null;
}
/** o tipo que mais passou do que costuma pesar */
export function tipoAcima(c: Contagem | null | undefined, antes: Contagem[], p: Pesos): { tipo: Tipo; parte: number; media: number } | null {
  const a = mistura(c, p), b = mistura(somar(antes), p); if (!a || !b) return null;
  const [k] = [...TIPOS].sort((x, y) => (a[y[0]] - b[y[0]]) - (a[x[0]] - b[x[0]]))[0]; return a[k] - b[k] >= .03 ? { tipo: k, parte: a[k], media: b[k] } : null;
}
/** os posts que renderam no dia, do maior ao menor; o que passa de n, o que não chega a 1% e o que a conta somou sem dizer de quem viram o resto */
export function origemDoDia<T extends Contagem>(l: T[], total: number | null, p: Pesos, n = 4): { posts: { x: T; v: number }[]; resto: number } {
  const o = l.map(x => ({ x, v: pontos(x, p) || 0 })).filter(q => q.v > 0).sort((a, b) => b.v - a.v), base = Math.max(total || 0, o.reduce((s, q) => s + q.v, 0)), posts = o.filter(q => q.v / base >= .01).slice(0, n);
  return { posts, resto: Math.max(0, base - posts.reduce((s, q) => s + q.v, 0)) };
}
/** a posição do dia entre os lidos: 1 é o maior */
export const posicao = (v: number, l: (number | null)[]): number => 1 + l.filter(x => (x ?? -1) > v).length;

/* ---------------- as primeiras 12 horas ---------------- */
export interface Arrancada { completo: boolean; curva: (number | null)[]; por_minuto: number; minutos: number; curtidas: number; em_48h?: number | null }
/** a média conta cada post uma vez, e só os que já fecharam as 12 horas */
export function mediaPorMinuto(l: Arrancada[]): number | null {
  const c = l.filter(x => x.completo); return c.length ? c.reduce((s, x) => s + x.por_minuto, 0) / c.length : null;
}
/** curtidas por minuto dentro de cada uma das 12 horas: o que a curva subiu, sobre 60 */
export function ritmoPorHora(curva: (number | null)[]): (number | null)[] {
  return Array.from({ length: 12 }, (_, i) => curva[i] == null || curva[i + 1] == null ? null : Math.max(0, (curva[i + 1] as number) - (curva[i] as number)) / 60);
}
export function ritmoMedio(l: Arrancada[]): (number | null)[] {
  const c = l.filter(x => x.completo).map(x => ritmoPorHora(x.curva));
  return Array.from({ length: 12 }, (_, i) => { const v = c.map(r => r[i]).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; });
}
/** o ritmo que a média dos posts tinha com o mesmo tempo no ar: é com ele que se compara quem ainda não completou as 12 horas */
export function mediaAte(l: Arrancada[], minutos: number): number | null {
  const m = Math.min(720, Math.max(1, minutos)), i = Math.min(11, Math.floor(m / 60)), f = m / 60 - i;
  const v = l.filter(x => x.completo && x.curva[i] != null && x.curva[i + 1] != null).map(x => (x.curva[i] as number) + ((x.curva[i + 1] as number) - (x.curva[i] as number)) * f);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length / m : null;
}
/** quanto das curtidas de 48 horas já chegou nas 12 primeiras, de 0 a 1 */
export function parteDas12h(l: Arrancada[]): number | null {
  const c = l.filter(x => x.completo && (x.em_48h || 0) > 0), t = c.reduce((s, x) => s + (x.em_48h as number), 0);
  return t ? Math.min(1, c.reduce((s, x) => s + x.por_minuto * 720, 0) / t) : null;
}
/** 0,14: duas casas; abaixo de um centésimo, três */
export const fmtRitmo = (v: number | null | undefined): string => v == null ? '—' : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: v === 0 ? 0 : 2, maximumFractionDigits: v > 0 && v < .01 ? 3 : 2 }).format(v);
/** o mesmo ritmo dito ao contrário: uma a cada 7 min */
export function umaACada(v: number | null | undefined): string {
  if (!v) return 'nenhuma curtida'; const m = 1 / v;
  if (v >= 1) return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 }).format(v)} a cada minuto`;
  if (m < 2) return `uma a cada ${Math.round(m * 60)} s`;
  return m < 90 ? `uma a cada ${Math.round(m)} min` : `uma a cada ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(m / 60)} h`;
}
