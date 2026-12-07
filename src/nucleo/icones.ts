/* Os ícones que o Studio usa e o SOMA não tinha. Mesmo traço dos de
   ICONS (viewBox 24, linha de 1,7, pontas redondas): entram no mesmo
   mapa, para ic('grafico') funcionar como ic('studio'). */
import { ICONS } from './soma.js';

const NOVOS: Record<string, string> = {
  grafico: '<path d="M4 19.5h16"/><path d="M7 16v-4.5M11.5 16V8M16 16v-6.5"/><path d="m6.5 8.5 4-3 3.5 2.5 4.5-3.5"/>',
  grade: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>',
  coracao: '<path d="M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.1c0 5.1-7 9.4-7 9.4z"/>',
  salvar: '<path d="M7 4.5h10a1 1 0 0 1 1 1v14l-6-3.6-6 3.6v-14a1 1 0 0 1 1-1z"/>',
  compartilhar: '<path d="M20 4.5 9.5 15"/><path d="M20 4.5 14 20l-4.5-5L4 11z"/>',
  usuario_mais: '<circle cx="10" cy="8.5" r="3.5"/><path d="M3.5 19.5a6.5 6.5 0 0 1 13 0"/><path d="M19 8v5M16.5 10.5h5"/>',
  comentario_ponto: '<path d="M12 21s-6-5.4-6-10a6 6 0 0 1 12 0c0 4.6-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>',
  versoes: '<rect x="7.5" y="7.5" width="12" height="12" rx="2"/><path d="M4.5 15.5V6a1.5 1.5 0 0 1 1.5-1.5h9.5"/>',
  vetor: '<path d="M5 19 12 5l7 14"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="19" r="1.6"/><circle cx="12" cy="5" r="1.6"/>',
  figma: '<path d="M9 3.5h3v6H9a3 3 0 0 1 0-6zM12 3.5h3a3 3 0 0 1 0 6h-3zM9 9.5h3v6H9a3 3 0 0 1 0-6zM9 15.5h3v2a3 3 0 1 1-3-2z"/><circle cx="15" cy="12.5" r="3"/>',
  filme: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4"/>',
  musica: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
  icone: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 13.5s1.2 2 3.5 2 3.5-2 3.5-2"/><path d="M9.5 9.5h.01M14.5 9.5h.01"/>',
  cubo: '<path d="m12 3.5 7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7z"/><path d="m4.5 7.7 7.5 4.3 7.5-4.3M12 12v8.5"/>',
  estrela: '<path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
  pasta_mais: '<path d="M3.5 7.5v10a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 19 8h-7l-2-2.5H5A1.5 1.5 0 0 0 3.5 7z"/><path d="M12 11.5v4M10 13.5h4"/>',
  raio: '<path d="M13 3.5 5.5 13h5.5l-1 7.5L17.5 11H12z"/>'
};
Object.assign(ICONS, NOVOS);
