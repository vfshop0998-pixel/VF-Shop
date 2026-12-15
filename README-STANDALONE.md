# VF Shop — versão standalone (fora do Muse)

Esta é a versão da loja adaptada para rodar fora do Muse, no Render
gratuito + Neon gratuito. O código original vivia dentro do Muse e
dependia do pacote interno `@hatch/space-sdk` (que não existe fora do
Muse) e de um banco SQLite (libSQL). Esta versão substitui os dois.

## O que mudou

| Antes (Muse) | Agora (standalone) |
|---|---|
| `@hatch/space-sdk` (build, client, fields, server) | Shims locais: `server/src/sdk.ts`, `client/src/sdk-client.ts`, `client/src/fields.ts` + `scripts/gen-fields.ts` |
| Build pelo SDK (`buildClient`) | `Bun.build` direto em `client/build.mjs` (Tailwind via `bun-plugin-tailwind`) |
| Worker do Muse servindo actions em `./actions` | Servidor Node em `server/src/server.ts`: estáticos de `client/dist/` + `POST /api/actions` (`{action, args}`) + `/blobs/<key>` |
| Banco SQLite (libSQL), schema `sqlite-core`, migrações `drizzle/0001–0005` | Postgres (Neon), schema `pg-core` em `server/src/schema.ts`, SQL idempotente em `server/src/pg-schema.ts` |
| `render.yaml` com `bun run start` (não existia) | `render.yaml` com build instalando o Bun via npm e start `node server/dist/server.js` |
| Sem script `start` | `start: node ./server/dist/server.js`, `build`, `migrate` (`bun run migrate`) |

As migrações SQLite antigas em `drizzle/` foram mantidas como
histórico; o schema Postgres é a fonte de verdade daqui para frente.

## Funcionalidades mantidas (sem mudança de comportamento)

Página de vendas, checkout em 3 etapas, Admin com PIN, vitrine,
afiliados, rastreio, avaliações, Antes e Depois, cupom VFSHOP10,
desconto progressivo por quantidade, pagamento dividido, Mercado Pago
(Pix/boleto/cartão via Checkout Pro) e PayPal — o código de
`server/src/actions.ts` não foi alterado, só o import do SDK.

## Deploy (Render gratuito + Neon gratuito)

1. No Neon, projeto `vf-shop` (já criado, Postgres 18, São Paulo).
   Guarde a connection string **com pooler** no painel do Neon.
2. No Render, crie o Web Service a partir do repositório
   `vfshop0998-pixel/VF-Shop`, branch `standalone-render`. O
   `render.yaml` já define build/start.
3. No painel do Render, configure a variável `DATABASE_URL` com a
   connection string do Neon (nunca no Git nem no chat).
4. No primeiro boot, o servidor cria as tabelas sozinho
   (SQL idempotente). Também dá para rodar `bun run migrate` com a
   `DATABASE_URL` no ambiente.
5. Depois do deploy, entre no Admin (`#/admin`) no site no ar e
   re-salve o Access Token de produção do Mercado Pago (ele fica no
   Admin, não em variável de ambiente) e faça um pedido de teste
   pequeno (Pix, boleto e cartão).

## Cadastro público de afiliado

- Página pública **#/afiliado/cadastro**: o visitante se cadastra com nome, WhatsApp e e-mail (action pública `registerAffiliate`, sem PIN; e-mail/WhatsApp duplicado é rejeitado).
- O cadastro nasce **pendente** (`active = 0`, `approved = 0`): não entra no painel, não tem link de vendas válido e não tem venda creditada.
- O Flavio aprova no Admin (**Admin > Afiliados**, tag "Pendente" + botão **Aprovar**, ou Editar e marcar "ativo"): o afiliado passa a `approved = 1` e recebe o código e o link `#/?ref=CÓDIGO`; o painel `#/afiliado` passa a funcionar. Afiliado aprovado e depois pausado continua aprovado (mostra "pausado", não "pendente").
- Afiliados criados direto pelo Flavio no Admin já nascem aprovados. A coluna `approved` foi adicionada às tabelas `affiliates` (o SQL de boot faz `ADD COLUMN IF NOT EXISTS` + backfill `approved = 1` para os ativos que já existiam).

## Idioma/moeda, slides menores e selos internacionais

