/* ============================================================
   NÚCLEO · o que o Studio herda da casca do SOMA
   Cópia fiel das utilidades de membro/index.html (SOMA 2.31.1) de
   que mod-studio, mod-criador e mod-fotos dependem: os ajudantes de
   texto e data, o modal, o toast, os ícones, o Markdown, o calendário
   do mês, o vocabulário do Studio e a árvore de grupos.

   Mudanças em relação ao SOMA, e só estas:
   - os códigos e as menções que levam a telas do SOMA (NRO-…, TRB-…,
     @pessoa) apontam para membro.neurodynamics.dev; POST-N fica aqui;
   - o balão das dicas vem junto (no SOMA, mora fora de dica()).

   Corrigir aqui o que estiver errado também lá: as duas cópias
   devem continuar iguais até o SOMA largar as suas.
   ============================================================ */
import { state } from './estado';
import { SOMA_URL } from '../config';

const FOTOS_BASE = 'https://raw.githubusercontent.com/neurodynamics-dev/nro-pessoal/refs/heads/main/fotos/';
/* Link do GitHub do CTA no rodapé. Preencha quando a organização existir;
   vazio, o item fica oculto. */
const DIAS_LB = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];   // ISO: 1 = segunda

/* Vocabulário e utilidades que MAIS DE UM módulo usa. Ficam aqui, e não
   no módulo que os inventou, porque módulo não depende de módulo: quem
   abre Relatórios sem passar pelo quadro não tem mod-gestao carregada. */
const falha = (e, ctx) => { console.error(ctx, e);
  toast((ctx ? ctx + ': ' : '') + (e?.message || 'erro inesperado'), true); };
const fmtDT = (d) => { if(!d) return '—'; const x = new Date(d);
  return x.toLocaleDateString('pt-BR') + ' ' + x.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}); };
/* Pergunta antes de algo sem volta. Resolve true/false. */
function confirma(msg, rotulo){
  return new Promise(res => {
    abreModal(`<h3>Confirmar</h3><p style="line-height:1.6;color:var(--muted);font-size:13.5px">${msg}</p>
      <div class="acts" style="justify-content:flex-end">
        <button class="btn ghost" onclick="window.__cf(false)">Cancelar</button>
        <button class="btn solid" onclick="window.__cf(true)">${rotulo||'Confirmar'}</button></div>`);
    window.__cf = (v) => { fechaModal(); res(v); };
  });
}
async function copiar(texto){
  try{ await navigator.clipboard.writeText(texto); toast('Copiado para a área de transferência.'); }
  catch(e){ const ta=document.createElement('textarea'); ta.value=texto; document.body.appendChild(ta);
    ta.select(); document.execCommand('copy'); ta.remove(); toast('Copiado para a área de transferência.'); }
}
/* invoca o cliente de e-mail por uma âncora real (navegação nativa, a mais
   compatível entre navegadores). Use via onclick="return abrirEmail(this.href)".
   Se o computador não tem um app de e-mail configurado, o navegador ignora o
   mailto em silêncio — por isso todo botão de e-mail tem ao lado a opção
   "Abrir no Gmail", que funciona sempre (as contas da equipe são Google). */
const MOTIVO_RPC = {
  sem_registro:   'Conta sem vínculo com um registro de membro. O vínculo é feito em Administração › Contas.',
  sem_permissao:  'Sem permissão para esta ação.',
  proprio_pedido: 'Este pedido é seu: outra pessoa do Depto. de Pessoal decide (só o admin decide o próprio).',
  biometria_pelo_labbio: 'O acesso biométrico ao LABBIO não é concedido aqui: ele tem pedido próprio, com foto, e quem cadastra é o LABBIO.',
  nao_encontrado: 'Item não encontrado.',
  nao_encontrada: 'Item não encontrado.',
  invalido:       'Verifique os campos.',
  duplicado:      'Valor já cadastrado.'
};
const motivoRPC = (data, error, padrao) =>
  error          ? `${padrao}: ${error.message}`
  : data?.status ? (MOTIVO_RPC[data.status] || `${padrao} (${data.status}).`)
                 : `${padrao}.`;

const $ = s => document.querySelector(s);
const esc = v => v == null ? '' : String(v).replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
/* o recado que passa é da biblioteca: aparece por cima até de uma janela aberta */
function toast(msg, err, acao){ NRO.recado(msg, { erro: err, acao }); }

