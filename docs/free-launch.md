# Launching NurseAcademy for free

This guide puts NurseAcademy online at no cost, with **everything free for every student**. It uses the free plans of Vercel (hosting) and Supabase (database and sign-in). Creating the accounts, accepting their terms and going live are your steps; nothing here happens by itself.

Why everything has to be free: Vercel's terms say "You shall only use the Services under a Hobby plan for your personal or non-commercial use" ([Vercel terms](https://vercel.com/terms), section 4, read on 20 December 2026). Selling Student Pro would be commercial use, which needs a paid Vercel plan. So on the free plan, switch on **Free for everyone** (step 6) and don't take payments.

## What stays free, and the limits

Figures read on 20 December 2026. Check the linked pages before you launch, because plans change.

| Service | Free plan limits that matter here | Source |
| --- | --- | --- |
| Vercel Hobby | Personal or non-commercial use only. First 100 GB of fast data transfer a month. Cron jobs at most once a day, run any time within the scheduled hour. If a limit is exceeded, Vercel can pause the project, and it doesn't resume by itself. | [Terms](https://vercel.com/terms), [fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines), [cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) |
| Supabase Free | 500 MB database, 1 GB file storage, 5 GB egress, 50,000 monthly active users, 2 active projects. **No automatic backups.** Projects are paused after a week of low activity. | [Pricing](https://supabase.com/pricing), [project pausing](https://supabase.com/docs/guides/platform/free-project-pausing) |

NurseAcademy's daily reminder job runs once a day at 17:00 UTC (17:00 in Ghana), which fits the Hobby cron limit. It also reads the database every day, but Supabase doesn't say exactly what counts as activity, so don't count on it to stop a pause. If the project is paused, sign in to Supabase and restore it from the project's page.

These cost money, so leave them off for a free launch:

- **Selling plans** (Paystack or anything else): needs a paid Vercel plan, as above.
- **The AI tutor**: every answer is billed to the owner of the AI key. Leave `AI_PROVIDER` empty and the tutor shows labelled sample conversations instead.
- **A custom domain** such as nurseacademy.com.gh: registering a domain costs money. The free `https://<your-project>.vercel.app` address works.

## 1. Create the Supabase project

1. Sign up at Supabase and create a project on the Free plan. Choose a strong database password and keep it somewhere safe. Pick the region closest to your students; for Ghana, a European region such as London is usually the closest.
2. Apply the migrations in `supabase/migrations/` in name order. **From a phone:** in Supabase, tap **Connect** and copy the **Session pooler** connection string (with your password in it), save it in GitHub under the repository's **Settings > Secrets and variables > Actions** as `SUPABASE_DB_URL`, then run **Actions > Set up database > Run workflow**. That applies the migrations and loads the sample content, so you can skip step 3. **From a computer:** either paste each file into **SQL Editor** and run it, or use the Supabase CLI (`supabase link`, then `supabase db push`). Do **not** run `db/shim/supabase-shim.sql`; it only imitates Supabase for the demo and tests.
3. Optionally load the labelled sample content, from your own computer:
   ```bash
   DATABASE_URL="postgresql://postgres.<ref>:<password>@<host>:6543/postgres" npx tsx scripts/seed-sample-content.ts --yes
   ```
4. In **Authentication > Email Templates**, set the links as the README describes (Confirm signup and Reset password), so sign-in links work.
5. Keep **Confirm email** switched on. Supabase's built-in email sender has a low hourly limit; it is enough to start with, and you can connect your own sender later under **Authentication > SMTP Settings**.

From **Project Settings**, note the project URL, the anon key and the **transaction pooler** connection string (port 6543). You need them in step 3.

## 2. Check the code is ready

On your computer, in the project folder:

```bash
npm ci
npm run check   # type check, lint and tests
npm run build
```

All three should finish without errors.

## 3. Create the Vercel project

1. Sign up at Vercel on the Hobby plan with your GitHub account, then **Add New > Project** and import the `nurseacademy` repository. The defaults (Next.js, `npm run build`) are right.
2. Under **Environment Variables**, add these for Production:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase anon key |
   | `DATABASE_URL` | The transaction pooler connection string (port 6543) |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-project>.vercel.app`, no slash at the end |
   | `CRON_SECRET` | A long random value: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

   Leave `PAYMENT_PROVIDER`, `MANUAL_PAYMENT_INSTRUCTIONS`, `AI_PROVIDER` and `NURSEACADEMY_FORCE_DEMO` unset.
3. Deploy. If any of the three Supabase values is missing, every page shows "not available" and the Vercel log names the missing setting; add it and redeploy. This is on purpose, so a missed setting can never turn the site into the demo.
4. Back in Supabase, set **Authentication > URL Configuration**: Site URL to your Vercel address, and add `https://<your-project>.vercel.app/auth/confirm` to the redirect URLs.

## 4. Make yourself the administrator

1. Open your site, register with your own email and confirm it.
2. In Supabase **SQL Editor**, run:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
3. Sign out and in again. **Administration** now appears in the menu.

## 5. Check the essentials

- Register a second, student account and confirm the email arrives and the link works.
- Open a lesson, mark it complete, and check the dashboard counts it.
- Install the site on a phone (Add to home screen) and open a saved lesson with mobile data off.

## 6. Make everything free

In **Administration > Plans and payments**, under **Free for everyone**, choose **Make everything free** and confirm. Every signed-in account then gets Student Pro access, the Plans page says everything is free, the Plans link leaves the menu, and nothing can be bought. The change is written to the audit log. You can turn it off from the same place later.

## 7. Back up every week

The free Supabase plan keeps no backups for you. Once a week, from your own computer, make a copy as described in [deployment.md, section 5](deployment.md#5-backups-and-recovery), store it somewhere other than Supabase and never in GitHub, because it contains people's personal data. Practise restoring it into a spare project once before you invite students.

## Later: if you want to sell plans

When you're ready to charge for Student Pro, you will need a paid hosting plan (or another host whose free plan allows selling) and a payment account. Turn off **Free for everyone**, then follow [deployment.md, section 4](deployment.md#4-payments-paystack). Those are spending decisions for you to make first.
