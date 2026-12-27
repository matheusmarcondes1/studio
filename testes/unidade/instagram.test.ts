/* A Edge Function studio-instagram, no Node: a lógica pura e a função
   inteira, com a Meta e o banco de mentira (um fetch que responde como
   a Graph API e como o PostgREST). Nada sai para a rede. */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  baseGraph, metricasDaMidia, lerTotais, lerSeguiram, lerSerieSeguidores, lerPublico, METRICAS_CONTA,
  diaNoFuso, somarDias, inicioDoDia, escolherMidias, classificarErro, conferirParaPublicar, colaboradoresDe,
  configurar, servir, metricasRecusadas, diasDoPassado, periodosDoDia, diaVazio, PASSADO
} from '../../supabase/functions/studio-instagram/index.ts';

describe('a lógica', () => {
  it('a base da Graph API pelo caminho', () => {
    expect(baseGraph('instagram_login')).toBe('https://graph.instagram.com/v26.0/');
    expect(baseGraph('facebook_login', 'v25.0')).toBe('https://graph.facebook.com/v25.0/');
  });
  it('as métricas de cada tipo de post', () => {
    expect(metricasDaMidia('STORY', 'IMAGE')).toContain('replies');
    expect(metricasDaMidia('STORY', 'IMAGE')).not.toContain('saved');
    expect(metricasDaMidia('REELS', 'VIDEO')).toContain('ig_reels_avg_watch_time');
    expect(metricasDaMidia('FEED', 'CAROUSEL_ALBUM')).toEqual(expect.arrayContaining(['reach', 'views', 'saved', 'shares', 'profile_visits']));
    expect(metricasDaMidia('FEED', 'IMAGE')).not.toContain('impressions');
  });
  it('lê os totais e põe cada um na sua coluna', () => {
    const r = lerTotais({ data: [{ name: 'reach', total_value: { value: 120 } }, { name: 'views', total_value: { value: 900.4 } }, { name: 'xyz', total_value: { value: 1 } }] }, METRICAS_CONTA);
    expect(r).toEqual({ alcance: 120, visualizacoes: 900 });
  });
  it('quem seguiu e quem deixou, pelo recorte follow_type', () => {
    const r = lerSeguiram({ data: [{ name: 'follows_and_unfollows', total_value: { breakdowns: [{ dimension_keys: ['follow_type'],
      results: [{ dimension_values: ['FOLLOWER'], value: 9 }, { dimension_values: ['NON_FOLLOWER'], value: 2 }] }] } }] });
    expect(r).toEqual({ seguidores_novos: 9, deixaram_de_seguir: 2 });
  });
  it('a série de seguidores novos: o end_time é o fim do dia', () => {
    const r = lerSerieSeguidores({ data: [{ name: 'follower_count', values: [{ value: 4, end_time: '2026-11-29T08:00:00+0000' }, { value: 6, end_time: '2026-11-30T08:00:00+0000' }] }] });
    expect(r).toEqual({ '2026-11-29': 4, '2026-11-30': 6 });
  });
  it('o público, pelo recorte', () => {
    const r = lerPublico({ data: [{ name: 'follower_demographics', total_value: { breakdowns: [{ results: [{ dimension_values: ['25-34'], value: 120 }, { dimension_values: ['18-24'], value: 80 }] }] } }] });
    expect(r).toEqual({ '25-34': 120, '18-24': 80 });
  });
  it('os dias são os de Brasília', () => {
    expect(diaNoFuso(new Date('2026-12-01T02:30:00Z'))).toBe('2026-11-30');
    expect(diaNoFuso(new Date('2026-12-01T03:30:00Z'))).toBe('2026-12-01');
    expect(somarDias('2026-12-01', -1)).toBe('2026-11-30');
    expect(somarDias('2026-02-28', 1)).toBe('2026-03-01');
    expect(inicioDoDia('2026-12-01')).toBe(Date.UTC(2026, 11, 1, 3) / 1000);
  });
  it('quais posts têm as métricas coletadas', () => {
    const agora = new Date('2026-12-01T12:00:00Z');
    const h = (n: number) => new Date(agora.getTime() - n * 3600e3).toISOString();
    const midias = [{ id: 'a', timestamp: h(5) }, { id: 'b', timestamp: h(40) }, { id: 'c', timestamp: h(30), media_product_type: 'STORY' },
      { id: 'd', timestamp: h(24 * 20) }, { id: 'e', timestamp: h(24 * 60) }];
    expect(escolherMidias(midias, agora, 'recentes').map(m => m.id)).toEqual(['a', 'b']);
    expect(escolherMidias(midias, agora, 'diario').map(m => m.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(escolherMidias(midias, agora, 'tudo')).toHaveLength(5);
  });
  it('os dias do passado: primeiro os buracos, depois os de antes do primeiro lido', () => {
    const lidos = ['2026-11-30', '2026-11-29', '2026-11-26', '2026-11-25'];
    expect(diasDoPassado(lidos, '2026-11-30', null, false, 5)).toEqual({ buracos: ['2026-11-28', '2026-11-27'], antigos: ['2026-11-24', '2026-11-23', '2026-11-22'] });
    expect(diasDoPassado(lidos, '2026-11-30', '2026-11-10', false, 3).antigos).toEqual(['2026-11-09']);   /* continua de onde parou */
    expect(diasDoPassado(lidos, '2026-11-30', '2026-11-10', true, 5).antigos).toEqual([]);                 /* a Meta já parou de responder */
    expect(diasDoPassado(['2026-11-30', '2024-12-02'], '2026-11-30', null, false, 999).antigos).toEqual(['2024-12-01', '2024-11-30']);   /* não passa de 2 anos */
    expect(diasDoPassado([], '2026-11-30', null, false)).toEqual({ buracos: [], antigos: [] });
  });
  it('os totais de uma janela antiga, só quando ela cabe inteira nos 90 dias', () => {
    expect(periodosDoDia('2026-10-31', '2026-11-30')).toEqual([7, 14, 30]);
    expect(periodosDoDia('2026-09-20', '2026-11-30')).toEqual([7, 14]);
    expect(periodosDoDia('2026-09-08', '2026-11-30')).toEqual([7]);
    expect(periodosDoDia('2026-09-07', '2026-11-30')).toEqual([]);
  });
  it('um dia vazio: sem resposta, ou tudo zero passados os 90 dias', () => {
    expect(diaVazio({ alcance: null }, '2026-11-20', '2026-11-30')).toBe(true);
    expect(diaVazio({ alcance: 0, curtidas: 0 }, '2026-11-20', '2026-11-30')).toBe(false);
    expect(diaVazio({ alcance: 0, curtidas: 0 }, '2026-08-20', '2026-11-30')).toBe(true);
    expect(diaVazio({ alcance: 3, curtidas: 0 }, '2026-08-20', '2026-11-30')).toBe(false);
  });
  it('o que cada erro da Meta quer dizer', () => {
    expect(classificarErro({ error: { code: 190, message: 'Error validating access token' } }).tipo).toBe('token');
    expect(classificarErro({ error: { code: 4, message: 'Application request limit reached' } }).tipo).toBe('limite');
    expect(classificarErro({ error: { code: 100, message: '(#100) metric[0] must be one of the following values' } }).tipo).toBe('metrica');
    expect(classificarErro({ error: { code: 10, message: 'Permission denied' } }).tipo).toBe('permissao');
    expect(classificarErro({ error: { code: 36003, message: 'The aspect ratio is not supported.' } }).tipo).toBe('midia');
    expect(classificarErro({}, 500).tipo).toBe('outro');
    expect(classificarErro({ error: { code: 190 } }).mensagem).toMatch(/conecte a conta de novo/);
  });
});

describe('as regras do Instagram para publicar', () => {
  const base = { id: 'p', status: 'pronta', formato: 'imagem', legenda: 'Oi', imagens: [{ caminho: 'p/a.jpg', largura: 1440, altura: 1800 }] };
  it('uma imagem 4:5 com legenda curta passa', () => { expect(conferirParaPublicar(base)).toEqual([]); });
  it('legenda longa, hashtags demais, menções demais', () => {
    expect(conferirParaPublicar({ ...base, legenda: 'x'.repeat(2201) })[0]).toMatch(/2201 caracteres/);
    expect(conferirParaPublicar({ ...base, legenda: Array.from({ length: 31 }, (_, i) => '#t' + i).join(' ') })[0]).toMatch(/31 hashtags/);
    expect(conferirParaPublicar({ ...base, legenda: Array.from({ length: 21 }, (_, i) => '@c' + i).join(' ') })[0]).toMatch(/marca 21 contas/);
  });
  it('a proporção do feed: de 4:5 a 1,91:1', () => {
    expect(conferirParaPublicar({ ...base, imagens: [{ caminho: 'x', largura: 1080, altura: 1920 }] })[0]).toMatch(/4:5 a 1,91:1/);
    expect(conferirParaPublicar({ ...base, imagens: [{ caminho: 'x', largura: 1200, altura: 628 }] })).toEqual([]);
    expect(conferirParaPublicar({ ...base, formato: 'stories', imagens: [{ caminho: 'x', largura: 1080, altura: 1920 }] })).toEqual([]);
  });
  it('carrossel: de 2 a 10 imagens pela API', () => {
    expect(conferirParaPublicar({ ...base, formato: 'carrossel' })[0]).toMatch(/pelo menos 2/);
    const onze = Array.from({ length: 11 }, () => ({ caminho: 'x', largura: 1440, altura: 1800 }));
    expect(conferirParaPublicar({ ...base, formato: 'carrossel', imagens: onze }).join()).toMatch(/até 10/);
  });
  it('PNG sem o JPEG de publicação não passa; com ele, passa', () => {
    expect(conferirParaPublicar({ ...base, imagens: [{ caminho: 'p/a.png', tipo: 'image/png', largura: 1440, altura: 1800 }] })[0]).toMatch(/só aceita JPEG/);
    expect(conferirParaPublicar({ ...base, imagens: [{ caminho: 'p/a.png', tipo: 'image/png', publicar: 'p/a.pub.jpg', largura: 1440, altura: 1800 }] })).toEqual([]);
  });
  it('sem arte, e Reels sem o vídeo', () => {
    expect(conferirParaPublicar({ ...base, imagens: [] })[0]).toMatch(/não tem arte/);
    expect(conferirParaPublicar({ ...base, formato: 'reels', imagens: [] })[0]).toMatch(/vídeo final/);
  });
  it('até 3 colaboradores, sem @ e sem repetir', () => {
    expect(colaboradoresDe('@labbio.ufmg, @ufmg  @labbio.ufmg')).toEqual(['labbio.ufmg', 'ufmg']);
    expect(conferirParaPublicar({ ...base, colaboradores: '@a @b @c @d' })[0]).toMatch(/até 3/);
  });
});

/* ---------------- a função inteira, de mentira ---------------- */
type Linha = Record<string, unknown>;
interface Mundo { tabelas: Record<string, Linha[]>; vault: Record<string, string | null>; chamadasGraph: string[]; tokenGraph: string; falhaGraph?: { code: number; message: string };
  /* 1.10.0: até que dia a conta responde, quando a Meta pede uma pausa e os posts de antes */
  passado?: { ate: string; pausaEm?: number; pedidos: string[]; posts: { id: string; quando: string }[] } }
let M: Mundo;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
const AGORA = new Date('2026-12-01T12:00:00Z');
const PESSOAS: Record<string, { id: string; registro: number; papeis: string[]; acessa: boolean; aprova: boolean }> = {
  'jwt-ana': { id: 'u1', registro: 4, papeis: ['admin'], acessa: true, aprova: true },
  'jwt-bruno': { id: 'u2', registro: 11, papeis: ['leitura'], acessa: true, aprova: false }
};
const horasAtras = (n: number) => new Date(AGORA.getTime() - n * 3600e3).toISOString().replace('.000Z', '+0000');

function chave(h: Headers): string { return (h.get('Authorization') || '').replace('Bearer ', ''); }
async function falso(entrada: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(entrada)); const metodo = init.method || 'GET';
  const h = new Headers(init.headers);
  /* ---- a Meta ---- */
  if (/graph\.(instagram|facebook)\.com/.test(url.host)) {
    M.chamadasGraph.push(metodo + ' ' + url.pathname + (url.searchParams.get('metric') ? '?metric=' + url.searchParams.get('metric') : ''));
    const token = url.searchParams.get('access_token') || new URLSearchParams(String(init.body || '')).get('access_token');
    if (M.falhaGraph) return json({ error: M.falhaGraph }, 400);
    if (token !== M.tokenGraph) return json({ error: { code: 190, message: 'Invalid OAuth access token' } }, 400);
    const p = url.pathname.replace(/^\/v[\d.]+\//, '');
    if (p === 'me') return json({ user_id: '1784', username: 'neurodynamics.dev', name: 'NeuroDynamics', followers_count: 1240, media_count: 87 });
    if (p === '1784/media' && url.searchParams.get('until')) {
      const ate = Number(url.searchParams.get('until')) * 1000;
      return json({ data: (M.passado?.posts ?? []).filter(x => Date.parse(x.quando) <= ate).slice(0, Number(url.searchParams.get('limit')))
        .map(x => ({ id: x.id, media_type: 'IMAGE', media_product_type: 'FEED', timestamp: x.quando })) });
    }
    if (p === '1784/media') {
      if (!url.searchParams.get('after')) return json({ data: [
        { id: 'm1', media_type: 'CAROUSEL_ALBUM', media_product_type: 'FEED', permalink: 'https://www.instagram.com/p/AAA1/', timestamp: horasAtras(10), like_count: 30, children: { data: [{}, {}] } },
        { id: 'm2', media_type: 'IMAGE', media_product_type: 'FEED', permalink: 'https://www.instagram.com/p/BBB2/', timestamp: horasAtras(24 * 5) }],
        paging: { next: 'https://graph.instagram.com/v26.0/1784/media?after=X&access_token=' + M.tokenGraph } });
      return json({ data: [{ id: 'm3', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/CCC3/', timestamp: horasAtras(24 * 50) }] });
    }
    if (p === '1784/stories') return json({ data: [{ id: 's1', media_type: 'IMAGE', timestamp: horasAtras(3) }] });
    if (p === '1784/insights') {
      const m = url.searchParams.get('metric') || '';
      /* profile_views não existe mais: a Meta recusa a lista que a tem */
      if (m.split(',').includes('profile_views')) return json({ error: { code: 100, message: '(#100) metric[10] must be one of the following values: reach, ...' } }, 400);
      if (m === 'follower_count') return json({ data: [{ name: 'follower_count', values: [{ value: 7, end_time: '2026-12-01T08:00:00+0000' }] }] });
      if (m === 'follows_and_unfollows' && M.passado && Number(url.searchParams.get('since')) * 1000 < Date.parse(M.passado.ate)) return json({ data: [] });
      if (m === 'follows_and_unfollows') return json({ data: [{ name: m, total_value: { breakdowns: [{ results: [{ dimension_values: ['FOLLOWER'], value: 5 }, { dimension_values: ['NON_FOLLOWER'], value: 1 }] }] } }] });
      if (m === 'follower_demographics') return json({ data: [{ name: m, total_value: { breakdowns: [{ results: [{ dimension_values: ['25-34'], value: 400 }] }] } }] });
      const dias = (Number(url.searchParams.get('until')) - Number(url.searchParams.get('since'))) / 86400;
      if (M.passado && dias === 1) {
        const dia = new Date(Number(url.searchParams.get('since')) * 1000).toISOString().slice(0, 10);
        if (!M.passado.pedidos.includes(dia)) M.passado.pedidos.push(dia);
        if (M.passado.pausaEm && M.passado.pedidos.length > M.passado.pausaEm) return json({ error: { code: 4, message: 'Application request limit reached' } }, 400);
        if (dia < M.passado.ate) return json({ data: [] });
      }
      return json({ data: m.split(',').map(n => ({ name: n, total_value: { value: Math.round(100 * dias) } })) });
    }
    if (/^(m1|m2|m3|s1|v\d+)\/insights$/.test(p)) return json({ data: (url.searchParams.get('metric') || '').split(',').map(n => ({ name: n, values: [{ value: 50 }] })) });
    if (p === '1784/content_publishing_limit') return json({ data: [{ quota_usage: 2, config: { quota_total: 50 } }] });
    if (url.pathname === '/refresh_access_token') return json({ access_token: 'IGAA-renovado-0123456789', expires_in: 5184000 });
    return json({ error: { code: 803, message: 'nada em ' + p } }, 404);
  }
  /* ---- o banco ---- */
  if (url.pathname === '/auth/v1/user') { const p = PESSOAS[chave(h)]; return p ? json({ id: p.id }) : json({ msg: 'invalid' }, 401); }
  const rpcM = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if (rpcM) {
    const args = JSON.parse(String(init.body || '{}')); const quem = PESSOAS[chave(h)];
    switch (rpcM[1]) {
      case 'studio_cron_token': return json('senha-do-relogio');
      case 'papeis_atuais': return json(quem?.papeis ?? []);
      case 'studio_pode_acessar': return json(!!quem?.acessa);
      case 'studio_pode_aprovar': return json(!!quem?.aprova);
      case 'studio_ig_token': return json(M.vault.studio_instagram_token ?? null);
      case 'studio_ig_token_definir': M.vault.studio_instagram_token = args.p_token; return json(null);
      case 'studio_ig_execucao_inicio': return json(M.tabelas.__rodando ? null : 1);
      case 'studio_ig_execucao_fim': (M.tabelas.execucoes ||= []).push(args); return json(null);
      case 'studio_ig_ligar_midias': return json(2);
    }
    return json({ message: 'sem ' + rpcM[1] }, 404);
  }
  const tab = url.pathname.match(/^\/rest\/v1\/(\w+)$/)?.[1];
  if (tab) {
    const linhas = (M.tabelas[tab] ||= []);
    if (metodo === 'GET') {
      if (tab === 'perfis') return json([{ registro: 4, nome: null, email: 'ana@neurodynamics.dev' }]);
      if (tab === 'membros') return json([{ nome: 'Ana Figueiredo' }]);
      const f = url.searchParams.get('rede'); return json(f ? linhas.filter(l => 'eq.' + l.rede === f) : linhas);
    }
    if (metodo === 'POST') {
      const conflito = (url.searchParams.get('on_conflict') || '').split(',').filter(Boolean);
      for (const n of JSON.parse(String(init.body))) {
        const ja = conflito.length ? linhas.find(l => conflito.every(c => l[c] === n[c])) : null;
        if (ja) Object.assign(ja, n); else linhas.push({ ...n });
      }
      return new Response(null, { status: 201 });
    }
    if (metodo === 'PATCH') { linhas.forEach(l => Object.assign(l, JSON.parse(String(init.body)))); return new Response(null, { status: 204 }); }
    if (metodo === 'DELETE') { M.tabelas[tab] = []; return new Response(null, { status: 204 }); }
  }
  return json({ message: 'rota de mentira sem resposta: ' + url }, 500);
}
const pedir = (corpo: Linha, cab: Record<string, string>) => servir(new Request('https://funcao/studio-instagram', { method: 'POST', headers: cab, body: JSON.stringify(corpo) }));
const comoAna = { Authorization: 'Bearer jwt-ana' }, comoBruno = { Authorization: 'Bearer jwt-bruno' }, relogio = { 'x-studio-cron': 'senha-do-relogio' };

describe('a função, com a Meta e o banco de mentira', () => {
  beforeEach(() => {
    M = { tabelas: {}, vault: {}, chamadasGraph: [], tokenGraph: 'IGAA-token-de-teste-0123456789' };
    configurar({ url: 'https://banco.exemplo', anon: 'anon', servico: 'srv', versao: 'v26.0', fetch: falso as typeof fetch, agora: () => AGORA });
  });

  it('quem chama: sem sessão, a senha errada do relógio, quem não pode', async () => {
    expect((await pedir({ acao: 'estado' }, {})).status).toBe(401);
    expect((await pedir({ acao: 'estado' }, { 'x-studio-cron': 'errada' })).status).toBe(401);
    expect((await pedir({ acao: 'conectar', token: 'x'.repeat(30) }, comoBruno)).status).toBe(403);
    expect((await pedir({ acao: 'sincronizar' }, comoBruno)).status).toBe(403);
    expect((await pedir({ acao: 'estado' }, comoBruno)).status).toBe(200);
    expect((await pedir({ acao: 'conectar', token: 'x'.repeat(30) }, relogio)).status).toBe(403);
    expect((await pedir({ acao: 'qualquer' }, comoAna)).status).toBe(400);
  });

  it('conectar: confere o token na Meta e guarda no Vault', async () => {
    const errado = await (await pedir({ acao: 'conectar', token: 'IGAA-outro-token-que-nao-vale' }, comoAna)).json();
    expect(errado.status).toBe('token_invalido');
    expect(M.vault.studio_instagram_token).toBeUndefined();
    const r = await (await pedir({ acao: 'conectar', token: M.tokenGraph, caminho: 'instagram_login' }, comoAna)).json();
    expect(r).toMatchObject({ status: 'ok', usuario: 'neurodynamics.dev', seguidores: 1240 });
    expect(M.vault.studio_instagram_token).toBe(M.tokenGraph);
    const i = M.tabelas.studio_integracoes[0];
    expect(i).toMatchObject({ rede: 'instagram', conta_id: '1784', usuario: 'neurodynamics.dev', conectado_por: 'Ana Figueiredo' });
    expect(JSON.stringify(i)).not.toContain(M.tokenGraph);
    expect(new Date(String(i.token_expira_em)).getTime() - AGORA.getTime()).toBe(60 * 86400e3);
    const estado = await (await pedir({ acao: 'estado' }, comoBruno)).json();
    expect(JSON.stringify(estado)).not.toContain(M.tokenGraph);
  });

  it('sincronizar tudo: 30 dias, os totais, os posts, as métricas, o público', async () => {
    await pedir({ acao: 'conectar', token: M.tokenGraph }, comoAna);
    const r = await (await pedir({ acao: 'sincronizar', escopo: 'tudo' }, relogio)).json();
    expect(r).toMatchObject({ status: 'ok', dias: 30, periodos: 3, posts: 4, publico: 4 });
    const dias = M.tabelas.studio_ig_conta_dia;
    expect(dias).toHaveLength(30);
    const ontem = dias.find(d => d.dia === '2026-11-30')!;
    expect(ontem).toMatchObject({ alcance: 100, visualizacoes: 100, seguidores: 1240, seguidores_novos: 5, deixaram_de_seguir: 1 });
    expect(dias.find(d => d.dia === '2026-11-29')!.seguidores).toBeUndefined();
    const p7 = M.tabelas.studio_ig_conta_periodos.find(p => p.dias === 7)!;
    expect(p7).toMatchObject({ ate: '2026-11-30', alcance: 700 });
    expect(M.tabelas.studio_ig_midias.map(m => m.media_id)).toEqual(['m1', 'm2', 'm3', 's1']);
    expect(M.tabelas.studio_ig_midias.find(m => m.media_id === 's1')!.produto).toBe('STORY');
    expect(M.tabelas.studio_ig_midias.find(m => m.media_id === 'm1')!.filhos).toBe(2);
    expect(M.tabelas.studio_ig_midia_metricas).toHaveLength(4);
    expect(M.tabelas.studio_ig_midia_metricas.find(x => x.media_id === 'm1')).toMatchObject({ alcance: 50, salvos: 50, horas: 10 });
    expect(M.tabelas.studio_ig_publico.find(x => x.recorte === 'idade')!.dados).toEqual({ '25-34': 400 });
    expect(metricasRecusadas()).toContain('conta:profile_views');
    /* a métrica recusada só é pedida sozinha uma vez: depois sai da lista */
    const pedidosDela = M.chamadasGraph.filter(c => c.includes('metric=profile_views')).length;
    expect(pedidosDela).toBe(1);
    expect(M.tabelas.studio_integracoes[0].ultima_sincronizacao).toBe(AGORA.toISOString());
    expect(M.tabelas.execucoes.at(-1)).toMatchObject({ p_status: 'ok' });
  });

  it('recentes: só os posts das últimas 48 horas e o story no ar, sem os dias', async () => {
    await pedir({ acao: 'conectar', token: M.tokenGraph }, comoAna);
    const r = await (await pedir({ acao: 'sincronizar', escopo: 'recentes' }, relogio)).json();
    expect(r).toMatchObject({ status: 'ok', dias: 0, metricas: 2 });
    expect(M.tabelas.studio_ig_midia_metricas.map(x => x.media_id).sort()).toEqual(['m1', 's1']);
    expect(M.tabelas.studio_ig_conta_dia).toBeUndefined();
  });

  describe('o passado (1.10.0)', () => {
    const dias = () => M.tabelas.studio_ig_conta_dia.map(d => String(d.dia)).sort();
    const uma = async (escopo = 'diario', cab: Record<string, string> = relogio) => (await pedir({ acao: 'sincronizar', escopo }, cab)).json();
    beforeEach(async () => {
      await pedir({ acao: 'conectar', token: M.tokenGraph }, comoAna);
      M.passado = { ate: '2026-10-22', pedidos: [], posts: Array.from({ length: 53 }, (_, k) => ({ id: 'v' + k, quando: new Date(AGORA.getTime() - (60 + k * 3) * 86400e3).toISOString().replace('.000Z', '+0000') })) };
      M.tabelas.studio_ig_conta_dia = Array.from({ length: 30 }, (_, k) => ({ dia: somarDias('2026-11-30', -k), alcance: 1 }));
      M.tabelas.studio_ig_midias = [{ media_id: 'm3', publicado_em: new Date(AGORA.getTime() - 50 * 86400e3).toISOString() }];
    });
    it('sem a migração 1.10.0, a coleta é a de antes', async () => {
      expect(await uma()).toEqual({ status: 'ok', dias: 2, periodos: 3, posts: 4, metricas: 3, publico: 0 });
      expect(dias()).toHaveLength(30);
    });
    it('vai para trás até a Meta parar de responder, e não pede de novo', async () => {
      Object.assign(M.tabelas.studio_integracoes[0], { historico_desde: null, historico_fim: null, historico_posts_desde: null, historico_posts_fim: null });
      const r = await uma();
      expect(r).toMatchObject({ status: 'ok', passado: 'acabou', dias_antigos: 10, posts_antigos: 50 });
      expect(dias()[0]).toBe('2026-10-22'); expect(dias()).toHaveLength(40);
      expect(M.tabelas.studio_ig_conta_dia.find(d => d.dia === '2026-10-25')).toMatchObject({ alcance: 100, seguidores_novos: 5, deixaram_de_seguir: 1 });
      expect(M.tabelas.studio_ig_conta_periodos.find(d => d.ate === '2026-10-25' && d.dias === 30)).toMatchObject({ alcance: 3000 });
      expect(M.tabelas.studio_integracoes[0]).toMatchObject({ historico_desde: '2026-10-22', historico_fim: AGORA.toISOString(), historico_posts_fim: null });
      expect(M.tabelas.studio_ig_midia_metricas.filter(x => String(x.media_id).startsWith('v'))).toHaveLength(50);
      M.passado!.pedidos = [];
      expect(await uma()).toMatchObject({ dias_antigos: 0, posts_antigos: 3 });
      expect(M.passado!.pedidos).toEqual(['2026-11-30', '2026-11-29']);   /* só o dia de sempre */
      expect(M.tabelas.studio_integracoes[0].historico_posts_fim).toBe(AGORA.toISOString());
      expect(await uma()).not.toHaveProperty('posts_antigos');
    });
    it('o limite da Meta interrompe, o que veio fica, e a coleta seguinte continua dali', async () => {
      Object.assign(M.tabelas.studio_integracoes[0], { historico_desde: null, historico_fim: null, historico_posts_desde: null, historico_posts_fim: null });
      M.passado!.pausaEm = 7;   /* 2 do dia de sempre e 5 do passado */
      expect(await uma()).toMatchObject({ status: 'ok', passado: 'limite', dias_antigos: 5 });
      expect(M.tabelas.studio_integracoes[0]).toMatchObject({ historico_desde: '2026-10-27', historico_fim: null, historico_posts_desde: null });
      expect(M.tabelas.studio_integracoes[0].ultimo_erro ?? null).toBeNull();
      M.passado!.pausaEm = undefined; M.passado!.pedidos = [];
      await uma();
      expect(M.passado!.pedidos[2]).toBe('2026-10-26'); expect(dias()[0]).toBe('2026-10-22');
    });
    it('um dia em que a coleta não rodou é pedido primeiro', async () => {
      Object.assign(M.tabelas.studio_integracoes[0], { historico_desde: null, historico_fim: AGORA.toISOString(), historico_posts_desde: null, historico_posts_fim: AGORA.toISOString() });
      M.tabelas.studio_ig_conta_dia = M.tabelas.studio_ig_conta_dia.filter(d => d.dia !== '2026-11-20');
      expect(await uma()).toMatchObject({ dias_antigos: 1 });
      expect(M.passado!.pedidos[2]).toBe('2026-11-20'); expect(dias()).toHaveLength(30);
    });
    it('quem aperta Atualizar não espera o passado', async () => {
      Object.assign(M.tabelas.studio_integracoes[0], { historico_desde: null, historico_fim: null, historico_posts_desde: null, historico_posts_fim: null });
      expect(await uma('diario', comoAna)).not.toHaveProperty('dias_antigos');
    });
    it('o lote é o que a documentação diz: 90 dias da conta, 2 anos dos posts', () => { expect(PASSADO).toMatchObject({ guardaConta: 90, limite: 730 }); });
  });

  it('o token que venceu: o erro fica anotado, e o painel avisa', async () => {
    await pedir({ acao: 'conectar', token: M.tokenGraph }, comoAna);
    M.tokenGraph = 'outro';
    const r = await (await pedir({ acao: 'sincronizar' }, comoAna)).json();
    expect(r).toMatchObject({ status: 'erro', tipo: 'token' });
    expect(String(M.tabelas.studio_integracoes[0].ultimo_erro)).toMatch(/conecte a conta de novo/);
    expect(M.tabelas.execucoes.at(-1)).toMatchObject({ p_status: 'erro' });
  });

  it('uma coleta por vez', async () => {
    await pedir({ acao: 'conectar', token: M.tokenGraph }, comoAna);
    M.tabelas.__rodando = [{}];
    expect(await (await pedir({ acao: 'sincronizar' }, relogio)).json()).toEqual({ status: 'ocupada' });
  });

  it('testar e renovar', async () => {
    expect((await (await pedir({ acao: 'testar' }, comoAna)).json()).status).toBe('nao_conectada');
    await pedir({ acao: 'conectar', token: M.tokenGraph }, comoAna);
    expect(await (await pedir({ acao: 'testar' }, comoAna)).json()).toMatchObject({ status: 'ok', cota: { usadas: 2, total: 50 } });
    const r = await (await pedir({ acao: 'renovar' }, relogio)).json();
    expect(r.status).toBe('ok');
    expect(M.vault.studio_instagram_token).toBe('IGAA-renovado-0123456789');
  });

  it('desconectar apaga o token e a linha da integração', async () => {
    await pedir({ acao: 'conectar', token: M.tokenGraph }, comoAna);
    expect((await (await pedir({ acao: 'desconectar' }, comoAna)).json()).status).toBe('ok');
    expect(M.vault.studio_instagram_token).toBeNull();
    expect(M.tabelas.studio_integracoes).toEqual([]);
  });
});

/* ---------------- a publicação (1.2.0), de mentira ---------------- */
import { publicar } from '../../supabase/functions/studio-instagram/index.ts';
interface MundoPub { devidas: Linha[]; resultados: Linha[]; criados: Record<string, string>[]; publicados: string[]; comentarios: string[];
  ensaio: boolean; cota: number; prepara: Record<string, number>; falhaComentario?: boolean; assinados: string[] }
let P: MundoPub;
async function falsoPub(entrada: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(entrada)); const metodo = init.method || 'GET';
  if (url.pathname.startsWith('/storage/v1/object/sign/studio/')) {
    const cam = decodeURIComponent(url.pathname.replace('/storage/v1/object/sign/studio/', ''));
    if (cam.includes('sumiu')) return json({ message: 'Object not found' }, 404);
    P.assinados.push(cam); return json({ signedURL: '/object/sign/studio/' + cam + '?token=t' });
  }
  const rpcM = url.pathname.match(/^\/rest\/v1\/rpc\/(studio_pub_pegar|studio_pub_resultado)$/);
  if (rpcM) {
    const args = JSON.parse(String(init.body || '{}'));
    if (rpcM[1] === 'studio_pub_pegar') {
      const l = args.p_id ? P.devidas.filter(d => d.id === args.p_id) : P.devidas; P.devidas = P.devidas.filter(d => !l.includes(d));
      return json({ status: 'ok', ensaio: P.ensaio, publicacoes: l });
    }
    P.resultados.push(args.p); return json({ status: 'ok' });
  }
  if (/graph\.instagram\.com/.test(url.host)) {
    const p = url.pathname.replace(/^\/v[\d.]+\//, '');
    const corpo = Object.fromEntries(new URLSearchParams(String(init.body || '')));
    const tk = url.searchParams.get('access_token') || corpo.access_token;
    if (tk !== M.tokenGraph) return json({ error: { code: 190, message: 'Invalid OAuth access token' } }, 400);
    if (metodo === 'POST' && p === '1784/media') { P.criados.push(corpo); const id = 'c' + P.criados.length; return json({ id }); }
    if (metodo === 'POST' && p === '1784/media_publish') { P.publicados.push(corpo.creation_id); return json({ id: '1790' + P.publicados.length }); }
    if (metodo === 'POST' && /\/comments$/.test(p)) { if (P.falhaComentario) return json({ error: { code: 10, message: 'Permission denied' } }, 400); P.comentarios.push(corpo.message); return json({ id: 'k1' }); }
    if (metodo === 'GET' && /^c\d+$/.test(p)) { const n = (P.prepara[p] ?? 0); P.prepara[p] = n - 1; return json({ status_code: n > 0 ? 'IN_PROGRESS' : 'FINISHED' }); }
    if (metodo === 'GET' && /^1790\d+$/.test(p)) return json({ permalink: 'https://www.instagram.com/p/' + p + '/' });
    if (p === '1784/content_publishing_limit') return json({ data: [{ quota_usage: P.cota, config: { quota_total: 50 } }] });
  }
  return falso(entrada, init);
}
const pub = (extra: Linha) => ({ id: 'p-' + Math.random().toString(36).slice(2), codigo: 'POST-9', titulo: 'Demo Day', status: 'pronta', formato: 'imagem',
  redes: ['instagram'], legenda: 'Venha! #NeuroDynamics', imagens: [{ caminho: 'p9/arte-01.png', publicar: 'p9/arte-01.pub.jpg', largura: 1440, altura: 1800 }], ...extra });

describe('publicar, com a Meta e o banco de mentira', () => {
  beforeEach(async () => {
    M = { tabelas: {}, vault: {}, chamadasGraph: [], tokenGraph: 'IGAA-token-de-teste-0123456789' };
    P = { devidas: [], resultados: [], criados: [], publicados: [], comentarios: [], ensaio: false, cota: 3, prepara: {}, assinados: [] };
    configurar({ url: 'https://banco.exemplo', anon: 'anon', servico: 'srv', versao: 'v26.0', fetch: falsoPub as typeof fetch, agora: () => AGORA, esperar: async () => {} });
    await pedir({ acao: 'conectar', token: M.tokenGraph }, comoAna);
  });

  it('uma imagem: o JPEG de publicação, o texto alternativo, os colaboradores e o primeiro comentário', async () => {
    P.devidas = [pub({ texto_alt: 'Cartaz do Demo Day', colaboradores: '@labbio.ufmg, @ufmg', primeiro_comentario: 'Inscrições no link da bio' })];
    const r = await (await pedir({ acao: 'publicar' }, relogio)).json();
    expect(r.status).toBe('ok');
    expect(P.assinados).toEqual(['p9/arte-01.pub.jpg']);
    expect(P.criados[0]).toMatchObject({ caption: 'Venha! #NeuroDynamics', alt_text: 'Cartaz do Demo Day', collaborators: '["labbio.ufmg","ufmg"]' });
    expect(P.criados[0].image_url).toBe('https://banco.exemplo/storage/v1/object/sign/studio/p9/arte-01.pub.jpg?token=t');
    expect(P.publicados).toEqual(['c1']);
    expect(P.comentarios).toEqual(['Inscrições no link da bio']);
    expect(P.resultados[0]).toMatchObject({ resultado: 'publicada', media_id: '17901', link: 'https://www.instagram.com/p/17901/' });
  });

  it('um carrossel: um contêiner por imagem, e o do carrossel com a legenda', async () => {
    const imgs = [1, 2, 3].map(n => ({ caminho: `p9/arte-0${n}.jpg`, largura: 1440, altura: 1800 }));
    P.devidas = [pub({ formato: 'carrossel', imagens: imgs })];
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.criados.slice(0, 3).every(c => c.is_carousel_item === 'true' && !c.caption)).toBe(true);
    expect(P.criados[3]).toMatchObject({ media_type: 'CAROUSEL', children: 'c1,c2,c3', caption: 'Venha! #NeuroDynamics' });
    expect(P.publicados).toEqual(['c4']);
  });

  it('um story: STORIES, sem legenda nem colaboradores', async () => {
    P.devidas = [pub({ formato: 'stories', colaboradores: '@labbio', imagens: [{ caminho: 'p9/story.jpg', largura: 1440, altura: 2560 }] })];
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.criados[0]).toEqual({ media_type: 'STORIES', image_url: expect.stringContaining('p9/story.jpg'), access_token: M.tokenGraph });
  });

  it('o Reels que a Meta ainda prepara fica para a próxima volta, com o contêiner', async () => {
    P.prepara.c1 = 99;
    P.devidas = [pub({ formato: 'reels', imagens: [], video: { caminho: 'p9/video.mp4', capa: 'p9/capa.jpg' } })];
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.criados[0]).toMatchObject({ media_type: 'REELS', share_to_feed: 'true' });
    expect(P.criados[0].cover_url).toContain('p9/capa.jpg');
    expect(P.resultados[0]).toMatchObject({ resultado: 'processando', container: 'c1' });
    expect(P.publicados).toEqual([]);
    P.prepara.c1 = 0;
    P.devidas = [{ ...pub({ formato: 'reels', imagens: [], video: { caminho: 'p9/video.mp4' } }), ig_container_id: 'c1' }];
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.criados).toHaveLength(1);
    expect(P.publicados).toEqual(['c1']);
  });

  it('o ensaio cria e confere, mas não publica', async () => {
    P.ensaio = true; P.devidas = [pub({})];
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.criados).toHaveLength(1);
    expect(P.publicados).toEqual([]);
    expect(P.resultados[0].resultado).toBe('ensaio');
  });

  it('o que o Instagram recusaria para antes, de vez; a cota esgotada espera', async () => {
    P.devidas = [pub({ imagens: [{ caminho: 'x.jpg', largura: 1080, altura: 1920 }] }), pub({ legenda: 'x'.repeat(2300) })];
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.criados).toHaveLength(0);
    expect(P.resultados.map(r => r.definitivo)).toEqual([true, true]);
    expect(String(P.resultados[0].erro)).toMatch(/4:5 a 1,91:1/);
    P.resultados = []; P.cota = 50; P.devidas = [pub({})];
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.resultados[0]).toMatchObject({ resultado: 'falhou' });
    expect(P.resultados[0].definitivo).toBeUndefined();
    expect(String(P.resultados[0].erro)).toMatch(/cota/);
  });

  it('o arquivo que sumiu do Storage é definitivo; o comentário que falha vira aviso', async () => {
    P.devidas = [pub({ imagens: [{ caminho: 'p9/sumiu.jpg', largura: 1440, altura: 1800 }] })];
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.resultados[0]).toMatchObject({ resultado: 'falhou', definitivo: true });
    P.resultados = []; P.falhaComentario = true; P.devidas = [pub({ primeiro_comentario: 'Oi' })];
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.resultados[0].resultado).toBe('publicada');
    expect(String(P.resultados[0].aviso)).toMatch(/primeiro comentário não entrou/);
  });

  it('o token que venceu: nenhuma sai, todas esperam, e o erro fica anotado', async () => {
    P.devidas = [pub({}), pub({})];
    M.tokenGraph = 'outro';
    await pedir({ acao: 'publicar' }, relogio);
    expect(P.resultados).toHaveLength(2);
    expect(P.resultados.map(r => [r.resultado, !!r.definitivo])).toEqual([['falhou', false], ['falhou', false]]);
    expect(String(M.tabelas.studio_integracoes[0].ultimo_erro)).toMatch(/conecte a conta de novo/);
  });

  it('Publicar agora, de uma só: a resposta é a dela', async () => {
    const a = pub({}), b = pub({});
    P.devidas = [a, b];
    const r = await (await pedir({ acao: 'publicar', publicacao_id: '00000000-0000-4000-8000-000000000000' }, comoAna)).json();
    expect(r.status).toBe('nada');
    a.id = '00000000-0000-4000-8000-000000000001'; P.devidas = [a];
    const r2 = await (await pedir({ acao: 'publicar', publicacao_id: a.id }, comoAna)).json();
    expect(r2.status).toBe('publicada');
    expect((await pedir({ acao: 'publicar' }, comoBruno)).status).toBe(403);
    void publicar;
  });
});
