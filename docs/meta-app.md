# O app da Meta e o token do Instagram

O passo a passo para conectar a conta do Instagram da NeuroDynamics ao
Studio (PLANO.md, fase 0). Quem faz é alguém com acesso de **administrador
ao portfólio empresarial** em que a conta está. Leva uns 20 minutos.

O Studio usa a API oficial da Meta para ler os números e publicar o que foi
aprovado. Ele **não pede revisão do app**: para contas da própria empresa, o
Acesso Padrão basta (é o que a tabela de revisão da Meta diz para "um app que
só atende a empresa que você tem ou administra").

## Antes

- A conta do Instagram é **profissional** (empresa ou criador) e está no
  portfólio empresarial da NeuroDynamics.
- **Uma segunda conta profissional, de teste**, para os ensaios de
  publicação. A API não apaga posts: o primeiro teste não pode ser na conta
  oficial.
- Saber se a conta oficial está **ligada a uma página do Facebook** (no app
  do Instagram: Editar perfil › Página). Isso decide o caminho abaixo.

## Os dois caminhos

| | Login do Instagram (padrão) | Login do Facebook |
|---|---|---|
| Precisa de página do Facebook | Não | Sim, ligada à conta |
| O token | Gerado no painel do app; vale 60 dias; o Studio renova toda segunda | O do usuário do sistema do portfólio; não vence |
| No Studio | Só o token | O token e o id da conta do Instagram |
| Fica possível depois | | Os números somados com o Facebook e os de concorrentes (backlog) |

Na dúvida, comece pelo login do Instagram: é o caminho mais curto e não
depende de página. Dá para trocar depois (desconectar e conectar de novo).

## 1. Criar o app

1. Entre em [developers.facebook.com](https://developers.facebook.com) com a
   conta que administra o portfólio e vá em **Meus apps › Criar app**.
2. Caso de uso: **Gerenciar mensagens e conteúdo no Instagram** (o produto
   "API do Instagram").
3. Ligue o app ao **portfólio empresarial** da NeuroDynamics.
4. Nome sugerido: `Studio NeuroDynamics`. E-mail de contato: o da comunicação.
5. Em **Configurações do app › Básico**, ponha a política de privacidade:
   `https://studio.neurodynamics.dev/privacidade.html` (o Studio já serve essa
   página).

## 2a. Login do Instagram: gerar o token

1. No app, **API do Instagram › Configuração da API com login do Instagram**.
2. Em **Gerar tokens de acesso**, **Adicionar conta**: entre com a conta
   oficial (e, à parte, com a de teste). Cada conta precisa aceitar o convite
   de testador (no Instagram: Configurações › Site e apps › Convites de
   testador).
3. Gere o token da conta. As permissões que o Studio usa:
   `instagram_business_basic`, `instagram_business_manage_insights` e
   `instagram_business_content_publish` (e `instagram_business_manage_comments`,
   para o primeiro comentário).
4. Copie o token (começa com `IGAA`). Ele vale 60 dias; o Studio renova sozinho
   toda segunda.

## 2b. Login do Facebook: o usuário do sistema

1. Em [business.facebook.com](https://business.facebook.com) › Configurações do
   negócio › **Usuários › Usuários do sistema**, crie um usuário do sistema
   (função Administrador) e dê a ele acesso ao app e à conta do Instagram.
2. **Gerar novo token**, para o app, com: `instagram_basic`,
   `instagram_manage_insights`, `instagram_content_publish`,
   `instagram_manage_comments`, `pages_show_list`, `pages_read_engagement` e
   `business_management`. Validade: **nunca**.
3. O id da conta do Instagram (IG User ID): no Explorador da Graph API, com o
   token, `GET /me/accounts?fields=instagram_business_account` (o número em
   `instagram_business_account.id`).

A documentação da Meta se contradiz sobre a revisão de app para usuários do
sistema. Se ela pedir revisão, fique no login do Instagram.

## 3. Ensaio de leitura (antes de conectar)

Na sua máquina, com o token na variável de ambiente (ele não vai para arquivo
nenhum):

```sh
IG_TOKEN=IGAA… node scripts/ensaio-instagram.mjs
# login do Facebook:
IG_TOKEN=EAA… IG_CAMINHO=facebook_login IG_CONTA=1784… node scripts/ensaio-instagram.mjs
```

Ele só lê: o perfil, os últimos posts, as métricas da conta e de um post, e a
cota de publicação. Diz o que funcionou e o que a Meta recusou. Não publica
nada.

## 4. Conectar no Studio

1. No Supabase, rode `db/studio-1.1.0_instagram.sql` (e depois a 1.2.0) no SQL
   Editor e publique a Edge Function `supabase/functions/studio-instagram`.
2. No Studio, **Configurações › Integrações**, escolha o caminho, cole o token
   (e o id da conta, no login do Facebook) e **Conectar**. A função confere o
   token na Meta e o guarda no Vault do banco; ele não fica no navegador nem
   em tabela que alguém leia.
3. A primeira coleta (30 dias) começa sozinha. Depois, o relógio do banco
   coleta todo dia às 6h10 e de hora em hora os posts das últimas 48 horas.

## 5. Antes da primeira publicação automática

1. Conecte a **conta de teste** primeiro e publique por ela: uma imagem, um
   carrossel, um story e um Reels (PLANO.md, fase 3).
2. Confira se o post aparece para todo mundo. Se o app estiver em modo de
   desenvolvimento e o post só aparecer para quem tem papel no app, passe o
   app para **Publicado** (com a política de privacidade, isso não pede
   revisão para as permissões do Acesso Padrão).
3. Volte para a conta oficial e acompanhe a primeira publicação real.
