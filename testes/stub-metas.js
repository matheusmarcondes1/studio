/* As funções da 1.10.0 no Supabase falso (db/studio-1.10.0_tendencias.sql):
   a conta em janelas do mesmo tamanho, o cronograma, o último post contra
   os outros e o que há dentro de uma janela. Onze meses de história: os 30
   dias do banco falso e os de antes, com uma subida lenta e altos e baixos.

   O que o teste escolhe (window.__teste):
     semMetas: true       a migração 1.10.0 ainda não foi aplicada
     semHistorico: true   só a janela de agora: a conta acabou de conectar
     cronograma: […]      as janelas do cronograma, no lugar das do banco falso */
import { DADOS as D, RPCS_EXTRA, conta, resposta as r, teste as T } from './stub-supabase.js';
import { posts, curto, dias, diaBR, maisDias, inicioBR, tem, DESDE } from './stub-interacoes.js';

const hoje = diaBR(Date.now()), ontem = maisDias(hoje, -1), TIPOS = ['curtidas', 'comentarios', 'compartilhamentos', 'salvos'];
const entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);
const vale = f => a => T().semMetas ? { data: null, error: { message: 'Could not find the function in the schema cache', code: 'PGRST202' } } : conta().pode.acessar ? f(a) : r({ status: 'sem_permissao' });

let guardada = null;
const historia = () => guardada ||= (() => { if (!tem()) return new Map();
  const tipos = new Map(dias(DESDE, ontem).map(d => [d.dia, d]));
  return new Map(Array.from({ length: entre(DESDE, hoje) }, (_, k) => { const n = k + 1, dia = maisDias(hoje, -n), x = D.studio_ig_conta_dia.find(d => d.dia === dia), g = (1 - n / 620) * (1 + .22 * Math.sin(n / 19)), t = tipos.get(dia) || {};
    return [dia, { dia, alcance: x?.alcance ?? Math.round((180 + (n * 37) % 160) * g), visualizacoes: x?.visualizacoes ?? Math.round((600 + (n * 53) % 400) * g), interacoes: x?.interacoes ?? Math.round((25 + (n * 11) % 40) * g), engajadas: Math.round((18 + (n * 13) % 20) * g),
      novos: x?.seguidores_novos ?? Math.round((3 + (n * 7) % 6) * g), deixaram: x?.deixaram_de_seguir ?? n % 3, ...Object.fromEntries(TIPOS.map(c => [c, t[c] || 0])) }]; })); })();

function janelas(modo, n, ate) {
  const l = [], um = (k, de, fim) => l.push({ k, de, ate: fim });
  if (modo === 'dias'){ for (let k = 0; k <= Math.floor(Math.max(365, 4 * n) / n); k++) um(k, maisDias(ate, -(k + 1) * n + 1), maisDias(ate, -k * n)); um(-1, maisDias(ate, -364 - n + 1), maisDias(ate, -364)); }
  else if (modo === 'mes'){ const fimDe = m => maisDias(maisDias(m + '-28', 4).slice(0, 7) + '-01', -1), cheio = ate === fimDe(ate.slice(0, 7)); let m = ate.slice(0, 7); for (let k = 0; k <= 12; k++){ const f = fimDe(m), d = m + '-' + ate.slice(8); um(k, m + '-01', cheio || d > f ? f : d); m = maisDias(m + '-01', -1).slice(0, 7); } }
  else { const seg = maisDias(ate, -((entre('2026-01-05', ate) % 7 + 7) % 7)); for (let k = 0; k <= 52; k++) um(k, modo === 'dia' ? maisDias(ate, -7 * k) : maisDias(seg, -7 * k), maisDias(ate, -7 * k)); }
  return T().semHistorico ? l.filter(j => j.k === 0) : l;
}
const soma = (j, c) => { let s = 0, n = 0; for (let d = j.de; d <= j.ate; d = maisDias(d, 1)){ const x = historia().get(d); if (x){ s += x[c]; n++; } } return n >= entre(j.de, j.ate) + 1 - Math.floor((entre(j.de, j.ate) + 1) / 14) && n ? s : undefined; };

RPCS_EXTRA.studio_ig_tendencias = vale(({ p_modo, p_dias, p_ref }) => {
  const modo = p_modo || 'dias', n = p_dias || 30, ref = p_ref || ontem;
  const fim = modo === 'mes' ? maisDias(maisDias(ref.slice(0, 7) + '-28', 4).slice(0, 7) + '-01', -1) : modo === 'semana' ? maisDias(ref, 6) : modo === 'dia' ? ref : ontem, ate = fim < ontem || modo === 'dia' ? fim : ontem;
  if (ate > ontem || (modo === 'mes' && ate < ref.slice(0, 7) + '-01') || (modo === 'semana' && ate < ref)) return r({ status: 'ok', modo, dias: n, ate, aberta: true, janelas: [] });
  const ritmos = modo === 'dias' && tem() ? RPCS_EXTRA.studio_ig_arrancada({ p_dias: 730 }).data?.posts || [] : [], agora = historia().size ? janelas(modo, n, ate)[0] : null;
  const l = janelas(modo, n, ate).map(j => { const x = { ...j };
    for (const c of ['alcance', 'visualizacoes', 'interacoes', 'engajadas']){ const s = soma(j, c), p = modo === 'dias' && D.studio_ig_conta_periodos.find(q => q.dias === n && q.ate === j.ate), col = c === 'engajadas' ? 'contas_engajadas' : c; x[c + '_dias'] = s;
      if (modo === 'dias' && n <= 30){ const p0 = D.studio_ig_conta_periodos.find(q => q.dias === n && q.ate === agora?.ate); x[c] = p ? p[col] : s != null && p0 ? Math.round(s * p0[col] / soma(agora, c)) : undefined; } }
    x.novos = soma(j, 'novos'); x.deixaram = soma(j, 'deixaram'); for (const c of TIPOS) x[c] = soma(j, c);
    const q = ritmos.filter(p => p.completo && diaBR(Date.parse(p.publicado_em)) >= j.de && diaBR(Date.parse(p.publicado_em)) <= j.ate); if (q.length){ x.ritmo = q.reduce((s, p) => s + p.por_minuto, 0) / q.length; x.ritmo_posts = q.length; }
    return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)); });
  return r({ status: 'ok', modo, dias: n, ate, aberta: false, desde: tem() ? DESDE : null, janelas: l.filter(j => j.k === 0 || Object.keys(j).length > 3) });
});

