/* ============================================================
   NOTAS DE VERSÃO do Studio, da mais nova à mais antiga
   major.minor.patch, como no SOMA: o minor sobe quando a versão
   acrescenta, o patch quando só corrige, o major quando algo deixa
   de funcionar como antes. Cada item é HTML curto.
   ============================================================ */
export interface Nota { versao: string; data: string; titulo: string; itens: string[] }

export const NOTAS: Nota[] = [
  { versao: '1.0.0', data: 'dezembro de 2026', titulo: 'O Studio fora do SOMA', itens: [
    'O Studio tem endereço próprio, <b>studio.neurodynamics.dev</b>, com a mesma conta e o mesmo banco do SOMA. As publicações, as artes, as aprovações e o banco de imagens são os mesmos de antes.',
    'O quadro, o calendário, as ideias, o criador, os modelos, o banco de imagens e as configurações funcionam como no SOMA, nos endereços sem o <code>/studio</code> (o quadro é <code>#/quadro</code>; uma publicação, <code>#/POST-14</code>).',
    'Os links antigos do SOMA e dos e-mails (<code>#/studio/POST-14</code>) continuam abrindo a publicação: o SOMA leva para cá.',
    'A imprensa do site saiu das configurações do Studio e foi para o painel do Site, no SOMA.',
    'Quem entra e quem aprova é o banco que diz (as mesmas regras de antes, com os grupos do SOMA).'
  ] }
];
