-- Clone de página de vendas de qualquer link (2026-12-13): subtítulo,
-- categoria, vídeo do produto, variações e descrição em blocos lidos da
-- página de origem. A página clonada sai no design da VF Shop.
-- (O pg-schema.ts é a fonte de verdade e roda na inicialização; este
-- arquivo é o registro da migração.)
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS subtitle text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT '';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS variations text NOT NULL DEFAULT '[]';
ALTER TABLE imported_products ADD COLUMN IF NOT EXISTS description_blocks text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS subtitle text NOT NULL DEFAULT '';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT '';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS variations text NOT NULL DEFAULT '[]';
ALTER TABLE affiliate_imports ADD COLUMN IF NOT EXISTS description_blocks text NOT NULL DEFAULT '[]';
