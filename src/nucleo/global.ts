/* ============================================================
   GLOBAL · a ponte com o legado
   Os módulos que vieram do SOMA (src/legado/) são scripts clássicos:
   chamam sb, $, toast, cabecalho… pelo nome, e os onclick="…" das
   telas também. Tudo que eles usam fica exposto em window aqui, antes
   de qualquer um deles carregar. Código novo importa direto, sem
   passar por window.
   ============================================================ */
import * as soma from './soma.js';
import * as casca from './casca';
import { state, sb } from './estado';
import { carregarModulo, carregarLib, carregarScript } from './legado';
import { SOMA_URL, BRAND_URL, VERSAO } from '../config';

const w = window as unknown as Record<string, unknown>;
Object.assign(w, soma, casca, {
  state, sb, carregarModulo, carregarLib, carregarScript, SOMA_URL, BRAND_URL, VERSAO
});

declare global {
  interface Window { [k: string]: unknown }
}
export {};
