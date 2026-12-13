# NurseAcademy

A nursing education platform for students in Ghana: structured subjects and lessons, a study dashboard, and (in later phases) practice exams, clinical skills guides, calculators, references, flashcards, an AI tutor, an admin content system and offline use.

> **Sample content.** The subjects, lessons and programme structures shipped with NurseAcademy are **sample material** written to organise and demonstrate the platform. They are **not** an official Ghana Nursing and Midwifery Council (NMC) syllabus, are not approved by any examining body, and practice questions are not official examination papers. Every sample item is labelled in the app. Curriculum mapping is configurable per programme and stays marked *unverified* until an administrator confirms it against an official source.

## Build status

The platform is being built in phases. Only what is listed as done is implemented and tested.

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Project setup, database schema and access rules, sign-in and roles, app layout and design system, student dashboard, demo mode and seed data | **Done** |
| 2 | Learning centre: 30 subjects, modules, lesson reader, bookmarks, notes, progress, search | **Done** (offline download comes in phase 7) |
| 3 | Practice exam simulator and AI tutor | Planned |
| 4 | Clinical skills centre, nursing calculators, reference library | Planned |
| 5 | Flashcards with spaced repetition, notes workspace, analytics | Planned |
| 6 | Admin content system, notifications and announcements | Planned |
| 7 | Offline mode (PWA), subscriptions demo and payment gateway hooks, security hardening, full documentation | Planned |

### What Phase 1 includes

- **Accounts:** register, email verification, sign in, sign out, forgot and reset password, change password, profile editing, notification preferences, deactivated accounts refused.
- **Roles:** student, educator and administrator. New accounts are always students; only administrators change roles, through an audited database function. Pages check roles on the server and the database enforces Row Level Security on every table, so hiding a button is never the only protection.
- **Layout:** navy and teal design system, desktop sidebar, mobile bottom navigation and drawer, top bar with notification bell and profile menu, loading skeletons, empty and error states, toasts, confirmation dialogs.
- **Dashboard:** overall progress, lessons completed, study streak, minutes studied this week (chart), progress by subject (chart), continue learning, recently viewed, recommended next lessons (Pro lessons marked), study plan with add, complete and delete, and practice exam results (empty until Phase 3). Every figure is read from the database; nothing is made up. Educators see their assigned subjects; administrators see platform totals.
- **Notifications:** list, unread filter, mark read, mark all read, delete, plus published announcements.
- **Security basics:** server-side validation with Zod, rate limiting on sign-in, sign-up and password flows, security headers, safe redirects, no secrets in browser code.

## Quick start (demo mode)

Requirements: Node.js 20.9 or later (22 recommended).

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no Supabase settings the app runs in **demo mode**: an in-process PostgreSQL database (PGlite) is created at start-up with the same migrations and access rules as production, the sample content and three demo accounts. A yellow **DEMO MODE** banner shows on every page. Data resets when the server restarts, and no emails are sent: verification and reset links are shown on screen, labelled as demo.

| Role | Email | Password |
| --- | --- | --- |
| Student | `student.demo@example.com` | `DemoStudent#2026` |
| Educator | `educator.demo@example.com` | `DemoEducator#2026` |
| Administrator | `admin.demo@example.com` | `DemoAdmin#2026` |

The sign-in page has one-click buttons for each. These accounts exist only in demo mode. The demo student's dashboard figures come from demo study records and are labelled as such.

Demo mode keeps data in the memory of one server process, so use it on a single server (for example `npm run build && npm start`), not on a serverless host with many instances.

## Learning centre

- `/learn` lists published subjects grouped by programme, level and semester, with filters and the reader's own progress.
- `/learn/[subject]` shows the overview, objectives, modules and lessons. Students can add or remove a subject from their list and bookmark it.
- `/learn/[subject]/[lesson]` is the lesson reader: table of contents, previous and next lesson, reading progress and study time saved as you read, mark complete, bookmarks, notes, highlights from selected text, and find-in-lesson.
- `/search` searches subject names, lesson titles and the full text of lessons the reader is allowed to open. Text of locked lessons is never searched for people who cannot open them.
- Lesson HTML is cleaned with an allow-list (`src/server/content/sanitize.ts`) when it is seeded and again when it is shown, so content cannot run scripts.
- Free lessons are open to everyone. Other lessons need Student Pro; the database rules decide this, so locked lesson text is never sent to the browser. Plans and payments arrive in phase 7, so until then Pro access exists only for accounts given an active subscription row by an administrator.
- Every subject has at least one sample lesson (33 lessons in all). All are labelled as sample material and are not an official Ghana NMC syllabus.

