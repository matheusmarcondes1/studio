/* A versão no ar (o rodapé do menu e a página de versões) é a da nota mais nova. */
import { describe, it, expect } from 'vitest';
import { VERSAO } from '../../src/config';
import { NOTAS } from '../../src/versoes';

describe('versões', () => {
  it('a VERSAO é a da nota mais nova', () => { expect(VERSAO).toBe(NOTAS[0].versao); });
  it('as notas vão da mais nova à mais antiga, sem repetir', () => {
    const n = NOTAS.map(x => x.versao.split('.').map(Number));
    for (let i = 1; i < n.length; i++){
      const [a, b] = [n[i - 1], n[i]];
      expect(a[0] * 1e6 + a[1] * 1e3 + a[2]).toBeGreaterThan(b[0] * 1e6 + b[1] * 1e3 + b[2]);
    }
  });
});
