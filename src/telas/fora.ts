/* ============================================================
   EDITAR FORA (1.5.0), na página do POST-N
   - FIGMA: o link do frame (ou da seção com os frames do carrossel),
     abrir no Figma e "Puxar do Figma": a Edge Function exporta cada
     frame em PNG e no JPEG de publicação, e a arte entra como uma
     versão nova, que passa pela aprovação.
   - CANVA: sem a API (a integração pede o Canva Enterprise ou a revisão
     do Canva), o caminho é o pacote do criador e a volta pelas artes
     prontas: arrastar os PNG/JPG para esta área abre "Trocar as artes"
     com eles.
   E, nas Integrações, o cartão do Figma (o token pessoal no Vault).
   ============================================================ */
import { $, esc, ic, toast, confirma, fmtDT, motivoRPC } from '../nucleo/soma.js';
import { sb } from '../nucleo/estado';
import { souAdmin } from '../nucleo/casca';
import { chamar, ErroStudio } from '../instagram/api';

interface Pub { id: string; codigo: string; status: string; figma?: string | null; peca?: unknown; imagens?: unknown[]; publicacao_estado?: string | null }
const w = window as unknown as { stRecarregarTela: () => Promise<void>; stModalArtes: (id: string) => void; stArtesEscolher: (l: File[]) => Promise<void> };
export const linkFigmaValido = (s: string) => /^https:\/\/(www\.)?figma\.com\/(design|file|proto|board)\/[A-Za-z0-9]{10,}(\/[^?#\s]*)?\?([^#\s]*&)?node-id=\d+(-|:|%3A)\d+/.test(s.trim());

export function painelFora(pub: Pub, el: HTMLElement): void {
  const parado = ['publicada', 'arquivada'].includes(pub.status);
  el.innerHTML = `<h3>${ic('externo')} Editar fora</h3>
    <div class="fo-bloco"><p class="fo-tit">${ic('figma')} Figma</p>
      ${pub.figma ? `<p class="small"><a href="${esc(pub.figma)}" target="_blank" rel="noopener">${ic('externo')} Abrir o frame no Figma</a></p>` : ''}
      <div class="fo-linha"><label class="sr" for="fo-figma">O link do frame</label>
        <input id="fo-figma" type="url" placeholder="figma.com/design/…?node-id=12-345" value="${esc(pub.figma || '')}"${parado ? ' disabled' : ''}>
        ${parado ? '' : `<button class="btn ghost mini" onclick="foLigar('${esc(pub.id)}')">${pub.figma ? 'Trocar' : 'Ligar'}</button>`}</div>
      <p class="mini muted">No Figma, clique com o botão direito no frame (ou na seção com as lâminas do carrossel) e use Copiar link. As lâminas saem na ordem de leitura, da esquerda para a direita.</p>
      ${pub.figma && !parado ? `<div class="acts"><button class="btn ghost mini" id="fo-puxar" onclick="foPuxar('${esc(pub.id)}')">${ic('down')} Puxar do Figma</button></div>` : ''}
    </div>
    <div class="fo-bloco"><p class="fo-tit">${ic('imagem')} Canva e outros</p>
      <p class="mini muted">No criador, Baixar › <b>Pacote para editar</b> leva os SVGs, os PNGs, o PDF, as fotos e as logos. Para voltar, baixe a arte pronta em PNG ou JPG e arraste para cá: vira uma versão nova, que passa pela aprovação.</p>
      ${parado ? '' : `<label class="fo-solta" id="fo-solta"><input type="file" accept="image/png,image/jpeg" multiple hidden onchange="foSoltar('${esc(pub.id)}', this.files); this.value=''">
        ${ic('subir')} <span>Arraste as artes prontas aqui, ou <u>escolha</u></span></label>`}
    </div>`;
  const zona = el.querySelector<HTMLElement>('#fo-solta');
  if (zona){
    zona.addEventListener('dragover', e => { e.preventDefault(); zona.classList.add('on'); });
    zona.addEventListener('dragleave', () => zona.classList.remove('on'));
    zona.addEventListener('drop', e => { e.preventDefault(); zona.classList.remove('on'); foSoltar(pub.id, e.dataTransfer?.files || null); });
  }
}
export async function foLigar(id: string): Promise<void> {
  const v = ($('#fo-figma') as HTMLInputElement).value.trim();
  if (v && !linkFigmaValido(v)) return toast('Esse não é o link de um frame: no Figma, use Copiar link no frame (o link tem node-id).', true);
  const { data, error } = await sb.rpc('studio_figma_vincular', { p_id: id, p_link: v || null });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não ligou') + (/studio_figma_vincular/.test(error?.message || '') ? ' (falta a migração db/studio-1.5.0_editar_fora.sql)' : ''), true);
  toast(v ? 'Frame ligado.' : 'Frame desligado.'); await w.stRecarregarTela();
}
export async function foPuxar(id: string): Promise<void> {
  if (!await confirma('Puxar a arte do Figma? Ela vira a versão nova desta publicação (a atual fica nas versões) e, se estava aprovada, volta para aprovação.', 'Puxar')) return;
  const b = $('#fo-puxar') as HTMLButtonElement | null; if (b){ b.disabled = true; b.textContent = 'Exportando do Figma…'; }
  try {
    const r = await chamar<{ status: string; versao?: number; imagens?: unknown[]; detalhe?: string }>('figma_puxar', { publicacao_id: id });
    toast(`Do Figma: ${r.imagens?.length || 0} ${r.imagens?.length === 1 ? 'lâmina' : 'lâminas'}, agora na versão ${r.versao}.`);
    await w.stRecarregarTela();
  } catch (e){ toast((e as ErroStudio).message, true); if (b){ b.disabled = false; b.textContent = 'Puxar do Figma'; } }
}
export async function foSoltar(id: string, lista: FileList | null): Promise<void> {
  const arqs = [...(lista || [])].filter(a => /^image\/(png|jpeg)$/.test(a.type));
  if (!arqs.length) return toast('Arraste imagens PNG ou JPG.', true);
  w.stModalArtes(id);
  await w.stArtesEscolher(arqs);
}

/* ---------------- o cartão do Figma, nas Integrações ---------------- */
export async function cartaoFigma(el: HTMLElement): Promise<void> {
  let r: { conectado?: boolean; usuario?: string | null; conectado_em?: string | null; conectado_por?: string | null };
  try { r = await chamar('figma_estado'); }
  catch (e){ el.innerHTML = `<h3>${ic('figma')} Figma</h3><p class="small muted">${esc((e as Error).message)}</p>`; return; }
  el.innerHTML = r.conectado
    ? `<h3>${ic('figma')} Figma conectado</h3>
      <p class="small">Conta <b>${esc(r.usuario || '')}</b>${r.conectado_em ? `, desde ${esc(fmtDT(r.conectado_em))}` : ''}${r.conectado_por ? `, por ${esc(r.conectado_por)}` : ''}.</p>
      <p class="small muted">Na página de cada publicação, ligue o frame e use Puxar do Figma.</p>
      ${souAdmin() ? `<div class="acts"><button class="btn ghost mini" onclick="foDesconectar()">${ic('x')} Desconectar</button></div>` : ''}`
    : souAdmin() ? `<h3>${ic('figma')} Conectar o Figma</h3>
      <p class="small muted">Para Puxar do Figma: um token pessoal de uma conta com acesso aos arquivos da equipe (Figma › Settings › Security › Personal access tokens, com leitura de arquivos). O token vai para o Vault do banco.</p>
      <div class="fld"><label for="fo-token">Token pessoal</label><input id="fo-token" type="password" autocomplete="off" spellcheck="false" placeholder="figd_…"></div>
      <div class="acts"><button class="btn solid mini" onclick="foConectar()">Conectar</button></div>`
    : `<h3>${ic('figma')} Figma não conectado</h3><p class="small muted">Quem conecta o Figma da equipe é o admin.</p>`;
}
export async function foConectar(): Promise<void> {
  const token = ($('#fo-token') as HTMLInputElement).value.trim();
  if (token.length < 20) return toast('Cole o token pessoal do Figma.', true);
  try { const r = await chamar<{ usuario?: string }>('figma_conectar', { token }); toast(`Figma conectado: ${r.usuario}.`); }
  catch (e){ return toast((e as Error).message, true); }
  const el = $('#int-figma'); if (el) await cartaoFigma(el);
}
export async function foDesconectar(): Promise<void> {
  if (!await confirma('Desconectar o Figma? O token sai do Vault; os frames ligados continuam nas publicações.', 'Desconectar')) return;
  try { await chamar('figma_desconectar'); toast('Figma desconectado.'); } catch (e){ return toast((e as Error).message, true); }
  const el = $('#int-figma'); if (el) await cartaoFigma(el);
}

Object.assign(window, { foLigar, foPuxar, foSoltar, foConectar, foDesconectar });
