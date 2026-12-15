-- Editor visual estilo Shopify (2026-12-15): mesmos ALTERs idempotentes
-- do pg-schema.ts (fonte de verdade, roda na inicialização).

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
