# WearBrief

WearBrief helps US shoppers plan an outfit within a budget. Start with an occasion or a photo in Create. Keep shopping lists and reusable clothes together in Saved looks. Guests can edit examples and use the [outfit budget calculator](https://www.wearbrief.com/outfit-budget-calculator) without an account.

See the [outfit planner launch guide](docs/OUTFIT-LAUNCH.md) for the new migration, the merchant feed, offline testing and the optional one-time Look Pass. New paid provider calls and pass checkout default to off.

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
| Business billing | Existing customers can use `/brands/pricing` and `/brands/billing`. The business Stripe event destination is `/api/brands/billing/webhook`. [Business billing setup](docs/BRANDS-BILLING.md) |
| Outfit planning | `/pricing` describes the free planner. Eligible customers can purchase a Look Pass when enabled. It uses the existing personal Stripe destination. |

The new routes are under `/api/outfits`. Earlier campaign, fitting, generation, shopping, styling and ad-research tools remain closed to new requests. Provider callbacks and authenticated reconciliation jobs in `vercel.json` can settle work that was already submitted.

## Verification

```powershell
npm run lint
npm test
npm run build
npm run test:browser
```

The browser suite uses local service fixtures for account access, outfit planning, shopping, pass checkout, preview retry, billing and retired routes on desktop and mobile.
