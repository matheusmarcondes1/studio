/* ============================================================
   MÓDULO · STUDIO — o planejamento do conteúdo digital
   O quadro das publicações (ideia → produção → aprovação → pronta
   → publicada), o calendário da conta, as ideias soltas, a página
   de cada publicação — com o plano, a arte para baixar, a
   aprovação e o histórico — e as configurações: quem entra, quem
   aprova, as contas e os recursos de imagem.

   O criador (a arte) é outro módulo, mod-criador.js, que este
   carrega antes de abrir a tela dele.

   Rotas (no Studio, studio.neurodynamics.dev, sem o prefixo /studio
   que tinham no SOMA; src/nucleo/casca.ts decide quem desenha):
     #/quadro                o quadro
     #/calendario            o mês, com o que sai em cada dia
     #/ideias                as ideias soltas, e a captura rápida
     #/criar[/<modelo>]      o criador (mod-criador)
     #/modelos               a galeria dos modelos (mod-criador)
     #/banco                 o banco de imagens (mod-fotos)
     #/POST-14               uma publicação
     #/POST-14/arte          a arte dela, no criador
     #/config[/<aba>]        acesso, contas, integrações, recursos

   Precisa da migração db/v23_studio.sql.

   Depende da casca para: sb, $, esc, norm, state, toast, abreModal,
   fechaModal, fmtD, fmtDT, ic, ibtn, confirma, falha, motivoRPC,
   avatarFoto, nomeDe, primeiroNome, copiar, carregarModulo,
   carregarLib, registrarBusca, filtrarSimples, can, grupoPorId,
   gruposEfetivos, carregarStudioConfig, podeStudio,
   podeAprovarStudio, STUDIO_STATUS, STUDIO_REDES, STUDIO_FORMATOS,
   STUDIO_PILARES, STUDIO_TIPOS, studioTipo, MES_CURTO, DIAS_LB,
   calMesHTML, calMesLigar, MESES_LONGOS, maiuscula, isoDia, dataHora, dica,
   linkDaConta.
   ============================================================ */

const studioM = { pubs:[], aprov:[], erro:null, lembrou:false, urls:{},
  filtro:{ rede:'', quem:'', q:'' }, verPublicadas:false,
  cal:{ ano:new Date().getFullYear(), mes:new Date().getMonth() }, pilar:'',
  recursos:null, imprensa:null, arrastando:null };

const ST_COLUNAS = STUDIO_STATUS.map(s => s[0]);
const ST_COR_STATUS = { ideia:'var(--dim)', producao:'var(--info)', aprovacao:'var(--warn)', pronta:'var(--syn-borda)', publicada:'var(--ok)', arquivada:'var(--dim)' };
const stRotStatus = s => STUDIO_STATUS.find(x => x[0] === s)?.[1] || (s === 'arquivada' ? 'Arquivada' : s);
const stEu = () => state.perfil?.registro;
const stMin = () => state.studioCfg?.aprovacoes_minimas || 1;

/* ---------------- dados ---------------- */
const ST_COLS = 'id,numero,codigo,titulo,status,modelo,categoria,pilar,redes,formato,data_publicacao,responsavel,criado_por,'
  + 'imagens,versao,enviado_por,enviado_em,aprovado_em,link,publicado_em,colaboradores,criado_em,atualizado_em';
async function stCarregar(){
  const [p, a, destinos] = await Promise.all([
    sb.from('studio_publicacoes').select(ST_COLS).order('data_publicacao', { ascending:true }),
    sb.from('studio_aprovacoes').select('publicacao_id,versao,registro,nome,decisao,criado_em'),
    sb.from('studio_destinos').select('*')
  ]);
  if (p.error){ studioM.erro = p.error; return false; }
  studioM.erro = null;
  studioM.pubs = p.data || [];
  studioM.aprov = a.data || [];
  studioM.destinos = destinos.error ? null : destinos.data || [];
  /* o lembrete da véspera: se o pg_cron não estiver ligado, quem abre o
     Studio dispara (a função é idempotente) */
  if (!studioM.lembrou){ studioM.lembrou = true; sb.rpc('studio_lembretes').then(() => {}, () => {}); }
  return true;
}
const stAprovacoes = p => studioM.aprov.filter(a => a.publicacao_id === p.id && a.versao === p.versao && a.decisao === 'aprovada');
const stEsperaMim = p => p.status === 'aprovacao' && podeAprovarStudio() && p.enviado_por !== stEu()
  && !stAprovacoes(p).some(a => a.registro === stEu());
/* links assinados das artes, guardados por uma hora */
async function stUrls(caminhos){
  const agora = Date.now();
  const faltam = [...new Set(caminhos.filter(c => c && !(studioM.urls[c]?.ate > agora)))];
  if (faltam.length){
    const { data } = await sb.storage.from('studio').createSignedUrls(faltam, 3600).catch(() => ({ data:null })) || {};
    (data || []).forEach(d => { if (d.signedUrl) studioM.urls[d.path] = { url: d.signedUrl, ate: agora + 3500e3 }; });
  }
  return c => studioM.urls[c]?.url || '';
}
function stQuando(iso, curto){
  if (!iso) return '';
  const d = new Date(iso);
  const dia = d.toLocaleDateString('pt-BR', curto ? { day:'2-digit', month:'2-digit' } : { weekday:'short', day:'2-digit', month:'short' }).replace('.', '');
  return `${dia}, ${d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' })}`;
}
const stAtrasada = p => p.data_publicacao && !['publicada', 'arquivada'].includes(p.status) && new Date(p.data_publicacao) < new Date();
const stRedesHTML = redes => (redes || []).map(r => { const x = STUDIO_REDES[r];
  return x ? `<span class="st-rede" style="--c:${x.c}" title="${esc(x.l)}">${esc(x.s)}</span>` : ''; }).join('');

/* ---------------- a rota ---------------- */
async function pageStudio(sub, sub2){
  if (sub === 'criar' || sub === 'modelos'){
    $('#main').innerHTML = '<div class="carregando"><span class="spin"></span> Abrindo o criador…</div>';
    try { await carregarModulo('criador'); }
    catch(e){ $('#main').innerHTML = `<div class="aviso-box err">O criador não carregou (${esc(e.message)}). Recarregue a página.</div>`; return; }
    return sub === 'criar' ? crPaginaCriar(sub2) : crPaginaModelos();
  }
  $('#main').innerHTML = '<div class="carregando"><span class="spin"></span> Carregando o Studio…</div>';
  const ok = await stCarregar();
  if (!ok){
    $('#main').innerHTML = cabecalho({ espaco:'Studio', titulo:'Quadro de publicações' }) + `
      <div class="aviso-box err"><b>O Studio ainda não está no banco.</b> ${esc(studioM.erro?.message || '')}<br>
      <span class="small">Falta aplicar a migração <code>db/v23_studio.sql</code>. O criador já funciona:
      <a href="#/criar">criar uma peça</a> e baixar, sem salvar no quadro.</span></div>`;
    return;
  }
  if (!sub) return stQuadro();
  if (sub === 'campanhas') return stCampanhas(sub2);
  if (sub === 'canais') return stCanal(sub2);
  if (sub === 'banco'){
    try { await carregarModulo('fotos'); }
    catch(e){ $('#main').innerHTML = `<div class="aviso-box err">O banco de imagens não carregou (${esc(e.message)}). Recarregue a página.</div>`; return; }
    return fotoBancoImagens(acoes => stTopo('Banco de imagens',
      dica('Uma foto de cada vez, dentro das peças da marca: quem gere o Studio aprova (a foto entra no banco) ou rejeita. Fotos novas, só o admin põe, pela busca nos bancos ou por link. O criador usa qualquer foto do banco, e o Claude lê o banco para criar peças.'),
      acoes) + stNav('banco'));
  }
  if (sub === 'calendario') return stCalendario();
  if (sub === 'ideias') return stIdeias();
  if (sub === 'config') return stConfig(sub2 || 'acesso');
  if (/^post-\d+$/i.test(sub)){
    const cod = sub.toUpperCase();
    if (sub2 === 'arte'){
      const { data, error } = await sb.from('studio_publicacoes').select('*').eq('codigo', cod).maybeSingle();
      if (error || !data) return stNaoAchou(cod);
      try { await carregarModulo('criador'); } catch(e){ return toast('O criador não carregou: ' + e.message, true); }
      return crPaginaArte(data);
    }
    return stPublicacao(cod);
  }
  return stNaoAchou(sub);
}
/* A mesma publicação pode pertencer a mais de um canal. A fila usa a
   ficha original para manter a versão e as decisões de aprovação. */
function stCanal(sub){
  const canais = ['instagram', 'linkedin', 'facebook'];
  const rede = canais.includes(sub) ? sub : canais[0];
  const nome = STUDIO_REDES[rede].l;
  const pubs = studioM.pubs.filter(p => p.redes?.includes(rede) && p.status !== 'arquivada');
  const fila = pubs.map(p => {
    const d = studioM.destinos?.find(d => d.publicacao_id === p.id && d.rede === rede);
    if (!d) return p;
    const status = d.estado === 'pendente' ? (p.status === 'publicada' ? 'pronta' : p.status) : d.estado;
    return { ...p, status, data_publicacao:d.data_destino };
  });
  const etapas = [['ideia','Ideias'], ['producao','Em produção'], ['aprovacao','Em aprovação'],
    ['pronta','Prontas para publicar'], ['agendada','Agendadas'], ['publicada','Publicadas']];
  $('#main').innerHTML = stTopo(nome, 'Planejamento editorial do canal.',
    [`<button class="btn solid" onclick="stModalIdeia('${rede}')">${ic('plus')} Ideia para ${nome}</button>`]) +
    `<nav class="canal-nav" aria-label="Canal editorial">${canais.map(k =>
      `<a href="#/canais/${k}" ${rede === k ? 'aria-current="page"' : ''}>${esc(STUDIO_REDES[k].l)}</a>`).join('')}</nav>
    <div class="canal-etapas">${etapas.map(([status,rotulo]) => {
      const itens = fila.filter(p => p.status === status).sort((a,b) => status === 'publicada'
        ? String(b.publicado_em || b.data_publicacao || '').localeCompare(String(a.publicado_em || a.data_publicacao || ''))
        : String(a.data_publicacao || 'z').localeCompare(String(b.data_publicacao || 'z')));
      return `<section><h2>${rotulo} <small>${itens.length}</small></h2>${itens.length ? `<ul>${itens.map(p =>
        `<li><a href="#/${esc(p.codigo)}"><small>${esc(p.codigo)} · ${p.data_publicacao ? esc(stQuando(p.data_publicacao, true)) : 'Sem data'}</small>
        <b>${esc(p.titulo)}</b></a></li>`).join('')}</ul>` : '<p class="mini muted">Nenhuma publicação.</p>'}</section>`;
    }).join('')}</div>`;
}
function stNaoAchou(cod){
  $('#main').innerHTML = `<div class="vazio" style="margin-top:40px"><div class="glyph">?</div>
    <h3>Nada com o código ${esc(cod)}</h3><p>A publicação pode ter sido apagada. Procure no quadro.</p>
    <a class="btn ghost" href="#/quadro">Quadro do Studio</a></div>`;
}
/* nível 1 do Studio: o seletor segmentado, como em todo espaço */
function stNav(atual){
  const n = studioM.pubs.filter(stEsperaMim).length;
  const it = [['', 'Quadro'], ['calendario', 'Calendário'], ['ideias', 'Ideias'], ['criar', 'Criar'], ['modelos', 'Modelos'], ['banco', 'Banco de imagens'], ['config', 'Configurações']];
  return `<nav class="nav1" aria-label="Studio">${it.map(([k, l]) =>
    `<a href="#/${k || 'quadro'}" class="${atual === k ? 'on' : ''}">${l}${k === '' && n
      ? ` <span class="n sua" title="Esperando a sua aprovação">${n}</span>` : ''}</a>`).join('')}</nav>`;
}
function stTopo(titulo, lead, acoes){
  return cabecalho({ espaco:'Studio', titulo, lead,
    acoes: acoes ?? [`<button class="btn ghost" onclick="stModalIdeia()">${ic('lampada')} Nova ideia</button>`,
      `<button class="btn ghost" onclick="stModalArtes()">${ic('subir')} Subir artes prontas</button>`,
      `<a class="btn solid" href="#/criar">${ic('plus')} Criar publicação</a>`] });
}

/* ============================================================
   O QUADRO
   ============================================================ */
