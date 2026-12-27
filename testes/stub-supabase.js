/* ============================================================
   Supabase falso do Studio
   O build de teste (vite build --mode teste) troca o
   @supabase/supabase-js por este arquivo: nenhum teste depende de
   rede, de conta ou do banco de produção.

   Os dados e as regras vêm do stub do SOMA (membro/testes/stub-
   supabase.js e stub-fotos.js), recortados para o Studio: as
   publicações, as aprovações, o histórico, os recursos, os temas e
   as fotos. As fases novas (Instagram, publicação automática, banco
   de imagens, versões, comentários, Figma) acrescentam as suas
   tabelas e funções, com as mesmas regras das migrações.

   O que o teste confere:
     window.__escritas    { tabela, op, dados } de cada insert/update/upsert/delete
     window.__rpcs        { nome, p } de cada função chamada
     window.__uploads     { bucket, caminho, tipo } de cada arquivo subido
     window.__invocacoes  { nome, corpo } de cada Edge Function chamada
     window.__stubDados   os dados, para o teste olhar ou mudar

   O que o teste escolhe (window.__teste, num addInitScript):
     conta: 'ana' (admin, aprova; o padrão) | 'bruno' (só entra) | 'diego' (fora do Studio)
     semSessao: true          ninguém logado (a tela de login)
     encerrada: true          conta_ativa responde falso
     semInstagram: true       a integração não está conectada
     igFalha: '<motivo>'      a Edge Function do Instagram responde erro
   ============================================================ */

const T = () => (window.__teste || {});
const agora = () => new Date().toISOString();
const dia = (d, h) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h ?? 18, 0, 0, 0); return x.toISOString(); };
const isoD = (d) => dia(d, 12).slice(0, 10);
const anota = (chave, v) => (window[chave] ||= []).push(v);

const CONTAS = {
  ana:   { id: 'u1', registro: 4,  papel: 'admin',   pode: { acessar: true,  aprovar: true,  gestor: true } },
  bruno: { id: 'u2', registro: 11, papel: 'leitura', pode: { acessar: true,  aprovar: false, gestor: false } },
  diego: { id: 'u3', registro: 23, papel: 'leitura', pode: { acessar: false, aprovar: false, gestor: false } }
};
const conta = () => CONTAS[T().conta || 'ana'];

