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
/* a hora em que cada um saiu, em Brasília; o story, há pouco */
const SAIU = [null, [11, 0], [18, 30], [19, 0], [12, 15], [20, 0], [18, 0], [9, 30]];
const saiu = (d, k) => { if (!SAIU[k]) return new Date(Date.now() - d * 86400e3 - 3 * 3600e3).toISOString();
  const x = new Date(Date.now() - 3 * 3600e3); return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate() - d, SAIU[k][0] + 3, SAIU[k][1])).toISOString(); };
const CORES = ['#00594F', '#0B4F48', '#3E1F5C', '#00352F', '#4A2B0F', '#0F3B52', '#1F4D2E', '#5C1F3A'];
D.studio_ig_midias = POSTS.map(([id, produto, tipo, d, legenda, pub], k) => ({ media_id: id, produto, tipo, link: 'https://www.instagram.com/p/' + id.toUpperCase() + '/',
  legenda, publicado_em: saiu(d, k), miniatura: thumb(CORES[k], id.toUpperCase()), publicacao_id: pub,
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

/* ================= 1.3.0: o banco de imagens maior =================
   Os itens novos (vídeo, ilustração, ícone, áudio, as da equipe) só
   entram com window.__teste.banco13: os testes de antes (soma/fotos.mjs)
   sorteiam fotos do banco e contam a fila, e continuam como eram. */
const SVG = (cor, w = 1080, h = 1350) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${cor}"/></svg>`);
const novo = (id, x) => ({ id, banco: 'link', banco_id: id, pagina: null, imagem: null, midia: null, arquivo: null, descricao: id, tema: null, tags: [], autor: null,
  licenca: null, busca: null, origem: 'busca', status: 'aprovada', manual: true, votos_sim: 0, votos_nao: 0, votos_talvez: 0, enquadramento: null, paleta: null,
  decidida_em: '2026-11-20T10:00:00Z', criado_em: '2026-11-20T09:00:00Z', tipo: 'foto', largura: null, altura: null, duracao: null, cor: null, orientacao: null,
  publica: false, consentimento: null, ...x });
if (T().banco13){
  D.fotos.push(
    novo('bv1', { banco: 'pixabay', banco_id: 'v123', tipo: 'video', descricao: 'Ondas de EEG num monitor', tema: 'hospital', tags: ['EEG', 'monitor'], autor: 'Ana Lab',
      licenca: 'Licença de conteúdo do Pixabay', imagem: SVG('#0F3B52', 1920, 1080), midia: 'https://cdn.pixabay.com/video/2026/01/01/123-medium.mp4',
      largura: 1920, altura: 1080, duracao: 14.2, orientacao: 'paisagem', pagina: 'https://pixabay.com/videos/id-123/' }),
    novo('bi1', { banco: 'pixabay', banco_id: '456', tipo: 'ilustracao', descricao: 'Cérebro em 3D', tema: 'laboratorio', tags: ['cérebro', '3D'], autor: 'Studio3D',
      imagem: SVG('#3E1F5C'), largura: 1080, altura: 1350, orientacao: 'retrato', paleta: 'iris' }),
    novo('bc1', { banco: 'iconify', banco_id: 'tabler:brain', tipo: 'icone', descricao: 'brain', licenca: 'MIT (Tabler Icons)', imagem: SVG('#ffffff', 24, 24) }),
    novo('ba1', { banco: 'link', banco_id: 'https://exemplo.org/trilha.mp3', tipo: 'audio', descricao: 'Trilha calma, piano', licenca: 'CC BY 4.0', autor: 'Lia Sons',
      midia: 'https://exemplo.org/trilha.mp3', duracao: 92 }),
    novo('be1', { banco: 'propria', banco_id: 'equipe/k1/01-labbio.jpg', arquivo: 'equipe/k1/01-labbio.jpg', origem: 'equipe', descricao: 'A bancada do LABBIO',
      tema: 'laboratorio', tags: ['LABBIO'], autor: 'Bruno Tavares', licenca: 'Própria (NeuroDynamics)', consentimento: 'autorizado', largura: 4000, altura: 3000, orientacao: 'paisagem', cor: '#22443A' }),
    novo('be2', { banco: 'propria', banco_id: 'equipe/k1/02-demo.jpg', arquivo: 'equipe/k1/02-demo.jpg', origem: 'equipe', descricao: 'O Demo Day',
      autor: 'Bruno Tavares', licenca: 'Própria (NeuroDynamics)', consentimento: 'nao_sei', largura: 3000, altura: 4000, orientacao: 'retrato' }),
    novo('bf1', { banco: 'propria', banco_id: 'equipe/k2/01-novo.jpg', arquivo: 'equipe/k2/01-novo.jpg', origem: 'equipe', status: 'fila', decidida_em: null, manual: false,
      descricao: 'Recém-enviada', consentimento: 'sem_pessoas', largura: 1080, altura: 1080 }));
  /* as fotos de antes ganham a orientação da 1.3.0 */
  D.fotos.forEach(f => { if (f.largura && f.altura && !f.orientacao) f.orientacao = f.largura / f.altura > 1.05 ? 'paisagem' : f.largura / f.altura < 0.95 ? 'retrato' : 'quadrado'; });
  /* a POST-5 usou a foto 0lrJo37r6Nk há 3 dias, pela peça */
  const usada = D.fotos.find(f => f.banco_id === '0lrJo37r6Nk');
  const p5 = D.studio_publicacoes.find(p => p.id === 'p5');
  if (usada && p5){ p5.peca = { ...(p5.peca || {}), fotos: { r1: { origem: 'galeria', url: usada.imagem, foto_id: usada.id } } }; p5.publicado_em = dia(-3); }
}
D.foto_colecoes = T().banco13 ? [{ id: 'col1', nome: 'Cybathlon 2026', descricao: 'Zurique, a equipe e a bicicleta.', criado_por: 11, ordem: 100 }] : [];
D.foto_colecao_itens = T().banco13 ? [{ colecao_id: 'col1', foto_id: 'bv1' }, { colecao_id: 'col1', foto_id: 'be1' }] : [];
D.foto_favoritas = [];

const gestor = () => conta().pode.gestor;
RPCS_EXTRA.fotos_enviar = ({ p_itens }) => {
  if (!conta().pode.acessar) return r({ status: 'sem_permissao' });
  if (!Array.isArray(p_itens) || !p_itens.length || p_itens.length > 50) return r({ status: 'invalido', campo: 'itens' });
  for (const [i, e] of p_itens.entries()){
    const tipo = e.tipo || 'foto';
    if (!['foto', 'video', 'ilustracao', 'audio', 'marca'].includes(tipo)) return r({ status: 'invalido', campo: 'tipo', item: i + 1 });
    if (!/^equipe\/[0-9a-z-]+\/[^/]+$/.test(e.arquivo || '')) return r({ status: 'invalido', campo: 'arquivo', item: i + 1 });
    if (['foto', 'video'].includes(tipo) && !['sem_pessoas', 'autorizado', 'nao_sei'].includes(e.consentimento)) return r({ status: 'invalido', campo: 'consentimento', item: i + 1 });
  }
  let n = 0;
  for (const e of p_itens){
    if (D.fotos.some(f => f.banco === 'propria' && f.banco_id === e.arquivo)) continue;
    D.fotos.push(novo('env' + (++n) + Date.now().toString(36), { banco: 'propria', banco_id: e.arquivo, arquivo: e.arquivo, origem: 'equipe', status: 'fila', manual: false,
      decidida_em: null, descricao: e.descricao || 'Da equipe', tema: e.tema || null, tags: e.tags || [], autor: e.autor || 'Ana Figueiredo', licenca: 'Própria (NeuroDynamics)',
      tipo: e.tipo || 'foto', largura: e.largura ?? null, altura: e.altura ?? null, duracao: e.duracao ?? null, cor: e.cor ?? null, consentimento: e.consentimento || null }));
  }
  return r({ status: 'ok', novas: n });
};
RPCS_EXTRA.foto_publicar_fora = ({ p_foto, p_imagem }) => {
  if (!gestor()) return r({ status: 'sem_permissao' });
  const f = D.fotos.find(x => x.id === p_foto); if (!f) return r({ status: 'nao_encontrada' });
  if (f.banco !== 'propria') return r({ status: 'invalido', campo: 'banco' });
  if (p_imagem == null){ f.publica = false; f.imagem = null; return r({ status: 'ok', publica: false }); }
  if (f.status !== 'aprovada') return r({ status: 'nao_aprovada' });
  if ((f.consentimento || 'nao_sei') === 'nao_sei') return r({ status: 'sem_consentimento' });
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/banco-publico\//.test(p_imagem)) return r({ status: 'invalido', campo: 'imagem' });
  f.publica = true; f.imagem = p_imagem; return r({ status: 'ok', publica: true });
};
RPCS_EXTRA.foto_consentimento_definir = ({ p_foto, p_consentimento }) => {
  if (!gestor()) return r({ status: 'sem_permissao' });
  if (!['sem_pessoas', 'autorizado', 'nao_sei'].includes(p_consentimento)) return r({ status: 'invalido', campo: 'consentimento' });
  const f = D.fotos.find(x => x.id === p_foto && x.banco === 'propria'); if (!f) return r({ status: 'nao_encontrada' });
  f.consentimento = p_consentimento; if (p_consentimento === 'nao_sei'){ f.publica = false; f.imagem = null; }
  return r({ status: 'ok', consentimento: p_consentimento, publica: f.publica });
};
RPCS_EXTRA.fotos_usos = () => {
  if (!conta().pode.acessar) return r({ status: 'sem_permissao' });
  const usos = {};
  for (const p of D.studio_publicacoes) if (p.status !== 'arquivada') for (const x of Object.values(p.peca?.fotos || {})){
    const f = D.fotos.find(y => y.id === x.foto_id || (y.imagem && x.url && String(x.url).split('?')[0] === String(y.imagem).split('?')[0]));
    if (f) (usos[f.id] ||= []).push({ codigo: p.codigo, titulo: p.titulo, status: p.status, data: p.publicado_em || p.data_publicacao || null });
  }
  return r({ status: 'ok', usos });
};

/* ================= 1.4.0: as versões e os comentários no ponto =================
   Com window.__teste.revisao14: a POST-2 tem a versão 1 guardada e a
   POST-3 (em aprovação) tem dois comentários na arte. */
D.studio_versoes ||= [];
D.studio_comentarios = [];
if (T().revisao14){
  D.studio_versoes.push({ publicacao_id: 'p2', versao: 1, imagens: [{ caminho: 'p2/arte-0-01.jpg', largura: 1440, altura: 1800, tipo: 'image/jpeg' }],
    peca: null, legenda: 'Parabéns, Carla!', video: null, guardada_em: dia(-2) });
  D.studio_comentarios.push(
    { id: 'c1', publicacao_id: 'p3', versao: D.studio_publicacoes.find(p => p.id === 'p3').versao, lamina: 0, x: 0.3, y: 0.4, texto: 'Trocar órtese por exoesqueleto',
      registro: 6, nome: 'Carla Mendonça', criado_em: dia(-1), resolvido_em: null, resolvido_por: null, devolvido_em: null },
    { id: 'c2', publicacao_id: 'p3', versao: D.studio_publicacoes.find(p => p.id === 'p3').versao, lamina: 0, x: null, y: null, texto: 'Falta o crédito da foto',
      registro: 4, nome: 'Ana Figueiredo', criado_em: dia(-1), resolvido_em: null, resolvido_por: null, devolvido_em: null });
}
RPCS_EXTRA.studio_versao_restaurar = ({ p_id, p_versao }) => {
  if (!conta().pode.acessar) return r({ status: 'sem_permissao' });
  const p = pubDe(p_id); if (!p) return r({ status: 'nao_encontrada' });
  if (['publicada', 'arquivada'].includes(p.status)) return r({ status: 'publicada' });
  const v = D.studio_versoes.find(x => x.publicacao_id === p_id && x.versao === p_versao); if (!v) return r({ status: 'invalido', campo: 'versao' });
  D.studio_versoes.push({ publicacao_id: p.id, versao: p.versao, imagens: p.imagens, peca: p.peca, legenda: p.legenda, video: p.video || null, guardada_em: agora() });
  Object.assign(p, { imagens: v.imagens, peca: v.peca, legenda: v.legenda, video: v.video }); p.versao++;
  if (p.status === 'pronta'){ p.status = 'aprovacao'; p.publicacao_estado = null; }
  return r({ status: 'ok', versao: p.versao, situacao: p.status });
};
RPCS_EXTRA.studio_comentar = ({ p }) => {
  if (!conta().pode.acessar) return r({ status: 'sem_permissao' });
  const pub = pubDe(p?.publicacao_id); if (!pub) return r({ status: 'nao_encontrada' });
  if (!String(p.texto || '').trim()) return r({ status: 'invalido', campo: 'texto' });
  const lam = Number(p.lamina || 0); if (lam < 0 || lam >= Math.max(1, (pub.imagens || []).length)) return r({ status: 'invalido', campo: 'lamina' });
  if ((p.x == null) !== (p.y == null) || (p.x != null && (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1))) return r({ status: 'invalido', campo: 'ponto' });
  const c = { id: 'cn' + Math.random().toString(36).slice(2, 7), publicacao_id: pub.id, versao: pub.versao, lamina: lam, x: p.x ?? null, y: p.y ?? null,
    texto: String(p.texto).trim(), registro: conta().registro, nome: conta().registro === 4 ? 'Ana Figueiredo' : 'Bruno Tavares', criado_em: agora(),
    resolvido_em: null, resolvido_por: null, devolvido_em: null };
  D.studio_comentarios.push(c);
  return r({ status: 'ok', id: c.id, versao: c.versao });
};
RPCS_EXTRA.studio_comentario_resolver = ({ p_id, p_resolvido = true }) => {
  if (!conta().pode.acessar) return r({ status: 'sem_permissao' });
  const c = D.studio_comentarios.find(x => x.id === p_id); if (!c) return r({ status: 'nao_encontrado' });
  c.resolvido_em = p_resolvido ? agora() : null; c.resolvido_por = p_resolvido ? 'Ana Figueiredo' : null;
  return r({ status: 'ok', resolvido: p_resolvido });
};
RPCS_EXTRA.studio_comentario_apagar = ({ p_id }) => {
  const c = D.studio_comentarios.find(x => x.id === p_id); if (!c) return r({ status: 'nao_encontrado' });
  if (!(conta().pode.gestor || c.registro === conta().registro)) return r({ status: 'sem_permissao' });
  D.studio_comentarios = D.studio_comentarios.filter(x => x.id !== p_id);
  return r({ status: 'ok' });
};
RPCS_EXTRA.studio_comentarios_devolver = ({ p_ids }) => {
  if (!conta().pode.aprovar) return r({ status: 'sem_permissao' });
  let n = 0; for (const c of D.studio_comentarios) if ((p_ids || []).includes(c.id) && !c.resolvido_em){ c.devolvido_em = agora(); n++; }
  return r({ status: 'ok', marcados: n });
};

/* ================= 1.5.0: editar fora (o Figma) =================
   As ações do Figma entram na mesma Edge Function: o stub embrulha a de
   antes. Com window.__teste.figma: o Figma já conectado. */
Object.assign(D.studio_config[0], { figma_usuario: T().figma ? 'neurodynamics' : null, figma_conectado_em: T().figma ? dia(-3) : null, figma_conectado_por: T().figma ? 'Ana Figueiredo' : null });
Object.assign(QUEM, { figma_estado: c => c.pode.acessar, figma_conectar: c => c.papel === 'admin', figma_desconectar: c => c.papel === 'admin', figma_puxar: c => c.pode.acessar });
const igAntes = FUNCOES['studio-instagram'];
FUNCOES['studio-instagram'] = (corpo) => {
  if (!String(corpo.acao || '').startsWith('figma_')) return igAntes(corpo);
  const c = conta(), cfg = D.studio_config[0];
  if (!QUEM[corpo.acao](c)) return erroHttp(403, { status: 'sem_permissao' });
  switch (corpo.acao){
    case 'figma_estado': return r({ status: 'ok', conectado: !!cfg.figma_usuario, usuario: cfg.figma_usuario, conectado_em: cfg.figma_conectado_em, conectado_por: cfg.figma_conectado_por });
    case 'figma_conectar':
      if (String(corpo.token || '').startsWith('ruim')) return r({ status: 'token_invalido', detalhe: 'O Figma recusou o token.' });
      Object.assign(cfg, { figma_usuario: 'neurodynamics', figma_conectado_em: agora(), figma_conectado_por: 'Ana Figueiredo' }); return r({ status: 'ok', usuario: 'neurodynamics' });
    case 'figma_desconectar': Object.assign(cfg, { figma_usuario: null, figma_conectado_em: null, figma_conectado_por: null }); return r({ status: 'ok' });
    case 'figma_puxar': {
      const p = pubDe(corpo.publicacao_id); if (!p) return r({ status: 'nao_encontrada' });
      if (!cfg.figma_usuario) return r({ status: 'sem_figma' });
      if (!p.figma) return r({ status: 'sem_link' });
      const m = Date.now().toString(36);
      const imagens = [1, 2].map(k => ({ caminho: `${p.id}/figma-${m}-0${k}.png`, publicar: `${p.id}/figma-${m}-0${k}.pub.jpg`, largura: 1436, altura: 1796, tipo: 'image/png' }));
      D.studio_versoes.push({ publicacao_id: p.id, versao: p.versao, imagens: p.imagens, peca: p.peca, legenda: p.legenda, video: p.video || null, guardada_em: agora() });
      p.imagens = imagens; p.peca = null; p.versao++; if (p.status === 'pronta'){ p.status = 'aprovacao'; p.publicacao_estado = null; }
      return r({ status: 'ok', versao: p.versao, situacao: p.status, imagens });
    }
  }
};
RPCS_EXTRA.studio_figma_vincular = ({ p_id, p_link }) => {
  if (!conta().pode.acessar) return r({ status: 'sem_permissao' });
  const v = String(p_link || '').trim() || null;
  if (v && !/^https:\/\/(www\.)?figma\.com\/(design|file|proto|board)\/[A-Za-z0-9]{10,}(\/[^?#\s]*)?\?([^#\s]*&)?node-id=\d+(-|:|%3A)\d+/.test(v)) return r({ status: 'invalido', campo: 'link' });
  const p = pubDe(p_id); if (!p) return r({ status: 'nao_encontrada' });
  p.figma = v; return r({ status: 'ok', figma: v });
};

/* ================= 1.6.0: o kit de vídeo ================= */
RPCS_EXTRA.studio_kit_salvar = ({ p_id, p_kit }) => {
  if (!conta().pode.acessar) return r({ status: 'sem_permissao' });
  const p = pubDe(p_id); if (!p) return r({ status: 'nao_encontrada' });
  if (p_kit && !['9x16', '16x9'].includes(p_kit.orientacao || '9x16')) return r({ status: 'invalido', campo: 'orientacao' });
  if (p_kit && (p_kit.banco || []).some(id => !D.fotos.some(f => f.id === id && f.status === 'aprovada'))) return r({ status: 'invalido', campo: 'banco' });
  p.kit = p_kit ? { roteiro: p_kit.roteiro || '', pessoas: p_kit.pessoas || '', banco: p_kit.banco || [], orientacao: p_kit.orientacao || '9x16', tema: p_kit.tema || null } : null;
  return r({ status: 'ok' });
};
