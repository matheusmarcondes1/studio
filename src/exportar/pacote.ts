/* ============================================================
   EDITAR FORA (1.5.0): o SVG de cada lâmina e o pacote para editar
   O criador (legado) chama daqui:
   - crSvgDaLamina(peca, i): o SVG de uma lâmina, com o texto como texto;
   - crBaixarSvg(): os SVGs da peça (um arquivo, ou um ZIP);
   - crBaixarPacote(): o ZIP para editar no Figma, no Canva ou no
     Illustrator: os SVGs, os PNGs, o PDF, as fotos originais, as logos
     do manual, a legenda e um LEIAME com as cores, as fontes e o
     caminho de volta para o Studio.
   ============================================================ */
import { canvasSVG } from './svg';
import { BRAND_URL } from '../config';

interface Peca { modelo?: string; tamanho: string; estilo: Record<string, unknown>; laminas: { layout: string; campos?: Record<string, string>; fotos?: Record<string, { ref?: string }> }[] }
interface Img { img: HTMLImageElement | HTMLCanvasElement; url?: string | null; credito?: string; origem?: string; blob?: Blob; tipo?: string }
type JSZipT = { file: (n: string, d: Blob | string) => void; folder?: (n: string) => unknown; generateAsync: (o: { type: 'blob' }) => Promise<Blob> };
/* o criador é um script clássico: as funções estão na window, e as
   constantes (criador, CR_TAMANHOS…) no escopo global, que o módulo
   também enxerga pelo nome */
declare const criador: { peca: Peca; imgs: Record<string, Img>; titulo?: string; pub?: { legenda?: string | null; codigo?: string } | null; legendaIA?: string };
declare const CR_TAMANHOS: Record<string, { w: number; h: number; l: string }>;
declare const CR_LAYOUTS: Record<string, { l: string }>;
declare const CR_ESTILO_PADRAO: Record<string, unknown>;
declare const crModelo: (id: string) => { legenda?: (c: Record<string, string>) => string };
const g = window as unknown as {
  crPinta: (cv: unknown, peca: Peca, i: number, k: number, opt?: Record<string, unknown>) => { W: number; H: number };
  crCores: (estilo: Record<string, unknown>) => { t: { l: string; familia: string; fundo: string[] }; a: { l: string }; fg: string; fg2: string; ac: string; acT: string };
  crNomeBase: () => string; crArquivo: (peca: Peca, i: number, k: number) => Promise<{ blob: Blob; tipo?: string }>; crSalvaBlob: (b: Blob, nome: string) => void;
  crCamposJuntos: () => Record<string, string>; carregarLib: (u: string) => Promise<void>; JSZip: new () => JSZipT;
  jspdf: { jsPDF: new (o: Record<string, unknown>) => { addPage: (f: number[], o: string) => void; addImage: (d: string, t: string, x: number, y: number, w: number, h: number) => void; output: (t: 'blob') => Blob } };
};
const CDN_ZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
const CDN_PDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const dois = (i: number) => String(i + 1).padStart(2, '0');

export function crSvgDaLamina(peca: Peca, i: number): string {
  const cv = canvasSVG();
  g.crPinta(cv, peca, i, 1, {});
  const ctx = cv.getContext();
  const L = CR_LAYOUTS[peca.laminas[i]?.layout]?.l || '';
  return ctx.svg(`NeuroDynamics · lâmina ${dois(i)}${L ? ' · ' + L : ''}`);
}
const blobSvg = (s: string) => new Blob([s], { type: 'image/svg+xml;charset=utf-8' });

export async function crBaixarSvg(): Promise<void> {
  const peca = criador.peca, n = peca.laminas.length, base = g.crNomeBase();
  if (n === 1) return g.crSalvaBlob(blobSvg(crSvgDaLamina(peca, 0)), base + '.svg');
  if (!g.JSZip) await g.carregarLib(CDN_ZIP);
  const zip = new g.JSZip();
  for (let i = 0; i < n; i++) zip.file(`${base}-${dois(i)}.svg`, blobSvg(crSvgDaLamina(peca, i)));
  g.crSalvaBlob(await zip.generateAsync({ type: 'blob' }), base + '-svg.zip');
}

/* a foto como foi usada, no tamanho original */
async function fotoOriginal(im: Img): Promise<Blob | null> {
  if (im.blob) return im.blob;
  const el = im.img as HTMLImageElement & HTMLCanvasElement;
  const w = el.naturalWidth || el.width, h = el.naturalHeight || el.height; if (!w || !h) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')?.drawImage(el, 0, 0);
  return await new Promise(ok => c.toBlob(b => ok(b), 'image/jpeg', .95));
}
async function buscar(url: string): Promise<Blob | null> {
  try { const r = await fetch(url); return r.ok ? await r.blob() : null; } catch { return null; }
}

