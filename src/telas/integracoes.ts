/* ============================================================
   CONFIGURAÇÕES › INTEGRAÇÕES (#/config/integracoes)
   A conta do Instagram: o estado (quem é, a última coleta, a validade
   do token, o último erro, as últimas execuções), testar, coletar
   agora, renovar o token e desconectar; e, sem conta, conectar. Quem
   conecta e desconecta é o admin; testar e coletar, a gestão do
   Studio. O token vai direto para a Edge Function, que o guarda no
   Vault: ele não fica no navegador nem em tabela que alguém leia.
   ============================================================ */
import { $, esc, ic, toast, confirma, fmtDT } from '../nucleo/soma.js';
import { souAdmin, podeAprovarStudio, podeGerirStudio, carregarStudioConfig } from '../nucleo/casca';
import { state, sb } from '../nucleo/estado';
import { chamar, ErroStudio, type Integracao } from '../instagram/api';

const DOC_META = 'https://github.com/matheusmarcondes1/studio/blob/main/docs/meta-app.md';

function fontesEditoriais(): string {
  const cfg = state.studioCfg;
  const bancos = [['Unsplash', 'unsplash_chave'], ['Pexels', 'pexels_chave'], ['Pixabay', 'pixabay_chave']];
  return `<section class="card int-fontes"><h3>Fontes editoriais</h3><dl>
    <div><dt><a href="#/pautas">Crossref</a></dt><dd>Pesquisa de artigos · acesso público</dd></div>
    <div><dt><a href="#/banco/galeria">Iconify</a></dt><dd>Ícones · acesso público</dd></div>
    ${bancos.map(([nome, campo]) => `<div><dt>${nome}</dt><dd>${!cfg ? 'Estado indisponível' : cfg[campo] ? 'Chave cadastrada' : 'Sem chave cadastrada'}</dd></div>`).join('')}
    </dl>${souAdmin() ? '<a href="#/config/contas">Configurar chaves dos bancos de mídia</a>' : ''}</section>`;
}

export async function cfgIntegracoes(el: HTMLElement): Promise<void> {
  el.innerHTML = '<div class="carregando"><span class="spin"></span></div>';
  let r: { integracao: Integracao | null; execucoes: { acao: string; origem: string; inicio: string; status: string; detalhe?: Record<string, unknown> }[] };
  try { r = await chamar('estado'); }
  catch (e){
    el.innerHTML = `<div class="aviso-box ${(e as ErroStudio).status === 'sem_funcao' ? 'warn' : 'err'}">${esc((e as Error).message)}</div>
      <p class="small muted">Para conectar o Instagram, a migração <code>db/studio-1.1.0_instagram.sql</code> precisa estar no banco e a Edge Function
      <code>studio-instagram</code> publicada. O passo a passo está em <a href="${DOC_META}" target="_blank" rel="noopener">docs/meta-app.md</a>.</p>` + fontesEditoriais();
    return;
  }
  const i = r.integracao;
  const cfg: Partial<NonNullable<typeof state.studioCfg>> = state.studioCfg || {};
  const gestao = podeGerirStudio();
  el.innerHTML = `<div class="int-grade">
    <section class="card int-conta">${i ? conectada(i) : desconectada()}</section>
    ${fontesEditoriais()}
    <section class="card int-pub"><h3>${ic('raio')} A publicação automática</h3>
      <p class="small muted">Na data marcada, o Studio publica sozinho no Instagram o que está em <b>Pronta para publicar</b>. Só a versão aprovada sai; mexer depois da aprovação devolve para aprovação.</p>
      <label class="cr-chave"><input type="checkbox" id="int-auto" ${cfg.publicacao_auto !== false ? 'checked' : ''} ${gestao ? '' : 'disabled'} onchange="intCfg()">
        Ligada: o Studio publica sozinho (desligada, nada sai sozinho; o lembrete da véspera continua)</label>
      <label class="cr-chave"><input type="checkbox" id="int-ensaio" ${cfg.publicacao_ensaio ? 'checked' : ''} ${gestao ? '' : 'disabled'} onchange="intCfg()">
        Ensaio: a Meta confere a arte e a legenda, mas nada é publicado (use na conta de teste, antes da primeira publicação real)</label>
      ${gestao ? '' : '<p class="mini muted">Quem muda é a gestão do Studio.</p>'}
    </section>
    <section class="card int-figma" id="int-figma"><div class="carregando"><span class="spin"></span></div></section>
    <section class="card"><h3>As últimas execuções</h3>
      ${(r.execucoes || []).length ? `<ul class="int-exec">${r.execucoes.map(x => `<li><span class="pill ${x.status === 'ok' ? 'p-ok' : x.status === 'rodando' ? '' : 'p-bad'}">${esc(x.status)}</span>
        <span>${esc(x.acao)}${x.detalhe?.escopo ? ' (' + esc(String(x.detalhe.escopo)) + ')' : ''}, ${esc(x.origem === 'relogio' ? 'pelo relógio' : 'pela tela')}</span>
        <span class="small muted">${esc(fmtDT(x.inicio))}</span>${x.detalhe?.erro ? `<span class="small int-erro">${esc(String(x.detalhe.erro))}</span>` : ''}</li>`).join('')}</ul>`
        : '<p class="small muted">Nenhuma ainda. O relógio do banco coleta todo dia às 6h10 e de hora em hora os posts das últimas 48 horas.</p>'}
      <p class="small muted">O passo a passo para criar o app da Meta e gerar o token está em <a href="${DOC_META}" target="_blank" rel="noopener">docs/meta-app.md</a>.</p>
    </section></div>`;
  /* o Figma (1.5.0) */
  const fig = $('#int-figma'); if (fig) (await import('./fora')).cartaoFigma(fig);
}

