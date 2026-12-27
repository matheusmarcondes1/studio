/* Os globais de public/ui/nro-ui.js, que a página carrega antes do módulo. */
type Html = string;
interface OpcoesBarrinhas { forma?: 'regua' | 'historico' | 'arco' | 'onda'; v?: number | null; de?: number; ate?: number; dados?: (number | null)[]; zonas?: [number, string][]; inverso?: boolean; porRisco?: boolean;
  tom?: string; casas?: number; meta?: number; passo?: number; cheio?: boolean; previsto?: number;
  marcas?: [number, string, string?][]; empe?: boolean; alvo?: number; rotulo?: string; altura?: number; classe?: string }
declare const UI: {
  ic(n: string, o?: string): Html;
  info(texto?: string, rotulo?: string): Html;
  cab(o: { voltar?: [string, string]; titulo: string; info?: string; guia?: string; guiaHtml?: Html; meta?: Html[]; acoes?: Html[]; id?: string }): Html;
  vazio(o: { titulo?: string; texto?: string; acaoHtml?: Html }): Html;
  nota(tipo: 'info' | 'atencao' | 'erro' | 'ok' | '', corpoHtml: Html): Html;
  recorte(l: [string, string][], atual: string, aoMudar: string, rotulo?: string): Html;
  retrato(p: { nome?: string; foto_url?: string | null }, tam?: string): Html;
  esqueleto(n?: number): Html;
  barrinhas(o: OpcoesBarrinhas): Html;
  fios(o: { fios: { de: string; para: string; estado?: 'vivo' | 'parado' | 'cortado'; tom?: string }[]; classe?: string }): Html;
  instrumento(o: { rotulo?: string; valor: string | number; un?: string; nota?: string; tom?: string; arco?: boolean; grafico?: Html; classe?: string }): Html;
};
declare const NRO: {
  folha(o: { titulo: string; subtitulo?: string; corpoHtml?: Html; peHtml?: Html; larga?: boolean; persistente?: boolean; aoFechar?: (v?: string) => void }): HTMLDialogElement;
  recado(texto: string, o?: { erro?: boolean; acao?: { rotulo: string; fazer?: () => void; fn?: () => void } }): void;
  focoNaJanela?(d: HTMLDialogElement): void;
  menu(bt: HTMLElement, itens: unknown[], o?: { rotulo?: string }): void;
  tema(t: string): void; aplicarTema(): void; temaEscolhido(): string;
};
