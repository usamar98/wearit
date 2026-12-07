# WearIt merchant implementation report

December 7, 2026. Changes build on the existing `codex/wearit-for-brands` release, whose starting commit was `7ec712b`. They keep personal shopping and existing Stripe products on their original routes. The new merchant workflow can start with a single garment. Its first editable draft, sample and design edits consume zero provider credits.

## What changed

| Area | Customer-visible change | Implementation |
| --- | --- | --- |
| Entry and positioning | Personal navigation exposes For Brands on a phone. The merchant header, offer, signup and login use business destinations. The landing page shows a campaign sample next to an action to create one. | `src/components/site-header.tsx`, `src/app/globals.css`, `src/app/brands/{page.tsx,brands.css}`, `src/lib/platform/account-ui.tsx` |
| First-party form submission | A native signup from Chrome now reaches the intended workspace. First-party form pages preserve the request origin through navigation. Opaque/foreign origins are rejected. Reporting a shared look sends a site-root referrer and keeps the private token out of the referrer. | `next.config.ts`, auth and account presentation, `src/components/wardrobe/PublicLook.tsx`, `tests/auth-ssr.test.mjs`, browser registration and private-report regressions |
| First campaign | A new merchant can choose a business type, enter a name, add one photo and create a draft. Image guidance flags a short edge below 800 px. Optional profile fields can wait. Dashboard activity and completion use stored workspace data. | `BrandQuickStart.tsx`, `BrandQuickStart.module.css`, `BrandWorkspace.tsx`, `WorkspaceTools.tsx` under `src/components/brands`, `src/lib/brands/merchant-journey.ts`, workspace API and merchant activation migration |
| Generation and quality | The studio displays eligible models and available credits. A merchant can report a color, pattern or construction discrepancy. A report withdraws approval from that asset and affected campaigns. Resolving a report keeps final campaign approval in the merchant's hands. Approved photo and video downloads are clearly visible. | `GenerationStudio.tsx`, its CSS module, `src/app/api/brands/assets/[id]/route.ts`, `fal-service.ts`, `fal-contract.ts` and garment review migration |
| AdRadar | The research-to-brief flow keeps source observations and original direction distinct. Provider credential, rate, credit and availability problems have actionable states. Ambiguous charges retain a reservation pending reconciliation. | `src/lib/brands/radar-server.ts`, provider contract tests and authenticated browser tests |
| Editor, gallery and export | Eighteen templates cover women's apparel, menswear, activewear and the existing launch/editorial categories. Cards gained headline size/position, logo sizing and CTA positioning. Approved photos are decoded once per editor session up to its eight-image cache. ZIPs include available product photography and a separate captions file. Three shareable public sample presets keep edits local to the browser tab. | `BrandEditor.tsx`, `DemoEditor.tsx`, `src/lib/brands/{content,canvas}.ts`, `src/app/brands/demo/page.tsx` |
| Packages and payment modes | Pricing explains deliverables, model costs, expiry and commercial review. Separate test/live settings, validation and ledger filters preserve QA balances without granting production purchasing power. Verified payments, refund/dispute holds and source cohorts use the corresponding mode. | `.env.example`, `src/lib/brands/{billing,billing-mode,plans,credits}.ts`, business webhook, `FoundingPackages.tsx`, pricing page, `src/lib/growth/brands.ts`, `src/app/admin/growth/page.tsx` |
| Privacy and erasure | Account settings verifies the current password before deletion, classifies business relationships before destructive side effects and shows a durable private case reference when human fulfillment is required. | Account settings and account action handler, guarded account erasure migration and [operator instructions](docs/BRANDS-ERASURE.md) |
| Organic discovery | Public Brands, pricing and demonstration pages expose structured data when indexable. One Shopify variant-photography workflow joins the resource registry, including sitemap and internal link handling. Private merchant URLs stay outside the public registry. | `BrandPageSchema.tsx`, `src/lib/brands/marketing.ts`, top-level merchant pages, [acquisition guide](docs/BRANDS-GROWTH.md) |
| Verification | Isolated auth, data, file storage, provider fixtures, signed Stripe events and downloadable file assertions cover real entry points. Read-only scripts check public routes, two competitor viewport sizes and local signed-in merchant navigation. | `tests/brand-*.test.*`, `tests/browser/brand*.spec.*`, `tests/fixtures`, `scripts/audit-*.mjs`, `scripts/summarize-merchant-lighthouse.mjs`, [evidence index](docs/audit-evidence/README.md) |

The final runtime commit is `9c16540`. Vercel built the feature preview and kept its sign-in protection active. Production still serves the consumer release. [Draft pull request](https://github.com/usamar98/wearit/pull/1) · [Protected merchant preview](https://wearit-git-codex-wearit-for-brands-otherusama-2557s-projects.vercel.app/brands)

## Deployment units

Apply migrations in file order on a backed-up staging project first. Existing test purchases acquire the historical sandbox mode, and existing merchants can continue to open previous designs. Schema changes received local database coverage. Hosted migrations are an operator step.

1. `20261207020000_brand_payment_modes.sql` adds business payment modes, scoped balances and reservation/workspace routines.
2. `20261207020100_brand_live_attribution.sql` separates opted-in live purchase completions from historical test events.
3. `20261207132355_merchant_activation.sql` stores merchant preferences and atomically creates the starter product and campaign draft.
4. `20261207132438_brand_garment_review.sql` adds private discrepancy reports and approval invalidation.
5. `20261207133255_guarded_account_erasure.sql` classifies account closure and records supervised business requests before personal cleanup.

## Commercial decisions

Merchant value in this release comes from saving time between a garment photo, source-linked research and editable campaign files. An interactive sample, deterministic typography and downloads let a prospect judge the product before subscribing to a service or spending on inference. The comparison covered the public flows of FASHN, Botika, AdCreative.ai, Foreplay, WinningHunter and Accio. [Comparison and sources](docs/audit-evidence/BENCHMARK.md)

Configured package prices continue at $199, $299 and $499 for 365 days. A $99, 30-day pilot is a proposal for a separately approved offer. A $25 initial fal ceiling cannot cover a fully redeemed Max package. Review package capacity, provider authorization and support economics before selling. [Cost model](API_COSTS.md)

Staging still needs real email delivery, a hosted Stripe sandbox checkout, signed webhook delivery, private storage verification and provider account rights. Paid garment output quality depends on a deliberately authorized, capped sample. A registered customer, real sale, margin or advertising result cannot be inferred from the fixture runs. [Acceptance evidence](TEST_REPORT.md) · [Release checklist](LAUNCH_CHECKLIST.md)
