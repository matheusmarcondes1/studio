# Studio, plano de execução

O Studio sai do SOMA e vira uma ferramenta própria, em
`studio.neurodynamics.dev`, com o mesmo login e o mesmo banco da equipe. Leva
o que já faz (o quadro, o calendário, as ideias, o criador, o banco de imagens,
a aprovação) e ganha o Instagram (os números e a publicação automática do que
foi aprovado), um banco de imagens maior e mais visual, modelos novos, o caminho
para editar no Figma e no Canva e o kit de assets para montar vídeos.

Este plano vem do levantamento de 1º/12/2026: o código do Studio em `membro`
(`mod-studio.js`, `mod-criador.js`, `mod-fotos.js`, as migrações `v23`, `2.24.0`
a `2.28.0`), o manual em `brand`, o vídeo de referência de um "Studio Criativo"
e a documentação atual das APIs.


## Onde estamos (1º/12/2026)

As oito fases do plano estão no código, no branch `claude/epic-goldberg-62h1dl`,
com os testes passando (de banco, de unidade e de navegador). Nada foi para o
ar: falta o que só a equipe faz (as migrações no banco, a Edge Function, o DNS,
o app da Meta, o token do Figma).

| Fase | Versão | No código | Fica para depois |
|---|---|---|---|
| 0 | | O repositório, o build, o CI, o roteiro do app da Meta (`docs/meta-app.md`) e o ensaio do token (`scripts/ensaio-instagram.mjs`) | O DNS, o app da Meta, a conta de teste |
| 1 | 1.0.0 | O Studio fora do SOMA; o SOMA 2.37.0 aponta para cá | |
| 2 | 1.1.0 | O Instagram conectado, o início, publicados, analytics, a prévia do feed | |
| 3 | 1.2.0 | A publicação automática do aprovado, o ensaio, a chave geral, o JPEG de publicação, o Reels | Acompanhar a primeira publicação real |
| 4 | 1.3.0 | A galeria, os tipos novos, as fotos da equipe com o consentimento, as coleções, as favoritas, os usos, a busca no Pexels, no Pixabay e no Iconify | |
| 5 | 1.4.0 | 18 modelos e 8 leiautes novos (as máscaras do manual, o banner do LinkedIn), as versões, o comentário no ponto, a edição direta no slide | |
| 6 | 1.5.0 | O SVG de cada lâmina com o texto como texto, o pacote para editar, Puxar do Figma, a volta do Canva | O PDF vetorial (pede as fontes da marca embutidas no PDF); a API do Canva e o plugin do Figma (backlog) |
| 7 | 1.6.0 | O kit de vídeo (a capa, as cartelas, as barras, o encerramento, o sting, o banco, a legenda .srt, o roteiro, os créditos) | As animações em vídeo transparente (backlog) |

---

## 1. Decisões

| # | Decisão | Consequência |
|---|---|---|
| D1 | **Só a NeuroDynamics.** | Uma marca, uma conta por rede. Nada de espaços de trabalho, cobrança ou cadastro de clientes. |
| D2 | **Mesmo login, mesmo banco.** O projeto Supabase `rxzmkyjttzzpwtodqkve`. | As tabelas `studio_*` e `fotos` ficam onde estão; as permissões continuam as do banco (`studio_pode_acessar()`, `studio_pode_aprovar()`, `studio_gestor()`). O SOMA continua lendo o Studio direto do banco (Agenda, Início, busca). Não há migração de dados. |
| D3 | **Vite + TypeScript**, estático no GitHub Pages. O servidor é o Supabase: Edge Functions, `pg_cron`, `pg_net` e Vault. | Um passo de build, que o SOMA não tem. O hash do Vite substitui o carimbo (`scripts/carimbar.mjs`). O código novo nasce tipado; o que vem do SOMA entra quase intacto e é refeito aos poucos. |
| D4 | **Instagram primeiro.** A conta é profissional e está no portfólio empresarial. | Um app da Meta do próprio portfólio, com Acesso Padrão: para contas da própria empresa, a Meta não pede revisão do app. LinkedIn, YouTube e TikTok ficam no backlog. |
| D5 | **Publicação automática, só do que foi aprovado.** | "Pronta para publicar" continua sendo alcançada só pela aprovação (o gatilho `studio_pub_regras` já garante). Na data marcada, o Studio publica sozinho. |
| D6 | **IA no backlog.** | As fases deixam o terreno pronto: os números guardados dia a dia, as versões e os comentários no ponto exato. A importação por JSON (`crLerIA`) continua. |
| D7 | **Endereço e fronteira.** | `studio.neurodynamics.dev`. Vêm para o Studio a avaliação do banco de imagens e os recursos de imagem. Ficam no SOMA a galeria de fotos da Marca (lê o mesmo banco), a imprensa do site (vai para o painel do Site) e as camadas do Studio na Agenda e no Início (leem o mesmo banco, com o link novo). |