- **Nenhum botão de troca de idioma/moeda para o cliente**: o seletor
  do rodapé foi removido de todas as páginas públicas (vendas,
  checkout, vitrine, rastreio, afiliado). O idioma continua automático
  (navegador/fuso) e uma escolha manual salva antes continua valendo.
- **Idioma padrão da loja (Admin > Configurações > Mercado
  Internacional)**: `defaultLocale` (Português / English / Español),
  usado só quando a detecção automática não consegue decidir. Sem
  migração: `loadSettings` completa o padrão `"pt"` em linhas antigas.
- **Slides menores**: o slider Antes e Depois e a galeria do produto
  ficam num quadrado de no máximo 540 px, centralizado (1:1). O
  Antes/Depois usa `object-contain` para o objeto aparecer inteiro
  dos dois lados, sem corte; divisor arrastável e botões das 8
  comparações mantidos; vídeo primeiro e miniaturas abaixo mantidos.
- **Selos brasileiros só no Brasil**: Reclame Aqui, Norton Secured e
  Google Site Seguro só aparecem no mercado Brasil (português/R$). No
  mercado internacional (inglês/espanhol/US$) não aparecem, mesmo
  ligados no Admin — os controles de ligar/desligar continuam lá.

## Diagnóstico do Mercado Pago, popup de cupom e cookies

- **Testar conexão com o Mercado Pago (Admin > Configurações >
  Mercado Pago)**: o botão chama a action `testMercadoPagoConnection`
  (PIN obrigatório), que faz um GET de leitura em `/users/me` com o
  token salvo e devolve só o resultado — o token nunca aparece. O
  resultado distingue: token vazio, token de teste (TEST-), token de
  produção válido, token inválido/expirado (401), conta sem permissão
  (403 / "policy returned UNAUTHORIZED") e erro de rede. Mostra também
  o tipo do que está salvo (Access Token, Public Key, teste ou formato
  desconhecido, por prefixo/tamanho), o tamanho e se tem espaços.
  **Limite conhecido**: o `/users/me` valida o token, mas não testa a
  permissão do Checkout Pro — o resultado "válido" avisa isso, e o
  checkout ainda pode falhar por política da conta. Nenhum código
  resolve um token errado: o pagamento só funciona com um Access Token
  de produção válido salvo no Admin.
- **Popup de boas-vindas (primeira visita à loja)**: card pequeno
  "Cadastre-se e ganhe um cupom de desconto" (nome, e-mail, WhatsApp
  opcional). Ao enviar, o lead é salvo na tabela `coupon_leads`
  (action pública `registerCouponLead`) e o visitante ganha o cupom
  **VFSHOP10** (10% na primeira compra) — o cupom que já existe e é
  protegido; nenhum cupom novo é criado. O card mostra o cupom com
  botão de copiar e de "Aplicar no checkout" (o checkout aplica o
  cupom sozinho ao abrir) e dispara Lead/CompleteRegistration nos
  pixels. Quem já se cadastrou ou fechou o card não vê de novo por
  30 dias (localStorage `vf-welcome-popup`).
