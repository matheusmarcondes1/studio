/* ============================================================
   O SVG DE UMA LÂMINA (1.5.0)
   O criador desenha em canvas. Para editar fora (Figma, Illustrator,
   Inkscape), a mesma pintura passa por este contexto, que imita o do
   canvas e anota cada traço como SVG: o texto sai como <text> (com a
   fonte, o peso, o tamanho e o espaçamento), as formas como <path>, as
   fotos e as logos como <image> embutida. Nenhum leiaute precisa mudar:
   crPinta() recebe um "canvas" cujo getContext() devolve este contexto.

   O que o criador usa do canvas está aqui: o estado (save, restore,
   as cores, a linha, a fonte, o alinhamento, a transparência, a
   transformação), os caminhos (moveTo, lineTo, arc, arcTo, as curvas,
   rect), fill, stroke, clip, fillRect, fillText, measureText e
   drawImage. A sombra e o modo de composição ficam de fora (o criador
   não os usa no desenho final).
   ============================================================ */

type M = [number, number, number, number, number, number];
interface Estado {
  fillStyle: string; strokeStyle: string; lineWidth: number; lineCap: string; lineJoin: string; dash: number[];
  font: string; textAlign: string; textBaseline: string; letterSpacing: string; globalAlpha: number; m: M; clip: string | null;
}
const ID: M = [1, 0, 0, 1, 0, 0];
const mult = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const n = (v: number) => Number.isFinite(v) ? +v.toFixed(2) : 0;
export const escXml = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* a cor do canvas em cor + opacidade do SVG (o Figma lê melhor assim que rgba) */
export function cor(c: string): { c: string; a: number } {
  const s = String(c || '').trim();
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m){
    const h = (v: string) => Math.max(0, Math.min(255, Math.round(+v))).toString(16).padStart(2, '0');
    return { c: `#${h(m[1])}${h(m[2])}${h(m[3])}`.toUpperCase(), a: m[4] == null ? 1 : +m[4] };
  }
  if (/^transparent$/i.test(s)) return { c: '#000000', a: 0 };
  return { c: s || '#000000', a: 1 };
}
/* "600 48px Archivo, sans-serif" → o peso, o tamanho e a família */
export function fonte(f: string): { peso: string; tam: number; familia: string; italico: boolean } {
  const m = String(f).match(/^\s*(italic\s+)?(\d{3}|bold|normal)?\s*([\d.]+)px\s+(.+)$/i);
  if (!m) return { peso: '400', tam: 10, familia: 'sans-serif', italico: false };
  return { italico: !!m[1], peso: m[2] === 'bold' ? '700' : m[2] === 'normal' || !m[2] ? '400' : m[2], tam: +m[3], familia: m[4].trim() };
}

