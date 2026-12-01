#!/usr/bin/env node
/* ============================================================
   Ensaio de leitura do Instagram (PLANO.md, fase 0)
   Confere, com o token de verdade e SEM PUBLICAR NADA, o que a Edge
   Function studio-instagram vai pedir à Meta: o perfil, os últimos
   posts, as métricas da conta (as do dia e as de um período), as de
   um post e a cota de publicação. Diz o que funcionou e o que a Meta
   recusou, para ajustar as listas de métricas antes de conectar.

   Uso (o token só na variável de ambiente, nunca em arquivo):
     IG_TOKEN=IGAA… node scripts/ensaio-instagram.mjs
     IG_TOKEN=EAA… IG_CAMINHO=facebook_login IG_CONTA=1784… node scripts/ensaio-instagram.mjs
   Opcional: IG_VERSAO (padrão v26.0)
   ============================================================ */
const token = process.env.IG_TOKEN, caminho = process.env.IG_CAMINHO || 'instagram_login';
const versao = process.env.IG_VERSAO || 'v26.0';
if (!token) { console.error('Ponha o token em IG_TOKEN (veja docs/meta-app.md).'); process.exit(2); }
const base = (caminho === 'facebook_login' ? 'https://graph.facebook.com/' : 'https://graph.instagram.com/') + versao + '/';
const ok = [], recusado = [];
async function get(rota, params = {}) {
  const u = new URL(rota.startsWith('http') ? rota : base + rota);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  u.searchParams.set('access_token', token);
  const r = await fetch(u); const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`${j.error?.code ?? r.status}: ${j.error?.message ?? r.statusText}`);
  return j;
}
async function passo(nome, f) {
  try { const v = await f(); ok.push(nome); console.log('  ok   ' + nome + (v ? ': ' + v : '')); return true; }
  catch (e) { recusado.push(nome); console.log('  NÃO  ' + nome + ': ' + e.message); return false; }
}
const dia = 86400, agora = Math.floor(Date.now() / 1000), ontem = agora - (agora % dia) - dia;
let conta = process.env.IG_CONTA, midia = null;
console.log(`Ensaio de leitura, ${caminho}, ${versao}\n`);
await passo('perfil', async () => {
  const p = caminho === 'facebook_login'
    ? await get(conta, { fields: 'id,username,name,followers_count,media_count' })
    : await get('me', { fields: 'user_id,username,name,followers_count,media_count,account_type' });
  conta = conta || p.user_id || p.id;
  return `@${p.username}, ${p.followers_count} seguidores, ${p.media_count} posts, conta ${conta}`;
});
if (!conta) { console.log('\nSem o perfil não dá para seguir: confira o token e as permissões.'); process.exit(1); }
await passo('posts', async () => {
  const r = await get(`${conta}/media`, { fields: 'id,media_type,media_product_type,timestamp,permalink', limit: 5 });
  midia = r.data?.[0]; return `${r.data?.length ?? 0} recentes`;
});
await passo('stories no ar', async () => `${(await get(`${conta}/stories`, { fields: 'id' })).data?.length ?? 0}`);
for (const m of ['reach', 'views', 'accounts_engaged', 'total_interactions', 'likes', 'comments', 'shares', 'saves', 'replies', 'profile_links_taps', 'profile_views'])
  await passo('conta, dia: ' + m, async () => {
    const r = await get(`${conta}/insights`, { metric: m, period: 'day', metric_type: 'total_value', since: ontem, until: ontem + dia });
    return String(r.data?.[0]?.total_value?.value ?? '?');
  });
await passo('conta: follows_and_unfollows (follow_type)', async () => JSON.stringify((await get(`${conta}/insights`, { metric: 'follows_and_unfollows', period: 'day', metric_type: 'total_value', breakdown: 'follow_type', since: ontem, until: ontem + dia })).data?.[0]?.total_value?.breakdowns?.[0]?.results ?? []));
await passo('conta: follower_count (série)', async () => `${(await get(`${conta}/insights`, { metric: 'follower_count', period: 'day', since: ontem - 6 * dia, until: ontem + dia })).data?.[0]?.values?.length ?? 0} dias`);
await passo('conta, 7 dias: reach (total do período)', async () => String((await get(`${conta}/insights`, { metric: 'reach', period: 'day', metric_type: 'total_value', since: ontem - 6 * dia, until: ontem + dia })).data?.[0]?.total_value?.value ?? '?'));
await passo('público: follower_demographics (idade)', async () => `${(await get(`${conta}/insights`, { metric: 'follower_demographics', period: 'lifetime', metric_type: 'total_value', timeframe: 'this_month', breakdown: 'age' })).data?.[0]?.total_value?.breakdowns?.[0]?.results?.length ?? 0} faixas`);
if (midia) {
  const lista = midia.media_product_type === 'REELS' ? ['reach', 'views', 'likes', 'comments', 'saved', 'shares', 'total_interactions', 'ig_reels_avg_watch_time']
    : ['reach', 'views', 'likes', 'comments', 'saved', 'shares', 'total_interactions', 'profile_visits', 'follows'];
  for (const m of lista) await passo(`post ${midia.media_product_type}: ${m}`, async () => String((await get(`${midia.id}/insights`, { metric: m })).data?.[0]?.values?.[0]?.value ?? '?'));
}
await passo('cota de publicação', async () => { const c = (await get(`${conta}/content_publishing_limit`, { fields: 'quota_usage,config' })).data?.[0]; return `${c?.quota_usage ?? 0} de ${c?.config?.quota_total ?? '?'} nas últimas 24 h`; });
console.log(`\n${ok.length} passaram, ${recusado.length} recusados.`);
if (recusado.length) console.log('Recusados: ' + recusado.join('; ') + '\nA Edge Function tira da lista as métricas que a Meta recusar; o perfil, os posts e a cota precisam passar.');
process.exit(recusado.some(x => ['perfil', 'posts', 'cota de publicação'].includes(x)) ? 1 : 0);
