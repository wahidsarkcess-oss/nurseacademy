# Production launch checklist

Work through this in order. Each item that opens an account, costs money or goes public is the owner's decision.

## Accounts and setup
- [ ] Supabase project created, migrations applied, auth settings and email templates set ([deployment](deployment.md#1-supabase)).
- [ ] Host chosen, environment variables set, site deployed over HTTPS on your domain ([deployment](deployment.md#2-hosting)).
- [ ] First administrator created; other staff given the educator role and assigned their subjects.
- [ ] Custom email sender working: a test sign-up receives the confirmation email and the link signs in.
- [ ] Password reset tested end to end.

## Content
- [ ] Sample subjects, lessons, questions, skills, reference tables and flashcards reviewed. Keep the *Sample* label on anything that hasn't been checked, and don't describe it as an official Ghana NMC syllabus or past paper.
- [ ] Programme curriculum mappings checked against official sources before they are marked verified.
- [ ] Reference tables reviewed by a qualified person, with the reviewer and date entered.
- [ ] Free and Student Pro content split decided.

## Features
- [ ] AI tutor: either `AI_PROVIDER` and `AI_API_KEY` set and a test question answered, or left off (the tutor then shows its labelled sample mode).
- [ ] Reminders: `CRON_SECRET` set and the cron job runs once a day ([deployment](deployment.md#3-daily-reminders)).
- [ ] Free launch on a free hosting plan: **Free for everyone** switched on in Administration > Plans and payments, and no payments taken ([free launch guide](free-launch.md)).
- [ ] Payments: either left off (optionally with `MANUAL_PAYMENT_INSTRUCTIONS` set and plans given by hand), or Paystack tested end to end with test keys, a price set, then switched to live keys ([deployment](deployment.md#4-payments-paystack)).
- [ ] Offline: on a phone, install the app from the browser, save a lesson and a deck, switch to airplane mode, read the lesson, review some cards, mark the lesson complete, reconnect, and check that Progress shows the work.

## Safety and recovery
- [ ] [Security checklist](security.md#checklist-before-launch) done.
- [ ] Backups in place and a restore practised ([deployment](deployment.md#5-backups-and-recovery)).
- [ ] Privacy notice and terms of use written for your institution or business, and linked where people sign up. (NurseAcademy doesn't include legal text; get advice for Ghana's Data Protection Act.)

## Launch day
- [ ] Sign up as a new student on a phone and a computer, take a lesson, a practice exam and a flashcard session.
- [ ] Check the dashboard and progress figures match what you did.
- [ ] Watch the host's logs and the audit log for errors for the first few days.
