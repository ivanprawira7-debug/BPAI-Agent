CREATE TABLE IF NOT EXISTS `telegram_chat_messages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `connection_id` BIGINT UNSIGNED NOT NULL,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `telegram_chat_id` BIGINT NOT NULL,
  `role` VARCHAR(16) NOT NULL,
  `content_encrypted` MEDIUMBLOB NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `tg_chat_msg_conn_chat_id_idx` (`connection_id`, `telegram_chat_id`, `id`),
  CONSTRAINT `telegram_chat_messages_connection_id_fkey` FOREIGN KEY (`connection_id`)
    REFERENCES `telegram_connections` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
