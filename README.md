# WearBrief

WearBrief opens in Fashion Studio. Explore locally stored examples, sign in, add a garment photo or an authorized store URL, then create photos and videos in a shared project. The outfit planner remains available at `/personal`. Guests can edit outfit examples and use the [outfit budget calculator](https://www.wearbrief.com/outfit-budget-calculator) without an account.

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
| Fashion Studio | `/` and `/brands/dashboard` use existing brand membership, project, media, job and credit tables. [Generation setup](docs/BRANDS-FAL.md) |
| Outfit planning | `/pricing` describes the free planner. Eligible customers can purchase a Look Pass when enabled. It uses the existing personal Stripe destination. |

The personal planner uses `/api/outfits`. Studio uses the workspace, assets, products/import and generate endpoints under `/api/brands`. **Create campaign** connects AI Photography, AI Video and UGC Ads. Approve a portrait once, then create a try-on or spoken introduction, edit automatic subtitles and export approved files together. The existing reconciliation jobs in `vercel.json` can settle pending work. Ad research and the legacy ad editor remain closed.

In **AI Video → AI Fashion Director**, choose the garment, model, setting and movement. Review and approve a still preview, then confirm the video price separately. The approved frame and finished video stay with the campaign. See the [Fashion Director workflow](docs/BRANDS-FAL.md#ai-fashion-director).

## Verification

```powershell
npm run lint
npm test
npm run build
npm run test:browser
```

The browser suite uses local fixtures for studio uploads, product import, fal job processing, approval, downloads, account access, outfit planning, shopping, pass checkout, preview retry, billing and retired routes on desktop and mobile.
