# Organisation workspaces: first-release design

## Goal

Schools and companies can manage a group of teachers and understand quiz participation and performance while keeping each organisation's data separate. A workspace is a distinct security boundary, not a shared login or a profile field.

## Proposed first release

- QuizMint platform administrators create organisations and hand them over to designated owners. Each person signs in separately.
- Organisation owners invite teachers by email. An invitation is accepted only by a signed-in account with the matching address and the secret delivered to that inbox; invitations expire, can be revoked, and never grant access before acceptance.
- Owners can view members and pending invitations and remove members. Protect the last owner from removal.
- Teachers explicitly choose whether a new quiz belongs to their personal space or an organisation. Existing personal quizzes stay personal unless deliberately transferred through a future workflow.
- An organisation dashboard shows member counts, published quiz counts, completed attempts, average scores, and activity over a selected period. Results are restricted to quizzes owned by that organisation.
- Teachers retain their existing QuizMint AI allowance in the first release; shared billing is a separate feature.

These are proposed defaults. Learner detail access, billing, and retention on member departure require product decisions before release.

## Data and access boundaries

Add organisations, memberships and invitations. A membership has an organisation ID, user ID, role and status. Scope every organisation query and mutation to an active membership, checked on the server. Owners manage invitations and reporting; teachers can only access the workspace features assigned to them. IDs supplied by a client are never sufficient proof of access. Rate-limit invitation creation and acceptance and audit administrative actions.

Associate each organisation quiz directly with an organisation ID at creation, rather than inferring organisation ownership from its creator's current membership. This avoids exposing older personal quizzes on joining and prevents reports from changing ownership when a teacher joins another organisation. Keep creator attribution separately. Agree on what happens to workspace content and access when a teacher leaves; enforce the decision server-side.

Invitation links should contain a high-entropy, single-use secret stored only as a hash, with expiry and revocation. Password accounts do not have a general email-verification flag. Accepting an emailed invitation requires both the matching signed-in account and possession of its single-use emailed secret; possession of the link is proof of access to the invitation, so recipients must not forward it. This does not mark the account email as generally verified. Do not disclose whether an account exists when sending an invite.

Organisation reports should aggregate completed attempts against organisation-owned quizzes. Avoid presenting self-reported learner emails as verified identities or claiming to track individual learners across quizzes. Do not expose learner identifiers or answer-level records to organisation admins unless that access has been explicitly chosen and implemented.

## Implementation sequence

1. Confirm the decisions above and define ownership, member departure, account verification and permissions.
2. Implement migrations and repositories for both supported storage backends, including indexes and foreign keys; provide safe migration and rollback instructions.
3. Implement membership and invitation endpoints with authenticated server-side checks, email-bound invitation links, expiry and rate limits; add audit events in a later stage. Add organisation creation and membership UI.
4. Add explicit organisation ownership to quiz creation, preserving existing personal quizzes and teacher access. Define editing and deletion permissions.
5. Add scoped aggregate reporting and an organisation dashboard, then test empty states and performance on large organisations.
6. Add end-to-end isolation tests covering two organisations, personal quizzes, invitation misuse, member removal, role changes and every reporting endpoint. Test migrations and both backends.

## Later features

Shared subscriptions and AI budgets; class rosters and verified learner identities; detailed learner progress and exports; SSO and provisioning; department-level permissions; organisation quiz libraries; richer audit logs and retention controls. Each needs its own access, billing and privacy design.

## Organisation accounts and roles implementation

A QuizMint platform administrator provisions a workspace for a named email address. The administrator privately sends the designated owner a single-use claim link; the owner signs in with that email and claims the workspace. Links expire after seven days and can be replaced by the platform administrator. Ordinary creators cannot create organisations. The owner can rename the workspace, promote or demote existing non-owner members between admin and teacher, and remove non-owner members. Admins may view members and remove teachers. Teachers can see their own workspace and role; they cannot view the membership list. Owner membership cannot be removed or changed via these actions. There is no owner transfer or workspace deletion yet. Organisation creation and membership changes do not grant access to any quizzes or results.

Owners and organisation admins can email teacher invitations, see pending invitations and revoke them. An invitation is single-use, expires after seven days and is bound to the invited email. The recipient must sign in or create a creator account with that address and use the link from their inbox. Sending a replacement invalidates the previous link; demoting or removing an admin invalidates their pending invitations. Invitation delivery requires the configured account email service. Existing quizzes remain personal; organisations are not billing accounts.

Before enabling the organisation page, apply `drizzle/0013_organisations.sql` after earlier D1 migrations. For Namecheap, preview with `npm run db:migrate:organisations:namecheap -- --database=YOUR_DATABASE`, then add `--apply` after verifying the selected database and taking an appropriate backup. The script creates and checks the nine tables; it does not import accounts or grant membership. Run `npm run test:organisations` and `node --test tests/namecheap-organisations.mjs`. A live MariaDB migration still needs to be checked against the actual target database before release.

