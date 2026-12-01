/* ============================================================
   ESTADO · o que a sessão sabe, e o cliente do Supabase
   O mesmo formato do state do SOMA nos campos que os módulos do
   Studio leem (perfil, membros, grupos, studioCfg), para o código
   portado funcionar sem mudança.
   ============================================================ */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config';

export interface Perfil {
  id: string;
  nome?: string | null;
  email?: string | null;
  papel?: string | null;
  registro: number | null;
  papeis: string[];
}
export interface Membro {
  registro: number;
  nome: string;
  cargo?: string | null;
  departamento?: string | null;
  status?: string | null;
  grupos?: string[] | null;
  foto_url?: string | null;
  email_nro?: string | null;
}
export interface Grupo {
  id: number;
  nome: string;
  prefixo?: string | null;
  cor?: string | null;
  ativo?: boolean | null;
  ordem?: number | null;
  pai_id?: number | null;
}
export interface StudioConfig {
  grupos_acesso: number[];
  grupos_aprovadores: number[];
  aprovacoes_minimas: number;
  contas?: Record<string, string>;
  links?: Record<string, string>;
  unsplash_chave?: string | null;
  pexels_chave?: string | null;
  pixabay_chave?: string | null;
  publicacao_auto?: boolean | null;
  publicacao_ensaio?: boolean | null;
  [k: string]: unknown;
}
export interface Estado {
  perfil: Perfil | null;
  membros: Membro[];
  grupos: Grupo[];
  studioCfg: StudioConfig | null;
  /* o que o banco respondeu sobre quem está logado (studio_pode_*) */
  pode: { acessar: boolean; aprovar: boolean; gestor: boolean };
  studioPronto?: Promise<unknown>;
  [k: string]: unknown;
}

export const state: Estado = {
  perfil: null, membros: [], grupos: [], studioCfg: null,
  pode: { acessar: false, aprovar: false, gestor: false }
};

/* A sessão fica no navegador, como no SOMA. O nome da chave é outro:
   studio. e membro. são origens diferentes, e cada uma guarda a sua. */
export const sb: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
