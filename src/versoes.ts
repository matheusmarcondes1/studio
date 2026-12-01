/* ============================================================
   NOTAS DE VERSÃO do Studio, da mais nova à mais antiga
   major.minor.patch, como no SOMA: o minor sobe quando a versão
   acrescenta, o patch quando só corrige, o major quando algo deixa
   de funcionar como antes. Cada item é HTML curto.
   ============================================================ */
export interface Nota { versao: string; data: string; titulo: string; itens: string[] }

export const NOTAS: Nota[] = [
  { versao: '1.1.0', data: 'dezembro de 2026', titulo: 'O Instagram conectado e os números', itens: [
    'O <b>início</b> é o painel da conta: seguidores e os novos, o alcance (o total da Meta para o período, não a soma dos dias) com a comparação com o período anterior, as visualizações e as interações, e o último post. Em 7, 14 ou 30 dias.',
    'Abaixo, os <b>próximos posts</b> do calendário e o que espera a sua aprovação.',
    '<b>Publicados</b>: todos os posts da conta, também os feitos fora do Studio, com as métricas, filtros por tipo, pilar e origem, a ordem por qualquer métrica, a tabela e o CSV. Um post de fora pode ser vinculado a uma publicação.',
    '<b>Analytics</b>: o que funciona por pilar, por formato, pelo dia da semana e pelo horário; os seguidores novos por dia, o público e os melhores posts.',
    '<b>Prévia do feed</b>: a grade do perfil com o que está programado em cima do que já saiu.',
    'Configurações › <b>Integrações</b>: conectar a conta (o token vai para o Vault do banco), testar, coletar, renovar o token e desconectar. O relógio do banco coleta todo dia e, de hora em hora, os posts das últimas 48 horas.',
    'Precisa da migração <code>db/studio-1.1.0_instagram.sql</code> e da Edge Function <code>studio-instagram</code> (o passo a passo está em <code>docs/meta-app.md</code>).'
  ] },
  { versao: '1.0.0', data: 'dezembro de 2026', titulo: 'O Studio fora do SOMA', itens: [
    'O Studio tem endereço próprio, <b>studio.neurodynamics.dev</b>, com a mesma conta e o mesmo banco do SOMA. As publicações, as artes, as aprovações e o banco de imagens são os mesmos de antes.',
    'O quadro, o calendário, as ideias, o criador, os modelos, o banco de imagens e as configurações funcionam como no SOMA, nos endereços sem o <code>/studio</code> (o quadro é <code>#/quadro</code>; uma publicação, <code>#/POST-14</code>).',
    'Os links antigos do SOMA e dos e-mails (<code>#/studio/POST-14</code>) continuam abrindo a publicação: o SOMA leva para cá.',
    'A imprensa do site saiu das configurações do Studio e foi para o painel do Site, no SOMA.',
    'Quem entra e quem aprova é o banco que diz (as mesmas regras de antes, com os grupos do SOMA).'
  ] }
];
