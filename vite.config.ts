import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

/* O Studio é estático: o Vite gera dist/, que o GitHub Pages serve em
   studio.neurodynamics.dev (.github/workflows/pages.yml). public/ vai
   como está (o design system, as logos, o CNAME). Os módulos do legado
   (src/legado/) são importados com ?url e saem com o hash no nome:
   continuam scripts clássicos, como no SOMA.

   O modo "teste" (vite build --mode teste) gera dist-teste/ com o
   Supabase falso de testes/ no lugar do de verdade: é nele que os
   testes de navegador rodam, sem rede e sem conta. */
export default defineConfig(({ mode }) => ({
  base: '/',
  resolve: mode === 'teste'
    ? { alias: { '@supabase/supabase-js': fileURLToPath(new URL('./testes/stub.js', import.meta.url)) } }
    : {},
  build: { outDir: mode === 'teste' ? 'dist-teste' : 'dist', assetsInlineLimit: 0, sourcemap: true, target: 'es2022' },
  server: { port: 8769, strictPort: true },
  preview: { port: 8770, strictPort: true }
}));
