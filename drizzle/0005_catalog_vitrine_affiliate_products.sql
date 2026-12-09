CREATE TABLE IF NOT EXISTS `catalog_products` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `slug` text NOT NULL,
  `supplier` text DEFAULT '' NOT NULL,
  `source_url` text DEFAULT '' NOT NULL,
  `title` text NOT NULL,
  `subtitle` text DEFAULT '' NOT NULL,
  `price_cents` integer DEFAULT 0 NOT NULL,
  `compare_at_cents` integer DEFAULT 0 NOT NULL,
  `cost_cents` integer DEFAULT 0 NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `photos` text DEFAULT '[]' NOT NULL,
  `rating` text DEFAULT '' NOT NULL,
  `reviews_count` integer DEFAULT 0 NOT NULL,
  `active` integer DEFAULT 1 NOT NULL,
  `created_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `catalog_products_slug_unique` ON `catalog_products` (`slug`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `affiliate_products` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `affiliate_code` text NOT NULL,
  `product_slug` text NOT NULL,
  `custom_title` text DEFAULT '' NOT NULL,
  `custom_description` text DEFAULT '' NOT NULL,
  `custom_price_cents` integer,
  `updated_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `affiliate_products_affiliate_code_product_slug_unique` ON `affiliate_products` (`affiliate_code`, `product_slug`);
--> statement-breakpoint
ALTER TABLE `orders` ADD COLUMN `product_slug` text DEFAULT 'escova' NOT NULL;
--> statement-breakpoint
ALTER TABLE `orders` ADD COLUMN `base_unit_price_cents` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `orders` ADD COLUMN `affiliate_gain_cents` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `orders` ADD COLUMN `fee_cents` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `orders` ADD COLUMN `owner_profit_cents` integer DEFAULT 0 NOT NULL;
