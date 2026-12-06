# Feature completion and verification

Tested locally on December 6, 2026. The repository contains the application, migrations, server integrations, environment template and deployment instructions. Production activation requires the founder’s accounts and approvals.

## Implemented workflows

| Area | Available in the app | Verification |
| --- | --- | --- |
| Public discovery | Editorial landing, interactive look notes, occasion links, 13 original guides, pricing comparison, metadata, sitemap and mobile navigation | Production build, desktop/mobile Chrome checks and visual inspection |
| Authentication | Email confirmation, password login, recovery, sign-out, profile, settings and account deletion | Actual Next signup/callback/login/logout routes and Supabase SSR cookies exercised with a loopback Auth fixture. Hosted email and account deletion require staging |
| Search | DataForSEO Shopping/visual search/seller queues, optional SerpApi Shopping/Lens/Immersive, regional currency, filters, history and signed screenshot access | Provider field fixtures, simulated task POST/GET, direct-link normalization, cache/retry and credit recovery. Live catalog and merchant availability require credentials |
| Product links | Look up an exact retailer URL in the user’s previously discovered offers or request a garment screenshot | Browser flow verifies screenshot fallback and separate image consent |
| Outfits and styling | Gemini query planning from text or inspiration images, event preferences and dates, explicit per-piece search approval, up to three feasible boards, individual replacements | Deterministic budget, category, delivery and currency tests. Live Gemini responses and full provider latency require staging |
| Fitting room | Camera/gallery, photo cleanup, conservative FASHN v1.6, generation history, private downloads, before/after, confirmed failure recovery, concurrent job limits and reconciliation | Mocked FASHN contract and actual database settlement tests. Live garment output requires an authorized request |
| Collections and shares | Saved product snapshots, fitting results, named collections, public snapshots, selectable voting options, square/story card exports, explicit consent, revocation, report handling and share previews | Database tests for quotas, access, token revocation, duplicate votes and preview selection. Verify actual share clients and export quality with real results |
| Billing | Five plans, optional configured credit packs, Checkout, customer portal, subscription cancellation, payment failure accounting, invoice history and refunds | Signed Stripe route, fulfillment normalization, duplicate/out-of-order events, annual month boundaries and refund tests. Hosted Checkout, test-card purchases and portal sessions require Stripe test keys |
| Credits and controls | Atomic reservations and finalization, recurring/purchased balances, usage ledger, conservative spending caps, request limits, promotions, admin dashboard, campaign switching, UTM/referral records | PostgreSQL and PGlite tests including cross-user access and concurrent reservations |
| Operations | Vercel cron definitions, manual review for uncertain submissions, editable legal drafts and founder launch instructions | Local production build. Hosting, SMTP, schedules, backup restoration and organizer verification require configuration |

## Closet, shopping and fitting updates

The personal closet supports owned garments with optional private photos. Complete My Look saves these alongside priced retailer picks. Database tests cover ownership, currency, known delivery costs, zero-budget looks, request retries and product-to-closet conversion.

Saved looks can watch a target total for eligible retail pieces. Database fixtures exercise matching, quote freshness, target crossings and user isolation. Browser fixtures cover selecting a screenshot region and starting two fittings on one portrait.

## Checks performed

- Strict TypeScript compilation, ESLint with zero allowed warnings and an optimized Next.js production build.
- The full local suite passed all 54 tests with zero skips. The native PostgreSQL 17 concurrency test opened nine independent sessions against a three-credit account and verified exactly three successful reservations.
- All 58 desktop and mobile browser checks passed on the local production build with optional measurement enabled. Desktop Chrome at 1440 × 960 and mobile Chrome emulation at 390 × 844 cover the closet, budgeted shopping, outfit alerts, paired fittings, public tools, consent, navigation and protected API responses. Browser tests simulate provider responses for paid operations.
- Desktop and mobile homepage screenshots were visually inspected with the bundled photographs and fonts loaded. Photography on marketing pages and the local walkthrough is illustrative.
- The Auth test uses the actual Supabase SSR client, Next request cookie storage and a loopback Auth HTTP fixture. It checks PKCE exchange, session cookies, invalid login and sign-out. Local PostgreSQL tests exercise migration logic, ownership rules, RPC grants, holds, balances and billing. Mocked HTTP tests exercise integration code without external provider credentials.

## Boundaries for launch

- No paid provider calls, external billing transactions, public deployment or hosted database changes were made. The checks above do not establish current provider quality, uptime, real-world garment fit or final merchant prices.
- Real cross-user HTTP requests against hosted Supabase Auth/Storage, actual email delivery and Stripe’s hosted checkout/portal UI still need a staging pass. The full local Docker stack was unavailable. A native PostgreSQL server and isolated Auth fixture covered their respective contracts.
- Visual search may return editorial images without offers or prices. An exact-only Lens mode is available with SerpApi. DataForSEO uses its documented visual-results workflow. The supported initial markets are US, UK, Canada and Australia.
- Try-on supports a single garment and common JPEG, PNG or WebP input. Fitting unsupported thumbnails requires a garment image upload. Complete multi-garment rendering and size prediction are outside the released flow.
- Unknown provider submissions remain in review until their outcome can be checked. Documented recovery avoids spending twice. Confirm actual unit costs and set conservative bounds before enabling live searches.
- Delivery, available sizes, final price, shipping and tax can vary by retailer and region. A builder can return fewer than three boards when eligible results are sparse.
- Receipts and tax settings, credit-pack quantities, legal business fields, external revenue reporting and any official competition tracker require founder configuration.

Run commands and staged launch steps are in the [README](../README.md).
