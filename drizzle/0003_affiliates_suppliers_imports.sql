ALTER TABLE `orders` ADD COLUMN `affiliate_code` text DEFAULT '' NOT NULL;
--> statement-breakpoint
CREATE TABLE `affiliates` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `code` text NOT NULL,
  `name` text NOT NULL,
  `email` text DEFAULT '' NOT NULL,
  `whatsapp` text DEFAULT '' NOT NULL,
  `commission_percent` integer DEFAULT 10 NOT NULL,
  `clicks` integer DEFAULT 0 NOT NULL,
  `active` integer DEFAULT 1 NOT NULL,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `affiliates_code_unique` ON `affiliates` (`code`);
--> statement-breakpoint
CREATE TABLE `imported_products` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `supplier` text DEFAULT '' NOT NULL,
  `source_url` text NOT NULL,
  `title` text DEFAULT '' NOT NULL,
  `price_cents` integer DEFAULT 0 NOT NULL,
  `compare_at_cents` integer DEFAULT 0 NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `photos` text DEFAULT '[]' NOT NULL,
  `rating` text DEFAULT '' NOT NULL,
  `reviews_count` integer DEFAULT 0 NOT NULL,
  `status` text DEFAULT 'importado' NOT NULL,
  `note` text DEFAULT '' NOT NULL,
  `created_at` integer NOT NULL
);
