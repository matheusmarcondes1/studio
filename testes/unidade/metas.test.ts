/* As metas: cada indicador contra a mediana do próprio histórico, as
   outras bases e as observações, cada uma com a sua amostra mínima. */
import { describe, it, expect } from 'vitest';
import { mediana, avaliar, bases, alcancou, escrever, distancia, extensao, contar, quando, daConta, deInteracoes, doCronograma, doUltimoPost, doRitmo, ritmoAte, sequencia, inclinacao, lugar, diaMaior,
  formatoMaior, postsQuePuxaram, maiorIntervalo, falta, observar, volumeDe, atrasos, type Indicador } from '../../src/instagram/metas';
import { somarDias } from '../../src/instagram/interacoes';
import type { Tendencias, JanelaLida, Cronograma, Marcada } from '../../src/instagram/api';

const ATE = '2026-12-26', PESOS = { curtidas: 1, comentarios: 2, salvos: 3, compartilhamentos: 4 };
/* janelas de n dias: o primeiro valor é o de agora */
const datas = (k: number, n = 30) => ({ k, de: somarDias(ATE, -n * (k + 1) + 1), ate: somarDias(ATE, -n * k) });
const lidas = (l: Partial<JanelaLida>[], n = 30): Tendencias => ({ status: 'ok', modo: 'dias', dias: n, ate: ATE, aberta: false, janelas: l.map((x, k) => ({ ...datas(k, n), ...x })) });
const de = (v: (number | null)[], n = 30): Indicador => daConta(lidas(v.map(x => x == null ? {} : { visualizacoes: x }), n)).visualizacoes;

describe('a meta', () => {
  it('mediana', () => { expect(mediana([5, 1, 9])).toBe(5); expect(mediana([1, 9, 5, 3])).toBe(4); expect(mediana([])).toBeNull(); });
  it('igual ou acima é satisfatório; abaixo, não', () => {
    expect(avaliar(de([100, 80, 120, 90]))).toMatchObject({ situacao: 'bom', valor: 100, base: { chave: 'historico', valor: 90 }, seta: 'sobe' });
    expect(avaliar(de([90, 80, 120, 90])).situacao).toBe('bom');
    expect(avaliar(de([89, 80, 120, 90])).situacao).toBe('ruim');
    expect(avaliar(de([100, 80, 120, 90])).dif).toBeCloseTo(.111, 3);
  });
  it('uma janela de histórico, ou nenhuma, não basta', () => {
    expect(avaliar(de([100, 80]))).toMatchObject({ situacao: 'sem', base: null, seta: 'sobe' });
    expect(avaliar(de([100]))).toMatchObject({ situacao: 'sem', seta: null });
    expect(avaliar(de([null, 80, 90]))).toMatchObject({ situacao: 'sem', valor: null });
    expect(avaliar(null).situacao).toBe('sem');
  });
  it('zero não é satisfatório, nem quando a mediana é zero', () => {
    expect(avaliar(de([0, 0, 0, 0])).situacao).toBe('ruim');
    expect(avaliar(de([1, 0, 0, 0]))).toMatchObject({ situacao: 'bom', dif: null });
  });
  it('compara o número que aparece: 4,34% e 4,26% são os dois 4,3%', () => {
    expect(alcancou(4.26, 4.34, '%')).toBe(true); expect(alcancou(4.24, 4.26, '%')).toBe(false); expect(alcancou(.421, .424, 'ritmo')).toBe(true); expect(alcancou(-2, -5, 'saldo')).toBe(false);
  });
  it('a seta é contra a janela anterior, com 3% de folga', () => {
    expect(avaliar(de([102, 100, 90])).seta).toBe('igual'); expect(avaliar(de([104, 100, 90])).seta).toBe('sobe'); expect(avaliar(de([90, 100, 90])).seta).toBe('desce');
  });
});

