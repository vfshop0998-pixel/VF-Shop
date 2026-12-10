-- 0007: edição manual completa + mídia no banco + cupons com escopo (2026-12-09).
-- Sintaxe Postgres (Neon): as migrações 0001–0005 são SQLite e ficaram
-- como histórico; a fonte de verdade do Postgres é server/src/pg-schema.ts
-- (PG_SCHEMA_SQL), que já inclui estas colunas e roda na inicialização
-- do servidor (ensureSchema) e em `bun run migrate`.
-- Edição manual completa do produto: selos/badges, categoria, variações
-- (cor, voltagem, modelo, kit), desconto por quantidade próprio, frete
-- grátis, vídeo principal, descrição em blocos e comissão por produto
-- (fixa em R$ ou % da venda).
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS badges text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS variations text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS quantity_tiers text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS free_shipping integer NOT NULL DEFAULT 0;
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT '';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS description_blocks text NOT NULL DEFAULT '[]';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS commission_type text NOT NULL DEFAULT 'percent';
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS commission_value integer NOT NULL DEFAULT 0;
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
