-- Enterprise subscription and seat records are separate from individual AI wallets.
CREATE TABLE IF NOT EXISTS enterprise_subscriptions (
 organisation_id CHAR(32) NOT NULL PRIMARY KEY,
 owner_user_id VARCHAR(191) NOT NULL,
 stripe_customer_id VARCHAR(255) NOT NULL,
 stripe_subscription_id VARCHAR(255) NOT NULL,
 stripe_price_id VARCHAR(255) NOT NULL,
 seat_limit INT UNSIGNED NOT NULL,
 status VARCHAR(32) NOT NULL,
 paid_until BIGINT NOT NULL DEFAULT 0,
 updated BIGINT NOT NULL,
 UNIQUE KEY enterprise_subscription_stripe_idx (stripe_subscription_id),
 KEY enterprise_subscription_owner_idx (owner_user_id),
 CONSTRAINT enterprise_subscription_org_fk FOREIGN KEY (organisation_id) REFERENCES organisations(id),
 CONSTRAINT enterprise_subscription_owner_fk FOREIGN KEY (owner_user_id) REFERENCES creator_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS enterprise_teacher_seats (
 organisation_id CHAR(32) NOT NULL,
 user_id VARCHAR(191) NOT NULL,
 assigned BIGINT NOT NULL,
 PRIMARY KEY (organisation_id,user_id),
 KEY enterprise_seat_user_idx (user_id,organisation_id),
 CONSTRAINT enterprise_seat_subscription_fk FOREIGN KEY (organisation_id) REFERENCES enterprise_subscriptions(organisation_id),
 CONSTRAINT enterprise_seat_member_fk FOREIGN KEY (organisation_id,user_id) REFERENCES organisation_members(organisation_id,user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
