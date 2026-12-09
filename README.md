# WearBrief

WearBrief hosts customer accounts and billing. The homepage opens sign-in. Customers can register with email or Google, recover their password, manage their profile and open billing.

## Run locally

Use Node.js 22.12 or later.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Set `NEXT_PUBLIC_APP_URL` to the local origin printed by Next.js. In production, use `https://www.wearbrief.com`.

## Active services

| Service | Configuration |
| --- | --- |
| Signup, login and Google | Keep the existing Supabase URL, publishable key and server secret. Enable email and Google in Supabase Auth. Keep the Supabase provider callback in Google Cloud and the application's `/auth/callback` on the Supabase redirect allowlist. [Auth setup](docs/DATABASE.md) |
| Account email | Supabase Auth sends confirmation and recovery messages. A custom SMTP provider such as Resend is configured in Supabase. Stripe can send receipts when enabled in its dashboard. |
| Personal billing | `/billing` opens membership management. The personal Stripe event destination is `/api/billing/webhook`. [Personal billing setup](docs/BILLING.md) |
| Business billing | `/pricing` opens business pricing. Customers manage purchases at `/brands/billing`. The business Stripe event destination is `/api/brands/billing/webhook`. [Business billing setup](docs/BRANDS-BILLING.md) |

The existing database schema, Stripe identifiers and provider integrations remain in use for stored records and in-flight operations. Product pages have been removed. New campaign, fitting, generation, shopping, styling and ad-research API requests return HTTP 410. Provider callbacks and the authenticated reconciliation jobs in `vercel.json` may settle work that was already submitted.

## Verification

```powershell
npm run lint
npm test
npm run build
npm run test:browser
```

The browser suite runs against local service fixtures and checks auth, account settings, billing and retired routes on desktop and mobile. Existing provider configuration can be retained without enabling new product requests.
