# WearBrief for Brands release guide

## 1. What merchants can do

Choose **Create campaign** to open `/brands/dashboard`. Upload a product, approve a source photo, and reuse it for an image ad, carousel or video in the same campaign. The campaign package collects its approved work in one ZIP. A signed-in merchant can create a private workspace, upload a commercial-use product or model photograph, upload a logo, import products by CSV, maintain a brand kit and draft a campaign. The research board converts a saved ad into an original brief for the merchant’s own garment. Paid operations show their credit cost and require confirmation.

The studio offers product photography, virtual try-on, reusable model references and Max photography batches. From an approved on-model photograph, Video ads can direct a 15-second runway walk, editorial modeling sequence or spoken garment introduction. Merchants can also choose a five-second single take. The studio quotes generation before submission and sends the result for review. The editor selects a starting layout from 18 templates using the product and brief. Its comparison tool shows three layouts using the merchant’s photo and palette. All five export dimensions support typography, crop, logo placement, undo and draft revisions.

A merchant can approve and export PNG or JPEG. Pro and Max support 3–10 card carousels, per-card downloads and campaign ZIPs with approved MP4s, copy and the brief. A new carousel uses the approved photograph for a full look, a detail crop and a closing card. AI-assisted copy offers a product introduction, a detail study and a styling question in one request. The editor applies the merchant’s choice to the selected card and keeps the other artwork editable.

AdRadar supports saved references, research boards, comparisons, optional Gemini text interpretation and manual competitor snapshots. Public pages include nine workflow guides, seven industry guides and five interactive acquisition tools. The public creative examples and motion demo are labeled illustrations. The footage uses a local motion treatment of a WearIt editorial still.

## 2. Implementation map

| Location | Responsibility |
| --- | --- |
| `src/app/brands`, `src/components/brands` | Landing, pricing, public resources, merchant dashboard and studio |
| `src/app/api/brands/{workspace,assets,copy}` | Membership, private media, products, kit, briefs, revision checks, campaign approval and export |
| `src/app/api/brands/{generate,radar,billing}` | Metered provider jobs, reconciliation, saved research and Stripe test checkout |
| `src/lib/brands` | Validated merchant data, rendering, copy, provider adapters, pricing and ledger |
| `src/lib/growth`, `src/app/api/growth`, `src/app/admin/growth` | Consent-aware acquisition measurement and administrator reporting |
| `src/components/site-header.tsx`, `src/app/sitemap.ts`, `next.config.ts` | Business navigation, public search discovery and private response headers |
| `public/brands-examples/motion.webm` | A five-second local motion demonstration |
| `vercel.json`, `.env.example`, `scripts/brands-live-test.mjs` | Queue reconciliation, configuration and the explicitly opted-in test runner |
| `supabase/migrations/2026120701*.sql`, `tests/brand*`, `tests/browser/brand*` | Additive database work and automated acceptance coverage |

The branch diff against the existing consumer release lists individual files. Existing consumer billing, credits and its direct virtual fitting provider continue to use their own routes and configuration.

