/* ============================================================
   O KIT PARA MONTAR VÍDEOS (1.6.0)
   Na página de uma publicação de Reels ou vídeo: o roteiro (um take
   por linha), as pessoas das barras de nome, os vídeos e a trilha
   escolhidos no banco, a orientação e o tema; e "Baixar o kit", um ZIP
   com:
     capa.png               a arte da publicação (ou uma capa nova)
     cartelas/take-NN.png   a cartela de cada take
     barras/nome-NN.png     as barras de nome, em PNG transparente
     encerramento.png       a tela de encerramento
     sting/…mp4             o sting da marca, na orientação certa
     banco/…                os vídeos e os áudios escolhidos
     legenda.srt            a fala de cada take, com o tempo estimado
     roteiro.md, creditos.txt, LEIAME.md
   As peças saem do criador (as mesmas regras de desenho), no tamanho do
   vídeo. O ZIP sai do navegador; o banco só guarda o que foi preenchido.
   ============================================================ */
import { $, esc, ic, toast, abreModal, fechaModal, motivoRPC, dica } from '../nucleo/soma.js';
import { sb } from '../nucleo/estado';
import { lerTakes, lerPessoas, duracaoFala, srt, orientacaoDe, stingDe, nomeLimpo } from './kit-logica';

export interface Kit { roteiro: string; pessoas: string; banco: string[]; orientacao: '9x16' | '16x9'; tema: string | null }
interface Item { id: string; banco: string; banco_id: string; tipo?: string; descricao: string; autor?: string | null; licenca?: string | null; pagina?: string | null;
  imagem?: string | null; midia?: string | null; arquivo?: string | null; duracao?: number | null }
interface Pub { id: string; codigo: string; titulo: string; formato: string; legenda?: string | null; notas?: string | null; imagens?: { caminho: string }[];
  peca?: { estilo?: { tema?: string } } | null; kit?: Partial<Kit> | null }

/* a lógica pura (o roteiro, a legenda, o sting) mora em kit-logica.ts, testada sem navegador */
/* ---------------- o painel ---------------- */
const kitM = { pub: null as Pub | null, itens: [] as Item[] };
const kitDe = (p: Pub): Kit => ({ roteiro: p.kit?.roteiro ?? p.notas ?? '', pessoas: p.kit?.pessoas ?? '', banco: p.kit?.banco ?? [],
  orientacao: (p.kit?.orientacao as Kit['orientacao']) || orientacaoDe(p.formato), tema: p.kit?.tema ?? p.peca?.estilo?.tema ?? 'cortex' });

