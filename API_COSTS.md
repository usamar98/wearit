# WearBrief delivery costs

## WearBrief V3 · December 8, 2026

Current business checkout offers $99 lifetime software access through December 16 in Karachi, then $99 monthly or $990 yearly. The application assigns finite allowances. The older Starter/Pro/Max pricing analysis below describes a previous offer. No production price or account balance was changed for V3. [Offer definitions](src/lib/brands/plans.ts)

| Operation | Planning estimate in USD | Controls |
| --- | ---: | --- |
| Merchant Demand Radar | Up to $0.01332 for one Google Labs task, seed plus ten related items | One research credit on a new completed request. A workspace cache hit is free. A cumulative cap, member permissions, daily limits and in-flight reservations gate spending. [Published rates](https://dataforseo.com/pricing/dataforseo-labs/dataforseo-google-api) |
| Standard product photograph | $0.0398 per image | One generation credit at the default credit unit. Approve the image once, then reuse it. [Registry](src/lib/brands/fal-registry.ts) |
| Five-second motion from a still | $0.21 Standard, $0.35 Pro, $0.56 Cinema | The selected model determines the quote. Preset browsing and prompt editing are free. Model switches, balance, daily caps and video confirmation apply. [Registry](src/lib/brands/fal-registry.ts) |
| Remove a background with Bria | $0.018 per approved image at the prompt-free rate | Optional workspace utility. WearBrief limits input size and imports a transparent PNG. [Bria contract](https://fal.ai/models/fal-ai/bria/background/remove/llms.txt) |
| Enlarge a product photo with Clarity | Up to $0.12 per image | Fixed 2× enlargement of a verified input up to one megapixel yields at most four megapixels, at $0.03 per megapixel. The merchant sees the maximum before requesting a job. [Clarity contract](https://fal.ai/models/fal-ai/clarity-upscaler/llms.txt) |
| Standard draft, manual layouts, ZIP, ad resize | $0 in inference | Existing application hosting and storage still apply. A merchant can edit the draft without invoking a model. |
| Optional Gemini planner rewrite | Operator-configured maximum per request | One research credit, explicit confirmation and a separate Gemini budget. Without a positive estimate and budget the rewrite is disabled. |
| Operator keyword research | Per-task and returned-item rates for each selected endpoint | Always preview the request counts, conservative ceiling and cache coverage in the private CLI before authorizing a run. [Research operator guide](SEO_COMPETITOR_REPORT.md) |

At the default model prices, a package of four standard photos and one standard video estimates **$0.3692 in fal inference and nine generation credits**. Adding one uncached Demand Radar lookup brings the planning estimate to **$0.38252**, excluding any optional copy model, AdRadar lookup, redos, tax, storage or card processing. Templates, carousels and the approved ZIP reuse the images. This is per package, not a lifetime delivery-cost projection. Configure provider budgets against actual receipts and held reservations. Storage, payment fees, refunds, hosting and failed outputs are modeled below.

The fal billing dashboard redirected to sign-in during the December 8 check. The current balance is unknown, including the earlier $33 estimate. Keep the example budget at zero until an operator verifies the account balance and authorizes a spending limit. [fal billing dashboard](https://fal.ai/dashboard/billing)

**December 7, 2026 · USD.** Keep the existing one-time $199 Starter, $299 Pro and $499 Max prices for launch validation. At full credit use and ten active merchants sharing production hosting, estimated delivery costs are **$74.53, $112.29 and $202.72** per customer over 365 days. The model assumes ten continuously active accounts, conservative research rates and no refunds. The $99 pilot below is a proposal. This audit made no live purchases, provider calls, price changes or account funding changes. [Configured packages](src/lib/brands/plans.ts) · [Billing and entitlements](docs/BRANDS-BILLING.md)

## What a generation costs

These are published rates for the specified endpoint and request options. WearIt requests one result, records a server quote and charges whole business generation credits, rounded up at a configured $0.05 allowance per credit. Model pages displayed commercial-use eligibility. Each merchant still needs rights to their garment photo, logos and model likeness. Actual invoices, account access, garment preservation and elapsed processing time need a staging sample. [Model registry](src/lib/brands/fal-registry.ts) · [fal billing](https://fal.ai/docs/documentation/model-apis/pricing)

| Model and WearIt use | Billed output | USD | Credits | Eligible packages |
| --- | --- | ---: | ---: | --- |
| [Nano Banana edit](https://fal.ai/models/fal-ai/nano-banana/edit/llms.txt), standard product photography | 1 image | 0.0398 | 1 | Starter, Pro, Max |
| [Nano Banana 2 edit](https://fal.ai/models/fal-ai/nano-banana-2/edit/llms.txt), advanced photography | 1 image at 1K, search off | 0.08 | 2 | Pro, Max |
| [Virtual try-on](https://fal.ai/models/fal-ai/image-apps-v2/virtual-try-on/llms.txt), budget garment transfer | 1 image | 0.04 | 1 | Starter, Pro, Max |
| [FASHN v1.6](https://fal.ai/models/fal-ai/fashn/tryon/v1.6/llms.txt), garment transfer | 1 sample | 0.075 | 2 | Pro, Max |
| [Kling 2.5 Standard](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/standard/image-to-video/llms.txt), motion from approved still | 5 seconds | 0.21 | 5 | Pro, Max |
| [Kling 2.5 Pro](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/pro/image-to-video/llms.txt), premium motion | 5 seconds | 0.35 | 7 | Pro, Max |
| [Flux Schnell](https://fal.ai/models/fal-ai/flux-1/schnell/llms.txt), text-to-image | 1 megapixel | 0.003 | — | Catalog reference only |

One standard still and one five-second standard clip use six credits and carry a $0.2498 fal estimate. Pro's 350 credits could fund 350 standard stills, 70 standard films from existing approved stills, or a mix. Max's 800 credits could fund 800 standard stills or 160 standard films from approved stills. An additional batch item consumes its own credits and needs confirmation. Model availability and pack balances govern the actual mix. [Studio model contracts](docs/BRANDS-FAL.md)

## Research and optional language-model costs

ScrapeCreators publishes a $47 pack of 25,000 base credits, equivalent to $0.00188 per provider credit. An ad search, page or detail request can consume a provider-specific number of credits. WearIt spends one **business research credit** for an eligible paid operation. It caches results, keeps the two credit systems separate and requires a verified maximum dollar cost per request before enabling paid research. The table budgets **$0.05 per business research credit** as a planning assumption. Verify both the account tariff for each enabled endpoint and permitted display rights. A paid provider pack can also require a $47 up-front cash purchase even when the modeled usage is only a few dollars. [ScrapeCreators pricing](https://scrapecreators.com/#pricing) · [AdRadar endpoint audit](docs/audit-evidence/STUDIO.md)

AI analysis and copy each draw from the same research pool. Manual worksheets and editing incur zero model usage. For example, published standard Gemini 2.5 Flash-Lite text pricing is $0.10 per million input tokens and $0.40 per million output tokens, including thinking tokens. At 2,000 input and 800 billable output tokens, one request would cost **$0.00052**, assuming no tools, caching, audio or grounding. This example fits within the research allowance already counted below. Recalculate against the actual account-enabled model, token limits and rates before setting `BRAND_ANALYSIS_MAX_REQUEST_USD` or `GEMINI_BRAND_APPLICATION_BUDGET_USD`. The audit had no configured Gemini account. [Google Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-2.5-flash-lite)

## Full-use package economics

Each row assumes all credits are consumed during the paid term. Storage uses average GB held throughout the term. Transfer is total uncached GB downloaded during that term. The failure allowance is **10% of combined generation and research estimates** for provider-billed unsuccessful or disputed work. This models an operator expense and grants no automatic retries. Amounts below use unrounded arithmetic, then round to cents.

| One-time package | Term | Workspaces | Generation / research credits | Average storage | Total transfer |
| --- | ---: | ---: | ---: | ---: | ---: |
| $199 Starter | 365 days | 1 | 150 / 100 | 1 GB | 5 GB |
| $299 Pro | 365 days | 3 | 350 / 500 | 3 GB | 20 GB |
| $499 Max | 365 days | 10 | 800 / 1,500 | 8 GB | 60 GB |
| Proposed $99 pilot | 30 days | 1 | 30 / 25 | 0.5 GB | 2 GB |

| Estimated cost per sale | Starter | Pro | Max | Proposed pilot |
| --- | ---: | ---: | ---: | ---: |
| Generation at $0.05 per credit | $7.50 | $17.50 | $40.00 | $1.50 |
| Research including optional Gemini at $0.05 per credit | $5.00 | $25.00 | $75.00 | $1.25 |
| Failed-job contingency | $1.25 | $4.25 | $11.50 | $0.28 |
| Object storage | $0.26 | $0.77 | $2.04 | $0.01 |
| Uncached transfer | $0.45 | $1.80 | $5.40 | $0.18 |
| Shared infrastructure at ten active merchants | $54.00 | $54.00 | $54.00 | $4.50 |
| Illustrative US domestic Stripe card fee | $6.07 | $8.97 | $14.77 | $3.17 |
| **Total delivery cost** | **$74.53** | **$112.29** | **$202.72** | **$10.89** |
| **Sale less delivery cost** | **$124.47** | **$186.71** | **$296.28** | **$88.11** |
| Share of sale remaining | 62.5% | 62.4% | 59.4% | 89.0% |

Supabase Pro starts at $25 per month, includes 100 GB file storage and 250 GB uncached egress and lists marginal overages at $0.0213 per GB-month for storage and $0.09 per GB for uncached egress. The model charges the marginal rate to each merchant even when the shared included allowance absorbs it. Actual usage depends on source sizes, output mix, retention, repeated previews and downloads. If assets remain beyond a package term, each extra 1 GB retained for another year adds $0.2556 at the marginal rate. [Supabase pricing](https://supabase.com/pricing)

Vercel Pro lists $20 monthly for one deploying seat and includes a $20 usage credit. The shared base in this model is $45 per month across Vercel and Supabase, assuming one deploying seat, one project and no add-ons or compute overages. Ten active merchants allocate $4.50 each per month. At 100, the annual allocation is $5.40 per merchant. At one, the full annual infrastructure bill would be $540 before provider usage. Existing consumer traffic, additional seats, database compute, functions and higher egress can change the allocation. [Vercel Pro pricing](https://vercel.com/docs/plans/pro-plan) · [Supabase pricing](https://supabase.com/pricing)

The card fee uses the published US baseline of 2.9% plus $0.30 on one successful domestic transaction. Account country, payment method, international cards, currency conversion, disputes and tax can change the fee. Remaining contribution is before support labor, acquisition, refunds, chargebacks and tax. For example, a 30-minute onboarding session budgeted at $20 per hour reduces pilot contribution by $10. The configured merchant fee schedule and actual invoices still need verification. [Stripe pricing](https://stripe.com/pricing)

**$99 pilot recommendation.** Offer a small cohort one workspace, 30 days, 30 generation credits for standard stills, 25 research credits, editable campaigns and manual export. Measure weekly activations, accepted images per product, paid failures, support minutes and repeat exports before extending the offer. This needs an approved separate price, a 30-day fulfillment path and explicit end-of-term support terms. The current three packages grant 365 days. Additional generation or research requires a separately purchased configured package under current billing. The product has no recurring competitor monitoring charge or automatic provider top-up. [Billing design](docs/BRANDS-BILLING.md)

## Cash available and spending controls

The owner reported about $33 at fal. No account balance was verified. With an **actually verified $33**, an $8 minimum reserve and zero other commitments, at most **$25** could be available for application work. Other workloads, unsettled jobs and a smaller operator-approved cap lower the amount. One Max customer's full-use $40 generation allowance already exceeds that illustrative $25 working balance. Provision funding or limit the pilot cohort before promising full use. ScrapeCreators and Gemini need their own balances and caps. Stripe sales, consumer credits and business credit grants do not replenish provider accounts automatically. [Budget implementation](src/lib/brands/test-budget.ts) · [Reservation and settlement](src/lib/brands/credits.ts)

The database reserves credits and provider dollars atomically, enforces the package, workspace, per-user daily job/dollar limits and concurrent requests, and records provider/job IDs. At 80% of a provider ceiling it records a spending alert. Confirmed zero-charge failures may release reservations. Unknown submission outcomes keep their original job and hold for reconciliation. A fresh fal balance verification is required within 24 hours, recent model price verification within 30 days, and the cumulative cap must include prior ledger activity. Operators should reconcile the dashboard and invoice against held and completed requests before raising a cap. [Credit ledger and monitoring](docs/BRANDS-BILLING.md) · [Provider workflow tests](docs/audit-evidence/STUDIO.md)

### Proposed staging check, maximum $3 total

1. Keep provider caps at zero and new submissions paused until the owner explicitly approves the staging test. Confirm the private staging workspace, current account balance, disabled auto top-ups, recent model price, an authorized garment photo and consent to submit it.
2. Use isolated staging credentials and an isolated staging ledger. Record the balance, current time, outstanding reservations and model rate. Preserve at least $8 at fal. With approval, set the staging application and live-test ceilings to at most $3, enable the live-test guard and standard photography, keep video off and constrain the test user to a single concurrent job. Document the settings and the approver. The SQL ceiling is cumulative, including previously recorded spend.
3. Submit **one standard photograph** at the current $0.0398 estimate (one credit). Keep its WearIt and fal request IDs. Poll the original request through completion. Check color, fabric, logo, seams and silhouette against the private original. Record elapsed time, actual account debit, storage delivery, approval and decoded download.
4. Stop after the single output, even if funds remain. If acknowledgement or billing is uncertain, pause, keep the hold and reconcile against fal using the original ID. Further model comparisons or a video require a separate explicit go-ahead within the same $3 cumulative limit. Restore the pause and zero test ceiling and record the before/after balance and any discrepancy.

This audit verified published documentation, local application controls and fixture-backed workflows. Paid inference quality and latency, hosted account permissions, contractual ad pricing, real card fees and live spend remain open until the respective account owners verify them. [Provider evidence](docs/audit-evidence/STUDIO.md)

## Image-to-video candidates for approved garment photography

Public fal catalog review, 8 December 2026. Kling 2.5 Turbo Standard is the registered baseline in `src/lib/brands/fal-registry.ts`. WearBrief fixes that operation at one five-second clip and applies its generation controls. The other three endpoints below are publicly listed research candidates. This review added no adapter or checkout entitlement and generated no video.

| Model and exact fal endpoint | Inputs and duration supported by fal | Published billing and sample cost in USD |
| --- | --- | --- |
| Kling 2.5 Turbo Standard · `fal-ai/kling-video/v2.5-turbo/standard/image-to-video` | Starting image URL and motion prompt. Optional negative prompt and guidance scale. The API accepts 5 or 10 seconds. | $0.21 for 5 seconds, then $0.042 per additional second. The registered $0.21 WearBrief estimate covers one 5-second clip. [Catalog and pricing](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/standard/image-to-video) · [API schema](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/standard/image-to-video/api) |
| MiniMax Hailuo 02 Standard · `fal-ai/minimax/hailuo-02/standard/image-to-video` | Starting image and prompt, optional end image and prompt optimization. 6 or 10 seconds at 512p or 768p. | $0.045 per second at 768p or approximately $0.017 per second at 512p. One 6-second clip costs $0.27 at 768p or approximately $0.102 at 512p. [Catalog and pricing](https://fal.ai/models/fal-ai/minimax/hailuo-02/standard/image-to-video) · [API schema](https://fal.ai/models/fal-ai/minimax/hailuo-02/standard/image-to-video/api) |
| ByteDance Seedance 1.5 Pro · `fal-ai/bytedance/seedance/v1.5/pro/image-to-video` | Starting image and prompt, optional end frame, fixed-camera control and audio toggle. 4–12 seconds in whole seconds at 480p, 720p or 1080p. Audio defaults on. | $1.20 per million output video tokens with audio off, $2.40 with audio on. Tokens = width × height × frames per second × seconds ÷ 1,024. At exactly 1280 × 720, 24 fps and 5 seconds this is 108,000 tokens, or $0.1296 silent and $0.2592 with audio. Use actual output geometry when quoting other crops. [Catalog and pricing](https://fal.ai/models/fal-ai/bytedance/seedance/v1.5/pro/image-to-video) · [API schema](https://fal.ai/models/fal-ai/bytedance/seedance/v1.5/pro/image-to-video/api) |
| Wan 2.6 · `wan/v2.6/image-to-video` | Starting image and motion prompt. Optional audio URL, negative prompt and prompt expansion. 5, 10 or 15 seconds. Choice of 720p or 1080p, with 1080p the API default. | $0.10 per second at 720p and $0.15 per second at 1080p. Five seconds costs $0.50 or $0.75 respectively. Set resolution explicitly when estimating the reservation. [Catalog and pricing](https://fal.ai/models/wan/v2.6/image-to-video) · [API schema](https://fal.ai/models/wan/v2.6/image-to-video/api) |

Each cited catalog page carries fal's commercial-use label. fal's terms require rights and consents for uploaded material. A merchant still needs authorization for the model's likeness, garment assets, brand marks and any soundtrack. Account availability and permission to distribute a specific output require separate verification. [fal terms](https://fal.ai/legal/terms-of-service) · [Acceptable use](https://fal.ai/legal/acceptable-use-policy)

**First comparison to authorize:** Kling Standard alongside silent Seedance 1.5 Pro. Both support a five-second clip from the same approved frame. Seedance's fixed-camera option and lower illustrative 720p cost make it worth testing. Model fidelity, completion time and final account debit are unknown until measured.

1. Select one rights-cleared on-model garment photo with countable fasteners, a repeated stripe or check, a visible hem and a known logo or label. Save the approved original, pixel dimensions and annotated detail crops. Use a second rights-cleared garment with a different construction before promoting any winner.
2. Obtain separate approval for the precise endpoints, output sizes and maximum spend. For the first SKU, one baseline and one Seedance clip at the sample settings above estimate $0.3396 combined. Adding one 6-second Hailuo 768p clip and one 5-second Wan 720p clip would bring that SKU's estimate to $1.1096. These are planning figures, not existing authorizations. Recheck prices, current balance, outstanding holds and the remaining staging cap. Reserve one output per model with no automatic regeneration.
3. Start each clip from the identical file, using a single modest movement, stable light and the same written direction. Set resolution and duration explicitly when supported, disable optional audio and prompt rewriting when supported, and omit soundtracks and end frames. Record provider request ID, submitted parameters, elapsed time, decoded dimensions and actual debit. Record MiniMax's extra second as a comparison difference.
4. Review the first, middle and final frames against the source at full resolution, then play the complete clip at normal speed. Two reviewers independently mark pass/fail for silhouette and fit, material color, stripe continuity, logo/text integrity and fastener count. Any changed logo, invented or missing fastener, or material pattern discontinuity rejects the clip. Also record crop and flicker problems. Compare **actual provider cost per accepted clip** and elapsed time across the two SKUs. A run with zero accepted clips has no cost-per-accepted value. Enable a candidate only after garment fidelity, actual billing, usage rights and reliable reservations have all been verified.
