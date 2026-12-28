/* As funções da 1.9.0 no Supabase falso (db/studio-1.9.0_interacoes.sql):
   o mês, a semana hora a hora e as primeiras 12 horas. Aqui não há
   leituras: cada post tem um total, repartido pelas horas desde que saiu
   (muito no começo, pouco depois) e pela hora do dia (mais à noite).

   O que o teste escolhe (window.__teste):
     semInteracoes: true   a migração 1.9.0 ainda não foi aplicada
     postRecente: true     mais um post, que saiu há 4 horas
     semLeituras: true     a conta conectada, sem leitura nenhuma */
import { DADOS as D, RPCS_EXTRA, conta, resposta as r, teste as T } from './stub-supabase.js';

const H = 3600e3, DIA = 24 * H, agora = Date.now(), nDia = t => Math.floor((t - 3 * H) / DIA), diaDe = n => new Date(n * DIA).toISOString().slice(0, 10), diaBR = t => diaDe(nDia(t)), horaBR = t => Math.floor((t - 3 * H) / H) % 24, semBR = t => (nDia(t) + 3) % 7 + 1;
const inicioBR = dia => Date.parse(dia + 'T03:00:00Z'), maisDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
const TIPOS = ['curtidas', 'comentarios', 'compartilhamentos', 'salvos'];
const ATIVIDADE = [.3, .16, .08, .05, .05, .1, .35, .62, .7, .72, .8, .95, 1.3, 1.15, .85, .8, .9, 1.1, 1.45, 1.75, 1.8, 1.5, 1, .6];
const DO_DIA = [0, 1, 1.12, 1.18, 1.05, .85, .7, .82];
const TITULOS = ['A bancada nova do LABBIO', 'O que é eletromiografia', 'Quem projeta a órtese', 'Três perguntas sobre EEG', 'Seletivo aberto', 'Da impressora 3D ao teste', 'Cybathlon: como foi', 'O sinal por trás do movimento',
  'Aniversário do grupo', 'Como nasce um protótipo', 'Visita ao Hospital das Clínicas', 'Glossário: plasticidade'];

if (T().postRecente) D.studio_ig_midias.unshift({ ...D.studio_ig_midias.find(m => m.media_id === 'm7'), media_id: 'm10', legenda: 'Seletivo 2027: as inscrições abriram', publicado_em: new Date(agora - 4 * H - 12 * 60e3).toISOString(),
  link: 'https://www.instagram.com/p/M10/' });
if (T().postRecente) D.studio_ig_midia_metricas.push({ media_id: 'm10', coletado_em: new Date(agora - 12 * 60e3).toISOString(), alcance: 640, interacoes: 190, salvos: 31, compartilhamentos: 14, visualizacoes: 1180 });

/* de 35 a 330 dias atrás, um a cada 3 ou 4 dias, em horas variadas */
const HORAS = [[12, 10], [18, 30], [19, 0], [20, 15], [11, 0], [17, 40], [21, 5], [9, 30]];
const antigos = Array.from({ length: 84 }, (_, k) => { const [h, m] = HORAS[(k * 5) % 8], dia = maisDias(diaBR(agora), -(34 + Math.round(k * 3.5)));
  return { media_id: 'a' + k, produto: k % 5 === 2 ? 'REELS' : 'FEED', tipo: k % 5 === 2 ? 'VIDEO' : k % 3 ? 'IMAGE' : 'CAROUSEL_ALBUM', legenda: TITULOS[k % 12], link: 'https://www.instagram.com/p/A' + k + '/',
    publicado_em: new Date(inicioBR(dia) + h * H + m * 60e3).toISOString(), miniatura: D.studio_ig_midias[(k * 3) % 8 + (T().postRecente ? 1 : 0)].miniatura, publicacao_id: null,
    totais: { interacoes: Math.round((60 + (k * 47) % 120) * (1 - k / 170)), salvos: (k * 7) % 26, compartilhamentos: (k * 5) % 17 } }; });

