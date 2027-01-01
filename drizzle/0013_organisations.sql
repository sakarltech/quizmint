CREATE TABLE organisations (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE organisation_members (organisation_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES creator_users(id), role TEXT NOT NULL CHECK(role IN ('owner','admin','teacher')), joined INTEGER NOT NULL, PRIMARY KEY(organisation_id,user_id));
--> statement-breakpoint
CREATE INDEX organisation_member_user_idx ON organisation_members(user_id,organisation_id);
--> statement-breakpoint
CREATE TABLE organisation_claims (organisation_id TEXT PRIMARY KEY NOT NULL REFERENCES organisations(id) ON DELETE CASCADE, email TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL, claimed_at INTEGER);
--> statement-breakpoint
CREATE TABLE organisation_invitations (id TEXT PRIMARY KEY NOT NULL, organisation_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE, email TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, invited_by TEXT NOT NULL REFERENCES creator_users(id), created INTEGER NOT NULL, expires INTEGER NOT NULL, used_at INTEGER, UNIQUE(organisation_id,email));
--> statement-breakpoint
CREATE TABLE organisation_quizzes (quiz_id TEXT PRIMARY KEY NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE, organisation_id TEXT NOT NULL REFERENCES organisations(id));
--> statement-breakpoint
CREATE INDEX organisation_quiz_org_idx ON organisation_quizzes(organisation_id,quiz_id);
--> statement-breakpoint
CREATE TABLE organisation_classes (id TEXT PRIMARY KEY NOT NULL, organisation_id TEXT NOT NULL REFERENCES organisations(id), teacher_id TEXT NOT NULL REFERENCES creator_users(id), name TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX organisation_class_teacher_idx ON organisation_classes(organisation_id,teacher_id,id);
--> statement-breakpoint
CREATE TABLE class_learners (id TEXT PRIMARY KEY NOT NULL, class_id TEXT NOT NULL REFERENCES organisation_classes(id) ON DELETE CASCADE, email TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(class_id,email));
--> statement-breakpoint
CREATE TABLE class_assignments (id TEXT PRIMARY KEY NOT NULL, class_id TEXT NOT NULL REFERENCES organisation_classes(id) ON DELETE CASCADE, quiz_id TEXT NOT NULL, title TEXT NOT NULL, questions TEXT NOT NULL, due_at INTEGER, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX class_assignment_class_idx ON class_assignments(class_id,created,id);
--> statement-breakpoint
CREATE TABLE assignment_recipients (id TEXT PRIMARY KEY NOT NULL, assignment_id TEXT NOT NULL REFERENCES class_assignments(id) ON DELETE CASCADE, learner_id TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, token_hash TEXT UNIQUE, token_expires INTEGER NOT NULL DEFAULT 0, delivery TEXT NOT NULL DEFAULT 'pending', send_lock_until INTEGER NOT NULL DEFAULT 0, result TEXT, submitted_at INTEGER, UNIQUE(assignment_id,learner_id));
--> statement-breakpoint
CREATE INDEX assignment_recipient_assignment_idx ON assignment_recipients(assignment_id,id);
