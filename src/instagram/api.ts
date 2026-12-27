/* ============================================================
   INSTAGRAM · o que as telas pedem ao banco e à Edge Function
   As leituras são funções do banco (studio_ig_painel, _publicados,
   _analytics), com a regra de quem entra no Studio. As ações (conectar,
   sincronizar, testar, publicar…) passam pela Edge Function
   studio-instagram, que é quem tem o token (no Vault).
   ============================================================ */
import { sb } from '../nucleo/estado';
import type { Arrancada, Contagem, HoraLida, Pesos } from './interacoes';

export interface Integracao {
  conectada?: boolean; caminho?: string; usuario?: string | null; nome?: string | null; foto?: string | null;
  conta_id?: string | null; seguidores?: number | null; publicacoes?: number | null; token_expira_em?: string | null;
  ultima_sincronizacao?: string | null; ultimo_erro?: string | null; ultimo_erro_em?: string | null;
  conectado_em?: string | null; conectado_por?: string | null;
}
export interface Totais { alcance?: number | null; visualizacoes?: number | null; contas_engajadas?: number | null; interacoes?: number | null }
export interface Post {
  media_id: string; tipo?: string; produto?: string; link?: string; legenda?: string | null; publicado_em?: string;
  miniatura?: string | null; media_url?: string | null; alcance?: number | null; visualizacoes?: number | null;
  interacoes?: number | null; salvos?: number | null; compartilhamentos?: number | null; curtidas_ult?: number | null;
  comentarios_ult?: number | null; tempo_medio_ms?: number | null; metricas_em?: string | null;
  codigo?: string | null; titulo_studio?: string | null; pilar?: string | null; categoria?: string | null; formato?: string | null;
  publicacao_id?: string | null; vinculo?: string | null;
}
export interface Painel {
  status: string; integracao: Integracao | null;
  periodo: { dias: number; de: string; ate: string };
  totais: Totais | null; anterior: Totais | null;
  seguidores: { atual: number | null; novos: number | null; deixaram: number | null; variacao: number | null };
  serie: { dia: string; alcance: number | null; visualizacoes: number | null; interacoes: number | null; seguidores: number | null; novos: number | null }[];
  ultimo_post: Post | null;
}
export interface Grupo { rotulo: string; posts: number; alcance_medio: number | null; interacoes_medias: number | null;
  salvos_medios: number | null; compartilhamentos_medios: number | null; engajamento: number | null }
export interface Analytics {
  status: string; desde: string; posts: number;
  por_pilar: Grupo[]; por_formato: Grupo[]; por_dia: Grupo[]; por_hora: Grupo[];
  melhores: (Post & { link?: string })[];
  seguidores: { dia: string; seguidores: number | null; novos: number | null }[];
  publico: Record<string, Record<string, number>>;
}

export class ErroStudio extends Error { constructor(msg: string, public status?: string) { super(msg); } }

async function lerRpc<T>(nome: string, args: Record<string, unknown>, migracao = 'studio-1.1.0_instagram'): Promise<T> {
  const { data, error } = await sb.rpc(nome, args);
  if (error){
    if (/does not exist|42883|PGRST202/.test(error.message || '') || ['42883', 'PGRST202'].includes(error.code || ''))
      throw new ErroStudio(`Falta aplicar a migração db/${migracao}.sql no banco.`, 'sem_migracao');
    throw new ErroStudio(error.message);
  }
  if (data?.status && data.status !== 'ok') throw new ErroStudio(data.status === 'sem_permissao' ? 'Sem permissão.' : data.status, data.status);
  return data as T;
}
export const lerPainel = (dias: number) => lerRpc<Painel>('studio_ig_painel', { p_dias: dias });
export const lerPublicados = (limite = 120) => lerRpc<{ status: string; posts: Post[] }>('studio_ig_publicados', { p_limite: limite });
export const lerAnalytics = (dias: number) => lerRpc<Analytics>('studio_ig_analytics', { p_dias: dias });
export const vincular = (media: string, publicacao: string | null) => lerRpc<{ status: string }>('studio_ig_vincular', { p_media: media, p_publicacao: publicacao });

