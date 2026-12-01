/* As notas de versão do Studio (#/versoes): o que mudou em cada uma,
   da mais nova à mais antiga. As do tempo em que o Studio morava no
   SOMA estão nas notas de lá (membro.neurodynamics.dev/#/versoes). */
import { $, cabecalho, esc } from '../nucleo/soma.js';
import { SOMA_URL, VERSAO } from '../config';
import { NOTAS } from '../versoes';

export function telaVersoes(): void {
  $('#main').innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Notas de versão',
    lead: `A versão no ar é a <b>${esc(VERSAO)}</b>. Antes da 1.0.0 o Studio era parte do SOMA, e as notas daquele tempo estão nas <a href="${SOMA_URL}#/versoes" target="_blank" rel="noopener">notas do SOMA</a>.` })
    + `<div class="sv-notas">${NOTAS.map(n => `<article class="sv-nota card">
        <header><span class="cab-cod">${esc(n.versao)}</span><b>${esc(n.titulo)}</b><span class="muted small">${esc(n.data)}</span></header>
        <ul>${n.itens.map(i => `<li>${i}</li>`).join('')}</ul></article>`).join('')}</div>`;
}
