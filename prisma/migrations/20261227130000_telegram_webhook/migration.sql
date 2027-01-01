ALTER TABLE `telegram_connections`
  ADD COLUMN `webhook_url` VARCHAR(500) NULL,
  ADD COLUMN `webhook_set_at` DATETIME(3) NULL;

CREATE TABLE `telegram_connection_updates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `connection_id` BIGINT UNSIGNED NOT NULL,
  `update_id` BIGINT NOT NULL,
  `status` VARCHAR(16) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `telegram_connection_updates_connection_id_update_id_key` (`connection_id`, `update_id`),
  CONSTRAINT `telegram_connection_updates_connection_id_fkey` FOREIGN KEY (`connection_id`)
    REFERENCES `telegram_connections` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
