# NurseAcademy

A nursing education platform for students in Ghana: structured subjects and lessons, a study dashboard, practice exams, an AI tutor, clinical skills guides, calculators, references, flashcards, progress analytics, an admin content system, plans and payments, daily reminders and offline use.

> **Sample content.** The subjects, lessons and programme structures shipped with NurseAcademy are **sample material** written to organise and demonstrate the platform. They are **not** an official Ghana Nursing and Midwifery Council (NMC) syllabus, are not approved by any examining body, and practice questions are not official examination papers. Every sample item is labelled in the app. Curriculum mapping is configurable per programme and stays marked *unverified* until an administrator confirms it against an official source.

## Build status

The platform is being built in phases. Only what is listed as done is implemented and tested.

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Project setup, database schema and access rules, sign-in and roles, app layout and design system, student dashboard, demo mode and seed data | **Done** |
| 2 | Learning centre: 30 subjects, modules, lesson reader, bookmarks, notes, progress, search | **Done** |
| 3 | Practice exam simulator and AI tutor | **Done** (the question bank editor comes with the admin system in phase 6) |
| 4 | Clinical skills centre, nursing calculators, reference library | **Done** (the skills and reference editors come with the admin system in phase 6) |
| 5 | Flashcards with spaced repetition, notes workspace, progress analytics | **Done** (platform deck editing comes with the admin system in phase 6) |
| 6 | Admin content system, educator tools, notifications and announcements | **Done** |
| 7 | Offline mode (installable app), plans with demo mode and Paystack checkout, daily reminders, security hardening, full documentation | **Done** (Paystack is built from its documentation and tested with simulated responses, not yet against a live account) |
| + | Plans given by hand by administrators, for payments taken outside the app (for example mobile money) | **Done** |
| + | Offline calculators without signing in, reference tables saved for offline, and a drug infusion rate calculator | **Done** |
| + | Protocol revision lessons, questions and flashcards with cited sources | **Done** (not yet checked by a qualified reviewer) |
| + | Free for everyone: one administrator switch gives every account Student Pro access and stops all selling, plus a free launch guide | **Done** |

### What Phase 1 includes

- **Accounts:** register, email verification, sign in, sign out, forgot and reset password, change password, profile editing, notification preferences, deactivated accounts refused.
- **Roles:** student, educator and administrator. New accounts are always students; only administrators change roles, through an audited database function. Pages check roles on the server and the database enforces Row Level Security on every table, so hiding a button is never the only protection.
- **Layout:** navy and teal design system, desktop sidebar, mobile bottom navigation and drawer, top bar with notification bell and profile menu, loading skeletons, empty and error states, toasts, confirmation dialogs.
- **Dashboard:** overall progress, lessons completed, study streak, minutes studied this week (chart), progress by subject (chart), continue learning, recently viewed, recommended next lessons (Pro lessons marked), study plan with add, complete and delete, and practice exam results. Every figure is read from the database; nothing is made up. Educators see their assigned subjects; administrators see platform totals.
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

So that a missed setting can never turn a live site into the demo, the app refuses to start the demo when only some of the three Supabase settings are present, or when none are present on a hosting service (it recognises Vercel, Netlify, Render, Railway, Fly.io, Cloud Run, Heroku, Koyeb and Cloudflare Pages, and any public `NEXT_PUBLIC_SITE_URL`). Visitors then see a short "not available" page and the server log says which settings are missing. To run the demo on a hosted server on purpose, for example to show it to someone, set `NURSEACADEMY_FORCE_DEMO=true`; never do that on a site with real users, because the demo passwords are published.

## Learning centre

