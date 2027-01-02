CREATE TABLE IF NOT EXISTS organisation_subscriptions (
 organisation_id CHAR(32) NOT NULL PRIMARY KEY,
 stripe_customer_id VARCHAR(191) NULL,
 stripe_subscription_id VARCHAR(191) NULL,
 status VARCHAR(32) NOT NULL,
 seat_limit INT NOT NULL,
 current_period_end BIGINT NOT NULL DEFAULT 0,
 cancel_at_period_end TINYINT NOT NULL DEFAULT 0,
 updated_at BIGINT NOT NULL,
 UNIQUE KEY organisation_subscription_stripe_idx(stripe_subscription_id),
 CONSTRAINT organisation_subscription_org_fk FOREIGN KEY(organisation_id) REFERENCES organisations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
