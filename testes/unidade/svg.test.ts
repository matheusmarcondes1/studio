/* O contexto que imita o canvas e gera SVG (1.5.0). */
import { describe, it, expect } from 'vitest';
import { ContextoSVG, canvasSVG, cor, fonte } from '../../src/exportar/svg';

describe('o SVG da lâmina', () => {
  it('lê as cores e as fontes do canvas', () => {
    expect(cor('rgba(12, 21, 18, 0.5)')).toEqual({ c: '#0C1512', a: 0.5 });
    expect(cor('#CEDC00')).toEqual({ c: '#CEDC00', a: 1 });
    expect(cor('transparent').a).toBe(0);
    expect(fonte('600 48px Archivo, sans-serif')).toEqual({ peso: '600', tam: 48, familia: 'Archivo, sans-serif', italico: false });
    expect(fonte('400 33px "Instrument Sans", sans-serif').familia).toBe('"Instrument Sans", sans-serif');
  });
  it('o retângulo, o texto como texto, com a fonte, o espaçamento e o alinhamento', () => {
    const c = new ContextoSVG(1080, 1350);
    c.fillStyle = '#0B2B26'; c.fillRect(0, 0, 1080, 1350);
    c.font = '700 64px Archivo, sans-serif'; c.letterSpacing = '-1.5px'; c.fillStyle = 'rgba(255,255,255,0.9)'; c.textAlign = 'center';
    c.fillText('Da bancada à clínica', 540, 700);
    const s = c.svg('Lâmina 1');
    expect(s).toContain('<rect x="0" y="0" width="1080" height="1350" fill="#0B2B26"/>');
    expect(s).toMatch(/<text x="540\.75" y="700" font-family="Archivo, sans-serif" font-size="64" font-weight="700" letter-spacing="-1\.5" text-anchor="middle" fill="#FFFFFF" fill-opacity="0\.9" xml:space="preserve">Da bancada à clínica<\/text>/);
    expect(s).toContain('<title>Lâmina 1</title>');
  });
  it('escapa o texto e respeita a transformação', () => {
    const c = new ContextoSVG(100, 100);
    c.translate(10, 20); c.font = '400 10px Archivo'; c.fillText('A & <B>', 5, 5);
    expect(c.svg()).toContain('x="15" y="25"');
    expect(c.svg()).toContain('A &amp; &lt;B&gt;');
    c.save(); c.rotate(Math.PI / 2); c.fillText('girado', 0, 0); c.restore();
    expect(c.svg()).toMatch(/transform="matrix\(0 1 -1 0 10 20\)"/);
  });
  it('os caminhos: círculo inteiro em duas metades, cantos arredondados, traço tracejado', () => {
    const c = new ContextoSVG(200, 200);
    c.beginPath(); c.arc(100, 100, 50, 0, Math.PI * 2); c.fillStyle = '#CEDC00'; c.fill();
    expect(c.svg()).toContain('<path d="M150 100A50 50 0 0 1 50 100A50 50 0 0 1 150 100" fill="#CEDC00"/>');
    c.beginPath(); c.moveTo(20, 10); c.arcTo(60, 10, 60, 50, 10); c.strokeStyle = '#000'; c.lineWidth = 2; c.setLineDash([4, 2]); c.stroke();
    expect(c.svg()).toMatch(/<path d="M20 10L50 10A10 10 0 0 1 60 20" fill="none" stroke="#000" stroke-width="2" stroke-dasharray="4 2"\/>/);
  });
  it('o recorte vale até o restore', () => {
    const c = new ContextoSVG(100, 100);
    c.save(); c.beginPath(); c.rect(0, 0, 50, 50); c.clip(); c.fillStyle = '#111111'; c.fillRect(0, 0, 100, 100); c.restore();
    c.fillStyle = '#222222'; c.fillRect(0, 0, 10, 10);
    const s = c.svg();
    expect(s).toContain('<clipPath id="c1"><path d="M0 0L50 0L50 50L0 50Z"/></clipPath>');
    expect(s).toContain('fill="#111111" clip-path="url(#c1)"');
    expect(s).toMatch(/fill="#222222"\/>/);
  });
  it('a imagem vai embutida uma vez, e o recorte da origem vira clip', () => {
    const c = new ContextoSVG(100, 100);
    const img = { width: 40, height: 20, toDataURL: () => 'data:image/png;base64,AAA' } as unknown as HTMLCanvasElement;
    c.drawImage(img, 10, 10, 80, 40); c.drawImage(img, 0, 0, 20, 20, 0, 50, 40, 40);
    const s = c.svg();
    expect(s.match(/<image /g)?.length).toBe(1);
    expect(s).toContain('<use href="#i1" transform="matrix(2 0 0 2 10 10)"/>');
    expect(s).toMatch(/<use href="#i1" transform="matrix\(2 0 0 2 0 50\)" clip-path="url\(#c1\)"\/>/);
  });
  it('o canvas falso troca de contexto quando muda de tamanho, como o de verdade', () => {
    const cv = canvasSVG();
    cv.width = 1080; cv.height = 1350;
    const ctx = cv.getContext();
    expect(ctx.W).toBe(1080); expect(cv.getContext()).toBe(ctx);
  });
});
