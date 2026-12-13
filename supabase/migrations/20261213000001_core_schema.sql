-- NurseAcademy core schema
-- Runs on Supabase (Postgres 15+). Tables live in the public schema and every
-- table has Row Level Security enabled in the next migration.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.content_status as enum ('draft', 'review', 'published', 'archived');
create type public.question_type as enum ('single', 'multiple', 'true_false', 'short_answer', 'scenario');
create type public.difficulty_level as enum ('easy', 'medium', 'hard');
create type public.progress_status as enum ('not_started', 'in_progress', 'completed');
create type public.attempt_status as enum ('in_progress', 'submitted', 'expired');
create type public.subscription_plan as enum ('free', 'pro', 'institution');
create type public.subscription_status as enum ('active', 'trialing', 'past_due', 'cancelled', 'expired', 'demo');
create type public.payment_status as enum ('pending', 'verified', 'failed', 'refunded');
create type public.bookmark_kind as enum ('lesson', 'question', 'flashcard', 'skill', 'reference', 'subject');

-- Shared trigger to keep updated_at current.
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- People and roles
-- ---------------------------------------------------------------------------
create table public.roles (
  id text primary key check (id in ('student', 'educator', 'admin')),
  name text not null,
  description text not null default ''
);

insert into public.roles (id, name, description) values
  ('student', 'Student', 'Studies lessons, takes exams and tracks their own progress.'),
  ('educator', 'Educator', 'Manages assigned learning content and reviews permitted student performance.'),
  ('admin', 'Administrator', 'Manages users, content, examinations and platform settings.');

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 200),
  country text not null default 'Ghana',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.programmes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 2 and 32),
  name text not null check (char_length(name) between 2 and 200),
  description text not null default '',
  -- Curriculum mapping is configurable per programme. verified=false means the
  -- mapping has not been checked against an official syllabus.
  curriculum_source text not null default '',
  curriculum_verified boolean not null default false,
  is_sample boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.academic_levels (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references public.programmes (id) on delete cascade,
  name text not null,
  ordinal int not null check (ordinal between 1 and 10),
  unique (programme_id, ordinal)
);

create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  academic_level_id uuid not null references public.academic_levels (id) on delete cascade,
  name text not null,
  ordinal int not null check (ordinal between 1 and 4),
  unique (academic_level_id, ordinal)
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null default '' check (char_length(full_name) <= 120),
  role text not null default 'student' references public.roles (id),
  programme_id uuid references public.programmes (id) on delete set null,
  academic_level_id uuid references public.academic_levels (id) on delete set null,
  institution_id uuid references public.institutions (id) on delete set null,
  institution_name text not null default '' check (char_length(institution_name) <= 200),
  bio text not null default '' check (char_length(bio) <= 1000),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  daily_goal_minutes int not null default 30 check (daily_goal_minutes between 5 and 600),
  daily_card_goal int not null default 20 check (daily_card_goal between 1 and 500),
  notification_prefs jsonb not null default
    '{"new_lessons": true, "study_reminders": true, "exam_results": true, "announcements": true, "learning_goals": true, "revision_reminders": true}'::jsonb,
  is_active boolean not null default true,
  is_demo boolean not null default false,
  last_active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);
create index profiles_institution_idx on public.profiles (institution_id);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Learning content: Programme > Level > Semester > Subject > Module > Lesson > Activity
-- ---------------------------------------------------------------------------
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 2 and 160),
  code text not null default '' check (char_length(code) <= 32),
  category text not null default 'Core nursing',
  summary text not null default '' check (char_length(summary) <= 500),
  overview text not null default '',
  objectives text[] not null default '{}',
  icon text not null default 'book-open',
  semester_id uuid references public.semesters (id) on delete set null,
  related_slugs text[] not null default '{}',
  "references" jsonb not null default '[]'::jsonb,
  status public.content_status not null default 'draft',
  is_free boolean not null default false,
  is_sample boolean not null default false,
  sort_order int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index subjects_status_idx on public.subjects (status, sort_order);
create index subjects_semester_idx on public.subjects (semester_id);
create trigger subjects_touch before update on public.subjects
  for each row execute function public.touch_updated_at();

-- Which educators manage which subjects.
create table public.subject_educators (
  subject_id uuid not null references public.subjects (id) on delete cascade,
  educator_id uuid not null references public.profiles (id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (subject_id, educator_id)
);
create index subject_educators_educator_idx on public.subject_educators (educator_id);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 160),
  description text not null default '',
  sort_order int not null default 0,
  status public.content_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index modules_subject_idx on public.modules (subject_id, sort_order);
