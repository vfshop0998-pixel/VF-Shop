-- 0006: importação automática completa + edição por produto (2026-12-09).
-- Sintaxe Postgres (Neon): as migrações 0001–0005 são SQLite e ficaram
-- como histórico; a fonte de verdade do Postgres é server/src/pg-schema.ts
-- (PG_SCHEMA_SQL), que já inclui estas colunas e roda na inicialização
-- do servidor (ensureSchema) e em `bun run migrate`.
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS specs text NOT NULL DEFAULT '[]';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS description_image text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS before_after text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS imported_reviews text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS specs text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS description_image text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS before_after text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS imported_reviews text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_photos text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_description_image text NOT NULL DEFAULT '';
ALTER TABLE affiliate_products ADD COLUMN IF NOT EXISTS custom_before_after text NOT NULL DEFAULT '';
