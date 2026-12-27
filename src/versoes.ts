/* ============================================================
   NOTAS DE VERSÃO do Studio, da mais nova à mais antiga
   major.minor.patch, como no SOMA: o minor sobe quando a versão
   acrescenta, o patch quando só corrige, o major quando algo deixa
   de funcionar como antes. Cada item é HTML curto.
   ============================================================ */
export interface Nota { versao: string; data: string; titulo: string; itens: string[] }

export const NOTAS: Nota[] = [
  { versao: '1.10.0', data: 'dezembro de 2026', titulo: 'Satisfação e tendência nos indicadores', itens: [
    'Início, Interações, Analytics e Calendário: um <b>rosto</b> ao lado de cada indicador, verde quando ele alcança a meta e vermelho quando fica abaixo. A seta mostra se subiu ou caiu desde o período anterior.',
    'A <b>meta</b> é a mediana dos períodos do mesmo tamanho nos últimos 12 meses. O último post se compara com os outros no mesmo tempo no ar. Com menos de dois períodos de histórico, o rosto fica neutro.',
    'Clique no rosto para ver a <b>análise</b>: o valor contra a meta, a série inteira, as outras bases (90 dias, período anterior, um ano antes e o melhor período) e os posts que mais pesaram.',
    'Dois indicadores novos: <b>No prazo</b>, o que saiu no dia marcado ou até 2 horas da hora marcada, e <b>Posts por semana</b>. Os dois funcionam sem conta do Instagram.',
    'A leitura diária do Instagram passa a buscar os dias e os posts antigos que a Meta ainda guarda: até 90 dias da conta e 2 anos de posts.',
    'Precisa da migração <code>db/studio-1.10.0_tendencias.sql</code> e da Edge Function <code>studio-instagram</code> atualizada.'
  ] },
  { versao: '1.9.0', data: 'dezembro de 2026', titulo: 'Interface do SOMA e gráficos em barrinhas', itens: [
    'Menu, busca, conta, janelas e avisos iguais aos do SOMA, em tema claro e escuro.',
    'Início: o caminho das peças da ideia à conta, com um traço por peça. O que venceu e o que espera a sua aprovação aparecem em outra cor.',
    'Início, Analytics, Publicados e Prévia do feed: cada número com o gráfico ao lado e a tabela em <b>Ver os números</b>.',
    '<b>Interações</b>, em Desempenho: o mês num calendário, com o raio de cada dia na medida das curtidas, comentários, salvamentos e compartilhamentos, cada tipo com o seu peso; o relatório do dia, ao clicar nele, com o que saiu, a agenda da equipe, as horas, de que posts vieram as interações e os números da conta contra a média; a semana hora a hora, com a hora em que cada post saiu; e as curtidas por minuto nas primeiras 12 horas de cada post.',
    'Cada <b>formato</b> tem a sua cor em Interações, Publicados, Analytics e no início: azul é imagem, amarelo é carrossel, rosa é reels e lilás é stories.',
    'Quadro: quantas peças vencem, esperam e estão sem data, e um traço por cartão na cor do pilar.',
    'Zoom com os dedos liberado no celular, texto de 12 px para cima e o nome da tela na aba do navegador.',
    'As peças do criador saem iguais às da 1.6.0.',
    'A tela Interações precisa da migração <code>db/studio-1.9.0_interacoes.sql</code>.'
  ] },
  { versao: '1.6.0', data: 'dezembro de 2026', titulo: 'O kit para montar vídeos', itens: [
    'Nas publicações de Reels e de vídeo, o painel <b>O kit para montar o vídeo</b>: o roteiro (um take por linha, “título — fala”), as barras de nome, os vídeos e a trilha escolhidos no banco, a orientação e o tema.',
    '<b>Baixar o kit</b>: um ZIP com a capa, a cartela de cada take, as barras de nome em PNG transparente, a tela de encerramento, o sting da marca na orientação certa, os vídeos e a trilha do banco, a legenda em <code>.srt</code> (o tempo estimado pela fala), o roteiro, os créditos e as licenças, e um LEIAME com a ordem de montagem.',
    'O que o navegador não conseguir baixar (um banco que não deixa) fica listado no LEIAME, com o endereço.',
    'Precisa da migração <code>db/studio-1.6.0_kit_video.sql</code>.'
  ] },
  { versao: '1.5.0', data: 'dezembro de 2026', titulo: 'Editar fora: Figma, Canva e o pacote aberto', itens: [
    'No criador, Baixar › <b>SVG</b>: cada lâmina em vetor, com o <b>texto como texto</b> (a fonte, o peso, o espaçamento) e as fotos embutidas. No Figma, no Illustrator ou no Inkscape, dá para editar.',
    'Baixar › <b>Pacote para editar</b>: um ZIP com os SVGs, os PNGs, o PDF, as fotos originais com o crédito, as logos do manual em SVG, a legenda e um LEIAME com as cores da peça, as fontes e o caminho de volta para o Studio.',
    '<b>Figma</b>: na página da publicação, ligue o frame (ou a seção com as lâminas do carrossel) e use <b>Puxar do Figma</b>: a arte entra como uma versão nova, em PNG e no JPEG de publicação, e passa pela aprovação. O admin conecta o Figma em Configurações › Integrações (o token pessoal vai para o Vault).',
    '<b>Canva</b> e outros: arraste as artes prontas para a página da publicação; abre Trocar as artes com elas.',
    'O PDF do pacote leva as lâminas como imagem: para mudar o texto fora do Studio, use os SVGs.',
    'Precisa da migração <code>db/studio-1.5.0_editar_fora.sql</code> e da Edge Function <code>studio-instagram</code> atualizada.'
  ] },
  { versao: '1.4.0', data: 'dezembro de 2026', titulo: 'Os modelos novos, as versões e o comentário no ponto', itens: [
    '<b>18 modelos novos</b>: as máscaras do manual (faixa embaixo ou em cima, foto emoldurada, cartão chapado, foto ao lado, o story e o <b>banner do LinkedIn</b>, em 1584 × 396), a sequência de stories, as caixinhas de pergunta e de contagem regressiva, a capa de destaque, mito ou verdade, A ou B, linha do tempo, termo da semana, checklist, problema e solução, dado com gráfico, a ficha técnica e a equipe do projeto, a citação de artigo, a agenda da semana, o resultado da seleção e o kit de Reels.',
    '<b>Editar no próprio slide</b>: no criador, clique num texto da prévia e escreva ali mesmo. O painel acompanha.',
    '<b>Versões</b>: a arte de antes não sai mais do Studio. Na página da publicação, compare uma versão anterior com a atual, lado a lado, e volte a ela: vira uma versão nova e passa pela aprovação.',
    '<b>Comentário no ponto</b>: Comentar na arte e um clique marcam o lugar exato, na lâmina certa. Os pinos aparecem numerados sobre a arte; quem faz resolve um por um.',
    'Ao <b>devolver</b>, quem aprova escolhe os comentários que vão junto, e eles entram no parecer com o número e a lâmina.',
    'Precisa da migração <code>db/studio-1.4.0_revisao.sql</code>.'
  ] },
  { versao: '1.3.0', data: 'dezembro de 2026', titulo: 'O banco de imagens maior e mais visual', itens: [
    'O <b>banco de imagens</b> é uma galeria em mosaico, com o crédito ao passar o mouse. Além das fotos, guarda <b>vídeos</b> (b-roll), <b>ilustrações e 3D</b>, <b>ícones</b>, <b>áudios</b> e <b>marcas</b> de parceiros.',
    'Filtros por tipo, tema, família de cor, orientação, origem e coleção, e a busca por texto e tag.',
    '<b>Coleções</b> da equipe (Cybathlon 2026, LABBIO…) e as suas <b>favoritas</b>.',
    '<b>Usada em</b>: as publicações em que cada item entrou, com o aviso quando a mesma foto saiu há menos de 30 dias.',
    '<b>Enviar da equipe</b>: fotos, vídeos, ilustrações, áudios e logos feitos pela equipe, com o autor e o consentimento de quem aparece. Ficam num espaço privado; a gestão leva uma foto para fora (o brand, o site) só quando quem aparece autorizou.',
    'O admin busca no <b>Unsplash</b>, no <b>Pexels</b> (fotos e vídeos), no <b>Pixabay</b> (fotos, ilustrações e vídeos) e no <b>Iconify</b> (ícones de licença aberta), e põe áudio ou vídeo por link, com a licença. Tudo passa pela avaliação, que mudou para Banco de imagens › Avaliação.',
    'A chave do Pixabay fica em Configurações › Contas. A galeria de fotos do SOMA continua só com as fotos.',
    'Precisa da migração <code>db/studio-1.3.0_banco.sql</code>.'
  ] },
  { versao: '1.2.0', data: 'dezembro de 2026', titulo: 'A publicação automática do que foi aprovado', itens: [
    'Na data marcada, o Studio <b>publica sozinho no Instagram</b> o que está em Pronta para publicar: feed, carrossel (até 10 lâminas), stories e Reels. Só a versão aprovada sai; mexer na arte ou na legenda depois da aprovação devolve para aprovação.',
    'Na página da publicação, o painel <b>No Instagram</b>: agendada, saindo, publicada (com o link do post) ou não publicou (com o motivo e tentar de novo). O <b>Publicar agora</b> é de quem aprova e pergunta antes.',
    'As <b>checagens do Instagram</b> aparecem antes da data, e não na hora: JPEG, proporção, tamanho, a legenda com até 2.200 caracteres e 30 hashtags, o carrossel com até 10 lâminas, o vídeo do Reels.',
    'O criador e o Subir artes prontas gravam, ao lado de cada PNG, o <b>JPEG de publicação</b> (o Instagram só aceita JPEG). O Reels ganha o campo do vídeo final.',
    '"Publicar sozinho" é de cada publicação, e ligado por padrão. Configurações › Integrações tem a <b>chave geral</b> e o <b>modo ensaio</b> (a Meta confere tudo, mas nada é publicado).',
    'Três tentativas, com intervalo; se não sair, quem responde e quem aprova recebem o aviso. O lembrete da véspera continua.',
    'Precisa da migração <code>db/studio-1.2.0_publicacao_auto.sql</code> e da Edge Function <code>studio-instagram</code> atualizada.'
  ] },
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
