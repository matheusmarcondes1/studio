/* Os números e as datas de Interações por extenso, para a tela e o relatório do dia */
import { emBrasilia, diaDaSemana, TIPOS, type Contagem } from './interacoes';
import { fmt, fmtPct } from '../graficos/graficos';

export const DIAS = ['', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
export const escreve = (dia: string, o: Intl.DateTimeFormatOptions) => new Date(dia + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC', ...o });
export const nomeMes = (m: string) => escreve(m, { month: 'long' }), curto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const nomeDia = (d: string) => `${DIAS[diaDaSemana(d)]}, ${Number(d.slice(8))} de ${nomeMes(d)}`;
export const horaDe = (iso: string) => { const i = emBrasilia(iso); return `${i.hora}h${i.minuto ? String(i.minuto).padStart(2, '0') : ''}`; };
export const pts = (n: number | null | undefined) => `${fmt(n)} ${Math.round(n || 0) === 1 ? 'ponto' : 'pontos'}`;
export const plural = (n: number, um: string, varios: string) => `${fmt(n)} ${n === 1 ? um : varios}`;
export const parte = (n: number) => fmtPct(Math.round(n * 100));
export const contagem = (c: Contagem) => TIPOS.filter(([k]) => c[k]).map(([k, varios, um]) => plural(c[k] as number, um, varios.toLowerCase())).join(', ');