describe('as bases', () => {
  const v = de([100, 80, 120, 90, 60, 70, 50, 200, 75, 85, 95, 65, 55]);
  it('a mediana do histórico, a de 90 dias, a anterior e o melhor período', () => {
    expect(bases(v).map(b => [b.chave, b.valor])).toEqual([['historico', 77.5], ['90', 90], ['anterior', 80], ['melhor', 200]]);
    expect(bases(v)[0]).toMatchObject({ nome: 'Mediana de 12 meses', nota: '12 períodos desde 02/12/25' });
    expect(bases(v)[3].nota).toBe('01/05 a 30/05');
  });
  it('diz quanto histórico há', () => {
    expect(extensao(de([1, 1, 1]))).toBe('60 dias'); expect(extensao(de([1, 1, 1, 1, 1]))).toBe('4 meses'); expect(extensao(de([1, 1, 1, 1, 1], 365))).toBe('4 anos');
    expect(bases(de([1, 1, 1])).map(b => b.chave)).toEqual(['historico', 'anterior', 'melhor']);   /* 90 dias seriam os mesmos períodos */
  });
  it('a mesma época do ano anterior, quando há', () => {
    const t = lidas([{ visualizacoes: 10 }, { visualizacoes: 9 }, { visualizacoes: 8 }]); t.janelas.push({ k: -1, de: '2025-11-28', ate: '2025-12-27', visualizacoes: 7 });
    expect(bases(daConta(t).visualizacoes).find(b => b.chave === 'ano')).toMatchObject({ valor: 7, nota: '28/11/25 a 27/12/25' });
  });
  it('com um buraco antes da de agora, não há período anterior', () => {
    expect(bases(de([100, null, 80, 90])).map(b => b.chave)).toEqual(['historico', 'melhor']); expect(avaliar(de([100, null, 80, 90])).seta).toBeNull();
  });
  it('escolher outra base muda o julgamento', () => { expect(avaliar(v, 'melhor').situacao).toBe('ruim'); expect(avaliar(v, 'anterior').situacao).toBe('bom'); });
});

describe('como se escreve', () => {
  it('cada unidade', () => {
    expect(escrever(1234.4, 'n')).toBe('1.234'); expect(escrever(12, 'saldo')).toBe('+12'); expect(escrever(-3, 'saldo')).toBe('-3'); expect(escrever(4.26, '%')).toBe('4,3%'); expect(escrever(.4, 'ritmo')).toBe('0,40'); expect(escrever(.0042, 'ritmo')).toBe('0,004');
    expect(escrever(2, 'semana')).toBe('2'); expect(escrever(null, 'n')).toBe('—'); expect(escrever(-.3, 'n')).toBe('0');
  });
  it('a distância: por cento, pontos percentuais ou unidades', () => {
    expect(distancia(110, 100, 'n')).toBe('10% acima'); expect(distancia(100.3, 100, 'n')).toBe('igual'); expect(distancia(1003, 1000, 'n')).toBe('menos de 1% acima'); expect(distancia(4.1, 5, '%')).toBe('0,9 p.p. abaixo');
    expect(distancia(5, 9, 'saldo')).toBe('4 abaixo'); expect(distancia(3, 0, 'n')).toBe('3 acima');
  });
  it('quando e quantas', () => {
    const j = (a: string, b: string) => ({ de: a, ate: b, valor: 1 });
    expect(quando(j('2026-12-01', '2026-12-26'), 'mes', ATE)).toBe('1 a 26 de dezembro'); expect(quando(j('2025-11-01', '2025-11-30'), 'mes', ATE)).toBe('novembro de 2025');
    expect(quando(j('2026-12-22', '2026-12-22'), 'dia', ATE)).toBe('terça, 22/12'); expect(quando(j('2026-12-21', '2026-12-26'), 'semana', ATE)).toBe('21/12 a 26/12');
    expect(contar(1, { ...de([1]), escala: 'mes' })).toBe('1 mês'); expect(contar(4, { ...de([1]), escala: 'mes' })).toBe('4 meses'); expect(contar(3, { ...de([1]), escala: 'dia', atual: j('2026-12-22', '2026-12-22') })).toBe('3 terças');
  });
});