---

## 2. Arquitetura

```
studio.neurodynamics.dev            membro.neurodynamics.dev (SOMA)
(GitHub Pages, Vite)                Agenda, Início, busca, Marca › Galeria
          \                                  /
           \                                /
        Supabase rxzmkyjttzzpwtodqkve: Auth, studio_*, fotos, Storage "studio"
                           |
          Edge Function studio-instagram  <── pg_cron (pg_net + senha do Vault)
                           |                  e a tela (JWT de quem chama)
                           v
                 Instagram API (Meta)
```

### 2.1 O repositório

```
studio/
├── index.html, vite.config.ts, tsconfig.json, package.json
├── src/
│   ├── nucleo/      cliente Supabase, sessão, permissões, roteador por hash,
│   │                menu, cabeçalho, modal, toast, ícones, confirma, busca
│   ├── legado/      mod-studio, mod-criador e mod-fotos, portados quase intactos
│   ├── instagram/   painel, publicados, analytics, prévia do feed, integração
│   └── estilos/     studio.css (as regras .st-, .cr- e .ft- de soma.css)
├── public/
│   ├── ds/          o design system do brand (scripts/distribuir.mjs)
│   └── marcas/      as logos que o criador desenha (de membro/studio/)
├── db/              as migrações do Studio, registradas em public.migracoes
├── supabase/functions/studio-instagram/   arquivo único + testes em Deno
├── testes/          Playwright (com o stub do Supabase) e Vitest
├── PLANO.md, README.md
└── .github/workflows/pages.yml           build e publicação no Pages
```

### 2.2 Convenções

- **Rotas por hash**, como no SOMA, sem o prefixo `/studio`:
  - `#/` é o início, com os números;
  - `#/quadro`, `#/calendario`, `#/ideias`;
  - `#/criar[/<modelo>]` e `#/modelos`;
  - `#/banco`, `#/publicados`, `#/analytics`;
  - `#/POST-14` e `#/POST-14/arte`;
  - `#/config[/<aba>]`.
- **Login.** A mesma conta, com e-mail e senha (`signInWithPassword`, como o SOMA), e o mesmo "esqueci a senha". O Studio pede o login uma vez por navegador. Uma sessão única entre os dois subdomínios (cookie em `.neurodynamics.dev`) é melhoria posterior: exige mexer no cliente do SOMA.
- **Permissões perguntadas ao banco.** A tela chama `studio_pode_acessar()` e `studio_pode_aprovar()`, em vez de recalcular a árvore de grupos no navegador como a casca do SOMA faz hoje.
- **Segredos só no servidor.**
  - Os tokens da Meta (e, depois, do Figma) ficam no Vault, e só a Edge Function os lê.
  - Nunca vão para `studio_config`, que todo membro logado lê.
  - As chaves do Unsplash, do Pexels e do Pixabay podem passar para trás de uma função na fase 4.
- **Edge Function de arquivo único**, como as do SOMA (`agenda-sync`, `notificar-email`).
  - O `pg_cron` a chama pelo `pg_net`, com a senha do Vault: o mesmo caminho de `fila_chamar`, da `v32`.
  - A tela a chama com o JWT de quem está logado.
