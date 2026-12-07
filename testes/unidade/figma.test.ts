/* Puxar do Figma (1.5.0), na Edge Function studio-instagram: a lógica
   do link e dos frames, e a ação inteira com o Figma, o Storage e o
   banco de mentira. Nada sai para a rede. */
import { describe, it, expect, beforeEach } from 'vitest';
import { lerLinkFigma, quadrosParaExportar, escalaFigma, configurar, servir } from '../../supabase/functions/studio-instagram/index.ts';

describe('a lógica do Figma', () => {
  it('o link do frame, nos formatos do Figma', () => {
    expect(lerLinkFigma('https://www.figma.com/design/AbCdEfGhIjKlMn/Studio?node-id=12-345&t=abc')).toEqual({ chave: 'AbCdEfGhIjKlMn', no: '12:345' });
    expect(lerLinkFigma('https://figma.com/file/AbCdEfGhIjKlMn/Studio?node-id=12%3A345')).toEqual({ chave: 'AbCdEfGhIjKlMn', no: '12:345' });
    expect(lerLinkFigma('https://www.figma.com/design/AbCdEfGhIjKlMn/Studio')).toBeNull();
    expect(lerLinkFigma('https://figma.com.golpe.io/design/AbCdEfGhIjKlMn/x?node-id=1-2')).toBeNull();
    expect(lerLinkFigma('não é link')).toBeNull();
  });
  it('o que exportar: o frame, ou os frames de uma seção na ordem de leitura', () => {
    const f = (id: string, x: number, y: number, extra = {}) => ({ id, type: 'FRAME', absoluteBoundingBox: { x, y, width: 1080, height: 1350 }, ...extra });
    expect(quadrosParaExportar(f('1:1', 0, 0)).map(q => q.id)).toEqual(['1:1']);
    const secao = { id: '9:9', type: 'SECTION', children: [f('1:3', 2400, 0), f('1:1', 0, 0), { id: 't', type: 'TEXT' }, f('1:2', 1200, 10), f('1:9', 0, 1500), f('1:x', 3600, 0, { visible: false })] };
    expect(quadrosParaExportar(secao).map(q => q.id)).toEqual(['1:1', '1:2', '1:3', '1:9']);
    expect(quadrosParaExportar({ id: 'g', type: 'GROUP', children: Array.from({ length: 12 }, (_, i) => f('1:' + i, i * 1200, 0)) })).toHaveLength(10);
  });
  it('a escala: até 1440 de largura', () => {
    expect(escalaFigma(1080)).toBe(1.33);
    expect(escalaFigma(360)).toBe(4);
    expect(escalaFigma(2000)).toBe(1);
  });
});

/* ---------------- o mundo de mentira ---------------- */
type Linha = Record<string, unknown>;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
const AGORA = new Date('2026-12-01T12:00:00Z');
const ID = '11111111-2222-3333-4444-555555555555';
let W: { vault: Record<string, string | null>; config: Linha; pub: Linha; subidos: { caminho: string; tipo: string; tamanho: number }[]; salvos: { p: Linha; token: string }[];
  pedidosFigma: string[]; tokenFigma: string; nos: Linha };
const PESSOAS: Record<string, { id: string; registro: number; papeis: string[]; acessa: boolean; aprova: boolean }> = {
  'jwt-ana': { id: 'u1', registro: 4, papeis: ['admin'], acessa: true, aprova: true },
  'jwt-bruno': { id: 'u2', registro: 11, papeis: ['leitura'], acessa: true, aprova: false },
  'jwt-diego': { id: 'u3', registro: 23, papeis: ['leitura'], acessa: false, aprova: false } };