describe('cada indicador', () => {
  it('o alcance: total com total ou soma com soma, nunca um com o outro', () => {
    const cheio = lidas([{ alcance: 500, alcance_dias: 900 }, { alcance: 400, alcance_dias: 800 }, { alcance: 450, alcance_dias: 700 }]);
    expect(daConta(cheio).alcance).toMatchObject({ conta: 'total', atual: { valor: 500 }, antes: [{ valor: 400 }, { valor: 450 }] });
    const soma = lidas([{ alcance: 500, alcance_dias: 900 }, { alcance: 400, alcance_dias: 800 }, { alcance_dias: 700 }, { alcance_dias: 600 }]);
    expect(daConta(soma).alcance).toMatchObject({ conta: 'soma', atual: { valor: 900 }, antes: [{ valor: 800 }, { valor: 700 }, { valor: 600 }] });
    expect(daConta(lidas([{ alcance: 500 }])).alcance).toMatchObject({ conta: 'total', atual: { valor: 500 }, antes: [] });
  });
  it('o engajamento é interações sobre a mesma conta de alcance', () => {
    const e = daConta(lidas([{ alcance: 1000, interacoes: 50 }, { alcance: 1000, interacoes: 40 }, { alcance: 0, interacoes: 4 }, { alcance: 2000, interacoes: 120 }])).engajamento;
    expect(e.atual).toMatchObject({ valor: 5, parte: 50, todo: 1000 }); expect(e.antes.map(j => j.valor)).toEqual([4, 6]);
  });
  it('seguidores: o saldo; sem quem deixou, os novos, em todas as janelas', () => {
    expect(daConta(lidas([{ novos: 20, deixaram: 5 }, { novos: 10, deixaram: 2 }, { novos: 9 }])).saldo).toMatchObject({ nome: 'Saldo de seguidores', atual: { valor: 15 }, antes: [{ valor: 8 }] });
    expect(daConta(lidas([{ novos: 20 }, { novos: 10, deixaram: 2 }])).saldo).toMatchObject({ nome: 'Seguidores novos', atual: { valor: 20 }, antes: [{ valor: 10 }] });
  });
  it('os pontos usam os pesos da equipe', () => {
    const t = lidas([{ curtidas: 10, salvos: 2 }, { curtidas: 5, salvos: 0 }]);
    expect(deInteracoes(t, PESOS).pontos.atual!.valor).toBe(16); expect(deInteracoes(t, { ...PESOS, salvos: 0 }).pontos.atual!.valor).toBe(10); expect(deInteracoes(t, PESOS).curtidas.antes[0].valor).toBe(5);
  });
  it('o cronograma: por semana, e o que saiu na data sobre o que estava marcado', () => {
    const c: Cronograma = { status: 'ok', dias: 30, ate: ATE, fonte: 'studio', marcadas: [], janelas: [{ ...datas(0), posts: 6, marcados: 4, no_prazo: 3 }, { ...datas(1), posts: 0 }, { ...datas(2), posts: 3, marcados: 2, no_prazo: 2 }] };
    const { posts, aderencia } = doCronograma(c);
    expect(escrever(posts.atual!.valor, 'semana')).toBe('1,4'); expect(posts.antes.map(j => escrever(j.valor, 'semana'))).toEqual(['0', '0,7']);
    expect(aderencia.atual).toMatchObject({ valor: 75, parte: 3, todo: 4 }); expect(aderencia.antes).toHaveLength(1);
    expect(volumeDe(c)).toEqual({ agora: 6, costume: 1.5, n: 2 }); expect(volumeDe(null)).toBeNull();
  });
  it('o último post contra os outros na mesma idade, e contra os do mesmo formato', () => {
    const p = (id: string, dia: string, alcance: number, interacoes: number, tipo = 'IMAGE') => ({ media_id: id, publicado_em: dia + 'T15:00:00Z', tipo, produto: 'FEED', titulo: 'Post ' + id, alcance, interacoes });
    const u = doUltimoPost({ status: 'ok', horas: 30, post: p('a', '2026-12-20', 1000, 60), outros: [p('d', '2026-11-01', 1000, 90, 'CAROUSEL_ALBUM'), p('c', '2026-12-01', 1000, 40), p('b', '2026-12-10', 1000, 50)] });
    expect(u.engajamento.antes.map(j => j.titulo)).toEqual(['Post b', 'Post c', 'Post d']); expect(avaliar(u.engajamento)).toMatchObject({ situacao: 'bom', base: { valor: 5 } });
    expect(bases(u.engajamento).map(b => b.nome)).toEqual(['Mediana de 49 dias', 'Mediana de imagem', 'Post anterior', 'Melhor post']); expect(u.salvos.atual).toBeNull();
  });
  it('curtidas por minuto: no mesmo tempo no ar', () => {
    const x = (id: string, dia: string, por_minuto: number, minutos = 720) => ({ media_id: id, publicado_em: dia + 'T15:00:00Z', tipo: 'IMAGE', produto: 'FEED', titulo: id, completo: minutos === 720, minutos, por_minuto, curtidas: 0, curva: Array.from({ length: 13 }, (_, h) => h * 60 > minutos ? null : por_minuto * 720 * Math.min(1, h / 6)) });
    expect(ritmoAte(x('a', '2026-12-01', 1), 720)).toBe(1); expect(ritmoAte(x('a', '2026-12-01', 1), 180)).toBe(2); expect(ritmoAte(x('a', '2026-12-01', 1, 120), 180)).toBeNull();
    const i = doRitmo([x('novo', '2026-12-26', 1.5, 180), x('b', '2026-12-01', 1), x('c', '2026-11-20', 1), x('futuro', '2026-12-27', 9)], 'novo');
    expect(i.antes.map(j => j.valor)).toEqual([2, 2]); expect(avaliar(i).situacao).toBe('ruim');   /* 1,5 em 3 horas, quando os outros tinham 2 */
    expect(doRitmo([], 'novo').atual).toBeNull();
  });
});