export class ContextoSVG {
  private pilha: Estado[] = [];
  private s: Estado = { fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', dash: [],
    font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', letterSpacing: '0px', globalAlpha: 1, m: [...ID] as M, clip: null };
  private d: string[] = [];          /* o caminho atual, já transformado */
  private atual: [number, number] | null = null;   /* o ponto atual, no espaço do usuário */
  private corpo: string[] = [];
  private defs: string[] = [];
  private nClip = 0; private nImg = 0;
  private imagens = new Map<unknown, string>();
  private medidor: CanvasRenderingContext2D | null;
  shadowColor = 'transparent'; shadowBlur = 0; globalCompositeOperation = 'source-over'; imageSmoothingEnabled = true; imageSmoothingQuality = 'high';
  canvas: { width: number; height: number };

  constructor(public W: number, public H: number){
    this.canvas = { width: W, height: H };
    this.medidor = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  }

  /* ---------------- o estado ---------------- */
  get fillStyle(){ return this.s.fillStyle; } set fillStyle(v: string){ this.s.fillStyle = String(v); }
  get strokeStyle(){ return this.s.strokeStyle; } set strokeStyle(v: string){ this.s.strokeStyle = String(v); }
  get lineWidth(){ return this.s.lineWidth; } set lineWidth(v: number){ this.s.lineWidth = +v; }
  get lineCap(){ return this.s.lineCap; } set lineCap(v: string){ this.s.lineCap = v; }
  get lineJoin(){ return this.s.lineJoin; } set lineJoin(v: string){ this.s.lineJoin = v; }
  get font(){ return this.s.font; } set font(v: string){ this.s.font = v; }
  get textAlign(){ return this.s.textAlign; } set textAlign(v: string){ this.s.textAlign = v; }
  get textBaseline(){ return this.s.textBaseline; } set textBaseline(v: string){ this.s.textBaseline = v; }
  get letterSpacing(){ return this.s.letterSpacing; } set letterSpacing(v: string){ this.s.letterSpacing = v; }
  get globalAlpha(){ return this.s.globalAlpha; } set globalAlpha(v: number){ this.s.globalAlpha = +v; }
  setLineDash(d: number[]){ this.s.dash = [...(d || [])]; }
  getLineDash(){ return [...this.s.dash]; }
  save(){ this.pilha.push({ ...this.s, m: [...this.s.m] as M, dash: [...this.s.dash] }); }
  restore(){ const e = this.pilha.pop(); if (e) this.s = e; }
  translate(x: number, y: number){ this.s.m = mult(this.s.m, [1, 0, 0, 1, x, y]); }
  rotate(a: number){ const c = Math.cos(a), s = Math.sin(a); this.s.m = mult(this.s.m, [c, s, -s, c, 0, 0]); }
  scale(x: number, y: number){ this.s.m = mult(this.s.m, [x, 0, 0, y, 0, 0]); }
  transform(a: number, b: number, c: number, d: number, e: number, f: number){ this.s.m = mult(this.s.m, [a, b, c, d, e, f]); }
  setTransform(a: number | DOMMatrix = 1, b = 0, c = 0, d = 1, e = 0, f = 0){
    this.s.m = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, b, c, d, e, f]; }
  resetTransform(){ this.s.m = [...ID] as M; }
  private p(x: number, y: number): [number, number] { const m = this.s.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  private escala(){ const m = this.s.m; return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1; }

  /* ---------------- os caminhos ---------------- */
  beginPath(){ this.d = []; this.atual = null; }
  closePath(){ this.d.push('Z'); }
  moveTo(x: number, y: number){ const [a, b] = this.p(x, y); this.d.push(`M${n(a)} ${n(b)}`); this.atual = [x, y]; }
  lineTo(x: number, y: number){ if (!this.atual) return this.moveTo(x, y); const [a, b] = this.p(x, y); this.d.push(`L${n(a)} ${n(b)}`); this.atual = [x, y]; }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number){
    const [a, b] = this.p(cx, cy), [c, d] = this.p(x, y); this.d.push(`Q${n(a)} ${n(b)} ${n(c)} ${n(d)}`); this.atual = [x, y]; }
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number){
    const [a, b] = this.p(c1x, c1y), [c, d] = this.p(c2x, c2y), [e, f] = this.p(x, y);
    this.d.push(`C${n(a)} ${n(b)} ${n(c)} ${n(d)} ${n(e)} ${n(f)}`); this.atual = [x, y]; }
  rect(x: number, y: number, w: number, h: number){ this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); this.atual = [x, y]; }
  arc(cx: number, cy: number, r: number, a0: number, a1: number, anti = false){
    if (r <= 0) return this.lineTo(cx, cy);
    let delta = a1 - a0;
    if (!anti && delta < 0) delta = delta % (2 * Math.PI) + 2 * Math.PI;
    if (anti && delta > 0) delta = delta % (2 * Math.PI) - 2 * Math.PI;
    if (Math.abs(a1 - a0) >= 2 * Math.PI) delta = anti ? -2 * Math.PI : 2 * Math.PI;
    const ini: [number, number] = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
    if (this.atual) this.lineTo(...ini); else this.moveTo(...ini);
    /* em pedaços de até meia volta: o arco do SVG não fecha um círculo inteiro */
    const partes = Math.max(1, Math.ceil(Math.abs(delta) / Math.PI - 1e-9));
    const rr = r * this.escala();
    for (let k = 1; k <= partes; k++){
      const a = a0 + delta * k / partes, [x, y] = this.p(cx + r * Math.cos(a), cy + r * Math.sin(a));
      this.d.push(`A${n(rr)} ${n(rr)} 0 0 ${delta > 0 ? 1 : 0} ${n(x)} ${n(y)}`);
    }
    this.atual = [cx + r * Math.cos(a0 + delta), cy + r * Math.sin(a0 + delta)];
  }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number){
    if (!this.atual) return this.moveTo(x1, y1);
    const [x0, y0] = this.atual;
    const v1 = [x0 - x1, y0 - y1], v2 = [x2 - x1, y2 - y1];
    const l1 = Math.hypot(v1[0], v1[1]), l2 = Math.hypot(v2[0], v2[1]);
    const ang = Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2 || 1))));
    if (!r || !l1 || !l2 || ang === 0 || Math.abs(ang - Math.PI) < 1e-9) return this.lineTo(x1, y1);
    const t = r / Math.tan(ang / 2);
    const p1: [number, number] = [x1 + v1[0] / l1 * t, y1 + v1[1] / l1 * t], p2: [number, number] = [x1 + v2[0] / l2 * t, y1 + v2[1] / l2 * t];
    this.lineTo(...p1);
    const varre = (v1[0] * v2[1] - v1[1] * v2[0]) < 0 ? 1 : 0;
    const [a, b] = this.p(...p2), rr = r * this.escala();
    this.d.push(`A${n(rr)} ${n(rr)} 0 0 ${varre} ${n(a)} ${n(b)}`);
    this.atual = p2;
  }
  roundRect(x: number, y: number, w: number, h: number, r: number | number[] = 0){
    const rr = Array.isArray(r) ? r[0] || 0 : r;
    this.moveTo(x + rr, y); this.arcTo(x + w, y, x + w, y + h, rr); this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr); this.arcTo(x, y, x + w, y, rr); this.closePath();
  }

  /* ---------------- pintar ---------------- */
  private atributos(tipo: 'fill' | 'stroke'): string {
    const k = cor(tipo === 'fill' ? this.s.fillStyle : this.s.strokeStyle), a = k.a * this.s.globalAlpha;
    let at = tipo === 'fill' ? `fill="${escXml(k.c)}"${a < 1 ? ` fill-opacity="${n(a)}"` : ''}`
      : `fill="none" stroke="${escXml(k.c)}"${a < 1 ? ` stroke-opacity="${n(a)}"` : ''} stroke-width="${n(this.s.lineWidth * this.escala())}"`
        + (this.s.lineCap !== 'butt' ? ` stroke-linecap="${this.s.lineCap}"` : '') + (this.s.lineJoin !== 'miter' ? ` stroke-linejoin="${this.s.lineJoin}"` : '')
        + (this.s.dash.length ? ` stroke-dasharray="${this.s.dash.map(x => n(x * this.escala())).join(' ')}"` : '');
    if (this.s.clip) at += ` clip-path="url(#${this.s.clip})"`;
    return at;
  }
  private visivel(tipo: 'fill' | 'stroke'){ return cor(tipo === 'fill' ? this.s.fillStyle : this.s.strokeStyle).a * this.s.globalAlpha > 0; }
  fill(){ if (this.d.length && this.visivel('fill')) this.corpo.push(`<path d="${this.d.join('')}" ${this.atributos('fill')}/>`); }
  stroke(){ if (this.d.length && this.visivel('stroke')) this.corpo.push(`<path d="${this.d.join('')}" ${this.atributos('stroke')}/>`); }
  fillRect(x: number, y: number, w: number, h: number){
    if (!this.visivel('fill') || !w || !h) return;
    const m = this.s.m;
    if (!m[1] && !m[2]){
      const [a, b] = this.p(x, y), [c, d] = this.p(x + w, y + h);
      this.corpo.push(`<rect x="${n(Math.min(a, c))}" y="${n(Math.min(b, d))}" width="${n(Math.abs(c - a))}" height="${n(Math.abs(d - b))}" ${this.atributos('fill')}/>`);
    } else { const salvo = this.d; this.beginPath(); this.rect(x, y, w, h); this.fill(); this.d = salvo; }
  }
  strokeRect(x: number, y: number, w: number, h: number){ const salvo = this.d; this.beginPath(); this.rect(x, y, w, h); this.stroke(); this.d = salvo; }
  clearRect(x: number, y: number, w: number, h: number){ if (x <= 0 && y <= 0 && x + w >= this.W && y + h >= this.H) this.corpo = []; }
  clip(){
    const id = `c${++this.nClip}`;
    this.defs.push(`<clipPath id="${id}"${this.s.clip ? ` clip-path="url(#${this.s.clip})"` : ''}><path d="${this.d.join('')}"/></clipPath>`);
    this.s.clip = id;
  }

  /* ---------------- o texto ---------------- */
  measureText(t: string): TextMetrics {
    if (this.medidor){ this.medidor.font = this.s.font; if ('letterSpacing' in this.medidor) (this.medidor as unknown as { letterSpacing: string }).letterSpacing = this.s.letterSpacing;
      return this.medidor.measureText(t); }
    const f = fonte(this.s.font); return { width: String(t).length * f.tam * .55 } as TextMetrics;
  }
  fillText(t: string, x: number, y: number){
    if (!String(t).length || !this.visivel('fill')) return;
    const f = fonte(this.s.font), esp = parseFloat(this.s.letterSpacing) || 0;
    const ancora = ({ center: 'middle', right: 'end', end: 'end' } as Record<string, string>)[this.s.textAlign] || 'start';
    const base = ({ middle: 'central', top: 'text-before-edge', hanging: 'hanging', bottom: 'text-after-edge', ideographic: 'ideographic' } as Record<string, string>)[this.s.textBaseline];
    const m = this.s.m, simples = !m[1] && !m[2] && m[0] === m[3];
    const [a, b] = this.p(x, y), k = this.escala();
    /* o canvas soma o espaçamento depois de cada letra, também da última; o SVG, entre elas: no centro e à direita, compensa */
    const dx = esp && ancora !== 'start' ? -(esp * k) / (ancora === 'middle' ? 2 : 1) : 0;
    const pos = simples ? `x="${n(a + dx)}" y="${n(b)}"` : `x="${n(x + (dx / k))}" y="${n(y)}" transform="matrix(${m.map(n).join(' ')})"`;
    const tam = simples ? f.tam * k : f.tam;
    this.corpo.push(`<text ${pos} font-family="${escXml(f.familia)}" font-size="${n(tam)}" font-weight="${f.peso}"${f.italico ? ' font-style="italic"' : ''}`
      + (esp ? ` letter-spacing="${n(simples ? esp * k : esp)}"` : '') + (ancora !== 'start' ? ` text-anchor="${ancora}"` : '') + (base ? ` dominant-baseline="${base}"` : '')
      + ` ${this.atributos('fill')} xml:space="preserve">${escXml(t)}</text>`);
  }
  strokeText(){ /* o criador não contorna texto */ }

  /* ---------------- as imagens ---------------- */
  private dados(img: CanvasImageSource): string {
    const ja = this.imagens.get(img); if (ja) return ja;
    const el = img as HTMLCanvasElement & HTMLImageElement;
    const w = el.naturalWidth || el.width, h = el.naturalHeight || el.height;
    let url = '';
    if (typeof (el as HTMLCanvasElement).toDataURL === 'function') url = (el as HTMLCanvasElement).toDataURL('image/png');
    else if (typeof document !== 'undefined'){
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d')?.drawImage(el, 0, 0);
      /* foto em JPEG (menor); o que tem transparência (logos) em PNG */
      url = /\.png($|\?)|image\/png|svg/i.test(el.src || '') ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .9);
    }
    const id = `i${++this.nImg}`;
    this.defs.push(`<image id="${id}" width="${w}" height="${h}" preserveAspectRatio="none" href="${url}"/>`);
    this.imagens.set(img, id);
    return id;
  }
  drawImage(img: CanvasImageSource, ...a: number[]){
    const el = img as HTMLCanvasElement & HTMLImageElement;
    const iw = el.naturalWidth || el.width, ih = el.naturalHeight || el.height;
    if (!iw || !ih) return;
    let [sx, sy, sw, sh, dx, dy, dw, dh] = [0, 0, iw, ih, 0, 0, iw, ih];
    if (a.length === 2) [dx, dy] = a;
    else if (a.length === 4) [dx, dy, dw, dh] = a;
    else [sx, sy, sw, sh, dx, dy, dw, dh] = a;
    const id = this.dados(img);
    /* o recorte da origem vira um clip; a imagem inteira, escalada */
    const kx = dw / sw, ky = dh / sh;
    const m = mult(this.s.m, [kx, 0, 0, ky, dx - sx * kx, dy - sy * ky]);
    let clip = this.s.clip;
    if (sx || sy || sw !== iw || sh !== ih){
      const salvo = this.d, antes = this.s.clip, ponto = this.atual;
      this.beginPath(); this.rect(dx, dy, dw, dh); this.clip(); clip = this.s.clip;
      this.s.clip = antes; this.d = salvo; this.atual = ponto;
    }
    this.corpo.push(`<use href="#${id}" transform="matrix(${m.map(n).join(' ')})"${this.s.globalAlpha < 1 ? ` opacity="${n(this.s.globalAlpha)}"` : ''}${clip ? ` clip-path="url(#${clip})"` : ''}/>`);
  }
  getImageData(): ImageData { throw new Error('getImageData não existe no SVG'); }

  /* ---------------- o arquivo ---------------- */
  svg(titulo = ''): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${this.W}" height="${this.H}" viewBox="0 0 ${this.W} ${this.H}">
${titulo ? `<title>${escXml(titulo)}</title>\n` : ''}<defs>
<style>/* as fontes da marca: Archivo (títulos e rótulos), Instrument Sans (corpo), IBM Plex Mono (dados). Todas no Google Fonts, no Figma e no Canva. */</style>
${this.defs.join('\n')}
</defs>
${this.corpo.join('\n')}
</svg>`;
  }
}

/* o "canvas" que o crPinta recebe: getContext devolve o contexto SVG */
export function canvasSVG(W = 0, H = 0): { width: number; height: number; getContext: () => ContextoSVG; ctx: ContextoSVG | null } {
  const cv = {
    _w: W, _h: H, ctx: null as ContextoSVG | null,
    get width(){ return this._w; }, set width(v: number){ this._w = v; this.ctx = null; },
    get height(){ return this._h; }, set height(v: number){ this._h = v; this.ctx = null; },
    getContext(){ return (this.ctx ||= new ContextoSVG(this._w, this._h)); }
  };
  return cv;
}
