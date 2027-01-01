CREATE TABLE IF NOT EXISTS organisations (
 id CHAR(32) NOT NULL PRIMARY KEY,
 name VARCHAR(120) NOT NULL,
 created BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS organisation_members (
 organisation_id CHAR(32) NOT NULL,
 user_id VARCHAR(191) NOT NULL,
 role VARCHAR(16) NOT NULL,
 joined BIGINT NOT NULL,
 PRIMARY KEY(organisation_id,user_id),
 KEY organisation_member_user_idx(user_id,organisation_id),
 CONSTRAINT organisation_member_org_fk FOREIGN KEY(organisation_id) REFERENCES organisations(id) ON DELETE CASCADE,
 CONSTRAINT organisation_member_user_fk FOREIGN KEY(user_id) REFERENCES creator_users(id),
 CONSTRAINT organisation_role_check CHECK(role IN ('owner','admin','teacher'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS organisation_claims (
 organisation_id CHAR(32) NOT NULL PRIMARY KEY,
 email VARCHAR(254) NOT NULL,
 token_hash CHAR(64) NOT NULL UNIQUE,
 expires BIGINT NOT NULL,
 claimed_at BIGINT NULL,
 CONSTRAINT organisation_claim_org_fk FOREIGN KEY(organisation_id) REFERENCES organisations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS organisation_invitations (
 id CHAR(32) NOT NULL PRIMARY KEY,
 organisation_id CHAR(32) NOT NULL,
 email VARCHAR(254) NOT NULL,
 token_hash CHAR(64) NOT NULL UNIQUE,
 invited_by VARCHAR(191) NOT NULL,
 created BIGINT NOT NULL,
 expires BIGINT NOT NULL,
 used_at BIGINT NULL,
 UNIQUE KEY organisation_invitation_email_idx(organisation_id,email),
 CONSTRAINT organisation_invitation_org_fk FOREIGN KEY(organisation_id) REFERENCES organisations(id) ON DELETE CASCADE,
 CONSTRAINT organisation_invitation_sender_fk FOREIGN KEY(invited_by) REFERENCES creator_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS organisation_quizzes (
 quiz_id VARCHAR(191) NOT NULL PRIMARY KEY,
 organisation_id CHAR(32) NOT NULL,
 KEY organisation_quiz_org_idx(organisation_id,quiz_id),
 CONSTRAINT organisation_quiz_quiz_fk FOREIGN KEY(quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
 CONSTRAINT organisation_quiz_org_fk FOREIGN KEY(organisation_id) REFERENCES organisations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS organisation_classes (
 id CHAR(32) NOT NULL PRIMARY KEY,
 organisation_id CHAR(32) NOT NULL,
 teacher_id VARCHAR(191) NOT NULL,
 name VARCHAR(120) NOT NULL,
 created BIGINT NOT NULL,
 KEY organisation_class_teacher_idx(organisation_id,teacher_id,id),
 CONSTRAINT organisation_class_org_fk FOREIGN KEY(organisation_id) REFERENCES organisations(id),
 CONSTRAINT organisation_class_teacher_fk FOREIGN KEY(teacher_id) REFERENCES creator_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS class_learners (
 id CHAR(32) NOT NULL PRIMARY KEY,
 class_id CHAR(32) NOT NULL,
 email VARCHAR(254) NOT NULL,
 name VARCHAR(120) NOT NULL,
 created BIGINT NOT NULL,
 UNIQUE KEY class_learner_email_idx(class_id,email),
 CONSTRAINT class_learner_class_fk FOREIGN KEY(class_id) REFERENCES organisation_classes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS class_assignments (
 id CHAR(32) NOT NULL PRIMARY KEY,
 class_id CHAR(32) NOT NULL,
 quiz_id VARCHAR(191) NOT NULL,
 title VARCHAR(120) NOT NULL,
 questions LONGTEXT NOT NULL,
 due_at BIGINT NULL,
 created BIGINT NOT NULL,
 KEY class_assignment_class_idx(class_id,created,id),
 CONSTRAINT assignment_class_fk FOREIGN KEY(class_id) REFERENCES organisation_classes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS assignment_recipients (
 id CHAR(32) NOT NULL PRIMARY KEY,
 assignment_id CHAR(32) NOT NULL,
 learner_id CHAR(32) NOT NULL,
 name VARCHAR(120) NOT NULL,
 email VARCHAR(254) NOT NULL,
 token_hash CHAR(64) NULL UNIQUE,
 token_expires BIGINT NOT NULL DEFAULT 0,
 delivery VARCHAR(16) NOT NULL DEFAULT 'pending',
 send_lock_until BIGINT NOT NULL DEFAULT 0,
 result LONGTEXT NULL,
 submitted_at BIGINT NULL,
 UNIQUE KEY assignment_learner_idx(assignment_id,learner_id),
 KEY assignment_recipient_assignment_idx(assignment_id,id),
 CONSTRAINT assignment_recipient_fk FOREIGN KEY(assignment_id) REFERENCES class_assignments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
