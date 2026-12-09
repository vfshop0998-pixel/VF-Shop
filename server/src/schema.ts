// Drizzle schema for the VF Shop store.
//
// settings: single row (id = 1) holding the whole store configuration as a
// JSON document (product, prices, media URLs, coupons, shipping options,
// countdown, Mercado Pago credentials, admin PIN, WhatsApp).
// reviews: customer reviews managed in the Admin panel.
// orders: placed orders with Shopee-style status tracking.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  data: text("data").notNull(),
});

export const reviews = sqliteTable("reviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  rating: integer("rating").notNull(),
  title: text("title").notNull().default(""),
  body: text("body").notNull(),
  photoUrl: text("photo_url").notNull().default(""),
  videoUrl: text("video_url").notNull().default(""),
  verified: integer("verified").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const affiliates = sqliteTable("affiliates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  commissionPercent: integer("commission_percent").notNull().default(10),
  clicks: integer("clicks").notNull().default(0),
  active: integer("active").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const importedProducts = sqliteTable("imported_products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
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
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Vitrine (loja completa): cada produto importado de um fornecedor vira
 * uma linha própria aqui, com sua página de vendas individual
 * (#/produto/<slug>). Nunca sobrescreve o produto principal (a escova,
 * que continua nas settings).
 */
export const catalogProducts = sqliteTable("catalog_products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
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
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Personalização de cada produto por afiliado: no painel dele, o afiliado
 * define o preço dele (para lucrar em cima do preço base), o título e a
 * descrição que aparecem na página de venda aberta pelo link dele.
 * Chave: (affiliate_code, product_slug) — "escova" é o produto principal.
 */
export const affiliateProducts = sqliteTable("affiliate_products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  affiliateCode: text("affiliate_code").notNull(),
  productSlug: text("product_slug").notNull(),
  customTitle: text("custom_title").notNull().default(""),
  customDescription: text("custom_description").notNull().default(""),
  customPriceCents: integer("custom_price_cents"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const orders = sqliteTable("orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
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
  shippingCents: integer("shipping_cents").notNull(),
  discountCents: integer("discount_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull(),
  couponCode: text("coupon_code").notNull().default(""),
  shippingName: text("shipping_name").notNull().default(""),
  paymentMethod: text("payment_method").notNull(),
  paymentStatus: text("payment_status").notNull().default("aguardando"),
  affiliateCode: text("affiliate_code").notNull().default(""),
  paymentInfo: text("payment_info").notNull().default(""),
  status: text("status", {
    enum: ["confirmado", "preparacao", "enviado", "entregue"],
  })
    .notNull()
    .default("confirmado"),
  trackingCode: text("tracking_code").notNull().default(""),
  stageTimestamps: text("stage_timestamps").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
