-- BPAI Agent v3 owner only | MySQL 8.0.16+ | Jalankan di database kosong. Google Sheets menyimpan transaksi.
SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- Akun dan akses

-- Akun pengelola dashboard
CREATE TABLE `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(254) COLLATE utf8mb4_0900_ai_ci NOT NULL,
  `nama` VARCHAR(150) NOT NULL,
  `password_hash` VARCHAR(255) NULL,
  `email_verified_at` DATETIME(3) NULL,
  `status` ENUM('active','pending','suspended') NOT NULL,
  `last_login_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Identitas login pihak ketiga
CREATE TABLE `user_identities` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `provider` VARCHAR(32) NOT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (`provider`, `subject`),
  FOREIGN KEY (user_id) REFERENCES `users` (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Sesi login yang bisa dicabut
CREATE TABLE `sessions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `token_hash` BINARY(32) NOT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `revoked_at` DATETIME(3) NULL,
  `last_seen_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (`token_hash`),
  INDEX (`user_id`, `expires_at`),
  FOREIGN KEY (user_id) REFERENCES `users` (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Verifikasi email dan pemulihan sandi sekali pakai
CREATE TABLE `account_tokens` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `purpose` ENUM('verify_email','reset_password') NOT NULL,
  `token_hash` BINARY(32) NOT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `used_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (`token_hash`),
  FOREIGN KEY (user_id) REFERENCES `users` (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Profil bisnis dan pengaturan lokal
CREATE TABLE `workspaces` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `owner_user_id` BIGINT UNSIGNED NOT NULL,
  `nama` VARCHAR(150) NOT NULL,
  `kategori` VARCHAR(100) NOT NULL,
  `kategori_khusus` VARCHAR(150) NULL,
  `kota` VARCHAR(100) NULL,
  `telepon` VARCHAR(32) NULL,
  `deskripsi` TEXT NULL,
  `timezone` VARCHAR(64) NOT NULL,
  `mata_uang` CHAR(3) NOT NULL,
  `satuan` ENUM('jam','hari','sesi') NOT NULL,
  `status` ENUM('active','suspended','archived') NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (id, owner_user_id),
  FOREIGN KEY (owner_user_id) REFERENCES `users` (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Akun Telegram pemilik yang sudah diverifikasi lewat bot pengelola
CREATE TABLE `telegram_owners` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `owner_user_id` BIGINT UNSIGNED NOT NULL,
  `telegram_user_id` BIGINT UNSIGNED NOT NULL,
  `verified_at` DATETIME(3) NOT NULL,
  `revoked_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `owner_user_id`),
  UNIQUE (workspace_id, `telegram_user_id`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, owner_user_id) REFERENCES workspaces (id, owner_user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Google Sheets dan pemetaan AI

-- Izin OAuth Google untuk mengakses file milik usaha
CREATE TABLE `google_connections` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `connected_by` BIGINT UNSIGNED NOT NULL,
  `google_subject` VARCHAR(255) NOT NULL,
  `email` VARCHAR(254) NOT NULL,
  `scopes` JSON NOT NULL,
  `refresh_token_ref` VARCHAR(255) NOT NULL,
  `status` ENUM('active','revoked','error') NOT NULL,
  `last_refresh_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `google_subject`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, connected_by) REFERENCES workspaces (id, owner_user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Sumber operasional. Setiap spreadsheet hanya terdaftar di satu usaha
CREATE TABLE `spreadsheets` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `connection_id` BIGINT UNSIGNED NOT NULL,
  `spreadsheet_id` VARCHAR(180) COLLATE utf8mb4_0900_ai_ci NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `timezone` VARCHAR(64) NOT NULL,
  `locale` VARCHAR(32) NOT NULL,
  `status` ENUM('connected','analyzing','ready','drifted','disconnected','error') NOT NULL,
  `last_checked_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `spreadsheet_id`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, connection_id) REFERENCES `google_connections` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Satu hasil analisis per versi. Pemetaan yang disetujui dipertahankan sebagai riwayat
CREATE TABLE `schema_versions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `spreadsheet_id` BIGINT UNSIGNED NOT NULL,
  `version_no` INT UNSIGNED NOT NULL,
  `structure_hash` BINARY(32) NOT NULL,
  `provider` VARCHAR(50) NOT NULL,
  `model` VARCHAR(128) NULL,
  `status` ENUM('analyzing','review','approved','rejected','failed','retired') NOT NULL,
  `warnings` JSON NULL,
  `reviewed_by` BIGINT UNSIGNED NULL,
  `reviewed_at` DATETIME(3) NULL,
  `error_code` VARCHAR(80) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `spreadsheet_id`, `version_no`),
  CHECK (version_no >= 1 AND (status <> 'approved' OR (reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL))),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, spreadsheet_id) REFERENCES `spreadsheets` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, reviewed_by) REFERENCES workspaces (id, owner_user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Tab yang dikenali AI. sheet_gid adalah ID tab Google, header_row_index dimulai dari 0
CREATE TABLE `worksheets` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `schema_version_id` BIGINT UNSIGNED NOT NULL,
  `sheet_gid` BIGINT UNSIGNED NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `role` VARCHAR(48) NOT NULL,
  `header_row_index` INT UNSIGNED NOT NULL,
  `confidence` DECIMAL(5,4) NOT NULL,
  `needs_review` BOOLEAN NOT NULL,
  `warnings` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `schema_version_id`, `sheet_gid`),
  UNIQUE (workspace_id, `schema_version_id`, `title`),
  CHECK (confidence BETWEEN 0 AND 1),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, schema_version_id) REFERENCES `schema_versions` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Pemetaan kolom asli ke field standar. Indeks dimulai dari 0
CREATE TABLE `sheet_columns` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `worksheet_id` BIGINT UNSIGNED NOT NULL,
  `column_index` INT UNSIGNED NOT NULL,
  `original_name` VARCHAR(255) NOT NULL,
  `canonical_field` VARCHAR(64) NOT NULL,
  `data_type` VARCHAR(40) NOT NULL,
  `nullable` BOOLEAN NOT NULL,
  `is_primary_key` BOOLEAN NOT NULL,
  `is_foreign_key` BOOLEAN NOT NULL,
  `is_formula` BOOLEAN NOT NULL,
  `allow_write` BOOLEAN NOT NULL,
  `confidence` DECIMAL(5,4) NOT NULL,
  `needs_review` BOOLEAN NOT NULL,
  `notes` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `worksheet_id`, `column_index`),
  INDEX (workspace_id, `worksheet_id`, `canonical_field`),
  CHECK (confidence BETWEEN 0 AND 1 AND NOT (is_formula AND allow_write)),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, worksheet_id) REFERENCES `worksheets` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Relasi logis antarkolom sheet. Validasi satu versi saat persetujuan
CREATE TABLE `sheet_relationships` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `from_column_id` BIGINT UNSIGNED NOT NULL,
  `to_column_id` BIGINT UNSIGNED NOT NULL,
  `cardinality` VARCHAR(32) NOT NULL,
  `description` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `from_column_id`, `to_column_id`),
  CHECK (from_column_id <> to_column_id),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, from_column_id) REFERENCES `sheet_columns` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, to_column_id) REFERENCES `sheet_columns` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Perubahan header atau struktur yang terdeteksi saat pemeriksaan ulang
CREATE TABLE `schema_checks` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `schema_version_id` BIGINT UNSIGNED NOT NULL,
  `observed_hash` BINARY(32) NOT NULL,
  `status` ENUM('unchanged','changed','error') NOT NULL,
  `changes` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  INDEX (workspace_id, `schema_version_id`, `created_at`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, schema_version_id) REFERENCES `schema_versions` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Agen dan versi konfigurasi

-- Identitas agen di dashboard
CREATE TABLE `agents` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `nama` VARCHAR(150) NOT NULL,
  `status` ENUM('draft','active','paused','archived') NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `nama`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Versi aturan agen yang terikat ke satu hasil pemetaan. Versi terbit tidak diedit
CREATE TABLE `agent_versions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `agent_id` BIGINT UNSIGNED NOT NULL,
  `schema_version_id` BIGINT UNSIGNED NOT NULL,
  `version_no` INT UNSIGNED NOT NULL,
  `greeting` TEXT NOT NULL,
  `tone` VARCHAR(64) NOT NULL,
  `instructions` TEXT NOT NULL,
  `booking_rules` JSON NOT NULL,
  `customer_requirements` JSON NOT NULL,
  `fallback_message` TEXT NOT NULL,
  `compiled_prompt` LONGTEXT NULL,
  `config_hash` BINARY(32) NULL,
  `provider` VARCHAR(48) NOT NULL,
  `model` VARCHAR(128) NULL,
  `require_confirmation` BOOLEAN NOT NULL,
  `status` ENUM('draft','compiled','published','retired') NOT NULL,
  `published_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `agent_id`, `version_no`),
  CHECK (version_no > 0),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, agent_id) REFERENCES `agents` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, schema_version_id) REFERENCES `schema_versions` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Tindakan yang boleh dipilih AI dan pemetaan tab yang digunakan
CREATE TABLE `agent_tools` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `agent_version_id` BIGINT UNSIGNED NOT NULL,
  `tool_name` VARCHAR(90) NOT NULL,
  `enabled` BOOLEAN NOT NULL,
  `requires_confirmation` BOOLEAN NOT NULL,
  `input_schema` JSON NOT NULL,
  `sheet_binding` JSON NOT NULL,
  `description` TEXT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `agent_version_id`, `tool_name`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, agent_version_id) REFERENCES `agent_versions` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Hasil pengujian agen memakai data uji yang disamarkan
CREATE TABLE `agent_evaluations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `agent_version_id` BIGINT UNSIGNED NOT NULL,
  `passed_count` INT UNSIGNED NOT NULL,
  `total_count` INT UNSIGNED NOT NULL,
  `results` JSON NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  INDEX (workspace_id, `agent_version_id`, `created_at`),
  CHECK (passed_count <= total_count),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, agent_version_id) REFERENCES `agent_versions` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Pembuatan dan pengelolaan bot Telegram