const D = {
  perfis: [
    { id: 'u1', nome: 'Ana Figueiredo', email: 'ana@neurodynamics.dev', papel: 'admin', registro: 4 },
    { id: 'u2', nome: 'Bruno Tavares', email: 'bruno@neurodynamics.dev', papel: 'leitura', registro: 11 },
    { id: 'u3', nome: 'Diego Prado', email: 'diego@neurodynamics.dev', papel: 'leitura', registro: 23 }],
  membros: [
    { registro: 4, nome: 'Ana Figueiredo', cargo: 'Gerente de projeto', departamento: 'Engenharia', status: 'Ativo', grupos: ['Órtese', 'Gestão'] },
    { registro: 11, nome: 'Bruno Tavares', cargo: 'Pesquisador', departamento: 'Pesquisa', status: 'Ativo', grupos: ['Sinais'] },
    { registro: 17, nome: 'Carla Mendonça', cargo: 'Desenvolvedora', departamento: 'Engenharia', status: 'Ativo', grupos: ['Firmware', 'NRO_MANAGERS'] },
    { registro: 23, nome: 'Diego Prado', cargo: 'Designer', departamento: 'Comunicação', status: 'Ativo', grupos: ['Marca'] }],
  grupos: [
    { id: 1, nome: 'Órtese', prefixo: 'ORT', ativo: true, ordem: 4, pai_id: null },
    { id: 2, nome: 'Sinais', prefixo: 'SIN', ativo: true, ordem: 3, pai_id: null },
    { id: 5, nome: 'NRO_LEADERSHIP', prefixo: 'LEA', ativo: true, ordem: 5, pai_id: null },
    { id: 6, nome: 'NRO_MANAGERS', prefixo: 'MAN', ativo: true, ordem: 6, pai_id: 5 }],

  /* ---- v23: o Studio (as mesmas publicações do stub do SOMA) ---- */
  studio_config: [{ id: true, grupos_acesso: [2], grupos_aprovadores: [6], aprovacoes_minimas: 1, lembrete_email: true,
    contas: { instagram: '@neurodynamics.dev', linkedin: 'NeuroDynamics' }, unsplash_chave: null, pexels_chave: null,
    links: { linkedin: 'https://www.linkedin.com/company/neurodynamics' }, publicacao_auto: true }],
  studio_publicacoes: [
    { id: 'p1', numero: 1, codigo: 'POST-1', titulo: 'Mostrar a bancada de testes da órtese num reels', status: 'ideia', categoria: 'bastidores', modelo: 'bastidores',
      pilar: 'conectar', redes: ['instagram'], formato: 'reels', data_publicacao: null, responsavel: 11, criado_por: 11, imagens: [], versao: 1,
      criado_em: dia(-6), atualizado_em: dia(-6) },
    { id: 'p2', numero: 2, codigo: 'POST-2', titulo: 'Aniversário da Carla', status: 'producao', categoria: 'aniversario', modelo: 'aniversario',
      pilar: 'conectar', redes: ['instagram'], formato: 'imagem', data_publicacao: dia(1, 10), responsavel: 4, criado_por: 4, versao: 2,
      imagens: [{ caminho: 'p2/arte-a-01.jpg', largura: 1440, altura: 1800, tipo: 'image/jpeg' }],
      legenda: 'Hoje é dia de celebrar a Carla!', colaboradores: '@labbio.ufmg', notas: 'Marcar a Carla na foto.',
      peca: null, criado_em: dia(-3), atualizado_em: dia(-1) },
    { id: 'p3', numero: 3, codigo: 'POST-3', titulo: 'Na mídia: Jornal Nacional', status: 'aprovacao', categoria: 'na_midia', modelo: 'na_midia',
      pilar: 'institucional', redes: ['instagram', 'linkedin'], formato: 'carrossel', data_publicacao: dia(3, 12), responsavel: 11, criado_por: 11,
      enviado_por: 11, enviado_em: dia(-1), versao: 1, imagens: [{ caminho: 'p3/arte-b-01.jpg', largura: 1440, altura: 1800, tipo: 'image/jpeg' },
        { caminho: 'p3/arte-b-02.png', largura: 1440, altura: 1800, tipo: 'image/png' }], legenda: 'Saímos no Jornal Nacional!', criado_em: dia(-2), atualizado_em: dia(-1) },
    { id: 'p4', numero: 4, codigo: 'POST-4', titulo: 'Demo Day NeuroDynamics', status: 'pronta', categoria: 'evento', modelo: 'evento',
      pilar: 'convidar', redes: ['instagram'], formato: 'stories', data_publicacao: dia(5, 9), responsavel: 4, criado_por: 17, versao: 1,
      imagens: [{ caminho: 'p4/arte-c-01.png', largura: 1440, altura: 2560, tipo: 'image/png' }], aprovado_em: dia(-1), criado_em: dia(-8), atualizado_em: dia(-1),
      publicar_auto: true, publicacao_estado: 'agendada' },
    { id: 'p5', numero: 5, codigo: 'POST-5', titulo: 'Artigo publicado na JNER', status: 'publicada', categoria: 'artigo', modelo: 'artigo',
      pilar: 'institucional', redes: ['instagram'], formato: 'imagem', data_publicacao: dia(-2, 11), responsavel: 17, criado_por: 17, versao: 1,
      imagens: [{ caminho: 'p5/arte-d-01.jpg', largura: 1440, altura: 1800, tipo: 'image/jpeg' }], link: 'https://www.instagram.com/p/AAA5/',
      publicado_em: dia(-2, 11), criado_em: dia(-10), atualizado_em: dia(-2), ig_media_id: 'm5', publicacao_estado: 'publicada' },
    { id: 'p6', numero: 6, codigo: 'POST-6', titulo: 'Parabéns à equipe Bem-te-vi', status: 'producao', categoria: 'parabens', modelo: 'parabens',
      pilar: 'conectar', redes: ['instagram'], formato: 'imagem', data_publicacao: dia(-1, 17), responsavel: 4, criado_por: 4, versao: 1,
      imagens: [], criado_em: dia(-4), atualizado_em: dia(-4) }],
  studio_aprovacoes: [{ publicacao_id: 'p4', versao: 1, registro: 6, nome: 'Carla Mendonça', decisao: 'aprovada', parecer: 'Pode sair.', criado_em: dia(-1) }],
  studio_historico: [
    { id: 1, publicacao_id: 'p3', registro: 11, nome: 'Bruno Tavares', acao: 'criou', detalhe: 'Em produção', criado_em: dia(-2) },
    { id: 2, publicacao_id: 'p3', registro: 11, nome: 'Bruno Tavares', acao: 'moveu', detalhe: 'Em produção → Em aprovação', criado_em: dia(-1) }],
  studio_recursos: [
    { id: 'r1', titulo: 'Fotos do Cybathlon 2024', tipo: 'album', url: 'https://photos.app.goo.gl/abc', descricao: 'Zurique, a equipe e a bicicleta.', ordem: 100, criado_por: 4 },
    { id: 'r2', titulo: 'Drive · Fotos dos projetos', tipo: 'pasta', url: 'https://drive.google.com/drive/folders/xyz', descricao: null, ordem: 100, criado_por: 11 }],

  /* ---- 2.24.0 a 2.26.0: o banco de imagens (as mesmas fotos do stub do SOMA) ---- */
  foto_temas: [
    { chave: 'laboratorio', nome: 'Laboratório', familia: 'nexo', titulo: 'Da bancada à clínica.', sub: 'Pesquisa traduzida em protótipos.', termos: ['microscope', 'pipette'], ordem: 10 },
    { chave: 'hospital', nome: 'Ambiente hospitalar', familia: 'glia', titulo: 'Tecnologia pensada para a beira do leito.', sub: 'Da UTI à reabilitação.', termos: ['hospital icu'], ordem: 20 },
    { chave: 'equipe', nome: 'Equipe e desenvolvimento', familia: 'impulso', titulo: 'Projetos reais, prazos reais.', sub: 'O ritmo de uma empresa.', termos: ['coding'], ordem: 30 }]
};
let nFoto = 0;
const foto = (banco_id, descricao, tema, tags, extra = {}) => ({ id: 'ft' + (++nFoto), banco: 'unsplash', banco_id,
  pagina: 'https://unsplash.com/photos/' + banco_id, imagem: null, descricao, tema, tags, autor: null, licenca: 'Licença Unsplash',
  busca: null, origem: 'sugestao', status: 'fila', manual: false, votos_sim: 0, votos_nao: 0, votos_talvez: 0, enquadramento: null,
  paleta: null, decidida_em: null, criado_em: '2026-11-01T10:00:00Z', tipo: 'foto', ...extra });
