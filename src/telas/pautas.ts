import { $, cabecalho, esc, toast } from '../nucleo/soma.js';
import { sb, state } from '../nucleo/estado';

interface Artigo {
  DOI: string;
  title?: string[];
  'container-title'?: string[];
  published?: { 'date-parts'?: number[][] };
}

export function telaPautas(): void {
  $('#main').innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Pesquisa de pautas',
    lead: 'Encontre artigos no Crossref e leve a referência para o quadro editorial.' }) + `
    <form class="pauta-busca"><label for="pauta-termo">Tema de pesquisa</label>
      <div><input id="pauta-termo" type="search" required maxlength="180" placeholder="Ex.: reabilitação robótica">
      <select id="pauta-periodo" aria-label="Período de publicação">
        <option value="">Qualquer data</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option></select>
      <button class="btn solid">Pesquisar</button></div></form>
    <div class="pauta-acompanhados"><button type="button" class="btn ghost mini" id="pauta-acompanhar">Acompanhar tema neste navegador</button>
      <div id="pauta-temas" aria-label="Temas acompanhados"></div></div>
    <section class="pauta-resultados" aria-live="polite"></section>`;
  const form = document.querySelector<HTMLFormElement>('.pauta-busca')!;
  const resultados = document.querySelector<HTMLElement>('.pauta-resultados')!;
  const entrada = form.querySelector('input')!;
  const periodo = form.querySelector('select')!;
  const chave = 'studio.pautas.temas.' + (state.perfil?.id || 'local');
  let temas: string[] = [];
  try {
    const lista = JSON.parse(localStorage.getItem(chave) || '[]');
    if (Array.isArray(lista)) temas = lista.filter((s): s is string => typeof s === 'string');
  } catch { /* A pesquisa também funciona sem armazenamento local. */ }
  function mostrarTemas(){
    const grupo = document.querySelector<HTMLElement>('#pauta-temas')!;
    grupo.replaceChildren();
    for (const tema of temas){
      const par = document.createElement('span');
      const buscar = document.createElement('button');
      buscar.className = 'btn ghost mini';
      buscar.textContent = tema;
      buscar.title = 'Pesquisar publicações dos últimos 7 dias';
      buscar.onclick = () => { entrada.value = tema; periodo.value = '7'; form.requestSubmit(); };
      const tirar = document.createElement('button');
      tirar.className = 'btn ghost mini';
      tirar.textContent = '×';
      tirar.setAttribute('aria-label', 'Parar de acompanhar ' + tema);
      tirar.onclick = () => guardarTemas(temas.filter(t => t !== tema));
      par.append(buscar, tirar);
      grupo.append(par);
    }
  }
  function guardarTemas(lista: string[]){
    try { localStorage.setItem(chave, JSON.stringify(lista)); }
    catch { toast('Não foi possível guardar os temas neste navegador.', true); return; }
    temas = lista;
    mostrarTemas();
  }
  document.querySelector<HTMLButtonElement>('#pauta-acompanhar')!.onclick = () => {
    const tema = entrada.value.trim();
    if (!tema) { entrada.focus(); entrada.reportValidity(); return; }
    if (!temas.some(t => t.toLocaleLowerCase() === tema.toLocaleLowerCase())) guardarTemas([...temas, tema]);
  };
  mostrarTemas();
  let consulta: AbortController | undefined;
  form.onsubmit = async event => {
    event.preventDefault();
    consulta?.abort();
    const atual = new AbortController();
    consulta = atual;
    const termo = form.querySelector('input')!.value.trim();
    if (!termo) return;
    resultados.textContent = 'Buscando artigos…';
    try {
      const params = new URLSearchParams({ 'query.bibliographic': termo, rows: '12', filter: 'type:journal-article', select: 'DOI,title,container-title,published' });
      if (periodo.value) {
        const fim = new Date(), inicio = new Date(fim);
        inicio.setUTCDate(inicio.getUTCDate() - Number(periodo.value) + 1);
        params.set('filter', 'type:journal-article,from-pub-date:' + inicio.toISOString().slice(0,10) + ',until-pub-date:' + fim.toISOString().slice(0,10));
        params.set('sort', 'published');
        params.set('order', 'desc');
      }
      const resposta = await fetch('https://api.crossref.org/works?' + params, { signal: atual.signal });
      if (!resposta.ok) throw new Error();
      const dados = await resposta.json();
      const artigos: Artigo[] = dados.message.items.filter((a: Artigo) => a.title?.[0] && a.DOI);
      resultados.textContent = artigos.length ? '' : 'Nenhum artigo encontrado. Tente outro tema.';
      for (const artigo of artigos) {
        const titulo = artigo.title![0];
        const fonte = 'https://doi.org/' + artigo.DOI.split('/').map(encodeURIComponent).join('/');
        const ficha = document.createElement('article');
        ficha.className = 'pauta-artigo';
        ficha.innerHTML = `<div><small>${esc([artigo['container-title']?.[0], artigo.published?.['date-parts']?.[0]?.[0]].filter(Boolean).join(' · '))}</small>
          <h2><a href="${esc(fonte)}" target="_blank" rel="noopener">${esc(titulo)}</a></h2></div>
          <button class="btn ghost mini">Guardar como ideia</button><span role="status"></span>`;
        const botao = ficha.querySelector('button')!;
        botao.onclick = async () => {
          botao.disabled = true;
          try {
            const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: {
              titulo, notas: fonte, status: 'ideia', categoria: 'leitura', modelo: 'leitura', formato: 'carrossel', pilar: 'educar', redes: [] } });
            if (error || data?.status !== 'ok') throw new Error();
            const link = document.createElement('a');
            link.href = '#/' + encodeURIComponent(data.codigo);
            link.textContent = 'Abrir ' + data.codigo;
            botao.replaceWith(link);
            ficha.querySelector('[role=status]')!.textContent = '';
          } catch {
            ficha.querySelector('[role=status]')!.textContent = 'Não foi possível guardar a ideia.';
            botao.disabled = false;
          }
        };
        resultados.append(ficha);
      }
    } catch {
      if (!atual.signal.aborted) resultados.textContent = 'O Crossref não respondeu. Pesquise novamente.';
    }
  };
}