The feature branch changes 91 files, including 78 additions and 13 modifications. The package manifest and lockfile add the fal client, Konva, fflate and csv-parse. The Search Console import and admin acquisition report include the new public business paths. [Full file-by-file change list](https://github.com/usamar98/wearit/compare/main...codex/wearit-for-brands)

## 3. Database migrations

Use a separate Supabase staging project first. Apply all existing project migrations before these five. The local fixture suite applies them in this same order.

1. `20261207010000_brand_core.sql` creates workspaces, roles, finite entitlements, Stripe orders, job reservations, the append-only ledger, spending alerts and transactional RPCs.
2. `20261207010100_brand_content.sql` adds scoped products, kit, private assets, campaigns, rate limiting and media removal. Bucket `brand-media` is private.
3. `20261207010200_brand_radar.sql` adds normalized ad references, cache, saved collection metadata, watches and snapshots.
4. `20261207010300_brand_generation.sql` adds bounded batches, pending file imports, output publication and deletion protection.
5. `20261207010500_brand_growth.sql` adds consent-aware acquisition data and aggregate reporting.

The later `20261208075259_daily_visitor_report.sql` migration powers the seven-day visitor table in `/admin/growth` when `NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED=true`. It counts distinct opted-in browsers that started a session per UTC day across all channels. Applying this migration lets the report use measurement data already collected.

From the repository root, link the CLI to the **staging project reference** with `supabase link --project-ref <staging-ref>`. Inspect `supabase migration list` and `supabase db push --dry-run`. If the list matches the intended staging project, run `supabase db push`. Verify membership policies, service-only RPC grants, the private bucket and a cross-account denial before applying these migrations to production. Keep the old application release available for rollback. Pausing new jobs and finishing pending imports is safer than dropping tables containing merchant assets. [Supabase migrations](https://supabase.com/docs/guides/deployment/database-migrations)

## 4. Environment keys and values

Start with the committed `.env.example`. These are **server variables** unless prefixed with `NEXT_PUBLIC_`. Enter credentials in the deployment environment. Use separate Stripe and database environments for preview and production.

| Variable | Value to enter |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Canonical HTTPS origin of the environment. The existing production origin is `https://www.wearbrief.com`. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Corresponding project URL and publishable API key from Supabase. |
| `SUPABASE_SECRET_KEY` | The same project's secret server key with service-role access. |
| `CRON_SECRET` | An independently generated random secret of at least 32 bytes, used to authenticate the existing scheduled endpoints. |
| `BRAND_PROVIDER_PAUSED` | Start with `true`. Set to `false` in the specific environment only when ready to allow metered operations. |
| `FAL_KEY`, `ENABLE_BRAND_GENERATION`, `ENABLE_VIDEO_GENERATION` | The studio and personal fitting room share one server-side fal key. The two enable flags control business generation and video. Both default to `false`. |
| `FAL_PRICING_VERIFIED_AT` | UTC date in `YYYY-MM-DD` when an operator checked current fal schemas, rates and commercial permissions. Pricing expires after 30 days. |
| `FAL_VERIFIED_BALANCE_USD`, `FAL_BALANCE_VERIFIED_AT` | Actual available balance from the fal dashboard and matching UTC ISO timestamp. Refresh within 24 hours. The reported $33 is an estimate. |
| `FAL_APPLICATION_BUDGET_USD`, `FAL_MINIMUM_RESERVE_USD` | Start with `0` and `8`. The proposed **total** business ceiling is $25 once authorized. Reduce the ceiling for usage from other apps sharing the account. |
| `BRAND_GENERATION_CREDIT_USD` | `0.05` per application credit. Provider price divided by this amount is rounded up. |
| `ENABLE_LIVE_GENERATION_TESTS`, `FAL_LIVE_TEST_BUDGET_USD` | `false`, `0` by default. In an explicitly approved test environment the ledger applies the smallest of the application ceiling, test ceiling and $3 to cumulative fal usage. |
| `BRAND_DAILY_GENERATION_JOBS`, `BRAND_DAILY_RESEARCH_JOBS` | Default `10` each. |
| `BRAND_DAILY_GENERATION_USD`, `BRAND_DAILY_RESEARCH_USD`, `BRAND_MAX_CONCURRENT_JOBS` | Defaults `1`, `1`, `2`. The ledger applies rolling daily limits and accounts for outstanding reservations. |
| `ENABLE_ADRADAR`, `ENABLE_ADRADAR_TIKTOK` | Both start `false`. Enable covered sources after confirming account permissions and permitted use. |
| `SCRAPECREATORS_API_KEY`, `SCRAPECREATORS_MAX_REQUEST_USD`, `SCRAPECREATORS_APPLICATION_BUDGET_USD` | Your ScrapeCreators key, a verified contractual upper cost per request and an approved cumulative budget. A DataForSEO account alone does not provide these ad-library credentials. |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `BRAND_ANALYSIS_MAX_REQUEST_USD`, `GEMINI_BRAND_APPLICATION_BUDGET_USD`, `ENABLE_BRAND_COPY` | Optional Gemini key, account-enabled structured-output model, verified request cap, approved research/copy budget and independent copy flag. The worksheet and manual copy editor work without these values. |
| `STRIPE_BRANDS_SECRET_KEY`, `STRIPE_BRANDS_WEBHOOK_SECRET` | Dedicated Stripe **test** secret key and signing secret for the business endpoint. A compatible test-only existing secret can be reused. |
| `STRIPE_BRAND_LIFETIME_PRICE_ID`, `STRIPE_BRAND_MONTHLY_PRICE_ID`, `STRIPE_BRAND_YEARLY_PRICE_ID` | Stripe **test price IDs** for $99 once, $99/month and $990/year respectively. |
| `BRAND_CHECKOUT_TEST_USER_IDS` | Comma-separated Supabase user UUIDs permitted to use hosted test checkout. Empty closes hosted test checkout. |

Optional public measurement uses the existing `NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED` flag and consent settings. Server-side plan overrides and Stripe permissions are documented in the billing guide. [Business billing](BRANDS-BILLING.md) · [Growth and consent](BRANDS-GROWTH.md)

## 5. Verified provider identifiers

Photography offers Nano Banana, Nano Banana 2 (1K) and Nano Banana Pro (2K). Garment fitting offers Virtual Try-On and FASHN v1.6. Merchants can animate an approved still with Kling 2.5 Turbo Standard, Kling 2.5 Turbo Pro or Kling 3 Pro. Each job shows its price before submission. [Model registry and official sources](BRANDS-FAL.md)

ScrapeCreators uses `/v1/facebook/adLibrary/search/ads`, `/v1/facebook/adLibrary/search/companies`, `/v1/facebook/adLibrary/company/ads`, `/v1/facebook/adLibrary/ad`, `/v1/tiktok/ad-library/search` and `/v1/tiktok/ad-library/ad`. The server uses the documented platform-specific parameters and response mappings. Source review and adapter fixtures establish schema support. Authenticated account access and live coverage still need verification. [AdRadar integration and endpoint documentation](BRANDS-ADRADAR.md)

## 6. Estimated costs

| Operation | Estimated fal charge | App generation credits at $0.05 |
| --- | ---: | ---: |
| Standard photo | $0.0398 | 1 |
| Budget try-on | $0.04 | 1 |
| Garment transfer | $0.075 | 2 |
| Advanced photo, 1K | $0.08 | 2 |
| Editorial photo, 2K | $0.15 | 3 |
| Five-second standard video | $0.21 | 5 |
| Five-second premium video | $0.35 | 7 |
| Five-second Kling 3 Pro video, silent | $0.56 | 12 |
| Draft, layout edit or image resize | $0 provider spend | 0 |

A batch quotes each product individually. Live AdRadar calls and AI-assisted copy or analysis use one research credit per eligible operation. Configure upper USD bounds from the actual provider agreement. Missing pricing or budget closes paid requests. An 80% ceiling crossing creates an operator spending alert. Actual delivery economics also include hosting, storage and payment fees. [Generation pricing](BRANDS-FAL.md) · [Billing and spend queries](BRANDS-BILLING.md)

## 7. Verification

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:browser`. Native PostgreSQL concurrency tests need local PostgreSQL tools and `WEARIT_PG_BIN` when they are outside PATH. Playwright uses the configured Chrome channel and `WEARIT_TEST_URL` pointing at the built app. Tests use local fixtures for Supabase, ScrapeCreators, Gemini/fal and Stripe as applicable. Review the final verification record below for this branch.

| Check on December 7, 2026 | Actual result |
| --- | --- |
| Unit, integration and database suite | 91 passed, zero skipped. Included native PostgreSQL 17 contention tests for credit reservations and simultaneous approval/deletion. |
| Existing consumer browser suite | 78 passed on desktop and mobile with optional measurement enabled at build time. |
| Business browser suite | All 10 desktop/mobile cases passed, including the authenticated merchant flow after correcting pagination in the local test fixture. |
| Export verification | Browser tests decoded a 1080 × 1350 merchant PNG and checked actual demo PNG, JPEG and a three-card ZIP. |
| TypeScript, ESLint, Next.js production build | Passed. The production build generated 164 static pages across the application and compiled the dynamic workspace routes. |
| Production dependency audit | npm reported zero known vulnerabilities in the audited production dependency graph. |
| Live account verification | No paid provider request, Stripe charge or production migration was performed. The 5.00-second public example was decoded locally. |

The signed-in merchant browser case used real WearIt auth, API handlers, page navigation and export code against an isolated Supabase-compatible auth, storage and PostgREST fixture. The Stripe tests exercised genuine signature verification plus fixture Checkout and fulfillment responses. Production acceptance still requires the hosted checks below.

## 8. Release boundaries

Real-money business checkout requires the production billing configuration. The public example uses labeled WearIt photography and a local motion demonstration. Merchant videos are generated asynchronously after approval of the input and spend. Campaign ZIPs include the original generated MP4 and editable accompanying copy. In-video text compositing, scheduled competitor monitoring, Shopify OAuth, ad publishing, external ROAS reporting and team invitation management remain future work. The $99 lifetime offer runs through December 16, 2026, Pakistan time. Monthly and annual subscriptions open December 17. Watchlists refresh manually. Source media redistribution requires permission. Research can rely on metadata and original source links when redistribution is unavailable.

## 9. Credentials and permissions still required

The development checkout contained only `.env.example`. The local shell did not have the Supabase project keys, Stripe test credentials, fal key, ScrapeCreators key, Gemini key or cron secret configured during verification. The user's existing fal account can supply its own key. The provider balance, commercial ad-data terms, production database migrations and hosted billing/webhook permissions require owner verification. Secrets were neither read from the production dashboard nor committed.

## 10. Enabling integrations

Configure a separate staging database and auth redirect URLs for your staging origin and `/auth/callback`. Create two independent merchant accounts. Verify that each can access its own signed media and that the other account receives a denial. A new workspace has zero paid credits. Use the verified Stripe test flow to obtain entitlements for an allowlisted QA user.

After confirming source-access permissions and request costs, enable the chosen research provider with a small positive ceiling. After checking the fal balance, reserve and model pricing, enable standard image generation. Turn on video separately. A reported balance does not activate the ledger. Keep automatic top-ups disabled in the provider account. Polling and cron reconcile accepted job IDs without resubmitting them.

**The paid test runner was not executed.** After the owner explicitly approves spend, start a local instance with an isolated staging account, test mode enabled and a verified cumulative ceiling of at most $3. Set `BRAND_TEST_LOCAL_URL`, `BRAND_TEST_SESSION_COOKIE`, `BRAND_TEST_WORKSPACE_ID`, `BRAND_TEST_PRODUCT_ID` and a stable UUID in `BRAND_TEST_REQUEST_KEY` locally. Use an original with documented commercial permissions. Run `node --env-file-if-exists=.env.local scripts/brands-live-test.mjs --approve-one-image` to submit one standard image. The script checks the server-side ceiling and quote, then polls the same job. Reuse the same key if the first invocation is interrupted. Check the provider invoice before extending the test to video.

## 11. Stripe setup

In the Stripe sandbox create the lifetime, monthly and annual USD prices, enable the sandbox customer portal, register `/api/brands/billing/webhook`, copy its signing secret and configure the test price IDs. Set the approved QA user UUIDs. Test successful payment, redelivery of the same event, invalid signature, a refunded payment, a dispute and expiry. Confirm credit grants in the ledger and check that visiting the success URL grants nothing. The operator guide lists every subscribed event and the local Stripe CLI command. Production checkout requires separate authorization, a reviewed preview, mode-specific credentials and production-only activation. [Production release checklist](../LAUNCH_CHECKLIST.md) [Stripe test setup and reconciliation](BRANDS-BILLING.md)

## 12. Vercel deployment

Use the existing WearIt project and keep its production branch on `main`. Connect the feature branch to Preview with its own Supabase and Stripe test configuration. Add each environment value to the intended scope and rebuild after changing public variables. Verify the preview build, auth callback, private storage CORS and signed media, webhook signature, and the `CRON_SECRET` on the job reconciler. Preview-protected webhooks need a reachable test target or local Stripe CLI forwarding.

The business cron is `/api/brands/generate/reconcile` every five minutes, matching the consumer reconciliation cadence. Vercel schedules run on production deployments and schedule frequency depends on the hosting plan. Check the project allowance; Preview can exercise the authenticated handler manually. Keep provider switches paused through the rollout. After staging passes with approved credentials, apply the additive production migrations, deploy the tested commit, then enable the approved providers individually. [Vercel Git integration](https://vercel.com/docs/git/vercel-for-github) · [Cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)

## 13. Production launch checklist

- [ ] Review the feature branch and repository diff. Confirm consumer auth, shopping, fitting, checkout and search metadata on staging.
- [ ] Verify project URL and key scopes, controlled signups, migrations, private storage, asset deletion and cross-workspace denials.
- [ ] Verify real AdRadar access and commercial terms with a small approved query. Confirm source links and unavailable fields.
- [ ] Verify actual fal balance and pricing and obtain explicit approval before the first paid merchant generation.
- [ ] Compare garment details in a real output, approve it, export a campaign, and review the ZIP on mobile and desktop.
- [ ] Confirm spending ceiling, reserve, duplicate handling, queued jobs, reconciliation and the 80% operator alert.
- [ ] Deliver a real Stripe sandbox checkout and signed webhook to staging and check refund and dispute behavior.
- [ ] Verify consent, UTM/referral data minimization, public canonicals and sitemap, private noindex headers and the cron schedule.
- [ ] Review production access duration, package economics, taxes, refund policy and support process before offering real payments.
- [ ] Promote only the approved release. Keep the preceding deployment and database records available for rollback.