## Production setup (Supabase)

1. **Create a Supabase project** (this is your decision and may involve a paid plan).
2. **Apply the migrations** in `supabase/migrations/` in name order, either with the Supabase CLI (`supabase link` then `supabase db push`) or by pasting each file into the SQL editor. Do **not** run `db/shim/supabase-shim.sql` on Supabase; it only imitates Supabase for demo mode and tests.
3. **Optionally load the sample content** (labelled as sample):
   ```bash
   DATABASE_URL="postgresql://postgres.<ref>:<password>@<host>:6543/postgres" npx tsx scripts/seed-sample-content.ts --yes
   ```
4. **Auth settings** (Authentication > URL configuration): set the Site URL to your domain and add `https://<your-domain>/auth/confirm` to the redirect URLs. Keep "Confirm email" switched on.
5. **Email templates** (Authentication > Email templates), so links work with server-side sign-in:
   - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dashboard`
   - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`
   Configure a custom SMTP sender before launch; Supabase's built-in sender is rate-limited.
6. **Environment variables:** copy `.env.example` to `.env.local` (or your host's settings) and fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DATABASE_URL` (transaction pooler, port 6543) and `NEXT_PUBLIC_SITE_URL`. When all three Supabase values are present the app runs in production mode. Never commit these values.
7. **First administrator:** register normally, verify the email, then in the SQL editor run
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
   After that, administrators change roles from inside the app (admin screens arrive in Phase 6).

### How data access works

All reads and writes go through parameterised SQL. For a signed-in person, each request runs in a transaction that switches to Supabase's `authenticated` role with their user id in `request.jwt.claims`, exactly as Supabase's own API does, so **Row Level Security decides what each person can see and change**. Server code uses owner rights only for system work (seeding, rate limits and, later, verified payments). Answer keys live in a separate staff-only table; lesson bodies are separate from lesson titles so free-plan students see locked Pro lessons without their content.

## Testing

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # unit and database tests (Vitest, in-process PostgreSQL)
npm run build       # production build
npm run test:e2e    # browser tests (Playwright; run `npx playwright install chromium` once)
```

The database tests check the access rules directly: students cannot see each other's records or change their own role, educators see only students in their subjects, drafts stay hidden, answer keys stay with staff, free-plan students cannot read Pro lesson bodies, and so on.

To run the same database tests on a real PostgreSQL server, point `TEST_DATABASE_URL` at a disposable server (each test file creates its own new database there):

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npx vitest run tests/db
scripts/check-migrations-postgres.sh   # applies migrations and sample content to TEST_DATABASE_URL
```

GitHub Actions (`.github/workflows/ci.yml`) runs type checks, lint, unit tests, the build, Playwright on desktop and mobile viewports, and the database tests on PostgreSQL 16.

## Project layout

```
supabase/migrations/   schema, access rules (Row Level Security), functions
db/shim/               Supabase stand-in for demo mode and tests only
src/app/               pages and routes (Next.js App Router)
src/components/        ui (design system), shell (layout), feature components
src/server/            env, database drivers, auth, services, server actions, security
src/content/sample/    labelled sample subjects and lessons
src/lib/               shared validation and pure helpers
tests/                 unit, database and end-to-end tests
scripts/               seeding and migration checks
```

## Deployment

Any Node.js host that runs `next start` works. On Vercel or similar, set the environment variables from `.env.example`, use the Supabase transaction pooler URL for `DATABASE_URL`, and set `NEXT_PUBLIC_SITE_URL` to the live domain. Choosing a host, creating accounts and any spending are the owner's decisions. Fuller deployment, security and launch checklists arrive in Phase 7.

## Disclaimer

NurseAcademy is a study aid. It does not replace an accredited curriculum, lecturers, or supervised clinical practice. Clinical information must always be checked against current institutional protocols and qualified supervision.