create trigger modules_touch before update on public.modules
  for each row execute function public.touch_updated_at();

-- Lesson metadata is visible to every signed-in user so locked lessons can be listed.
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 2 and 200),
  summary text not null default '' check (char_length(summary) <= 600),
  estimated_minutes int not null default 10 check (estimated_minutes between 1 and 600),
  sort_order int not null default 0,
  status public.content_status not null default 'draft',
  is_free boolean not null default false,
  is_sample boolean not null default false,
  version int not null default 1,
  created_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_id, slug)
);
create index lessons_module_idx on public.lessons (module_id, sort_order);
create index lessons_subject_idx on public.lessons (subject_id, status);
create trigger lessons_touch before update on public.lessons
  for each row execute function public.touch_updated_at();

-- Lesson bodies are separate so access to full content can follow the plan's entitlements.
create table public.lesson_bodies (
  lesson_id uuid primary key references public.lessons (id) on delete cascade,
  content_html text not null default '',
  key_definitions jsonb not null default '[]'::jsonb,   -- [{term, definition}]
  concepts jsonb not null default '[]'::jsonb,          -- [{title, body}]
  nursing_theories jsonb not null default '[]'::jsonb,  -- [{name, summary}]
  clinical_applications text not null default '',
  revision_notes text not null default '',
  "references" jsonb not null default '[]'::jsonb,      -- [{title, publisher, year, url}]
  search_text text not null default '',
  updated_at timestamptz not null default now()
);
create index lesson_bodies_search_idx on public.lesson_bodies
  using gin (to_tsvector('english', search_text));
create trigger lesson_bodies_touch before update on public.lesson_bodies
  for each row execute function public.touch_updated_at();

create table public.learning_activities (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  kind text not null check (kind in ('reading', 'reflection', 'case_study', 'quiz', 'practice')),
  title text not null,
  body text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index learning_activities_lesson_idx on public.learning_activities (lesson_id, sort_order);

create table public.enrolments (
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  primary key (user_id, subject_id)
);
create index enrolments_subject_idx on public.enrolments (subject_id);

create table public.lesson_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  status public.progress_status not null default 'in_progress',
  progress_pct int not null default 0 check (progress_pct between 0 and 100),
  time_spent_seconds int not null default 0 check (time_spent_seconds >= 0),
  last_viewed_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index lesson_progress_user_idx on public.lesson_progress (user_id, last_viewed_at desc);
create index lesson_progress_subject_idx on public.lesson_progress (user_id, subject_id);

-- Every recorded study action. Streaks, weekly activity and time studied are
-- calculated from these rows only, never invented.
create table public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('lesson_view', 'lesson_complete', 'exam_submit', 'flashcard_review', 'skill_practice', 'note', 'tutor')),
  subject_id uuid references public.subjects (id) on delete set null,
  ref_id uuid,
  seconds int not null default 0 check (seconds between 0 and 14400),
  occurred_at timestamptz not null default now()
);
create index activity_log_user_idx on public.activity_log (user_id, occurred_at desc);

create table public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  subject_id uuid references public.subjects (id) on delete set null,
  due_on date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index study_tasks_user_idx on public.study_tasks (user_id, done_at, due_on);

-- ---------------------------------------------------------------------------
-- Question bank and examinations
-- ---------------------------------------------------------------------------
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  topic text not null default '' check (char_length(topic) <= 160),
  type public.question_type not null,
  difficulty public.difficulty_level not null default 'medium',
  stem text not null check (char_length(stem) between 5 and 4000),
  scenario text not null default '',
  status public.content_status not null default 'draft',
  is_free boolean not null default false,
  is_sample boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index questions_subject_idx on public.questions (subject_id, status, difficulty);
create trigger questions_touch before update on public.questions
  for each row execute function public.touch_updated_at();

-- Options carry no correctness flag: answers live in question_keys.
create table public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 1000),
  sort_order int not null default 0
);
create index question_options_question_idx on public.question_options (question_id, sort_order);

-- Answer keys are hidden from students. They are read only by staff and by
-- the marking functions, which run after an attempt is submitted.
create table public.question_keys (
  question_id uuid primary key references public.questions (id) on delete cascade,
  correct_option_ids uuid[] not null default '{}',
  accepted_answers text[] not null default '{}',  -- short answer: accepted words/phrases
  explanation text not null default '',
  updated_at timestamptz not null default now()
);

