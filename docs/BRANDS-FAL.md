# WearIt for Brands generation

Merchants select a workspace product, review its price, confirm image rights, and submit one image or one five-second film. Standard and advanced edits accept a product photo and an optional authorized model reference. Try-on requires both references. Kling animates an approved still for the selected product. Every output enters the private asset library awaiting approval.

## Model catalog

The rates below were checked against fal’s public model documentation on 7 December 2026. The model pages currently list commercial use. The merchant must hold rights to every source image. Credits shown assume a verified internal allowance of USD 0.05 per credit, rounded up for each generation.

| WearIt use | fal endpoint | Billed output | Estimated USD | Business credits | Availability |
| --- | --- | --- | ---: | ---: | --- |
| Standard product photography | [fal-ai/nano-banana/edit](https://fal.ai/models/fal-ai/nano-banana/edit/llms.txt) | One image | 0.0398 | 1 | Starter, Pro, Max |
| Advanced photography | [fal-ai/nano-banana-2/edit](https://fal.ai/models/fal-ai/nano-banana-2/edit/llms.txt) | One 1K image | 0.08 | 2 | Pro, Max, premium confirmation |
| Budget virtual try-on | [fal-ai/image-apps-v2/virtual-try-on](https://fal.ai/models/fal-ai/image-apps-v2/virtual-try-on/llms.txt) | One image | 0.04 | 1 | Starter, Pro, Max |
| Garment transfer | [fal-ai/fashn/tryon/v1.6](https://fal.ai/models/fal-ai/fashn/tryon/v1.6/llms.txt) | One sample | 0.075 | 2 | Pro, Max, premium confirmation |
| Standard product film | [fal-ai/kling-video/v2.5-turbo/standard/image-to-video](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/standard/image-to-video/llms.txt) | Five seconds | 0.21 | 5 | Pro, Max, video confirmation |
| Premium product film | [fal-ai/kling-video/v2.5-turbo/pro/image-to-video](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/pro/image-to-video/llms.txt) | Five seconds | 0.35 | 7 | Pro, Max, both confirmations |
| Text-to-image concept | [fal-ai/flux-1/schnell](https://fal.ai/models/fal-ai/flux-1/schnell/llms.txt) | One megapixel | 0.003 | 1 for 1 MP | Catalog entry only. This endpoint generates from text. |

The application submits exactly one output. Nano Banana uses FAL’s single-generation limit. The advanced version selects 1K with web and image search disabled. Try-on adapters have their own field mappings. Kling derives its aspect ratio from its input still and always uses a five-second duration. A vertical approved image gives the best starting frame for a vertical advertisement.

Max workspaces can select two or three products for batch photography. The first submission fixes the product list. Each product has its own confirmation, reservation, provider request and result. Closing the batch leaves already submitted jobs in generation history. The studio waits for a merchant to confirm the next item.

Authorized uploaded models and approved synthetic-model photographs can be saved with a reference name, background, lighting, style, framing and aspect ratio in the photography studio. Selecting a saved reference applies those preferences to photo edits. Both Nano Banana edits accept a model reference. Both try-on models require one and use their endpoint-specific garment transfer controls. Kling uses the model already present in its approved starting image.

## Production configuration

| Variable | Value or meaning |
| --- | --- |
| FAL_KEY | Server-side inference key shared with the personal fitting room. [Get a fal key](https://fal.ai/dashboard/keys) |
| ENABLE_BRAND_GENERATION | Default false. Set true to allow confirmed merchant submissions after budget setup. |
| ENABLE_VIDEO_GENERATION | Default false. Set true to offer eligible accounts five-second films. |
| FAL_PRICING_VERIFIED_AT | UTC date in YYYY-MM-DD form, after the operator checks each enabled endpoint against the rate and options in the registry. Update code and quotes if pricing changes. Checks expire after 30 days. |
| BRAND_GENERATION_CREDIT_USD | Default 0.05. Accepts a positive amount up to 0.05 with up to six decimal places. A lower amount increases the credit charge. |
| FAL_APPLICATION_BUDGET_USD | Cumulative application ceiling. Use 25 only after verifying the reported USD 33 balance and at least USD 8 of reserve. |
| FAL_VERIFIED_BALANCE_USD, FAL_BALANCE_VERIFIED_AT | Actual recently checked provider balance and UTC timestamp. Check fal and any other workloads sharing the account. The ledger requires a balance verified within 24 hours. |
| FAL_MINIMUM_RESERVE_USD | At least 8. The ledger enforces this reserve. |
| CRON_SECRET | Strong server-side secret for the protected background reconciler. Configure the five-minute schedule in vercel.json. |
| NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY | Existing application database/authentication settings. Apply the Brands migrations and provision the private brand-media bucket before enabling generation. |

The registry reads the production flags on the server. Inference is disabled when the application is running tests. The ledger also enforces plan, credits, daily limits, concurrency and remaining provider capacity. Pricing checks do not prove the current prepaid balance. Operators must verify account spending separately. Production consent to a merchant job does not authorize a development smoke test. The test suite uses an injected transport and fixture key.

## Job recovery

Reservation creates a durable job before submission. A repeated request key returns the stored job. Each SDK client permits at most one outbound submission per reservation, including SDK retry and backup-domain behavior. If acknowledgement is lost, the reservation is held for review. When fal accepts a request, WearIt records its request ID and polls only that ID. Reconciliation never submits a paid request.

The active studio checks every 12 seconds while visible. The authenticated cron also checks pending jobs after the user leaves. The worker reads provider status and fetches the documented result only after completion. The response must identify the expected request when fal supplies a result ID. The browser sends workspace asset IDs. The server creates one-hour input URLs and asks fal to disable request-history payload storage and expire generated media after one day. Private storage persists the inspected output. Local asset and object keys derive from the job ID so concurrent completion requests converge on one file. [fal queue status](https://fal.ai/docs/api-reference/inference-api/queue/status) · [fal queue result](https://fal.ai/docs/api-reference/inference-api/queue/result) · [fal retention controls](https://fal.ai/docs/documentation/model-apis/media-expiration)

An explicit queue credential rejection releases the reservation. A confirmed terminal server failure can also release credits when provider status and the matching result identify the failed inference. Ambiguous responses, transfer failures and uncertain billing stay on the original job. Expired or unavailable results need operator review against the fal request history. Compare the recorded provider ID with the provider billing report before settling a disputed or missing result. Successful output settlements identify their cost basis as the reserved estimate because the inference response does not supply an invoice line. [fal model billing](https://fal.ai/docs/documentation/model-apis/pricing)

Polling is the completion mechanism. If a future deployment adds webhooks, it must authenticate callbacks and bind the request ID to the saved job. [fal signature verification](https://fal.ai/docs/documentation/model-apis/inference/webhooks)

## Private storage recovery

Pause new submissions with ENABLE_BRAND_GENERATION=false before rolling back application code. Keep the cron, database migrations and private bucket available while accepted jobs finish and disputed requests are reconciled. Each import attempt first registers its own object key in brand_generation_imports. One Postgres transaction chooses the winning file, creates its asset and settles its job. Cron removes losing attempts and uploads abandoned for over 15 minutes. A storage deletion failure leaves a durable record for the next cleanup. The asset deletion route detaches the public-facing reference and records the object key in brand_media_removals until the private object is removed. Retry the same deletion if storage removal failed. A completed job retains a tombstone for its deleted output so a delayed worker cannot publish the photograph again.

For rollback, retain the brand_jobs, brand_assets, brand_generation_imports and brand_media_removals records and their storage objects together. Restore database and private bucket backups from a consistent recovery point if necessary. Check outstanding import/removal rows and match accepted provider IDs against the billing report before resuming spending. Each submission includes the opaque WearIt job ID in the wearit_job request tag to help investigate a lost acknowledgement. Leave the bucket private throughout recovery.

## Local verification

Run **node --import tsx --test tests/brand-fal.test.ts**. Fixtures cover the SDK queue round trip, model-specific schemas, plan-independent spend confirmations, pricing expiry, bounded file import, image conversion and ambiguous submission replay prevention. The test transport never contacts fal. Chargeable generation, actual balance, merchant entitlements, production private storage and a deployed cron require separate operational verification.

Run **node --test tests/brand-generation-db.test.mjs** for concurrent publication, deletion and service-role privilege checks against the real migrations in local Postgres.
