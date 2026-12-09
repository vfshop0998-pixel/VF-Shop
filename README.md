# VF Shop — código-fonte (texto)

Loja completa da VF Shop (escova de limpeza elétrica giratória 9 em 1),
exportada do Muse em 9 de dezembro de 2026 para o repositório
vfshop0998-pixel/VF-Shop.

## O que está neste repositório

- `client/` — front-end (React + TypeScript)
- `server/` — back-end (ações do servidor, schema, avaliações)
- `drizzle/` — migrações do banco PostgreSQL (0001 a 0005)
- `package.json`, `bun.lock`, `bunfig.toml`, `tsconfig.base.json`, `space.json`
- `render.yaml`, `.gitignore`, `.env.example` — configuração de deploy

## O que NÃO está aqui ainda — leia antes de subir no Render

**1. Mídias (`client/src/assets/`, 77 arquivos, ~34 MB) — NÃO incluídas.**
O conector do GitHub usado para este push só aceita arquivos de texto
UTF-8 (limite de 16 MiB por snapshot) e não aceita arquivos binários.
As imagens e os vídeos da loja (foto do produto, vídeo de 26 s, fotos
Antes/Depois, fotos e vídeos das avaliações) precisam ser colocados
nesta pasta por outro caminho: clone o repositório no seu computador
e copie a pasta `client/src/assets/` completa, ou suba os arquivos
pela interface web do GitHub. Sem eles, o build falha, porque
`client/src/lib.tsx` importa essas imagens diretamente.

**2. O código usa o SDK interno do Muse.**
`client/build.mjs` importa `@hatch/space-sdk/build` e o `package.json`
depende de `@hatch/space-sdk` via `file:/opt/hatch/...` — um caminho
que só existe dentro do Muse. No Render, esse pacote não existe.
Antes de subir no Render, um desenvolvedor precisa adaptar o build
para um bundler padrão (Vite/esbuild) e o servidor para rodar fora
do Muse, ou hospedar a loja numa plataforma que aceite esse runtime.

**3. Dados e credenciais NÃO vão junto.**
Pedidos, afiliados, avaliações (175), PIN do Admin, Access Token do
Mercado Pago, chaves do PayPal, AliExpress e CJ Dropshipping ficam
salvos no Admin / no banco da loja no Muse. Depois do deploy, configure
tudo de novo no Admin do site no ar. Nunca coloque token, senha ou
PIN no Git. O `.env.example` só tem nomes de variáveis, sem valores.

## Deploy

Veja o guia gratuito em português no Muse (Render gratuito + Neon
gratuito, subdomínio `vf-shop.onrender.com`, HTTPS automático).
Depois de completar as mídias e adaptar o build, o fluxo é:
GitHub → Neon (banco + migrações Drizzle) → Render (Web Service Free,
`DATABASE_URL` do Neon e `NODE_ENV=production`).

## Aviso

Este repositório é **público**. Qualquer pessoa com o link pode ver
o código. Se preferir privado, mude em Settings → General →
Danger Zone → Change repository visibility.
