# Surveys

Creators can create surveys under `/surveys`. Guest respondents use `/s/<id>` without an account. Surveys are anonymous unless the creator specifies a required, self-reported identifier label. A link can be forwarded and repeat submissions are allowed.

New surveys saved from the editor start as drafts. After reviewing the questions, the creator can copy a private review link; anyone with that link can test the form without recording responses. The link shows the latest saved draft, so reviewers should check again after edits. Only an explicit publish action opens the participant link for responses. Existing surveys retain their previous open/closed status. Treat review links as secrets; they remain usable until the survey is deleted.

Creators can personalise a survey with a logo, cover photo and accent colour. PNG, JPEG and WebP uploads up to 10 MB are resized in the browser. Branding can be changed after responses have been received and appears in the preview and on the respondent link.

Questions support single choice, multiple choice, short text, long text, and a 1–5 rating. Questions are required by default. Single-choice options can continue to the next question, jump forward, or end the survey. Optional unanswered branching questions continue to the next question. The server validates the submitted path and only requires questions shown on that path. Results distinguish skipped and unseen questions.

Questions and identifier settings lock after the first response. Title, description, and closing message remain editable. Duplicate the survey to revise its structure. Creators can close, reopen, or delete surveys. Deletion permanently removes their responses.

Existing QuizMint question documents can be imported; recognised questions with fewer than two options become short-text questions. AI survey drafting uses the existing AI wallet and one question credit per question. Review all imported and generated questions. The dashboard currently lists up to 100 surveys and shows/exports the most recent 1,000 responses for a survey.

The AI document option supports PDF, DOCX, PPTX, TXT, Markdown and CSV up to 8 MB, plus optional creator instructions. It proposes question types and provides review notes and AI-generated source notes for the initial draft; these notes are not a verified citation or saved with the survey. Review questions, suggested options and assumptions against the original before approving. Source documents and instructions are sent to the configured AI provider. The separate fixed-layout import supports Excel. Long text documents are summarised in sections, so verify that important details have not been missed.

Apply `drizzle/0012_surveys.sql` after prior migrations before enabling the feature. Run `node tests/surveys.mjs`, `node tests/api.mjs`, and the TypeScript and build checks to validate changes. Survey replies and any creator-selected identifier are personal data when they identify someone; do not place sensitive information in AI topics.

## Namecheap release

Follow the [production release and migration runbook](namecheap-migration.md#production-release-and-mariadb-migration).
The shared migration command creates the survey tables and applies the creator
account schema used by the survey routes. After restarting, publish a test
survey, submit both branches in a private window, check required fields, and
verify the results and CSV.

To test the survey routes against native SQL, use a disposable MariaDB database
named `quizmint_survey_test` or `quizmint_survey_test_<suffix>`. Run the shared
migration, then run `node tests/surveys.mjs --namecheap` with that database's
connection settings available as environment variables. This test registers
fixture accounts and uses a mocked AI provider.