create table public.examinations (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 200),
  description text not null default '',
  subject_id uuid references public.subjects (id) on delete cascade,  -- null = mixed subjects
  question_count int not null default 20 check (question_count between 1 and 200),
  time_limit_minutes int check (time_limit_minutes is null or time_limit_minutes between 1 and 600),
  difficulty public.difficulty_level,                                 -- null = any difficulty
  randomise_questions boolean not null default true,
  randomise_options boolean not null default true,
  pass_mark int not null default 50 check (pass_mark between 0 and 100),
  status public.content_status not null default 'draft',
  is_free boolean not null default false,
  is_sample boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger examinations_touch before update on public.examinations
  for each row execute function public.touch_updated_at();

create table public.examination_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  examination_id uuid references public.examinations (id) on delete set null,
  title text not null,
  config jsonb not null default '{}'::jsonb,
  question_ids uuid[] not null,
  option_order jsonb not null default '{}'::jsonb,   -- {question_id: [option ids in display order]}
  time_limit_seconds int,
  status public.attempt_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  time_taken_seconds int,
  score numeric(8, 2),
  max_score numeric(8, 2),
  percentage numeric(5, 2),
  topic_breakdown jsonb not null default '[]'::jsonb
);
create index examination_attempts_user_idx on public.examination_attempts (user_id, started_at desc);