async function falso(entrada: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(entrada)), metodo = init.method || 'GET', h = new Headers(init.headers);
  const quem = PESSOAS[(h.get('Authorization') || '').replace('Bearer ', '')];
  if (url.host === 'api.figma.com'){
    W.pedidosFigma.push(url.pathname + url.search);
    if (h.get('X-Figma-Token') !== W.tokenFigma) return json({ status: 403, err: 'Invalid token' }, 403);
    if (url.pathname === '/v1/me') return json({ handle: 'neurodynamics', email: 'design@neurodynamics.dev' });
    if (url.pathname === '/v1/files/AbCdEfGhIjKlMn/nodes') return json({ nodes: { [url.searchParams.get('ids') || '']: { document: W.nos } } });
    if (url.pathname === '/v1/images/AbCdEfGhIjKlMn'){
      const f = url.searchParams.get('format');
      return json({ images: Object.fromEntries((url.searchParams.get('ids') || '').split(',').map(id => [id, `https://figma-alpha.s3/${id}.${f}`])) });
    }
    return json({ err: 'Not found' }, 404);
  }
  if (url.host === 'figma-alpha.s3') return new Response(new Uint8Array(url.pathname.endsWith('.png') ? 300 : 120), { status: 200 });
  if (url.pathname.startsWith('/storage/v1/object/studio/')){
    W.subidos.push({ caminho: decodeURIComponent(url.pathname.replace('/storage/v1/object/studio/', '')), tipo: h.get('Content-Type') || '', tamanho: (init.body as ArrayBuffer).byteLength });
    return json({ Key: 'ok' });
  }
  if (url.pathname === '/auth/v1/user') return quem ? json({ id: quem.id }) : json({}, 401);
  const rpcM = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if (rpcM){
    const a = JSON.parse(String(init.body || '{}'));
    switch (rpcM[1]){
      case 'papeis_atuais': return json(quem?.papeis ?? []);
      case 'studio_pode_acessar': return json(!!quem?.acessa);
      case 'studio_pode_aprovar': return json(!!quem?.aprova);
      case 'studio_figma_token': return json(W.vault.studio_figma_token ?? null);
      case 'studio_figma_token_definir': W.vault.studio_figma_token = a.p_token; return json(null);
      case 'studio_publicacao_salvar': W.salvos.push({ p: a.p, token: (h.get('Authorization') || '').replace('Bearer ', '') });
        return json({ status: 'ok', versao: 3, situacao: W.pub.status === 'pronta' ? 'aprovacao' : W.pub.status });
    }
    return json({ message: 'sem ' + rpcM[1] }, 404);
  }
  if (url.pathname === '/rest/v1/perfis') return json([{ registro: 4, nome: 'Ana Figueiredo', email: null }]);
  if (url.pathname === '/rest/v1/membros') return json([{ nome: 'Ana Figueiredo' }]);
  if (url.pathname === '/rest/v1/studio_config'){
    if (metodo === 'PATCH'){ Object.assign(W.config, JSON.parse(String(init.body))); return new Response(null, { status: 204 }); }
    return json([W.config]);
  }
  if (url.pathname === '/rest/v1/studio_publicacoes') return json(url.searchParams.get('id') === 'eq.' + W.pub.id ? [W.pub] : []);
  return json({ message: 'sem rota: ' + url }, 500);
}
const pedir = (corpo: Linha, quem = 'jwt-ana') => servir(new Request('https://funcao/studio-instagram', { method: 'POST', headers: { Authorization: 'Bearer ' + quem }, body: JSON.stringify(corpo) }));