- **Migrações** em `studio/db/`, com o nome `studio-<versão>_<assunto>.sql`.
  - Terminam inserindo a própria linha em `public.migracoes`, como pede `membro/db/LEIAME.md`.
  - O banco continua respondendo sozinho o que já rodou.
  - O `LEIAME` do SOMA ganha um parágrafo apontando para cá.
- **Versões**: Studio `1.0.0` em diante, com as notas no próprio Studio. O SOMA registra a saída na `2.37.0` (a 2.32.0 a 2.36.0 foram do Patrimônio).
- **Marca**: as regras de `brand/design-system/v3/` e `DIRETRIZES.md`, e o auditor `brand/scripts/auditar.mjs` nas telas novas.

---

## 3. As fases

Tamanho relativo: P (dias), M (uma a duas semanas), G (mais de duas semanas).

### Fase 0: preparação (P)

Nada de código de produto. Cada item tem um dono.

| Item | O quê | Quem |
|---|---|---|
| Domínio | Registro CNAME `studio` → GitHub Pages; `studio.neurodynamics.dev` nas URLs de redirecionamento do Supabase Auth | Você |
| Repositório | `matheusmarcondes1/studio` é pessoal; `brand` e `membro` estão em `neurodynamics-dev`. Recomendo transferir para a organização antes da fase 1 (o GitHub mantém o redirecionamento) | Você decide |
| App da Meta | No portfólio empresarial: app do tipo Empresa, produto Instagram, a conta adicionada no painel do app, token gerado | Você (com o passo a passo que eu preparar) |
| Caminho de login da Meta | Confirmar se a conta do Instagram está ligada a uma página do Facebook. Com página: login do Facebook e um usuário do sistema do portfólio (token sem validade; métricas somadas com o Facebook; dados de concorrentes no futuro). Sem página: login do Instagram (token de 60 dias, renovado pelo cron). A documentação da Meta se contradiz sobre a revisão para usuários do sistema; o teste decide | Eu, com o token |
| Ensaio de leitura | Um script lê a conta, os posts e as métricas com o token, e confirma os nomes das métricas atuais (`views` no lugar de impressões e plays, desde abril de 2025) | Eu |
| Regras de publicação | Confirmar na documentação e num teste: só JPEG; proporção entre 4:5 e 1,91:1; máximo de itens no carrossel pela API (o app aceita 20; a API, até agora, 10); `alt_text` por imagem (março de 2025); `collaborators`; primeiro comentário; 50 posts por 24 horas | Eu |
| Conta de teste | Uma segunda conta profissional do Instagram para os ensaios de publicação. A API não apaga posts: o primeiro teste não pode ser na conta oficial | Você |
| Supabase | Confirmar que `pg_cron`, `pg_net` e Vault estão ligados (a `v32` liga) e o limite de upload do plano (o bucket `studio` aceita 25 MB por arquivo; vídeo de Reels pede mais) | Eu confiro, você ajusta o plano se precisar |
| Design system | `brand/scripts/distribuir.mjs` passa a escrever `ds/` também no Studio | Eu |

### Fase 1: Studio 1.0, fora do SOMA e com o que já faz (G)

O Studio muda de casa sem mudar de comportamento. Nenhuma tabela muda de forma.

**No Studio**
1. Projeto Vite + TypeScript:
   - `supabase-js` fixado numa versão;
   - publicação no Pages por GitHub Actions, com o `CNAME`;
   - o `ds/` do brand.
2. O núcleo: os cerca de 35 utilitários da casca do SOMA de que os três módulos dependem, num módulo só:
   - `sb`, `state`, `$`, `esc`, `toast`, `abreModal`, `confirma`;
   - `ic`, `cabecalho`, `calMesHTML`, `registrarBusca`;
   - `STUDIO_*`, `nomeDe`, `avatarFoto`…
   - Mais o login, o menu lateral do Studio e o roteador.
3. O porte:
   - `mod-studio.js`, `mod-criador.js` e a avaliação de `mod-fotos.js` entram em `src/legado/`;
   - os estilos saem de `soma.css` para `studio.css`;
   - as logos saem de `membro/studio/` para `public/marcas/`.
   - As funções globais ficam expostas em `window`, para os `onclick="…"` funcionarem sem reescrita. A troca por delegação de eventos vem aos poucos, módulo a módulo.
