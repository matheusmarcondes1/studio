/* ============================================================
   LEGADO · os módulos que vieram do SOMA, carregados sob demanda
   mod-studio, mod-criador e mod-fotos continuam scripts clássicos,
   com onclick="…" e escopo global, como no SOMA: assim entraram sem
   reescrita. O Vite os copia com o hash no nome (?url), e o núcleo
   os injeta em <script> quando a rota pede, uma vez por sessão,
   como o carregarModulo() do SOMA.
   ============================================================ */
import urlStudio from '../legado/mod-studio.js?url';
import urlCriador from '../legado/mod-criador.js?url';
import urlFotos from '../legado/mod-fotos.js?url';

const MODULOS: Record<string, string> = {
  studio: urlStudio,
  criador: urlCriador,
  fotos: urlFotos
};

const _scripts = new Map<string, Promise<string>>();

export function carregarScript(src: string): Promise<string> {
  const ja = _scripts.get(src);
  if (ja) return ja;
  const p = new Promise<string>((ok, falha) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = false;
    s.onload = () => ok(src);
    s.onerror = () => {
      _scripts.delete(src);
      falha(new Error('não foi possível carregar ' + src));
    };
    document.head.appendChild(s);
  });
  _scripts.set(src, p);
  return p;
}

export function carregarModulo(nome: string): Promise<string> {
  const url = MODULOS[nome];
  if (!url) return Promise.reject(new Error('módulo desconhecido: ' + nome));
  return carregarScript(url);
}

/* as bibliotecas pesadas (jszip, jspdf) vêm do cdnjs, como no SOMA */
export const carregarLib = carregarScript;