describe('Puxar do Figma, com o Figma e o banco de mentira', () => {
  beforeEach(() => {
    W = { vault: {}, config: { figma_usuario: null }, subidos: [], salvos: [], pedidosFigma: [], tokenFigma: 'figd_token-de-teste-0123456789',
      pub: { id: ID, codigo: 'POST-9', status: 'pronta', figma: 'https://www.figma.com/design/AbCdEfGhIjKlMn/Studio?node-id=9-9', publicacao_estado: 'agendada' },
      nos: { id: '9:9', type: 'SECTION', children: [
        { id: '1:2', type: 'FRAME', name: 'Lâmina 2', absoluteBoundingBox: { x: 1200, y: 0, width: 1080, height: 1350 } },
        { id: '1:1', type: 'FRAME', name: 'Lâmina 1', absoluteBoundingBox: { x: 0, y: 0, width: 1080, height: 1350 } }] } };
    configurar({ url: 'https://banco.exemplo', anon: 'anon', servico: 'srv', fetch: falso as typeof fetch, agora: () => AGORA });
  });
  it('quem pode: o admin conecta; quem entra puxa; quem não entra, nada', async () => {
    expect((await pedir({ acao: 'figma_conectar', token: W.tokenFigma }, 'jwt-bruno')).status).toBe(403);
    expect((await pedir({ acao: 'figma_puxar', publicacao_id: ID }, 'jwt-diego')).status).toBe(403);
    expect((await pedir({ acao: 'figma_estado' }, 'jwt-bruno')).status).toBe(200);
  });
  it('conectar confere o token no Figma e guarda no Vault, não na tabela', async () => {
    expect((await (await pedir({ acao: 'figma_conectar', token: 'figd_outro-token-que-nao-vale-nada' })).json()).status).toBe('token_invalido');
    expect(W.vault.studio_figma_token).toBeUndefined();
    const r = await (await pedir({ acao: 'figma_conectar', token: W.tokenFigma })).json();
    expect(r).toMatchObject({ status: 'ok', usuario: 'neurodynamics' });
    expect(W.vault.studio_figma_token).toBe(W.tokenFigma);
    expect(W.config).toMatchObject({ figma_usuario: 'neurodynamics', figma_conectado_por: 'Ana Figueiredo' });
    expect(JSON.stringify(W.config)).not.toContain(W.tokenFigma);
    expect(await (await pedir({ acao: 'figma_estado' }, 'jwt-bruno')).json()).toMatchObject({ conectado: true, usuario: 'neurodynamics' });
    await pedir({ acao: 'figma_desconectar' });
    expect(W.vault.studio_figma_token).toBeNull();
  });
  it('puxar: cada frame da seção, em PNG e no JPEG de publicação, na pasta da publicação, como a arte nova', async () => {
    expect((await (await pedir({ acao: 'figma_puxar', publicacao_id: ID })).json()).status).toBe('sem_figma');
    await pedir({ acao: 'figma_conectar', token: W.tokenFigma });
    const r = await (await pedir({ acao: 'figma_puxar', publicacao_id: ID }, 'jwt-bruno')).json();
    expect(r).toMatchObject({ status: 'ok', versao: 3, situacao: 'aprovacao' });
    expect(W.pedidosFigma.some(p => p.startsWith('/v1/images/AbCdEfGhIjKlMn?ids=1%3A1%2C1%3A2&format=png&scale=1.33'))).toBe(true);
    const marca = AGORA.getTime().toString(36);
    expect(W.subidos.map(s => s.caminho)).toEqual([`${ID}/figma-${marca}-01.png`, `${ID}/figma-${marca}-01.pub.jpg`, `${ID}/figma-${marca}-02.png`, `${ID}/figma-${marca}-02.pub.jpg`]);
    expect(W.subidos.map(s => s.tipo)).toEqual(['image/png', 'image/jpeg', 'image/png', 'image/jpeg']);
    expect(W.salvos[0].token).toBe('jwt-bruno');
    expect(W.salvos[0].p).toMatchObject({ id: ID, peca: null, imagens: [
      { caminho: `${ID}/figma-${marca}-01.png`, publicar: `${ID}/figma-${marca}-01.pub.jpg`, largura: 1436, altura: 1796, tipo: 'image/png' },
      { caminho: `${ID}/figma-${marca}-02.png` }] });
  });
  it('sem link, publicada ou saindo agora: não puxa; o Figma recusando: diz por quê', async () => {
    await pedir({ acao: 'figma_conectar', token: W.tokenFigma });
    W.pub.figma = null;
    expect((await (await pedir({ acao: 'figma_puxar', publicacao_id: ID })).json()).status).toBe('sem_link');
    W.pub.figma = 'https://www.figma.com/design/AbCdEfGhIjKlMn/Studio?node-id=9-9'; W.pub.publicacao_estado = 'publicando';
    expect((await (await pedir({ acao: 'figma_puxar', publicacao_id: ID })).json()).status).toBe('publicando');
    W.pub.publicacao_estado = null; W.pub.status = 'publicada';
    expect((await (await pedir({ acao: 'figma_puxar', publicacao_id: ID })).json()).status).toBe('publicada');
    W.pub.status = 'producao'; W.tokenFigma = 'figd_mudou-no-figma-0123456789';
    const r = await (await pedir({ acao: 'figma_puxar', publicacao_id: ID })).json();
    expect(r.status).toBe('erro'); expect(r.detalhe).toMatch(/recusou o token/);
    expect(W.subidos).toHaveLength(0); expect(W.salvos).toHaveLength(0);
  });
});
