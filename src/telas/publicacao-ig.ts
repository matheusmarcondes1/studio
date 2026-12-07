/* ============================================================
   A PUBLICAÇÃO NO INSTAGRAM (1.2.0), na página do POST-N
   O painel que o legado (stPublicacao) chama: o estado da publicação
   automática (agendada, saindo, publicada, não publicou), o "publicar
   sozinho", as checagens do Instagram (as mesmas da Edge Function:
   quem recusa aqui é o que a Meta recusaria lá), o "Publicar agora" e,
   no Reels, o vídeo final.
   ============================================================ */
import { esc, ic, toast, confirma, fmtDT } from '../nucleo/soma.js';
import { sb, state } from '../nucleo/estado';
import { podeAprovarStudio } from '../nucleo/casca';
import { chamar } from '../instagram/api';
import { conferirParaPublicar, type PublicacaoPub } from '../../supabase/functions/studio-instagram/index';

interface PubIG extends PublicacaoPub {
  codigo: string; data_publicacao: string | null; publicar_auto?: boolean | null; publicacao_estado?: string | null;
  publicacao_erro?: string | null; publicacao_erro_em?: string | null; publicacao_tentativas?: number | null; link?: string | null;
  publicado_em?: string | null;
}
const VIDEO_MAX = 200 * 1024 * 1024;   /* o bucket studio aceita 200 MB (1.2.0); o limite real é o do plano do Supabase */

