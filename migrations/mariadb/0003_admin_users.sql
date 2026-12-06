ALTER TABLE creator_users
  ADD COLUMN IF NOT EXISTS suspended_at BIGINT NULL,
  ADD COLUMN IF NOT EXISTS suspension_reason VARCHAR(500) NULL;

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id VARCHAR(191) PRIMARY KEY,
  admin_id VARCHAR(191) NOT NULL,
  target_user_id VARCHAR(191) NULL,
  action VARCHAR(64) NOT NULL,
  detail VARCHAR(500) NULL,
  created BIGINT NOT NULL,
  KEY admin_audit_target_created (target_user_id, created)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