/* cada post com o seu total por tipo e a parte de cada hora desde que saiu, até 30 dias */
const posts = [...D.studio_ig_midias, ...antigos].map(m => {
  const x = m.totais || D.studio_ig_midia_metricas.find(y => y.media_id === m.media_id) || {}, com = m.produto === 'STORY' ? 0 : Math.round((x.interacoes || 0) * .07);
  const total = { curtidas: m.produto === 'STORY' ? 0 : Math.max(0, (x.interacoes || 0) - (x.salvos || 0) - (x.compartilhamentos || 0) - com), comentarios: com, compartilhamentos: x.compartilhamentos || 0, salvos: x.salvos || 0 };
  const t0 = Date.parse(m.publicado_em), idade = Math.floor((agora - t0) / H), n = Math.min(m.produto === 'STORY' ? 24 : 720, Math.max(1, m.media_id === 'm10' ? idade : 720));
  const partes = () => { const w = Array.from({ length: n }, (_, k) => (Math.exp(-k / 7) + .012 * Math.exp(-k / 160)) * ATIVIDADE[horaBR(t0 + k * H)] * DO_DIA[semBR(t0 + k * H)]), soma = w.reduce((a, b) => a + b, 0); return w.map(v => v / soma); };
  let w; return { m, t0, idade, n, total, get w(){ return w ||= partes(); } };
});
const curto = m => { const p = D.studio_publicacoes.find(x => x.id === m.publicacao_id);
  return { media_id: m.media_id, publicado_em: m.publicado_em, produto: m.produto, tipo: m.tipo, link: m.link, miniatura: m.miniatura, titulo: p?.titulo || m.legenda, codigo: p?.codigo || null, pilar: p?.pilar || null, formato: p?.formato || null }; };
const PESOS = { curtidas: 1, comentarios: 2, salvos: 3, compartilhamentos: 4 }, pesos = () => D.studio_config[0].pesos_interacoes || PESOS;
const vale = f => a => T().semInteracoes ? { data: null, error: { message: 'Could not find the function in the schema cache', code: 'PGRST202' } } : conta().pode.acessar ? f(a) : r({ status: 'sem_permissao' });
const tem = () => D.studio_integracoes.length && !T().semLeituras;
/* soma o que foi ganho de a até b, por chave(t, k, post). A mesma hora do
   relógio soma nos dois lados do ponteiro: o post das 18h30 também conta
   para as 19h. Só anda pelas horas do intervalo, para o banco falso não
   pesar na medida de carga da tela */
const por = (a, b, chave) => { const g = new Map(); if (!tem()) return g;
  const mais = (t, k, p, v) => { if (t < a || t >= b || t >= agora) return; const q = chave(t, k, p); if (q == null) return; let x = g.get(q); if (!x) g.set(q, x = Object.fromEntries(TIPOS.map(c => [c, 0]))); for (const c of TIPOS) x[c] += p.total[c] * v; };
  for (const p of posts){ const de = Math.max(0, Math.floor((a - p.t0) / H) - 1), ate = Math.min(p.n, Math.ceil((b - p.t0) / H) + 1); if (de >= ate) continue;
    const f = (p.t0 % H) / H; for (let k = de; k < ate; k++){ const t = p.t0 + k * H; if (t >= agora) break; if (!f) mais(t, k, p, p.w[k]); else { mais(t, k, p, p.w[k] * (1 - f)); mais(t - t % H + H, k, p, p.w[k] * f); } } }
  return g; };
const DESDE = maisDias(diaBR(agora), -330);

const inteiro = (n, c) => ({ dia: diaDe(n), ...Object.fromEntries(TIPOS.map(k => [k, Math.round(c[k])])), fonte: n === nDia(agora) ? 'posts' : 'conta' });
const dias = (de, ate) => [...por(inicioBR(de), inicioBR(maisDias(ate, 1)), nDia)].sort((a, b) => a[0] - b[0]).map(([n, c]) => inteiro(n, c));