/* o que estava marcado: quase todo post saiu na data; um em cada seis, depois */
const marcadas = () => [...posts.filter(p => p.m.produto !== 'STORY' && tem()).map((p, k) => { const tarde = k % 6 === 1, x = curto(p.m); return { codigo: x.codigo || 'POST-' + (100 + k), titulo: (x.titulo || '').slice(0, 60), status: 'publicada', formato: x.formato, marcada: new Date(p.t0 - (tarde ? (1 + k % 3) * 86400e3 : 0)).toISOString(), saiu: x.publicado_em, no_prazo: !tarde, remarcada: false }; }),
  ...D.studio_publicacoes.filter(p => p.data_publicacao && Date.parse(p.data_publicacao) < Date.now() && p.status !== 'arquivada' && !(tem() && p.status === 'publicada')).map(p => ({ codigo: p.codigo, titulo: p.titulo, status: p.status, formato: p.formato, marcada: p.data_publicacao, saiu: p.status === 'publicada' ? p.data_publicacao : null, no_prazo: p.status === 'publicada', remarcada: false }))];
RPCS_EXTRA.studio_cronograma = vale(({ p_dias }) => {
  if (T().cronograma) return r({ status: 'ok', dias: p_dias || 30, ate: ontem, fonte: 'studio', janelas: T().cronograma.map((j, k) => ({ ...janelas('dias', p_dias || 30, ontem)[k], ...j })), marcadas: [] });
  const n = p_dias || 30, saiu = tem() ? posts.filter(p => p.m.produto !== 'STORY').map(p => diaBR(p.t0)) : D.studio_publicacoes.filter(p => p.status === 'publicada' && p.data_publicacao).map(p => diaBR(Date.parse(p.data_publicacao))), primeiro = [...saiu].sort()[0], m = marcadas().map(x => ({ ...x, dia: diaBR(Date.parse(x.marcada)) }));
  const dentro = (d, j) => d >= j.de && d <= j.ate, l = janelas('dias', n, ontem).map(j => { const q = m.filter(x => dentro(x.dia, j)); return { ...j, ...(primeiro && (j.k === 0 || j.de >= primeiro) ? { posts: saiu.filter(d => dentro(d, j)).length } : {}), ...(q.length ? { marcados: q.length, no_prazo: q.filter(x => x.no_prazo).length } : {}) }; });
  return r({ status: 'ok', dias: n, ate: ontem, fonte: tem() ? 'conta' : 'studio', janelas: l.filter(j => j.k === 0 || j.posts != null || j.marcados), marcadas: m.filter(x => dentro(x.dia, l[0])).map(({ dia, ...x }) => x) });
});

/* a leitura de um post antigo na idade do último: o alcance chega mais devagar que o resto */
const numeros = p => { const x = D.studio_ig_midia_metricas.find(y => y.media_id === p.m.media_id), i = p.m.totais?.interacoes || 0; return x || { alcance: Math.round(i * (7 + (i % 5))), interacoes: i, salvos: p.m.totais?.salvos, compartilhamentos: p.m.totais?.compartilhamentos, visualizacoes: i * 17 }; };
RPCS_EXTRA.studio_ig_na_idade = vale(() => { const l = posts.filter(p => p.m.produto !== 'STORY' && tem()).sort((a, b) => b.t0 - a.t0), um = p => { const n = numeros(p); return { ...curto(p.m), alcance: n.alcance, interacoes: n.interacoes, salvos: n.salvos, compartilhamentos: n.compartilhamentos }; };
  return r({ status: 'ok', horas: l[0]?.idade, post: l[0] ? um(l[0]) : null, outros: T().semHistorico ? [] : l.slice(1).map(um) }); });
/* os totais dos posts de teste são da vida inteira: aqui, a parte da janela */
const naJanela = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * .3) : v]));
RPCS_EXTRA.studio_ig_dentro = vale(({ p_de, p_ate }) => r({ status: 'ok', de: p_de, ate: p_ate, dias: [...historia().values()].filter(d => d.dia >= p_de && d.dia <= p_ate).sort((a, b) => a.dia.localeCompare(b.dia)), antes: [],
  posts: posts.filter(p => p.m.produto !== 'STORY' && tem() && p.t0 >= inicioBR(p_de) && p.t0 < inicioBR(maisDias(p_ate, 1))).sort((a, b) => a.t0 - b.t0).map(p => ({ ...curto(p.m), ...p.total, ...naJanela(numeros(p)), seguiram: Math.round(p.total.salvos / 6) })) }));