function conectada(i: Integracao): string {
  const vence = i.token_expira_em ? Math.round((new Date(i.token_expira_em).getTime() - Date.now()) / 86400e3) : null;
  return `<h3>${ic('instagram')} Instagram conectado</h3>
    <dl class="spec">
      <div><dt>Conta</dt><dd>@${esc(i.usuario || '')}${i.nome ? ', ' + esc(i.nome) : ''}</dd></div>
      <div><dt>Seguidores</dt><dd class="num">${esc(i.seguidores ?? '—')}</dd></div>
      <div><dt>Caminho</dt><dd>${i.caminho === 'facebook_login' ? 'Login do Facebook (usuário do sistema do portfólio)' : 'Login do Instagram'}</dd></div>
      <div><dt>Token</dt><dd>${vence == null ? 'não vence' : vence > 0 ? `vence em ${vence} ${vence === 1 ? 'dia' : 'dias'} (renovado toda segunda)` : '<b>venceu</b>: conecte de novo'}</dd></div>
      <div><dt>Última coleta</dt><dd>${esc(i.ultima_sincronizacao ? fmtDT(i.ultima_sincronizacao) : 'ainda nenhuma')}</dd></div>
      <div><dt>Conectado</dt><dd>${esc(i.conectado_em ? fmtDT(i.conectado_em) : '—')}${i.conectado_por ? ', por ' + esc(i.conectado_por) : ''}</dd></div>
    </dl>
    ${i.ultimo_erro ? `<div class="aviso-box err">${esc(i.ultimo_erro)}<br><span class="small">${esc(i.ultimo_erro_em ? fmtDT(i.ultimo_erro_em) : '')}</span></div>` : ''}
    <div class="acts">
      ${podeAprovarStudio() ? `<button class="btn ghost mini" onclick="intAcao('testar')">${ic('check')} Testar</button>
        <button class="btn ghost mini" onclick="intAcao('sincronizar', 'tudo')">${ic('repetir')} Coletar tudo agora</button>` : ''}
      ${souAdmin() && i.caminho !== 'facebook_login' ? `<button class="btn ghost mini" onclick="intAcao('renovar')">Renovar o token</button>` : ''}
      ${souAdmin() ? `<button class="btn ghost mini" onclick="intDesconectar()">${ic('x')} Desconectar</button>` : ''}
    </div>`;
}

