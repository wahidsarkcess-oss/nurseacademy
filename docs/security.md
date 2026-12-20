# Security

How NurseAcademy protects people's data, and what to check before and after launch.

## How it works

- **Row Level Security everywhere.** Each request for a signed-in person runs as Supabase's `authenticated` role with their user id, so the database decides what they can read and change. Pages and server actions also check roles, but a hidden button is never the only protection.
- **Roles.** New accounts are always students. Only administrators change roles, through an audited database function.
- **Students' records stay theirs.** Students can't read each other's progress, exam attempts, notes, flashcards or skill records. Educators see students only in subjects they're assigned to. The database tests check this.
- **Secrets stay on the server.** Database, storage, AI and payment keys are read only by server code (modules marked `server-only`). The only values sent to the browser are the Supabase URL and anon key, which work only together with Row Level Security.
- **Answer keys.** Practice exam answers live in a separate staff-only table and are revealed only after an attempt is submitted.
- **Payments.** Paid access bought online is switched on only after the server confirms the payment with the provider; see [deployment](deployment.md#4-payments-paystack). The one other way is an administrator giving a plan by hand, which the database allows only for administrators, requires a note for, and records in the audit log; it is never recorded as a payment.
- **Input checks.** Every form and API input is checked on the server with Zod. All SQL is parameterised. Lesson HTML is cleaned on the server before it is stored or shown, and lesson files are checked by their contents, not their names.
- **Rate limits** on sign-in, sign-up, password reset, the AI tutor, checkout, offline sync and other busy actions.
- **Headers.** In production: a Content Security Policy that only allows this site's own scripts, styles, images and connections, HSTS, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and a permissions policy.
- **Audit log** of role changes, content publishing, settings, plan changes and payment problems.
- **Offline data.** Saved lessons and flashcard decks are kept in the browser's IndexedDB, one store per account. Only study content and the person's own pending flashcard answers and lesson completions are stored: never passwords, tokens, notes, exam questions or answer keys. The store is deleted when the person signs out, when another account signs in on the same device, and copies not refreshed for 30 days are removed. The service worker caches only the app's static files and the offline page, never signed-in pages or API answers. Work done offline is checked again on the server when it is sent, and older or conflicting answers can't overwrite newer ones.

Limits to know about:

- Someone who can unlock a person's device and browser while they are still signed in can read what they saved for offline use, as with any website. Signing out removes it.
- The Content Security Policy allows inline scripts, which Next.js needs for page data. A nonce-based policy would be stricter; it can be added later.

## Checklist before launch

- [ ] All Supabase migrations applied in order; Row Level Security is on for every table (`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity;` returns no rows).
- [ ] `NURSEACADEMY_FORCE_DEMO` is not `true` in production. (With it unset, the app refuses to run the demo on a hosting service or with incomplete Supabase settings.)
- [ ] If the AI tutor is on, `AI_DAILY_LIMIT` is set to the most answers a day you are willing to pay for.
- [ ] `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `AI_API_KEY`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET` and `CRON_SECRET` are set only in the host's server settings, and none of them start with `NEXT_PUBLIC_`.
- [ ] No `.env` files or real keys in the repository (`git log -p | grep -iE "sk_live|sk_test|service_role|whsec_"` finds nothing).
- [ ] The `learning-materials` bucket is **private**.
- [ ] "Confirm email" is on, a custom SMTP sender is set, and the site and redirect URLs point only at your domain.
- [ ] The site is served only over HTTPS.
- [ ] Only the people who need it are administrators (Administration > People).
- [ ] Paystack is on test keys until an end-to-end test has passed; the webhook URL is set and signed.
- [ ] Database backups are set up and a restore has been practised.
- [ ] Two-factor sign-in is on for the Supabase, hosting, GitHub and Paystack accounts that run the site.

## Checklist after launch

- [ ] Look through the audit log weekly for unexpected role changes and payment mismatches.
- [ ] Rotate `CRON_SECRET`, the Paystack keys and the AI key if anyone who had them leaves, and at least yearly.
- [ ] Keep dependencies up to date (`npm outdated`, `npm audit`) and apply security releases of Next.js promptly.
- [ ] Remove educators from subjects they no longer teach.
- [ ] Have a qualified reviewer check reference tables and clinical content before removing the *Not yet reviewed* and *Sample* labels.

## Reporting a problem

If you find a security problem, contact the site owner privately rather than opening a public issue.
