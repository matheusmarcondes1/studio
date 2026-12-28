/* O que o build de teste usa no lugar do @supabase/supabase-js: o stub
   de base e, depois dele, as tabelas e funções das fases novas. */
import './stub-fases.js';
import './stub-interacoes.js';
import './stub-metas.js';
export { createClient } from './stub-supabase.js';