4. As rotas novas (2.2). Até a 1.1, o início é o quadro.
5. Os recursos de imagem passam para o Studio, ao lado do banco de imagens.
6. Testes:
   - os do Studio que moram em `membro/testes/` vêm para cá: a importação por JSON e o banco de imagens;
   - novos de rota, login e permissão.

**No SOMA (2.37.0)**
1. O item Studio do menu vira um link para `studio.neurodynamics.dev`, para quem tem acesso.
2. Os endereços `#/studio/...` redirecionam para o Studio, rota por rota. Os links que o banco já grava nos avisos (`'#/studio/' || codigo`, em `studio_publicacao_salvar`, `studio_mover`, `studio_decidir` e `studio_lembretes`) e os e-mails já enviados continuam funcionando, sem migração.
3. A busca global, o `POST-N` citado em texto, a Agenda, o Início e o Full mailer apontam para o domínio novo.
4. A imprensa do site sai de *Studio › Configurações* e vai para o painel do Site (`mod-site.js`). A tabela `site_imprensa` não muda.
5. A galeria de fotos da Marca fica no SOMA, lendo as aprovadas.
6. `mod-studio.js`, `mod-criador.js` e `studio/` ficam no `membro` por uma versão, como volta segura, e saem na seguinte (2.38.0).
7. O teste que usava `#/studio/criar` como cenário do select (`select-e-studio-ia.mjs`) troca de cenário.
8. README, `PADROES.md`, o tour e as notas de versão.

**Pronto quando:**
- quem está nos grupos do Studio entra com a mesma conta, e quem não está lê o porquê;
- criar, salvar no quadro, mandar para aprovação, aprovar, devolver, o calendário, as ideias, subir artes prontas, baixar e o banco de imagens funcionam como antes;
- um link antigo do SOMA ou de um e-mail abre a publicação certa no Studio.

### Fase 2: Studio 1.1, o Instagram conectado e os números (M)

Só leitura: valida o token e o acesso antes de qualquer publicação.

**Banco** (`studio-1.1.0_instagram.sql`)

| Tabela | O que guarda |
|---|---|
| `studio_integracoes` | a conta conectada: id, usuário, nome, foto, estado, validade do token, última sincronização, último erro. O token, não: ele mora no Vault |
| `studio_ig_conta_dia` | um retrato por dia: seguidores, novos seguidores, alcance, visualizações, contas engajadas, interações, cliques no link |
| `studio_ig_midias` | todos os posts da conta, também os feitos fora do Studio: id, tipo, link, legenda, data, miniatura, e a publicação do Studio quando houver |
| `studio_ig_midia_metricas` | a série de cada post: alcance, visualizações, curtidas, comentários, salvos, compartilhamentos, interações, no dia 1, 2, 7 e 30 |

Mais:
- funções de leitura para as telas, com `studio_pode_acessar()`;
- os agendamentos do `pg_cron`:
  - a sincronização diária;
  - uma passada de hora em hora nos posts das últimas 48 horas e nos stories no ar, porque as métricas de story somem em 24 horas;
  - a renovação do token, se o caminho for o login do Instagram.

**Edge Function** `studio-instagram`, com as ações:
- `testar`;
- `sincronizar` (conta, posts, métricas);
- `renovar-token`.

**Telas**
- **Início** (o painel do vídeo de referência):
  - seguidores e novos no período;
  - alcance com a variação sobre o período anterior;
  - visualizações e interações;
  - o último post;
  - 7, 14 ou 30 dias, e *Atualizar agora*.
  - Abaixo, os próximos posts e o que espera a sua aprovação.
- **Publicados**: a grade dos posts da conta, com as métricas. Ordena por alcance, salvos ou compartilhamentos, filtra por pilar, tipo e formato quando o post veio do Studio, e permite vincular um post antigo a uma publicação.
- **Página do `POST-N`**: um bloco de desempenho, com a curva das primeiras horas e dias.
- **Analytics**:
  - por pilar e por formato (a classificação que só o Studio tem);
  - por dia da semana e horário;
  - o crescimento dos seguidores;
  - o público por idade e cidade (a Meta só dá com 100 seguidores ou mais);
  - exportação em CSV.
