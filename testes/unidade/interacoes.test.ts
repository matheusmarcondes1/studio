/* As contas da tela Interações: os pesos, o relógio de Brasília, a hora
   mais forte da semana e o ritmo das primeiras 12 horas. */
import { describe, it, expect } from 'vitest';
import { lerPesos, pesoDigitado, pontos, quantas, somar, emBrasilia, diaDaSemana, somarMeses, segundaDe, diasDoMes, grade, pico, faixaForte, diaForte,
  mediaPorMinuto, ritmoPorHora, ritmoMedio, mediaAte, parteDas12h, fmtRitmo, umaACada, PESOS_PADRAO, type Arrancada } from '../../src/instagram/interacoes.ts';

describe('os pesos', () => {
  it('cada tipo vezes o seu peso', () => {
    expect(pontos({ curtidas: 10, comentarios: 3, salvos: 2, compartilhamentos: 1 }, PESOS_PADRAO)).toBe(10 + 6 + 6 + 4);
    expect(quantas({ curtidas: 10, comentarios: 3, salvos: 2, compartilhamentos: 1 })).toBe(16);
  });
  it('sem leitura não é zero', () => {
    expect(pontos({ curtidas: null, comentarios: null, salvos: null, compartilhamentos: null }, PESOS_PADRAO)).toBeNull();
    expect(pontos({ curtidas: 0 }, PESOS_PADRAO)).toBe(0);
    expect(somar([{ curtidas: 1, salvos: null }, { curtidas: 2, salvos: null }])).toMatchObject({ curtidas: 3, salvos: null });
  });
  it('do banco, com o padrão no que faltar', () => {
    expect(lerPesos({ curtidas: 0, comentarios: 2.5, salvos: 'x' as never, compartilhamentos: 99 })).toEqual({ curtidas: 0, comentarios: 2.5, salvos: 3, compartilhamentos: 4 });
    expect(lerPesos(null)).toEqual(PESOS_PADRAO);
  });
  it('digitado: vírgula, ponto, uma casa, de 0 a 10', () => {
    expect([pesoDigitado('2,5'), pesoDigitado(' 3 '), pesoDigitado('1.26'), pesoDigitado('10'), pesoDigitado('0'), pesoDigitado('2,')]).toEqual([2.5, 3, 1.3, 10, 0, 2]);
    expect([pesoDigitado('11'), pesoDigitado('-1'), pesoDigitado(''), pesoDigitado('dois')]).toEqual([null, null, null, null]);
  });
});

describe('o tempo', () => {
  it('o dia é o de Brasília', () => {
    expect(emBrasilia('2026-12-28T01:30:00Z')).toEqual({ dia: '2026-12-27', semana: 7, hora: 22, minuto: 30 });
    expect(emBrasilia('2026-12-28T03:00:00Z')).toEqual({ dia: '2026-12-28', semana: 1, hora: 0, minuto: 0 });
  });
  it('a semana começa na segunda', () => { expect(segundaDe('2026-12-27')).toBe('2026-12-21'); expect(segundaDe('2026-12-28')).toBe('2026-12-28'); expect(diaDaSemana('2026-12-22')).toBe(2); });
  it('os dias e os meses', () => {
    expect(diasDoMes('2028-02-15')).toHaveLength(29); expect(diasDoMes('2026-12-01').at(-1)).toBe('2026-12-31');
    expect(somarMeses('2026-12-01', 1)).toBe('2027-01-01'); expect(somarMeses('2026-01-20', -1)).toBe('2025-12-01');
  });
});

describe('a semana', () => {
  const g = grade([{ dia: 2, hora: 19, curtidas: 10, compartilhamentos: 5 }, { dia: 2, hora: 20, curtidas: 12 }, { dia: 4, hora: 23, curtidas: 8 }, { dia: 5, hora: 0, curtidas: 9 }], PESOS_PADRAO);
  it('a hora mais forte leva o peso', () => expect(pico(g)).toEqual({ dia: 2, hora: 19, pontos: 30 }));
  it('a faixa de três horas soma os dias', () => { const f = faixaForte(g)!; expect([f.de, f.ate]).toEqual([18, 21]); expect(f.parte).toBeCloseTo(42 / 59); });
  it('e atravessa a meia-noite', () => { const f = faixaForte(grade([{ dia: 1, hora: 23, curtidas: 5 }, { dia: 2, hora: 0, curtidas: 5 }, { dia: 2, hora: 1, curtidas: 5 }], PESOS_PADRAO))!; expect([f.de, f.ate, f.parte]).toEqual([23, 2, 1]); });
  it('o dia', () => expect(diaForte(g)?.dia).toBe(2));
  it('sem interação, sem destaque', () => { const z = grade([], PESOS_PADRAO); expect([pico(z), faixaForte(z), diaForte(z)]).toEqual([null, null, null]); });
});

describe('as primeiras 12 horas', () => {
  const post = (total: number, extra: Partial<Arrancada> = {}): Arrancada => ({ completo: true, curva: Array.from({ length: 13 }, (_, i) => total * i / 12), por_minuto: total / 720, minutos: 720, curtidas: total, em_48h: total * 1.25, ...extra });
  it('a média conta cada post uma vez, sem o parcial', () => {
    expect(mediaPorMinuto([post(720), post(360), post(9999, { completo: false })])).toBeCloseTo(.75);
    expect(mediaPorMinuto([post(1, { completo: false })])).toBeNull();
  });
  it('a média das 12 horas é a média das colunas', () => { const r = ritmoPorHora(post(72).curva) as number[]; expect(r).toHaveLength(12); expect(r.reduce((a, b) => a + b) / 12).toBeCloseTo(.1); });
  it('onde a leitura parou, não há valor', () => {
    expect(ritmoPorHora([0, 6, 12, null, null, null, null, null, null, null, null, null, null]).slice(0, 4)).toEqual([.1, .1, null, null]);
    expect(ritmoMedio([post(72), post(144)])[3]).toBeCloseTo(.15);
  });
  it('quem ainda não completou se compara com a média no mesmo tempo', () => {
    const rapido = post(72, { curva: [0, 36, 48, 54, 58, 61, 63, 65, 67, 69, 70, 71, 72] });
    expect(mediaAte([rapido], 90)).toBeCloseTo(42 / 90); expect(mediaAte([rapido], 720)).toBeCloseTo(.1); expect(mediaAte([], 90)).toBeNull();
  });
  it('quanto chega nas 12 primeiras', () => { expect(parteDas12h([post(100), post(300)])).toBeCloseTo(.8); expect(parteDas12h([post(10, { em_48h: null })])).toBeNull(); });
  it('escrito', () => {
    expect([fmtRitmo(.1399), fmtRitmo(1.5), fmtRitmo(.004), fmtRitmo(0), fmtRitmo(null)]).toEqual(['0,14', '1,50', '0,004', '0', '—']);
    expect([umaACada(.14), umaACada(.7), umaACada(2.5), umaACada(.005), umaACada(0)]).toEqual(['uma a cada 7 min', 'uma a cada 86 s', '2,5 a cada minuto', 'uma a cada 3,3 h', 'nenhuma curtida']);
  });
});
