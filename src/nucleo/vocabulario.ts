/* O vocabulário do Studio (a cópia da casca do SOMA, em soma.js), com
   tipo: as telas novas importam daqui. */
import * as S from './soma.js';
export const PILARES = S.STUDIO_PILARES as unknown as Record<string, [string, string, string]>;
export const REDES = S.STUDIO_REDES as unknown as Record<string, { l: string; s: string; c: string; legenda: number }>;
export const FORMATOS = S.STUDIO_FORMATOS as unknown as Record<string, string>;
export const STATUS = S.STUDIO_STATUS as unknown as [string, string, string][];
export const rotuloStatus = (s: string) => STATUS.find(x => x[0] === s)?.[1] || s;