-- Permintaan pembuatan bot. Nama dan username akhir bisa berubah di Telegram
CREATE TABLE `bot_requests` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `owner_id` BIGINT UNSIGNED NOT NULL,
  `agent_version_id` BIGINT UNSIGNED NOT NULL,
  `display_name` VARCHAR(64) NOT NULL,
  `suggested_username` VARCHAR(32) NOT NULL,
  `nonce_hash` BINARY(32) NOT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `status` ENUM('pending','confirmed','expired','failed','cancelled') NOT NULL,
  `confirmed_at` DATETIME(3) NULL,
  `error_code` VARCHAR(80) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  pending_owner_id BIGINT UNSIGNED GENERATED ALWAYS AS (IF(status = 'pending', owner_id, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `nonce_hash`),
  UNIQUE (workspace_id, `pending_owner_id`),
  INDEX (workspace_id, `owner_id`, `status`, `expires_at`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, owner_id) REFERENCES `telegram_owners` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, agent_version_id) REFERENCES `agent_versions` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Bot usaha yang dikelola bot pusat. Gunakan ID Telegram untuk routing
CREATE TABLE `telegram_bots` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `request_id` BIGINT UNSIGNED NOT NULL,
  `owner_id` BIGINT UNSIGNED NOT NULL,
  `telegram_bot_id` BIGINT UNSIGNED NOT NULL,
  `username` VARCHAR(32) COLLATE utf8mb4_0900_ai_ci NOT NULL,
  `display_name` VARCHAR(64) NOT NULL,
  `token_ref` VARCHAR(255) NOT NULL,
  `webhook_secret_hash` BINARY(32) NOT NULL,
  `status` ENUM('provisioning','active','paused','disconnected','error') NOT NULL,
  `token_rotated_at` DATETIME(3) NULL,
  `webhook_set_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `request_id`),
  UNIQUE (workspace_id, `telegram_bot_id`),
  UNIQUE (workspace_id, `username`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, request_id) REFERENCES `bot_requests` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, owner_id) REFERENCES `telegram_owners` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Versi agen yang dipakai bot. Maksimal satu publikasi aktif per bot
CREATE TABLE `bot_deployments` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `bot_id` BIGINT UNSIGNED NOT NULL,
  `agent_version_id` BIGINT UNSIGNED NOT NULL,
  `published_by` BIGINT UNSIGNED NOT NULL,
  `published_at` DATETIME(3) NOT NULL,
  `ended_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  active_bot_id BIGINT UNSIGNED GENERATED ALWAYS AS (IF(ended_at IS NULL, bot_id, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `active_bot_id`),
  INDEX (workspace_id, `bot_id`, `published_at`),
  CHECK (ended_at IS NULL OR ended_at >= published_at),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, bot_id) REFERENCES `telegram_bots` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, agent_version_id) REFERENCES `agent_versions` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, published_by) REFERENCES workspaces (id, owner_user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Antrean pesan Telegram. Kombinasi bot dan update_id mencegah pemrosesan ulang
CREATE TABLE `telegram_updates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `bot_id` BIGINT UNSIGNED NOT NULL,
  `update_id` BIGINT UNSIGNED NOT NULL,
  `payload_ref` VARCHAR(255) NULL,
  `status` ENUM('received','processing','done','failed') NOT NULL,
  `attempts` INT UNSIGNED NOT NULL,
  `locked_until` DATETIME(3) NULL,
  `processed_at` DATETIME(3) NULL,
  `error_code` VARCHAR(80) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `bot_id`, `update_id`),
  INDEX (workspace_id, `status`, `locked_until`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, bot_id) REFERENCES `telegram_bots` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Percakapan dan keputusan AI

-- Sesi chat. Kode pelanggan merujuk ke Sheet jika sudah terdaftar
CREATE TABLE `conversations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `agent_version_id` BIGINT UNSIGNED NOT NULL,
  `bot_id` BIGINT UNSIGNED NULL,
  `owner_user_id` BIGINT UNSIGNED NULL,
  `channel` ENUM('telegram','simulator') NOT NULL,
  `telegram_chat_id` BIGINT NULL,
  `telegram_user_id` BIGINT UNSIGNED NULL,
  `sheet_customer_key` VARCHAR(128) NULL,
  `status` ENUM('open','escalated','closed') NOT NULL,
  `rolling_summary` TEXT NULL,
  `last_message_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  INDEX (workspace_id, `bot_id`, `telegram_chat_id`, `telegram_user_id`, `status`),
  INDEX (workspace_id, `agent_version_id`, `created_at`),
  CHECK ((channel = 'telegram' AND bot_id IS NOT NULL AND telegram_chat_id IS NOT NULL AND telegram_user_id IS NOT NULL) OR (channel = 'simulator' AND owner_user_id IS NOT NULL AND bot_id IS NULL)),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, agent_version_id) REFERENCES `agent_versions` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, bot_id) REFERENCES `telegram_bots` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, owner_user_id) REFERENCES workspaces (id, owner_user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Pesan masuk dan keluar. Isi sensitif dienkripsi oleh aplikasi dan dihapus sesuai retensi
CREATE TABLE `messages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `conversation_id` BIGINT UNSIGNED NOT NULL,
  `update_id` BIGINT UNSIGNED NULL,
  `seq_no` BIGINT UNSIGNED NOT NULL,
  `role` ENUM('user','assistant','tool','system') NOT NULL,
  `content_encrypted` MEDIUMBLOB NULL,
  `telegram_message_id` BIGINT UNSIGNED NULL,
  `delivery_status` ENUM('received','queued','sent','failed','local') NOT NULL,
  `expires_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `conversation_id`, `seq_no`),
  UNIQUE (workspace_id, `conversation_id`, `telegram_message_id`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, conversation_id) REFERENCES `conversations` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, update_id) REFERENCES `telegram_updates` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Hasil klasifikasi satu giliran chat dan statistik model
CREATE TABLE `ai_turns` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `message_id` BIGINT UNSIGNED NOT NULL,
  `request_id` VARCHAR(100) NOT NULL,
  `intent` VARCHAR(80) NULL,
  `action` ENUM('reply','tool_call','escalate_human','error') NOT NULL,
  `model` VARCHAR(120) NOT NULL,
  `input_tokens` INT UNSIGNED NULL,
  `output_tokens` INT UNSIGNED NULL,
  `latency_ms` INT UNSIGNED NULL,
  `error_code` VARCHAR(64) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `request_id`),
  INDEX (workspace_id, `message_id`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, message_id) REFERENCES `messages` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Rincian sementara yang menunggu persetujuan. Hapus isi setelah selesai atau kedaluwarsa
CREATE TABLE `confirmations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `conversation_id` BIGINT UNSIGNED NOT NULL,
  `turn_id` BIGINT UNSIGNED NOT NULL,
  `tool_name` VARCHAR(90) NOT NULL,
  `arguments_encrypted` MEDIUMBLOB NULL,
  `summary_encrypted` MEDIUMBLOB NULL,
  `status` ENUM('pending','accepted','rejected','expired') NOT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `resolved_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  INDEX (workspace_id, `conversation_id`, `status`, `expires_at`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, conversation_id) REFERENCES `conversations` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, turn_id) REFERENCES `ai_turns` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Jejak tindakan agen tanpa isi baris pelanggan atau transaksi
CREATE TABLE `tool_calls` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `turn_id` BIGINT UNSIGNED NOT NULL,
  `call_id` VARCHAR(128) NOT NULL,
  `tool_name` VARCHAR(90) NOT NULL,
  `dry_run` BOOLEAN NOT NULL,
  `status` ENUM('requested','denied','succeeded','failed','unknown') NOT NULL,
  `duration_ms` INT UNSIGNED NULL,
  `error_code` VARCHAR(80) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `turn_id`, `call_id`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, turn_id) REFERENCES `ai_turns` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Keandalan penulisan dan pemantauan

-- Jurnal teknis untuk perubahan Sheets. Gunakan ID stabil di Sheet dan MySQL saat mencoba ulang
CREATE TABLE `sheet_operations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `spreadsheet_id` BIGINT UNSIGNED NOT NULL,
  `tool_call_id` BIGINT UNSIGNED NOT NULL,
  `confirmation_id` BIGINT UNSIGNED NULL,
  `operation_id` VARCHAR(64) NOT NULL,
  `action` VARCHAR(64) NOT NULL,
  `request_hash` BINARY(32) NOT NULL,
  `sheet_record_key` VARCHAR(128) NULL,
  `status` ENUM('queued','running','applied','failed','uncertain','reconciled') NOT NULL,
  `attempts` INT UNSIGNED NOT NULL,
  `last_error_code` VARCHAR(80) NULL,
  `completed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, `operation_id`),
  UNIQUE (workspace_id, `tool_call_id`),
  UNIQUE (workspace_id, `confirmation_id`),
  INDEX (workspace_id, `spreadsheet_id`, `status`, `created_at`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, spreadsheet_id) REFERENCES `spreadsheets` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, tool_call_id) REFERENCES `tool_calls` (workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, confirmation_id) REFERENCES `confirmations` (workspace_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Notifikasi dashboard untuk pemilik
CREATE TABLE `notifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `owner_user_id` BIGINT UNSIGNED NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `detail` TEXT NOT NULL,
  `level` ENUM('info','success','warning','error') NOT NULL,
  `read_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  INDEX (workspace_id, `owner_user_id`, `read_at`, `created_at`),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, owner_user_id) REFERENCES workspaces (id, owner_user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Aktivitas pengelolaan. Jangan menyimpan token atau isi chat
CREATE TABLE `audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `workspace_id` BIGINT UNSIGNED NOT NULL,
  `owner_user_id` BIGINT UNSIGNED NULL,
  `actor_type` ENUM('owner','agent','system') NOT NULL,
  `action` VARCHAR(90) NOT NULL,
  `target_type` VARCHAR(64) NOT NULL,
  `target_id` VARCHAR(128) NULL,
  `outcome` ENUM('success','error') NOT NULL,
  `request_id` VARCHAR(100) NULL,
  `details` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE (workspace_id, id),
  INDEX (workspace_id, `created_at`),
  INDEX (workspace_id, `action`, `created_at`),
  CHECK ((actor_type = 'owner' AND owner_user_id IS NOT NULL) OR (actor_type <> 'owner' AND owner_user_id IS NULL)),
  FOREIGN KEY (workspace_id) REFERENCES `workspaces` (id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, owner_user_id) REFERENCES workspaces (id, owner_user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