function hojeISO(){ const d=new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function fmtD(iso){ if(!iso) return '—';
  /* aceita '2026-09-20' e '2026-09-20T14:03:00Z' — os painéis passam timestamp */
  const [a,m,d] = String(iso).split('T')[0].split('-'); return `${d}/${m}/${a}`; }
function primeiroNome(n){ return (n||'').split(' ')[0]; }
const isoDia = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const isoDow = d => ((d.getDay()+6) % 7) + 1;                    // 1 = segunda … 7 = domingo
const maiuscula = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const dataHora = (iso, min) => { const [a,m,d] = iso.split('-').map(Number);
  return new Date(a, m-1, d, Math.floor(min/60), min%60, 0, 0); };
function primeirasLetras(n){ return String(n||'?').trim().split(/\s+/).map(p=>p[0]).filter(Boolean).slice(0,2).join('').toUpperCase(); }
const MES_CURTO = ['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];
const nomeDe = r => state.membros.find(m=>m.registro===r)?.nome || ('Registro '+r);
const FOTO_EXTS = ['jpg','jpeg','png','webp'];
function fotoErro(img){
  const i = Number(img.dataset.ext||0) + 1, reg = img.dataset.reg;
  if (reg && i < FOTO_EXTS.length){ img.dataset.ext = i; img.src = FOTOS_BASE + reg + '.' + FOTO_EXTS[i]; }
  else img.remove();
}
function avatarFoto(m, px, fs){
  const letras = esc(primeirasLetras(m.nome));
  const u = m.foto_url || (m.registro!=null ? FOTOS_BASE + m.registro + '.jpg' : null);
  const cascata = (!m.foto_url && m.registro!=null) ? ` data-reg="${m.registro}" data-ext="0"` : '';
  const img = u ? `<img src="${esc(u)}" alt="" loading="lazy"${cascata} onerror="fotoErro(this)">` : '';
  return `<span class="avx" style="width:${px}px;height:${px}px;font-size:${fs||12}px">${letras}${img}</span>`;
}
/* A mesma cascata do avatar, sem desenhar: a pessoa tem foto que carrega?
   null quando a rede demora demais para dizer (aí ninguém é cobrado). */
function temFoto(m){
  const urls = m?.foto_url ? [m.foto_url] : (m?.registro != null ? FOTO_EXTS.map(e => FOTOS_BASE + m.registro + '.' + e) : []);
  return new Promise(ok => {
    const limite = setTimeout(() => ok(null), 8000);
    const fim = v => { clearTimeout(limite); ok(v); };
    const tenta = i => {
      if (i >= urls.length) return fim(false);
      const im = new Image(); im.onload = () => fim(true); im.onerror = () => tenta(i + 1); im.src = urls[i];
    };
    tenta(0);
  });
}

/* ---------------- a foto de perfil (2.17.0) ----------------
   Enviar a foto direto, sem publicá-la em outro lugar e colar o link.
   A imagem é enquadrada aqui (arrastar move, a barra dá zoom), reduzida a
   512 px em JPEG e vai para o bucket público "fotos", na pasta do
   registro; membro_foto_definir grava o endereço na ficha e devolve a
   foto anterior, que sai do bucket. Cada pessoa envia a sua; admin e o
   Depto. de Pessoal, a de qualquer um. O link colado na ficha continua
   valendo. */
const ICONS = {
 marca:'<circle cx="8" cy="9" r="1"/><circle cx="12" cy="6" r="1"/><circle cx="16" cy="9" r="1"/><path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a2 2 0 0 1 0-4h6a3 3 0 0 0 3-3c0-4-4-7-9-7Z"/>',
  back:'<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  pencil:'<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M13.5 6.5l3 3"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  check:'<path d="M5 12.5 10 17.5 19 7"/>',
  key:'<circle cx="8.5" cy="14.5" r="4.5"/><path d="M12 11.5 20 4M17 6.5l2.5 2.5M14.5 9l2 2"/>',
  users:'<circle cx="9" cy="8.5" r="3.5"/><path d="M2.8 19.5c.7-3.2 3.2-5 6.2-5s5.5 1.8 6.2 5"/><circle cx="17" cy="9.5" r="2.6"/><path d="M15.6 14.7c2.7.2 4.8 1.8 5.5 4.4"/>',
  shield:'<path d="M12 3.5 5 6v6c0 4.5 3 7.5 7 8.5 4-1 7-4 7-8.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  doc:'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  /* os do menu lateral: um por espaço */
  inicio:'<path d="M4 10.2 12 4l8 6.2V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19z"/>',
  agenda:'<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M8 14h2M14 14h2M8 17h2"/>',
  quadro:'<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M8.5 7.5v7M12 7.5v4M15.5 7.5v9"/>',
  rede:'<circle cx="6" cy="6.5" r="2.5"/><circle cx="18" cy="5.5" r="2"/><circle cx="16.5" cy="17.5" r="3"/><circle cx="5.5" cy="17" r="2"/><path d="M8.4 7.2 16 5.9M7.7 8.6l6.7 6.9M17.7 7.5l-.8 7M7.5 17.2l6-.1"/>',
  recursos:'<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="2"/><path d="m16.75 13.5 1.2 2.4 2.55.4-1.85 1.8.45 2.6-2.35-1.25-2.35 1.25.45-2.6-1.85-1.8 2.55-.4z"/>',
  livro:'<path d="M12 6.5c-1.6-1.4-4-2-7.5-2v14c3.5 0 5.9.6 7.5 2 1.6-1.4 4-2 7.5-2v-14c-3.5 0-5.9.6-7.5 2z"/><path d="M12 6.5v14"/>',
  servicos:'<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3.5h6v1M9 10h6M9 13.5h6M9 17h3.5"/>',
  pedidos:'<path d="M3.5 13.5h5l1.5 2.5h4l1.5-2.5h5"/><path d="M6 5h12l2.5 8.5v5A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-5z"/>',
  engrenagem:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  chevron:'<path d="m9.5 6 6 6-6 6"/>',
  cadeado:'<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  /* projetos e arquivos (v20) */
  projeto:'<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12 4 7.5"/>',
  pasta:'<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  molde:'<path d="M9 13.5V9.2a3 3 0 1 1 6 0v4.3"/><path d="M4.5 13.5h15v3.2h-15zM7 20h10"/>',
  registro:'<rect x="5.5" y="4.5" width="13" height="16" rx="2"/><path d="M9 4.5V3h6v1.5M9 10h6M9 13.5h6M9 17h3.5"/>',
  subir:'<path d="M12 16V5M6.5 9.5 12 4l5.5 5.5M5 20h14"/>',
  relogio:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  ramo:'<rect x="9" y="3.5" width="6" height="5" rx="1.2"/><rect x="3.5" y="15.5" width="6" height="5" rx="1.2"/><rect x="14.5" y="15.5" width="6" height="5" rx="1.2"/><path d="M12 8.5v3.5M6.5 15.5V12h11v3.5"/>',
  refazer:'<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  alvo:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  bandeira:'<path d="M6 21V4.5"/><path d="M6 5c4-2.2 7 2 11 .2V13c-4 1.8-7-2.4-11-.2"/>',
  /* os de ação que os módulos usam — sem eles o botão ficava com o
     espaço do ícone vazio (o "Copiar" dos Relatórios, por exemplo) */
  mail:'<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7.5 7.5 5.8 7.5-5.8"/>',
  copy:'<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  down:'<path d="M12 4v11M6.5 10.5 12 16l5.5-5.5M5 20h14"/>',
  trash:'<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/><path d="M10.5 11v5.5M13.5 11v5.5"/>',
  eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  chat:'<path d="M4 5.5h16v11H10L5.5 20v-3.5H4z"/>',
  cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  /* o Studio (v23): o espaço, e o que o planejamento e o criador usam */
  studio:'<rect x="3.5" y="6.5" width="13.5" height="13.5" rx="2.5"/><path d="m6.5 17 3.2-3.6 2.4 2.4 1.6-1.6 2.3 2.8"/><circle cx="8.8" cy="10.3" r="1.3"/><path d="M19.5 2.5v5M17 5h5"/>',
  lampada:'<path d="M9.2 17.5h5.6M10.2 21h3.6"/><path d="M12 3a6 6 0 0 0-3.7 10.7c.6.5.9 1.1.9 1.8v.5h5.6v-.5c0-.7.3-1.3.9-1.8A6 6 0 0 0 12 3z"/>',
  imagem:'<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="9.5" r="1.8"/><path d="m4 17 5-5 4 4 2.5-2.5L20 18"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  play:'<path d="M7.5 4.8v14.4L19 12z"/>',
  camadas:'<path d="m12 3.5 9 4.8-9 4.8-9-4.8z"/><path d="m3 12.3 9 4.8 9-4.8"/><path d="m3 16.3 9 4.8 9-4.8"/>',
  galeria:'<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  megafone:'<path d="M4 10v4h3.2l7.3 4.6V5.4L7.2 10z"/><path d="M17.8 9.2a4 4 0 0 1 0 5.6"/>',
  lupa:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/>',
  enviar:'<path d="M20.5 3.5 10 14"/><path d="m20.5 3.5-6.5 17-4-6.5-6.5-4z"/>',
  /* os treinamentos (v24): o espaço e o certificado */
  capelo:'<path d="M2.5 9.2 12 4.8l9.5 4.4L12 13.6z"/><path d="M6.5 11.3v4.4c0 1.6 2.5 3.1 5.5 3.1s5.5-1.5 5.5-3.1v-4.4"/><path d="M21.5 9.2v5.3"/>',
  selo:'<circle cx="12" cy="9.2" r="5.7"/><path d="m8.6 13.8-1.3 6.7 4.7-2.5 4.7 2.5-1.3-6.7"/><path d="m9.8 9.3 1.6 1.6 3-3.1"/>',
  /* os documentos emitidos, os eventos e o cofre (v25–v27) */
  cofre:'<rect x="3.5" y="4" width="17" height="15.5" rx="2.5"/><circle cx="12" cy="11.8" r="3.3"/><path d="M12 8.5v1.1M12 14v1.1M15.3 11.8h-1.1M9.8 11.8H8.7M7 19.5V21M17 19.5V21"/>',
  evento:'<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="m12 12.3 1.15 2.3 2.5.37-1.82 1.77.43 2.5L12 18.07l-2.26 1.17.43-2.5-1.82-1.77 2.5-.37z"/>',
  escrever:'<path d="M14 3H7a1.5 1.5 0 0 0-1.5 1.5v15A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V7.5z"/><path d="M14 3v4.5h4.5"/><path d="m9 16.5 4.8-4.8 1.6 1.6-4.8 4.8H9z"/>',
  olho_fechado:'<path d="M3 3l18 18"/><path d="M10.6 5.6A10 10 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.2 3.9M6.4 7.4A16.6 16.6 0 0 0 2.5 12S6 18.5 12 18.5a9.6 9.6 0 0 0 4.3-1"/><path d="M9.9 10a3 3 0 0 0 4.1 4.2"/>',
  dado:'<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="8.8" cy="8.8" r="1.1"/><circle cx="15.2" cy="15.2" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="15.2" cy="8.8" r="1.1"/><circle cx="8.8" cy="15.2" r="1.1"/>',
  /* revisão 28: a dica, a agenda e o início */
  info:'<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 7.8v.2"/>',
  local:'<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  video:'<rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="m15.5 10.5 5.5-3v9l-5.5-3"/>',
  sino:'<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  repetir:'<path d="M17 2.5 20.5 6 17 9.5"/><path d="M3.5 11V9.5A3.5 3.5 0 0 1 7 6h13.5"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20.5 13v1.5A3.5 3.5 0 0 1 17 18H3.5"/>',
  texto:'<path d="M4 6h16M4 10h16M4 14h10M4 18h7"/>',
  trofeu:'<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5.5H5a2.5 2.5 0 0 0 3 3.6M16 5.5h3a2.5 2.5 0 0 1-3 3.6"/><path d="M12 13v3.5M8.5 20h7M9.5 20l.5-3.5h4l.5 3.5"/>',
  fogo:'<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.2 3.6-7.8.4 1.6 1.2 2.6 2.4 3.2C11.6 7 13 4.6 15 3c-.3 2.8 1 4.6 2.2 6.2 1 1.4 1.3 2.8 1.3 4.2 0 4.4-2.6 7.6-6.5 7.6z"/><path d="M12 21c-1.5 0-2.7-1.2-2.7-2.8 0-1.7 1.4-2.5 2.7-4.2 1.3 1.7 2.7 2.5 2.7 4.2 0 1.6-1.2 2.8-2.7 2.8z"/>',
  historico:'<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4h4"/><path d="M12 8v4.3l2.8 1.7"/>',
  pino:'<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  qr:'<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 18v2.5"/>',
  mais_zoom:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5M11 8.5v5"/>',
  menos_zoom:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5"/>',
  externo:'<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  enquadrar:'<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
  camera:'<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.4-2h5.8l1.4 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.5" r="3.4"/>',
  checklist:'<path d="M4 6.5 5.5 8 8 5.5M4 12.5 5.5 14 8 11.5M4 18.5 5.5 20 8 17.5"/><path d="M11 7h9M11 13h9M11 19h9"/>',
  etiqueta:'<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.5 1.5 0 0 1 0 2.1l-6.1 6.1a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8" cy="8" r="1.4"/>',
  bug:'<path d="M9 7.5a3 3 0 0 1 6 0"/><rect x="7" y="7.5" width="10" height="11" rx="5"/><path d="M12 11v7.5M3.5 13H7M17 13h3.5M4.5 8.5 7.3 10M19.5 8.5 16.7 10M4.5 18.5l2.9-2M19.5 18.5l-2.9-2"/>',
  arquivar:'<rect x="3.5" y="4.5" width="17" height="4" rx="1"/><path d="M5 8.5v10A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-10M10 12.5h4"/>',
  votar:'<path d="M12 19.5V5M6.5 10.5 12 5l5.5 5.5"/>',
  mencao:'<circle cx="12" cy="12" r="3.6"/><path d="M15.6 12v1.4a2.6 2.6 0 0 0 5.2 0V12a8.8 8.8 0 1 0-3.4 6.9"/>'
};
const ic = (n, cls) => `<svg class="ic${cls?' '+cls:''}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]||''}</svg>`;
const ibtn = (icone, titulo, onclick, extra) =>
  `<button class="icon-btn ${extra||''}" title="${titulo}" aria-label="${titulo}" onclick="${onclick}">${ic(icone)}</button>`;

/* ---------------- navegação dentro de um espaço ----------------
   Uma regra só, em todo o portal (PADROES § 1):
     nível 1, as seções do espaço (cada uma com endereço): o seletor
       segmentado, a pílula clara no item atual (.nav1);
     nível 2, os recortes de uma seção: abas sublinhadas (.abas);
     filtro, que não muda o endereço: o controle segmentado (.seg).
   Itens: [chave, rótulo, href, extra] — extra é HTML depois do rótulo
   (uma contagem, por exemplo). */
function navNivel1(itens, atual, rotulo){
  return `<nav class="nav1" aria-label="${esc(rotulo || 'Seções')}">${itens.map(([k, l, href, extra]) =>
    `<a href="${href}" class="${k === atual ? 'on' : ''}"${k === atual ? ' aria-current="page"' : ''}>${l}${extra || ''}</a>`).join('')}</nav>`;
}
function navNivel2(itens, atual, rotulo){
  return `<nav class="abas" aria-label="${esc(rotulo || 'Recorte')}">${itens.map(([k, l, href, extra]) =>
    `<a href="${href}" class="${k === atual ? 'on' : ''}"${k === atual ? ' aria-current="page"' : ''}>${l}${extra || ''}</a>`).join('')}</nav>`;
}

/* ---------------- templates de tela ----------------
   PLANO-DESIGN-SYSTEM.md, seção 3. Toda tela é um template, e o topo é
   sempre cabecalho(). O visual mora no design system (ds/neuro.css,
   "Templates de tela"); o catálogo vivo é #/dev/templates.
   - eyebrow: SEMPRE o espaço do menu (Equipe, Arquivos...), nunca
     slogan, trilha ou código;
   - h1: o nome da tela ou do objeto, sem repetir o eyebrow;
   - voltar: só em objeto e subtela; com 3 níveis ou mais, a trilha;
     seção irmã não tem voltar, tem o SectionNav (secoes);
   - código do objeto: Tag em Plex Mono na linha de meta;
   - ações: no máximo um .btn.solid na tela; no celular as outras vão
     para "Mais". */
function cabecalho({ espaco, titulo, info, h1Attrs, voltar, trilha, codigo, meta, lead, acoes, secoes } = {}){
  const topo = trilha?.length
    ? `<nav class="trilha" aria-label="Trilha">${trilha.map(([l, h]) => h ? `<a href="${h}">${esc(l)}</a>` : `<span aria-current="page">${esc(l)}</span>`).join('')}</nav>`
    : voltar ? `<a class="cab-voltar" href="${voltar[1]}" data-voltar><span class="s" aria-hidden="true">←</span>${esc(voltar[0])}</a>` : '';
  const lista = [].concat(acoes || []).filter(Boolean);
  const acs = lista.length ? `<div class="cab-acoes">${lista.join('')}</div>` : '';
  const linhaMeta = [codigo ? `<span class="cab-cod">${esc(codigo)}</span>` : '', ...[].concat(meta || [])].filter(Boolean);
  return `<header class="cab">${topo}${espaco ? `<span class="eyebrow">${esc(espaco)}</span>` : ''}
    <div class="cab-linha">${info ? '<div class="n-tit">' : ''}<h1${h1Attrs ? ' ' + h1Attrs : ''}>${esc(titulo || '')}</h1>${info ? UI.info(info, titulo) + '</div>' : ''}${acs}</div>
    ${linhaMeta.length ? `<div class="cab-meta">${linhaMeta.join('')}</div>` : ''}
    ${lead ? `<p class="cab-lead">${lead}</p>` : ''}</header>${secoes || ''}`;
}
/* os módulos antigos passam títulos já escapados; cabecalho() escapa de novo, então desfaz antes */
function ferramentas({ busca, filtros, total, acoes } = {}){
  const b = busca ? `<div class="fld busca"><label for="${busca.id}">${esc(busca.rotulo || 'Buscar')}</label>
    <input id="${busca.id}" type="search" value="${esc(busca.valor || '')}" placeholder="${esc(busca.exemplo || '')}" oninput="${busca.oninput || ''}" autocomplete="off"></div>` : '';
  const t = total == null ? '' : `<span class="total" aria-live="polite"><b>${total}</b> ${total === 1 ? 'resultado' : 'resultados'}</span>`;
  return `<div class="ferramentas">${b}${filtros || ''}${t}${acoes || ''}</div>`;
}
/* O: a coluna principal e a lateral (SpecList, relações) */
const spec = pares => `<dl class="spec">${pares.filter(Boolean).map(([k, v, num]) =>
  `<div><dt>${esc(k)}</dt><dd${num ? ' class="num"' : ''}>${v == null || v === '' ? '—' : v}</dd></div>`).join('')}</dl>`;
/* F: etapas (progresso, nunca SectionNav), corpo e a barra presa embaixo */
function etapas(lista, atual, hrefDe){
  const i = lista.findIndex(([k]) => k === atual);
  return `<ol class="etapas" aria-label="Etapas">${lista.map(([k, l], n) => {
    const c = n < i ? 'feita' : n === i ? 'atual' : '';
    const dentro = `<span class="n">${String(n + 1).padStart(2, '0')}</span><span class="t">${esc(l)}</span>`;
    return `<li class="${c}">${hrefDe ? `<a href="${hrefDe(k)}"${n === i ? ' aria-current="step"' : ''}>${dentro}</a>` : `<span class="r"${n === i ? ' aria-current="step"' : ''}>${dentro}</span>`}</li>`;
  }).join('')}</ol>`;
}
/* FilterBar (.fb do neuro.css): um botão por grupo abre a lista; OU dentro
   do grupo, E entre grupos; o que está ativo aparece embaixo como tag
   removível. Um grupo com unico:true escolhe um valor só (e fecha).
   grupos: [{ k, rot, ops:[[valor, rótulo]], sel:[valores], unico }];
   aoMudar(k, valores) recebe cada mudança; antes vai no começo da linha. */
const estado = {
  carregando: forma => forma === 'lista'
    ? `<div class="skel-linhas aparece" aria-busy="true" aria-label="Carregando">${'<div class="skel skel-linha"></div>'.repeat(6)}</div>`
    : `<div class="carregando aparece" aria-busy="true"><span class="spin"></span> Carregando…</div>`,
  vazio: ({ texto, acao }) => `<div class="vazio"><p>${esc(texto)}</p>${acao || ''}</div>`,
  erro: ({ texto, acao }) => `<div class="aviso-box err estado-erro" role="alert"><span>${esc(texto)}</span>${acao || ''}</div>`
};

/* ---------------- dica ----------------
   A instrução que precisa existir mora num ícone de informação, não no
   corpo da tela. O texto abre num balão só (#dica-pop), posicionado
   pela casca para nunca sair da janela. */
function dica(texto, rotulo){
  return `<button type="button" class="dica" aria-label="${esc(rotulo || 'Informação')}"
    data-dica="${esc(texto)}">${ic('info')}</button>`;
}
const MD_ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const MD_SEP  = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const MD_COD  = /\b(NRO-[A-Z]{3}-\d{3}(?:-\d+)?|POST-\d+|EXT-\d+|(?:BUG|SUG)-\d+|[A-Z][A-Z0-9]{1,5}-\d+)\b/g;
const mdIndent = l => l.match(/^\s*/)[0].replace(/\t/g, '    ').length;
const mdInicioDeBloco = l => /^\s*(```|~~~)/.test(l) || /^\s{0,3}#{1,6}\s/.test(l) || /^\s{0,3}>/.test(l)
  || MD_ITEM.test(l) || /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l);
/* o nome curto de quem se menciona: o primeiro e o último */
const rotuloMencao = m => { const ps = String(m?.nome || '').split(/\s+/).filter(Boolean);
  return ps.length > 1 ? ps[0] + ' ' + ps[ps.length - 1] : (ps[0] || ''); };
const mdHref = u => { u = String(u || '').trim();
  return /^#\/[\w\-/.%]*$/.test(u) || /^https?:\/\/[^\s<>"]+$/i.test(u) || /^mailto:[^\s<>"]+$/i.test(u) ? u : null; };
const mdEnfase = t => t
  .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
  .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
  .replace(/(^|[^*\w])\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>')
  .replace(/(^|[^_\w])_(?=[^\s_])([^_]*?[^\s_])_(?![\w_])/g, '$1<em>$2</em>')
  .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
function mdLink(texto, url){
  const h = mdHref(url);
  /* link que o portal não abre (javascript:, data:…) fica como texto */
  if (!h) return esc(texto) + (url && url !== texto ? ` (${esc(url)})` : '');
  const fora = !h.startsWith('#/');
  return `<a href="${esc(h)}"${fora ? ' target="_blank" rel="noopener"' : ''}>${mdEnfase(esc(texto))}</a>`;
}
/* os códigos que o SOMA dá às coisas (PADROES § 5), como link. Os de
   quadro (ORT-14) só com prefixo que existe: COVID-19 continua texto. */
function mdCodigo(x){
  const a = (href, t) => `<a class="md-cod" href="${href}">${t || x}</a>`;
  let m;
  /* no Studio, só o POST-N é daqui; o resto mora no SOMA */
  if ((m = x.match(/^NRO-TRE-(\d{3,})$/))) return a(SOMA_URL + '#/treinamentos/' + x);
  if (/^NRO-/.test(x)) return a(SOMA_URL + '#/arquivos/' + x);
  if (/^POST-/.test(x)) return a('#/' + x);
  if (/^EXT-/.test(x)) return a(SOMA_URL + '#/servicos/eventos/' + x);
  if ((m = x.match(/^(?:BUG|SUG)-(\d+)$/))) return a(SOMA_URL + '#/versoes/comentarios/' + m[1]);
  if (/^TRB-\d+$/.test(x)) return a(SOMA_URL + '#/projetos/' + x);
  const pf = x.split('-')[0];
  return (state.grupos || []).some(g => g.prefixo === pf) ? a(SOMA_URL + '#/atividades/card/' + x) : x;
}
function mdMencoes(t, mencoes){
  const lista = (mencoes || []).filter(m => m?.nome);
  if (!lista.length) return t;
  const eu = state.perfil?.registro;
  const alvos = lista.flatMap(m => [...new Set([m.nome, rotuloMencao(m)])].map(r => ({ r: esc(r), m })))
    .sort((a, b) => b.r.length - a.r.length);
  const rx = new RegExp('@(' + alvos.map(a => a.r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}\\p{N}])', 'gu');
  return t.replace(rx, (x, nome) => {
    const m = alvos.find(y => y.r === nome).m;
    return `<a class="mencao${m.registro === eu ? ' eu' : ''}" href="${SOMA_URL}#/equipe/${m.registro}">@${nome}</a>`;
  });
}
function mdInline(s, op){
  const ph = [], guarda = h => { ph.push(h); return `\u0000${ph.length - 1}\u0000`; };
  let t = String(s || '');
  t = t.replace(/``\s?(.+?)\s?``|`([^`]+)`/g, (_, d, c) => guarda(`<code>${esc(d ?? c)}</code>`));
  t = t.replace(/\[([^\]]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (_, tx, url) => guarda(mdLink(tx, url)));
  t = t.replace(/<(https?:\/\/[^>\s]+)>/g, (_, u) => guarda(mdLink(u, u)));
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s<)]*[^\s<).,;:!?'"])/g, (_, pre, u) => pre + guarda(mdLink(u, u)));
  t = mdMencoes(mdEnfase(esc(t)), op?.mencoes);
  t = t.replace(MD_COD, mdCodigo);
  return t.replace(/\u0000(\d+)\u0000/g, (_, n) => ph[+n]);
}
function md(src, op){
  const L = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < L.length){
    const l = L[i];
    let m;
    if (!l.trim()){ i++; continue; }
    if ((m = l.match(/^\s*(```+|~~~+)\s*([\w-]*)\s*$/))){
      const cerca = m[1], corpo = [];
      const fecha = x => { const f = x.trim().match(/^(`{3,}|~{3,})\s*$/); return f && f[1][0] === cerca[0] && f[1].length >= cerca.length; };
      i++;
      while (i < L.length && !fecha(L[i])){ corpo.push(L[i]); i++; }
      i++;
      out.push(`<pre><code>${esc(corpo.join('\n'))}</code></pre>`);
      continue;
    }
    if ((m = l.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/))){
      const n = Math.min(5, m[1].length + 2);   /* # vira h3: o h1 e o h2 são da tela */
      out.push(`<h${n}>${mdInline(m[2], op)}</h${n}>`); i++; continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)){ out.push('<hr>'); i++; continue; }
    if (/^\s{0,3}>/.test(l)){
      const q = [];
      while (i < L.length && /^\s{0,3}>/.test(L[i])){ q.push(L[i].replace(/^\s{0,3}>\s?/, '')); i++; }
      out.push(`<blockquote>${md(q.join('\n'), op)}</blockquote>`);
      continue;
    }
    if (l.includes('|') && L[i + 1] != null && MD_SEP.test(L[i + 1])){
      const cel = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
      const cab = cel(l), alin = cel(L[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : '');
      i += 2;
      const linhas = [];
      while (i < L.length && L[i].includes('|') && L[i].trim()){ linhas.push(cel(L[i])); i++; }
      const td = (tag, c, k) => `<${tag}${alin[k] ? ` style="text-align:${alin[k]}"` : ''}>${mdInline(c, op)}</${tag}>`;
      out.push(`<div class="md-tabela"><table><thead><tr>${cab.map((c, k) => td('th', c, k)).join('')}</tr></thead>
        <tbody>${linhas.map(r => `<tr>${cab.map((_, k) => td('td', r[k] || '', k)).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (MD_ITEM.test(l)){ const r = mdLista(L, i, op); out.push(r.html); i = r.fim; continue; }
    const p = [];
    while (i < L.length && L[i].trim() && (!p.length || !mdInicioDeBloco(L[i]))){ p.push(L[i]); i++; }
    out.push(`<p>${p.map(x => mdInline(x.trim(), op)).join('<br>')}</p>`);
  }
  return out.join('\n');
}
function mdLista(L, i, op){
  const m0 = L[i].match(MD_ITEM), ind0 = mdIndent(m0[1]), ord = /\d/.test(m0[2]);
  const desloc = ind0 + m0[2].length + 1;
  const itens = [];
  let atual = null;
  while (i < L.length){
    const l = L[i], m = l.match(MD_ITEM);
    if (m && mdIndent(m[1]) === ind0 && /\d/.test(m[2]) === ord){ atual = [m[3]]; itens.push(atual); i++; continue; }
    if (!l.trim()){
      const prox = L[i + 1], mp = prox != null ? prox.match(MD_ITEM) : null;
      if (prox != null && prox.trim() && (mdIndent(prox) > ind0 || (mp && mdIndent(mp[1]) === ind0 && /\d/.test(mp[2]) === ord))){
        atual.push(''); i++; continue;
      }
      break;
    }
    if (mdIndent(l) > ind0){ atual.push(l.replace(/\t/g, '    ').slice(Math.min(mdIndent(l), desloc))); i++; continue; }
    if (!mdInicioDeBloco(l) && atual[atual.length - 1].trim()){ atual.push(l.trim()); i++; continue; }
    break;
  }
  const lis = itens.map(it => {
    let cls = '';
    const t0 = it[0].match(/^\[( |x|X)\]\s+(.*)$/);
    if (t0){ cls = t0[1] === ' ' ? 'tarefa' : 'tarefa feita'; it[0] = t0[2]; }
    let h = md(it.join('\n'), op);
    const soUm = h.match(/^<p>([\s\S]*?)<\/p>/);
    if (soUm && !it.some(x => !x.trim())) h = soUm[1] + h.slice(soUm[0].length);
    return `<li${cls ? ` class="${cls}"` : ''}>${h}</li>`;
  }).join('');
  const inicio = ord ? parseInt(m0[2], 10) : 1;
  return { html: ord ? `<ol${inicio !== 1 ? ` start="${inicio}"` : ''}>${lis}</ol>` : `<ul>${lis}</ul>`, fim:i };
}
/* A barra de um campo de Markdown: negrito, itálico, lista, tarefa,
   link e código, sobre a seleção do textarea. */
const grupoPorNome = n  => (state.grupos || []).find(g => g.nome === n) || null;
/* trainee é quem tem o cargo Trainee (2.19.1, sem coluna nova): uma regra
   só, para o chip aparecer igual no quadro, na ficha e no organograma */
const grupoPorId   = id => (state.grupos || []).find(g => g.id === id) || null;
/* O grupo e os de cima, até a raiz. state.grupos só tem os ativos, então
   um grupo desativado no caminho interrompe a subida — como no banco. */
function gruposAcima(g){
  const out = [], vistos = new Set();
  for (let x = g; x && !vistos.has(x.id); x = grupoPorId(x.pai_id)){ vistos.add(x.id); out.push(x); }
  return out;
}
/* Os nomes dos grupos de uma pessoa, contando os herdados. */
function gruposEfetivos(m){
  const s = new Set();
  (m?.grupos || []).forEach(n => { s.add(n); gruposAcima(grupoPorNome(n)).forEach(g => s.add(g.nome)); });
  return s;
}
/* Por onde a pessoa chegou ao grupo: o próprio nome, se está nele pela
   ficha; senão, o grupo da ficha que fica abaixo dele. */
const STUDIO_STATUS = [
  ['ideia',     'Ideias',               'Esboços sem data: às vezes só uma frase e o tipo de publicação'],
  ['producao',  'Em produção',          'A arte e a legenda sendo feitas'],
  ['aprovacao', 'Em aprovação',         'Esperando o grupo aprovador'],
  ['pronta',    'Pronta para publicar', 'Aprovada; publicar na data marcada'],
  ['publicada', 'Publicada',            'No ar, com o link']
];
const STUDIO_REDES = {
  instagram:{ l:'Instagram', s:'IG',  c:'#E1306C', legenda:2200 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  linkedin: { l:'LinkedIn',  s:'IN',  c:'#3B8FE0', legenda:3000 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  youtube:  { l:'YouTube',   s:'YT',  c:'#FF4E45', legenda:5000 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  tiktok:   { l:'TikTok',    s:'TT',  c:'#25F4EE', legenda:2200 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  x:        { l:'X',         s:'X',   c:'#B8C2BE', legenda:280 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  facebook: { l:'Facebook',  s:'FB',  c:'#4C8DF6', legenda:63206 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  whatsapp: { l:'WhatsApp',  s:'WA',  c:'#25D366', legenda:0 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  site:     { l:'Site',      s:'WEB', c:'#CEDC00', legenda:0 } // auditar: ok, cor de dado ou de canvas, precisa ser literal
};
/* o formato da publicação — o que ela é na rede, não o tamanho da arte */
const STUDIO_FORMATOS = {
  imagem:'Imagem única', carrossel:'Carrossel', stories:'Stories', reels:'Reels / vídeo curto',
  documento:'Documento (PDF)', video:'Vídeo', texto:'Só texto, sem imagem', peca_video:'Peça para vídeo'
};
/* os pilares: por que publicar. Classificação dos blogs de conteúdo
   (educar, entreter, inspirar, conectar, convencer), com "convencer"
   dito do jeito da equipe — convidar — e o institucional, que para um
   laboratório é metade do que se publica */
const STUDIO_PILARES = {
  educar:        ['Educar',        'Ensina algo: como funciona, dicas, o que a pesquisa descobriu', '#7FA7F2'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  inspirar:      ['Inspirar',      'Frases, histórias, datas que movem, depoimentos',               '#A78BFA'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  conectar:      ['Conectar',      'Gente: aniversários, boas-vindas, bastidores, parceiros',       '#2DD4BF'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  entreter:      ['Entreter',      'Enquetes, perguntas, desafios, o lado leve da equipe',          '#F5C36A'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  institucional: ['Institucional', 'Na mídia, conquistas, projetos, artigos, avisos',               '#CEDC00'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  convidar:      ['Convidar',      'Eventos, vagas, inscrições: pede uma ação',                     '#4ADE97'] // auditar: ok, cor de dado ou de canvas, precisa ser literal
};
/* o que é a publicação. O id é também o modelo que o criador abre. */
const STUDIO_TIPOS = [
  ['publicacao',   'Publicação com foto',     'educar',        'imagem'],
  ['na_midia',     'Na mídia',                'institucional', 'imagem'],
  ['projeto',      'Projeto em foco',         'educar',        'carrossel'],
  ['aniversario',  'Aniversário',             'conectar',      'imagem'],
  ['parabens',     'Parabéns a parceiros',    'conectar',      'imagem'],
  ['boas_vindas',  'Boas-vindas',             'conectar',      'imagem'],
  ['conquista',    'Conquista',               'institucional', 'imagem'],
  ['evento',       'Evento',                  'convidar',      'imagem'],
  ['aviso',        'Aviso',                   'institucional', 'imagem'],
  ['frase',        'Frase',                   'inspirar',      'imagem'],
  ['dado',         'Dado / número',           'educar',        'imagem'],
  ['bastidores',   'Bastidores',              'conectar',      'imagem'],
  ['dicas',        'Carrossel educativo',     'educar',        'carrossel'],
  ['vaga',         'Vaga e processo seletivo','convidar',      'carrossel'],
  ['artigo',       'Artigo publicado',        'institucional', 'imagem'],
  ['agradecimento','Agradecimento',           'conectar',      'imagem'],
  ['data',         'Data comemorativa',       'inspirar',      'imagem'],
  ['depoimento',   'Depoimento',              'inspirar',      'imagem'],
  ['enquete',      'Enquete e perguntas',     'entreter',      'stories'],
  ['thumbnail',    'Thumbnail de vídeo',      'institucional', 'peca_video'],
  ['encerramento', 'Tela de encerramento',    'convidar',      'peca_video'],
  ['barra_nome',   'Barra de nome',           'institucional', 'peca_video'],
  ['cartela',      'Cartela de título',       'institucional', 'peca_video'],
  /* 1.4.0 */
  ['mascaras',     'Máscara com foto',        'educar',        'imagem'],
  ['sequencia_stories','Sequência de stories','educar',        'stories'],
  ['pergunta',     'Caixinha de pergunta',    'entreter',      'stories'],
  ['contagem',     'Contagem regressiva',     'convidar',      'stories'],
  ['destaque',     'Capa de destaque',        'institucional', 'stories'],
  ['mito_verdade', 'Mito ou verdade',         'educar',        'carrossel'],
  ['a_ou_b',       'A ou B',                  'educar',        'imagem'],
  ['linha_tempo',  'Linha do tempo',          'educar',        'carrossel'],
  ['termo',        'Termo da semana',         'educar',        'imagem'],
  ['checklist',    'Checklist',               'educar',        'imagem'],
  ['problema_solucao','Problema e solução',   'educar',        'carrossel'],
  ['grafico',      'Dado com gráfico',        'educar',        'imagem'],
  ['ficha_projeto','Ficha técnica do projeto','institucional', 'imagem'],
  ['equipe_projeto','A equipe do projeto',    'conectar',      'imagem'],
  ['citacao_artigo','Citação de artigo',      'institucional', 'imagem'],
  ['agenda_semana','Agenda da semana',        'convidar',      'stories'],
  ['resultado',    'Resultado da seleção',    'conectar',      'imagem'],
  ['kit_reels',    'Kit de Reels',            'entreter',      'reels'],
  ['livre',        'Livre',                   '',              'imagem']
];
const studioTipo = id => STUDIO_TIPOS.find(t => t[0] === id) || null;

/* ---------------- módulos sob demanda ---------------- */
/* O plano do membro mora neste arquivo. O resto — quadro, operações,
   painel do Depto. de Pessoal, relatórios, seleção — desce em <script>
   só quando alguém abre a rota, e uma vez só por sessão.

   Script clássico, não módulo ES, de propósito: o código usa
   onclick="…" em toda parte e isso depende de escopo global. Assim
   cada módulo migra recortado do SOMA, sem reescrever os handlers.

   Vale o mesmo para as bibliotecas pesadas (xlsx, jsPDF): quem as puxa
   é o módulo que precisa delas — não todo mundo, em todo login. */
const LINK_REDE = { instagram:'https://www.instagram.com/', youtube:'https://www.youtube.com/@',
                    tiktok:'https://www.tiktok.com/@', x:'https://x.com/' };
function linkDaConta(k, cfg = state.studioCfg){
  const l = String(cfg?.links?.[k] || '').trim();
  if (/^https?:\/\/\S+$/i.test(l)) return l;
  const u = String(cfg?.contas?.[k] || '').trim();
  if (/^https?:\/\/\S+$/i.test(u)) return u;
  if (k === 'site' && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u)) return 'https://' + u;
  if (LINK_REDE[k] && /^@?[\w.]+$/.test(u)) return LINK_REDE[k] + u.replace(/^@/, '');
  return '';
}
/* a pessoa logada está (contando subgrupos) em algum destes grupos?
   O Studio e os treinamentos perguntam por aqui */
function estouEmAlgum(ids){
  const eu = state.membros.find(m => m.registro === state.perfil?.registro);
  const meus = gruposEfetivos(eu);
  return (ids || []).some(id => meus.has(grupoPorId(id)?.nome));
}
function filtrarSimples(lista, termo, max){
  if (!termo) return lista.slice(0, max);
  const q = norm(termo);
  return lista
    .map(x => ({ x, p: pontuar(norm([x.codigo, x.titulo, x.sub].filter(Boolean).join(' ')), q) }))
    .filter(r => r.p > 0)
    .sort((a,b) => b.p - a.p)
    .slice(0, max).map(r => r.x);
}
function pontuar(alvo, q){
  if (alvo.startsWith(q)) return 100;
  if (alvo.includes(' ' + q)) return 60;   // começo de palavra
  if (alvo.includes(q)) return 30;
  return 0;
}
function abreModal(html, tamanho, persistente){
  const m = $('#modal');
  m.innerHTML = html;
  m.classList.toggle('larga', tamanho === true || tamanho === 'largo');
  m.classList.toggle('imensa', tamanho === 'imenso');
  m.dataset.persistente = persistente ? '1' : '';
  const t = m.querySelector('h1,h2,h3'); if (t){ t.id ||= 'modal-t'; m.setAttribute('aria-labelledby', t.id); } else m.removeAttribute('aria-labelledby');
  m.classList.add('open'); if (!m.open) m.showModal(); NRO.focoNaJanela?.(m); m.scrollTop = 0;
}
function fechaModal(){ const m = $('#modal'); if (m.open) m.close(); m.classList.remove('open'); m.dataset.persistente = ''; }
/* Clicar fora fecha — menos quando o modal guarda trabalho digitado. Aí
   avisa, em vez de ignorar em silêncio: ignorar sem dizer nada parece
   defeito. */
function fecharPeloVeu(){
  if ($('#modal').dataset.persistente) return toast('Use Cancelar para fechar sem salvar.');
  fechaModal();
}
(() => {
  const m = $('#modal'); if (!m) return; let baixou = false;
  const fora = e => { const r = m.getBoundingClientRect(); return e.target === m && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  m.addEventListener('pointerdown', e => { baixou = fora(e); });
  m.addEventListener('click', e => { if (baixou && fora(e)) fecharPeloVeu(); });
  m.addEventListener('cancel', e => { e.preventDefault(); fecharPeloVeu(); });
  m.addEventListener('close', () => m.classList.remove('open'));
})();

/* ============================================================
   INÍCIO
   Os avisos, o que espera a sua ação, a sua semana (a agenda e o que
   tem data: tarefas, publicações, treinamentos), o placar do LABBIO e
   as suas tarefas. Na coluna da direita, os links úteis (Administração
   › Links úteis) e o que você abriu por último neste navegador.
   ============================================================ */
const DIAS_SEMANA = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const MESES_LONGOS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const _calReg = {};
function inicioDaSemana(d){ const x = new Date(d); x.setHours(12,0,0,0); x.setDate(x.getDate() - (isoDow(x) - 1)); return x; }
function calMesHTML({ chave, ano, mes, itens = [], max = 3 }){
  const primeiro = new Date(ano, mes, 1, 12);
  const ini = inicioDaSemana(primeiro);
  const hoje = hojeISO();
  const porDia = {};
  itens.forEach(it => {
    const fim = it.ate && it.ate > it.de ? it.ate : it.de;
    for (let d = dataHora(it.de, 12*60); isoDia(d) <= fim; d.setDate(d.getDate() + 1)){
      const k = isoDia(d); (porDia[k] ||= []).push({ ...it, _meio: k !== it.de, _segue: k !== fim });
      if (Object.keys(porDia).length > 400) break;
    }
  });
  let cels = '';
  for (let i = 0; i < 42; i++){
    const d = new Date(ini); d.setDate(ini.getDate() + i);
    const k = isoDia(d), fora = d.getMonth() !== mes;
    const lista = (porDia[k] || []).sort((a, b) => (a.hora ? 1 : 0) - (b.hora ? 1 : 0) || String(a.hora||'').localeCompare(String(b.hora||'')));
    const vis = lista.slice(0, max);
    cels += `<div class="calm-cel${fora ? ' fora' : ''}${k === hoje ? ' hoje' : ''}${isoDow(d) > 5 ? ' fds' : ''}" data-dia="${k}">
      <button type="button" class="calm-n" data-dia-n="${k}" aria-label="${d.getDate()} de ${MESES_LONGOS[d.getMonth()]}">${d.getDate()}</button>
      ${vis.map(it => `<button type="button" class="calm-chip${it.classe ? ' ' + it.classe : ''}${it._meio ? ' meio' : ''}${it._segue ? ' segue' : ''}"
          style="--cc:${esc(it.cor || 'var(--idle)')}" data-i="${esc(it.id)}"${it.arrasta ? ' draggable="true"' : ''}
          title="${esc((it.hora ? it.hora + ' ' : '') + it.titulo + (it.dica ? ', ' + it.dica : ''))}">${it.hora && !it._meio ? `<span class="h">${esc(it.hora)}</span>` : ''}${
            it.pontos?.length ? `<span class="calm-pts">${it.pontos.map(c => `<i style="background:${esc(c)}"></i>`).join('')}</span>` : ''}${esc(it.titulo)}</button>`).join('')}
      ${lista.length > max ? `<button type="button" class="calm-mais" data-dia-n="${k}">+${lista.length - max}</button>` : ''}
    </div>`;
  }
  return `<div class="calm" data-cal="${esc(chave)}">
    <div class="calm-cab">${DIAS_SEMANA.map((d, i) => `<span class="${i > 4 ? 'fds' : ''}">${d}</span>`).join('')}</div>
    <div class="calm-grade">${cels}</div></div>`;
}
function calMesLigar(chave, acoes){
  const el = document.querySelector(`.calm[data-cal="${chave}"]`); if (!el) return;
  _calReg[chave] = acoes;
  el.addEventListener('click', e => {
    const chip = e.target.closest('.calm-chip');
    if (chip){ acoes.item?.(chip.dataset.i, e); return; }
    const n = e.target.closest('[data-dia-n]');
    if (n){ acoes.dia?.(n.dataset.diaN, e, true); return; }
    const cel = e.target.closest('.calm-cel');
    if (cel) acoes.dia?.(cel.dataset.dia, e, false);
  });
  if (!acoes.soltar) return;
  el.addEventListener('dragstart', e => { const c = e.target.closest('.calm-chip'); if (c){ e.dataTransfer.setData('text/plain', c.dataset.i); e.dataTransfer.effectAllowed = 'move'; c.classList.add('mov'); } });
  el.addEventListener('dragend', e => { e.target.closest?.('.calm-chip')?.classList.remove('mov'); el.querySelectorAll('.sobre').forEach(x => x.classList.remove('sobre')); });
  el.addEventListener('dragover', e => { const cel = e.target.closest('.calm-cel'); if (cel){ e.preventDefault(); el.querySelectorAll('.sobre').forEach(x => x !== cel && x.classList.remove('sobre')); cel.classList.add('sobre'); } });
  el.addEventListener('drop', e => { const cel = e.target.closest('.calm-cel'); if (!cel) return; e.preventDefault(); cel.classList.remove('sobre');
    const id = e.dataTransfer.getData('text/plain'); if (id) acoes.soltar(id, cel.dataset.dia); });
}

/* ============================================================
   CHECK-IN pelo QR da entrada
   O quiosque aponta para membro.neurodynamics.dev/?t=<token>.
   Se ninguém estiver logado, o portal guarda o token, pede o
   login e registra logo depois.
   ============================================================ */

/* o balão das dicas (a casca do SOMA: um só, #dica-pop, posicionado para
   nunca sair da janela) */
const _dica = { alvo:null, fixo:false };
function mostrarDica(bt, fixo){
  let pop = document.getElementById('dica-pop');
  if (!pop){ pop = document.createElement('div'); pop.id = 'dica-pop'; pop.setAttribute('role', 'tooltip'); document.body.appendChild(pop); }
  pop.textContent = bt.dataset.dica || '';
  pop.hidden = false; _dica.alvo = bt; _dica.fixo = !!fixo;
  bt.setAttribute('aria-describedby', 'dica-pop');
  const r = bt.getBoundingClientRect(), w = Math.min(300, innerWidth - 32);
  pop.style.maxWidth = w + 'px';
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = r.left + r.width / 2 - pw / 2; x = Math.max(16, Math.min(x, innerWidth - pw - 16));
  let y = r.bottom + 8; if (y + ph > innerHeight - 12) y = Math.max(12, r.top - ph - 8);
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
function esconderDica(){
  const pop = document.getElementById('dica-pop'); if (pop) pop.hidden = true;
  if (_dica.alvo) _dica.alvo.removeAttribute('aria-describedby');
  _dica.alvo = null; _dica.fixo = false;
}
document.addEventListener('mouseover', e => { const b = e.target.closest?.('.dica'); if (b && !_dica.fixo) mostrarDica(b); });
document.addEventListener('mouseout',  e => { const b = e.target.closest?.('.dica'); if (b && !_dica.fixo && !b.contains(e.relatedTarget)) esconderDica(); });
document.addEventListener('focusin',   e => { const b = e.target.closest?.('.dica'); if (b) mostrarDica(b); });
document.addEventListener('focusout',  e => { if (e.target.closest?.('.dica')) esconderDica(); });
document.addEventListener('click', e => {
  const b = e.target.closest?.('.dica');
  if (b){ e.preventDefault(); e.stopPropagation(); (_dica.alvo === b && _dica.fixo) ? esconderDica() : mostrarDica(b, true); return; }
  if (_dica.fixo) esconderDica();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && _dica.alvo) esconderDica(); });

export {
  FOTOS_BASE,
  DIAS_LB,
  falha,
  fmtDT,
  confirma,
  copiar,
  MOTIVO_RPC,
  motivoRPC,
  $,
  esc,
  norm,
  toast,
  hojeISO,
  fmtD,
  primeiroNome,
  isoDia,
  isoDow,
  maiuscula,
  dataHora,
  primeirasLetras,
  MES_CURTO,
  nomeDe,
  FOTO_EXTS,
  fotoErro,
  avatarFoto,
  temFoto,
  ICONS,
  ic,
  ibtn,
  navNivel1,
  navNivel2,
  cabecalho,
  ferramentas,
  spec,
  etapas,
  estado,
  dica,
  MD_ITEM,
  MD_SEP,
  MD_COD,
  mdIndent,
  mdInicioDeBloco,
  rotuloMencao,
  mdHref,
  mdEnfase,
  mdLink,
  mdCodigo,
  mdMencoes,
  mdInline,
  md,
  mdLista,
  grupoPorNome,
  grupoPorId,
  gruposAcima,
  gruposEfetivos,
  STUDIO_STATUS,
  STUDIO_REDES,
  STUDIO_FORMATOS,
  STUDIO_PILARES,
  STUDIO_TIPOS,
  studioTipo,
  LINK_REDE,
  linkDaConta,
  estouEmAlgum,
  filtrarSimples,
  pontuar,
  abreModal,
  fechaModal,
  fecharPeloVeu,
  DIAS_SEMANA,
  MESES_LONGOS,
  _calReg,
  inicioDaSemana,
  calMesHTML,
  calMesLigar,
  mostrarDica,
  esconderDica
};