create table public.examination_answers (
  attempt_id uuid not null references public.examination_attempts (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  selected_option_ids uuid[] not null default '{}',
  text_answer text not null default '' check (char_length(text_answer) <= 4000),
  flagged boolean not null default false,
  is_correct boolean,
  score numeric(6, 2),
  answered_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table public.saved_questions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

-- ---------------------------------------------------------------------------
-- Flashcards
-- ---------------------------------------------------------------------------
create table public.flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete cascade,     -- null = platform collection
  subject_id uuid references public.subjects (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '',
  status public.content_status not null default 'draft',
  is_free boolean not null default false,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index flashcard_decks_owner_idx on public.flashcard_decks (owner_id);
create trigger flashcard_decks_touch before update on public.flashcard_decks
  for each row execute function public.touch_updated_at();

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null references public.flashcard_decks (id) on delete cascade,
  front text not null check (char_length(front) between 1 and 2000),
  back text not null check (char_length(back) between 1 and 4000),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index flashcards_deck_idx on public.flashcards (deck_id, sort_order);
create trigger flashcards_touch before update on public.flashcards
  for each row execute function public.touch_updated_at();

-- One scheduling row per user per card (SM-2 style spaced repetition).
create table public.flashcard_reviews (
  user_id uuid not null references public.profiles (id) on delete cascade,
  flashcard_id uuid not null references public.flashcards (id) on delete cascade,
  ease numeric(4, 2) not null default 2.5 check (ease between 1.3 and 3.5),
  interval_days int not null default 0 check (interval_days >= 0),
  repetitions int not null default 0 check (repetitions >= 0),
  lapses int not null default 0 check (lapses >= 0),
  last_grade int check (last_grade between 0 and 5),
  known boolean not null default false,
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  primary key (user_id, flashcard_id)
);
create index flashcard_reviews_due_idx on public.flashcard_reviews (user_id, due_at);

-- ---------------------------------------------------------------------------
-- Clinical skills
-- ---------------------------------------------------------------------------
create table public.clinical_skills (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  category text not null,
  definition text not null default '',
  purpose text not null default '',
  indications text[] not null default '{}',
  contraindications text[] not null default '{}',
  equipment text[] not null default '{}',
  preparation text[] not null default '{}',
  steps jsonb not null default '[]'::jsonb,                 -- [{step, rationale}]
  infection_prevention text[] not null default '{}',
  complications text[] not null default '{}',
  documentation text not null default '',
  evaluation text not null default '',
  "references" jsonb not null default '[]'::jsonb,
  subject_id uuid references public.subjects (id) on delete set null,
  status public.content_status not null default 'draft',
  is_free boolean not null default false,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger clinical_skills_touch before update on public.clinical_skills
  for each row execute function public.touch_updated_at();

create table public.skill_checklists (
  id uuid primary key default gen_random_uuid(),
  skill_id uuid not null references public.clinical_skills (id) on delete cascade,
  title text not null default 'Competency checklist',
  items jsonb not null default '[]'::jsonb,                 -- [{id, text, critical}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index skill_checklists_skill_idx on public.skill_checklists (skill_id);

create table public.skill_competencies (
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill_id uuid not null references public.clinical_skills (id) on delete cascade,
  checked_items text[] not null default '{}',
  practice_count int not null default 0 check (practice_count >= 0),
  status text not null default 'learning' check (status in ('learning', 'practising', 'self_assessed_competent')),
  educator_note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, skill_id)
);

-- ---------------------------------------------------------------------------
-- Reference library
-- ---------------------------------------------------------------------------
create table public.medical_references (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category text not null check (category in ('vital_signs', 'laboratory', 'terminology', 'medication')),
  subcategory text not null default '',
  title text not null,
  summary text not null default '',
  -- Rows such as [{name, value, unit, population, note}] or [{term, meaning}]
  entries jsonb not null default '[]'::jsonb,
  population text not null default '',
  source text not null default '',
  source_url text check (source_url is null or source_url ~ '^https://'),
  reviewed_on date,
  caution text not null default '',
  status public.content_status not null default 'draft',
  is_free boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index medical_references_category_idx on public.medical_references (category, status);
create trigger medical_references_touch before update on public.medical_references
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Personal study workspace
-- ---------------------------------------------------------------------------
create table public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid references public.subjects (id) on delete set null,
  lesson_id uuid references public.lessons (id) on delete set null,
  title text not null default '' check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 20000),
  highlight text check (highlight is null or char_length(highlight) <= 2000),
  revision int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index study_notes_user_idx on public.study_notes (user_id, updated_at desc);

create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.bookmark_kind not null,
  ref_id uuid not null,
  title text not null default '' check (char_length(title) <= 240),
  href text not null default '' check (href = '' or href ~ '^/'),
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref_id)
);
create index bookmarks_user_idx on public.bookmarks (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Notifications and announcements
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('new_lessons', 'study_reminders', 'exam_results', 'announcements', 'learning_goals', 'revision_reminders')),
  title text not null check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 2000),
  link text not null default '' check (link = '' or link ~ '^/'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 200),
  body text not null default '' check (char_length(body) <= 5000),
  audience text not null default 'all' check (audience in ('all', 'student', 'educator')),
  status public.content_status not null default 'draft',
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger announcements_touch before update on public.announcements
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Plans, subscriptions and payments
-- ---------------------------------------------------------------------------
create table public.plan_entitlements (
  plan public.subscription_plan primary key,
  name text not null,
  price_minor int not null default 0 check (price_minor >= 0),  -- in pesewas
  currency text not null default 'GHS',
  entitlements jsonb not null default '{}'::jsonb
);

insert into public.plan_entitlements (plan, name, price_minor, entitlements) values
  ('free', 'Free', 0, '{"full_content": false, "full_exams": false, "ai_tutor_daily": 5, "advanced_analytics": false, "downloads": false, "institution_tools": false}'),
  ('pro', 'Student Pro', 0, '{"full_content": true, "full_exams": true, "ai_tutor_daily": 100, "advanced_analytics": true, "downloads": true, "institution_tools": false}'),
  ('institution', 'Institution', 0, '{"full_content": true, "full_exams": true, "ai_tutor_daily": 100, "advanced_analytics": true, "downloads": true, "institution_tools": true}');

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  institution_id uuid references public.institutions (id) on delete cascade,
  plan public.subscription_plan not null,
  status public.subscription_status not null,
  provider text not null default 'none',
  provider_reference text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_id is not null or institution_id is not null)
);
create index subscriptions_user_idx on public.subscriptions (user_id, status);
create trigger subscriptions_touch before update on public.subscriptions
  for each row execute function public.touch_updated_at();

create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  provider text not null,
  reference text not null,
  plan public.subscription_plan not null,
  amount_minor int not null check (amount_minor >= 0),
  currency text not null default 'GHS',
  status public.payment_status not null default 'pending',
  provider_response jsonb not null default '{}'::jsonb,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, reference)
);
create index payment_records_user_idx on public.payment_records (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Administration
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create table public.app_settings (
  key text primary key check (key ~ '^[a-z_]+$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value) values
  ('drop_factors', '{"standard": [10, 15, 20], "micro": [60], "default": 20}'),
  ('curriculum_notice', '"Curriculum mapping in NurseAcademy is configurable and has not been verified against any official Nursing and Midwifery Council of Ghana syllabus unless marked verified."');

-- Simple fixed-window counter used to rate limit sensitive endpoints.
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);
