/* As tabelas e funções das fases novas do Studio no Supabase falso, com as
   mesmas regras das migrações (db/studio-*.sql). */
import { DADOS as D, RPCS_EXTRA, FUNCOES, conta, dia, isoD, resposta as r, teste as T, agora, anota } from './stub-supabase.js';

/* ================= 1.1.0: o Instagram ================= */
const thumb = (cor, n) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="${cor}"/><text x="40" y="440" font-size="64" font-family="sans-serif" fill="#CEDC00">${n}</text></svg>`);
D.studio_integracoes = T().semInstagram ? [] : [{ rede: 'instagram', caminho: 'instagram_login', conta_id: '1784', usuario: 'neurodynamics.dev', nome: 'NeuroDynamics',
  seguidores: 1240, publicacoes: 87, token_expira_em: dia(45), conectado_em: dia(-20), conectado_por: 'Ana Figueiredo', ultima_sincronizacao: dia(0, 9),
  ultimo_erro: T().igErroAnotado || null, ultimo_erro_em: T().igErroAnotado ? dia(0, 9) : null }];
D.studio_ig_conta_dia = Array.from({ length: 30 }, (_, k) => {
  const n = 30 - k;   /* do mais antigo ao de ontem */
  return { dia: isoD(-n), seguidores: n === 1 ? 1240 : null, seguidores_novos: 3 + ((n * 7) % 6), deixaram_de_seguir: n % 3,
    alcance: 180 + ((n * 37) % 160), visualizacoes: 600 + ((n * 53) % 400), interacoes: 25 + ((n * 11) % 40) };
});
D.studio_ig_conta_periodos = [
  { dias: 7, ate: isoD(-1), alcance: 1530, visualizacoes: 5820, contas_engajadas: 214, interacoes: 296 },
  { dias: 7, ate: isoD(-8), alcance: 1280, visualizacoes: 5100, contas_engajadas: 190, interacoes: 311 },
  { dias: 14, ate: isoD(-1), alcance: 2690, visualizacoes: 11040, contas_engajadas: 380, interacoes: 607 },
  { dias: 30, ate: isoD(-1), alcance: 4810, visualizacoes: 23100, contas_engajadas: 690, interacoes: 1210 }];
const POSTS = [
  ['m9', 'STORY', 'IMAGE', 0.1, 'Bastidores da bancada', null, 140, 6, null, 1],
  ['m5', 'FEED', 'IMAGE', 2, 'Artigo publicado na JNER: estimulação elétrica funcional em campo', 'p5', 980, 88, 21, 9],
  ['m8', 'REELS', 'VIDEO', 4, 'NRO Explica: implante coclear', null, 3120, 260, 40, 61],
  ['m7', 'FEED', 'CAROUSEL_ALBUM', 7, 'Como funciona: o sensor contínuo de glicose', null, 1410, 150, 72, 18],
  ['m6', 'FEED', 'IMAGE', 11, 'Boas-vindas à turma de trainees', null, 760, 120, 4, 3],
  ['m4', 'FEED', 'CAROUSEL_ALBUM', 16, 'TC ou ressonância?', null, 1890, 170, 95, 30],
  ['m3', 'REELS', 'VIDEO', 23, 'Um dia no LABBIO', null, 2400, 140, 12, 28],
  ['m2', 'FEED', 'IMAGE', 31, 'Feliz aniversário, Carla!', null, 640, 110, 2, 1]];
const CORES = ['#00594F', '#0B4F48', '#3E1F5C', '#00352F', '#4A2B0F', '#0F3B52', '#1F4D2E', '#5C1F3A'];
D.studio_ig_midias = POSTS.map(([id, produto, tipo, d, legenda, pub], k) => ({ media_id: id, produto, tipo, link: 'https://www.instagram.com/p/' + id.toUpperCase() + '/',
  legenda, publicado_em: new Date(Date.now() - d * 86400e3 - 3 * 3600e3).toISOString(), miniatura: thumb(CORES[k], id.toUpperCase()), publicacao_id: pub,
  vinculo: pub ? 'studio' : null }));
D.studio_ig_midia_metricas = POSTS.map(([id, , , , , , alcance, interacoes, salvos, compartilhamentos]) => ({ media_id: id, coletado_em: dia(0, 9), alcance, interacoes, salvos, compartilhamentos, visualizacoes: alcance * 2 }));
D.studio_ig_publico = [{ recorte: 'idade', dados: { '18-24': 320, '25-34': 410, '35-44': 190, '45-54': 80, '55-64': 30 } },
  { recorte: 'cidade', dados: { 'Belo Horizonte, MG': 610, 'São Paulo, SP': 140, 'Contagem, MG': 70, 'Rio de Janeiro, RJ': 52 } }];

const pubDe = id => D.studio_publicacoes.find(p => p.id === id);
const ultimas = () => D.studio_ig_midias.map(m => {
  const x = D.studio_ig_midia_metricas.filter(y => y.media_id === m.media_id).sort((a, b) => b.coletado_em.localeCompare(a.coletado_em))[0] || {};
  const p = pubDe(m.publicacao_id);
  return { ...m, ...x, metricas_em: x.coletado_em, codigo: p?.codigo || null, titulo_studio: p?.titulo || null, pilar: p?.pilar || null, categoria: p?.categoria || null, formato: p?.formato || null };
}).sort((a, b) => b.publicado_em.localeCompare(a.publicado_em));
const acessa = () => conta().pode.acessar;

RPCS_EXTRA.studio_ig_painel = ({ p_dias }) => {
  if (!acessa()) return r({ status: 'sem_permissao' });
  const dias = [7, 14, 30].includes(p_dias) ? p_dias : 7;
  const ate = isoD(-1), de = isoD(-dias);
  const p = D.studio_ig_conta_periodos.find(x => x.dias === dias && x.ate === ate);
  const a = D.studio_ig_conta_periodos.find(x => x.dias === dias && x.ate === isoD(-dias - 1));
  const serie = D.studio_ig_conta_dia.filter(d => d.dia >= de && d.dia <= ate);
  const i = D.studio_integracoes[0];
  return r({ status: 'ok', integracao: i ? { conectada: true, ...i } : null, periodo: { dias, de, ate },
    totais: p || null, anterior: a || null,
    seguidores: { atual: i ? 1240 : null, novos: serie.reduce((s, d) => s + d.seguidores_novos, 0), deixaram: serie.reduce((s, d) => s + d.deixaram_de_seguir, 0), variacao: null },
    serie: serie.map(d => ({ dia: d.dia, alcance: d.alcance, visualizacoes: d.visualizacoes, interacoes: d.interacoes, seguidores: d.seguidores, novos: d.seguidores_novos })),
    ultimo_post: i ? ultimas().find(m => m.produto !== 'STORY') : null });
};
RPCS_EXTRA.studio_ig_publicados = () => acessa() ? r({ status: 'ok', posts: D.studio_integracoes.length ? ultimas() : [] }) : r({ status: 'sem_permissao' });
RPCS_EXTRA.studio_ig_analytics = ({ p_dias }) => {
  if (!acessa()) return r({ status: 'sem_permissao' });
  const desde = new Date(Date.now() - (p_dias || 90) * 86400e3).toISOString();
  const base = ultimas().filter(m => m.produto !== 'STORY' && m.publicado_em >= desde);
  const grupo = (chave) => {
    const g = {};
    for (const m of base){ const k = chave(m); (g[k] ||= []).push(m); }
    return Object.entries(g).map(([rotulo, ms]) => {
      const med = c => Math.round(ms.reduce((s, x) => s + (x[c] || 0), 0) / ms.length);
      const al = ms.reduce((s, x) => s + (x.alcance || 0), 0), it = ms.reduce((s, x) => s + (x.interacoes || 0), 0);
      return { rotulo, posts: ms.length, alcance_medio: med('alcance'), interacoes_medias: med('interacoes'), salvos_medios: med('salvos'),
        compartilhamentos_medios: med('compartilhamentos'), engajamento: al ? Math.round(it / al * 10000) / 100 : null };
    });
  };
  const local = m => new Date(new Date(m.publicado_em).getTime() - 3 * 3600e3);
  return r({ status: 'ok', desde, posts: base.length,
    por_pilar: grupo(m => m.pilar || 'sem_pilar'), por_formato: grupo(m => m.formato || (m.produto + '_' + m.tipo).toLowerCase()),
    por_dia: grupo(m => String(((local(m).getUTCDay() + 6) % 7) + 1)), por_hora: grupo(m => String(local(m).getUTCHours()).padStart(2, '0')),
    melhores: [...base].sort((a, b) => b.interacoes - a.interacoes).slice(0, 6),
    seguidores: D.studio_ig_conta_dia.map(d => ({ dia: d.dia, seguidores: d.seguidores, novos: d.seguidores_novos })),
    publico: Object.fromEntries(D.studio_ig_publico.map(x => [x.recorte, x.dados])) });
};
RPCS_EXTRA.studio_ig_vincular = ({ p_media, p_publicacao }) => {
  if (!conta().pode.gestor) return r({ status: 'sem_permissao' });
  const m = D.studio_ig_midias.find(x => x.media_id === p_media); if (!m) return r({ status: 'nao_encontrado' });
  m.publicacao_id = p_publicacao; m.vinculo = p_publicacao ? 'manual' : null;
  const p = pubDe(p_publicacao); if (p){ p.ig_media_id = p_media; p.link ||= m.link; }
  return r({ status: 'ok' });
};

/* a Edge Function studio-instagram */
const QUEM = { estado: c => c.pode.acessar, conectar: c => c.papel === 'admin', desconectar: c => c.papel === 'admin',
  testar: c => c.pode.aprovar, sincronizar: c => c.pode.aprovar, renovar: c => c.papel === 'admin', publicar: c => c.pode.aprovar };
const erroHttp = (status, corpo) => ({ data: null, error: { message: 'Edge Function returned a non-2xx status code', context: new Response(JSON.stringify(corpo), { status }) } });
FUNCOES['studio-instagram'] = (corpo) => {
  const c = conta();
  if (!QUEM[corpo.acao]) return erroHttp(400, { status: 'acao_desconhecida' });
  if (!QUEM[corpo.acao](c)) return erroHttp(403, { status: 'sem_permissao' });
  if (T().igFalha) return r({ status: 'erro', detalhe: T().igFalha });
  const i = D.studio_integracoes[0];
  switch (corpo.acao){
    case 'estado': return r({ status: 'ok', integracao: i || null, execucoes: i ? [{ acao: 'sincronizar', origem: 'relogio', inicio: dia(0, 9), status: 'ok', detalhe: { escopo: 'diario', posts: 8 } }] : [] });
    case 'conectar':
      if (String(corpo.token || '').length < 20) return r({ status: 'invalido', campo: 'token' });
      if (corpo.token.startsWith('ruim')) return r({ status: 'token_invalido', detalhe: 'Invalid OAuth access token' });
      D.studio_integracoes = [{ rede: 'instagram', caminho: corpo.caminho || 'instagram_login', conta_id: corpo.conta_id || '1784', usuario: 'neurodynamics.dev',
        nome: 'NeuroDynamics', seguidores: 1240, conectado_em: agora(), conectado_por: 'Ana Figueiredo', token_expira_em: corpo.caminho === 'facebook_login' ? null : dia(60) }];
      return r({ status: 'ok', usuario: 'neurodynamics.dev', seguidores: 1240 });
    case 'desconectar': D.studio_integracoes = []; return r({ status: 'ok' });
    case 'testar': return i ? r({ status: 'ok', usuario: i.usuario, seguidores: i.seguidores, cota: { usadas: 2, total: 50 } }) : r({ status: 'nao_conectada' });
    case 'sincronizar': return i ? r({ status: 'ok', dias: corpo.escopo === 'tudo' ? 30 : 2, periodos: 3, posts: 8, metricas: 5, publico: 0 }) : r({ status: 'nao_conectada' });
    case 'renovar': return r({ status: 'ok', token_expira_em: dia(60) });
    case 'publicar': return PUBLICAR(corpo);
  }
};
let PUBLICAR = () => r({ status: 'indisponivel' });
export const definirPublicar = f => { PUBLICAR = f; };
void anota;

/* ================= 1.2.0: a publicação automática ================= */
RPCS_EXTRA.studio_publicacao_auto = ({ p_id, p_publicar_auto, p_video, p_tirar_video }) => {
  if (!conta().pode.acessar) return r({ status: 'sem_permissao' });
  const p = pubDe(p_id); if (!p) return r({ status: 'nao_encontrada' });
  if (p_video && !String(p_video.caminho || '').startsWith(p_id + '/')) return r({ status: 'invalido', campo: 'video' });
  if (p_publicar_auto != null) p.publicar_auto = p_publicar_auto;
  if (p_tirar_video) p.video = null;
  if (p_video){ p.video = p_video; p.versao++; if (p.status === 'pronta'){ p.status = 'aprovacao'; p.publicacao_estado = null; } }
  if (p.status === 'pronta') p.publicacao_estado = p.publicar_auto !== false && (p.redes || []).includes('instagram') ? (p.publicacao_estado || 'agendada') : null;
  return r({ status: 'ok', publicar_auto: p.publicar_auto, publicacao_estado: p.publicacao_estado, versao: p.versao });
};
RPCS_EXTRA.studio_pub_tentar_de_novo = ({ p_id }) => {
  if (!conta().pode.aprovar) return r({ status: 'sem_permissao' });
  const p = pubDe(p_id); if (!p) return r({ status: 'nao_encontrada' });
  if (p.status !== 'pronta') return r({ status: 'nao_pronta' });
  Object.assign(p, { publicacao_estado: 'agendada', publicacao_tentativas: 0, publicacao_erro: null, publicar_auto: true });
  return r({ status: 'ok' });
};
definirPublicar(corpo => {
  const p = pubDe(corpo.publicacao_id);
  if (!p || p.status !== 'pronta') return r({ status: 'nada', publicacoes: [] });
  if (D.studio_config[0].publicacao_ensaio) return r({ status: 'ensaio', publicacoes: [{ codigo: p.codigo, resultado: 'ensaio' }] });
  Object.assign(p, { status: 'publicada', publicacao_estado: 'publicada', link: 'https://www.instagram.com/p/NOVO/', publicado_em: agora(), ig_media_id: '17901' });
  return r({ status: 'publicada', publicacoes: [{ codigo: p.codigo, resultado: 'publicada' }] });
});
