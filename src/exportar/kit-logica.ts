/* A lógica do kit de vídeo (1.6.0), sem navegador: o roteiro em takes,
   as barras de nome, a legenda .srt, a orientação e o sting. */
import { BRAND_URL } from '../config';

export interface Take { titulo: string; fala: string }
export interface Pessoa { nome: string; cargo: string }
const partes = (s: string): [string, string] => {
  const m = s.match(/^(.+?)\s+[—–-]\s+(.+)$/) || s.match(/^([^:]{1,60}):\s+(.+)$/);
  return m ? [m[1].trim(), m[2].trim()] : [s.trim(), ''];
};
/* "A bancada — Aqui tudo começa": o título do take e a fala */
export function lerTakes(roteiro: string): Take[] {
  return String(roteiro || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 30).map(l => { const [titulo, fala] = partes(l); return { titulo, fala }; });
}
export function lerPessoas(txt: string): Pessoa[] {
  return String(txt || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 12).map(l => { const [nome, cargo] = partes(l); return { nome, cargo }; });
}
/* o tempo de uma fala: duas palavras e meia por segundo, com um mínimo */
export const duracaoFala = (fala: string, porSegundo = 2.5, minimo = 1.5) =>
  Math.max(minimo, Math.round(String(fala).trim().split(/\s+/).filter(Boolean).length / porSegundo * 10) / 10);
const tempo = (s: number) => {
  const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, ss = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};
/* a legenda: uma fala por bloco (quebrada em linhas de até 42 letras), na ordem, com uma pausa entre elas */
export function srt(takes: Take[], pausa = 0.3, inicio = 0): string {
  let t = inicio, n = 0;
  const blocos: string[] = [];
  for (const k of takes){
    if (!k.fala) continue;
    const d = duracaoFala(k.fala), linhas: string[] = [];
    let atual = '';
    for (const p of k.fala.split(/\s+/)){ if ((atual + ' ' + p).trim().length > 42 && atual){ linhas.push(atual); atual = p; } else atual = (atual + ' ' + p).trim(); }
    if (atual) linhas.push(atual);
    blocos.push(`${++n}\n${tempo(t)} --> ${tempo(t + d)}\n${linhas.join('\n')}\n`);
    t += d + pausa;
  }
  return blocos.join('\n');
}
export const orientacaoDe = (formato: string): '9x16' | '16x9' => formato === 'video' || formato === 'peca_video' ? '16x9' : '9x16';
export function stingDe(orientacao: string, escuro: boolean): string {
  return `${BRAND_URL}assets/sting/NeuroDynamics-sting-${escuro ? 'escuro' : 'claro'}-${orientacao}-4K.mp4`;
}
export function nomeLimpo(s: string): string {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'item';
}