export function leiame(peca: Peca, legenda: string, faltam: string[]): string {
  const T = CR_TAMANHOS[peca.tamanho], estilo = { ...CR_ESTILO_PADRAO, ...(peca.estilo || {}) }, c = g.crCores(estilo);
  return `# ${criador.titulo || 'Peça da NeuroDynamics'}: o pacote para editar

${peca.laminas.length} ${peca.laminas.length === 1 ? 'lâmina' : 'lâminas'}, ${T.l} (${T.w} × ${T.h} px). Gerado pelo Studio em ${new Date().toLocaleString('pt-BR')}.

## O que tem aqui

- \`svg/\`: cada lâmina em SVG, com o **texto como texto** (dá para editar) e as fotos embutidas.
- \`png/\`: as lâminas prontas, na resolução Alta.
- \`pdf/\`: o carrossel em PDF, uma lâmina por página (imagem).
- \`fotos/\`: as fotos usadas, no tamanho original, com o crédito no nome.
- \`logos/\`: o imagotipo e o símbolo do manual, em SVG.
- \`legenda.txt\`: a legenda do post.

## As cores desta peça

| | |
|---|---|
| Tema | ${c.t.l} (família ${c.t.familia}) |
| Fundo | \`${c.t.fundo[0]}\` |
| Texto | \`${c.fg}\` |
| Texto de apoio | \`${c.fg2}\` |
| Acento | \`${c.ac}\` (${c.a.l}) |
| Acento no texto | \`${c.acT}\` |

## As fontes

Archivo nos títulos, nos rótulos e no eyebrow; Instrument Sans no corpo; IBM Plex Mono em códigos e dados. As três estão no Google Fonts, no Figma e no Canva. Sem a fonte instalada, o texto do SVG aparece numa fonte parecida: instale antes de editar.

## No Figma

Arraste os arquivos de \`svg/\` para o Figma: cada lâmina vira um frame, com os textos editáveis e as formas em vetor. Para trazer de volta, ligue o frame à publicação no Studio (o link do frame, com o \`node-id\`) e use **Puxar do Figma**: a arte entra como uma versão nova e passa pela aprovação.

## No Canva

Suba o PDF ou os PNGs como base, ou os SVGs como elementos. Para devolver, baixe em PNG ou JPG e arraste para a página da publicação no Studio (ou use **Trocar as artes**): vira uma versão nova, que passa pela aprovação.

## O que não pode mudar

Uma família por peça; o acento (Synapse) só em detalhes curtos, nunca na logo nem no fundo; sem degradê, brilho ou sombra fora do tema Cortex; o imagotipo no arquivo branco ou preto do manual (os de \`logos/\`), sem esticar nem recolorir.
${faltam.length ? `\n## Não vieram\n\n${faltam.map(f => `- ${f}`).join('\n')}\n` : ''}
## A legenda

${legenda || '(sem legenda)'}
`;
}

export async function crBaixarPacote(aviso: (t: string) => void = () => {}): Promise<void> {
  const cr = criador, peca = cr.peca, n = peca.laminas.length, base = g.crNomeBase();
  aviso('Carregando o compactador…');
  if (!g.JSZip) await g.carregarLib(CDN_ZIP);
  if (!g.jspdf) await g.carregarLib(CDN_PDF);
  const zip = new g.JSZip(), faltam: string[] = [];
  /* as lâminas: o SVG, o PNG e o PDF */
  let pdf: InstanceType<typeof g.jspdf.jsPDF> | null = null;
  for (let i = 0; i < n; i++){
    aviso(`Lâmina ${i + 1} de ${n}…`);
    zip.file(`svg/${base}-${dois(i)}.svg`, blobSvg(crSvgDaLamina(peca, i)));
    const a = await g.crArquivo(peca, i, 4 / 3);
    zip.file(`png/${base}-${dois(i)}.png`, a.blob);
    const cv = document.createElement('canvas'); g.crPinta(cv, peca, i, 1);
    const o = cv.width > cv.height ? 'l' : 'p';
    if (!pdf) pdf = new g.jspdf.jsPDF({ orientation: o, unit: 'px', format: [cv.width, cv.height], hotfixes: ['px_scaling'], compress: true });
    else pdf.addPage([cv.width, cv.height], o);
    pdf.addImage(cv.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, cv.width, cv.height);
  }
  if (pdf) zip.file(`pdf/${base}.pdf`, pdf.output('blob'));
  /* as fotos usadas, no original */
  aviso('As fotos…');
  const usadas = [...new Set(peca.laminas.flatMap(l => Object.values(l.fotos || {}).map(f => f.ref)).filter(Boolean))] as string[];
  for (const [k, ref] of usadas.entries()){
    const im = cr.imgs[ref]; if (!im) continue;
    const b = await fotoOriginal(im).catch(() => null);
    const cred = String(im.credito || '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim().replace(/\s+/g, '-').slice(0, 60);
    if (b) zip.file(`fotos/foto-${dois(k)}${cred ? '-' + cred : ''}.jpg`, b); else faltam.push(`A foto ${k + 1} (${im.credito || 'sem crédito'}): baixe de onde veio.`);
  }
  /* as logos do manual */
  aviso('As logos do manual…');
  const fam = g.crCores({ ...CR_ESTILO_PADRAO, ...(peca.estilo || {}) }).t.familia;
  for (const nome of ['logo-imagotipo-white.svg', 'logo-imagotipo-black.svg', `logo-imagotipo-${fam}-dark.svg`, `logo-imagotipo-${fam}-light.svg`, 'icon-monochromatic.svg']){
    const b = await buscar(BRAND_URL + 'assets/' + nome);
    if (b) zip.file('logos/' + nome, b); else faltam.push(`A logo ${nome}: está em ${BRAND_URL}assets/${nome}`);
  }
  const campos = g.crCamposJuntos();
  const legenda = cr.pub?.legenda || cr.legendaIA || crModelo(peca.modelo || 'livre').legenda?.(campos) || '';
  zip.file('legenda.txt', legenda);
  zip.file('LEIAME.md', leiame(peca, legenda, faltam));
  aviso('Compactando…');
  g.crSalvaBlob(await zip.generateAsync({ type: 'blob' }), base + '-para-editar.zip');
}

Object.assign(window, { crSvgDaLamina, crBaixarSvg, crBaixarPacote });