export async function painelKit(pub: Pub, el: HTMLElement): Promise<void> {
  kitM.pub = pub;
  const k = kitDe(pub);
  const { data } = k.banco.length ? await sb.from('fotos').select('*').in('id', k.banco) : { data: [] };
  kitM.itens = (data || []) as Item[];
  const takes = lerTakes(k.roteiro);
  el.innerHTML = `<h3>${ic('filme')} O kit para montar o vídeo</h3>
    <p class="mini muted">Um ZIP para o CapCut, o Premiere ou o DaVinci: a capa, a cartela de cada take, as barras de nome, o encerramento, o sting da marca, os vídeos e a trilha do banco, a legenda em .srt, o roteiro e os créditos.</p>
    <div class="fld"><label for="kt-rot">O roteiro ${dica('Um take por linha: "Título do take — o que se fala". O título vai para a cartela; a fala, para a legenda .srt (o tempo é estimado pela quantidade de palavras).')}</label>
      <textarea id="kt-rot" rows="5" placeholder="A bancada — Aqui é onde tudo começa.&#10;O teste — Antes de ir para a pista, medimos tudo.">${esc(k.roteiro)}</textarea></div>
    <div class="fld"><label for="kt-pes">As barras de nome ${dica('Uma pessoa por linha: "Nome — cargo".')}</label>
      <textarea id="kt-pes" rows="2" placeholder="Ana Figueiredo — Gerente de projeto">${esc(k.pessoas)}</textarea></div>
    <div class="kt-linha">
      <div class="fld"><label for="kt-or">Orientação</label><select id="kt-or"><option value="9x16"${k.orientacao === '9x16' ? ' selected' : ''}>9:16 (Reels, stories)</option>
        <option value="16x9"${k.orientacao === '16x9' ? ' selected' : ''}>16:9 (vídeo)</option></select></div>
      <div class="fld"><label for="kt-tema">Tema</label><input id="kt-tema" value="${esc(k.tema || 'cortex')}" placeholder="cortex"></div>
    </div>
    <div class="kt-banco"><p class="small"><b>Do banco</b>: ${kitM.itens.length ? kitM.itens.map(i => `<span class="chip mini">${ic(i.tipo === 'audio' ? 'musica' : 'filme')} ${esc(i.descricao)}</span>`).join(' ') : '<span class="muted">nenhum vídeo nem trilha escolhidos</span>'}</p>
      <button class="btn ghost mini" onclick="ktEscolher()">${ic('galeria')} Escolher no banco</button></div>
    <div class="acts"><button class="btn ghost mini" onclick="ktSalvar()">${ic('check')} Salvar o kit</button>
      <button class="btn solid mini" id="kt-baixar" onclick="ktBaixar()">${ic('down')} Baixar o kit</button></div>
    <p class="mini muted" id="kt-prog">${takes.length ? `${takes.length} ${takes.length === 1 ? 'take' : 'takes'}, ${lerPessoas(k.pessoas).length} ${lerPessoas(k.pessoas).length === 1 ? 'barra' : 'barras'} de nome.` : ''}</p>`;
}
function lido(): Kit {
  const v = (s: string) => ($(s) as HTMLInputElement).value;
  return { roteiro: v('#kt-rot'), pessoas: v('#kt-pes'), banco: kitM.itens.map(i => i.id), orientacao: v('#kt-or') as Kit['orientacao'], tema: v('#kt-tema').trim() || null };
}
export async function ktSalvar(silencioso = false): Promise<boolean> {
  const pub = kitM.pub; if (!pub) return false;
  const { data, error } = await sb.rpc('studio_kit_salvar', { p_id: pub.id, p_kit: lido() });
  if (error || data?.status !== 'ok'){ toast(motivoRPC(data, error, 'O kit não foi salvo') + (/studio_kit_salvar/.test(error?.message || '') ? ' (falta a migração db/studio-1.6.0_kit_video.sql)' : ''), true); return false; }
  pub.kit = lido();
  if (!silencioso) toast('Kit salvo.');
  return true;
}
export async function ktEscolher(): Promise<void> {
  const { data, error } = await sb.from('fotos').select('*').eq('status', 'aprovada').in('tipo', ['video', 'audio']).order('decidida_em', { ascending: false });
  if (error) return toast('O banco não abriu: ' + error.message, true);
  const lista = (data || []) as Item[], ja = new Set(kitM.itens.map(i => i.id));
  abreModal(`<h3>${ic('galeria')} Vídeos e trilhas do banco</h3>
    ${lista.length ? `<ul class="kt-lista">${lista.map(i => `<li><label class="cr-chave"><input type="checkbox" value="${esc(i.id)}"${ja.has(i.id) ? ' checked' : ''}>
      ${ic(i.tipo === 'audio' ? 'musica' : 'filme')} <span>${esc(i.descricao)}</span> <span class="small muted">${esc([i.autor, i.licenca].filter(Boolean).join(' · '))}${i.duracao ? ` · ${Math.round(i.duracao)} s` : ''}</span></label></li>`).join('')}</ul>`
      : '<p class="small muted">O banco ainda não tem vídeos nem trilhas aprovados. Eles entram pela busca nos bancos ou pelo envio da equipe, no Banco de imagens.</p>'}
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="ktEscolhido()">Usar no kit</button></div>`, 'largo');
  (window as unknown as { __ktLista: Item[] }).__ktLista = lista;
}
export function ktEscolhido(): void {
  const lista = (window as unknown as { __ktLista: Item[] }).__ktLista || [];
  const ids = [...document.querySelectorAll<HTMLInputElement>('.kt-lista input:checked')].map(i => i.value);
  const k = lido(); kitM.itens = lista.filter(i => ids.includes(i.id));
  fechaModal();
  if (kitM.pub){ kitM.pub.kit = { ...k, banco: ids }; painelKit(kitM.pub, $('#kt-painel')); }
}

