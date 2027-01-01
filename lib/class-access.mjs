// Classes and learner identities are private to their teacher while they are a member.
export const classAccess = c => `${c}.teacher_id=? AND EXISTS(SELECT 1 FROM organisation_members m WHERE m.organisation_id=${c}.organisation_id AND m.user_id=${c}.teacher_id)`;
