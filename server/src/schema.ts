// Drizzle schema for the VF Shop store (PostgreSQL — Neon).
//
// Versão standalone (fora do Muse): o schema original era SQLite
// (drizzle-orm/sqlite-core, libSQL), que não roda no Neon Postgres.
// Esta versão usa drizzle-orm/pg-core com os MESMOS nomes de tabelas e
// colunas e a MESMA semântica que o código espera:
// - `verified` / `active` continuam INTEGER 0/1 (o código compara com
//   `=== 1` e grava `1`/`0`), não boolean;
// - `created_at` / `updated_at` continuam Date no código
//   (`.toISOString()`), agora como `timestamptz`;
// - `status` de orders continua TEXT (os valores são "confirmado",
//   "preparacao", "enviado", "entregue").
// settings: single row (id = 1) holding the whole store configuration as a
// JSON document (product, prices, media URLs, coupons, shipping options,
// countdown, Mercado Pago credentials, admin PIN, WhatsApp).
// reviews: customer reviews managed in the Admin panel.
// orders: placed orders with Shopee-style status tracking.

import {
  customType,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// O drizzle desta versão não exporta `bytea`: o tipo é definido aqui com
// customType (o driver `pg` devolve bytea como Buffer, sem conversão).
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  data: text("data").notNull(),
});

