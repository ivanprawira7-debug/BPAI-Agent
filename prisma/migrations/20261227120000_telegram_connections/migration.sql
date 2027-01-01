CREATE TABLE `telegram_connections` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `telegram_bot_id` BIGINT UNSIGNED NOT NULL,
  `username` VARCHAR(32) NOT NULL,
  `display_name` VARCHAR(64) NOT NULL,
  `token_ref` VARCHAR(255) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `telegram_connections_workspace_id_key` (`workspace_id`),
  UNIQUE INDEX `telegram_connections_telegram_bot_id_key` (`telegram_bot_id`),
  CONSTRAINT `telegram_connections_workspace_id_fkey` FOREIGN KEY (`workspace_id`)
    REFERENCES `workspaces` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