- **Prévia do feed**: a grade de três colunas com os posts publicados e os programados, no recorte 3:4 do perfil.
- **Configurações › Integrações**: o estado da conta e *Testar*. Só o admin conecta, e o token entra pela função, que o grava no Vault.

**Pronto quando:**
- os números batem com os do app do Instagram, com a defasagem que a Meta tem;
- o histórico cresce dia a dia;
- o token nunca chega ao navegador;
- uma falha de sincronização aparece na tela e avisa o admin.

### Fase 3: Studio 1.2, a publicação automática com aprovação (M)

**Banco** (`studio-1.2.0_publicacao_auto.sql`)
- Em `studio_publicacoes`:
  - `publicar_auto` (ligado por padrão quando a rede é o Instagram);
  - `publicacao_estado` (agendada, publicando, publicada, falhou);
  - tentativas, último erro e os ids dos contêineres e do post.
- Em `studio_config`, a chave geral `publicacao_auto` (desliga tudo de uma vez).
- O agendamento `studio-instagram-publicar`, a cada 5 minutos.

**As artes no formato do Instagram.** A API só aceita JPEG, e o criador salva PNG quando a lâmina não tem foto (`crArquivo`, modo *auto*):
- o criador e *Subir artes prontas* passam a guardar também um JPEG de publicação, com o PNG mantido para baixar;
- ao salvar e ao aprovar, o Studio confere a proporção, o tamanho, a quantidade de itens do carrossel e a legenda (2.200 caracteres, 30 hashtags, 20 menções).

**O fluxo, na data marcada**
1. Pega as publicações prontas, com publicação automática, data vencida e Instagram nas redes, com trava para não pegar duas vezes.
2. Confere se a versão atual é a aprovada (`studio_aprovacoes_validas`).
3. Gera os links assinados das artes (1 hora) e cria os contêineres:
   - um por imagem, com o `alt_text`;
   - o do carrossel, com a legenda e os colaboradores.
4. Espera o contêiner ficar pronto e publica.
5. Posta o primeiro comentário, grava o link, move para *Publicada*, escreve no histórico e avisa quem responde e quem aprovou.
6. Se falhar:
   - tenta de novo com intervalo crescente;
   - depois de três tentativas, fica em *Pronta* com o erro na tela, e avisa no sino e por e-mail;
   - *Publicar agora* (quem aprova) e *Marcar como publicada* (com o link, o caminho manual de hoje) continuam disponíveis.

**As regras**
- Nada que não esteja em *Pronta* sai.
- Mexer na arte ou na legenda depois da aprovação devolve para aprovação, como hoje.
- Se na hora a publicação ainda não foi aprovada, não sai, e avisa. O lembrete da véspera já avisa antes.
- Enquanto publica, a publicação não aceita edição.

**Formatos**:
- imagem, carrossel e stories de imagem;
- Reels com o vídeo final enviado (mp4) e a capa feita no criador. Pede um bucket ou um limite de upload maior que os 25 MB de hoje (fase 0).

**Pronto quando:**
- o ensaio fim a fim na conta de teste passa: imagem, carrossel, story e Reels;
- a primeira publicação na conta oficial é acompanhada por alguém;
- uma falha simulada avisa e não duplica o post;
- o post aparece no Meta Business Suite como qualquer outro.

### Fase 4: Studio 1.3, o banco de imagens maior e mais visual (M)

Hoje são 58 fotos aprovadas, só do Unsplash e do Pexels, em 11 temas.

**Tela**
- Galeria em mosaico, com o crédito ao passar o mouse.
- Filtros por tipo, tema, família de cor, orientação e origem.
- Busca por texto e tag.
- Coleções (por exemplo, *Cybathlon 2026*, *LABBIO*) e favoritas.
- *Usada em*: as publicações que usaram cada foto, com o aviso quando a mesma foto saiu há pouco tempo.

**Tipos novos**