function stFiltradas(){
  const f = studioM.filtro, q = norm(f.q);
  return studioM.pubs.filter(p => p.status !== 'arquivada'
    && (!f.rede || (p.redes || []).includes(f.rede))
    && (!f.quem || p.responsavel === stEu() || p.criado_por === stEu())
    && (!q || norm([p.codigo, p.titulo, p.categoria && studioTipo(p.categoria)?.[1]].join(' ')).includes(q)));
}
async function stQuadro(){
  const f = studioM.filtro;
  const vis = stFiltradas();
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const semana = new Date(hoje.getTime() + 7 * 864e5);
  const nSemana = vis.filter(p => p.data_publicacao && new Date(p.data_publicacao) >= hoje && new Date(p.data_publicacao) < semana && p.status !== 'publicada').length;
  const nAtras = vis.filter(stAtrasada).length;
  const nMim = vis.filter(stEsperaMim).length;
  const redesUsadas = [...new Set(studioM.pubs.flatMap(p => p.redes || []))].filter(r => STUDIO_REDES[r]);
  $('#main').innerHTML = `${stTopo('Quadro de publicações', `${dica('Arraste o cartão para mudar de coluna. “Pronta para publicar” só pela aprovação.')}`)}
    ${stNav('')}
    <div class="st-resumo">
      <span class="st-num"><b>${nSemana}</b> nos próximos 7 dias</span>
      <span class="st-num${nMim ? ' vez' : ''}"><b>${nMim}</b> esperando a sua aprovação</span>
      <span class="st-num${nAtras ? ' atras' : ''}"><b>${nAtras}</b> com a data vencida</span>
      <span class="st-num"><b>${vis.filter(p => !p.data_publicacao && p.status !== 'publicada').length}</b> sem data</span></div>
    <div class="filtros kb-filtros">
      <div class="seg" role="group" aria-label="Rede"><button class="${!f.rede ? 'on' : ''}" onclick="studioM.filtro.rede='';stQuadro()">Todas</button>
        ${redesUsadas.map(r => `<button class="${f.rede === r ? 'on' : ''}" onclick="studioM.filtro.rede='${r}';stQuadro()">${esc(STUDIO_REDES[r].l)}</button>`).join('')}</div>
      <div class="seg" role="group" aria-label="De quem"><button class="${!f.quem ? 'on' : ''}" onclick="studioM.filtro.quem='';stQuadro()">Da equipe</button>
        <button class="${f.quem ? 'on' : ''}" onclick="studioM.filtro.quem='eu';stQuadro()">Minhas</button></div>
      <div class="fld cresce"><input id="st-q" placeholder="Buscar por código ou título" value="${esc(f.q)}"
        oninput="studioM.filtro.q=this.value;clearTimeout(studioM._q);studioM._q=setTimeout(()=>{stQuadro();const e=$('#st-q');e.focus();e.setSelectionRange(e.value.length,e.value.length)},250)"></div>
    </div>
    <div class="kanban st-kanban" id="st-kanban">${ST_COLUNAS.map(st => stColuna(st, vis)).join('')}</div>`;
  stAjustaAltura();
  const urls = await stUrls(vis.map(p => p.imagens?.[0]?.caminho));
  document.querySelectorAll('.st-card[data-cam]').forEach(el => { const u = urls(el.dataset.cam);
    if (u) el.querySelector('.st-thumb').innerHTML = `<img src="${esc(u)}" alt="" loading="lazy">`; });
}
function stAjustaAltura(){
  const k = $('#st-kanban'); if (!k) return;
  if (window.innerWidth <= 900){ k.style.height = ''; return; }
  const topo = k.getBoundingClientRect().top + window.scrollY;
  k.style.height = Math.max(380, window.innerHeight - topo - 18) + 'px';
}
window.addEventListener('resize', () => { if ($('#st-kanban')) stAjustaAltura(); });
function stColuna(st, vis){
  let itens = vis.filter(p => p.status === st);
  if (st === 'publicada') itens.sort((a, b) => new Date(b.publicado_em || b.data_publicacao || 0) - new Date(a.publicado_em || a.data_publicacao || 0));
  else itens.sort((a, b) => (a.data_publicacao ? new Date(a.data_publicacao) : 8.64e15) - (b.data_publicacao ? new Date(b.data_publicacao) : 8.64e15));
  const total = itens.length;
  if (st === 'publicada' && !studioM.verPublicadas) itens = itens.slice(0, 12);
  const def = STUDIO_STATUS.find(s => s[0] === st);
  return `<div class="kb-col st-col" data-st="${st}" ondragover="event.preventDefault();this.classList.add('sobre')"
      ondragleave="this.classList.remove('sobre')" ondrop="stSoltar(event,'${st}')">
    <header title="${esc(def[2])}"><span><i class="st-pt" style="background:${ST_COR_STATUS[st]}"></i> ${esc(def[1])}</span><span class="n">${total}</span></header>
    <div class="kb-itens">${itens.map(stCartao).join('') || `<div class="kb-vazio">${st === 'ideia' ? 'Nenhuma ideia guardada.' : st === 'aprovacao' ? 'Nada esperando aprovação.' : 'Vazio.'}</div>`}
      ${st === 'publicada' && total > 12 ? `<button class="kb-add" onclick="studioM.verPublicadas=!studioM.verPublicadas;stQuadro()">${studioM.verPublicadas ? 'Mostrar só as recentes' : `Ver as ${total} publicadas`}</button>` : ''}</div>
    ${st === 'ideia' ? `<button class="kb-add" onclick="stModalIdeia()">${ic('plus')} Nova ideia</button>` : ''}
    ${st === 'producao' ? `<a class="kb-add" href="#/criar" style="text-align:center">${ic('plus')} Criar publicação</a>` : ''}
  </div>`;
}
function stCartao(p){
  const ap = stAprovacoes(p), cam = p.imagens?.[0]?.caminho;
  const resp = (state.membros || []).find(m => m.registro === p.responsavel);
  const tipo = studioTipo(p.categoria);
  const pil = STUDIO_PILARES[p.pilar];
  return `<div class="kb-card st-card${stEsperaMim(p) ? ' vez' : ''}${stAtrasada(p) ? ' atras' : ''}" draggable="true" data-id="${p.id}"
      ${cam ? `data-cam="${esc(cam)}"` : ''} ondragstart="studioM.arrastando='${p.id}';this.classList.add('mov');event.dataTransfer.effectAllowed='move'"
      ondragend="this.classList.remove('mov')" onclick="location.hash='#/${esc(p.codigo)}'">
    ${cam ? `<div class="st-thumb"></div>` : ''}
    <div class="kb-top"><span class="kb-ids"><span class="cod">${esc(p.codigo)}</span></span>
      <span class="st-redes">${stRedesHTML(p.redes)}</span></div>
    <div class="kb-tit">${esc(p.titulo)}</div>
    <div class="st-tags">${tipo ? `<span>${esc(tipo[1])}</span>` : ''}${p.formato ? `<span>${esc(STUDIO_FORMATOS[p.formato] || p.formato)}</span>` : ''}
      ${pil ? `<span class="pil" style="--c:${pil[2]}">${esc(pil[0])}</span>` : ''}</div>
    <div class="kb-pe"><span class="kb-meta">${p.data_publicacao ? `<span class="${stAtrasada(p) ? 'atrasado' : ''}">${esc(stQuando(p.data_publicacao, true))}</span>` : '<span>sem data</span>'}
      ${p.status === 'aprovacao' ? `<span title="Aprovações da versão atual">${ap.length}/${stMin()} ✓</span>` : ''}</span>
      ${resp ? avatarFoto(resp, 22, 9) : ''}</div>
    ${stEsperaMim(p) ? '<div class="st-aviso">Esperando a sua aprovação</div>' : ''}
  </div>`;
}
async function stSoltar(ev, st){
  ev.preventDefault();
  document.querySelectorAll('.st-col.sobre').forEach(c => c.classList.remove('sobre'));
  const p = studioM.pubs.find(x => x.id === studioM.arrastando); studioM.arrastando = null;
  if (!p || p.status === st) return;
  if (st === 'pronta' && stAprovacoes(p).length < stMin())
    return toast(p.status === 'aprovacao' ? 'Só a aprovação deixa pronta para publicar: quem aprova decide na página da publicação.'
      : 'Para ficar pronta, a publicação passa pela aprovação: mande para “Em aprovação”.', true);
  if (st === 'publicada'){
    if (p.status !== 'pronta') return toast('Só publicação pronta (aprovada) vai para publicada.', true);
    return stModalPublicada(p.id);
  }
  if (st === 'ideia' && p.imagens?.length && !await confirma(`${esc(p.codigo)} já tem arte. Voltar para ideias mesmo assim?`, 'Voltar')) return;
  await stMover(p.id, st);
}
async function stMover(id, st, link){
  const { data, error } = await sb.rpc('studio_mover', { p_id: id, p_status: st, p_link: link || null });
  if (error || data?.status !== 'ok'){
    toast(data?.status === 'precisa_aprovacao' ? 'Precisa da aprovação antes.' : motivoRPC(data, error, 'Não foi possível mover'), true);
    return false;
  }
  toast(st === 'aprovacao' ? 'Enviada para aprovação.' : `Movida para “${stRotStatus(st)}”.`);
  await stRecarregarTela();
  return true;
}
async function stRecarregarTela(){ await render(route()); }
function stModalPublicada(id){
  const p = studioM.pubs.find(x => x.id === id);
  abreModal(`<h3>${ic('check')} Marcar como publicada</h3>
    <p class="small muted" style="margin-bottom:12px">${esc(p?.codigo || '')} ${esc(p?.titulo || '')}</p>
    <div class="fld"><label for="st-link">Link da publicação (opcional)</label><input id="st-link" type="url" placeholder="https://www.instagram.com/p/…"></div>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="stPublicadaOk('${id}')">Publicada</button></div>`);
  setTimeout(() => $('#st-link')?.focus(), 30);
}
async function stPublicadaOk(id){ const l = $('#st-link').value.trim(); fechaModal(); await stMover(id, 'publicada', l); }

/* ============================================================
   IDEIAS
   ============================================================ */
