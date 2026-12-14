-- Página de vendas em inglês do produto importado/clonado (2026-12-14).
-- pg-schema.ts é a fonte de verdade e roda na inicialização; este arquivo
-- é o registro da migração.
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
-- Título/descrição do afiliado em inglês (página dele para a gringa).
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_title_en text NOT NULL DEFAULT '';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_description_en text NOT NULL DEFAULT '';