| Tipo | De onde |
|---|---|
| Vídeos (b-roll) | Pexels e Pixabay, pela API |
| Ilustrações e 3D | Pixabay e envio da equipe |
| Ícones | Iconify, só conjuntos de licença aberta (Lucide, Tabler, Phosphor), na cor da família |
| Áudio e trilhas | Por link e arquivo, com a licença (o Pixabay Music não tem API; o Freesound só libera a API para uso não comercial) |
| Fotos da equipe | Envio próprio, com o autor e o consentimento de quem aparece |

**A avaliação** (aprovar arrastando, dentro da peça) vale também para os tipos novos.

**Banco** (`studio-1.3.0_banco.sql`)
- `fotos` ganha:
  - `tipo`, `arquivo` (para o que é nosso), largura, altura, duração, orientação e cor dominante;
  - as origens `pixabay`, `iconify` e `propria`.
- As coleções e os usos entram em tabelas próprias.
- `fotos_banco_publico()` mantém o contrato de hoje (só fotos, só os campos públicos): é por ela que o `brand/scripts/fotos.mjs` e a skill `banco-de-imagens` leem.

**Licenças.** O Pexels proíbe redistribuir avulso e montar um banco concorrente, então o banco guarda a referência, a licença e o crédito, e baixa na hora do uso. As fotos da equipe ficam no bucket privado; uma foto só vai para fora (o brand, o site) se for marcada como pública.

### Fase 5: Studio 1.4, os modelos novos, as versões e a aprovação no ponto (G)

**Modelos**
- Do manual:
  - as sete máscaras de `brand/templates/social/FeedFotoMascaras.html`: faixa embaixo, faixa em cima, foto emoldurada, cartão chapado, quadrado, story e banner;
  - o *Feed com foto* nas 12 famílias.
- Para o Instagram:
  - capa de destaque;
  - sequência de stories (gancho, conteúdo, chamada);
  - stories de caixinha de pergunta e de contagem regressiva;
  - carrosséis de *mito ou verdade*, *A ou B* (*TC ou ressonância?*), *linha do tempo* (*Copenhague, 1952*), *termo da semana*, *checklist* e *problema e solução*;
  - ficha técnica do projeto, a equipe de um projeto e a citação de artigo com a referência;
  - dado com gráfico simples;
  - agenda da semana e resultado do processo seletivo;
  - o kit de Reels: roteiro, cartelas dos takes e capa.

**Versões navegáveis**
- A arte antiga deixa de sair do bucket quando entra uma nova.
- `studio_versoes` guarda as artes, a peça e a legenda de cada versão.
- Comparar duas versões lado a lado, e voltar a uma anterior (vira versão nova e passa pela aprovação).

**Comentário no ponto exato**
- Quem aprova clica na arte e comenta ali: lâmina, posição, versão.
- *Devolver* leva os comentários marcados; quem faz resolve um por um.
- Tabela `studio_comentarios`.

**Edição direta no slide.** Clicar no texto da prévia edita ali mesmo. O criador passa a registrar a área de cada campo ao desenhar.

### Fase 6: Studio 1.5, editar fora: Figma, Canva e o pacote aberto (M)

O criador desenha em canvas, e o que sai hoje é imagem chapada: no Figma ou no Canva ela não se edita.

**Exportação vetorial**
- SVG por lâmina, com o texto como texto, as fontes da marca (Archivo, Instrument Sans e IBM Plex Mono, que o Figma e o Canva têm) e as fotos embutidas.
- PDF vetorial do carrossel.
- Começa por uma prova: desenhar com um contexto que imita o do canvas e gera SVG. Onde a prova falhar, um desenho em SVG próprio para os leiautes principais.

**Pacote para editar.** Um ZIP com os SVGs, o PDF, as fotos originais em alta, as logos em SVG do manual, a legenda e um LEIAME com as cores e as fontes.

**Figma**
- Vincular um frame à publicação (o link com o `node-id`).
- *Puxar do Figma* exporta pela API REST e entra como versão nova, que passa pela aprovação.
- Levar para dentro do Figma é arrastar o SVG; um plugin fica no backlog.

**Canva**
- Sem a API: o pacote e a importação do PDF no Canva, e a volta por *Trocar as artes* (já existe), com uma área de soltar na página da publicação.
- Com a API: a integração privada pede Canva Enterprise, e a pública passa pela revisão do Canva. Entra no backlog, conforme o plano da equipe.

