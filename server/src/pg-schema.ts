// Schema Postgres completo da VF Shop, em SQL idempotente.
//
// Fonte única de verdade para criar as tabelas: é usado tanto pelo
// script `bun run migrate` quanto pelo servidor na inicialização
// (ensureSchema), então o Neon fica pronto mesmo sem rodar migração
// manual. Corresponde ao estado final das migrações SQLite antigas
// (drizzle/0001–0005, mantidas como histórico) convertido para Postgres:
// - `serial` no lugar de `INTEGER PRIMARY KEY AUTOINCREMENT`;
// - `timestamptz` no lugar de `created_at INTEGER` (milissegundos);
// - `text`/`integer` com os mesmos nomes e defaults.
// Pode rodar quantas vezes quiser: tudo é `IF NOT EXISTS` /
// `ADD COLUMN IF NOT EXISTS`.

export const PG_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS settings (
  id integer PRIMARY KEY,
  data text NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  id serial PRIMARY KEY,
  name text NOT NULL,
  rating integer NOT NULL,
  title text NOT NULL DEFAULT '',
  body text NOT NULL,
  photo_url text NOT NULL DEFAULT '',
  video_url text NOT NULL DEFAULT '',
  verified integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id serial PRIMARY KEY,
  code text NOT NULL,
  customer_name text NOT NULL,
  email text NOT NULL,
  cpf text NOT NULL,
  phone text NOT NULL,
  cep text NOT NULL,
  street text NOT NULL,
  "number" text NOT NULL,
  complement text NOT NULL DEFAULT '',
  neighborhood text NOT NULL,
  city text NOT NULL,
  uf text NOT NULL,
  product_title text NOT NULL,
  product_image text NOT NULL DEFAULT '',
  product_slug text NOT NULL DEFAULT 'escova',
  base_unit_price_cents integer NOT NULL DEFAULT 0,
  affiliate_gain_cents integer NOT NULL DEFAULT 0,
  fee_cents integer NOT NULL DEFAULT 0,
  owner_profit_cents integer NOT NULL DEFAULT 0,
  quantity integer NOT NULL,
  unit_price_cents integer NOT NULL,
  subtotal_cents integer NOT NULL,
  order_bump_cents integer NOT NULL DEFAULT 0,
  order_bump_title text NOT NULL DEFAULT '',
  shipping_cents integer NOT NULL,
  discount_cents integer NOT NULL DEFAULT 0,
  total_cents integer NOT NULL,
  coupon_code text NOT NULL DEFAULT '',
  shipping_name text NOT NULL DEFAULT '',
  payment_method text NOT NULL,
  payment_status text NOT NULL DEFAULT 'aguardando',
  affiliate_code text NOT NULL DEFAULT '',
  payment_info text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'confirmado',
  tracking_code text NOT NULL DEFAULT '',
  stage_timestamps text NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Order bump do checkout (valor + título do produto extra).
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS title_en text NOT NULL DEFAULT '';
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS body_en text NOT NULL DEFAULT '';
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS title_es text NOT NULL DEFAULT '';
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS body_es text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_bump_cents integer NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_bump_title text NOT NULL DEFAULT '';
-- Mercado/idioma/moeda da compra (valores do pedido na moeda do cliente).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS market text NOT NULL DEFAULT 'br';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'pt';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'BRL';

CREATE TABLE IF NOT EXISTS affiliates (
  id serial PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  email text NOT NULL DEFAULT '',
  whatsapp text NOT NULL DEFAULT '',
  commission_percent integer NOT NULL DEFAULT 30,
  clicks integer NOT NULL DEFAULT 0,
  active integer NOT NULL DEFAULT 1,
  approved integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS affiliates_code_unique ON affiliates (code);
-- Cadastro público de afiliado (#/afiliado/cadastro): quem se cadastra
-- sozinho nasce pendente (approved = 0, active = 0). Afiliados que já
-- existiam foram criados pelo Flavio no Admin, então já são aprovados.
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS approved integer NOT NULL DEFAULT 0;
UPDATE affiliates SET approved = 1 WHERE active = 1 AND approved = 0;
-- Pixels próprios do afiliado (2026-12-09): Meta, Google Ads e TikTok
-- que ele cola no painel dele; só carregam nas vendas pelo link dele.
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS meta_pixel_id text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS google_ads_id text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS tiktok_pixel_id text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS custom_logo_url text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS custom_store_name text NOT NULL DEFAULT '';
-- Fontes de tráfego informadas no cadastro de afiliado (2026-12-31):
-- onde a pessoa vai divulgar, o @ ou link principal e texto de "outra".
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS traffic_sources text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS traffic_profile text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS traffic_other text NOT NULL DEFAULT '';
-- Comissão do afiliado já paga pelo dono (0 = a receber, 1 = paga).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission_paid integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS imported_products (
  id serial PRIMARY KEY,
  supplier text NOT NULL DEFAULT '',
  source_url text NOT NULL,
  title text NOT NULL DEFAULT '',
  price_cents integer NOT NULL DEFAULT 0,
  compare_at_cents integer NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  photos text NOT NULL DEFAULT '[]',
  rating text NOT NULL DEFAULT '',
  reviews_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'importado',
  note text NOT NULL DEFAULT '',
  market text NOT NULL DEFAULT 'br',
  language text NOT NULL DEFAULT 'auto',
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Mercado e idioma da página (Admin > Importar): bancos já criados antes
-- desta versão ganham as colunas com o valor padrão (Brasil / automático).
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS market text NOT NULL DEFAULT 'br';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'auto';
-- Importação completa (2026-12-09): características, imagem de descrição,
-- Antes/Depois e avaliações individuais do fornecedor (JSON).
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS specs text NOT NULL DEFAULT '[]';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS description_image text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS before_after text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS imported_reviews text NOT NULL DEFAULT '[]';
-- Clone de página de vendas de qualquer link (2026-12-13): subtítulo,
-- categoria, vídeo, variações e descrição em blocos da página de origem.
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS subtitle text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS variations text NOT NULL DEFAULT '[]';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS description_blocks text NOT NULL DEFAULT '[]';
-- Página de vendas em inglês do produto importado/clonado (2026-12-14):
-- conteúdo em inglês gerado na importação e editável no Admin, mais o
-- preço próprio em dólar (0 = converter do R$ pela taxa do Admin).
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS title_en text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS subtitle_en text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS description_en text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS specs_en text NOT NULL DEFAULT '[]';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS variations_en text NOT NULL DEFAULT '[]';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS description_blocks_en text NOT NULL DEFAULT '[]';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS price_usd_cents integer NOT NULL DEFAULT 0;
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS compare_at_usd_cents integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS catalog_products (
  id serial PRIMARY KEY,
  slug text NOT NULL,
  supplier text NOT NULL DEFAULT '',
  source_url text NOT NULL DEFAULT '',
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  price_cents integer NOT NULL DEFAULT 0,
  compare_at_cents integer NOT NULL DEFAULT 0,
  cost_cents integer NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  photos text NOT NULL DEFAULT '[]',
  rating text NOT NULL DEFAULT '',
  reviews_count integer NOT NULL DEFAULT 0,
  active integer NOT NULL DEFAULT 1,
  market text NOT NULL DEFAULT 'br',
  language text NOT NULL DEFAULT 'auto',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS catalog_products_slug_unique ON catalog_products (slug);
-- Ordem da vitrine (Admin: subir/descer). Todos 0 = ordem antiga
-- (mais novos primeiro, pelo id); subir/descer reescreve os valores.
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
-- Mercado e idioma da página (Admin > Importar / Vitrine).
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS market text NOT NULL DEFAULT 'br';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'auto';
-- Campos da importação completa (ver imported_products acima).
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS specs text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS description_image text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS before_after text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS imported_reviews text NOT NULL DEFAULT '[]';
-- Edição manual completa (2026-12-09): selos/badges, categoria,
-- variações, desconto por quantidade próprio, frete grátis, vídeo,
-- descrição em blocos e comissão por produto (fixa ou %).
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS badges text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS variations text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS quantity_tiers text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS free_shipping integer NOT NULL DEFAULT 0;
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS description_blocks text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS commission_type text NOT NULL DEFAULT 'percent';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS commission_value integer NOT NULL DEFAULT 0;
-- Página de vendas em inglês do produto importado/clonado (2026-12-14):
-- conteúdo em inglês gerado na importação e editável no Admin, mais o
-- preço próprio em dólar (0 = converter do R$ pela taxa do Admin).
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS title_en text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS subtitle_en text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS description_en text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS specs_en text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS variations_en text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS description_blocks_en text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS price_usd_cents integer NOT NULL DEFAULT 0;
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS compare_at_usd_cents integer NOT NULL DEFAULT 0;
-- Variação escolhida no pedido (ex.: "Cor: Branco").
ALTER TABLE orders ADD COLUMN IF NOT EXISTS variation text NOT NULL DEFAULT '';

-- Mídia do Admin guardada NO BANCO (bytea): sobrevive a deploys e
-- restarts do Render gratuito, ao contrário do disco data/blobs/.
CREATE TABLE IF NOT EXISTS media (
  key text PRIMARY KEY,
  mime text NOT NULL DEFAULT 'application/octet-stream',
  data bytea NOT NULL,
  size integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS affiliate_products (
  id serial PRIMARY KEY,
  affiliate_code text NOT NULL,
  product_slug text NOT NULL,
  custom_title text NOT NULL DEFAULT '',
  custom_description text NOT NULL DEFAULT '',
  custom_price_cents integer,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS affiliate_products_affiliate_code_product_slug_unique
  ON affiliate_products (affiliate_code, product_slug);
-- Personalização do afiliado (2026-12-09): fotos, imagem de descrição e
-- Antes/Depois próprios dele — só a cópia dele, nunca o produto do dono.
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_photos text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_description_image text NOT NULL DEFAULT '';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_before_after text NOT NULL DEFAULT '';
-- Título/descrição do afiliado em inglês (página dele para a gringa).
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_title_en text NOT NULL DEFAULT '';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_description_en text NOT NULL DEFAULT '';

-- Produtos importados PELO AFILIADO no painel dele (2026-12-09): só
-- dele, só vendidos pelo link dele (?ref=CÓDIGO). Nunca entram na
-- vitrine do Flavio nem no Admin como produto dele.
CREATE TABLE IF NOT EXISTS affiliate_imports (
  id serial PRIMARY KEY,
  affiliate_code text NOT NULL,
  slug text NOT NULL,
  supplier text NOT NULL DEFAULT '',
  source_url text NOT NULL,
  title text NOT NULL DEFAULT '',
  price_cents integer NOT NULL DEFAULT 0,
  compare_at_cents integer NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  photos text NOT NULL DEFAULT '[]',
  rating text NOT NULL DEFAULT '',
  reviews_count integer NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  specs text NOT NULL DEFAULT '[]',
  description_image text NOT NULL DEFAULT '',
  before_after text NOT NULL DEFAULT '',
  imported_reviews text NOT NULL DEFAULT '[]',
  market text NOT NULL DEFAULT 'br',
  language text NOT NULL DEFAULT 'auto',
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Clone de página de vendas (ver imported_products): os mesmos campos.
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS subtitle text NOT NULL DEFAULT '';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT '';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS variations text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS description_blocks text NOT NULL DEFAULT '[]';
-- Página de vendas em inglês do produto importado/clonado (2026-12-14):
-- conteúdo em inglês gerado na importação e editável no Admin, mais o
-- preço próprio em dólar (0 = converter do R$ pela taxa do Admin).
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS title_en text NOT NULL DEFAULT '';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS subtitle_en text NOT NULL DEFAULT '';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS description_en text NOT NULL DEFAULT '';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS specs_en text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS variations_en text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS description_blocks_en text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS price_usd_cents integer NOT NULL DEFAULT 0;
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS compare_at_usd_cents integer NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS affiliate_imports_affiliate_code_slug_unique
  ON affiliate_imports (affiliate_code, slug);

-- Leads do popup de boas-vindas ("Cadastre-se e ganhe um cupom"):
-- nome/e-mail/WhatsApp de quem se cadastrou para ganhar o VFSHOP10.
CREATE TABLE IF NOT EXISTS coupon_leads (
  id serial PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  whatsapp text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS coupon_leads_email_unique
  ON coupon_leads (lower(email));
-- Editor visual estilo Shopify (2026-12-15): selos, desconto por
-- quantidade e frete grátis no rascunho e no produto clonado pelo
-- afiliado; e os campos visuais completos na cópia do afiliado
-- (vazio/null = usa o valor do produto do dono, só no link dele).
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS badges text NOT NULL DEFAULT '[]';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS quantity_tiers text NOT NULL DEFAULT '[]';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS free_shipping integer NOT NULL DEFAULT 0;
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS badges text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS quantity_tiers text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS free_shipping integer NOT NULL DEFAULT 0;
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_subtitle text NOT NULL DEFAULT '';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_subtitle_en text NOT NULL DEFAULT '';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_compare_at_cents integer;
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_price_usd_cents integer;
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_compare_at_usd_cents integer;
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_video_url text NOT NULL DEFAULT '';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_badges text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_category text NOT NULL DEFAULT '';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_specs text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_specs_en text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_variations text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_variations_en text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_description_blocks text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_description_blocks_en text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_imported_reviews text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_quantity_tiers text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_free_shipping text NOT NULL DEFAULT '';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_cleared text NOT NULL DEFAULT '[]';
-- Painel do afiliado estilo Kaiross (2026-12-15): pausar vendas de um
-- produto no link dele.
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS paused integer NOT NULL DEFAULT 0;

-- Notificações push de vendas (2026-12-15): chaves VAPID geradas no
-- servidor (a privada nunca sai daqui) e inscrições dos aparelhos do
-- dono que ativaram no Admin.
CREATE TABLE IF NOT EXISTS push_config (
  id integer PRIMARY KEY,
  public_key text NOT NULL,
  private_jwk text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id serial PRIMARY KEY,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_endpoint_unique
  ON push_subscriptions (endpoint);
-- Push do afiliado: '' = Admin; código = só vendas daquele afiliado.
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS affiliate_code text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS custom_offer text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS custom_buttons text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS payout_pix_type text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS payout_pix_key text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS payout_pix_holder text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS payout_bank_name text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS payout_bank_agency text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS payout_bank_account text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS payout_bank_type text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS payout_bank_holder text NOT NULL DEFAULT '';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS payout_bank_document text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS affiliate_withdrawals (
  id serial PRIMARY KEY,
  affiliate_code text NOT NULL,
  amount_cents integer NOT NULL,
  method text NOT NULL DEFAULT 'pix',
  destination text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pendente',
  reason text NOT NULL DEFAULT '',
  allocated_cents integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Cliques em página de produto (2026-12-15): contagem simples e
-- privada para o painel de métricas do Admin (slug + contador).
CREATE TABLE IF NOT EXISTS product_clicks (
  slug text PRIMARY KEY,
  title text NOT NULL DEFAULT '',
  clicks integer NOT NULL DEFAULT 0,
  last_click_at timestamptz NOT NULL DEFAULT now()
);
-- Clientes do afiliado com consentimento + checkout assistido (2026-12-16)
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS customer_access integer NOT NULL DEFAULT 1;
-- Painel privado da afiliada (2027-01-02): senha propria (hash) separada
-- do codigo publico de venda; ativacao por link de uso unico do Admin.
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS access_password_hash text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS affiliate_access_tokens (
  id serial PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  affiliate_code text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS affiliate_sessions (
  id serial PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  affiliate_code text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS contact_consent integer NOT NULL DEFAULT 0;
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS affiliate_code text NOT NULL DEFAULT '';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS contact_consent integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS affiliate_customer_access_log (
  id serial PRIMARY KEY,
  affiliate_code text NOT NULL,
  customer_ref text NOT NULL DEFAULT '',
  action text NOT NULL DEFAULT 'view',
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Remarketing por e-mail (2026-12-16): registro antidup + descadastro.
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'pt';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS market text NOT NULL DEFAULT 'br';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'BRL';
CREATE TABLE IF NOT EXISTS email_remarketing_log (
  id serial PRIMARY KEY,
  dedupe_key text NOT NULL UNIQUE,
  flow text NOT NULL,
  email text NOT NULL,
  locale text NOT NULL DEFAULT 'pt',
  status text NOT NULL DEFAULT 'sent',
  error text NOT NULL DEFAULT '',
  token_hash text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS email_unsubscribes (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS support_messages (
  id serial PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  order_code text NOT NULL DEFAULT '',
  message text NOT NULL,
  locale text NOT NULL DEFAULT 'en',
  market text NOT NULL DEFAULT 'intl',
  currency text NOT NULL DEFAULT 'USD',
  page_url text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'nova',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS assisted_checkout_links (
  id serial PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  affiliate_code text NOT NULL,
  order_code text NOT NULL DEFAULT '',
  product_slug text NOT NULL DEFAULT 'escova',
  quantity integer NOT NULL DEFAULT 1,
  coupon_code text NOT NULL DEFAULT '',
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS utm_source text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS utm_medium text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS utm_campaign text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS utm_content text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS utm_term text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS referrer text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS landing_page text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS click_id text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS store_visits (
  id serial PRIMARY KEY,
  utm_source text NOT NULL DEFAULT '',
  utm_medium text NOT NULL DEFAULT '',
  utm_campaign text NOT NULL DEFAULT '',
  referrer text NOT NULL DEFAULT '',
  landing_page text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Sessões de pré-cadastro/cupom antes do checkout (2026-12-24)
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS coupon_code text NOT NULL DEFAULT 'VF15';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS utm_source text NOT NULL DEFAULT '';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS utm_medium text NOT NULL DEFAULT '';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS utm_campaign text NOT NULL DEFAULT '';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS utm_content text NOT NULL DEFAULT '';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS utm_term text NOT NULL DEFAULT '';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS referrer text NOT NULL DEFAULT '';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS landing_page text NOT NULL DEFAULT '';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS click_id text NOT NULL DEFAULT '';
ALTER TABLE coupon_leads ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE IF NOT EXISTS funnel_events (
  id serial PRIMARY KEY,
  event text NOT NULL,
  content_id text NOT NULL DEFAULT '',
  content_name text NOT NULL DEFAULT '',
  value_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'BRL',
  source_type text NOT NULL DEFAULT '',
  utm_source text NOT NULL DEFAULT '',
  utm_medium text NOT NULL DEFAULT '',
  utm_campaign text NOT NULL DEFAULT '',
  utm_content text NOT NULL DEFAULT '',
  has_click_id integer NOT NULL DEFAULT 0,
  referrer_host text NOT NULL DEFAULT '',
  landing_page text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT '';
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS utm_source text NOT NULL DEFAULT '';
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS utm_medium text NOT NULL DEFAULT '';
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS utm_campaign text NOT NULL DEFAULT '';
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS utm_content text NOT NULL DEFAULT '';
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS has_click_id integer NOT NULL DEFAULT 0;
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS referrer_host text NOT NULL DEFAULT '';
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS landing_page text NOT NULL DEFAULT '';
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS order_code text NOT NULL DEFAULT '';
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS affiliate_code text NOT NULL DEFAULT '';
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS coupon_code text NOT NULL DEFAULT '';
-- Um Purchase por pedido, mesmo com webhook + reconciliação +
-- navegador tentando registrar a mesma venda paga.
CREATE UNIQUE INDEX IF NOT EXISTS funnel_events_purchase_order_idx
  ON funnel_events (event, order_code) WHERE order_code <> '';
`;

export const PG_TABLES = [
  "settings",
  "reviews",
  "orders",
  "affiliates",
  "imported_products",
  "catalog_products",
  "affiliate_products",
  "affiliate_imports",
  "coupon_leads",
  "media",
  "push_config",
  "push_subscriptions",
  "product_clicks",
  "affiliate_customer_access_log",
  "affiliate_access_tokens",
  "affiliate_sessions",
  "assisted_checkout_links",
  "email_remarketing_log",
  "email_unsubscribes",
  "support_messages",
  "store_visits",
  "funnel_events",
] as const;

