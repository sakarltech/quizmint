import assert from 'node:assert';import fs from 'node:fs';
const css=fs.readFileSync('app/ui-rebuild.css','utf8');
assert(css.includes('--qm-purple'));assert(css.includes('.answer:nth-child(1)'));assert(css.includes('▲'));assert(css.includes('.qm-skeleton'));assert(css.includes('prefers-reduced-motion'));
assert(fs.readFileSync('app/layout.tsx','utf8').includes('ui-rebuild.css'));
assert(fs.readFileSync('components/internal-design.tsx','utf8').includes('qm-sidebar-create'));
assert(fs.readFileSync('components/internal-design.tsx','utf8').includes('/organisations'));
assert(fs.readFileSync('app/library/library.tsx','utf8').includes('Templates for busy classrooms'));
assert(fs.readFileSync('app/teacher/ai-builder.tsx','utf8').includes('Free AI questions remaining'));
assert(fs.readFileSync('app/organisations/workspace.tsx','utf8').includes('Assignment completion'));
console.log('ui-rebuild tests pass');
assert(fs.readFileSync('lib/quiz.ts','utf8').includes('early-years'));
assert(fs.readFileSync('app/ui-rebuild.css','utf8').includes('.qm-theme-accessible'));
assert(fs.readFileSync('components/age-theme-picker.tsx','utf8').includes('Who is this quiz for?'));assert(fs.readFileSync('app/teacher/teacher.tsx','utf8').includes('<AgeThemePicker'));assert(fs.readFileSync('app/teacher/ai-builder.tsx','utf8').includes('<AgeThemePicker'));assert(fs.readFileSync('app/teacher/teacher.tsx','utf8').includes('Age group (quiz settings)'));assert(fs.readFileSync('app/api/teacher/route.ts','utf8').includes('setTheme'));
assert(fs.existsSync('drizzle/0015_quiz_theme.sql'));assert(fs.existsSync('migrations/mariadb/0007_quiz_theme.sql'));

// Medium pass
const arenaRoom=fs.readFileSync('app/arena/arena-room.tsx','utf8');
assert(arenaRoom.includes('arena-code-block-lobby')&&arenaRoom.includes('QRCodeSVG')&&arenaRoom.includes('arena-player-chips')&&arenaRoom.includes('arena-host-toolbar')&&arenaRoom.includes('Lobby locked'));
assert(arenaRoom.includes("qm-theme-'+(s?.theme"));
assert(fs.readFileSync('lib/arena.ts','utf8').includes('theme:quizTheme(r.theme)'));
assert(fs.existsSync('drizzle/0016_arena_theme.sql')&&fs.existsSync('migrations/mariadb/0008_arena_theme.sql'));
assert(fs.readFileSync('components/question-report.tsx','utf8').includes('Hardest question'));
assert(fs.readFileSync('app/teacher/teacher.tsx','utf8').includes('<QuestionReport'));
assert(fs.readFileSync('app/organisations/assignments.tsx','utf8').includes('<QuestionReport'));
const home=fs.readFileSync('app/home.tsx','utf8');
assert(home.includes('qm-proof')&&home.includes('no card needed for the free allowance')&&home.includes('£29.99/month covers your first five teachers'));
assert(!/testimonial|trusted by|\d+,000 (teachers|schools|students)/i.test(home),'no invented proof claims');
assert(css.includes('.arena-code-block-lobby>strong')&&css.includes('.qm-question-report-row.is-hardest')&&css.includes('.qm-theme-accessible .arena-option'));
console.log('medium UI pass tests pass');
