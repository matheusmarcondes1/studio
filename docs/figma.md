# O Figma no Studio (1.5.0)

O Studio puxa a arte de um frame do Figma para uma publicação ("Puxar do
Figma"): exporta o frame (ou cada frame de uma seção, para o carrossel) em PNG
e no JPEG de publicação, sobe para a pasta da publicação e grava como uma
versão nova, que passa pela aprovação. Para isso, a Edge Function
`studio-instagram` usa um **token pessoal** do Figma, guardado no Vault do
banco (nem o navegador nem uma tabela o veem).

## 1. O token

1. Entre no Figma com uma conta que **veja os arquivos da equipe** (a conta de
   design da NeuroDynamics, de preferência, e não a de uma pessoa que pode sair).
2. Menu da conta › **Settings** › **Security** › **Personal access tokens** ›
   **Generate new token**.
3. Nome: `Studio NeuroDynamics`. Validade: a maior que o Figma oferecer.
   Escopos: **File content: read-only** (é o que a exportação usa) e
   **Current user: read** (para o Studio mostrar de quem é a conta).
4. Copie o token (`figd_…`): ele só aparece uma vez.

## 2. Conectar

No Studio, **Configurações › Integrações › Conectar o Figma** (só o admin),
cole o token e **Conectar**. O Studio confere na API do Figma e guarda no Vault.
Para trocar ou tirar: **Desconectar** e conectar de novo.

## 3. Usar

1. No Figma, clique com o botão direito no **frame** da arte (ou na **seção**
   com as lâminas do carrossel, lado a lado) › **Copy/Paste as** › **Copy link**.
   O link tem `node-id=`.
2. Na página da publicação, **Editar fora › Figma**: cole o link e **Ligar**.
3. **Puxar do Figma**. As lâminas saem na ordem de leitura (da esquerda para a
   direita, de cima para baixo), até 10, a 1440 px de largura.

O frame deve ter o tamanho da arte (1080 × 1350 no feed, 1080 × 1920 no
stories): o Studio confere a proporção antes de publicar no Instagram.

## Levar para o Figma

No criador, **Baixar › SVG** (ou o **Pacote para editar**): arraste os SVGs
para o Figma. Cada lâmina vira um frame, com o texto editável. Instale antes as
fontes da marca (Archivo, Instrument Sans e IBM Plex Mono, todas no Google
Fonts) para o texto não trocar de fonte.

## E o Canva?

A API do Canva (Connect) pede o plano Enterprise para integrações privadas, ou
a revisão do Canva para as públicas: ficou no backlog. Até lá, o caminho é o
pacote (os PNGs, o PDF ou os SVGs) e a volta arrastando as artes prontas para
a página da publicação, que abre **Trocar as artes** com elas.