/* 1.9.0: quando as pessoas interagem. As contagens vêm cruas: os pesos entram na tela (interacoes.ts) */
export interface PostCurto { media_id: string; publicado_em: string; produto?: string | null; tipo?: string | null; link?: string | null; miniatura?: string | null;
  titulo?: string | null; codigo?: string | null; pilar?: string | null; formato?: string | null }
export interface DiaLido extends Contagem { dia: string; fonte: 'conta' | 'posts' }
export interface MesLido { status: string; mes: string; desde: string | null; hoje: string; pesos: Partial<Pesos> | null; dias: DiaLido[]; anterior: (Contagem & { ate: string }) | null; posts: PostCurto[] }
export interface SemanaLida { status: string; inicio: string; semanas: number; desde: string | null; pesos: Partial<Pesos> | null; horas: HoraLida[]; sem_hora: Contagem; posts: PostCurto[];
  programados: { codigo: string; titulo: string; status: string; formato?: string | null; data_publicacao: string }[] }
export interface ArrancadaLida { status: string; dias: number; sem_leitura: number; posts: (PostCurto & Arrancada)[] }
/** um dia por inteiro: o total, os 28 dias de antes, as horas, quanto cada post rendeu nele, o que saiu, a conta e a agenda */
export interface DiaInteiro { status: string; dia: string; total: DiaLido | null; antes: DiaLido[]; horas: (Contagem & { hora: number })[]; origem: (PostCurto & Contagem)[];
  posts: (PostCurto & { alcance?: number | null; interacoes?: number | null })[]; ultimo: PostCurto | null; conta: Partial<Record<NumeroDaConta, number | null>> | null;
  conta_media: { dias: number } & Partial<Record<NumeroDaConta, number | null>>; agenda: { titulo: string; tipo: string; hora: string | null }[] }
export type NumeroDaConta = 'alcance' | 'visualizacoes' | 'visitas_perfil' | 'seguidores_novos' | 'deixaram_de_seguir';
const V19 = 'studio-1.9.0_interacoes';
export const lerMes = (mes: string | null) => lerRpc<MesLido>('studio_ig_mes', { p_mes: mes }, V19);
export const lerSemana = (inicio: string | null, semanas = 1) => lerRpc<SemanaLida>('studio_ig_semana', { p_inicio: inicio, p_semanas: semanas }, V19);
export const lerArrancada = (dias: number) => lerRpc<ArrancadaLida>('studio_ig_arrancada', { p_dias: dias }, V19);
export const lerDia = (dia: string) => lerRpc<DiaInteiro>('studio_ig_dia', { p_dia: dia }, V19);
export const salvarPesos = (pesos: Pesos) => lerRpc<{ status: string; pesos: Pesos }>('studio_ig_pesos_salvar', { p_pesos: pesos }, V19);

/* 1.10.0: cada indicador em janelas do mesmo tamanho, 12 meses para trás. k 0 é a de agora, 1 a anterior, -1 a mesma época do
   ano anterior. Os campos _dias são a soma dos dias; os sem ele, o total que a Meta dá para a janela inteira */
export type Modo = 'dias' | 'semana' | 'mes' | 'dia';
export interface JanelaLida extends Contagem { k: number; de: string; ate: string; alcance?: number; visualizacoes?: number; engajadas?: number; interacoes?: number;
  alcance_dias?: number; visualizacoes_dias?: number; engajadas_dias?: number; interacoes_dias?: number; novos?: number; deixaram?: number; ritmo?: number; ritmo_posts?: number }