- `/learn` lists published subjects grouped by programme, level and semester, with filters and the reader's own progress.
- `/learn/[subject]` shows the overview, objectives, modules and lessons. Students can add or remove a subject from their list and bookmark it.
- `/learn/[subject]/[lesson]` is the lesson reader: table of contents, previous and next lesson, reading progress and study time saved as you read, mark complete, bookmarks, notes, highlights from selected text, and find-in-lesson.
- `/search` searches subject names, lesson titles and the full text of lessons the reader is allowed to open. Text of locked lessons is never searched for people who cannot open them.
- Lesson HTML is cleaned with an allow-list (`src/server/content/sanitize.ts`) when it is seeded and again when it is shown, so content cannot run scripts.
- Free lessons are open to everyone. Other lessons need Student Pro; the database rules decide this, so locked lesson text is never sent to the browser. Student Pro comes from a paid plan (or a demo plan in demo mode); see [Plans and payments](#plans-and-payments).
- Every subject has at least one sample lesson (41 lessons in all). All are labelled as sample material and are not an official Ghana NMC syllabus.
- Eight of them are protocol revision lessons for topics the licensing examination tests: anaphylaxis and intramuscular adrenaline, burns (cooling, rule of nines, Parkland formula), magnesium sulfate for eclampsia, postpartum haemorrhage (oxytocin, tranexamic acid, the WHO first-response bundle), malaria treatment in Ghana, ORS and zinc, Ghana's immunisation schedule, and the Glasgow Coma Scale (`src/content/sample/lessons-protocols.ts`). Unlike the other lessons these give doses. Each cites its sources (WHO, Ghana Ministry of Health and Ghana Health Service, Resuscitation Council UK, NICE and others) with links, says where sources disagree, and says where a Ghana source could not be checked; all were read on 20 December 2026 and need a qualified reviewer's check before they are called reviewed.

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
   After that, administrators change roles from inside the app under **Administration > People**.
8. **Lesson files (optional):** in Storage, create a **private** bucket named `learning-materials` (or set `STORAGE_BUCKET` to your name), and set `SUPABASE_SERVICE_ROLE_KEY` in the server settings only. Without the key, everything works except uploading lesson files, which the editor says is switched off.

## Practice exams

- `/exams` lists the sample practice exams, a custom exam builder (subject, difficulty, number of questions, question types, optional time limit, shuffled options), unfinished exams, your results history, score trend, and the topics you score lowest and highest in. Figures come only from exams you have actually submitted.
- Question types: single best answer, multiple select, true or false, short answer and clinical scenario.
- `/exams/attempts/[id]` is the exam player while an attempt is open: answers save as you go, questions can be flagged, a navigator shows what is answered, and a timed exam counts down and is submitted automatically at zero. After submission the same page shows the score, the practice pass mark, time taken, scores by topic, and every question with your answer, the correct answer and the explanation. You can filter to wrong or flagged questions, save a question to your workspace, or send it to the AI tutor.
- **Answer keys never reach the browser before submission.** Keys live in a staff-only table. Questions are chosen, shuffled, timed and marked inside database functions (`supabase/migrations/20261213000003_practice_exams.sql`); the time limit is enforced there too, so answers sent after time is up are refused. Keys are returned only for submitted attempts.
- The 147 shipped questions (22 of them on the protocol topics above) and 6 exams are **practice questions written for NurseAcademy**, labelled as such on every page. They are not official examination papers or past questions. Free-plan students get questions in the free subjects; Student Pro opens the rest.

## AI tutor

- `/tutor` answers study questions in five modes: simple explanation, detailed academic, examination preparation, clinical application and quick revision. Suggestions help start common requests: explain a concept or term, revision summary, practice questions, flashcards, step-by-step calculations, clinical scenarios and checking an answer. Conversations are saved per student and can be deleted.
- The provider sits behind one interface (`src/server/ai/`). Set `AI_PROVIDER=anthropic` and `AI_API_KEY` (see `.env.example`); the model defaults to `claude-haiku-5-5`, the lowest-cost current model, and can be changed with `AI_MODEL` (larger models cost many times more per answer). The key is read on the server only. Get an API key from the Anthropic Console; usage is billed by Anthropic to the key's owner.
- On Claude Opus, Sonnet and Fable models, a request the model declines for policy reasons is retried by the API on a suitable model (server-side refusal fallback). Claude Haiku 5.5 has no such fallback, so a declined request shows the plain message below. If the whole chain declines, the student sees a plain message and nothing is saved.
- **Without an AI service** the tutor shows three sample conversations labelled "Sample", and a typed question gets a clear message that it was not sent. A reply is saved only after the AI service has actually answered; failures save nothing.
- Daily allowance per plan (free 5 answers, Student Pro and Institution 100; staff 100), plus a rate limit. Questions are limited to 2,000 characters.
- An app-wide ceiling, `AI_DAILY_LIMIT` (default 200 answers a day across every account), keeps the AI bill bounded. When it is reached, the tutor says it will be back tomorrow and nobody's own allowance is used. `AI_DAILY_LIMIT=0` pauses the tutor.
- The tutor's instructions keep it to study support: it reminds students to check doses and clinical thresholds against current references and local protocols, and it does not make decisions about real patients. A disclaimer is shown on the page.

## Clinical skills centre

- `/skills` lists 15 sample procedure guides, one for each skills category, with search and filters by category and by your own progress. Free guides open for everyone; the rest need Student Pro, and their content is never sent to the browser for free accounts.
- `/skills/[slug]` shows every section: definition, purpose, indications, contraindications and precautions, equipment, preparation, the numbered steps with their rationale, infection prevention, possible complications, documentation, evaluation and references. Each guide has a competency checklist (critical steps marked), practice mode that walks through the steps one at a time, revision questions with explanations, and a bookmark.
- Competency is a self-assessment: learning, practising, then self-assessed competent once every checklist item is ticked. Practice runs are counted. Educators can add a note for students in their subjects through a database function; students cannot write that note themselves.
- Every guide carries a notice that it is educational guidance, not authorisation to perform a procedure: follow your institution's current protocols and practise only under qualified supervision. All guides are labelled sample content and their references say to check the current edition.

## Nursing calculators

- `/calculators` has eleven calculators: tablet dose, liquid medication, IV flow rate (mL/hour), drops per minute, infusion duration, drug infusion rate (a prescribed dose in micrograms or mg per kg per minute or hour, or units per hour, to a pump rate in mL/hour, and back), weight-based dose (with an optional maximum single dose), unit conversions (kilograms, pounds, grams, milligrams, micrograms, litres and millilitres), fluid balance, BMI and percentage.
- The same calculators open at `/tools/calculators` without signing in, and work with no connection once the device has opened that page online (the service worker keeps it, as it keeps the offline page). The page is built once at deploy time, holds no personal data, and every calculation runs on the device.
- Every input is validated, impossible values are refused with a message, and nothing divides by zero. Each result shows the formula, the working steps, the answer with its unit and a short explanation.
- Drop factors are configurable: pick 10, 15, 20 or 60 drops/mL or enter the factor printed on your giving set. Formulas are labelled as standard textbook formulas; institutions may set different rounding or methods.
- A prominent warning says that every medication calculation must be independently checked before clinical use. The formulas live in `src/lib/calculators/` with their own unit tests.

## Reference library

- `/references` holds 21 searchable tables in four groups: vital signs (adult, paediatric, temperature by route), laboratory values (full blood count, electrolytes, renal and liver function, blood glucose, lipids, coagulation, urinalysis), medical terminology (prefixes, suffixes, abbreviations, clinical terms) and medication education (drug classes, actions, cautions and monitoring, with no doses).
- Every table shows the population it applies to, the units, its source and the date it was reviewed. The sample tables have **not** been clinically reviewed, so they show "Not yet reviewed" until an administrator records a review. Laboratory tables say that ranges vary by laboratory and patient, and are not diagnostic thresholds. Medication pages are education, not prescribing instructions.
- Free tables open for everyone; Pro tables show their title and summary only, and their values are left out of search for free accounts.
- Skills and reference tables also appear in the main search at `/search`.

## Flashcards

- `/flashcards` lists 11 sample decks (seven free, four Pro, including a free protocol essentials deck) and your own decks, with search, a filter for decks with cards due, and your due, known and recent review counts. Pro decks show their title and size only to free accounts; their cards are not sent and cannot be studied or rated.
- Study sessions use the SM-2 spaced repetition method: rate each card Again, Hard, Good or Easy (keys 1 to 4, Space to show the answer). Cards you miss come back later in the same session. Each card is scheduled from your own rating history; a card counts as known once it is scheduled three weeks or more ahead. Each session takes due cards first, then up to 20 new ones.
- You can make private decks (up to 100, with up to 500 cards each), add cards one at a time or paste a list (`front | back`, a tab, or `front :: back` on each line), edit and delete cards, and reset your progress on any deck. Nobody else, educators included, can see your own decks or your review history.
- The time you spend on each card (up to two minutes per card) counts towards your study time.

## Notes and bookmarks

- `/notes` gathers every note you have written: notes and highlights made in lessons, and notes you write on their own. Search titles, text, highlights and lesson names, filter by subject, edit in place and delete. Notes from a lesson link back to it and keep that lesson's subject.
- If the same note is open in two places, saving an older copy is refused instead of overwriting the newer one.
- Export downloads your notes (all of them, or the current search) as a Markdown file.
- Your bookmarked lessons, subjects, skills and references are listed beside your notes, and can be removed there.

## Progress

- `/progress` shows the last 7, 30 or 90 days: study time per day and by subject, your streak, lessons completed, practice exam scores over time and by subject, topics below 60% and at 80% or more, flashcard reviews, cards known and due, and your clinical skills self-assessment.
- Every figure is counted from your own records: the activity log, lesson progress, marked exam answers, flashcard reviews and skill records. When there is nothing to count, the page says so instead of showing made-up numbers. A topic needs at least two marked answers before it is called weak or strong.

## Administration and content studio

Pages check roles on the server, and the database checks them again with Row Level Security, so a hidden button is never the only protection. Every change to content, roles and settings is written to the audit log.

- **Administration** (administrators): `/admin` overview, **People** (search, change roles, deactivate, assign educators to subjects), **Announcements**, and the **Audit log**.
- **Content studio** (`/studio`, educators and administrators):
  - **Subjects and lessons:** subjects, modules and lessons with a rich-text editor (headings, lists, tables, links, images), lesson files (PDF, Word, PowerPoint, images; 10 MB each, stored in a private bucket and served only to people allowed to see the lesson), key terms, clinical notes and references.
  - **Question bank:** single answer, multiple answer, true or false, short answer and scenario questions with explanations.
  - **Clinical skills:** steps with rationales and a competency checklist. Checklist items keep their ids, so students' ticks survive edits.
  - **Flashcard collections:** the platform's own decks. Students' personal decks are never shown here.
  - **Reference tables** (administrators only): every table needs a named source and shows *Not yet reviewed* until a qualified reviewer's date is entered.
  - **Students:** educators pick one of their subjects and see each enrolled student's lessons, practice exams and skill checklists in that subject only, and can leave a note on a student's skill practice.
- **Draft, review, published, archived:** educators save drafts and send them for review; only administrators publish or archive. Content that students have used (answered questions, practised skills, studied collections, lessons with progress) can't be deleted; archive it instead, which keeps students' history.
- **Notifications:** students get a notification when a lesson is published in a subject they're enrolled in, when a practice exam is marked, and when an announcement for their audience is first published. Each kind follows the person's notification preferences. Re-publishing never notifies twice.

## Offline use

NurseAcademy can be installed from the browser (Add to home screen or Install app) and works without a connection for what has been saved on the device.

- On a lesson, flashcard deck or reference table, **Save for offline** keeps a copy on this device. Saved items say *Available offline* with the time they were saved, and **Saved for offline** in the profile menu lists them all.
- With no connection, the app opens a lighter offline page: read saved lessons and reference tables, mark lessons complete, review saved flashcard decks, and open the calculators. A banner shows when you're offline and how many changes are waiting.
- When the connection returns, the waiting work is sent and checked again on the server. A lesson completed twice counts once; if a card was reviewed later on another device, the newer review wins; work older than 30 days isn't applied.
- Saved copies are refreshed twice a day while online, removed if you lose access (for example when a Pro plan ends), removed after 30 days without a refresh, and deleted from the device when you sign out or another account signs in.
- Practice exams, the AI tutor and notes need a connection. Exams aren't saved on the device because that would expose answer keys.

The service worker (`public/sw.js`) only stores the app's own static files and the offline page; it never stores signed-in pages or personal data. It is registered in production builds only.

## Plans and payments

- **Plans page** (`/plans`): Free, Student Pro and Institution, what each includes, your current plan and your payments.
- **Demo mode:** start or end a demo Student Pro or Institution plan. It is labelled as a demo and nothing is paid.
- **Production:** with `PAYMENT_PROVIDER=paystack` and keys set, Student Pro can be bought through Paystack. The plan turns on only after the server confirms the payment with Paystack, whether the person returns to the site or Paystack's signed webhook arrives first. Without a provider, the page says payments aren't set up and nothing can be bought. See [docs/deployment.md](docs/deployment.md#4-payments-paystack).
- **Administration > Plans and payments:** set prices (in cedis), how long a payment lasts and what each plan includes, and see recent payments.
- **Free for everyone:** under **Administration > Plans and payments**, an administrator can make everything free. Every signed-in account then gets Student Pro access (institution accounts keep their extra tools), the Plans page says everything is free, the Plans link leaves the menu, and checkout refuses. The database decides this, so the access rules stay in one place, and each switch is written to the audit log. Use it for a free launch: see [docs/free-launch.md](docs/free-launch.md).
- **Plans given by hand:** while online payments aren't set up (for example before you have a Paystack account), people can pay you another way, such as mobile money, and an administrator gives them the plan under **Administration > Plans and payments > Give a plan by hand**. Enter the account's email, the plan, the number of days and a note such as the MoMo reference. Extra days are added after any time the person already has, and a plan given by hand can be ended early. Only administrators can do this (the database checks it, not just the page), each grant and ending is written to the audit log with its note, and nothing is recorded as a payment. Set `MANUAL_PAYMENT_INSTRUCTIONS` to tell people on the Plans page how to pay you; see [docs/deployment.md](docs/deployment.md#4-payments-paystack).

## Reminders

A daily job (`/api/cron/reminders`, protected by `CRON_SECRET`) sends each student at most one of each: study-plan tasks due today, flashcards due for revision, and a nudge when they're under their daily study goal. Each follows the person's notification settings. See [docs/deployment.md](docs/deployment.md#3-daily-reminders).

## How data access works

All reads and writes go through parameterised SQL. For a signed-in person, each request runs in a transaction that switches to Supabase's `authenticated` role with their user id in `request.jwt.claims`, exactly as Supabase's own API does, so **Row Level Security decides what each person can see and change**. Server code uses owner rights only for system work (seeding, rate limits, reminders and switching on a plan after a payment has been verified). Answer keys live in a separate staff-only table; lesson bodies are separate from lesson titles so free-plan students see locked Pro lessons without their content.

## Testing

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # unit and database tests (Vitest, in-process PostgreSQL)
npm run build       # production build
npm run test:e2e    # browser tests (Playwright; run `npx playwright install chromium` once)
```

The database tests check the access rules directly: students cannot see each other's records or change their own role, educators see only students in their subjects, drafts stay hidden, answer keys stay with staff, free-plan students cannot read Pro lesson bodies, Pro skills and reference tables or Pro flashcards, students cannot write educator notes on their own skill records, personal decks and notes stay private, and so on.

To run the same database tests on a real PostgreSQL server, point `TEST_DATABASE_URL` at a disposable server (each test file creates its own new database there):

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npx vitest run tests/db
scripts/check-migrations-postgres.sh   # applies migrations and sample content to TEST_DATABASE_URL
```

GitHub Actions (`.github/workflows/ci.yml`) runs type checks, lint, unit tests, the build, Playwright on desktop and mobile viewports, and the database tests on PostgreSQL 16.

The browser tests in `tests/e2e/` cover sign-in, the dashboard, the offline calculators, saving a reference table for offline use, a protocol lesson and the free for everyone switch, each on a desktop and a phone-sized screen (24 tests in all).

## Project layout

```
supabase/migrations/   schema, access rules (Row Level Security), functions
db/shim/               Supabase stand-in for demo mode and tests only
src/app/               pages and routes (Next.js App Router)
src/components/        ui (design system), shell (layout), feature components
src/server/            env, database drivers, auth, services, server actions, security
src/content/sample/    labelled sample subjects, lessons, questions, tutor conversations, skills, reference tables and flashcard decks
src/server/ai/         AI tutor provider interface, Anthropic provider, tutor instructions
src/lib/               shared validation and pure helpers, including the nursing calculators, the flashcard scheduler and the offline store
src/server/payments/   payment provider interface and Paystack
public/sw.js           service worker (static files and the offline page only)
docs/                  deployment, security and launch guides
tests/                 unit, database and end-to-end tests
scripts/               seeding and migration checks
```

## Deployment, security and launch

- [docs/free-launch.md](docs/free-launch.md): putting NurseAcademy online for free, with everything free for students (Vercel Hobby and Supabase Free).
- [docs/deployment.md](docs/deployment.md): Supabase, hosting, daily reminders, Paystack, backups and recovery, updating.
- [docs/security.md](docs/security.md): how data is protected, and security checklists for before and after launch.
- [docs/launch-checklist.md](docs/launch-checklist.md): everything to do before going live, in order.

Choosing a host, creating accounts and any spending are the owner's decisions.

## Disclaimer

NurseAcademy is a study aid. It does not replace an accredited curriculum, lecturers, or supervised clinical practice. Clinical information must always be checked against current institutional protocols and qualified supervision.