export const reviews = pgTable("reviews", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  rating: integer("rating").notNull(),
  title: text("title").notNull().default(""),
  body: text("body").notNull(),
  // Tradução EN da avaliação (2026-12-16): separada do original PT,
  // que nunca é alterado. Visitante EN/ES vê a tradução; PT vê o original.
  titleEn: text("title_en").notNull().default(""),
  bodyEn: text("body_en").notNull().default(""),
  // Tradução ES da avaliação (2026-12-22): visitante em espanhol vê
  // esta; EN vê a de cima; PT vê o original. Nome/nota/data intactos.
  titleEs: text("title_es").notNull().default(""),
  bodyEs: text("body_es").notNull().default(""),
  photoUrl: text("photo_url").notNull().default(""),
  videoUrl: text("video_url").notNull().default(""),
  verified: integer("verified").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const affiliates = pgTable("affiliates", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  // Fontes de tráfego que a pessoa disse no cadastro que vai usar para
  // divulgar (JSON com ids: instagram, tiktok, youtube, whatsapp,
  // facebook, kwai, pinterest, telegram, blog_site, google,
  // paid_traffic, groups, referral, other), o @ ou link principal dela
  // e o texto livre quando marca "other". Só o Admin vê.
  trafficSources: text("traffic_sources").notNull().default(""),
  trafficProfile: text("traffic_profile").notNull().default(""),
  trafficOther: text("traffic_other").notNull().default(""),
  commissionPercent: integer("commission_percent").notNull().default(30),
  clicks: integer("clicks").notNull().default(0),
  active: integer("active").notNull().default(1),
  // Cadastro público de afiliado: quem se cadastra sozinho em
  // #/afiliado/cadastro nasce com approved = 0 (pendente). Só o Flavio
  // aprova no Admin (upsertAffiliate com active = true vira approved = 1).
  // Afiliado pendente não entra no painel nem tem venda creditada.
  // Afiliados criados direto pelo Admin já nascem aprovados (approved = 1).
  approved: integer("approved").notNull().default(0),
  // Pixels próprios do afiliado (Meta, Google Ads, TikTok): ele cola os
  // IDs no painel dele e eles só carregam nas páginas de venda abertas
  // pelo link dele (?ref=CÓDIGO), junto com os pixels da loja. Vazios
  // por padrão: sem ID, nada é carregado.
  metaPixelId: text("meta_pixel_id").notNull().default(""),
  googleAdsId: text("google_ads_id").notNull().default(""),
  tiktokPixelId: text("tiktok_pixel_id").notNull().default(""),
  // Logomarca própria do afiliado: só aparece nas páginas do link dele.
  customLogoUrl: text("custom_logo_url").notNull().default(""),
  customStoreName: text("custom_store_name").notNull().default(""),
  // Oferta/ledzinho e botões próprios do afiliado (JSON; "" = herda a
  // oficial). Só valem no link dele (?ref=CÓDIGO).
  customOffer: text("custom_offer").notNull().default(""),
  customButtons: text("custom_buttons").notNull().default(""),
  // Recebimento das comissões (só o próprio afiliado vê/edita; Admin
  // vê o necessário para pagar). Nunca vai para página pública.
  payoutPixType: text("payout_pix_type").notNull().default(""),
  payoutPixKey: text("payout_pix_key").notNull().default(""),
  payoutPixHolder: text("payout_pix_holder").notNull().default(""),
  payoutBankName: text("payout_bank_name").notNull().default(""),
  payoutBankAgency: text("payout_bank_agency").notNull().default(""),
  payoutBankAccount: text("payout_bank_account").notNull().default(""),
  payoutBankType: text("payout_bank_type").notNull().default(""),
  payoutBankHolder: text("payout_bank_holder").notNull().default(""),
  payoutBankDocument: text("payout_bank_document").notNull().default(""),
  // Clientes do afiliado (remarketing/venda assistida): 1 = pode ver
  // contato de cliente que consentiu; dono desliga por afiliado.
  customerAccess: integer("customer_access").notNull().default(1),
  // Senha do painel privado (hash scrypt com sal; "" = ainda nao ativou).
  // O codigo publico de venda (?ref=) NUNCA abre o painel sozinho.
  accessPasswordHash: text("access_password_hash").notNull().default(""),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const affiliateAccessTokens = pgTable("affiliate_access_tokens", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  affiliateCode: text("affiliate_code").notNull(),
  expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { mode: "date", withTimezone: true }),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const affiliateSessions = pgTable("affiliate_sessions", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  affiliateCode: text("affiliate_code").notNull(),
  expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const importedProducts = pgTable("imported_products", {
  id: serial("id").primaryKey(),
  supplier: text("supplier").notNull().default(""),
  sourceUrl: text("source_url").notNull(),
  title: text("title").notNull().default(""),
  priceCents: integer("price_cents").notNull().default(0),
  compareAtCents: integer("compare_at_cents").notNull().default(0),
  description: text("description").notNull().default(""),
  photos: text("photos").notNull().default("[]"),
  rating: text("rating").notNull().default(""),
  reviewsCount: integer("reviews_count").notNull().default(0),
  status: text("status").notNull().default("importado"),
  note: text("note").notNull().default(""),
  // Importação automática completa (2026-12-09): características do
  // produto (tabela de atributos), avaliações individuais do fornecedor
  // (nome, nota, texto, foto/vídeo, data), imagem de descrição e par
  // Antes/Depois — tudo em JSON/texto, vazio quando o fornecedor não
  // disponibiliza (nunca inventado).
  specs: text("specs").notNull().default("[]"),
  descriptionImage: text("description_image").notNull().default(""),
  beforeAfter: text("before_after").notNull().default(""),
  importedReviews: text("imported_reviews").notNull().default("[]"),
  // Clone de página de vendas de qualquer link (2026-12-13): subtítulo,
  // categoria, vídeo do produto, variações e descrição em blocos
  // (texto + imagens da descrição) lidos da página de origem. A página
  // clonada sai no design da VF Shop; vazio = a página não expôs.
  subtitle: text("subtitle").notNull().default(""),
  category: text("category").notNull().default(""),
  videoUrl: text("video_url").notNull().default(""),
  variations: text("variations").notNull().default("[]"),
  descriptionBlocks: text("description_blocks").notNull().default("[]"),
  // Editor visual estilo Shopify (2026-12-15): selos, desconto por
  // quantidade e frete grátis também no rascunho, para a página clonada
  // já sair montada e editável clicando antes de publicar.
  badges: text("badges").notNull().default("[]"),
  quantityTiers: text("quantity_tiers").notNull().default("[]"),
  freeShipping: integer("free_shipping").notNull().default(0),
  // Página de vendas em inglês (2026-12-14): o produto importado/clonado
  // nasce também com o conteúdo em inglês para vender na gringa —
  // título, subtítulo, descrição, características, variações e blocos
  // traduzidos na importação (ou pré-preenchidos com o original quando a
  // tradução automática não responde) e editáveis no Admin. O preço em
  // dólar é próprio do produto (centavos de US$); 0 = converter do R$
  // pela taxa do Admin (usdRate).
  titleEn: text("title_en").notNull().default(""),
  subtitleEn: text("subtitle_en").notNull().default(""),
  descriptionEn: text("description_en").notNull().default(""),
  specsEn: text("specs_en").notNull().default("[]"),
  variationsEn: text("variations_en").notNull().default("[]"),
  descriptionBlocksEn: text("description_blocks_en").notNull().default("[]"),
  priceUsdCents: integer("price_usd_cents").notNull().default(0),
  compareAtUsdCents: integer("compare_at_usd_cents").notNull().default(0),
  // Mercado onde o produto vende: "br" (Brasil, R$, Mercado Pago),
  // "intl" (fora do Brasil, US$, PayPal) ou "both" (os dois mercados).
  // Idioma da página de vendas do produto importado: "auto" (idioma do
  // visitante), "en" ou "es". Definidos na importação (Admin > Importar).
  market: text("market").notNull().default("br"),
  language: text("language").notNull().default("auto"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Vitrine (loja completa): cada produto importado de um fornecedor vira
 * uma linha própria aqui, com sua página de vendas individual
 * (#/produto/<slug>). Nunca sobrescreve o produto principal (a escova,
 * que continua nas settings).
 */
export const affiliateWithdrawals = pgTable("affiliate_withdrawals", {
  id: serial("id").primaryKey(),
  affiliateCode: text("affiliate_code").notNull(),
  amountCents: integer("amount_cents").notNull(),
  method: text("method").notNull().default("pix"),
  // Destino no momento do pedido (para o dono pagar mesmo se o
  // afiliado trocar a chave depois).
  destination: text("destination").notNull().default(""),
  status: text("status").notNull().default("pendente"),
  reason: text("reason").notNull().default(""),
  allocatedCents: integer("allocated_cents").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const affiliateImports = pgTable("affiliate_imports", {
  id: serial("id").primaryKey(),
  // Dono da importação: só este afiliado vende este produto, só pelo
  // link dele (?ref=CÓDIGO). Nunca entra na vitrine do Flavio nem no
  // Admin como produto dele.
  affiliateCode: text("affiliate_code").notNull(),
  slug: text("slug").notNull(),
  supplier: text("supplier").notNull().default(""),
  sourceUrl: text("source_url").notNull(),
  title: text("title").notNull().default(""),
  priceCents: integer("price_cents").notNull().default(0),
  compareAtCents: integer("compare_at_cents").notNull().default(0),
  description: text("description").notNull().default(""),
  photos: text("photos").notNull().default("[]"),
  rating: text("rating").notNull().default(""),
  reviewsCount: integer("reviews_count").notNull().default(0),
  note: text("note").notNull().default(""),
  specs: text("specs").notNull().default("[]"),
  // Mídia da página dele (o afiliado preenche/edita no painel dele):
  // imagem de descrição e Antes/Depois. O fornecedor não expõe isso,
  // então nasce vazio.
  descriptionImage: text("description_image").notNull().default(""),
  beforeAfter: text("before_after").notNull().default(""),
  importedReviews: text("imported_reviews").notNull().default("[]"),
  // Clone de página de vendas (ver imported_products): os mesmos campos.
  subtitle: text("subtitle").notNull().default(""),
  category: text("category").notNull().default(""),
  videoUrl: text("video_url").notNull().default(""),
  variations: text("variations").notNull().default("[]"),
  descriptionBlocks: text("description_blocks").notNull().default("[]"),
  // Editor visual estilo Shopify (2026-12-15): selos, desconto por
  // quantidade e frete grátis do produto clonado pelo afiliado.
  badges: text("badges").notNull().default("[]"),
  quantityTiers: text("quantity_tiers").notNull().default("[]"),
  freeShipping: integer("free_shipping").notNull().default(0),
  // Página de vendas em inglês (2026-12-14): o produto importado/clonado
  // nasce também com o conteúdo em inglês para vender na gringa —
  // título, subtítulo, descrição, características, variações e blocos
  // traduzidos na importação (ou pré-preenchidos com o original quando a
  // tradução automática não responde) e editáveis no Admin. O preço em
  // dólar é próprio do produto (centavos de US$); 0 = converter do R$
  // pela taxa do Admin (usdRate).
  titleEn: text("title_en").notNull().default(""),
  subtitleEn: text("subtitle_en").notNull().default(""),
  descriptionEn: text("description_en").notNull().default(""),
  specsEn: text("specs_en").notNull().default("[]"),
  variationsEn: text("variations_en").notNull().default("[]"),
  descriptionBlocksEn: text("description_blocks_en").notNull().default("[]"),
  priceUsdCents: integer("price_usd_cents").notNull().default(0),
  compareAtUsdCents: integer("compare_at_usd_cents").notNull().default(0),
  market: text("market").notNull().default("br"),
  language: text("language").notNull().default("auto"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const catalogProducts = pgTable("catalog_products", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  supplier: text("supplier").notNull().default(""),
  sourceUrl: text("source_url").notNull().default(""),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  priceCents: integer("price_cents").notNull().default(0),
  compareAtCents: integer("compare_at_cents").notNull().default(0),
  costCents: integer("cost_cents").notNull().default(0),
  description: text("description").notNull().default(""),
  photos: text("photos").notNull().default("[]"),
  rating: text("rating").notNull().default(""),
  reviewsCount: integer("reviews_count").notNull().default(0),
  active: integer("active").notNull().default(1),
  // Campos da importação completa (ver imported_products): características,
  // imagem de descrição, Antes/Depois e avaliações do fornecedor.
  specs: text("specs").notNull().default("[]"),
  descriptionImage: text("description_image").notNull().default(""),
  beforeAfter: text("before_after").notNull().default(""),
  importedReviews: text("imported_reviews").notNull().default("[]"),
  // Mercado onde o produto vende: "br" (Brasil), "intl" (fora do Brasil)
  // ou "both" (os dois). A escova (produto principal, nas settings) é
  // sempre "both". Idioma da página de vendas: "auto" (idioma do
  // visitante), "en" ou "es" — escolhido na importação.
  market: text("market").notNull().default("br"),
  language: text("language").notNull().default("auto"),
  // Ordem de exibição na vitrine, controlada no Admin (botões subir/
  // descer). Menor aparece primeiro; empate desempata pelo id mais
  // recente, que era a ordem antiga (mais novos primeiro).
  sortOrder: integer("sort_order").notNull().default(0),
  // Edição manual completa (2026-12-09): selos/badges e categoria
  // exibidos na página de vendas; variações (cor, voltagem, modelo,
  // kit) com preço e foto próprios; desconto progressivo por quantidade
  // próprio do produto; frete grátis próprio; vídeo de demonstração;
  // descrição em blocos (texto, tópicos, imagens e GIFs intercalados).
  badges: text("badges").notNull().default("[]"),
  category: text("category").notNull().default(""),
  variations: text("variations").notNull().default("[]"),
  quantityTiers: text("quantity_tiers").notNull().default("[]"),
  freeShipping: integer("free_shipping").notNull().default(0),
  videoUrl: text("video_url").notNull().default(""),
  descriptionBlocks: text("description_blocks").notNull().default("[]"),
  // Comissão do afiliado NESTE produto, definida pelo dono no Admin:
  // "percent" = % do total da venda (padrão, usa a % do afiliado quando
  // 0) ou "fixed" = valor fixo em centavos por venda.
  commissionType: text("commission_type").notNull().default("percent"),
  commissionValue: integer("commission_value").notNull().default(0),
  // Página de vendas em inglês (2026-12-14): o produto importado/clonado
  // nasce também com o conteúdo em inglês para vender na gringa —
  // título, subtítulo, descrição, características, variações e blocos
  // traduzidos na importação (ou pré-preenchidos com o original quando a
  // tradução automática não responde) e editáveis no Admin. O preço em
  // dólar é próprio do produto (centavos de US$); 0 = converter do R$
  // pela taxa do Admin (usdRate).
  titleEn: text("title_en").notNull().default(""),
  subtitleEn: text("subtitle_en").notNull().default(""),
  descriptionEn: text("description_en").notNull().default(""),
  specsEn: text("specs_en").notNull().default("[]"),
  variationsEn: text("variations_en").notNull().default("[]"),
  descriptionBlocksEn: text("description_blocks_en").notNull().default("[]"),
  priceUsdCents: integer("price_usd_cents").notNull().default(0),
  compareAtUsdCents: integer("compare_at_usd_cents").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Mídia enviada pelo Admin (uploads de fotos, GIFs e vídeos): guardada
 * NO BANCO PostgreSQL (coluna bytea), não no disco do Render — por
 * isso sobrevive a deploys e restarts do plano gratuito. O disco
 * (data/blobs/) continua como reserva para arquivos antigos.
 */
export const media = pgTable("media", {
  key: text("key").primaryKey(),
  mime: text("mime").notNull().default("application/octet-stream"),
  data: bytea("data").notNull(),
  size: integer("size").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Personalização de cada produto por afiliado: no painel dele, o afiliado
 * define o preço dele (para lucrar em cima do preço base), o título e a
 * descrição que aparecem na página de venda aberta pelo link dele.
 * Chave: (affiliate_code, product_slug) — "escova" é o produto principal.
 */
export const affiliateProducts = pgTable("affiliate_products", {
  id: serial("id").primaryKey(),
  affiliateCode: text("affiliate_code").notNull(),
  productSlug: text("product_slug").notNull(),
  customTitle: text("custom_title").notNull().default(""),
  customDescription: text("custom_description").notNull().default(""),
  customPriceCents: integer("custom_price_cents"),
  // Personalização do afiliado (só a cópia dele, nunca o produto do
  // dono): fotos dele, imagem de descrição dele e Antes/Depois dele.
  customPhotos: text("custom_photos").notNull().default("[]"),
  customDescriptionImage: text("custom_description_image")
    .notNull()
    .default(""),
  customBeforeAfter: text("custom_before_after").notNull().default(""),
  // Título/descrição do afiliado em inglês (página dele para a gringa);
  // vazio = usa o conteúdo em inglês do produto do dono.
  customTitleEn: text("custom_title_en").notNull().default(""),
  customDescriptionEn: text("custom_description_en").notNull().default(""),
  // Editor visual estilo Shopify (2026-12-15): a cópia do afiliado tem
  // os mesmos campos editáveis clicando que a página do dono. JSON
  // vazio / texto vazio / null = usa o valor do produto do dono; só
  // aparece no link dele (?ref=CÓDIGO).
  customSubtitle: text("custom_subtitle").notNull().default(""),
  customSubtitleEn: text("custom_subtitle_en").notNull().default(""),
  customCompareAtCents: integer("custom_compare_at_cents"),
  customPriceUsdCents: integer("custom_price_usd_cents"),
  customCompareAtUsdCents: integer("custom_compare_at_usd_cents"),
  customVideoUrl: text("custom_video_url").notNull().default(""),
  customBadges: text("custom_badges").notNull().default("[]"),
  customCategory: text("custom_category").notNull().default(""),
  customSpecs: text("custom_specs").notNull().default("[]"),
  customSpecsEn: text("custom_specs_en").notNull().default("[]"),
  customVariations: text("custom_variations").notNull().default("[]"),
  customVariationsEn: text("custom_variations_en").notNull().default("[]"),
  customDescriptionBlocks: text("custom_description_blocks")
    .notNull()
    .default("[]"),
  customDescriptionBlocksEn: text("custom_description_blocks_en")
    .notNull()
    .default("[]"),
  customImportedReviews: text("custom_imported_reviews")
    .notNull()
    .default("[]"),
  customQuantityTiers: text("custom_quantity_tiers").notNull().default("[]"),
  // "" = frete do dono; "1" = frete grátis na cópia dele; "0" = sem.
  customFreeShipping: text("custom_free_shipping").notNull().default(""),
  // Campos que o afiliado apagou de propósito na cópia dele (JSON de
  // nomes): lista vazia neles NÃO volta a herdar do dono.
  customCleared: text("custom_cleared").notNull().default("[]"),
  // Pausar vendas deste produto no link dele (painel estilo Kaiross):
  // pausado, o link dele volta ao preço/página do dono e não gera
  // comissão para ele neste produto até reativar.
  paused: integer("paused").notNull().default(0),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Leads do popup de boas-vindas ("Cadastre-se e ganhe um cupom"): o
// visitante deixa nome/e-mail/WhatsApp e ganha o cupom VFSHOP10. O
// e-mail é a chave do cadastro — se ele já existe, o cadastro é
// atualizado em vez de duplicado. Não há painel de leads no Admin por
// enquanto; a tabela existe para o dono exportar/consultar os leads.
export const couponLeads = pgTable("coupon_leads", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  whatsapp: text("whatsapp").notNull().default(""),
  // Lead veio pelo link de um afiliado (?ref=) e consentiu contato
  // comercial da loja/afiliado. Sem consentimento, contato mascarado.
  affiliateCode: text("affiliate_code").notNull().default(""),
  contactConsent: integer("contact_consent").notNull().default(0),
  // Idioma/mercado do cadastro: remarketing sai no idioma do cliente.
  locale: text("locale").notNull().default("pt"),
  market: text("market").notNull().default("br"),
  currency: text("currency").notNull().default("BRL"),
  // Sessão de pré-cadastro/cupom antes do checkout (2026-12-24):
  // cupom entregue e origem da visita, para o dono ver no Dashboard
  // quem se cadastrou e de onde veio, antes de qualquer pedido.
  couponCode: text("coupon_code").notNull().default("VF15"),
  utmSource: text("utm_source").notNull().default(""),
  utmMedium: text("utm_medium").notNull().default(""),
  utmCampaign: text("utm_campaign").notNull().default(""),
  utmContent: text("utm_content").notNull().default(""),
  utmTerm: text("utm_term").notNull().default(""),
  referrer: text("referrer").notNull().default(""),
  landingPage: text("landing_page").notNull().default(""),
  clickId: text("click_id").notNull().default(""),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Remarketing por e-mail: registro de cada envio (dedupe_key única =
// nunca duplica o mesmo fluxo para o mesmo pedido/lead) e lista de
// descadastro (quem saiu nunca mais recebe oferta; e-mail transacional
// de pedido continua separado).
export const emailRemarketingLog = pgTable("email_remarketing_log", {
  id: serial("id").primaryKey(),
  dedupeKey: text("dedupe_key").notNull().unique(),
  flow: text("flow").notNull(),
  email: text("email").notNull(),
  locale: text("locale").notNull().default("pt"),
  status: text("status").notNull().default("sent"),
  error: text("error").notNull().default(""),
  tokenHash: text("token_hash").notNull().default(""),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});
export const emailUnsubscribes = pgTable("email_unsubscribes", {
  email: text("email").primaryKey(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  code: text("code").notNull(),
  customerName: text("customer_name").notNull(),
  email: text("email").notNull(),
  cpf: text("cpf").notNull(),
  phone: text("phone").notNull(),
  cep: text("cep").notNull(),
  street: text("street").notNull(),
  number: text("number").notNull(),
  complement: text("complement").notNull().default(""),
  neighborhood: text("neighborhood").notNull(),
  city: text("city").notNull(),
  uf: text("uf").notNull(),
  productTitle: text("product_title").notNull(),
  productImage: text("product_image").notNull().default(""),
  // Qual produto foi vendido ("escova" = produto principal, ou o slug do
  // produto da vitrine) e o raio-x financeiro da venda: preço base da
  // loja, ganho do afiliado, taxa descontada e lucro do dono.
  productSlug: text("product_slug").notNull().default("escova"),
  baseUnitPriceCents: integer("base_unit_price_cents").notNull().default(0),
  affiliateGainCents: integer("affiliate_gain_cents").notNull().default(0),
  feeCents: integer("fee_cents").notNull().default(0),
  ownerProfitCents: integer("owner_profit_cents").notNull().default(0),
  quantity: integer("quantity").notNull(),
  unitPriceCents: integer("unit_price_cents").notNull(),
  subtotalCents: integer("subtotal_cents").notNull(),
  // Order bump (produto extra do checkout): valor somado ao total e
  // título exibido no resumo/pedido. 0 / "" = sem order bump.
  orderBumpCents: integer("order_bump_cents").notNull().default(0),
  orderBumpTitle: text("order_bump_title").notNull().default(""),
  shippingCents: integer("shipping_cents").notNull(),
  discountCents: integer("discount_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull(),
  couponCode: text("coupon_code").notNull().default(""),
  shippingName: text("shipping_name").notNull().default(""),
  paymentMethod: text("payment_method").notNull(),
  paymentStatus: text("payment_status").notNull().default("aguardando"),
  affiliateCode: text("affiliate_code").notNull().default(""),
  // Cliente consentiu contato da loja/afiliado sobre pedido/oferta.
  contactConsent: integer("contact_consent").notNull().default(0),
  // Comissão do afiliado já paga pelo dono (0 = a receber, 1 = paga):
  // o dono marca no Admin, em Afiliados → vendas do afiliado, e o
  // afiliado acompanha no painel dele (a receber × já paga).
  commissionPaid: integer("commission_paid").notNull().default(0),
  // Variação escolhida pelo cliente (ex.: "Cor: Branco"), quando o
  // produto tem variações. O preço dela já entra no unitPriceCents.
  variation: text("variation").notNull().default(""),
  // Mercado/idioma/moeda da compra: a página do pedido e o e-mail
  // mostram os valores na moeda que o cliente viu (BRL no Brasil,
  // USD/EUR fora), sem depender do aparelho de quem abre o rastreio.
  market: text("market").notNull().default("br"),
  locale: text("locale").notNull().default("pt"),
  currency: text("currency").notNull().default("BRL"),
  paymentInfo: text("payment_info").notNull().default(""),
  // Origem do pedido (Dashboard): UTMs/referrer/clique capturados na
  // visita e enviados no checkout. Vazio = sem origem registrada
  // (pedidos antigos ou acesso direto) — nunca inventado.
  utmSource: text("utm_source").notNull().default(""),
  utmMedium: text("utm_medium").notNull().default(""),
  utmCampaign: text("utm_campaign").notNull().default(""),
  utmContent: text("utm_content").notNull().default(""),
  utmTerm: text("utm_term").notNull().default(""),
  referrer: text("referrer").notNull().default(""),
  landingPage: text("landing_page").notNull().default(""),
  clickId: text("click_id").notNull().default(""),
  status: text("status").notNull().default("confirmado"),
  trackingCode: text("tracking_code").notNull().default(""),
  stageTimestamps: text("stage_timestamps").notNull().default("{}"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Notificações push de vendas: chaves VAPID (privada só no servidor) e
// inscrições dos aparelhos do dono ativadas no Admin.
export const pushConfig = pgTable("push_config", {
  id: integer("id").primaryKey(),
  publicKey: text("public_key").notNull(),
  privateJwk: text("private_jwk").notNull(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  userAgent: text("user_agent").notNull().default(""),
  // Dono da inscrição: "" = Admin (Flavio, recebe todas as vendas);
  // código do afiliado = só as vendas creditadas a ele.
  affiliateCode: text("affiliate_code").notNull().default(""),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Cliques em página de produto (2026-12-15): contagem simples e
// privada para o painel de métricas do Admin — só slug, título e
// contador. Nenhum dado do visitante é guardado.
export const productClicks = pgTable("product_clicks", {
  slug: text("slug").primaryKey(),
  title: text("title").notNull().default(""),
  clicks: integer("clicks").notNull().default(0),
  lastClickAt: timestamp("last_click_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Registro de acesso do afiliado a dados de cliente (LGPD): quem viu,
// qual pedido/lead (sem telefone no registro) e o que fez.
export const affiliateCustomerAccessLog = pgTable("affiliate_customer_access_log", {
  id: serial("id").primaryKey(),
  affiliateCode: text("affiliate_code").notNull(),
  customerRef: text("customer_ref").notNull().default(""),
  action: text("action").notNull().default("view"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

// Mensagens do chat de suporte internacional (2026-12-22): fora do
// Brasil o cliente fala com o robozinho da loja e, quando ele não
// resolve, deixa nome/e-mail/mensagem registrados aqui para o dono
// responder depois por e-mail (Admin > WhatsApp / Atendimento).
// Não é atendimento humano ao vivo.
export const supportMessages = pgTable("support_messages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  orderCode: text("order_code").notNull().default(""),
  message: text("message").notNull(),
  locale: text("locale").notNull().default("en"),
  market: text("market").notNull().default("intl"),
  currency: text("currency").notNull().default("USD"),
  pageUrl: text("page_url").notNull().default(""),
  status: text("status").notNull().default("nova"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Link de checkout assistido: token aleatório guardado só como hash,
// expira em 72h e não carrega dado pessoal na URL. O cliente conclui
// e paga ele mesmo no checkout oficial.
export const assistedCheckoutLinks = pgTable("assisted_checkout_links", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  affiliateCode: text("affiliate_code").notNull(),
  orderCode: text("order_code").notNull().default(""),
  productSlug: text("product_slug").notNull().default("escova"),
  quantity: integer("quantity").notNull().default(1),
  couponCode: text("coupon_code").notNull().default(""),
  expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

// Sessões/visitas da loja (Dashboard): uma linha por sessão do
// navegador, só origem e página de entrada — sem dado pessoal, sem
// IP, sem fingerprint. Começa a contar da publicação desta versão.
export const storeVisits = pgTable("store_visits", {
  id: serial("id").primaryKey(),
  utmSource: text("utm_source").notNull().default(""),
  utmMedium: text("utm_medium").notNull().default(""),
  utmCampaign: text("utm_campaign").notNull().default(""),
  referrer: text("referrer").notNull().default(""),
  landingPage: text("landing_page").notNull().default(""),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

// Eventos do funil/Pixel contados na própria loja para o Admin
// (PageView, ViewContent, AddToCart, InitiateCheckout, Purchase, Lead).
// Sem dado pessoal: só evento, produto e valor.
export const funnelEvents = pgTable("funnel_events", {
  id: serial("id").primaryKey(),
  event: text("event").notNull(),
  contentId: text("content_id").notNull().default(""),
  contentName: text("content_name").notNull().default(""),
  valueCents: integer("value_cents").notNull().default(0),
  currency: text("currency").notNull().default("BRL"),
  sourceType: text("source_type").notNull().default(""),
  utmSource: text("utm_source").notNull().default(""),
  utmMedium: text("utm_medium").notNull().default(""),
  utmCampaign: text("utm_campaign").notNull().default(""),
  utmContent: text("utm_content").notNull().default(""),
  hasClickId: integer("has_click_id").notNull().default(0),
  referrerHost: text("referrer_host").notNull().default(""),
  landingPage: text("landing_page").notNull().default(""),
  // Purchase do servidor: pedido que gerou o evento (dedupe idempotente
  // por pedido), afiliado/ref e cupom da venda paga. Vazio nos demais
  // eventos do navegador.
  orderCode: text("order_code").notNull().default(""),
  affiliateCode: text("affiliate_code").notNull().default(""),
  couponCode: text("coupon_code").notNull().default(""),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});
