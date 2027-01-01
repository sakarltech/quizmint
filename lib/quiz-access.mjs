// Shared predicate for management access; callers bind admin flag, user id twice.
export const quizAccess = q => `(?=1 OR (${q}.owner_id=? AND NOT EXISTS(SELECT 1 FROM organisation_quizzes oq WHERE oq.quiz_id=${q}.id)) OR EXISTS(SELECT 1 FROM organisation_quizzes oq JOIN organisation_members om ON om.organisation_id=oq.organisation_id WHERE oq.quiz_id=${q}.id AND om.user_id=? AND (om.role IN ('owner','admin') OR ${q}.owner_id=om.user_id)))`;
export const quizAccessArgs = owner => [owner.isAdmin?1:0,owner.id,owner.id];