- **Banner de cookies (LGPD)**: aparece embaixo até o visitante
  escolher Aceitar ou Recusar. Os pixels (Meta, Google Ads, TikTok)
  só carregam e só disparam eventos depois do aceite — a trava está
  em `initAdPixels` (`client/src/pixels.ts`). Com recusa, nenhum
  pixel carrega. A escolha fica salva (localStorage
  `vf-cookie-consent`) e pode ser mudada no rodapé ("Preferências de
  cookies"), que reabre o banner.

## Voltar e conferência no checkout

- **Botão Voltar em todas as etapas**: na etapa 1, "Voltar à loja";
  nas etapas 2 e 3, "Voltar" para a etapa anterior. O botão fica ao
  lado do botão de continuar e nunca apaga os dados já digitados
  (os campos vivem no estado do componente e só a etapa muda).
- **Conferência antes de avançar**: ao clicar em continuar na etapa
  1 ou 2, abre um resumo para conferir — nome, WhatsApp, e-mail e
  CPF na etapa 1; endereço completo, CEP, cidade/UF e frete na etapa
  2 — com a pergunta "Está tudo correto? Confira seus dados antes de
  prosseguir." e os botões "Sim, está correto — continuar" (avança)
  e "Voltar e corrigir" (fecha o resumo, dados intactos). Na etapa 3,
  antes de confirmar o pedido, o mesmo resumo final traz as 3 etapas
  (identificação, entrega e forma de pagamento, com as 2 partes se o
  pagamento for dividido) e o total, com "Confirmar pedido" e
  "Voltar e corrigir". Preços, cupom, frete e formas de pagamento não
  mudaram. Textos em PT-BR, EN-US e ES-US (658 chaves em cada idioma,
  paridade conferida).

## Bolinha Stories de volta

- A bolinha flutuante de Stories voltou a aparecer na página de
  vendas: círculo com a foto do cliente, nome, estrelas e texto do
  feedback, girando sozinha a cada 5 segundos, arrastável, abrindo em
  tela cheia ao tocar. Ao rolar um pouco para baixo ela some e vira
  só a setinha/aba lateral pequena; ao voltar ao topo reaparece
  sozinha; o X também vira a gavetinha; puxar/tocar a gavetinha traz
  a bolinha de volta.
- **Por que ela tinha sumido**: a bolinha só usava avaliações com
  foto ou vídeo — se nenhuma avaliação tivesse mídia, ela retornava
  nulo e sumia da página. Agora, sem avaliação com mídia, ela usa as
  demais avaliações (mostrando a inicial do nome, como já fazia
  quando não há foto) e só some se o dono desligar no Admin
  ("Mostrar bolinha Stories de feedback na foto do produto"). O
  conteúdo dos depoimentos não mudou.

## Boleto fora do pagamento dividido

- **Pagamento dividido sem boleto**: na opção "Dividir em 2 formas"
  do checkout, as duas partes só oferecem Pix e cartão de crédito
  (Pix + cartão, Pix + Pix ou cartão + cartão). O boleto não aparece
  como escolha em nenhuma das duas partes. O servidor também rejeita
  um pedido dividido que inclua boleto, com a mensagem "O pagamento
  dividido não aceita boleto — divida apenas entre Pix e cartão de
  crédito.", mesmo que chegue por chamada direta à API.
- **Pagamento único sem mudança**: Pix, boleto e cartão continuam
  disponíveis quando o cliente paga de uma só vez — a remoção do
  boleto é só no dividido.

## Pagamentos em modo de produção

- **PayPal em produção por padrão**: o campo `paypalEnv` nasce como
  `"live"` no `DEFAULT_SETTINGS`. Configurações antigas ainda em
  `"sandbox"` (o padrão antigo) migram uma única vez para `"live"` no
  `loadSettings`, com o marcador `paypalEnvMigrated` persistido — se o
  dono depois escolher sandbox de propósito no seletor do Admin, a
  escolha é respeitada. O seletor continua visível no Admin, com o
  aviso de que em produção valem o Client ID e o Secret de produção —
  as credenciais de sandbox não funcionam em produção. Sem chaves
  salvas, o PayPal continua em demonstração, como antes.
- **Mercado Pago só produção**: o código sempre chama a API de
  produção (`api.mercadopago.com`); não existe modo sandbox para o
  Mercado Pago — o que define teste ou produção é o token salvo. Se o
  token salvo for de teste (`TEST-`), o checkout nem tenta cobrar:
  devolve um erro claro de configuração ao cliente, sem expor o
  token. O botão "Testar conexão com o Mercado Pago" já detectava
  isso; agora o Admin também mostra um aviso vermelho bem visível
  abaixo do campo do Access Token quando o token salvo é de teste.
- **Seção "Modo de pagamento" no Admin**: em Configurações, na seção
  Mercado Pago, mostra de uma vez o modo de cada meio — Mercado Pago
  (produção, teste, Public Key no lugar do token, formato
  desconhecido ou não configurado) e PayPal (live ou sandbox, com ou
  sem chaves salvas). O tipo do token vem do servidor (`mpTokenKind`
  na resposta do `adminLogin`); o valor do token nunca vai para a
  tela. Nenhum código transforma credencial de teste em credencial de
  produção: para cobrar de verdade, o dono precisa salvar o Access
  Token de produção do Mercado Pago e o Client ID/Secret de produção
  do PayPal no Admin.

## Pedido pendente x pedido confirmado

- **Nada de "Pedido confirmado!" antes do pagamento**: depois do
  checkout, enquanto o pagamento não foi aprovado, a página mostra um
  cartão amarelo **"Seu pedido está pendente"** com o texto "Finalize
  seu pedido para realizar o pagamento." e a linha "Assim que o
  pagamento for confirmado, seu pedido vai ser aprovado e vai entrar em
  preparação para envio." — junto com o meio de pagamento para concluir
  (QR Code/copia e cola do Pix, link do boleto ou botão de pagar com
  cartão no Mercado Pago) e o código do pedido. A página verde
  **"Pedido confirmado!"** com "Obrigado pela compra" só aparece
  quando o pagamento estiver aprovado.
- **Linha do tempo sem confirmação enquanto pendente**: com o pagamento
  pendente, o primeiro passo aparece como "Pedido registrado —
  aguardando pagamento" (em âmbar) e os demais (Em Preparação, Pedido
  Enviado, Pedido Entregue) ficam cinzas, sem data. O evento Purchase
  dos pixels também só dispara quando o pagamento foi aprovado.
