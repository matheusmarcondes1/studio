/* Os testes do Studio que moravam no SOMA (membro/testes/studio*.mjs e a
   parte do Studio de fotos.mjs) rodam aqui quase como eram: o que muda é
   o arnês. O endereço é o do build de teste do Studio, o Supabase falso
   já vem nele (testes/stub-supabase.js), e as rotas perderam o /studio.
   Quem está logado sai de window.__teste.conta: 'ana' (admin, o stub de
   sempre), 'diego' (o "stubFora": sem grupo do Studio) e 'bruno' (o
   "stubMembro": no grupo de acesso). */
import { esperarOciosa } from '../ajuda.mjs';
export const BASE = 'http://127.0.0.1:8771/';
export const mapear = h => {
  /* a avaliação do banco de imagens mora em #/banco/avaliar desde a 1.3.0 (#/banco é a galeria) */
  if (/^#\/studio\/banco\/?$/.test(String(h))) return '#/banco/avaliar';
  const x = String(h || '#/').replace(/^#\/studio\/?/, '#/');
  return x === '#/' && /^#\/studio\/?$/.test(h) ? '#/quadro' : x;
};
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
export async function preparar(p, { conta = 'ana', teste = {} } = {}){
  esperarOciosa(p);
  await p.route('https://brand.neurodynamics.dev/**', r => r.fulfill({ contentType: 'image/png', body: PNG1 }));
  await p.addInitScript(t => { window.__teste = t; }, { conta, ...teste });
}