const ST_PARTIDAS = {
  educar:        ['Como funciona, em 5 lâminas, a tecnologia de um dos nossos projetos', 'Um termo técnico explicado para quem não é da área', 'O erro mais comum de quem começa em eletrônica'],
  inspirar:      ['A história de um atleta ou paciente parceiro', 'Uma frase de alguém da equipe sobre por que faz o que faz', 'Uma data que importa para a engenharia e a saúde'],
  conectar:      ['Um dia de trabalho no LABBIO, em fotos', 'Quem é quem: apresentar um grupo da equipe', 'Parabéns para uma equipe parceira'],
  entreter:      ['Enquete: qual projeto você quer ver nos stories?', 'Antes e depois de um protótipo', 'Caixa de perguntas sobre engenharia biomédica'],
  institucional: ['Saímos na mídia: a reportagem mais recente', 'Artigo publicado: o resumo em linguagem simples', 'Conquista: o resultado de uma competição'],
  convidar:      ['Save the date do próximo evento', 'Processo seletivo: as inscrições abriram', 'Convite para conhecer o laboratório']
};
function stIdeias(){
  const ideias = studioM.pubs.filter(p => p.status === 'ideia' && (!studioM.pilar || p.pilar === studioM.pilar))
    .sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em));
  const todas = studioM.pubs.filter(p => p.status === 'ideia');
  $('#main').innerHTML = `${stTopo('Ideias', '',
      `<a class="btn solid mini" href="#/criar">${ic('plus')} Criar publicação</a>`)}
    ${stNav('ideias')}
    <div class="st-ideia-nova card">
      <div class="fld"><label for="id-txt">A ideia</label>
        <textarea id="id-txt" rows="2" placeholder="ex.: mostrar a bancada de testes da órtese num reels"></textarea></div>
      <div class="st-ideia-campos">
        <div class="fld"><label for="id-tipo">Tipo</label><select id="id-tipo" onchange="stIdeiaTipo(this.value)"><option value="">—</option>${STUDIO_TIPOS.map(t =>
          `<option value="${t[0]}">${esc(t[1])}</option>`).join('')}</select></div>
        <div class="fld"><label for="id-formato">Formato</label><select id="id-formato"><option value="">—</option>${Object.entries(STUDIO_FORMATOS).map(([k, l]) =>
          `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
        <div class="fld"><label for="id-pilar">Pilar</label><select id="id-pilar"><option value="">—</option>${Object.entries(STUDIO_PILARES).map(([k, [l]]) =>
          `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
        <div class="fld"><label>Onde</label><div class="st-chips-redes" id="id-redes">${stRedesChips([])}</div></div>
      </div>
      <div class="acts" style="justify-content:flex-end;margin-top:4px"><button class="btn solid mini" onclick="stGuardarIdeia()">${ic('lampada')} Guardar ideia</button></div>
      <details class="st-partidas"><summary>Pontos de partida, por pilar</summary>
        <div class="st-partidas-g">${Object.entries(ST_PARTIDAS).map(([k, xs]) => `<div><b style="--c:${STUDIO_PILARES[k][2]}">${esc(STUDIO_PILARES[k][0])}</b>
          ${xs.map(x => `<button class="chip-b" onclick="$('#id-txt').value='${esc(x.replace(/'/g, '’'))}';$('#id-pilar').value='${k}';$('#id-txt').focus()">${esc(x)}</button>`).join('')}</div>`).join('')}</div>
      </details>
    </div>
    <div class="st-pilares-f"><button class="chip-b${!studioM.pilar ? ' on' : ''}" onclick="studioM.pilar='';stIdeias()">Todas (${todas.length})</button>
      ${Object.entries(STUDIO_PILARES).map(([k, [l, , c]]) => { const n = todas.filter(p => p.pilar === k).length;
        return n ? `<button class="chip-b${studioM.pilar === k ? ' on' : ''}" style="--c:${c}" onclick="studioM.pilar='${k}';stIdeias()"><i class="pt"></i>${esc(l)} (${n})</button>` : ''; }).join('')}</div>
    ${ideias.length ? `<div class="st-ideias">${ideias.map(stIdeiaCartao).join('')}</div>`
      : `<div class="vazio"><div class="glyph">✦</div><h3>${todas.length ? 'Nenhuma ideia neste pilar' : 'Nenhuma ideia guardada'}</h3>
        ${todas.length ? '<p>Veja todas as ideias.</p>' : ''}</div>`}`;
}
function stRedesChips(sel){
  return Object.entries(STUDIO_REDES).map(([k, r]) => `<button type="button" class="st-rchip${sel.includes(k) ? ' on' : ''}" data-rede="${k}" style="--c:${r.c}"
    aria-pressed="${sel.includes(k)}" onclick="this.classList.toggle('on');this.setAttribute('aria-pressed',this.classList.contains('on'))">${esc(r.l)}</button>`).join('');
}
const stRedesLidas = sel => [...document.querySelectorAll(sel + ' .st-rchip.on')].map(b => b.dataset.rede);
function stIdeiaTipo(t){
  const x = studioTipo(t); if (!x) return;
  if (x[2] && !$('#id-pilar').value) $('#id-pilar').value = x[2];
  if (x[3] && !$('#id-formato').value) $('#id-formato').value = x[3];
}
function stIdeiaCartao(p){
  const tipo = studioTipo(p.categoria), pil = STUDIO_PILARES[p.pilar];
  const quem = (state.membros || []).find(m => m.registro === p.criado_por);
  return `<article class="st-ideia" style="--c:${pil?.[2] || 'var(--line2)'}">
    <div class="st-ideia-tx">${esc(p.titulo)}</div>
    <div class="st-tags">${tipo ? `<span>${esc(tipo[1])}</span>` : ''}${p.formato ? `<span>${esc(STUDIO_FORMATOS[p.formato] || p.formato)}</span>` : ''}
      ${pil ? `<span class="pil" style="--c:${pil[2]}">${esc(pil[0])}</span>` : ''}${stRedesHTML(p.redes)}</div>
    <div class="st-ideia-pe"><span class="small muted">${esc(p.codigo)}, ${quem ? esc(primeiroNome(quem.nome)) + ', ' : ''}${fmtD(p.criado_em)}</span>
      <span class="bts"><a class="btn ghost mini" href="#/${esc(p.codigo)}/arte">${ic('imagem')} Criar a arte</a>
        ${ibtn('cal', 'Pôr data', `stModalData('${p.id}')`)}${ibtn('eye', 'Abrir', `location.hash='#/${esc(p.codigo)}'`)}
        ${p.criado_por === stEu() || podeAprovarStudio() ? ibtn('trash', 'Apagar', `stExcluir('${p.id}')`) : ''}</span></div>
  </article>`;
}
async function stGuardarIdeia(){
  const titulo = $('#id-txt').value.trim();
  if (!titulo) return toast('Escreva a ideia.', true);
  const p = { titulo, status:'ideia', categoria: $('#id-tipo').value, formato: $('#id-formato').value, pilar: $('#id-pilar').value,
    redes: stRedesLidas('#id-redes'), modelo: $('#id-tipo').value };
  const { data, error } = await sb.rpc('studio_publicacao_salvar', { p });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível guardar'), true);
  toast(`Ideia guardada: ${data.codigo}.`);
  await stCarregar(); stIdeias();
}
function stModalIdeia(rede){
  abreModal(`<h3>${ic('lampada')} Nova ideia</h3><p><a class="btn" href="#/criar" onclick="fechaModal()">Importar publicação por IA</a></p>
    <div class="fld"><label for="mi-txt">A ideia</label><textarea id="mi-txt" rows="3" placeholder="Nem que seja uma frase"></textarea></div>
    <div class="st-ideia-campos">
      <div class="fld"><label for="mi-tipo">Tipo</label><select id="mi-tipo"><option value="">—</option>${STUDIO_TIPOS.map(t => `<option value="${t[0]}">${esc(t[1])}</option>`).join('')}</select></div>
      <div class="fld"><label for="mi-formato">Formato</label><select id="mi-formato"><option value="">—</option>${Object.entries(STUDIO_FORMATOS).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
    </div>
    <div class="fld"><label>Onde</label><div class="st-chips-redes" id="mi-redes">${stRedesChips(rede ? [rede] : [])}</div></div>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="stModalIdeiaOk()">Guardar</button></div>`, 'largo', true);
  setTimeout(() => $('#mi-txt')?.focus(), 30);
}
async function stModalIdeiaOk(){
  const titulo = $('#mi-txt').value.trim(); if (!titulo) return toast('Escreva a ideia.', true);
  const tipo = $('#mi-tipo').value;
  const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { titulo, status:'ideia', categoria: tipo, modelo: tipo,
    formato: $('#mi-formato').value || studioTipo(tipo)?.[3] || '', pilar: studioTipo(tipo)?.[2] || '', redes: stRedesLidas('#mi-redes') } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível guardar'), true);
  fechaModal(); toast(`Ideia guardada: ${data.codigo}.`);
  await stRecarregarTela();
}
function stModalData(id){
  const p = studioM.pubs.find(x => x.id === id); if (!p) return;
  const d = p.data_publicacao ? new Date(p.data_publicacao) : null;
  const dd = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
  const hh = d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '18:00';
  abreModal(`<h3>${ic('cal')} Quando sai</h3><p class="small muted" style="margin-bottom:12px">${esc(p.codigo)} ${esc(p.titulo)}</p>
    <div class="st-ideia-campos"><div class="fld"><label for="md-d">Dia</label><input id="md-d" type="date" value="${dd}"></div>
      <div class="fld"><label for="md-h">Hora</label><input id="md-h" type="time" value="${hh}"></div></div>
    <p class="small muted">Na véspera, quem responde pela publicação recebe um lembrete por e-mail.</p>
    <div class="acts" style="justify-content:flex-end">${d ? `<button class="btn ghost" onclick="stDataOk('${id}',true)">Tirar a data</button>` : ''}
      <button class="btn ghost" onclick="fechaModal()">Cancelar</button><button class="btn solid" onclick="stDataOk('${id}')">Salvar</button></div>`);
}
async function stDataOk(id, tirar){
  const d = $('#md-d').value, h = $('#md-h').value || '18:00';
  if (!tirar && !d) return toast('Escolha o dia.', true);
  const iso = tirar ? '' : new Date(`${d}T${h}`).toISOString();
  const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { id, data_publicacao: iso } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível salvar'), true);
  fechaModal(); toast(tirar ? 'Sem data.' : 'Data marcada.');
  await stRecarregarTela();
}
async function stExcluir(id){
  const p = studioM.pubs.find(x => x.id === id);
  if (!await confirma(`Apagar ${esc(p?.codigo || 'a publicação')}${p?.imagens?.length ? ' e as artes dela' : ''}? Não tem volta.`, 'Apagar')) return;
  const { data, error } = await sb.rpc('studio_excluir', { p_id: id });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível apagar'), true);
  /* as artes e as fotos de origem, no Storage */
  const { data: arqs } = await sb.storage.from('studio').list(id).catch(() => ({ data:null })) || {};
  const { data: fontes } = await sb.storage.from('studio').list(id + '/fontes').catch(() => ({ data:null })) || {};
  const cams = [...(arqs || []).filter(a => a.id).map(a => id + '/' + a.name), ...(fontes || []).map(a => id + '/fontes/' + a.name),
    ...(data.imagens || []).map(x => x.caminho)].filter(Boolean);
  if (cams.length) sb.storage.from('studio').remove([...new Set(cams)]).catch(() => {});
  toast(`${data.codigo} apagada.`);
  if (/^#\/post-/i.test(location.hash)) location.hash = '#/quadro';
  else await stRecarregarTela();
}

registrarBusca({
  fonte:'studio', rotulo:'Publicações',
  buscar: (t) => filtrarSimples(studioM.pubs.filter(p => p.status !== 'arquivada').map(p => ({
    codigo: p.codigo, titulo: p.titulo,
    sub: stRotStatus(p.status) + (p.data_publicacao ? ', ' + stQuando(p.data_publicacao, true) : ''),
    href: '#/' + p.codigo })), t, 6)
});

/* ============================================================
   CALENDÁRIO — o mês da conta, no mesmo componente da Agenda
   (calMesHTML). Arrastar para um dia muda a data e mantém a hora; o
   que não tem data fica ao lado, pronto para ser arrastado, e soltar
   ali tira a data.
   ============================================================ */
function stCalendario(){
  const { ano, mes } = studioM.cal;
  const f = studioM.filtro;
  const vis = stFiltradas();
  const hh = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const pontos = p => (p.redes || []).map(r => STUDIO_REDES[r]?.c).filter(Boolean);
  const itens = vis.filter(p => p.data_publicacao).map(p => { const d = new Date(p.data_publicacao);
    return { id:p.id, titulo:p.titulo, cor:ST_COR_STATUS[p.status], de:isoDia(d), hora:hh(d), arrasta:true,
      classe: stAtrasada(p) ? 'atras' : '', pontos:pontos(p), dica:`${p.codigo}, ${stRotStatus(p.status)}` }; });
  const adicionais = (studioM.destinos || []).filter(d => d.data_destino && (!f.rede || f.rede === d.rede)
    && vis.some(p => p.id === d.publicacao_id && new Date(p.data_publicacao).getTime() !== Date.parse(d.data_destino)));
  for (const d of adicionais){
    const p = vis.find(p => p.id === d.publicacao_id), data = new Date(d.data_destino);
    itens.push({ id:p.id, titulo:p.titulo + ' · ' + (STUDIO_REDES[d.rede]?.l || d.rede), de:isoDia(data),
      hora:hh(data), arrasta:false, cor:ST_COR_STATUS[p.status], pontos:pontos(p), dica:d.estado });
  }
  const semData = vis.filter(p => !p.data_publicacao && ['ideia', 'producao', 'aprovacao', 'pronta'].includes(p.status));
  const redesUsadas = [...new Set(studioM.pubs.flatMap(p => p.redes || []))].filter(r => STUDIO_REDES[r]);
  $('#main').innerHTML = `${stTopo('Calendário', '')}
    ${stNav('calendario')}
    <div class="cal-barra">
      <button class="btn ghost mini" onclick="studioM.cal={ano:new Date().getFullYear(),mes:new Date().getMonth()};stCalendario()">Hoje</button>
      <span class="cal-nav">${ibtn('back', 'Mês anterior', 'stMes(-1)', 'sm')}${ibtn('chevron', 'Próximo mês', 'stMes(1)', 'sm')}</span>
      <h2 class="cal-tit">${maiuscula(MESES_LONGOS[mes])} de ${ano}</h2>
      <span class="cal-dir">${dica('Arraste uma publicação para mudar a data. Na véspera, o responsável recebe um lembrete por e-mail.')}
        <span class="seg" role="group" aria-label="Rede"><button class="${!f.rede ? 'on' : ''}" onclick="studioM.filtro.rede='';stCalendario()">Todas</button>
        ${redesUsadas.map(r => `<button class="${f.rede === r ? 'on' : ''}" onclick="studioM.filtro.rede='${r}';stCalendario()">${esc(STUDIO_REDES[r].l)}</button>`).join('')}</span></span>
    </div>
    <div class="st-legenda">${ST_COLUNAS.map(s => `<span><i style="background:${ST_COR_STATUS[s]}"></i>${esc(stRotStatus(s))}</span>`).join('')}</div>
    <div class="st-cal-grade">
      ${calMesHTML({ chave:'studio', ano, mes, itens, max:4 })}
      <aside class="st-semdata" id="st-semdata" aria-label="Sem data">
        <h3>Sem data <span class="n">${semData.length}</span></h3>
        ${semData.map(p => `<button type="button" class="calm-chip" draggable="true" data-i="${esc(p.id)}" style="--cc:${ST_COR_STATUS[p.status]}"
            title="${esc(p.codigo + ', ' + p.titulo)}">${pontos(p).length ? `<span class="calm-pts">${pontos(p).map(c => `<i style="background:${c}"></i>`).join('')}</span>` : ''}${esc(p.titulo)}<span class="stt">${esc(stRotStatus(p.status))}</span></button>`).join('')
          || '<p class="small muted">Nenhuma.</p>'}
      </aside>
    </div>`;
  const abrir = id => { const p = studioM.pubs.find(x => x.id === id); if (p) location.hash = '#/' + p.codigo; };
  calMesLigar('studio', { item: abrir, soltar: (id, iso) => stMudarData(id, iso) });
  const sd = $('#st-semdata');
  sd.addEventListener('click', e => { const c = e.target.closest('.calm-chip'); if (c) abrir(c.dataset.i); });
  sd.addEventListener('dragstart', e => { const c = e.target.closest('.calm-chip'); if (c){ e.dataTransfer.setData('text/plain', c.dataset.i); e.dataTransfer.effectAllowed = 'move'; } });
  sd.addEventListener('dragover', e => { e.preventDefault(); sd.classList.add('sobre'); });
  sd.addEventListener('dragleave', e => { if (!sd.contains(e.relatedTarget)) sd.classList.remove('sobre'); });
  sd.addEventListener('drop', e => { e.preventDefault(); sd.classList.remove('sobre');
    const id = e.dataTransfer.getData('text/plain'); if (id) stMudarData(id, null); });
}
function stMes(d){
  let { ano, mes } = studioM.cal; mes += d;
  if (mes < 0){ mes = 11; ano--; } if (mes > 11){ mes = 0; ano++; }
  studioM.cal = { ano, mes }; stCalendario();
}
/* iso: o dia (AAAA-MM-DD) ou null, para ficar sem data */
async function stMudarData(id, iso){
  const p = studioM.pubs.find(x => x.id === id); if (!p) return;
  let v = '';
  if (iso){
    const antes = p.data_publicacao ? new Date(p.data_publicacao) : null;
    const d = dataHora(iso, antes ? antes.getHours() * 60 + antes.getMinutes() : 18 * 60);
    if (antes && Math.abs(antes - d) < 60e3) return;
    v = d.toISOString();
  } else if (!p.data_publicacao) return;
  const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { id: p.id, data_publicacao: v } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível mudar a data'), true);
  p.data_publicacao = v || null;
  toast(iso ? `${p.codigo} para ${fmtD(iso)}.` : `${p.codigo} ficou sem data.`);
  stCalendario();
}

/* ============================================================
   O PLANO — o formulário que o criador (ao salvar) e a página da
   publicação usam. Tudo com o prefixo sp-.
   ============================================================ */
function stPlanoHTML(d, o = {}){
  const dt = d.data_publicacao ? new Date(d.data_publicacao) : null;
  const dia = dt ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` : '';
  const hora = dt ? `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}` : '';
  const ativos = (state.membros || []).filter(m => ['Ativo', 'Em pausa / avaliação'].includes(m.status));
  const sel = (id, lista, v, vazio) => `<select id="${id}">${vazio ? `<option value="">${vazio}</option>` : ''}${lista.map(([k, l]) =>
    `<option value="${esc(k)}"${String(v ?? '') === String(k) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  return `<div class="st-plano">
    <div class="st-plano-col">
      <div class="fld"><label for="sp-titulo">Nome da publicação</label><input id="sp-titulo" value="${esc(d.titulo || '')}" placeholder="Ex.: Aniversário da Ana"></div>
      <div class="st-plano-2"><div class="fld"><label for="sp-dia">Quando</label><input id="sp-dia" type="date" value="${dia}"></div>
        <div class="fld"><label for="sp-hora">Hora</label><input id="sp-hora" type="time" value="${hora}" placeholder="18:00"></div></div>
      <div class="fld"><label>Onde</label><div class="st-chips-redes" id="sp-redes">${stRedesChips(d.redes || [])}</div></div>
      <div class="st-plano-2">
        <div class="fld"><label for="sp-formato">Formato</label>${sel('sp-formato', Object.entries(STUDIO_FORMATOS), d.formato, '—')}</div>
        <div class="fld"><label for="sp-tipo">Tipo</label>${sel('sp-tipo', STUDIO_TIPOS.map(t => [t[0], t[1]]), d.categoria, '—')}</div></div>
      <div class="st-plano-2">
        <div class="fld"><label for="sp-pilar">Pilar</label>${sel('sp-pilar', Object.entries(STUDIO_PILARES).map(([k, [l]]) => [k, l]), d.pilar, '—')}</div>
        <div class="fld"><label for="sp-resp">Quem responde</label>${sel('sp-resp', ativos.map(m => [m.registro, m.nome]), d.responsavel, '—')}</div></div>
      <div class="fld"><label for="sp-colab">Contas para convidar como collab ou marcar</label>
        <input id="sp-colab" value="${esc(d.colaboradores || '')}" placeholder="@labbio.ufmg, @escoladeengenhariaufmg"></div>
      <div class="fld"><label for="sp-notas">Notas para quem for publicar</label>
        <textarea id="sp-notas" rows="3" placeholder="Ex.: convidar @labbio.ufmg como colaborador; marcar a Ana na foto; publicar depois do evento">${esc(d.notas || '')}</textarea></div>
    </div>
    <div class="st-plano-col">
      <div class="fld"><label for="sp-legenda">Legenda</label>
        <textarea id="sp-legenda" rows="9" oninput="stContaLegenda()">${esc(d.legenda || '')}</textarea>
        <div class="st-conta" id="sp-conta"></div>
        ${o.sugestao && o.sugestao !== d.legenda ? `<button type="button" class="btn ghost mini" style="margin-top:6px" onclick="$('#sp-legenda').value=${esc(JSON.stringify(o.sugestao))};stContaLegenda()">Usar a legenda sugerida pelo modelo</button>` : ''}</div>
      <div class="fld"><label for="sp-coment">Primeiro comentário</label>
        <textarea id="sp-coment" rows="2" placeholder="O link vai aqui no LinkedIn: no corpo, link costuma custar alcance">${esc(d.primeiro_comentario || '')}</textarea></div>
      <div class="fld"><label for="sp-alt">Texto alternativo</label>
        <textarea id="sp-alt" rows="2" placeholder="O que a imagem mostra, para quem usa leitor de tela">${esc(d.texto_alt || '')}</textarea></div>
    </div></div>`;
}
function stPlanoLigar(){
  document.querySelectorAll('#sp-redes .st-rchip').forEach(b => b.addEventListener('click', stContaLegenda));
  stContaLegenda();
}
function stContaLegenda(){
  const el = $('#sp-conta'), t = $('#sp-legenda')?.value || ''; if (!el) return;
  const redes = stRedesLidas('#sp-redes');
  const tags = (t.match(/#[\p{L}\p{N}_]+/gu) || []).length;
  const partes = redes.filter(r => STUDIO_REDES[r]?.legenda).map(r => {
    const lim = STUDIO_REDES[r].legenda;
    return `<span class="${t.length > lim ? 'passou' : ''}">${esc(STUDIO_REDES[r].l)} ${t.length}/${lim}</span>`;
  });
  el.innerHTML = [...partes, `<span class="${tags > 30 ? 'passou' : ''}">${tags} hashtag${tags === 1 ? '' : 's'}${tags > 30 ? ' (o Instagram aceita 30)' : ''}</span>`,
    redes.includes('instagram') ? `<span>os primeiros 125 caracteres aparecem antes do “mais”</span>` : ''].filter(Boolean).join('');
}
function stPlanoLer(){
  const titulo = $('#sp-titulo')?.value.trim();
  if (!titulo) return { erro:'Dê um nome à publicação.' };
  const dia = $('#sp-dia').value, hora = $('#sp-hora').value || '18:00';
  return { titulo, data_publicacao: dia ? new Date(`${dia}T${hora}`).toISOString() : '',
    redes: stRedesLidas('#sp-redes'), formato: $('#sp-formato').value, categoria: $('#sp-tipo').value, pilar: $('#sp-pilar').value,
    responsavel: $('#sp-resp').value ? +$('#sp-resp').value : null, colaboradores: $('#sp-colab').value.trim(),
    notas: $('#sp-notas').value.trim(), legenda: $('#sp-legenda').value, primeiro_comentario: $('#sp-coment').value.trim(),
    texto_alt: $('#sp-alt').value.trim() };
}

/* ============================================================
   UMA PUBLICAÇÃO
   ============================================================ */
/* o que quem publica precisa lembrar, por rede */
const ST_COMO = {
  instagram: ['Baixe as imagens na ordem e suba todas no mesmo post (carrossel).',
              'Collab: na tela de publicar, “Marcar pessoas” → “Convidar colaborador”. A outra conta precisa aceitar.',
              'Texto alternativo: “Configurações avançadas” → “Escrever texto alternativo”.'],
  linkedin:  ['Documento: suba o PDF (Baixar → PDF) em “Adicionar documento”, com um título.',
              'Link no primeiro comentário, logo após publicar; no corpo, reduz o alcance.',
              'Marque as páginas parceiras com @ no texto.'],
  youtube:   ['Thumbnail: “Detalhes” → “Miniatura” → enviar.', 'Tela final: “Tela final” → importar do vídeo ou pôr os elementos sobre os espaços da arte.'],
  tiktok:    ['Capa: escolha “Enviar capa” ao publicar o vídeo.'],
  x:         ['Até 280 caracteres: corte a legenda se precisar.'],
  facebook:  ['Na Meta Business Suite, escolha a Página do Facebook como destino, adicione a arte e a legenda aprovadas e confirme a publicação ou o agendamento.'],
  whatsapp:  ['Quadrado é o que aparece inteiro na conversa. Mande a imagem primeiro e o texto embaixo.'],
  site:      ['Peça a quem cuida do site para subir a imagem e o texto.']
};
async function stPublicacao(cod){
  const [p, a, h] = await Promise.all([
    sb.from('studio_publicacoes').select('*').eq('codigo', cod).maybeSingle(),
    sb.from('studio_aprovacoes').select('*').eq('publicacao_id', studioM.pubs.find(x => x.codigo === cod)?.id || '00000000-0000-0000-0000-000000000000').order('criado_em'),
    sb.from('studio_historico').select('*').eq('publicacao_id', studioM.pubs.find(x => x.codigo === cod)?.id || '00000000-0000-0000-0000-000000000000').order('criado_em', { ascending:false })
  ]);
  const pub = p.data;
  if (!pub) return stNaoAchou(cod);
  studioM.atual = pub;
  const aprov = a.data || [], hist = h.data || [];
  const validas = aprov.filter(x => x.versao === pub.versao && x.decisao === 'aprovada');
  const tipo = studioTipo(pub.categoria);
  const eu = stEu();
  const podeApagar = pub.criado_por === eu || podeAprovarStudio();
  const passos = ST_COLUNAS.map((s, i) => { const at = ST_COLUNAS.indexOf(pub.status);
    return `<li class="${i < at ? 'feito' : i === at ? 'agora' : ''}"><span>${esc(stRotStatus(s))}</span></li>`; }).join('');
  const redesComo = (pub.redes || []).filter(r => ST_COMO[r]);
  $('#main').innerHTML = cabecalho({ espaco:'Studio', titulo:pub.titulo, codigo:pub.codigo, voltar:['Quadro', '#/quadro'],
      lead:`${[tipo?.[1], pub.formato && STUDIO_FORMATOS[pub.formato], (pub.redes || []).map(r => STUDIO_REDES[r]?.l).filter(Boolean).join(', ')].filter(Boolean).map(esc).join(', ') || 'Sem tipo nem rede ainda'}
        ${pub.data_publicacao ? `, <b>${esc(stQuando(pub.data_publicacao))}</b>` : ''}`,
      acoes:[`${pub.status === 'pronta' && pub.redes?.includes('facebook') ? '<a class="btn solid mini" href="https://business.facebook.com/latest/content_calendar" target="_blank" rel="noopener">Agendar no Facebook ↗</a>' : ''}
        ${pub.formato === 'texto' ? '' : `<a class="btn ${pub.imagens?.length ? 'ghost' : 'solid'} mini" href="#/${esc(pub.codigo)}/arte">${ic('imagem')} ${!pub.imagens?.length ? 'Criar a arte' : pub.peca ? 'Editar a arte' : 'Fazer no criador'}</a>
        <button class="btn ghost mini" onclick="stModalArtes('${pub.id}')">${ic('subir')} ${!pub.imagens?.length ? 'Subir artes prontas' : pub.peca ? 'Trocar por artes prontas' : 'Trocar as artes'}</button>`}
        ${pub.status !== 'arquivada' ? `<button class="btn ghost mini" onclick="stArquivar('${pub.id}')">Arquivar</button>` : `<button class="btn ghost mini" onclick="stMover('${pub.id}','ideia')">Desarquivar</button>`}
        ${podeApagar ? ibtn('trash', 'Apagar', `stExcluir('${pub.id}')`) : ''}`] }) + `
    ${stNav('')}
    ${pub.status === 'arquivada' ? '<div class="aviso-box info">Arquivada: fora do quadro e do calendário.</div>' : `<ol class="st-passos">${passos}</ol>`}
    <div class="st-pub">
      <div class="st-pub-esq">
        <section class="card st-arte"><h3>Arte${pub.imagens?.length ? `, ${pub.imagens.length} ${pub.imagens.length === 1 ? 'imagem' : 'imagens'}` : ''}${pub.versao > 1 ? ` <span class="small muted">versão ${pub.versao}</span>` : ''}</h3>
          <div id="st-arte-corpo">${pub.imagens?.length ? '<div class="carregando"><span class="spin"></span></div>'
            : pub.formato === 'texto' ? '<p class="small muted" style="margin-top:8px">Publicação só de texto: não precisa de arte.</p>'
            : `<div class="vazio" style="padding:26px"><p>Ainda sem arte.</p><div class="acts" style="justify-content:center">
                <a class="btn solid mini" href="#/${esc(pub.codigo)}/arte">${ic('imagem')} Criar a arte</a>
                <button class="btn ghost mini" onclick="stModalArtes('${pub.id}')">${ic('subir')} Subir artes prontas</button></div></div>`}</div>
        </section>
        ${pub.formato === 'texto' ? '' : '<section class="card rv-painel" id="rv-painel"></section><section class="card fo-painel" id="fo-painel"></section>'}
        ${['reels', 'video', 'peca_video'].includes(pub.formato) ? '<section class="card kt-painel" id="kt-painel"></section>' : ''}
        <section class="card st-aprov">${stAprovHTML(pub, validas, aprov)}</section>
        ${(pub.redes || []).includes('instagram') && pub.formato !== 'texto' ? '<section class="card ig-pub" id="ig-pub"></section>' : ''}
        ${redesComo.length || pub.colaboradores || pub.notas ? `<section class="card st-como"><h3>Para quem for publicar</h3>
          ${pub.notas ? `<div class="st-nota">${esc(pub.notas)}</div>` : ''}
          ${pub.colaboradores ? `<p class="st-colab">${ic('users')} Convidar / marcar: <b>${esc(pub.colaboradores)}</b></p>` : ''}
          ${redesComo.map(r => `<h4>${esc(STUDIO_REDES[r].l)}</h4><ul>${ST_COMO[r].map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}
        </section>` : ''}
      </div>
      <div class="st-pub-dir">
        <section class="card" id="st-destinos"></section>
        <section class="card"><h3 style="display:flex;align-items:center;gap:10px">O plano
            <button class="btn ghost mini" style="margin-left:auto" onclick="copiar($('#sp-legenda').value)">${ic('copy')} Copiar a legenda</button></h3>
          ${pub.status === 'pronta' ? '<div class="aviso-box warn" style="margin-top:10px">Aprovada. Mudar a legenda devolve para aprovação (o resto do plano, não).</div>' : ''}
          ${stPlanoHTML(pub)}
          <div class="acts" style="justify-content:flex-end"><button class="btn solid mini" onclick="stSalvarPlano('${pub.id}')">${ic('check')} Salvar o plano</button></div>
        </section>
        <section class="card st-hist"><h3>Histórico</h3>
          <ol>${hist.map(x => `<li><span class="q">${esc(fmtDT(x.criado_em))}</span><span><b>${esc(x.nome || 'Portal')}</b> ${esc(ST_ACOES[x.acao] || x.acao)}${x.detalhe ? ` <span class="d">${esc(x.detalhe)}</span>` : ''}</span></li>`).join('')
            || '<li class="small muted">Nada.</li>'}</ol></section>
      </div>
    </div>`;
  stDestinos(pub);
  stPlanoLigar();
  const arte = pub.imagens?.length ? stArte(pub) : Promise.resolve();
  /* as versões e os comentários na arte (1.4.0), depois que a arte está na tela */
  if ($('#rv-painel')) arte.then(() => painelRevisao(pub, $('#rv-painel'))).catch(e => console.error(e));
  /* editar fora: o Figma e o Canva (1.5.0) */
  if ($('#fo-painel')) painelFora(pub, $('#fo-painel'));
  /* o kit para montar o vídeo (1.6.0) */
  if ($('#kt-painel')) painelKit(pub, $('#kt-painel')).catch(e => console.error(e));
  /* a publicação automática no Instagram (1.2.0) */
  if ($('#ig-pub')) painelPublicacaoIG(pub, $('#ig-pub'));
}
const ST_ACOES = { criou:'criou', moveu:'moveu', agendou:'marcou a data', versao:'salvou a arte', responsavel:'passou a responsabilidade para',
  aprovou:'aprovou', devolveu:'devolveu:',
  /* a publicação automática (1.2.0) e os comentários (1.4.0) */
  publicou:'publicou', falhou:'tentou publicar', ensaio:'fez o ensaio', comentou:'comentou na arte', restaurou:'voltou a uma versão anterior:' };
function stAprovHTML(pub, validas, todas){
  const min = stMin(), eu = stEu();
  const devolvidas = todas.filter(x => x.decisao === 'devolvida').slice(-1);
  let h = `<h3>Aprovação</h3>`;
  if (pub.status === 'ideia' || pub.status === 'producao'){
    h += `<p class="small muted" style="line-height:1.6;margin:6px 0 12px">Para ficar <b>pronta para publicar</b>, a publicação passa pelo grupo aprovador${min > 1 ? ` (${min} aprovações)` : ''}.
      Quem manda para aprovação não aprova a própria.</p>
      ${devolvidas.length ? `<div class="aviso-box warn">Devolvida por <b>${esc(devolvidas[0].nome)}</b>: ${esc(devolvidas[0].parecer || '')}</div>` : ''}
      <button class="btn solid mini" onclick="stMover('${pub.id}','aprovacao')">${ic('enviar')} Mandar para aprovação</button>`;
  } else if (pub.status === 'aprovacao'){
    const quem = (state.membros || []).find(m => m.registro === pub.enviado_por);
    h += `<p class="small muted" style="margin:6px 0 10px">Mandada por ${esc(quem?.nome || '—')}${pub.enviado_em ? ' em ' + esc(fmtDT(pub.enviado_em)) : ''}, versão ${pub.versao}</p>
      <div class="st-aprov-barra"><span style="width:${Math.min(100, 100 * validas.length / min)}%"></span></div>
      <p class="small" style="margin:6px 0 12px"><b>${validas.length} de ${min}</b> ${min === 1 ? 'aprovação' : 'aprovações'}${validas.length ? ': ' + validas.map(v => esc(v.nome)).join(', ') : ''}</p>
      ${podeAprovarStudio() && pub.enviado_por !== eu && !validas.some(v => v.registro === eu)
        ? `<div class="acts"><button class="btn solid mini" onclick="stModalDecidir('${pub.id}','aprovar')">${ic('check')} Aprovar</button>
           <button class="btn ghost mini" onclick="stModalDecidir('${pub.id}','devolver')">Devolver</button></div>`
        : pub.enviado_por === eu ? '<p class="small muted">Você mandou esta versão: a aprovação é de outra pessoa do grupo aprovador.</p>'
        : validas.some(v => v.registro === eu) ? '<p class="small muted">Você já aprovou esta versão.</p>'
        : '<p class="small muted">Esperando o grupo aprovador.</p>'}`;
  } else if (pub.status === 'pronta'){
    h += `<div class="aviso-box info" style="margin-top:8px">Aprovada${validas.length ? ' por ' + validas.map(v => esc(v.nome)).join(', ') : ''}. Publicar na data.</div>
      <button class="btn solid mini" onclick="stModalPublicada('${pub.id}')">${ic('check')} Marcar como publicada</button>`;
  } else if (pub.status === 'publicada'){
    h += `<p style="margin-top:8px">Publicada${pub.publicado_em ? ' em ' + esc(fmtDT(pub.publicado_em)) : ''}.</p>
      ${pub.link ? `<a class="btn ghost mini" href="${esc(pub.link)}" target="_blank" rel="noopener">${ic('link')} Ver no ar</a>`
        : `<button class="btn ghost mini" onclick="stModalPublicada('${pub.id}')">${ic('link')} Pôr o link</button>`}`;
  }
  return h;
}
function stModalDecidir(id, dec){
  abreModal(`<h3>${dec === 'aprovar' ? 'Aprovar' : 'Devolver para produção'}</h3>
    <div class="fld"><label for="dc-par">${dec === 'aprovar' ? 'Comentário (opcional)' : 'O que precisa mudar'}</label>
      <textarea id="dc-par" rows="3" placeholder="${dec === 'aprovar' ? 'Ex.: pode sair.' : 'Ex.: falta o crédito da foto; trocar “órtese” por “exoesqueleto”.'}"></textarea></div>
    ${dec === 'devolver' && typeof rvDevolverHTML === 'function' ? rvDevolverHTML() : ''}
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="stDecidirOk('${id}','${dec}')">${dec === 'aprovar' ? 'Aprovar' : 'Devolver'}</button></div>`, false, true);
  setTimeout(() => $('#dc-par')?.focus(), 30);
}
async function stDecidirOk(id, dec){
  /* os comentários na arte marcados vão junto com a devolução (1.4.0) */
  const naArte = dec === 'devolver' && typeof rvDevolverEscolhidos === 'function' ? rvDevolverEscolhidos() : { ids:[], texto:'' };
  const escrito = $('#dc-par').value.trim();
  if (dec === 'devolver' && !escrito && !naArte.ids.length) return toast('Diga o que precisa mudar.', true);
  const parecer = [escrito, naArte.texto ? 'Na arte:\n' + naArte.texto : ''].filter(Boolean).join('\n\n');
  const { data, error } = await sb.rpc('studio_decidir', { p: { id, decisao: dec, parecer } });
  const MOT = { propria:'Quem mandou para aprovação não aprova a própria.', ja_aprovou:'Você já aprovou esta versão.',
    fora_de_aprovacao:'A publicação não está mais em aprovação.' };
  if (error || data?.status !== 'ok') return toast(MOT[data?.status] || motivoRPC(data, error, 'Não deu'), true);
  if (naArte.ids.length) await rvMarcarDevolvidos(naArte.ids);
  fechaModal();
  toast(dec === 'devolver' ? 'Devolvida ao responsável.' : data.situacao === 'pronta' ? 'Aprovada: pronta para publicar.'
    : `Aprovação registrada. Falta${data.faltam > 1 ? 'm' : ''} ${data.faltam}.`);
  await stRecarregarTela();
}
async function stSalvarPlano(id){
  const p = stPlanoLer(); if (p.erro) return toast(p.erro, true);
  const antes = studioM.atual;
  if (antes?.status === 'pronta' && (p.legenda || '') !== (antes.legenda || '')
      && !await confirma('A publicação está aprovada. Com a legenda nova, ela volta para aprovação. Salvar?', 'Salvar')) return;
  const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { id, ...p } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível salvar'), true);
  toast(data.situacao === 'aprovacao' && antes?.status === 'pronta' ? 'Salvo; voltou para aprovação.' : 'Plano salvo.');
  await stCarregar(); await stPublicacao(antes.codigo);
}
async function stArquivar(id){
  if (!await confirma('Arquivar? Sai do quadro e do calendário; a página continua no endereço.', 'Arquivar')) return;
  await stMover(id, 'arquivada');
}
/* a arte: as imagens salvas, para ver e baixar */
async function stArte(pub){
  const urls = await stUrls(pub.imagens.map(x => x.caminho));
  const im = pub.imagens;
  const el = $('#st-arte-corpo'); if (!el) return;
  el.innerHTML = `<div class="st-carrossel" id="st-car">${im.map((x, i) => `<figure class="${i ? '' : 'on'}"><img src="${esc(urls(x.caminho))}" alt="Imagem ${i + 1}"></figure>`).join('')}
      ${im.length > 1 ? `<button class="cr-nav ant" onclick="stCar(-1)" aria-label="Anterior">${ic('back')}</button><button class="cr-nav prox" onclick="stCar(1)" aria-label="Próxima">${ic('chevron')}</button>` : ''}</div>
    ${im.length > 1 ? `<div class="st-car-pts">${im.map((x, i) => `<button class="${i ? '' : 'on'}" onclick="stCar(null,${i})" aria-label="Imagem ${i + 1}"></button>`).join('')}</div>` : ''}
    <div class="st-baixar">${im.length > 1 ? `<button class="btn solid mini" onclick="stBaixarTodas()">${ic('down')} Baixar todas (ZIP)</button>` : ''}
      ${im.map((x, i) => `<button class="btn ghost mini" onclick="stBaixar(${i})">${ic('down')} ${String(i + 1).padStart(2, '0')}</button>`).join('')}
      <span class="small muted">${im[0].largura} × ${im[0].altura} px</span></div>`;
  studioM.carI = 0;
}
function stCar(d, i){
  const fs = [...document.querySelectorAll('#st-car figure')]; if (!fs.length) return;
  studioM.carI = i ?? (studioM.carI + d + fs.length) % fs.length;
  fs.forEach((f, n) => f.classList.toggle('on', n === studioM.carI));
  document.querySelectorAll('.st-car-pts button').forEach((b, n) => b.classList.toggle('on', n === studioM.carI));
}
const stNomeImagem = (pub, i, x) => `${pub.codigo.toLowerCase()}-${String(i + 1).padStart(2, '0')}-${x.largura}x${x.altura}.${/png/.test(x.tipo || x.caminho) ? 'png' : 'jpg'}`;
async function stBaixar(i){
  const pub = studioM.atual, x = pub?.imagens?.[i]; if (!x) return;
  const { data, error } = await sb.storage.from('studio').createSignedUrl(x.caminho, 120, { download: stNomeImagem(pub, i, x) });
  if (error || !data?.signedUrl) return toast('Não foi possível baixar: ' + (error?.message || 'sem link'), true);
  const a = document.createElement('a'); a.href = data.signedUrl; a.download = stNomeImagem(pub, i, x);
  document.body.appendChild(a); a.click(); a.remove();
}
async function stBaixarTodas(){
  const pub = studioM.atual; if (!pub?.imagens?.length) return;
  toast('Juntando as imagens…');
  try {
    if (!window.JSZip) await carregarLib('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    const zip = new JSZip();
    const urls = await stUrls(pub.imagens.map(x => x.caminho));
    for (const [i, x] of pub.imagens.entries()){
      const r = await fetch(urls(x.caminho)); if (!r.ok) throw new Error('a imagem ' + (i + 1) + ' não veio');
      zip.file(stNomeImagem(pub, i, x), await r.blob());
    }
    const blob = await zip.generateAsync({ type:'blob' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = pub.codigo.toLowerCase() + '.zip';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch(e){ falha(e, 'Não foi possível baixar'); }
}
/* ============================================================
   ARTES PRONTAS (2.31.0)
   Imagens feitas fora do criador (Figma, Canva, código) entram como
   estão, na ordem escolhida, e seguem o caminho de sempre: viram a
   versão nova da publicação e passam pela aprovação. Nada é
   redesenhado. Do topo do Studio, cria a publicação (com o plano);
   da página de uma, troca a arte dela. A peça do criador, se havia,
   sai: a arte agora é outra.
   ============================================================ */
const ST_ARTE_TIPOS = ['image/png', 'image/jpeg'];
const ST_ARTE_MAX = 25 * 1024 * 1024;   // o limite do bucket "studio" (v23)
const ST_ARTE_CARROSSEL = 20;           // o máximo de um carrossel do Instagram
function stModalArtes(id){
  const pub = id ? (studioM.atual?.id === id ? studioM.atual : studioM.pubs.find(x => x.id === id)) : null;
  if (id && !pub) return toast('Publicação não encontrada. Recarregue a página.', true);
  stArtesSoltar();
  studioM.artesPub = pub;
  const avisos = pub ? [
    `As imagens viram a versão ${(pub.versao || 1) + 1} da arte${pub.imagens?.length ? '; as de agora ficam nas versões, e dá para voltar a elas' : ''}.`,
    pub.peca ? 'A peça feita no criador sai junto: a arte passa a ser estas imagens.' : '',
    pub.status === 'pronta' ? '<b>A publicação estava aprovada</b>: com a arte nova, ela volta para aprovação.' : '',
    pub.status === 'aprovacao' ? 'Ela está em aprovação: as aprovações que já houve eram da versão anterior.' : ''
  ].filter(Boolean).join(' ') : 'A publicação entra em <b>Em produção</b>. Para ficar <b>pronta para publicar</b>, passa pela aprovação.';
  abreModal(`<h3>${ic('subir')} Subir artes prontas${pub ? ' para ' + esc(pub.codigo) : ''}</h3>
    <p class="small muted" style="line-height:1.6;margin-bottom:14px">As imagens entram <b>como estão</b>, na ordem abaixo, sem passar pelo criador:
      PNG ou JPG, até 25 MB cada. ${avisos}</p>
    ${pub ? '' : stPlanoHTML({ redes:['instagram'], formato:'carrossel', responsavel: state.perfil?.registro })}
    <label class="st-solta" id="sa-solta" ondragover="event.preventDefault();this.classList.add('sobre')" ondragleave="this.classList.remove('sobre')"
      ondrop="event.preventDefault();this.classList.remove('sobre');stArtesEscolher(event.dataTransfer.files)">
      ${ic('subir')} <span id="sa-solta-t"><b>Escolher as imagens</b> ou soltar aqui</span>
      <input type="file" id="sa-arq" accept="image/png,image/jpeg" multiple hidden onchange="stArtesEscolher(this.files);this.value=''"></label>
    <div id="sa-lista" class="st-artes"></div>
    <div id="sa-aviso"></div>
    <div id="cr-prog" class="cr-prog"></div>
    <div class="acts" style="justify-content:flex-end;flex-wrap:wrap">
      <button class="btn ghost" onclick="stArtesSoltar();fechaModal()">Cancelar</button>
      ${!pub || ['ideia', 'producao'].includes(pub.status) ? `<button class="btn ghost" onclick="stArtesSalvar(true)">Salvar e mandar para aprovação</button>` : ''}
      <button class="btn solid" onclick="stArtesSalvar(false)">Salvar</button></div>`, pub ? 'largo' : 'imenso', true);
  if (!pub) stPlanoLigar();
}
/* as imagens escolhidas: em ordem de nome (01, 02… 10), depois das que já estavam */
async function stArtesEscolher(lista){
  const arqs = [...(lista || [])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric:true }));
  const recusadas = [];
  for (const arq of arqs){
    if (!ST_ARTE_TIPOS.includes(arq.type)){ recusadas.push(`${arq.name}: não é PNG nem JPG`); continue; }
    if (arq.size > ST_ARTE_MAX){ recusadas.push(`${arq.name}: passa de 25 MB`); continue; }
    const url = URL.createObjectURL(arq);
    const dim = await new Promise(ok => { const im = new Image();
      im.onload = () => ok([im.naturalWidth, im.naturalHeight]); im.onerror = () => ok(null); im.src = url; });
    if (!dim){ URL.revokeObjectURL(url); recusadas.push(`${arq.name}: a imagem não abriu`); continue; }
    (studioM.artes ||= []).push({ arq, url, w: dim[0], h: dim[1] });
  }
  stArtesDesenha(recusadas);
}
function stArtesDesenha(recusadas = []){
  const a = studioM.artes || [], el = $('#sa-lista'); if (!el) return;
  el.innerHTML = a.map((x, i) => `<figure class="st-arte-i">
      <img src="${esc(x.url)}" alt="Imagem ${i + 1}: ${esc(x.arq.name)}">
      <figcaption><b>${String(i + 1).padStart(2, '0')}</b><span>${x.w} × ${x.h}</span></figcaption>
      <div class="st-arte-bt">${i ? ibtn('back', 'Para antes', `stArtesMover(${i},-1)`) : ''}${i < a.length - 1 ? ibtn('chevron', 'Para depois', `stArtesMover(${i},1)`) : ''}${ibtn('x', 'Tirar', `stArtesTirar(${i})`)}</div>
    </figure>`).join('');
  const tamanhos = [...new Set(a.map(x => x.w + ' × ' + x.h))];
  const av = [
    recusadas.length ? `<div class="aviso-box err">Fic${recusadas.length > 1 ? 'aram' : 'ou'} de fora: ${recusadas.map(esc).join('; ')}.</div>` : '',
    tamanhos.length > 1 ? `<div class="aviso-box warn">As imagens têm tamanhos diferentes (${tamanhos.join(', ')}). No carrossel do Instagram, todas saem no formato da primeira.</div>` : '',
    a.length > ST_ARTE_CARROSSEL ? `<div class="aviso-box warn">São ${a.length} imagens: o carrossel do Instagram aceita até ${ST_ARTE_CARROSSEL}.</div>` : ''
  ].join('');
  $('#sa-aviso').innerHTML = av;
  $('#sa-solta-t').innerHTML = a.length ? `<b>Pôr mais imagens</b> ou soltar aqui` : `<b>Escolher as imagens</b> ou soltar aqui`;
  /* publicação nova: o formato acompanha a quantidade, enquanto for imagem ou carrossel */
  const f = $('#sp-formato');
  if (f && a.length && ['', 'imagem', 'carrossel'].includes(f.value)) f.value = a.length > 1 ? 'carrossel' : 'imagem';
}
function stArtesMover(i, d){
  const a = studioM.artes, j = i + d; if (!a?.[i] || !a[j]) return;
  [a[i], a[j]] = [a[j], a[i]]; stArtesDesenha();
}
function stArtesTirar(i){
  const [x] = studioM.artes.splice(i, 1); if (x) URL.revokeObjectURL(x.url);
  stArtesDesenha();
}
function stArtesSoltar(){ (studioM.artes || []).forEach(x => URL.revokeObjectURL(x.url)); studioM.artes = []; }
async function stArtesSalvar(mandar){
  const a = studioM.artes || [], pub = studioM.artesPub;
  if (!a.length) return toast('Escolha as imagens primeiro.', true);
  let plano = null;
  if (!pub){ plano = stPlanoLer(); if (plano.erro) return toast(plano.erro, true); }
  const prog = t => { const e = $('#cr-prog'); if (e) e.innerHTML = t ? `<span class="spin"></span> ${esc(t)}` : ''; };
  const botoes = on => document.querySelectorAll('#modal .acts .btn').forEach(b => b.disabled = !on);
  botoes(false);
  let id = pub?.id, codigo = pub?.codigo;
  const subidas = [];
  try {
    if (!id){
      prog('Criando a publicação…');
      const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { ...plano, status:'producao' } });
      if (error || data?.status !== 'ok') throw new Error(motivoRPC(data, error, 'o banco recusou a publicação'));
      id = data.id; codigo = data.codigo;
    }
    const marca = Date.now().toString(36), imagens = [];
    for (const [i, x] of a.entries()){
      prog(`Subindo a imagem ${i + 1} de ${a.length}…`);
      const cam = `${id}/arte-${marca}-${String(i + 1).padStart(2, '0')}.${x.arq.type === 'image/png' ? 'png' : 'jpg'}`;
      const { error } = await sb.storage.from('studio').upload(cam, x.arq, { contentType: x.arq.type });
      if (error) throw new Error(`a imagem ${i + 1} não subiu (${error.message})`);
      subidas.push(cam);
      const img = { caminho: cam, largura: x.w, altura: x.h, tipo: x.arq.type };
      /* o Instagram só aceita JPEG pela API: o PNG ganha um JPEG de publicação ao lado (1.2.0) */
      if (x.arq.type === 'image/png'){
        const j = await jpegDePublicacao(x.arq).catch(() => null);
        const camJ = cam.replace(/\.png$/, '.pub.jpg');
        if (j && !(await sb.storage.from('studio').upload(camJ, j, { contentType: 'image/jpeg' })).error){ subidas.push(camJ); img.publicar = camJ; }
      }
      imagens.push(img);
    }
    prog('Registrando…');
    const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { id, imagens, peca: null } });
    if (error || data?.status !== 'ok') throw new Error(motivoRPC(data, error, 'o banco recusou a arte'));
    subidas.length = 0;
    /* as artes de antes ficam no bucket: são a versão anterior (1.4.0, studio_versoes) */
    /* com arte, uma ideia já está em produção (o criador faz o mesmo, pela peça) */
    if (mandar){
      prog('Mandando para aprovação…');
      const r = await sb.rpc('studio_mover', { p_id: id, p_status: 'aprovacao' });
      if (r.error || r.data?.status !== 'ok') toast('Salvou, mas não foi para aprovação: ' + motivoRPC(r.data, r.error, 'recusado'), true);
    } else if (data.situacao === 'ideia'){
      await sb.rpc('studio_mover', { p_id: id, p_status: 'producao' });
    }
    stArtesSoltar(); fechaModal();
    toast(`${codigo}: ${imagens.length} ${imagens.length === 1 ? 'imagem salva' : 'imagens salvas'}${mandar ? ' e mandada' + (imagens.length > 1 ? 's' : '') + ' para aprovação' : ''}.`);
    await stCarregar();
    if (location.hash === '#/' + codigo) await stRecarregarTela(); else location.hash = '#/' + codigo;
  } catch(e){
    /* o que subiu e não foi registrado não fica perdido no bucket */
    if (subidas.length) sb.storage.from('studio').remove(subidas).catch(() => {});
    if (id && !pub) studioM.artesPub = { id, codigo, status:'producao', versao:1, imagens:[] };
    prog(''); botoes(true);
    toast('Não foi possível salvar: ' + e.message + (id && !pub ? `. ${codigo} foi criada; tente de novo para pôr as imagens.` : ''), true);
  }
}

/* ============================================================
   CONFIGURAÇÕES
   Acesso e aprovação e as contas são da gestão do Studio (admin e
   quem aprova). Os recursos, de todo mundo que entra no Studio.
   ============================================================ */
/* A imprensa do site saiu do Studio com a 1.0.0: mora no painel do Site,
   no SOMA (Administração › Site), com a mesma tabela (site_imprensa). */
/* Integrações (1.1.0): a conta do Instagram, desenhada por src/telas/integracoes.ts */
const ST_ABAS_CONFIG = [['acesso', 'Acesso e aprovação'], ['contas', 'Contas da equipe'], ['integracoes', 'Integrações'], ['recursos', 'Recursos de imagem']];
const stGestor = () => podeAprovarStudio();
async function stConfig(aba){
  if (!ST_ABAS_CONFIG.some(a => a[0] === aba)) aba = 'acesso';
  $('#main').innerHTML = `${stTopo('Configurações', '', '')}
    ${stNav('config')}
    <nav class="abas">${ST_ABAS_CONFIG.map(([k, l]) => `<a href="#/config/${k}" class="${aba === k ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div id="st-cfg"><div class="carregando"><span class="spin"></span></div></div>`;
  if (aba === 'acesso') return stCfgAcesso();
  if (aba === 'contas') return stCfgContas();
  if (aba === 'integracoes') return abrirIntegracoes($('#st-cfg'));
  return stCfgRecursos();
}

/* ---------------- acesso e aprovação ---------------- */
function stGruposPicker(id, sel, pode){
  const gs = (state.grupos || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  return `<div class="st-gp" id="${id}">${gs.map(g => `<label class="st-gp-i${sel.includes(g.id) ? ' on' : ''}">
      <input type="checkbox" value="${g.id}" ${sel.includes(g.id) ? 'checked' : ''} ${pode ? '' : 'disabled'}
        onchange="this.parentElement.classList.toggle('on',this.checked);stCfgResumo()">
      <span class="nm">${esc(g.nome)}</span>${g.pai_id && grupoPorId(g.pai_id) ? `<span class="pai">em ${esc(grupoPorId(g.pai_id).nome)}</span>` : ''}</label>`).join('')
    || '<p class="small muted">Os grupos ainda não carregaram.</p>'}</div>`;
}
const stMarcados = id => [...document.querySelectorAll(`#${id} input:checked`)].map(i => +i.value);
function stQuemEsta(ids){
  const nomes = new Set(ids.map(i => grupoPorId(i)?.nome).filter(Boolean));
  return (state.membros || []).filter(m => ['Ativo', 'Em pausa / avaliação'].includes(m.status)
    && [...gruposEfetivos(m)].some(n => nomes.has(n)));
}
function stCfgResumo(){
  const a = stMarcados('st-gp-acesso'), p = stMarcados('st-gp-aprov');
  const ea = stQuemEsta([...a, ...p]), ep = stQuemEsta(p);
  const lista = ms => ms.slice(0, 8).map(m => avatarFoto(m, 24, 9)).join('') + (ms.length > 8 ? `<span class="mais">+${ms.length - 8}</span>` : '');
  $('#st-cfg-res').innerHTML = `<div><b>${ea.length}</b> ${ea.length === 1 ? 'pessoa entra' : 'pessoas entram'} no Studio (além de admin) <span class="pj-rostos">${lista(ea)}</span></div>
    <div><b>${ep.length || 'Admin'}</b> ${ep.length ? (ep.length === 1 ? 'pessoa aprova' : 'pessoas aprovam') : 'aprova, enquanto não houver grupo aprovador'} <span class="pj-rostos">${lista(ep)}</span></div>`;
}
function stCfgAcesso(){
  const c = state.studioCfg || {}, pode = stGestor();
  $('#st-cfg').innerHTML = `${pode ? '' : '<div class="aviso-box info">Somente leitura. Edição: admin e aprovadores.</div>'}
    <div class="st-cfg-2">
      <section class="card"><h3>Quem entra no Studio</h3>
        <p class="small muted" style="line-height:1.6;margin:4px 0 12px">Os grupos que usam o Studio. Quem está num subgrupo entra também.
          Sem nenhum, só admin e quem aprova entram.</p>
        ${stGruposPicker('st-gp-acesso', c.grupos_acesso || [], pode)}</section>
      <section class="card"><h3>Quem aprova</h3>
        <p class="small muted" style="line-height:1.6;margin:4px 0 12px">Antes de ficar <b>pronta para publicar</b>, a publicação passa por
          membros destes grupos, exceto quem enviou. Sem grupo, aprova o admin. Quem aprova também configura o Studio.</p>
        ${stGruposPicker('st-gp-aprov', c.grupos_aprovadores || [], pode)}
        <div class="st-plano-2" style="margin-top:14px">
          <div class="fld"><label for="st-min">Aprovações necessárias</label><select id="st-min" ${pode ? '' : 'disabled'}>${[1, 2, 3].map(n =>
            `<option value="${n}"${(c.aprovacoes_minimas || 1) === n ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
          <label class="cr-chave" style="align-self:end;margin-bottom:14px"><input type="checkbox" id="st-lemb" ${c.lembrete_email !== false ? 'checked' : ''} ${pode ? '' : 'disabled'}>
            Lembrete por e-mail na véspera</label></div>
        <p class="small muted" style="line-height:1.6">O lembrete sai para quem responde pela publicação (e para quem aprova, se ela ainda não foi aprovada),
          mesmo para quem escolheu receber só resumo ou só no portal: é compromisso com dia marcado.</p></section>
    </div>
    <div class="card st-cfg-res" id="st-cfg-res"></div>
    ${pode ? `<div class="acts" style="justify-content:flex-end;margin-top:14px"><button class="btn solid" onclick="stCfgSalvarAcesso()">${ic('check')} Salvar</button></div>` : ''}`;
  stCfgResumo();
}
async function stCfgSalvarAcesso(){
  const dados = { grupos_acesso: stMarcados('st-gp-acesso'), grupos_aprovadores: stMarcados('st-gp-aprov'),
    aprovacoes_minimas: +$('#st-min').value, lembrete_email: $('#st-lemb').checked };
  if (!dados.grupos_aprovadores.length && !await confirma('Sem grupo aprovador, só admin aprova. Continuar?', 'Continuar')) return;
  const eu = (state.membros || []).find(m => m.registro === stEu());
  const nomes = new Set(dados.grupos_aprovadores.map(i => grupoPorId(i)?.nome));
  if (!souAdmin() && !tenhoPapel('lideranca') && ![...gruposEfetivos(eu)].some(n => nomes.has(n))
      && !await confirma('Você não está em nenhum dos grupos aprovadores escolhidos: depois de salvar, não poderá mais mexer aqui. Continuar?', 'Continuar')) return;
  const { data, error } = await sb.from('studio_config').update(dados).eq('id', true).select();
  if (error || (Array.isArray(data) && !data.length)) return toast('Não foi possível salvar' + (error ? ': ' + error.message : ': sem permissão.'), true);
  await carregarStudioConfig();
  toast('Configuração salva.');
  if (!podeStudio()){ location.hash = '#/'; return; }
  stCfgAcesso();
}

/* ---------------- contas e integrações ---------------- */
/* O usuário vai nas artes (@neurodynamics); o link, no rodapé do Full
   mailer (v30). Sem link, o mailer monta o que der pelo usuário
   (linkDaConta, na casca): o placeholder mostra o que vai sair. */
const ST_CONTAS = [['instagram', 'Instagram', '@neurodynamics'], ['linkedin', 'LinkedIn', 'NeuroDynamics'], ['youtube', 'YouTube', '@neurodynamics'],
  ['tiktok', 'TikTok', '@neurodynamics'], ['x', 'X', '@neurodynamics'], ['facebook', 'Facebook', 'NeuroDynamics'], ['site', 'Site', 'neurodynamics.dev']];
function stCfgContas(){
  const c = state.studioCfg || {}, contas = c.contas || {}, links = c.links || {}, pode = stGestor();
  const derivado = k => linkDaConta(k, { contas }) || 'https://…';
  $('#st-cfg').innerHTML = `<div class="st-cfg-2">
    <section class="card"><h3>As contas da equipe</h3>
      <p class="small muted" style="line-height:1.6;margin:4px 0 12px">O usuário entra no rodapé das artes e na tela de encerramento dos vídeos.
        O link entra no rodapé dos e-mails do Full mailer. ${dica('Sem link, o e-mail usa o endereço montado a partir do usuário, quando a rede permite (Instagram, YouTube, TikTok, X e site). LinkedIn e Facebook precisam do link.')}</p>
      <div class="st-conta-cab"><span>Usuário</span><span>Link</span></div>
      ${ST_CONTAS.map(([k, l, ph]) => `<div class="fld"><label for="ct-${k}">${l}</label>
        <div class="st-conta-linha"><input id="ct-${k}" value="${esc(contas[k] || '')}" placeholder="${ph}" ${pode ? '' : 'disabled'}
            oninput="stCfgLinkPh('${k}')" aria-label="${l}: usuário">
          <input id="lk-${k}" type="url" value="${esc(links[k] || '')}" placeholder="${esc(derivado(k))}" ${pode ? '' : 'disabled'} aria-label="${l}: link"></div></div>`).join('')}
    </section>
    <section class="card"><h3>Unsplash</h3>
      <p class="small muted" style="line-height:1.6;margin:4px 0 12px">Com a chave, a busca de fotos do Unsplash acontece dentro do criador,
        e o crédito do fotógrafo entra sozinho. Sem ela, a busca abre o site e a foto entra por link.</p>
      <div class="fld"><label for="ct-us">Access Key</label><input id="ct-us" value="${esc(c.unsplash_chave || '')}" placeholder="a chave de acesso (não a Secret Key)" ${pode ? '' : 'disabled'}></div>
      <ol class="st-passos-txt"><li>Entre em <a href="https://unsplash.com/oauth/applications" target="_blank" rel="noopener">unsplash.com/oauth/applications</a> com a conta da equipe.</li>
        <li><b>New Application</b>, aceite os termos e dê um nome (ex.: Studio NeuroDynamics).</li>
        <li>Copie a <b>Access Key</b> e cole aqui. A chave de demonstração permite 50 buscas por hora.</li></ol>
    </section>
    <section class="card"><h3>Pexels</h3>
      <p class="small muted" style="line-height:1.6;margin:4px 0 12px">Com a chave, o banco de imagens busca também no Pexels
        e acha o endereço das fotos de lá.</p>
      <div class="fld"><label for="ct-px">API Key</label><input id="ct-px" value="${esc(c.pexels_chave || '')}" placeholder="a chave da API do Pexels" ${pode ? '' : 'disabled'}></div>
      <ol class="st-passos-txt"><li>Entre em <a href="https://www.pexels.com/api/" target="_blank" rel="noopener">pexels.com/api</a> com a conta da equipe.</li>
        <li>Peça a chave e copie a <b>API Key</b> para cá. A mesma chave busca as fotos e os vídeos.</li></ol>
    </section>
    <section class="card"><h3>Pixabay</h3>
      <p class="small muted" style="line-height:1.6;margin:4px 0 12px">Com a chave, o banco de imagens busca no Pixabay fotos,
        ilustrações e vídeos (b-roll), de licença livre para uso comercial.</p>
      <div class="fld"><label for="ct-pb">API Key</label><input id="ct-pb" value="${esc(c.pixabay_chave || '')}" placeholder="a chave da API do Pixabay" ${pode ? '' : 'disabled'}></div>
      <ol class="st-passos-txt"><li>Entre em <a href="https://pixabay.com/api/docs/" target="_blank" rel="noopener">pixabay.com/api/docs</a> com a conta da equipe.</li>
        <li>A chave aparece na própria página, em <b>Parameters › key</b>: copie para cá.</li></ol>
    </section></div>
    ${pode ? `<div class="acts" style="justify-content:flex-end;margin-top:14px"><button class="btn solid" onclick="stCfgSalvarContas()">${ic('check')} Salvar</button></div>` : ''}`;
}
/* o placeholder do link acompanha o usuário digitado */
function stCfgLinkPh(k){
  const el = $('#lk-' + k); if (el) el.placeholder = linkDaConta(k, { contas: { [k]: $('#ct-' + k).value.trim() } }) || 'https://…';
}
async function stCfgSalvarContas(){
  const contas = Object.fromEntries(ST_CONTAS.map(([k]) => [k, $('#ct-' + k).value.trim()]).filter(([, v]) => v));
  const links = Object.fromEntries(ST_CONTAS.map(([k]) => [k, $('#lk-' + k).value.trim()]).filter(([, v]) => v));
  const ruim = Object.entries(links).find(([, v]) => !/^https?:\/\/\S+$/i.test(v));
  if (ruim) return toast(`O link de ${ST_CONTAS.find(([k]) => k === ruim[0])[1]} precisa começar com https://.`, true);
  const dados = { contas, links, unsplash_chave: $('#ct-us').value.trim() || null, pexels_chave: $('#ct-px').value.trim() || null,
    pixabay_chave: $('#ct-pb')?.value.trim() || null };
  let { data, error } = await sb.from('studio_config').update(dados).eq('id', true).select();
  let semLinks = false;
  /* sem a 1.3.0, a coluna da chave do Pixabay não existe: salva o resto */
  let semPixabay = false;
  if (error && /pixabay/.test(error.message || '')){
    delete dados.pixabay_chave; semPixabay = !!$('#ct-pb')?.value.trim();
    ({ data, error } = await sb.from('studio_config').update(dados).eq('id', true).select());
  }
  /* sem a 2.24.0, a coluna da chave do Pexels não existe: salva o resto */
  if (error && /pexels/.test(error.message || '')){
    delete dados.pexels_chave;
    ({ data, error } = await sb.from('studio_config').update(dados).eq('id', true).select());
  }
  /* sem a v30, a coluna dos links não existe: salva o resto e avisa */
  if (error && /links/.test(error.message || '')){
    delete dados.links; semLinks = true;
    ({ data, error } = await sb.from('studio_config').update(dados).eq('id', true).select());
  }
  if (error || (Array.isArray(data) && !data.length)) return toast('Não foi possível salvar' + (error ? ': ' + error.message : ': sem permissão.'), true);
  await carregarStudioConfig();
  toast(semLinks ? 'Usuários salvos. Os links precisam da migração v30.' : semPixabay ? 'Contas salvas. A chave do Pixabay precisa da migração db/studio-1.3.0_banco.sql.' : 'Contas salvas.', semLinks || semPixabay);
  stCfgContas();
}

/* ---------------- recursos de imagem ---------------- */
const ST_RECURSO_TIPOS = { pasta:'Pasta do Drive', album:'Álbum compartilhado', repositorio:'Repositório', banco:'Banco de imagens', video:'Vídeos', marca:'Marca e logos', outro:'Outro' };
async function stCfgRecursos(){
  const { data, error } = await sb.from('studio_recursos').select('*').order('ordem').order('titulo');
  if (error){ $('#st-cfg').innerHTML = `<div class="aviso-box err">Os recursos não carregaram: ${esc(error.message)}.</div>`; return; }
  studioM.recursos = data || [];
  const porTipo = Object.keys(ST_RECURSO_TIPOS).map(t => [t, studioM.recursos.filter(r => r.tipo === t)]).filter(([, l]) => l.length);
  $('#st-cfg').innerHTML = `<p class="small muted" style="line-height:1.6;margin-bottom:14px">Onde estão as fotos e os vídeos da equipe: pastas do Drive,
      álbuns compartilhados, repositórios, bancos de imagem. Quem entra no Studio cadastra; para usar uma foto no criador, baixe e use <b>Enviar</b>.</p>
    <div class="acts" style="margin-bottom:14px"><button class="btn solid mini" onclick="stRecModal()">${ic('plus')} Recurso</button>
      <a class="btn ghost mini" href="https://brand.neurodynamics.dev" target="_blank" rel="noopener">${ic('link')} Manual da marca</a></div>
    ${porTipo.length ? porTipo.map(([t, l]) => `<h4 class="adm-grupo">${esc(ST_RECURSO_TIPOS[t])}</h4>
      <div class="st-recs">${l.map(stRecCartao).join('')}</div>`).join('')
      : `<div class="vazio"><div class="glyph">▣</div><h3>Nenhum recurso</h3><p>Cadastre a pasta de fotos do Drive, o álbum do último evento, o repositório com as fotos dos projetos.</p>
        <button class="btn solid" onclick="stRecModal()">Cadastrar o primeiro</button></div>`}`;
}
function stRecCartao(r){
  let host = ''; try { host = new URL(r.url).host.replace(/^www\./, ''); } catch(e){}
  const pode = r.criado_por === stEu() || stGestor();
  return `<div class="st-rec"><a href="${esc(r.url)}" target="_blank" rel="noopener" class="st-rec-a">
      <span class="ico">${ic(r.tipo === 'video' ? 'play' : r.tipo === 'repositorio' ? 'ramo' : r.tipo === 'marca' ? 'studio' : r.tipo === 'pasta' ? 'pasta' : 'imagem')}</span>
      <span class="tx"><span class="nm">${esc(r.titulo)}</span>${r.descricao ? `<span class="ds">${esc(r.descricao)}</span>` : ''}<span class="hs">${esc(host)} ↗</span></span></a>
    ${pode ? `<span class="bts">${ibtn('pencil', 'Editar', `stRecModal('${r.id}')`)}${ibtn('trash', 'Apagar', `stRecApagar('${r.id}')`)}</span>` : ''}</div>`;
}
function stRecModal(id){
  const r = (studioM.recursos || []).find(x => x.id === id) || {};
  abreModal(`<h3>${ic('pasta')} ${id ? 'Editar recurso' : 'Novo recurso'}</h3>
    <div class="fld"><label for="rc-tit">Nome</label><input id="rc-tit" value="${esc(r.titulo || '')}" placeholder="Ex.: Fotos do Cybathlon 2024"></div>
    <div class="st-plano-2"><div class="fld"><label for="rc-tipo">Tipo</label><select id="rc-tipo">${Object.entries(ST_RECURSO_TIPOS).map(([k, l]) =>
      `<option value="${k}"${(r.tipo || 'pasta') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="fld"><label for="rc-url">Link</label><input id="rc-url" type="url" value="${esc(r.url || '')}" placeholder="https://drive.google.com/…"></div></div>
    <div class="fld"><label for="rc-desc">O que tem lá (opcional)</label><textarea id="rc-desc" rows="2">${esc(r.descricao || '')}</textarea></div>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="stRecSalvar('${id || ''}')">Salvar</button></div>`, 'largo', true);
}
async function stRecSalvar(id){
  const d = { titulo: $('#rc-tit').value.trim(), tipo: $('#rc-tipo').value, url: $('#rc-url').value.trim(), descricao: $('#rc-desc').value.trim() || null };
  if (!d.titulo || !d.url) return toast('Nome e link, os dois.', true);
  if (!/^https?:\/\//i.test(d.url)) return toast('O link precisa começar com https://', true);
  const { error } = id ? await sb.from('studio_recursos').update(d).eq('id', id)
    : await sb.from('studio_recursos').insert({ ...d, criado_por: stEu() });
  if (error) return toast('Não foi possível salvar: ' + error.message, true);
  fechaModal(); toast('Recurso salvo.'); stCfgRecursos();
}
async function stRecApagar(id){
  if (!await confirma('Apagar este recurso da lista? (A pasta em si continua onde está.)', 'Apagar')) return;
  const { error } = await sb.from('studio_recursos').delete().eq('id', id);
  if (error) return toast(error.message, true);
  stCfgRecursos();
}

function stDestinos(pub){
  const el = $('#st-destinos');
  if (!studioM.destinos){ el.textContent = 'Destinos disponíveis após a migração 1.8.0.'; return; }
  const lista = studioM.destinos.filter(d => d.publicacao_id === pub.id);
  el.innerHTML = '<h3>Destinos</h3>' + lista.map(d => `<article><b>${esc(STUDIO_REDES[d.rede]?.l || d.rede)}</b>
    <span>${esc(d.estado)} · ${esc(fmtDT(d.data_destino))}</span>
    ${d.link?.startsWith('https://') ? `<a href="${esc(d.link)}" target="_blank" rel="noopener">Ver publicação</a>` : ''}
    ${podeAprovarStudio() && !(d.rede === 'instagram' && (pub.ig_media_id || (pub.publicar_auto !== false && pub.status === 'pronta'))) ?
    `<button class="btn mini" data-editar="${esc(d.rede)}">Registrar</button>` : ''}</article>`).join('')
    + `<div class="acts"><select id="st-adaptar" aria-label="Canal da adaptação">${['linkedin','instagram','facebook'].map(r=>`<option value="${r}">${STUDIO_REDES[r].l}</option>`).join('')}</select><button class="btn mini" id="st-adaptar-ok">Criar adaptação</button></div>`;
  el.querySelectorAll('[data-editar]').forEach(b => b.onclick = () => {
    const d = lista.find(x => x.rede === b.dataset.editar);
    const data = d.data_destino ? new Date(d.data_destino) : null;
    const local = data ? new Date(+data-data.getTimezoneOffset()*60000).toISOString().slice(0,16) : '';
    abreModal(`<h3>Registrar destino · ${esc(STUDIO_REDES[d.rede].l)}</h3><form id="st-dest-form">
      <label>Estado <select name="estado">${['pendente','agendada','publicada'].map(e=>`<option ${e===d.estado?'selected':''}>${e}</option>`).join('')}</select></label>
      <label>Data e hora <input type="datetime-local" name="data" value="${local}"></label>
      <label>Link da publicação <input type="url" name="link" value="${esc(d.link || '')}"></label>
      <button class="btn solid">Guardar registro</button></form>`);
    $('#st-dest-form').onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target);
      const {error} = await sb.rpc('studio_destino_registrar',{p_id:pub.id,p_rede:d.rede,p_versao:pub.versao,p_estado:f.get('estado'),
        p_data:f.get('data') ? new Date(f.get('data')).toISOString() : null,p_link:f.get('link')});
      if(error) return toast(error.message,true);
      fechaModal(); await stRecarregarTela();
    };
  });
  $('#st-adaptar-ok').onclick = async e => {
    const b=e.currentTarget; b.disabled=true;
    try {
      const {data,error}=await sb.rpc('studio_adaptar',{p_id:pub.id,p_rede:$('#st-adaptar').value});
      if(error || data?.status!=='ok') return toast(motivoRPC(data,error,'Não foi possível criar a adaptação'),true);
      location.hash='#/'+data.codigo;
    } finally { b.disabled=false; }
  };
}

async function stCampanhas(id){
  const main=$('#main');
  const [camp,colecoes,vinculos]=await Promise.all([sb.from('studio_campanhas').select('*').order('prazo'),
    sb.from('foto_colecoes').select('id,nome'),sb.from('studio_campanha_pecas').select('*')]);
  if(camp.error || colecoes.error || vinculos.error){
    main.innerHTML=stTopo('Campanhas','Confira o acesso e a migração 1.8.0.',[]); return;
  }
  if(!id){
    main.innerHTML=stTopo('Campanhas','Planejamento e resultados da equipe.', ['<button class="btn solid" id="camp-nova">Nova campanha</button>'])
      + camp.data.map(c=>`<article class="card"><h2><a href="#/campanhas/${esc(c.id)}">${esc(c.nome)}</a></h2><p>${esc(c.objetivo)}</p><small>${esc(c.prazo || 'Sem prazo')}</small></article>`).join('');
    $('#camp-nova').onclick=()=>{
      abreModal(`<h3>Nova campanha</h3><form id="camp-form"><label>Nome <input required name="nome"></label><label>Objetivo <textarea required name="objetivo"></textarea></label>
        <label>Prazo <input type="date" name="prazo"></label><label>Responsável <select name="responsavel">${state.membros.map(m=>`<option value="${m.registro}" ${m.registro===stEu()?'selected':''}>${esc(m.nome)}</option>`).join('')}</select></label>
        <label>Coleção de mídia <select name="colecao_id"><option value="">Sem coleção</option>${colecoes.data.map(c=>`<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></label><button class="btn solid">Criar</button></form>`);
      $('#camp-form').onsubmit=async e=>{
        e.preventDefault();const f=Object.fromEntries(new FormData(e.target)); const b=e.submitter;b.disabled=true;
        const {data,error}=await sb.from('studio_campanhas').insert({...f, prazo:f.prazo||null,colecao_id:f.colecao_id||null}).select('id').single();
        if(error){b.disabled=false;return toast(error.message,true)} fechaModal(); location.hash='#/campanhas/'+data.id;
      };
    };return;
  }
  const c=camp.data.find(c=>c.id===id);if(!c)return stNaoAchou('campanha');
  const ids=new Set(vinculos.data.filter(v=>v.campanha_id===id).map(v=>v.publicacao_id));
  const pecas=studioM.pubs.filter(p=>ids.has(p.id)), livres=studioM.pubs.filter(p=>!vinculos.data.some(v=>v.publicacao_id===p.id) && p.status!=='arquivada');
  const destinos=(studioM.destinos || []).filter(d=>ids.has(d.publicacao_id));
  const resumo=[...new Set(destinos.map(d=>d.rede))].map(r=>{
    const linhas=destinos.filter(d=>d.rede===r);return `<li>${esc(STUDIO_REDES[r]?.l||r)} · ${linhas.filter(d=>d.estado==='publicada').length} de ${linhas.length} publicados</li>`;
  }).join('');
  const metricas=ids.size ? await sb.from('studio_ig_midias_ultimas').select('publicacao_id,alcance,interacoes').in('publicacao_id',[...ids]) : {data:[]};
  main.innerHTML=stTopo(c.nome,esc(c.objetivo),['<a class="btn ghost" href="#/campanhas">Campanhas</a>'])+
    `<section class="card"><p>${esc(state.membros.find(m=>m.registro===c.responsavel)?.nome || c.responsavel)} · ${esc(c.prazo || 'Sem prazo')}</p>
    ${c.colecao_id?`<a href="#/banco/colecao/${c.colecao_id}">Abrir coleção · ${esc(colecoes.data.find(x=>x.id===c.colecao_id)?.nome)}</a>`:''}
    <h2>Peças</h2><ul>${pecas.map(p=>`<li><a href="#/${esc(p.codigo)}">${esc(p.codigo)} · ${esc(p.titulo)}</a></li>`).join('')}</ul>
    ${livres.length?`<select id="camp-peca" aria-label="Peça para vincular">${livres.map(p=>`<option value="${p.id}">${esc(p.codigo)} · ${esc(p.titulo)}</option>`).join('')}</select><button id="camp-vincular" class="btn mini">Vincular peça</button>`:''}
    <h2>Resultados por canal</h2><ul>${resumo}</ul>${(metricas.data||[]).map(m=>`<p>Instagram · ${esc(pecas.find(p=>p.id===m.publicacao_id)?.codigo)} · alcance ${esc(m.alcance??'—')} · interações ${esc(m.interacoes??'—')}</p>`).join('')}
    <label for="camp-conclusao">Conclusão da equipe</label><textarea id="camp-conclusao">${esc(c.conclusao||'')}</textarea><button id="camp-salvar" class="btn mini">Guardar conclusão</button></section>`;
  if($('#camp-vincular')) $('#camp-vincular').onclick=async()=>{
    const {error}=await sb.from('studio_campanha_pecas').insert({campanha_id:id,publicacao_id:$('#camp-peca').value});
    if(error)return toast(error.message,true); await stCampanhas(id);
  };
  $('#camp-salvar').onclick=async()=>{
    const {error}=await sb.from('studio_campanhas').update({conclusao:$('#camp-conclusao').value}).eq('id',id);
    toast(error?error.message:'Conclusão guardada.',!!error);
  };
}