RPCS_EXTRA.studio_ig_mes = vale(({ p_mes }) => {
  const hoje = diaBR(agora), mes = (p_mes || hoje).slice(0, 7);
  const doMes = q => dias(q + '-01', maisDias(maisDias(q + '-28', 4).slice(0, 7) + '-01', -1)), lidos = doMes(mes), ultimo = lidos.at(-1)?.dia, antes = maisDias(mes + '-01', -1).slice(0, 7), ate = ultimo && antes + '-' + [ultimo.slice(8), maisDias(mes + '-01', -1).slice(8)].sort()[0];
  const ant = ultimo && DESDE <= antes + '-01' ? doMes(antes).filter(d => d.dia <= ate) : null;
  return r({ status: 'ok', mes: mes + '-01', desde: tem() ? DESDE : null, hoje, pesos: pesos(), dias: lidos, anterior: ant ? { ate, ...Object.fromEntries(TIPOS.map(k => [k, ant.reduce((s, d) => s + d[k], 0)])) } : null,
    posts: D.studio_integracoes.length ? posts.filter(p => diaBR(p.t0).startsWith(mes)).sort((a, b) => a.t0 - b.t0).map(p => curto(p.m)) : [] });
});
RPCS_EXTRA.studio_ig_semana = vale(({ p_inicio, p_semanas }) => {
  const base = p_inicio || diaBR(agora), ini = maisDias(base, 1 - semBR(inicioBR(base) + 12 * H)), n = Math.max(1, Math.min(26, p_semanas || 1)), a = inicioBR(maisDias(ini, -7 * (n - 1))), b = inicioBR(maisDias(ini, 7));
  const g = por(a, b, (t, k) => k < 48 ? semBR(t) + '-' + horaBR(t) : null), fora = por(a, b, (t, k) => k >= 48 ? 0 : null).get(0);
  return r({ status: 'ok', inicio: ini, semanas: n, desde: tem() ? DESDE : null, pesos: pesos(),
    horas: [...g].map(([k, c]) => ({ dia: +k.split('-')[0], hora: +k.split('-')[1], ...Object.fromEntries(TIPOS.map(t => [t, Math.round(c[t] / n * 10) / 10])) })),
    sem_hora: Object.fromEntries(TIPOS.map(t => [t, Math.round((fora?.[t] || 0) / n)])),
    posts: posts.filter(p => p.t0 >= a && p.t0 < b).sort((x, y) => x.t0 - y.t0).map(p => curto(p.m)),
    programados: D.studio_publicacoes.filter(p => ['producao', 'aprovacao', 'pronta'].includes(p.status) && p.redes.includes('instagram') && p.data_publicacao && Date.parse(p.data_publicacao) >= (n > 1 ? agora : Math.max(a, agora)) && Date.parse(p.data_publicacao) < (n > 1 ? agora + 7 * 86400e3 : b))
      .map(p => ({ codigo: p.codigo, titulo: p.titulo, status: p.status, formato: p.formato, data_publicacao: p.data_publicacao })) });
});
RPCS_EXTRA.studio_ig_arrancada = vale(({ p_dias }) => {
  const dias = p_dias || 90, l = posts.filter(p => p.m.produto !== 'STORY' && agora - p.t0 < dias * 86400e3), acumula = (p, h) => { let s = 0; for (let k = 0; k < Math.min(h, p.n); k++) if (p.t0 + k * H < agora) s += p.w[k]; return s * p.total.curtidas; };
  return r({ status: 'ok', dias, sem_leitura: tem() ? 1 : l.length, posts: !tem() ? [] : l.sort((a, b) => b.t0 - a.t0).map(p => { const completo = p.idade >= 12, h = completo ? 12 : p.idade;
    return { ...curto(p.m), completo, curva: Array.from({ length: 13 }, (_, i) => i <= h ? Math.round(acumula(p, i) * 10) / 10 : null), em_48h: p.idade >= 48 ? Math.round(acumula(p, 48) * 10) / 10 : null,
      curtidas: Math.round(acumula(p, h)), minutos: h * 60, por_minuto: Math.round(acumula(p, h) / (h * 60) * 1e4) / 1e4 }; }) });
});
RPCS_EXTRA.studio_ig_pesos_salvar = vale(({ p_pesos }) => {
  if (!conta().pode.gestor) return r({ status: 'sem_permissao' });
  const ruim = Object.keys(PESOS).find(k => typeof p_pesos?.[k] !== 'number' || p_pesos[k] < 0 || p_pesos[k] > 10); if (ruim) return r({ status: 'invalido', campo: ruim });
  if (!Object.keys(PESOS).some(k => p_pesos[k])) return r({ status: 'invalido', campo: 'pesos' });
  D.studio_config[0].pesos_interacoes = Object.fromEntries(Object.keys(PESOS).map(k => [k, p_pesos[k]])); return r({ status: 'ok', pesos: pesos() });
});
/* a agenda da equipe em dois dias: o mais forte do mês e o Natal */
const AGENDA = { [maisDias(diaBR(agora), -4)]: [{ titulo: 'Confraternização do grupo', tipo: 'evento', hora: '19:00' }], [diaBR(agora).slice(0, 4) + '-12-25']: [{ titulo: 'Natal', tipo: 'feriado', hora: null }] };
RPCS_EXTRA.studio_ig_dia = vale(({ p_dia }) => {
  const a = inicioBR(p_dia), b = inicioBR(maisDias(p_dia, 1));
  const naConta = d => { const x = D.studio_ig_conta_dia.find(y => y.dia === d); return x ? { ...x, visitas_perfil: 20 + (x.alcance % 23) } : null; }, contas = Array.from({ length: 28 }, (_, k) => naConta(maisDias(p_dia, k - 28))).filter(Boolean);
  const metricas = m => D.studio_ig_midia_metricas.find(y => y.media_id === m.media_id) || { alcance: (m.totais?.interacoes || 0) * 9, interacoes: m.totais?.interacoes };
  const ult = posts.filter(p => p.t0 < a).sort((x, y) => y.t0 - x.t0)[0];
  return r({ status: 'ok', dia: p_dia, total: dias(p_dia, p_dia)[0] || null, antes: dias(maisDias(p_dia, -28), maisDias(p_dia, -1)),
    horas: [...por(a, b, (t, k) => k < 48 ? horaBR(t) : null)].map(([hora, c]) => ({ hora, ...Object.fromEntries(TIPOS.map(k => [k, Math.round(c[k] * 10) / 10])) })).sort((a, b) => a.hora - b.hora),
    origem: [...por(a, b, (t, k, p) => p)].map(([p, c]) => ({ ...curto(p.m), ...Object.fromEntries(TIPOS.map(k => [k, Math.round(c[k])])) })).filter(x => TIPOS.some(k => x[k])),
    posts: posts.filter(p => p.t0 >= a && p.t0 < b).sort((x, y) => x.t0 - y.t0).map(p => ({ ...curto(p.m), alcance: metricas(p.m).alcance, interacoes: metricas(p.m).interacoes })), ultimo: ult ? curto(ult.m) : null, conta: naConta(p_dia),
    conta_media: { dias: contas.length, ...Object.fromEntries(['alcance', 'visualizacoes', 'visitas_perfil', 'seguidores_novos', 'deixaram_de_seguir'].map(k => [k, contas.length ? Math.round(contas.reduce((s, x) => s + x[k], 0) / contas.length * 10) / 10 : null])) }, agenda: AGENDA[p_dia] || [] });
});
/* o que o banco falso das metas (stub-metas.js) reaproveita */
export { posts, curto, dias, diaBR, maisDias, inicioBR, tem, DESDE };