function desconectada(): string {
  if (!souAdmin()) return `<h3>${ic('instagram')} Instagram não conectado</h3>
    <p class="small muted">Quem conecta a conta da equipe é o admin. Com ela conectada, o início mostra os números e o Studio publica o que foi aprovado.</p>`;
  return `<h3>${ic('instagram')} Conectar o Instagram</h3>
    <p class="small muted">A conta profissional da NeuroDynamics, pelo app da Meta do portfólio empresarial. O token vai para o Vault do banco e não volta para o navegador.</p>
    <fieldset class="int-caminho"><legend class="small">O caminho</legend>
      <label class="cr-chave"><input type="radio" name="int-cam" value="instagram_login" checked onchange="intCaminho()"> Login do Instagram: o token de 60 dias do painel do app (renovado toda semana)</label>
      <label class="cr-chave"><input type="radio" name="int-cam" value="facebook_login" onchange="intCaminho()"> Login do Facebook: o token do usuário do sistema do portfólio (não vence), com a conta ligada a uma página</label>
    </fieldset>
    <div class="fld"><label for="int-token">Token de acesso</label><input id="int-token" type="password" autocomplete="off" spellcheck="false" placeholder="IGAA… ou EAA…"></div>
    <div class="fld" id="int-conta-fld" hidden><label for="int-conta">Id da conta do Instagram (IG User ID)</label><input id="int-conta" inputmode="numeric" placeholder="17841400000000000"></div>
    <div class="acts"><button class="btn solid" id="int-conectar" onclick="intConectar()">Conectar</button></div>`;
}

export function intCaminho(): void {
  const fb = (document.querySelector('input[name="int-cam"]:checked') as HTMLInputElement)?.value === 'facebook_login';
  ($('#int-conta-fld') as HTMLElement).hidden = !fb;
}
export async function intConectar(): Promise<void> {
  const caminho = (document.querySelector('input[name="int-cam"]:checked') as HTMLInputElement)?.value;
  const token = ($('#int-token') as HTMLInputElement).value.trim(), conta_id = ($('#int-conta') as HTMLInputElement)?.value.trim();
  if (token.length < 20) return toast('Cole o token de acesso gerado no app da Meta.', true);
  const b = $('#int-conectar') as HTMLButtonElement; b.disabled = true; b.textContent = 'Conferindo na Meta…';
  try {
    const r = await chamar<{ usuario?: string }>('conectar', { token, caminho, conta_id: caminho === 'facebook_login' ? conta_id : undefined });
    ($('#int-token') as HTMLInputElement).value = '';
    toast(`Conectado: @${r.usuario}. A primeira coleta (30 dias) começa agora.`);
    chamar('sincronizar', { escopo: 'tudo' }).then(() => toast('Primeira coleta concluída.')).catch(e => toast((e as Error).message, true));
    await cfgIntegracoes($('#st-cfg'));
  } catch (e){ toast((e as Error).message, true); b.disabled = false; b.textContent = 'Conectar'; }
}
export async function intAcao(acao: string, escopo?: string): Promise<void> {
  try {
    const r = await chamar<Record<string, unknown>>(acao, escopo ? { escopo } : {});
    if (acao === 'testar') toast(`A conta responde: @${r.usuario}, ${r.seguidores} seguidores.${(r.cota as { usadas: number; total: number } | null) ? ` Publicações pela API nas últimas 24 h: ${(r.cota as { usadas: number }).usadas} de ${(r.cota as { total: number }).total}.` : ''}`);
    else if (acao === 'sincronizar') toast(`Coleta concluída: ${r.dias} dias, ${r.posts} posts, ${r.metricas} com métricas.`);
    else if (acao === 'renovar') toast('Token renovado.');
    await cfgIntegracoes($('#st-cfg'));
  } catch (e){ toast((e as Error).message, true); }
}
export async function intDesconectar(): Promise<void> {
  if (!await confirma('Desconectar o Instagram? O token sai do Vault, a coleta e a publicação automática param. Os números já coletados ficam.', 'Desconectar')) return;
  try { await chamar('desconectar'); toast('Instagram desconectado.'); await cfgIntegracoes($('#st-cfg')); }
  catch (e){ toast((e as Error).message, true); }
}
export async function intCfg(): Promise<void> {
  const dados = { publicacao_auto: ($('#int-auto') as HTMLInputElement).checked, publicacao_ensaio: ($('#int-ensaio') as HTMLInputElement).checked };
  const { error } = await sb.from('studio_config').update(dados).eq('id', true);
  if (error) return toast('Não salvou: ' + error.message + (/publicacao_/.test(error.message) ? ' (falta a migração db/studio-1.2.0_publicacao_auto.sql)' : ''), true);
  await carregarStudioConfig();
  toast(!dados.publicacao_auto ? 'Publicação automática desligada: nada sai sozinho.' : dados.publicacao_ensaio ? 'Modo ensaio: nada é publicado.' : 'Publicação automática ligada.');
}
Object.assign(window, { cfgIntegracoes, intCaminho, intConectar, intAcao, intDesconectar, intCfg });
