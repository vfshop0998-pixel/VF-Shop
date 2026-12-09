# VF Shop — código-fonte (versão standalone)

Loja completa da VF Shop (escova de limpeza elétrica giratória 9 em 1),
adaptada em 9 de dezembro de 2026 para rodar fora do Muse, no Render
gratuito + Neon gratuito. Repositório: vfshop0998-pixel/VF-Shop,
branch `standalone-render`.

## O que está neste repositório

- `client/` — front-end (React + TypeScript), com as 77 mídias em
  `client/src/assets/` (foto do produto, vídeo de 26 s, Antes/Depois,
  fotos e vídeos das avaliações)
- `server/` — back-end (actions, schema Postgres, avaliações) + servidor
  HTTP próprio (`server/src/server.ts`)
- `drizzle/` — migrações SQLite antigas (histórico); o schema Postgres
  atual está em `server/src/pg-schema.ts` e `server/src/schema.ts`
- `scripts/` — `migrate.ts` (cria as tabelas no Neon) e `gen-fields.ts`
  (gera os atributos de formulário do cliente)
- `package.json`, `bun.lock`, `render.yaml`, `.gitignore`, `.env.example`

Detalhes da adaptação: ver `README-STANDALONE.md`.

## Deploy

1. Neon: projeto `vf-shop` (Postgres 18, São Paulo) já criado.
2. Render: Web Service a partir deste repositório, branch
   `standalone-render`; o `render.yaml` já define build e start.
3. No painel do Render, configure `DATABASE_URL` com a connection
   string com pooler do Neon. O servidor cria as tabelas sozinho no
   primeiro boot.
4. Depois do deploy, entre no Admin (`#/admin`) no site no ar e
   re-salve o Access Token de produção do Mercado Pago e faça um
   pedido de teste pequeno (Pix, boleto e cartão).

## O que NÃO vai junto

Pedidos, afiliados, avaliações, PIN do Admin, Access Token do Mercado
Pago, chaves do PayPal, AliExpress e CJ Dropshipping ficam no Admin /
no banco. Depois do deploy, configure tudo de novo no Admin do site
no ar. Nunca coloque token, senha ou PIN no Git. O `.env.example`
só tem nomes de variáveis, sem valores.

## Aviso

Este repositório é **público**. Qualquer pessoa com o link pode ver
o código. Se preferir privado, mude em Settings → General →
Danger Zone → Change repository visibility.
