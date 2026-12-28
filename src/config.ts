/* ============================================================
   CONFIG · os mesmos dados do SOMA (D2: mesmo login, mesmo banco)
   A chave é a publicável do projeto, a mesma do SOMA e dos sites:
   ela não abre nada sozinha; quem decide é a RLS do banco.
   ============================================================ */
export const SUPABASE_URL = 'https://rxzmkyjttzzpwtodqkve.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_MJFR-aaQqTS1BthxYJG2kg_5XGhs9wg';

/* A versão do Studio, em major.minor.patch, como a do SOMA (README,
   "Versões"). As notas de cada uma moram em src/versoes.ts. */
export const VERSAO = '1.10.0';

/* O SOMA, para os links que saem daqui (a ficha de alguém, um arquivo,
   a galeria de fotos da Marca). Termina em "/": recebe "#/rota". */
export const SOMA_URL = 'https://membro.neurodynamics.dev/';
export const BRAND_URL = 'https://brand.neurodynamics.dev/';
export const LOGO_URL = BRAND_URL + 'assets/logo-imagotipo-black.png';
export const LOGO_BRANCO_URL = BRAND_URL + 'assets/logo-imagotipo-white.png';