export interface Tendencias { status: string; modo: Modo; dias: number; ate: string; aberta: boolean; desde?: string | null; janelas: JanelaLida[] }
export interface Marcada { codigo: string; titulo: string; status: string; formato?: string | null; marcada: string; saiu: string | null; no_prazo: boolean; remarcada: boolean }
export interface Cronograma { status: string; dias: number; ate: string; fonte: 'conta' | 'studio'; janelas: { k: number; de: string; ate: string; posts?: number; marcados?: number; no_prazo?: number }[]; marcadas: Marcada[] }
export type PostNaIdade = PostCurto & { alcance?: number | null; interacoes?: number | null; salvos?: number | null; compartilhamentos?: number | null };
export interface NaIdade { status: string; horas?: number; post: PostNaIdade | null; outros: PostNaIdade[] }
export interface DiaDaConta extends Contagem { dia: string; alcance?: number | null; visualizacoes?: number | null; engajadas?: number | null; interacoes?: number | null; novos?: number | null; deixaram?: number | null }
export interface PostDaJanela extends PostCurto, Contagem { alcance?: number | null; interacoes?: number | null; visualizacoes?: number | null; seguiram?: number | null }
export interface Dentro { status: string; de: string; ate: string; dias: DiaDaConta[]; posts: PostDaJanela[] }
const V110 = 'studio-1.10.0_tendencias';
export const lerTendencias = (modo: Modo, dias = 30, ref: string | null = null) => lerRpc<Tendencias>('studio_ig_tendencias', { p_modo: modo, p_dias: dias, p_ref: ref }, V110);
export const lerCronograma = (dias = 30) => lerRpc<Cronograma>('studio_cronograma', { p_dias: dias }, V110);
export const lerNaIdade = () => lerRpc<NaIdade>('studio_ig_na_idade', {}, V110);
export const lerDentro = (de: string, ate: string) => lerRpc<Dentro>('studio_ig_dentro', { p_de: de, p_ate: ate }, V110);

/* A Edge Function: o motivo real do erro vem no corpo da resposta */
const MOTIVOS: Record<string, string> = {
  sem_sessao: 'A sessão expirou. Entre de novo.',
  sem_permissao: 'Sem permissão para isso.',
  nao_conectada: 'O Instagram ainda não está conectado (Configurações › Integrações).',
  token_invalido: 'A Meta não aceitou o token.',
  ocupada: 'Já tem uma coleta rodando. Espere um minuto.',
  invalido: 'Confira os campos.',
  indisponivel: 'Esta ação ainda não está publicada na Edge Function.',
  /* 1.5.0: o Figma */
  sem_link: 'Ligue um frame do Figma a esta publicação.',
  sem_figma: 'O Figma não está conectado.',
  publicada: 'Uma publicação publicada não muda de arte.',
  publicando: 'Está saindo no Instagram agora; espere terminar.',
  erro: 'Não deu.'
};
export async function chamar<T = Record<string, unknown>>(acao: string, corpo: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb.functions.invoke('studio-instagram', { body: { acao, ...corpo } });
  if (error){
    let det: { status?: string; detalhe?: string } = {};
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') det = await ctx.json().catch(() => ({}));
    if (!det.status && /Failed to send|fetch/i.test(error.message || ''))
      throw new ErroStudio('A Edge Function studio-instagram não respondeu. Ela já foi publicada no Supabase?', 'sem_funcao');
    if ((ctx as Response | undefined)?.status === 404 && !det.status)
      throw new ErroStudio('A Edge Function studio-instagram ainda não foi publicada no Supabase.', 'sem_funcao');
    throw new ErroStudio(MOTIVOS[det.status || ''] || det.detalhe || error.message, det.status);
  }
  const d = data as { status?: string; detalhe?: string };
  if (d?.status && !['ok', 'agendada', 'publicada', 'ensaio'].includes(d.status))
    throw new ErroStudio((MOTIVOS[d.status] || d.status) + (d.detalhe ? ' ' + d.detalhe : ''), d.status);
  return data as T;
}