export function painelPublicacaoIG(pub: PubIG, el: HTMLElement): void {
  const auto = pub.publicar_auto !== false;
  const geral = state.studioCfg?.publicacao_auto !== false;
  const ensaio = !!state.studioCfg?.publicacao_ensaio;
  const est = pub.publicacao_estado || '';
  const quando = pub.data_publicacao ? new Date(pub.data_publicacao).toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null;
  const erros = pub.status === 'publicada' ? [] : conferirParaPublicar(pub);
  let estado = '';
  if (pub.status === 'publicada') estado = est === 'manual'
    ? `<p class="small">Marcada como publicada à mão${pub.publicado_em ? ', ' + esc(fmtDT(pub.publicado_em)) : ''}.</p>`
    : `<p class="small"><span class="pill p-ok">Publicada</span> ${pub.publicado_em ? 'em ' + esc(fmtDT(pub.publicado_em)) : ''}</p>`;
  else if (!auto) estado = '<p class="small muted">Publicação manual: na data, quem responde publica e marca como publicada.</p>';
  else if (est === 'publicando') estado = '<p class="small"><span class="pill">Saindo agora</span> no Instagram.</p>';
  else if (est === 'processando') estado = '<p class="small"><span class="pill">A Meta está preparando o vídeo</span> A próxima volta, em alguns minutos, publica.</p>';
  else if (est === 'falhou') estado = `<div class="aviso-box err"><b>Não publicou${(pub.publicacao_tentativas ?? 0) >= 3 ? '' : `, tentativa ${pub.publicacao_tentativas} de 3`}.</b> ${esc(pub.publicacao_erro || '')}
      ${pub.publicacao_erro_em ? `<br><span class="small">${esc(fmtDT(pub.publicacao_erro_em))}</span>` : ''}</div>`;
  else if (pub.status === 'pronta') estado = quando
    ? `<p class="small"><span class="pill p-ok">${ic('raio')} Agendada</span> Sai sozinha <b>${esc(quando)}</b>.</p>`
    : '<p class="small">Aprovada, mas sem data: marque a data no plano.</p>';
  else estado = `<p class="small muted">${quando ? `Quando for aprovada, sai sozinha ${esc(quando)}.` : 'Quando for aprovada e tiver data, sai sozinha.'} Só a versão aprovada é publicada.</p>`;

  const podePublicarAgora = podeAprovarStudio() && pub.status === 'pronta' && !['publicando', 'processando'].includes(est) && !erros.length;
  el.innerHTML = `<h3 class="igp-tit">${ic('instagram')} No Instagram</h3>
    ${estado}
    ${!geral && auto && pub.status !== 'publicada' ? '<div class="aviso-box warn small">A publicação automática está desligada em Configurações › Integrações: nada sai sozinho.</div>' : ''}
    ${ensaio && auto && pub.status !== 'publicada' ? '<div class="aviso-box info small">Modo ensaio: a Meta confere a arte e a legenda, mas nada é publicado.</div>' : ''}
    ${pub.status !== 'publicada' ? `<label class="cr-chave igp-auto"><input type="checkbox" ${auto ? 'checked' : ''} onchange="igpAuto('${esc(pub.id)}', this.checked)">
      Publicar sozinho no Instagram, na data marcada</label>` : ''}
    ${erros.length && auto ? `<div class="aviso-box warn small"><b>Antes de sair:</b><ul>${erros.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
    ${pub.formato === 'reels' ? videoHTML(pub) : ''}
    <div class="acts">
      ${podePublicarAgora ? `<button class="btn ghost mini" onclick="igpAgora('${esc(pub.id)}')">${ic('enviar')} ${est === 'falhou' ? 'Tentar de novo agora' : 'Publicar agora'}</button>` : ''}
      ${pub.link ? `<a class="btn ghost mini" href="${esc(pub.link)}" target="_blank" rel="noopener">${ic('externo')} Ver no Instagram</a>` : ''}
    </div>`;
}

function videoHTML(pub: PubIG): string {
  const v = pub.video;
  const mb = (n?: number) => n ? (n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB' : '';
  return `<div class="igp-video"><p class="ig-rot">O vídeo do Reels</p>
    ${v ? `<p class="small">${ic('filme')} ${esc(v.caminho.split('/').pop() || '')} ${esc(mb((v as { tamanho?: number }).tamanho))}</p>`
      : '<p class="small muted">O vídeo final, editado (mp4, até 90 segundos para o Reels aparecer na aba de Reels). A capa é a primeira lâmina da arte.</p>'}
    <label class="btn ghost mini"><input type="file" accept="video/mp4,video/quicktime" hidden onchange="igpVideo('${esc(pub.id)}', this.files[0]); this.value=''">
      ${ic('subir')} ${v ? 'Trocar o vídeo' : 'Subir o vídeo'}</label>
    ${v && pub.status === 'pronta' ? '<p class="mini muted">Trocar o vídeo de uma aprovada é versão nova: volta para aprovação.</p>' : ''}</div>`;
}

async function recarregar(): Promise<void> { await (window as unknown as { stRecarregarTela: () => Promise<void> }).stRecarregarTela(); }

export async function igpAuto(id: string, v: boolean): Promise<void> {
  const { data, error } = await sb.rpc('studio_publicacao_auto', { p_id: id, p_publicar_auto: v });
  if (error || data?.status !== 'ok') return toast('Não salvou: ' + (error?.message || data?.status), true);
  toast(v ? 'Vai sair sozinha no Instagram, na data marcada.' : 'Publicação manual: na data, quem responde publica.');
  await recarregar();
}
export async function igpAgora(id: string): Promise<void> {
  if (!await confirma('Publicar agora no Instagram? O post sai para todo mundo, e a API não apaga.', 'Publicar agora')) return;
  const { data, error } = await sb.rpc('studio_pub_tentar_de_novo', { p_id: id });
  if (error || data?.status !== 'ok') return toast('Não deu: ' + (error?.message || data?.status), true);
  try {
    const r = await chamar<{ status: string }>('publicar', { publicacao_id: id });
    toast(r.status === 'publicada' ? 'Publicada no Instagram.' : r.status === 'ensaio' ? 'Ensaio: a Meta aceitou. Nada foi publicado.'
      : r.status === 'processando' ? 'A Meta está preparando o vídeo. Sai em alguns minutos.' : 'Pronto.');
  } catch (e){ toast((e as Error).message, true); }
  await recarregar();
}
export async function igpVideo(id: string, arq?: File): Promise<void> {
  if (!arq) return;
  if (!/^video\/(mp4|quicktime)$/.test(arq.type)) return toast('O Reels precisa de um vídeo mp4 ou mov.', true);
  if (arq.size > VIDEO_MAX) return toast(`O vídeo tem ${(arq.size / 1048576).toFixed(0)} MB; o Studio aceita até 200 MB.`, true);
  toast('Subindo o vídeo…');
  const cam = `${id}/video-${Date.now().toString(36)}.${arq.type === 'video/quicktime' ? 'mov' : 'mp4'}`;
  const { error } = await sb.storage.from('studio').upload(cam, arq, { contentType: arq.type });
  if (error) return toast('O vídeo não subiu: ' + error.message, true);
  const { data: pub } = await sb.from('studio_publicacoes').select('imagens').eq('id', id).maybeSingle();
  const capa = (pub?.imagens || [])[0];
  const { data, error: e2 } = await sb.rpc('studio_publicacao_auto', { p_id: id, p_video: { caminho: cam, tamanho: arq.size, capa: capa ? (capa.publicar || capa.caminho) : undefined } });
  if (e2 || data?.status !== 'ok'){ sb.storage.from('studio').remove([cam]).catch(() => {}); return toast('Não salvou o vídeo: ' + (e2?.message || data?.status), true); }
  toast('Vídeo salvo.');
  await recarregar();
}
Object.assign(window, { igpAuto, igpAgora, igpVideo });