## Organisation quiz ownership

When creating a quiz, a teacher may select a personal workspace or an organisation of which they are a member. Existing quizzes and public-library copies stay personal. Organisation-owned quizzes retain their creator attribution, but remain with the organisation if that creator leaves. The creator loses management and individual-results access on departure. Active organisation owners and admins may list, close or delete organisation quizzes, including those of departed teachers; individual learner results are available to the creator only while they remain a member, and to the QuizMint platform admin. Other organisation teachers cannot manage colleagues’ quizzes.

Public-library publication and Arena hosting are disabled for organisation-owned quizzes until those features support organisation permissions. Participant links still work according to the quiz’s open or closed status and can be forwarded, so removing a member does not revoke a link already shared with them. If a former member should no longer be able to take a quiz through an existing link, an organisation owner or admin can close it. Aggregate assignment reporting is available; shared organisation libraries are not yet implemented.

## Classes and groups

An active organisation member can create a class and manage its learner names and email addresses. A class is tied to its creator and organisation; only that teacher, while still a member, can access or delete it and its roster. Removing a teacher does not delete their class but does prevent them from accessing it. Organisation admins cannot currently access or transfer classes. Each teacher can create up to 100 groups per organisation, with up to 500 learners per group; bulk import is not yet available.

## Quiz assignments and reporting

A teacher can assign their own open, untimed organisation quiz to one of their groups. The assignment stores a snapshot of the quiz and roster at creation. Changes to a roster do not change existing assignments; removing a learner from a roster does not erase previously assigned work. Deleting an assignment deletes its results and invalidates its links; deleting a group also deletes its roster, assignments and results. Closing or deleting the source quiz makes its assignment links unavailable, while existing assignment results remain until the assignment or group is deleted.

Teachers send links from the assignment screen and can retry failed delivery. Links are random, stored only as hashes, expire after 30 days and are invalidated on resend. A link can be used without an account and is a bearer credential: whoever holds it can submit and view the result, so it does not verify a learner’s identity. The learner can submit once, and progress is not saved before submission. Due dates are advisory. Timed quizzes and uploaded question images are not yet supported for assignments.

The teacher sees delivery status, individual scores and question-level results. Organisation owners and admins see organisation-wide aggregate counts and average scores, with averages withheld until at least five submissions; counts represent assignment recipients rather than distinct learners. An organisation admin cannot inspect a teacher’s individual assignment results. Removing a teacher removes their management access, but their group and its assignment data remain; ownership transfer and admin access to individual records are not implemented.

Sending requires the configured QuizMint account email service and an HTTPS application origin. Assignment mail has a separate 1,000-message-per-day service limit, and requests are rate-limited per teacher and recipient. Keep the page open while sending a batch and retry remaining learners if interrupted. Deployment requires verifying the migrations and a real email delivery path; tests use an in-memory database and mock transport, not a live database or email service.

## Enterprise subscription billing

Enterprise is £29.99/month covering the first five teacher seats, then
£5/month per additional teacher seat (Stripe tiered price
`quizmint_enterprise_seats_monthly_v1`, tax inclusive; Sakarltech is not VAT
registered, so no VAT is added). The organisation owner subscribes from
Organisation billing, choosing a seat count (minimum five, at least the
current members plus pending invitations); checkout quantity equals seats and
Stripe applies the tiers. The server asserts the live price still matches
these terms before creating a session.

Provisioning is webhook-only (`checkout.session.completed`,
`customer.subscription.updated/deleted`, `invoice.paid`,
`invoice.payment_failed` on the existing signed webhook) and idempotent:
`organisation_subscriptions` holds one row per organisation mirroring Stripe
status, seat limit (= subscription quantity), period end and cancellation
flag. Events for unknown organisations are logged and ignored. Owners manage
or cancel through the Stripe billing portal; seat changes made there flow
back through subscription webhooks.

Entitlement: trialing/active subscriptions are entitled; past_due and
canceled keep access until the period ends, then seats and AI revert without
deleting any data. While entitled, invitations and acceptances cannot exceed
the seat limit (pending invitations reserve seats). Organisations without a
subscription keep today's manual pilot behaviour with no seat limit.
Enterprise members generating AI questions for a selected organisation
workspace get unlimited AI; personal generation still uses their own
allowance.

Deployment: apply `drizzle/0014_organisation_subscriptions.sql` (D1) or run
`npm run db:migrate:organisations:namecheap -- --database=YOUR_DATABASE --apply`
(MariaDB, creates the table via `migrations/mariadb/0006_organisation_subscriptions.sql`),
and ensure `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are set in the
server environment with the webhook endpoint subscribed to the events above.