/* ---------------- o ZIP ---------------- */
declare const crL: (layout: string, campos: Record<string, string>, fotos?: Record<string, unknown>) => unknown;
declare const CR_ESTILO_PADRAO: Record<string, unknown>;
type Arquivo = { blob: Blob; w: number; h: number };
const g = window as unknown as {
  carregarModulo: (n: string) => Promise<unknown>; carregarLib: (u: string) => Promise<void>; crCarregarMarcas: () => Promise<void>; crFontes: () => Promise<void>;
  crArquivo: (peca: unknown, i: number, k: number) => Promise<Arquivo>; crCores: (e: Record<string, unknown>) => { escuro: boolean; t: { familia: string } };
  crSalvaBlob: (b: Blob, nome: string) => void; JSZip: new () => { file: (n: string, d: Blob | string) => void; generateAsync: (o: { type: 'blob' }) => Promise<Blob> };
};
async function buscar(url: string): Promise<Blob | null> { try { const r = await fetch(url); return r.ok ? await r.blob() : null; } catch { return null; } }

export async function ktBaixar(): Promise<void> {
  const pub = kitM.pub; if (!pub) return;
  const b = $('#kt-baixar') as HTMLButtonElement, prog = (t: string) => { const e = $('#kt-prog'); if (e) e.textContent = t; };
  b.disabled = true;
  try {
    await ktSalvar(true);
    const k = lido(), takes = lerTakes(k.roteiro), pessoas = lerPessoas(k.pessoas), vert = k.orientacao === '9x16';
    prog('Abrindo o criador…');
    await g.carregarModulo('criador');
    await Promise.all([g.crCarregarMarcas(), g.crFontes()]);
    if (!g.JSZip) await g.carregarLib('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    const zip = new g.JSZip(), faltam: string[] = [], base = pub.codigo.toLowerCase();
    const estilo = { ...CR_ESTILO_PADRAO, tema: k.tema || 'cortex', decoracao: 'nenhuma', grade: false };
    const peca = (tamanho: string, laminas: unknown[]) => ({ v: 1, modelo: 'kit', tamanho, estilo, laminas, fotos: {} });
    const tamVideo = vert ? 'video_v' : 'video';
    /* a capa: a arte da publicação, se houver; senão, uma capa nova */
    prog('A capa…');
    if (pub.imagens?.[0]){
      const { data } = await sb.storage.from('studio').createSignedUrl(pub.imagens[0].caminho, 600);
      const bl = data?.signedUrl ? await buscar(data.signedUrl) : null;
      if (bl) zip.file(`capa${/\.jpe?g$/i.test(pub.imagens[0].caminho) ? '.jpg' : '.png'}`, bl); else faltam.push('A capa: baixe a arte na página da publicação.');
    } else {
      const a = await g.crArquivo(peca(vert ? 'reels' : 'thumb', [crL('thumb', { selo: vert ? 'Reels' : 'Vídeo', titulo: pub.titulo }, { foto: { modo: 'lado' } })]), 0, 1);
      zip.file('capa.png', a.blob);
    }
    for (const [i, t] of takes.entries()){
      prog(`Cartela ${i + 1} de ${takes.length}…`);
      const a = await g.crArquivo(peca(tamVideo, [crL('cartela', { olho: `Take ${i + 1}`, titulo: t.titulo, sub: '' }, { foto: { modo: 'nenhuma' } })]), 0, 1);
      zip.file(`cartelas/take-${String(i + 1).padStart(2, '0')}-${nomeLimpo(t.titulo)}.png`, a.blob);
    }
    for (const [i, p] of pessoas.entries()){
      prog(`Barra de nome ${i + 1} de ${pessoas.length}…`);
      const a = await g.crArquivo({ ...peca(tamVideo, [crL('barra', { titulo: p.nome, sub: p.cargo })]), estilo: { ...estilo, barra: 'solida' } }, 0, 1);
      zip.file(`barras/nome-${String(i + 1).padStart(2, '0')}-${nomeLimpo(p.nome)}.png`, a.blob);
    }
    prog('O encerramento…');
    zip.file('encerramento.png', (await g.crArquivo(peca(tamVideo, [crL('encerramento', { titulo: 'Obrigado por assistir!', sub: 'Siga a NeuroDynamics para acompanhar os próximos.' })]), 0, 1)).blob);
    /* o sting da marca, na orientação do vídeo e no claro ou no escuro do tema */
    prog('O sting da marca…');
    const escuro = g.crCores(estilo).escuro, sting = stingDe(k.orientacao, escuro);
    const bs = await buscar(sting);
    if (bs) zip.file('sting/' + sting.split('/').pop(), bs); else faltam.push(`O sting: ${sting} (8K no mesmo endereço, com 8K no lugar de 4K)`);
    /* os itens do banco */
    for (const [i, it] of kitM.itens.entries()){
      prog(`Do banco: ${i + 1} de ${kitM.itens.length}…`);
      let url = it.midia || it.imagem || null;
      if (it.banco === 'propria' && it.arquivo){ const { data } = await sb.storage.from('banco').createSignedUrl(it.arquivo, 600); url = data?.signedUrl || null; }
      const ext = (String(it.arquivo || url || '').split('?')[0].match(/\.(mp4|mov|webm|mp3|wav|m4a|ogg|jpg|jpeg|png)$/i)?.[1] || (it.tipo === 'audio' ? 'mp3' : 'mp4')).toLowerCase();
      const bl = url ? await buscar(url) : null;
      const nome = `banco/${String(i + 1).padStart(2, '0')}-${nomeLimpo(it.descricao)}.${ext}`;
      if (bl) zip.file(nome, bl); else faltam.push(`${it.descricao}: baixe em ${it.pagina || url || 'o banco de origem'} (o banco não deixou baixar daqui).`);
    }
    zip.file('legenda.srt', srt(takes));
    zip.file('roteiro.md', `# ${pub.titulo} (${pub.codigo})\n\n${takes.map((t, i) => `## Take ${i + 1}: ${t.titulo}\n\n${t.fala || '(sem fala)'}\n\n_cerca de ${duracaoFala(t.fala || ' ')} s_\n`).join('\n')}`
      + (pessoas.length ? `\n## As barras de nome\n\n${pessoas.map(p => `- ${p.nome}${p.cargo ? ', ' + p.cargo : ''}`).join('\n')}\n` : '')
      + `\n## A legenda do post\n\n${pub.legenda || '(sem legenda)'}\n`);
    zip.file('creditos.txt', ['Créditos e licenças', '', ...kitM.itens.map(i => `- ${i.descricao}: ${i.autor || 'autor não informado'}; ${i.licenca || 'licença não informada'}${i.pagina ? '; ' + i.pagina : ''}`),
      '- Sting, logos, cartelas e barras: NeuroDynamics (manual da marca).', '- Fontes: Archivo e Instrument Sans (SIL Open Font License).', ''].join('\n'));
    zip.file('LEIAME.md', `# O kit de ${pub.codigo}: ${pub.titulo}

${vert ? 'Vertical, 9:16 (1080 × 1920)' : 'Horizontal, 16:9 (1920 × 1080)'}. ${takes.length} ${takes.length === 1 ? 'take' : 'takes'}.

## A ordem

1. A capa (\`capa\`): no Reels, é a imagem de capa; no YouTube, a thumbnail.
2. Cada take, aberto pela sua cartela (\`cartelas/\`, 1 a 2 segundos).
3. As barras de nome (\`barras/\`, PNG transparente) sobre quem fala, no terço de baixo.
4. A tela de encerramento (\`encerramento.png\`) e o sting da marca (\`sting/\`) no fim.
5. A trilha e os vídeos de apoio estão em \`banco/\`, com os créditos em \`creditos.txt\`.

## A legenda

\`legenda.srt\` tem a fala de cada take, com o tempo estimado pela quantidade de palavras. No CapCut, no Premiere e no DaVinci, importe o .srt e ajuste o início de cada bloco ao áudio.
${vert ? '\n## Áreas seguras (9:16)\n\nOs 250 px de cima e os 320 px de baixo ficam sob a interface do Instagram: nada de texto ali.\n' : ''}${faltam.length ? `\n## Não vieram\n\n${faltam.map(f => '- ' + f).join('\n')}\n` : ''}`);
    prog('Compactando…');
    g.crSalvaBlob(await zip.generateAsync({ type: 'blob' }), `${base}-kit-video.zip`);
    prog(faltam.length ? `Kit baixado. ${faltam.length} ${faltam.length === 1 ? 'item ficou' : 'itens ficaram'} de fora (veja o LEIAME).` : 'Kit baixado.');
  } catch (e){ toast('O kit não saiu: ' + (e as Error).message, true); prog(''); }
  finally { b.disabled = false; }
}

Object.assign(window, { ktSalvar, ktEscolher, ktEscolhido, ktBaixar });
