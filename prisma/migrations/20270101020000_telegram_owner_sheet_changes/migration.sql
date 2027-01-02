CREATE TABLE `telegram_owner_sheet_changes` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `telegram_user_id` BIGINT UNSIGNED NOT NULL,
  `chat_id` BIGINT NOT NULL,
  `spreadsheet_id` BIGINT UNSIGNED NOT NULL,
  `schema_version_id` BIGINT UNSIGNED NOT NULL,
  `plan_encrypted` MEDIUMBLOB NOT NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
  `expires_at` DATETIME(3) NOT NULL,
  `completed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `owner_sheet_change_pending_idx` (`workspace_id`, `telegram_user_id`, `chat_id`, `status`, `expires_at`),
  CONSTRAINT `owner_sheet_change_workspace_fk` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE RESTRICT
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
