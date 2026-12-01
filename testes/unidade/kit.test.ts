/* O kit de vídeo (1.6.0): o roteiro em takes, as barras, a legenda .srt e o sting. */
import { describe, it, expect } from 'vitest';
import { lerTakes, lerPessoas, duracaoFala, srt, orientacaoDe, stingDe, nomeLimpo } from '../../src/exportar/kit-logica';

describe('o kit de vídeo', () => {
  it('o roteiro: um take por linha, o título e a fala', () => {
    expect(lerTakes('A bancada — Aqui tudo começa.\n\nO teste: Medimos tudo antes.\nSó o título')).toEqual([
      { titulo: 'A bancada', fala: 'Aqui tudo começa.' }, { titulo: 'O teste', fala: 'Medimos tudo antes.' }, { titulo: 'Só o título', fala: '' }]);
    expect(lerTakes(Array.from({ length: 40 }, (_, i) => 'T' + i).join('\n'))).toHaveLength(30);
  });
  it('as barras de nome', () => {
    expect(lerPessoas('Ana Figueiredo — Gerente de projeto\nBruno Tavares')).toEqual([{ nome: 'Ana Figueiredo', cargo: 'Gerente de projeto' }, { nome: 'Bruno Tavares', cargo: '' }]);
  });
  it('o tempo da fala: duas palavras e meia por segundo, no mínimo um segundo e meio', () => {
    expect(duracaoFala('um dois três quatro cinco')).toBe(2);
    expect(duracaoFala('oi')).toBe(1.5);
  });
  it('a legenda .srt: os blocos em ordem, com o tempo e as linhas de até 42 letras', () => {
    const s = srt(lerTakes('A — um dois três quatro cinco\nSem fala\nB — Antes de ir para a pista, medimos tudo na bancada do laboratório'));
    expect(s).toBe('1\n00:00:00,000 --> 00:00:02,000\num dois três quatro cinco\n\n'
      + '2\n00:00:02,300 --> 00:00:07,100\nAntes de ir para a pista, medimos tudo na\nbancada do laboratório\n');
  });
  it('a orientação pelo formato e o sting certo', () => {
    expect(orientacaoDe('reels')).toBe('9x16'); expect(orientacaoDe('video')).toBe('16x9'); expect(orientacaoDe('peca_video')).toBe('16x9');
    expect(stingDe('9x16', true)).toBe('https://brand.neurodynamics.dev/assets/sting/NeuroDynamics-sting-escuro-9x16-4K.mp4');
    expect(stingDe('16x9', false)).toMatch(/sting-claro-16x9-4K\.mp4$/);
  });
  it('o nome do arquivo, limpo', () => { expect(nomeLimpo('Órion: a bancada!')).toBe('orion-a-bancada'); });
});
