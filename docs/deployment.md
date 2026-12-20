# Deploying NurseAcademy

This guide takes NurseAcademy from the repository to a live site. Every step that creates an account, costs money or goes public is the owner's decision; nothing here happens automatically.

The app has two modes:

- **Demo mode** runs with no setup: an in-memory database, sample accounts and sample data. Use it to try the app. Data is lost when the server restarts.
- **Production mode** starts as soon as the three Supabase values below are set. Real accounts, real data, Row Level Security on every table.

If only some of the three values are set, or none are set on a hosting service, the app refuses to run at all: visitors see a short "not available" page and the server log names the missing settings. This stops a missed setting from turning the live site into the demo, whose passwords are published. Fix the settings and redeploy.

## 1. Supabase

Follow **Production setup (Supabase)** in the [README](../README.md): create the project, apply `supabase/migrations/` in name order, set the auth URLs and email templates, set the environment variables, make the first administrator, and (optionally) create the private `learning-materials` bucket.

Before launch, also:

- In **Authentication > Providers > Email**, keep **Confirm email** on and set a minimum password length of at least 8 (the app itself asks for 8 or more with letters and numbers).
- In **Authentication > SMTP Settings**, connect your own email sender. The built-in sender has a low hourly limit and is meant for testing.
- In **Database > Settings**, keep **Enforce SSL** on.
- Never switch off Row Level Security on any table. Every table in the migrations has it on, and the app depends on it.

## 2. Hosting

Any Node.js host that can run `next build` and `next start` (Node 20.9 or newer) works. On Vercel:

1. Import the GitHub repository as a new project. The defaults (framework Next.js, `npm run build`) are right.
2. Add every value from `.env.example` that you use under **Settings > Environment Variables**, for the Production environment. `NEXT_PUBLIC_SITE_URL` must be the final `https://` address with no trailing slash.
3. Use the Supabase **transaction pooler** connection string (port 6543) for `DATABASE_URL`.
4. Deploy, then add your domain under **Settings > Domains** and update `NEXT_PUBLIC_SITE_URL` and the Supabase auth URLs to match it.

On other hosts, run `npm ci && npm run build && npm start` behind HTTPS, and set the same environment variables.

## 3. Daily reminders

`/api/cron/reminders` sends the day's study-plan, flashcard-revision and daily-goal reminders, at most one of each kind per person per day, following each person's notification settings.

- Set `CRON_SECRET` to a long random value. Without it the route refuses every call.
- On Vercel, `vercel.json` already schedules the route daily at 17:00 UTC (17:00 in Ghana). Vercel sends `CRON_SECRET` as a Bearer token by itself.
- On another host, call it once a day from any scheduler:
  ```bash
  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron/reminders
  ```
  Calling it more than once a day is harmless; nobody gets the same reminder twice in a day.

## 4. Payments (Paystack)

Leave `PAYMENT_PROVIDER` empty until you are ready. The Plans page then says payments aren't set up, and no one can buy paid access online.

### Selling Student Pro without a payment gateway

You can launch before you have a Paystack account:

1. Set `MANUAL_PAYMENT_INSTRUCTIONS` to plain text that tells people how to pay you, for example which MoMo number to send the price to and where to send the reference. It appears on the Plans page while `PAYMENT_PROVIDER` is empty. Leave it empty to show nothing.
2. When a payment arrives, check it in your MoMo or bank records first.
3. Sign in as an administrator, open **Administration > Plans and payments**, and use **Give a plan by hand**: the person's account email, the plan, the number of days, and a note such as the MoMo reference and amount.
4. To take a plan back (for example after a refund), use **End plan** in the list of running plans given by hand.

Every grant and ending is written to the audit log with the note and the administrator who did it. Plans given by hand are never recorded as payments, and the database refuses grants from anyone who isn't an administrator.

Paystack Ghana also offers a Starter Business account for people who haven't registered a business. Check Paystack's current requirements before you apply; at the time of writing they were a government ID, a tax identification number and a payout account in the same name, with a limit on how much can be collected before registration is needed.

### Taking payments with Paystack

To take payments online:

1. Open a Paystack account for your business (your decision; Paystack charges a fee per payment).
2. In the Paystack dashboard, under **Settings > API Keys & Webhooks**, copy the **test** secret key into `PAYSTACK_SECRET_KEY` and the webhook signing secret into `PAYSTACK_WEBHOOK_SECRET`. Set `PAYMENT_PROVIDER=paystack`.
3. Set the webhook URL to `https://<your-domain>/api/payments/paystack/webhook`.
4. In NurseAcademy, go to **Administration > Plans and payments** and set the Student Pro price in cedis and how many days one payment covers. Until a price is set, the plan can't be bought.
5. Make test payments with Paystack's test cards and check that the plan turns on only after a successful payment, and stays off after a failed or abandoned one.
6. Only then switch to the live secret key and live webhook secret.

How it is protected:

- The price always comes from the database, never from the browser.
- Paid access is switched on only by a database function that the browser can't call, and only after the server has asked Paystack for the transaction itself and the reference, amount and currency all match the payment record. A mismatch is recorded in the audit log and nothing is switched on.
- The webhook checks Paystack's signature (HMAC-SHA512, five-minute window) and then does the same server-side check; a forged or replayed webhook can't switch on a plan. Each payment can switch on a plan only once.
- The institution plan isn't sold online; arrange it directly.

This integration was built from Paystack's public documentation and tested with simulated responses. **It has not been run against a live Paystack account.** Test it end to end with test keys before taking real money. Hubtel or another gateway can be added later by implementing the `PaymentProvider` interface in `src/server/payments/types.ts`.

## 5. Backups and recovery

Supabase holds all the data, including lesson files in Storage.

- Check what your plan includes under **Database > Backups** in the Supabase dashboard. Paid plans keep daily backups for a number of days, and point-in-time recovery is a paid add-on. Do not rely on the free plan for backups.
- Keep your own copies as well. With the Supabase CLI, from a trusted computer:
  ```bash
  supabase db dump --db-url "$DIRECT_DATABASE_URL" -f backup-schema.sql
  supabase db dump --db-url "$DIRECT_DATABASE_URL" --data-only -f backup-data-$(date +%F).sql
  ```
  Use the **direct** or **session pooler** connection string for dumps, not the transaction pooler. Store the files encrypted, somewhere other than Supabase, and never in GitHub: they contain personal data.
- Lesson files in the `learning-materials` bucket aren't in database dumps. Download them from Storage too if you can't afford to lose them.

To recover:

1. Create a new Supabase project (or use the restore option in **Database > Backups** if your plan has it).
2. Restore the schema and data: `psql "$NEW_DIRECT_DATABASE_URL" -f backup-schema.sql` then `psql "$NEW_DIRECT_DATABASE_URL" -f backup-data-<date>.sql`.
3. Re-create the private Storage bucket and upload the saved lesson files.
4. Repeat the auth settings and email templates from step 1, point the environment variables at the new project and redeploy.
5. Sign in as an administrator and check people, content, a recent payment record and a lesson file.

Practise a restore into a spare project at least once before launch, so you know it works.

## 6. Updating

1. Merge changes into `main` after the checks pass.
2. Apply any new files in `supabase/migrations/` to the Supabase project, in name order, **before** the new version goes live. So far every migration adds to the schema without removing anything the running version uses, so it keeps working while they are applied. Read a new migration before applying it in case that changes.
3. Deploy. Installed copies of the app pick up the new version on their next visit.