### Fase 7: Studio 1.6, o kit para montar vídeos (P)

Para publicações de Reels e vídeo, *Baixar o kit* gera um ZIP com:
- a capa, as cartelas de cada take, as barras de nome (PNG transparente) e a tela de encerramento;
- o sting da marca na orientação certa (`brand/assets/sting/`, 4K ou 8K);
- os vídeos e a trilha escolhidos no banco;
- a legenda em `.srt` e o roteiro (das notas da publicação);
- os créditos e as licenças.

Animações exportadas como vídeo transparente, para o CapCut, o Premiere ou o DaVinci, ficam no backlog.

### Backlog

- **IA**, com o terreno das fases 2 a 5:
  - pautas toda segunda, com os números da conta e o que está funcionando, decididas arrastando (aprova, quase, passa);
  - *Quase? Diz o que mudar*;
  - *Pedir ao Claude* no painel;
  - os comentários no ponto exato virando versão nova;
  - legenda, texto alternativo e hashtags;
  - a leitura das métricas;
  - geração de imagem só para fundos e ilustrações, com o rótulo de IA (`is_ai_generated`).
- **Concorrentes**: os números públicos de outras contas profissionais. Pelo que a documentação indica, só pelo caminho do login do Facebook (fase 0).
- **Outras redes**: LinkedIn (a API de páginas da empresa passa por revisão, e uma recusa não se refaz com o mesmo app), YouTube, TikTok e a página do Facebook.
- **Integrações**: Canva Connect, plugin do Figma.
- **Login único** entre o SOMA e o Studio.

---

## 4. Ordem e dependências

```
F0 ──> F1 ──> F2 ──> F3 ──> F7
        │                   ^
        ├──> F4 ────────────┘
        └──> F5 ──> F6
```

- A fase 1 vem antes de tudo: o resto é construído na casa nova.
- A fase 2 vem antes da 3: ler antes de publicar valida o token e o acesso sem risco.
- As fases 4 e 5 não dependem do Instagram e podem correr ao lado das fases 2 e 3.
- A fase 6 precisa das versões da fase 5.
- A fase 7 precisa dos vídeos e áudios da fase 4 e do envio de vídeo da fase 3.

---

## 5. Riscos

| Risco | Como contornar |
|---|---|
| A Meta pedir revisão ou verificação para o token do portfólio | A fase 0 testa antes de qualquer código. O login do Instagram com Acesso Padrão não pede revisão para contas da própria empresa |
| Um post sair errado (a API não apaga) | Só sai o aprovado; ensaio na conta de teste; a chave geral; a primeira publicação real acompanhada |
| O token vencer e a publicação parar em silêncio | Estado na tela, aviso ao admin dias antes, renovação pelo cron |
| PNG recusado pelo Instagram | O JPEG de publicação gerado ao salvar (fase 3) |
| Vídeo de Reels maior que o limite do bucket | Bucket próprio ou plano do Supabase com limite maior (fase 0) |
| Quebrar o SOMA na separação | Redirecionamento rota por rota, mesmo banco, os módulos antigos mantidos por uma versão |
| Os `onclick` globais não funcionarem no Vite | Exposição em `window` no porte e refatoração gradual, com os testes de navegador de hoje |
| Peças novas fora da marca | `DIRETRIZES.md`, as regras do `v3` e o auditor do brand em toda tela e modelo novo |
| Licenças e imagem de pessoas | Licença e crédito em cada item; consentimento nas fotos da equipe; nada de redistribuir em massa |

---

## 6. O que precisa de você

- **Fase 0:**
  - o DNS;
  - a decisão de transferir o repositório para `neurodynamics-dev`;
  - criar o app no portfólio da Meta (eu preparo o passo a passo);
  - dizer se a conta do Instagram está ligada a uma página do Facebook;
  - a conta de teste;
  - o plano do Supabase, se o limite de upload não bastar.
- **Fase 3:** quem acompanha a primeira publicação real.
- **Fase 6:** o plano do Canva e do Figma da equipe.