- **Como o pedido nasce**: no `createOrder`, o `status` é "pendente"
  (com `stageTimestamps: {pendente}`) quando o `paymentStatus` não é
  "aprovado"; só nasce "confirmado" quando o pagamento já foi aprovado
  na criação. Pedidos antigos (status "confirmado" + pagamento
  "aguardando") também são tratados como pendentes na página
  (`isAwaitingPayment` em `Tracking.tsx`). O Admin continua podendo
  mudar o status manualmente como antes — ao avançar para preparação,
  envio ou entrega, a página passa a mostrar o acompanhamento normal —
  e o `updateOrderStatus` aceita também "pendente".

## Popup de cupom desligado + entrega estimada automática

- **Popup de cadastro com cupom desligado**: o card "Cadastre-se e
  ganhe um cupom de desconto" não aparece mais para o cliente. No
  Admin, em Configurações (seção Rodapé), há o interruptor "Mostrar
  popup de cadastro com cupom de desconto" (padrão desligado) para o
  dono ligar de novo quando quiser, sem mexer em código. O banner de
  cookies continua igual, e os leads já cadastrados não são apagados
  (a tabela `coupon_leads` não é tocada).
- **Bloco de benefícios de entrega na página de vendas** (no modelo
  do print enviado pelo dono): logo abaixo do preço, um cartão com
  "Frete Grátis para Petrolina (PE) e Região" (ou Rio de Janeiro,
  Juazeiro (BA), conforme a cidade detectada) e "Prazo de entrega de
  3 a 8 dias úteis (Podendo haver variações)", mais "Devolução grátis.
  Até 7 dias a partir do recebimento", "Compra Garantida. Saia
  satisfeito ou devolvemos o dinheiro" e "Mais vendido entre os
  produtos da coleção." A detecção tenta a geolocalização do navegador
  (pede permissão quando for o caso) com geocodificação reversa no
  Nominatim, depois a localização por IP (ipapi.co, só vale se for no
  Brasil); se nada for confiável, mostra "Frete Grátis para todo o
  Brasil e Região". O prazo vem do frete padrão configurado no Admin
  (campo `eta`, padrão "3 a 8 dias úteis"); o valor antigo "5 a 8 dias
  úteis" salvo no banco é migrado para "3 a 8" no `loadSettings`, e
  qualquer outro prazo configurado no Admin é respeitado. O resultado
  fica guardado na sessão para não pedir de novo a cada página.
  Textos em PT-BR, EN-US e ES-US (674 chaves em cada idioma, paridade
  conferida).
- **Ícones de formas de pagamento**: no rodapé e na seção "Parcele
  suas compras nas melhores bandeiras", exatamente as 10 bandeiras do
  print do dono, nesta ordem — boleto, American Express, Visa, Diners
  Club, Mastercard, Discover, Aura, Elo, Hipercard e Pix. A ordem é
  definida uma única vez em `PAYMENT_BRAND_ORDER` (`client/src/lib.tsx`)
  e vale para os dois lugares. No mercado internacional, as formas só
  do Brasil não aparecem e entra o PayPal no lugar.

- **Uploads do Admin são efêmeros no Render gratuito**: as imagens
  subidas pelo Admin ficam em `data/blobs/` no disco do serviço, que
  some a cada deploy/restart. As mídias da loja (produto,
  Antes/Depois, avaliações) não passam por aqui: estão no Git, em
  `client/src/assets/`.
- **Render gratuito dorme** após 15 minutos sem visita; o primeiro
  acesso pode demorar ~1 minuto. O Neon gratuito dorme após ~5
  minutos sem uso e acorda sozinho.
