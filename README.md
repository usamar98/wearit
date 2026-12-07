# WearBrief

WearBrief is a mobile-first fashion shopping app for discovering clothes, comparing merchant offers, building outfits under a total budget and previewing a single garment on a personal photograph. It uses Next.js App Router, TypeScript, Tailwind, Supabase Auth/Postgres/private Storage, Stripe, fal and Gemini. Fonts and editorial imagery ship with the source.

## Run locally

Use Node.js 22.12 or later and npm. From the repository root:

```powershell
npm ci --include=dev
Copy-Item .env.example .env.local
npm run dev
```

Open the address printed by Next.js, usually `http://localhost:3000`. Set `NEXT_PUBLIC_APP_URL` to that exact origin when testing authentication or billing redirects. Restart the dev server after changing environment variables. The free local preview includes the journal, seasonal guides, pricing, navigation and an interactive fitting illustration.

Set `DEMO_MODE=true` and visit `/demo` for a labeled walkthrough using the bundled editorial images. It does not call an image model or populate shopping results. Real private accounts, product matches, fitting jobs and payments require the relevant services below. No production credentials belong in Git. The lockfile pins the installed versions.

## Connect Google Shopping

**DataForSEO is the default for the founder’s existing account.** Google’s Merchant API manages the calling merchant’s catalog. DataForSEO supplies consumer search results from Google Shopping, seller offers and image search. SerpApi is a separate provider with its own account and key. [Google Merchant API](https://developers.google.com/merchant/api/guides/products/overview) · [DataForSEO Merchant API](https://docs.dataforseo.com/v3/merchant/google/overview/) · [SerpApi Shopping](https://serpapi.com/google-shopping-api)

1. Open **API Access** in the DataForSEO dashboard. Copy the generated API login and API password into `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD` in `.env.local`. Use the API credentials supplied by DataForSEO. [DataForSEO API Access](https://app.dataforseo.com/api-access) · [Credential guidance](https://dataforseo.com/help-center/account-and-api-key-security)
2. Keep `SHOPPING_PROVIDER=dataforseo`. Priority 2 favors faster queue service. Priority 1 favors cost. The application submits one task and polls its ID. Review current pricing for both Merchant and Search by Image when setting `SHOPPING_REQUEST_MAX_USD`. [Shopping API pricing](https://dataforseo.com/pricing/merchant/google-shopping-api)
3. Configure Supabase and the spending controls below. Sign in, open Discover and explicitly submit a search. With spending approved, inspect the returned merchant, timestamp, price and destination. New external searches and merchant comparisons each use one search credit.
4. To use SerpApi, set `SHOPPING_PROVIDER=serpapi` and `SERPAPI_API_KEY`. This option supports Google Lens visual or exact matching and immersive merchant offers when Google provides a page token. [Lens](https://serpapi.com/google-lens-api) · [Immersive Product](https://serpapi.com/google-immersive-product-api)

Provider payload mappings, handling for missing links, costs and outfit selection are documented in [Shopping and styling](docs/SHOPPING.md).

## Backing services

| Service | Setup |
| --- | --- |
| Supabase | Create a dedicated test project. Apply the migrations in filename order, configure the Auth redirect URLs and enable email/password sign-in. Set the project URL, publishable key and server secret. Use a second account for privacy tests. [Database and Auth](docs/DATABASE.md) |
| fal | Set the server-side `FAL_KEY` for both the personal fitting room and the business studio. The personal fitting room uses FASHN v1.6. Configure the personal spending limits and a long random `CRON_SECRET` for recovery. [Get a fal key](https://fal.ai/dashboard/keys) · [Fitting room operations](docs/FITTING-ROOM.md) |
| Gemini | Set a paid Gemini API key and an available stable multimodal Flash-class model in `GEMINI_MODEL`. Set `GEMINI_REQUEST_MAX_USD` for that model and request size. Confirm its structured-output and image-input support. [Official model directory](https://ai.google.dev/gemini-api/docs/models) |
| Stripe | Use test keys, WearBrief-specific Product/Price IDs, a dedicated portal configuration and a signed webhook. `STRIPE_LIVE_ENABLED` defaults to false. Pack sales require both a price ID and a positive configured quantity. [Stripe setup and fulfillment](docs/BILLING.md) |
| Email | For branded account confirmations and recovery, configure a verified sending domain and Resend SMTP in Supabase Auth. Use the Resend API key as SMTP password and your verified sender as the From address. The SMTP settings belong in Supabase; setting the sample environment entries alone does not enable email. Stripe supplies payment receipts if enabled in its dashboard. [Resend with Supabase](https://resend.com/docs/send-with-supabase-smtp) |

Start with zero daily spend. After reviewing provider unit costs, set positive `DAILY_API_BUDGET_USD`, `USER_DAILY_API_BUDGET_USD` and the maximum per-call costs for enabled services. These ceilings use conservative cost estimates. Check actual invoices and provider-side billing limits separately. Promotions require both `FREE_TRYON_ENABLED=true` and a positive admin quota. Use an Auth user UUID in `ADMIN_USER_IDS` to grant admin access.

## Architecture

- **Public journal and acquisition** — Eight shopping tools, nine occasion/style/budget planners and ten guides use the reviewed content registry in `src/lib/seo`. Five hubs and the About, Contact and Methodology pages link them to the shopping workflows. The admin dashboard selects a campaign and provides the consented organic growth report.
- **Shopping and styling** — Server routes normalize prices into integer minor units, preserve currency and timestamps, cache eligible searches and keep provider task IDs. Gemini extracts structured shopping queries. Deterministic code selects priced, linked offers that fit the complete budget. A provider search occurs only after a user action.
- **Fitting room** — The backend validates the photos, strips image metadata, stores private objects, reserves one credit, and submits a single fitting to fal. It copies the result into the customer’s private library. Browser status checks, a verified callback and scheduled reconciliation can complete a job. Ambiguous provider submissions are retained for review to prevent a duplicate charge.
- **Payments and credits** — PostgreSQL performs reservation, settlement, refund and entitlement operations. The Stripe webhook verifies signed raw bodies and checks the customer, product and price. Monthly allowances for annual plans are issued by entitlement period. The browser cannot grant credit.
- **Sharing and accountability** — A shared page exposes an explicitly selected snapshot through a revocable token. A vote checks the poll and limits duplicate votes. Private source photos and tokenized content are excluded from the sitemap. Referral identifiers follow signup into the admin metrics.
- **Runtime** — Next.js handles server rendering, Node-based route handlers and image processing. No background worker service is required. Vercel Cron calls the fitting and search reconciliation routes. A temporarily unreachable provider can leave a job pending for a later attempt or manual reconciliation.

## Verify

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

For desktop/mobile acceptance tests, run the app in another terminal, then run `npm run test:browser`. The Playwright suite uses installed Chrome by default. Set `WEARIT_TEST_URL` for a custom origin and `WEARIT_BROWSER_CHANNEL` for an alternate installed browser channel. The tests cover navigation, the fitting comparison, form validation, provider access gates and layout widths.

The main suite uses isolated fixtures and Postgres-compatible PGlite. The independent-session credit stress test uses a temporary native PostgreSQL cluster when `WEARIT_PG_BIN` points to its binary directory (Windows PostgreSQL 17 is detected). See the [acceptance record and limitations](docs/VERIFICATION.md).

## Deploy on Vercel Pro

Set `NEXT_PUBLIC_APP_URL=https://www.wearbrief.com` in Vercel Production. Use the same host for Supabase Auth and Stripe's event destinations. The domain migration checklist includes the exact callbacks and search-engine submissions. [Production domain checklist](./SEO-LAUNCH-CHECKLIST.md)

1. Create a separate Supabase staging project and Stripe test setup. Review the three integration guides. Set the staging URL in Supabase Auth, Stripe and `NEXT_PUBLIC_APP_URL`.
2. Import the repository into a Vercel **Next.js** project with its root at this directory and a supported Node 22 runtime. Use the committed npm lockfile, install development dependencies for the build, and run `npm run build`. Set server secrets in the project environment. Use different credentials across Preview and Production.
3. Apply the database migrations **before** serving traffic. Configure an HTTPS staging origin and the webhook at `/api/billing/webhook`. Register the supported events listed in the billing guide. Authorize the provider callback origin and the two cron endpoints with `CRON_SECRET` as described in the fitting and shopping guides.
4. Vercel Cron runs the schedules in `vercel.json` on production deployments. In a private staging environment, run authenticated reconciliation requests during the authorized test. Monitor failed or review-state jobs. [Vercel Cron](https://vercel.com/docs/cron-jobs)
5. Run the real-account acceptance steps below. Review the legal drafts and business information, then decide when to enable live billing and make the app public. No hosting target, Stripe product, Supabase project or live charge was created by building this repository.

## Founder launch checklist

- [ ] Fill the operator, support, privacy, address, retention, jurisdiction and refund terms in `src/lib/policies.ts`. Review regional consumer rights, recurring billing, tax, returns and image-processing disclosures. Set a reviewed effective date and replace the draft labels before publication.
- [ ] Enable a paid Gemini configuration and verify the APIs’ country availability, terms, photo-processing rights and the proposed audience.
- [ ] Validate live sign-up, email confirmation, recovery, sign-out and deletion with two staging accounts. Check the second account cannot view the first account’s photos, searches or balances.
- [ ] Authorize a small provider budget. Run a text search, screenshot search, available seller comparison, single-garment fitting and budget board. Verify links, timing, actual price basis, photo deletion, credit usage and refunds. Revoke a share and confirm anonymous image access ends.
- [ ] In Stripe test mode complete a subscription, Style Pass, renewal, cancellation and refund. Replay the signed events and check the balances. Verify partial refunds, a declined payment, monthly renewal of annual allowances and portal invoices.
- [ ] Confirm both cron schedules, private-store retention, actual provider costs, credit-pack quantities and comfortable expenditure limits. Start free fitting promotions only with an explicit quota.
- [ ] Reconcile gross receipts, refunds and attribution in the admin page against the WearBrief Stripe products. Set up restricted, read-only revenue verification after confirming its scope.
- [ ] Confirm the specific hackathon’s official eligibility, dates, revenue attribution and tracking snippet with the organizer. The brief supplies a revenue target date but no competition URL or tracking ID.

### Revenue verification and traffic

In TrustMRR choose **Add startup**, connect the WearBrief payment source using the credentials and access scopes requested by its official dashboard, and complete the startup profile. Verify the imported totals against WearBrief’s product IDs and refunds before publishing any metrics. If the verification service aggregates the entire Stripe account and offers no suitable filter, use a WearBrief-specific Stripe account under the founder’s organization for independently verifiable revenue. Keep genuine customer payments separate from test data. [TrustMRR setup and metrics](https://trustmrr.com/faq)

For the hackathon tracker, obtain the exact snippet, domain and site ID from the organizer. Add it to the approved public marketing pages with Next.js Script after interactive startup and any required consent. Exclude account, fitting, search, share and voting pages. Verify a single authorized staging visit in the organizer’s dashboard before launch. No tracker is installed without the organizer’s instructions. TrustMRR’s optional traffic integration can be configured separately in its dashboard.

## Organic search launch

Start with the [SEO launch checklist](SEO-LAUNCH-CHECKLIST.md) for production settings, Search Console, Bing and optional analytics. The [architecture and URL inventory](SEO-ARCHITECTURE.md), [before-and-after audit](SEO-AUDIT.md), [testing results](SEO-TESTING.md), [competitor research](COMPETITOR-RESEARCH.md), [keyword map](KEYWORD-RESEARCH.csv), [ten-day content plan](CONTENT-STRATEGY.md) and [outreach drafts](BACKLINK-OUTREACH.md) accompany the implementation.

## Personal closet and Complete My Look

Open **My closet** at `/closet` to add an owned garment, optionally with a private photo. Pin garments and choose **Complete my look**. In `/builder`, set your market and spending limit, add the pieces you still need, and approve their searches. Saving an outfit keeps the owned pieces and selected retailer offers together in **Saved looks**. An outfit made entirely from closet pieces can be saved with a zero budget. Choosing **I own this now** moves a saved product into the closet and removes its cost from that look.

A saved outfit can have a target-price watch. It uses recent matching retailer prices from the member’s searches and delivers alerts in Saved Looks. The shopper can request another price check at the displayed search-credit cost. Screenshot searches also have a local garment selector. In the fitting room, **Compare two fittings** previews two options on one portrait or opens two completed fittings side by side.

Apply `20261206165306_personal_closet.sql` and `20261206165523_outfit_watches.sql` after the earlier Supabase migrations. The closet and watches reuse the existing Supabase and shopping settings. Opening a personal fitting from an outfit uses the same `FAL_KEY`.

## Scope

Current workflows and verification details are listed in [the feature and verification record](docs/VERIFICATION.md). Prices shown during shopping are provider reports. The retailer sets the final checkout price.