describe('as observações', () => {
  it('sequência: de três em diante', () => {
    expect(sequencia(de([100, 95, 91, 20, 99, 30]), 90)).toMatchObject({ n: 3, desde: { valor: 91 } }); expect(sequencia(de([100, 95, 20, 99]), 90)).toBeNull(); expect(sequencia(de([10, 20, 30, 40]), 90)).toMatchObject({ n: 4 });
  });
  it('inclinação: seis janelas, direção que não é acaso e mudança de 10%', () => {
    expect(inclinacao(de([60, 50, 40, 30, 20, 10]))).toMatchObject({ n: 6, mudou: 5 }); expect(inclinacao(de([50, 40, 30, 20, 10]))).toBeNull();
    expect(inclinacao(de([50, 52, 49, 51, 50, 52, 49]))).toBeNull(); expect(inclinacao(de([105, 104, 103, 102, 101, 100]))).toBeNull(); expect(inclinacao(de([10, 30, 20, 50, 40, 60, 70]))!.mudou).toBeLessThan(-.7);
  });
  it('posição: cinco janelas', () => { expect(lugar(de([80, 100, 90, 10, 20]))).toEqual({ n: 3, de: 5 }); expect(lugar(de([80, 100, 90, 10]))).toBeNull(); });
  it('o dia que mais pesou: sete dias e 1,8 vez um dia comum', () => {
    const l = (v: number[]) => v.map((x, k) => ({ dia: somarDias('2026-12-20', k), visualizacoes: x }));
    expect(diaMaior(de([1]), l([10, 10, 30, 10, 10, 10, 10]), PESOS)).toEqual({ dia: '2026-12-22', valor: 30, vezes: 3 });
    expect(diaMaior(de([1]), l([10, 10, 17, 10, 10, 10, 10]), PESOS)).toBeNull(); expect(diaMaior(de([1]), l([10, 10, 30, 10, 10, 10]), PESOS)).toBeNull(); expect(diaMaior(de([1]), l([0, 0, 30, 0, 0, 0, 0]), PESOS)).toBeNull();
    expect(diaMaior({ ...de([1]), medida: 'engajamento' }, l([10, 10, 30, 10, 10, 10, 10]), PESOS)).toBeNull();
  });
  const p = (id: string, tipo: string, interacoes: number, alcance = 1000, dia = '2026-12-01') => ({ media_id: id, publicado_em: dia + 'T15:00:00Z', tipo, produto: 'FEED', titulo: id, interacoes, alcance, visualizacoes: alcance });
  it('o formato: dois posts dele, outro para comparar, 10% de diferença', () => {
    const i = daConta(lidas([{ interacoes: 9 }])).interacoes, l = [p('a', 'CAROUSEL_ALBUM', 90), p('b', 'CAROUSEL_ALBUM', 70), p('c', 'IMAGE', 40)];
    expect(formatoMaior(i, l, PESOS)).toEqual({ formato: 'carrossel', posts: 2, valor: 80, outros: 40 }); expect(formatoMaior(i, [p('a', 'CAROUSEL_ALBUM', 90), p('c', 'IMAGE', 40)], PESOS)).toBeNull();
    expect(formatoMaior(i, l.slice(0, 2), PESOS)).toBeNull(); expect(formatoMaior(i, [p('a', 'IMAGE', 40), p('b', 'IMAGE', 42), p('c', 'CAROUSEL_ALBUM', 40)], PESOS)).toBeNull();
    /* no engajamento, a taxa do grupo e não a média das taxas */
    const e = daConta(lidas([{ interacoes: 9, alcance: 10 }])).engajamento; expect(formatoMaior(e, [p('a', 'CAROUSEL_ALBUM', 100, 1000), p('b', 'CAROUSEL_ALBUM', 10, 1000), p('c', 'IMAGE', 40, 1000)], PESOS)).toMatchObject({ valor: 5.5, outros: 4 });
  });
  it('os posts que mais pesaram, e o maior intervalo', () => {
    const i = daConta(lidas([{ interacoes: 9 }])).interacoes; expect(postsQuePuxaram(i, [p('a', 'IMAGE', 10), p('b', 'IMAGE', 30), p('c', 'IMAGE', 0)], PESOS).map(x => x.x.media_id)).toEqual(['b', 'a']); expect(postsQuePuxaram(i, [p('a', 'IMAGE', 10)], PESOS)).toEqual([]);
    expect(maiorIntervalo([p('a', 'IMAGE', 1, 1, '2026-12-01'), p('b', 'IMAGE', 1, 1, '2026-12-13'), p('c', 'IMAGE', 1, 1, '2026-12-05')])).toEqual({ dias: 8, de: '2026-12-05', ate: '2026-12-13' }); expect(maiorIntervalo([p('a', 'IMAGE', 1)])).toBeNull();
  });
  it('o que falta, na unidade em que se age', () => {
    const c = doCronograma({ status: 'ok', dias: 30, ate: ATE, fonte: 'conta', marcadas: [], janelas: [{ ...datas(0), posts: 4, marcados: 5, no_prazo: 2 }] });
    expect(falta(c.aderencia, 80)).toBe('2 posts no prazo de 5'); expect(falta(c.aderencia, 50)).toBe('1 post no prazo de 5'); expect(falta(c.posts, 1.5)).toBe('3 posts'); expect(falta(c.posts, .5)).toBe('');
    expect(falta(daConta(lidas([{ interacoes: 40, alcance: 1000 }])).engajamento, 5)).toBe('10 interações'); expect(falta(de([80]), 100)).toBe('20'); expect(falta(de([0]), 0)).toBe('');
  });
  it('sem amostra, a frase não aparece', () => {
    expect(observar(de([100, 90, 95]), 92, { pesos: PESOS })).toEqual([]);
    expect(observar(de([100]), null, { pesos: PESOS })).toEqual([]);
    const o = observar(de([60, 50, 40, 30, 20, 10]), 30, { pesos: PESOS, volume: { agora: 8, costume: 5, n: 5 } });
    expect(o.map(x => [x.rotulo, x.valor, x.nota])).toEqual([['Seguidos na meta', '4 períodos', 'desde 29/08'], ['Em alta', '+500%', 'na tendência de 6 períodos'], ['Posição', '1º de 6', 'do maior ao menor'], ['Posts no período', '8', '5 é a mediana de 5 períodos']]);
  });
  it('os atrasos, por extenso', () => {
    const m = (x: Partial<Marcada>): Marcada => ({ codigo: 'POST-1', titulo: 'x', status: 'publicada', marcada: '2026-12-10T21:00:00Z', saiu: null, no_prazo: false, remarcada: false, ...x }), t = (x: Partial<Marcada>) => atrasos([m(x)], '2026-12-26T21:00:00Z')[0]?.texto;
    expect(t({ saiu: '2026-12-12T21:00:00Z' })).toBe('marcada para 10/12, saiu 2 dias depois'); expect(t({ saiu: '2026-12-11T13:00:00Z' })).toBe('marcada para 10/12, saiu 16 horas depois'); expect(t({ saiu: '2026-12-08T21:00:00Z' })).toBe('marcada para 10/12, saiu 2 dias antes');
    expect(t({})).toBe('venceu em 10/12, há 16 dias, e não saiu'); expect(t({ remarcada: true })).toBe('venceu em 10/12 e foi remarcada'); expect(t({ no_prazo: true })).toBeUndefined();
  });
});