const PIXEL = (cor) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="${cor}"/><circle cx="760" cy="420" r="180" fill="#CEDC00"/></svg>`);
D.fotos = [
  foto('ct10qdGv1hQ', 'Silhueta de pessoa ao microscópio', 'laboratorio', ['microscópio', 'pesquisa'], { origem: 'link', criado_em: '2026-11-02T09:00:00Z' }),
  foto('lQGJCMY5qcM', 'Três béqueres sobre a bancada', 'laboratorio', ['vidraria', 'laboratório']),
  foto('J12RfFH-2ZE', 'Treinamento de UTI em simulação', 'hospital', ['UTI', 'hospital'], { busca: 'hospital icu' }),
  foto('lgkareDEqKg', 'Pipeta enchendo microtubos', 'laboratorio', ['pipeta', 'amostras'], { busca: 'pipette', autor: 'Nathan Rimoux' }),
  foto('CjgwW0VR3d0', 'Quarto de hospital com leito e monitor', 'hospital', ['monitor', 'hospital'], { busca: 'patient monitor' }),
  foto('Im_cQ6hQo10', 'Pessoas programando em monitores', 'equipe', ['equipe', 'código'],
    { status: 'aprovada', manual: true, imagem: 'https://images.unsplash.com/photo-1', autor: 'Compagnons', enquadramento: 'feed', paleta: 'impulso', decidida_em: '2026-11-02T12:00:00Z', largura: 1080, altura: 1350 }),
  foto('0lrJo37r6Nk', 'Monitor com sinais vitais em verde', 'hospital', ['monitor', 'sinais vitais', 'UTI'],
    { status: 'aprovada', manual: true, imagem: 'https://images.unsplash.com/photo-2', autor: 'Jair Lázaro', decidida_em: '2026-11-02T11:00:00Z', largura: 1080, altura: 1350 }),
  foto('cK0hjNSgnS4', 'Pesquisadora ao microscópio de dissecção', 'laboratorio', ['microscópio', 'laboratório'],
    { status: 'aprovada', manual: true, autor: 'NIAID', decidida_em: '2026-11-02T10:00:00Z' }),
  foto('pfAnqlk3Oiw', 'Corredor vazio entre paredes brancas', 'hospital', ['corredor'], { status: 'descartada', manual: true })];
/* o teste de artes prontas (o de studio-artes do SOMA): a POST-3 com a peça do criador */
if (T().p3peca) D.studio_publicacoes[2].peca = { modelo: 'na_midia', laminas: [{ layout: 'midia', campos: {} }] };
window.__stubDados = D;

/* ---------------- tabelas ----------------
   Filtros que valem de verdade (eq, neq, in, gte, lte, gt, lt, is,
   ilike), ordem e limite. As escritas mudam os dados e ficam anotadas. */
const valorDe = (r, c) => c.split('.').reduce((o, k) => o?.[k], r);
function builder(tabela){
  const filtros = []; let ordem = null, limite = null, faixa = null;
  const op = { tipo: 'select', dados: null };
  const b = {
    select(cols){ b._cols = String(cols || '*'); if (op.tipo === 'select') op.tipo = 'select'; else op.voltar = true; return b; },
    eq(c, v){ filtros.push(r => valorDe(r, c) === v); return b; },
    neq(c, v){ filtros.push(r => valorDe(r, c) !== v); return b; },
    in(c, vs){ filtros.push(r => vs.includes(valorDe(r, c))); return b; },
    gte(c, v){ filtros.push(r => valorDe(r, c) != null && valorDe(r, c) >= v); return b; },
    lte(c, v){ filtros.push(r => valorDe(r, c) != null && valorDe(r, c) <= v); return b; },
    gt(c, v){ filtros.push(r => valorDe(r, c) != null && valorDe(r, c) > v); return b; },
    lt(c, v){ filtros.push(r => valorDe(r, c) != null && valorDe(r, c) < v); return b; },
    is(c, v){ filtros.push(r => (valorDe(r, c) ?? null) === v); return b; },
    ilike(c, v){ const rx = new RegExp('^' + String(v).replace(/%/g, '.*') + '$', 'i'); filtros.push(r => rx.test(String(valorDe(r, c) ?? ''))); return b; },
    contains(c, vs){ filtros.push(r => (valorDe(r, c) || []).some(x => vs.includes(x))); return b; },
    or(){ return b; }, not(){ return b; }, match(o){ Object.entries(o).forEach(([c, v]) => b.eq(c, v)); return b; },
    order(c, o){ ordem ||= []; ordem.push([c, o?.ascending !== false]); return b; },
    limit(n){ limite = n; return b; },
    range(a, z){ faixa = [a, z]; return b; },
    insert(d){ op.tipo = 'insert'; op.dados = d; anota('__escritas', { tabela, op: 'insert', dados: d }); return b; },
    update(d){ op.tipo = 'update'; op.dados = d; anota('__escritas', { tabela, op: 'update', dados: d }); return b; },
    upsert(d, o){ op.tipo = 'upsert'; op.dados = d; op.conflito = o?.onConflict; anota('__escritas', { tabela, op: 'upsert', dados: d }); return b; },
    delete(){ op.tipo = 'delete'; anota('__escritas', { tabela, op: 'delete' }); return b; },
    maybeSingle(){ b._um = true; return b; },
    single(){ b._um = true; return b; },
    then(ok, erro){ return Promise.resolve().then(() => executar()).then(ok, erro); }
  };
  function executar(){
    const lista = (D[tabela] ||= []);
    const casa = r => filtros.every(f => f(r));
    if (op.tipo === 'insert'){
      const novos = [].concat(op.dados).map(x => ({ id: tabela + '-' + Math.random().toString(36).slice(2, 8), criado_em: agora(), ...x }));
      lista.push(...novos);
      return { data: b._um ? { ...novos[0] } : novos.map(r => ({ ...r })), error: null };
    }
    if (op.tipo === 'upsert'){
      const chaves = String(op.conflito || 'id').split(',');
      const saida = [];
      for (const x of [].concat(op.dados)){
        const ja = lista.find(r => chaves.every(k => r[k] === x[k]));
        if (ja) { Object.assign(ja, x); saida.push(ja); } else { const n = { id: tabela + '-' + Math.random().toString(36).slice(2, 8), ...x }; lista.push(n); saida.push(n); }
      }
      return { data: b._um ? { ...saida[0] } : saida.map(r => ({ ...r })), error: null };
    }
    if (op.tipo === 'update'){
      const alvo = lista.filter(casa); alvo.forEach(r => Object.assign(r, op.dados));
      return { data: b._um ? (alvo[0] ? { ...alvo[0] } : null) : alvo.map(r => ({ ...r })), error: null };
    }
    if (op.tipo === 'delete'){ D[tabela] = lista.filter(r => !casa(r)); return { data: null, error: null }; }
    let res = lista.filter(casa).map(r => ({ ...r }));
    if (ordem) res.sort((a, z) => { for (const [c, asc] of ordem){ const x = valorDe(a, c), y = valorDe(z, c);
      if (x === y) continue; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : 1) * (asc ? 1 : -1); } return 0; });
    if (faixa) res = res.slice(faixa[0], faixa[1] + 1);
    if (limite != null) res = res.slice(0, limite);
    return { data: b._um ? (res[0] || null) : res, error: null };
  }
  return b;
}

/* ---------------- funções do banco ----------------
   As do Studio têm as mesmas regras da v23; as do banco de imagens, as
   da 2.26.0. As das fases novas registram-se em RPCS_EXTRA (abaixo). */
const r = d => ({ data: d, error: null });
const RPCS = {
  conta_ativa: () => r(!T().encerrada),
  papeis_atuais: () => r([conta().papel, 'leitura']),
  studio_pode_acessar: () => r(conta().pode.acessar),
  studio_pode_aprovar: () => r(conta().pode.aprovar),
  studio_gestor: () => r(conta().pode.gestor),
  studio_lembretes: () => r(0),
  studio_publicacao_salvar: (args) => {
    const p = args?.p || {};
    if (!p.id){
      if (!String(p.titulo || '').trim()) return r({ status: 'invalido', campo: 'titulo' });
      const numero = Math.max(0, ...D.studio_publicacoes.map(x => x.numero)) + 1;
      const nova = { id: 'pn' + numero, numero, codigo: 'POST-' + numero, status: p.status === 'producao' ? 'producao' : 'ideia', versao: 1,
        imagens: [], redes: [], criado_por: conta().registro, responsavel: p.responsavel ?? conta().registro, criado_em: agora(), atualizado_em: agora() };
      Object.entries(p).forEach(([k, v]) => { if (!['status', 'id'].includes(k)) nova[k] = v === '' ? null : v; });
      if (p.status === 'aprovacao'){ nova.status = 'aprovacao'; nova.enviado_por = conta().registro; nova.enviado_em = agora(); }
      D.studio_publicacoes.push(nova);
      return r({ status: 'ok', id: nova.id, codigo: nova.codigo, versao: 1, situacao: nova.status });
    }
    const x = D.studio_publicacoes.find(y => y.id === p.id);
    if (!x) return r({ status: 'nao_encontrada' });
    const conteudo = ['peca', 'imagens', 'legenda'].some(k => k in p && JSON.stringify(p[k]) !== JSON.stringify(x[k]));
    if (conteudo) (D.studio_versoes ||= []).push({ id: 'v' + x.id + x.versao, publicacao_id: x.id, versao: x.versao, imagens: x.imagens, peca: x.peca,
      legenda: x.legenda, criado_em: agora(), criado_por: conta().registro });
    Object.entries(p).forEach(([k, v]) => { if (k !== 'id') x[k] = v === '' ? null : v; });
    if (conteudo){ x.versao++; if (x.status === 'pronta'){ x.status = 'aprovacao'; x.enviado_por = conta().registro; } }
    if (x.status === 'ideia' && p.peca) x.status = 'producao';
    return r({ status: 'ok', id: x.id, codigo: x.codigo, versao: x.versao, situacao: x.status });
  },
  studio_mover: (args) => {
    const x = D.studio_publicacoes.find(y => y.id === args.p_id);
    if (!x) return r({ status: 'nao_encontrada' });
    const ok = D.studio_aprovacoes.filter(a => a.publicacao_id === x.id && a.versao === x.versao && a.decisao === 'aprovada').length >= 1;
    if (args.p_status === 'pronta' && !ok) return r({ status: 'precisa_aprovacao' });
    if (args.p_status === 'publicada' && !['pronta', 'publicada'].includes(x.status)) return r({ status: 'precisa_aprovacao' });
    x.status = args.p_status;
    if (x.status === 'aprovacao'){ x.enviado_por = conta().registro; x.enviado_em = agora(); }
    if (x.status === 'publicada'){ x.publicado_em = agora(); if (args.p_link) x.link = args.p_link; }
    return r({ status: 'ok', situacao: x.status });
  },
  studio_decidir: (args) => {
    const p = args?.p || {}, x = D.studio_publicacoes.find(y => y.id === p.id);
    if (!conta().pode.aprovar) return r({ status: 'sem_permissao' });
    if (x.enviado_por === conta().registro) return r({ status: 'propria' });
    D.studio_aprovacoes.push({ publicacao_id: x.id, versao: x.versao, registro: conta().registro, nome: 'Ana Figueiredo',
      decisao: p.decisao === 'aprovar' ? 'aprovada' : 'devolvida', parecer: p.parecer, criado_em: agora() });
    x.status = p.decisao === 'aprovar' ? 'pronta' : 'producao';
    if (x.status === 'pronta' && x.publicar_auto !== false && (x.redes || []).includes('instagram')) x.publicacao_estado = 'agendada';
    return r({ status: 'ok', situacao: x.status, aprovacoes: 1 });
  },
  studio_excluir: (args) => {
    const i = D.studio_publicacoes.findIndex(y => y.id === args.p_id);
    const [x] = D.studio_publicacoes.splice(i, 1);
    return r({ status: 'ok', codigo: x.codigo, imagens: x.imagens });
  },
  /* o banco de imagens (2.26.0) */
  fotos_adicionar: (args) => {
    if (conta().papel !== 'admin') return r({ status: 'sem_permissao' });
    let novas = 0, reativadas = 0, repetidas = 0;
    for (const e of args.p_fotos || []){
      const ja = D.fotos.find(f => f.banco === e.banco && f.banco_id === e.banco_id);
      if (ja){ if (ja.status !== 'descartada') repetidas++; else { reativadas++; decidir([ja.id], 'fila'); ja.imagem ||= e.imagem || null; } continue; }
      D.fotos.push(foto(e.banco_id, e.descricao || 'Foto adicionada por link', e.tema || null, e.tags || [],
        { banco: e.banco, pagina: e.pagina || null, imagem: e.imagem || null, autor: e.autor || null, busca: e.busca || null,
          origem: e.origem === 'busca' ? 'busca' : 'link', criado_em: agora(), ...(e.tipo ? { tipo: e.tipo } : {}) }));
      novas++;
    }
    return r({ status: 'ok', novas, reativadas, repetidas });
  },
  foto_decidir: (args) => {
    if (!conta().pode.aprovar) return r({ status: 'sem_permissao' });
    if (!['fila', 'aprovada', 'descartada'].includes(args.p_status)) return r({ status: 'invalido', campo: 'status' });
    if (!D.fotos.some(x => x.id === args.p_foto)) return r({ status: 'nao_encontrada' });
    decidir([args.p_foto], args.p_status, args.p_enquadramento, args.p_paleta);
    return r({ status: 'ok', foto_status: args.p_status });
  },
  fotos_decidir: (args) => {
    if (!conta().pode.aprovar) return r({ status: 'sem_permissao' });
    return r({ status: 'ok', fotos: decidir(args.p_ids || [], args.p_status) });
  },
  foto_status_definir: (args) => { decidir([args.p_foto], args.p_status); return r({ status: 'ok', foto_status: args.p_status }); },
  foto_salvar: (args) => {
    const p = args?.p || {}, f = D.fotos.find(x => x.id === p.id); if (!f) return r({ status: 'nao_encontrada' });
    ['descricao', 'tema', 'tags', 'autor'].forEach(k => { if (k in p) f[k] = p[k]; });
    return r({ status: 'ok' });
  },
  foto_imagem_definir: (args) => {
    const f = D.fotos.find(x => x.id === args.p_foto); if (f){ f.imagem = args.p_imagem; f.autor = f.autor || args.p_autor || null; }
    return r({ status: 'ok' });
  },
  fotos_banco_publico: () => r(D.fotos.filter(f => f.status === 'aprovada' && f.tipo === 'foto'))
};
function decidir(ids, st, enq, pal){
  let k = 0;
  for (const f of D.fotos) if (ids.includes(f.id)){
    k++; f.status = st; f.manual = st !== 'fila'; f.decidida_em = st === 'fila' ? null : agora();
    if (st === 'fila'){ f.enquadramento = null; f.paleta = null; }
    else if (st === 'aprovada'){ f.enquadramento = enq || f.enquadramento; f.paleta = pal || f.paleta; }
  }
  return k;
}
/* as fases novas acrescentam aqui (stub-fases.js) */
export const RPCS_EXTRA = {};
export const FUNCOES = {};
export { D as DADOS, conta, dia, isoD, r as resposta, anota, T as teste, PIXEL, agora };

/* ---------------- o cliente ---------------- */
export function createClient(){
  return {
    from: (t) => { anota('__tabelas', t); return builder(t); },
    rpc: async (nome, args) => {
      anota('__rpcs', { nome, p: args?.p ?? args });
      /* as leituras do Instagram fazem conta: cada uma chega numa tarefa própria, como na rede. Juntas, contariam como trabalho da tela */
      if (/^studio_(ig_|cronograma)/.test(nome) && !/_(vincular|salvar)$/.test(nome)) await new Promise(ok => setTimeout(ok));
      const f = RPCS_EXTRA[nome] || RPCS[nome];
      if (!f) return { data: null, error: { message: `function public.${nome}() does not exist`, code: '42883' } };
      return f(args || {});
    },
    storage: {
      from(bucket){
        return {
          upload: async (caminho, arquivo, op) => { anota('__uploads', { bucket, caminho, nome: arquivo?.name, op, tipo: op?.contentType || arquivo?.type, tamanho: arquivo?.size });
            return { data: { path: caminho }, error: null }; },
          createSignedUrl: async (caminho) => { anota('__baixados', { bucket, caminho });
            return { data: { signedUrl: PIXEL('#00594F') }, error: null }; },
          createSignedUrls: async (caminhos) => ({ data: caminhos.map(c => ({ path: c, signedUrl: PIXEL('#00594F') })), error: null }),
          getPublicUrl: (caminho) => ({ data: { publicUrl: 'https://exemplo.supabase.co/storage/v1/object/public/' + bucket + '/' + caminho } }),
          remove: async (caminhos) => { caminhos.forEach(c => { anota('__removidos', c); anota('__removidosB', { bucket, caminho: c }); }); return { data: [], error: null }; },
          download: async () => ({ data: new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }), error: null }),
          list: async () => ({ data: [], error: null })
        };
      }
    },
    functions: {
      invoke: async (nome, opcoes) => {
        anota('__invocacoes', { nome, corpo: opcoes?.body ?? null });
        const f = FUNCOES[nome];
        if (!f) return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: new Response('{"error":"not found"}', { status: 404 }) } };
        return f(opcoes?.body || {});
      }
    },
    auth: {
      getSession: async () => ({ data: { session: T().semSessao ? null : { user: { id: conta().id } } } }),
      getUser: async () => ({ data: { user: T().semSessao ? null : { id: conta().id } } }),
      onAuthStateChange(){ return { data: { subscription: { unsubscribe(){} } } }; },
      signInWithPassword: async ({ password }) => { if (password === 'errada') return { error: { message: 'Invalid login credentials' } };
        window.__teste = { ...T(), semSessao: false }; return { error: null }; },
      signOut: async () => ({}),
      resetPasswordForEmail: async () => ({ error: null }),
      updateUser: async () => ({ error: null })
    }
  };
}
