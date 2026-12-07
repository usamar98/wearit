# Supabase, account access and private data

## Local setup

WearIt ships Supabase migrations and a local CLI configuration. Start Docker Desktop, install the Supabase CLI, and from the repository root run:

```sh
supabase start
supabase migration list --local
supabase status
```

Use the reported local project URL and publishable key in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Put the local secret key in the server-only `SUPABASE_SECRET_KEY`. The CLI's local legacy anon and service-role keys are supported as values if the pinned local stack exposes those instead. Set `NEXT_PUBLIC_APP_URL=http://localhost:3000` and restart Next.js. For a disposable local instance, `supabase db reset --local` rebuilds the database and removes its existing data. [Local Supabase development](https://supabase.com/docs/guides/local-development)

Create an email/password account and open its confirmation message in local Mailpit. Its address is in the output of `supabase status`. Sign in, update your display name, use the password reset form, and verify that sign-out prevents access to account data. The signup form requires adult self-attestation. Provide two accounts for isolation tests.

## Staging and production

Use separate Supabase projects for development/testing and live customers. Confirm the destination project reference before linking. Apply the migrations to a fresh project, review the SQL and run database advisors. These commands affect the linked project:

```sh
supabase link --project-ref YOUR_WEARIT_PROJECT_REF
supabase db push --dry-run
supabase db push
```

Configure the Site URL, email/password provider, email confirmations, and the allowed `/auth/callback` redirects for each actual origin. For password recovery, redirect to the application callback with `next=/account/settings`. The app accepts an exchanged PKCE code and supports a `token_hash` at `/auth/confirm` for custom email templates. Use a short-lived, HTTPS-only production confirmation link. Confirm the email flow across desktop and mobile clients. [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [Allowed redirects](https://supabase.com/docs/guides/auth/redirect-urls)

For transactional auth emails, configure a verified email sender in Supabase Auth's custom SMTP settings. Resend is optional. In Resend, verify a sending domain, create a restricted SMTP/API credential, and configure the SMTP username, password, host, port and sender in the Supabase project. Environment placeholders in the app alone do not configure SMTP. Stripe can send its own billing receipts and payment-failure emails. [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Resend with Supabase](https://resend.com/docs/send-with-supabase-smtp)

## Database boundaries

- RLS and table grants give authenticated users read access to their own profile, entitlements, transactions and billing history. Clients cannot update balances, privileges, provider costs or Stripe mappings.
- Each signup creates a profile. The first credit read or reservation creates a single three-search welcome balance. Each provider operation reserves its own ledger row, and a unique per-user request key protects retries. A payment grant and its Stripe receipt commit in one database transaction.
- Provider charges use integer millionths of a USD. Verify the upper-bound request cost for each enabled provider and set positive `DAILY_API_BUDGET_USD` and `USER_DAILY_API_BUDGET_USD`. Failed calls may still cost money, so their estimated spend counts against the daily cap even when the user's credit is released. An administrator can lower the deployed global cap.
- The private `wearit-private` bucket permits reads only for the user's own object prefix. The server validates access before writing uploads or serving explicitly shared derivatives. Confirm completely private bucket policies in staging. Limit storage permissions for other integrations sharing the same Supabase environment.
- Use `ADMIN_USER_IDS` for a comma-separated server-side allowlist of authenticated user UUIDs. The admin page controls provider features, daily caps, campaign choice and daily free-fitting quota. A free fitting additionally requires `FREE_TRYON_ENABLED=true` and is limited to one successful promotion per account.
- Account deletion confirms the password, expires outstanding Checkouts, cancels that customer's WearIt subscriptions, removes private storage objects and deletes the auth identity. Financial transactions retain pseudonymous accounting data. Review hosted backups and each processor's data-retention settings before publishing privacy terms.
- The default account rate limit is 15 external operations per minute. Two simultaneous fitting reservations may be active. These limits operate independently of the user and global daily USD caps. The admin metrics report estimated provider spending and recorded gross receipts/refunds in USD.

Before a production migration, verify restorable backups and the release against a fresh staging database. Acquire a fresh backup before destructive changes. Preserve the billing ledger when rolling back an application version.

## Google sign-in

1. Set `NEXT_PUBLIC_APP_URL=https://wearit-weld.vercel.app` for the current production domain, `NEXT_PUBLIC_SUPABASE_URL` to the WearIt project URL and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to its publishable key in Vercel. Redeploy after changing these public values. The project should also have the WearIt migrations installed for private workspaces.
2. In Supabase Authentication → URL Configuration, set the Site URL to the same origin and allow `https://wearit-weld.vercel.app/auth/callback` for Google. Retain the existing callback entries for email confirmations and password resets.
3. In Google Auth Platform, configure the consent screen and a **Web application** OAuth client. Add `https://wearit-weld.vercel.app` as an authorized JavaScript origin and the exact Supabase provider callback URL shown in the dashboard, usually `https://<project-ref>.supabase.co/auth/v1/callback`, as an authorized redirect URI. A consent screen in Testing mode only admits its listed test users.
4. In Supabase Authentication → Sign In / Providers → Google, enable the provider, enter the Google Client ID and Client Secret, and save. Supabase holds the Google secret. The app uses its existing server-configured Supabase client for this flow.
5. Open `/login?next=/brands/campaigns` or `/signup`, choose **Continue with Google**, and complete consent. The browser must return to the same WearIt host where the sign-in started. Check the intended destination and sign out under Account. Repeat using a fresh browser for a new member. [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

## Automated verification

Run `npm test` to execute the offline PostgreSQL and Stripe tests. The tests initialize synthetic auth/storage schemas and apply the repository migrations to an isolated PGlite database. To additionally verify concurrent reservations across actual PostgreSQL connections, point `WEARIT_PG_BIN` at a directory containing `initdb`, `postgres`, `pg_ctl` and `psql`. This test creates and shuts down a temporary, password-protected cluster bound to loopback.

```powershell
$env:WEARIT_PG_BIN='C:\Program Files\PostgreSQL\17\bin'
node --test tests/platform-concurrency.test.mjs
```

The PostgreSQL test opens nine independent sessions against three credits and checks that exactly three reservations succeed. Hosted Supabase email delivery, Stripe sandbox checkout and browser-to-provider generation require their respective services and credentials.
