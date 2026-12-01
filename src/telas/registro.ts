/* As telas novas do Studio (as que não vieram do SOMA). Cada uma se
   registra no roteador da casca; o legado (quadro, criador…) já está
   registrado lá. Os módulos são importados sob demanda: o primeiro
   acesso a uma tela baixa o código dela. */
import { registrarTela } from '../nucleo/casca';

registrarTela('versoes', { secao: 'versoes', desenha: async () => (await import('./versoes')).telaVersoes() });