- **Não há migração de dados do Muse**: o banco do Neon começa vazio.
  As configurações padrão da loja (preço R$ 129,90, cupom VFSHOP10,
  etc.) são semeadas automaticamente no primeiro `getStore`, e as
  avaliações podem ser re-semeadas pelas actions de seed do Admin.

## Desenvolvimento local

```sh
bun install
bun run build        # gera fields + cliente + servidor (server/dist/server.js)
DATABASE_URL=postgres://... bun run migrate   # cria as tabelas
DATABASE_URL=postgres://... bun run start     # ou: PORT=3000 bun run start
```

Sem `DATABASE_URL`, o servidor sobe mesmo assim e serve a página,
mas as actions respondem 500 explicando que falta configurar o banco.

## Editor visual estilo Shopify (clicar e editar a página clonada)

- **Fluxo do dono**: Admin > Importar/Vitrine — colou o link e clonou,
  a página de vendas já abre montada em modo de edição; clicando num
  produto da lista (foto, título ou botão **Abrir página editável**)
  abre a mesma página editável. Nada de formulário como caminho
  principal (o formulário continua disponível como caminho secundário).
- **Editar clicando no bloco**: galeria (trocar por upload do celular/PC
  ou link, adicionar, remover, reordenar), selos/categoria, título e
  subtítulo, preço "de"/"por" em R$ e US$, desconto por quantidade,
  frete grátis, variações (nome, acréscimo, foto), descrição e imagem
  de descrição, vídeo principal, blocos de descrição (título, texto,
  imagem/GIF, vídeo — adicionar, remover, reordenar), características,
  antes/depois, avaliações e (no produto publicado) mercado, idioma,
  ativo/inativo e comissão do afiliado. Alternância Português/English
  edita a página em inglês. Botões **Salvar** e **Publicar** com
  confirmação; sair com alterações não salvas pede confirmação.
- **Afiliado**: o mesmo editor no painel dele — na cópia de cada
  produto da vitrine e no produto que ele mesmo clonou (clonar já abre
  a página editável). Ele edita só o que é dele; a edição só aparece no
  link dele `?ref=CÓDIGO`. Campo igual ao do dono volta a herdar dele.
  O afiliado ganhou upload próprio de imagem/vídeo (antes só colava
  link), com os mesmos limites do Admin e persistência no banco.
- **Banco**: colunas novas idempotentes no boot (`pg-schema.ts` +
  `drizzle/0010_editor_visual_shopify.sql`): selos/tiers/frete grátis no
  rascunho e no clone do afiliado; campos visuais completos na cópia do
  afiliado. Republicar continua sem apagar edição manual. Checkout
  valida variação/desconto pela versão do afiliado quando a compra vem
  pelo link dele.

## Loja grande com categorias de nichos (2026-12-15)

A inicial (`#/`) virou loja grande: busca, menu de categorias,
banner da oferta, escova em destaque e fileiras por
categoria. A página de vendas da escova continua igual em `#/escova`
(`#/produto/escova` também cai nela); link de afiliado `#/?ref=CÓDIGO`
continua valendo e credita a venda. Categorias padrão criadas
automaticamente (Utensílios de Cozinha, Eletrônicos, Casa e
Decoração, Pet, Beleza e Cuidados, Ferramentas e Utilidades, Esporte
e Lazer, Infantil), editáveis em Admin > Configurações > Categorias
da loja (nome PT/EN/ES, imagem, ordem, ligar/desligar). Produto
publicado aparece sozinho na categoria dele (`#/categoria/<slug>`,
com ordenação e busca em `#/busca?q=`); produto clonado/manual tem o
nicho sugerido automaticamente pelo título/descrição/categoria de
origem e o dono troca no editor visual. A vitrine interna de
afiliados (`#/vitrine`) continua restrita — o catálogo público é a
action `getPublicCatalog`.

## Ofertas editáveis e oferta do dia (2026-12-15)

Admin > Configurações > **Ofertas**: nome da oferta (PT/EN/ES),
subtítulo do banner, itens da faixinha rolante do topo item a item nos
três idiomas, ligar/desligar a faixinha e a faixa da oferta, e o
cronômetro — fim do dia (23:59 America/Sao_Paulo, reinicia no dia
seguinte), data/hora fixa ou duração em minutos em ciclo. Padrão:
**OFERTA DO DIA** até o fim do dia; configuração antiga sem o campo
`offer` ganha esse padrão na leitura, sem apagar o resto. A mesma
oferta aparece na inicial, em `#/escova`, na página de produto e no
checkout.
