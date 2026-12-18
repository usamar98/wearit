# WearBrief for Brands generation

## Active Fashion Studio

Open `/brands/dashboard` or the homepage. Homepage references are files in `public`. Adding a product saves a draft. Only explicit confirmation submits a paid generation. Use **Create campaign** to keep photography, motion and creator ads together. Older engines remain selectable. A failed request never silently starts another paid render. Review and approve each result before downloading. Use **Animate photo** to pass an approved asset to video generation.

Studio uses the existing Supabase brand schema, private `brand-media` bucket, reconciliation cron, member wallet and Stripe business products. The planner's Look Pass and testing allowance are separate. No additional keys or migrations are needed for an existing installation with the brand migrations applied.

Check `FAL_KEY`, `ENABLE_BRAND_GENERATION`, `ENABLE_VIDEO_GENERATION` and `BRAND_PROVIDER_PAUSED`. Keep generation paused until pricing and the available balance are verified. Review the actual model rates and set `FAL_PRICING_VERIFIED_AT` to the review date. Keep `FAL_VERIFIED_BALANCE_USD` and `FAL_BALANCE_VERIFIED_AT` current. Check the application budget, minimum reserve, daily generation limits and credit value in `.env.example`. Disabled or unaffordable models stay blocked.

### Photography and pricing

[Google Nano Banana 3 Edit](https://fal.ai/models/google/nano-banana-3/edit) supports 1K, 2K and 4K in Photography and Director. The rate is token-based. WearBrief reserves $0.08 at 1K, $0.11 at 2K or $0.19 at 4K per image to cover image output, written direction, model and location references and reasoning. These are application estimates. Confirm actual usage in the fal dashboard. Standard, Fine and Editorial select the previous Nano Banana, Nano Banana 2 and Nano Banana Pro paths.

### AI Fashion Director

Open **AI Video → AI Fashion Director** or the AI Video card in **Create campaign**. Start with a product photo or authorized merchant link. Choose a studio model or upload a permitted adult reference. Location presets use written scene directions. A location photo supplies a separate background reference. The editor also accepts a written location, shot style, custom movement and vertical or wide framing.

1. Confirm the still price to generate an opening frame. This uses the selected photo engine with the garment first, the model second and any private location photo third. Uploading a product or opening the editor never submits a render.
2. Compare the still with the garment and approve it to save the campaign photo. Editing the brief requires a new preview. Approving a preview does not start a video.
3. Confirm the video price to animate that exact approved frame. [Muse Video 2](https://fal.ai/models/meta/muse-video-2/image-to-video) offers 720p from 5 to 30 seconds. [Kling 4.5 Preview](https://fal.ai/models/kling/v4.5-preview/image-to-video) offers 480p drafts or direct 1080p from 5 to 45 seconds. Select in five-second steps. The Classic option uses Kling 2.5 for five seconds and MiniMax for longer videos up to 30 seconds. The server checks workspace, product, campaign, approval and saved scene before reserving the video job.
4. Reopen the campaign to review saved takes, reuse the portrait in UGC Ads or download approved files in the campaign ZIP. **Animate a photo** remains available for an existing image.

Use **Render engine** to switch compatible renderers before submitting. Track, orbit, push-in, tilt-up and locked framing guide the prompt. These directions cannot guarantee exact camera coordinates. For a performance reference use [Kling 3 Pro Motion Control](https://fal.ai/models/fal-ai/kling-video/v3/pro/motion-control) with an authorized, self-contained 3–30 second MP4 up to 3 MB. The 2.6 fallback supports 3–10 seconds. Timing comes from the uploaded clip. Charges for 3 Pro reserve the next whole second. The original sound is disabled.

A [1080p finish](https://fal.ai/models/kling/v4.5-preview/draft-to-video) requires a separately approved 480p draft. WearBrief checks the stored provider expiry, with a maximum provider window of 14 days. At the listed rates a five-second draft costs $0.245 plus $0.985 if finished, or $1.23 combined. Going straight to 1080p costs $0.985. The server resolves the provider ID from an authorized workspace asset and keys the finish reservation by draft asset. No new reservation occurs on approval.

The brief lives in the existing job payload and generated asset metadata. Private location uploads use image assets with `metadata.purpose` set to `location-reference`. They cannot serve as approved campaign photos. The existing permissions, balance checks and cost limits apply. No new API credentials or SQL changes are required.

### Creator ads

Use **Create campaign** to upload a garment or import an authorized product page. In **AI Photography**, choose the creator preset and approve the on-model portrait. Select **Make UGC ad** to reuse it. A merchant who already has a licensed, on-model photograph can choose it directly. **AI Video** uses the same approved frame for motion clips.

**Creator dialogue** starts a 10-second 720p Muse video with native speech and up to 24 words. **Studio voiceover** generates silent modeling direction for Muse, then narrates up to 18 words with [Eleven v4](https://fal.ai/models/elevenlabs/tts/eleven-v4). The [audio merge](https://fal.ai/models/fal-ai/ffmpeg-api/merge-audio-video) ends with the shorter track, up to ten seconds. Check the end of the narration. The job reserves each workflow once and stores intermediate queue IDs so polling can resume after a reload. Ambiguous submissions are held for review.

[Scribe v2](https://fal.ai/models/fal-ai/elevenlabs/speech-to-text/scribe-v2) supplies timed words for both new options. Native speech uses the remuxed AAC audio. Voiceover uses the TTS audio. The ZIP includes the original script and the active SRT. Estimates of $0.808 and $0.826 include the video, one minute of transcription allowance and, where needed, narration and mixing. Review current rates before enabling production billing.

**Creator try-on** uses [Kling O3](https://fal.ai/models/fal-ai/kling-video/o3/standard/reference-to-video) for a ten-second vertical ad with up to 24 words. **Spoken intro** uses [Kling 3 Pro](https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video) for 15 seconds in the source framing. Its first seven seconds allow 15 words, followed by two garment shots. Both use native speech. Confirm adult creator permission and the quote before rendering. Check the actual voice, mouth movement and product details before approving.

The two older ad options have estimates of $1.12 and $2.52 per render. With the example $0.05 credit value these require 23 and 51 generation credits. Both require Pro access or higher. The default `BRAND_DAILY_GENERATION_USD=1` blocks both. Keep spending limits aligned with the available provider balance and intended daily spend. No additional API key is required.

Older engines, edited subtitles and clips without usable word timings use the script or corrected text and estimated audio pauses. When audio decoding is unavailable, timing follows the script alone. Edit the wording in the player and save it to the video asset. The original script and audio remain intact. Browser MP4 rendering uses WebCodecs and Mediabunny when available. The original MP4 and SRT work as separate downloads. The ZIP contains approved photos, videos, original spoken ads, scripts and matching SRT files from the displayed project history. The browser limits ZIP inputs to 150 MB.

Run `npm run build` followed by `npm run test:browser -- tests/browser/fashion-studio.spec.mjs` for a local, mocked walkthrough.

### Homepage reference films

The local muted cuts in `public/studio-films` use [Mixkit Free License](https://mixkit.co/license/#videoFree) footage. These are edited creative references, separate from customer output. Their posters are frames from the edits. No provider call or external video request occurs during playback.

- Editorial uses [urban portrait](https://mixkit.co/free-stock-video/stylish-model-posing-in-urban-setting-100678/) and [fashion editorial](https://mixkit.co/free-stock-video/model-posing-for-fashion-editorial-100697/).
- Streetwear uses [city walk](https://mixkit.co/free-stock-video/man-walking-among-traffic-in-the-city-101/) and [crosswalk](https://mixkit.co/free-stock-video/couple-on-crosswalk-in-slow-motion-133/).
- Movement uses [studio turn](https://mixkit.co/free-stock-video/cat-walk-of-a-young-beautiful-model-wearing-a-white-52270/).
- Camera direction uses [editorial menswear](https://mixkit.co/free-stock-video/catwalk-of-a-man-modeling-old-fashion-clothes-41472/).

### Style Library ad references

The six ad previews are muted 4:5 edits from the [Mixkit Stock Video Free License](https://mixkit.co/license/#videoFree) clips below. Only the edited videos and their WebP poster frames ship with the site. The headlines and calls to action are localized HTML, timed to the cuts in `src/components/studio/presets.ts`. When replacing a film, update the poster and check the headline and closing cue times in seconds.

| File stem | Headline | Source footage |
| --- | --- | --- |
| `ad-cinema` | In the rain | [opening the umbrella](https://mixkit.co/free-stock-video/young-woman-in-a-park-opening-her-umbrella-to-cover-18218/), [red dress](https://mixkit.co/free-stock-video/fashion-woman-dressed-in-red-18208/), [portrait in the rain](https://mixkit.co/free-stock-video/girl-walking-through-a-park-with-an-umbrella-in-the-18219/) |
| `ad-walk` | Off duty | [tracking shot](https://mixkit.co/free-stock-video/young-man-walking-listening-to-music-from-his-headphones-4855/), [footsteps](https://mixkit.co/free-stock-video/footsteps-of-a-young-man-walking-down-the-street-4893/) |
| `ad-push` | The winter edit | [putting on the coat](https://mixkit.co/free-stock-video/stylish-old-fashion-male-model-putting-on-a-coat-41491/), [low angle](https://mixkit.co/free-stock-video/model-wearing-old-fashion-in-an-old-and-worn-place-41489/) |
| `ad-runway` | In silver | [runway entrance](https://mixkit.co/free-stock-video/a-lgbtq-person-dressed-in-white-does-a-catwalk-towards-99937/), [tracking shot](https://mixkit.co/free-stock-video/a-young-lgbtq-member-confidently-doing-a-catwalk-in-a-99941/), [turn](https://mixkit.co/free-stock-video/a-stylish-lgbtq-dancer-in-a-vibrant-setting-walks-towards-99944/) |
| `ad-detail` | Soft layers | [dress in motion](https://mixkit.co/free-stock-video/woman-posing-for-the-camera-in-the-middle-of-a-34404/), [close-up](https://mixkit.co/free-stock-video/model-looking-captivating-at-the-camera-34400/) |
| `ad-turn` | Night drive | [mirror](https://mixkit.co/free-stock-video/woman-fixing-the-rearview-mirror-of-a-car-44559/), [car exit](https://mixkit.co/free-stock-video/stylish-woman-getting-out-of-a-camaro-in-a-parking-44554/), [jacket reveal](https://mixkit.co/free-stock-video/stylish-woman-leaning-in-a-camaro-44556/) |

The library links open the corresponding motion presets in AI Video. Stock footage is used for display only. Video generation uses the customer's own approved photo.

## Historical campaign tools

The remaining notes describe provider capabilities from the earlier campaign application. Only the models in `src/lib/brands/fashion-studio.ts` accept new studio jobs. The active UGC workflow and downloads are described above.

Merchants review the generation quote and confirm rights to the inputs before each submission. Every generated photo and video enters the private asset library for approval. Campaign jobs retain the product and campaign so merchants can reuse approved assets and download them together.

Video ads opens with a 15-second, three-shot fashion ad. Use an approved on-model product photo and choose a runway walk, editorial modeling sequence or spoken product introduction. The presenter delivers one editable line during the opening shot. The intro uses Kling’s native audio. Review the garment in motion and listen to the delivery before approving the MP4 for the campaign ZIP. [Kling 3 Pro input schema and pricing](https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video/llms.txt)

For a custom ad, select MiniMax H3 Max, choose an approved product photo, write one brief and select a whole number of seconds from 5 through 30. H3 Max uses its 1080P setting. Ads through 15 seconds use one generated take. Longer ads use two takes of similar length. The final assembly trims the takes to a single timeline and produces one MP4 for review, approval and campaign export. [MiniMax H3 Max](https://fal.ai/models/minimax/h3-max/image-to-video/llms.txt) · [fal video composition](https://fal.ai/models/fal-ai/ffmpeg-api/compose/api)

For a five-second single take, choose the short clip format. It includes 19 editable movement directions. Kling 2.5 Pro accepts an optional second approved photograph of the same product as its final frame. The estimate is $0.35 with either one or two frames. [Kling 2.5 Pro documentation](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/pro/image-to-video/llms.txt)

## Model catalog

The rates below were checked against fal’s public model documentation on 7 December 2026, with the Nano Banana Pro and Kling 3 Pro rates checked on 8 December. The model pages currently list commercial use. The merchant must hold rights to every source image. Credits shown assume a verified internal allowance of USD 0.05 per credit, rounded up for each generation.

| WearBrief use | fal endpoint | Billed output | Estimated USD | Business credits | Availability |
| --- | --- | --- | ---: | ---: | --- |
| Standard product photography | [fal-ai/nano-banana/edit](https://fal.ai/models/fal-ai/nano-banana/edit/llms.txt) | One image | 0.0398 | 1 | Starter, Pro, Max |
| Advanced photography | [fal-ai/nano-banana-2/edit](https://fal.ai/models/fal-ai/nano-banana-2/edit/llms.txt) | One 1K image | 0.08 | 2 | Pro, Max, premium confirmation |
| Editorial photography | [fal-ai/nano-banana-pro/edit](https://fal.ai/models/fal-ai/nano-banana-pro/edit/llms.txt) | One 2K image | 0.15 | 3 | Pro, Max, premium confirmation |
| Budget virtual try-on | [fal-ai/image-apps-v2/virtual-try-on](https://fal.ai/models/fal-ai/image-apps-v2/virtual-try-on/llms.txt) | One image | 0.04 | 1 | Starter, Pro, Max |
| Garment transfer | [fal-ai/fashn/tryon/v1.6](https://fal.ai/models/fal-ai/fashn/tryon/v1.6/llms.txt) | One sample | 0.075 | 2 | Pro, Max, premium confirmation |
| Standard product film | [fal-ai/kling-video/v2.5-turbo/standard/image-to-video](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/standard/image-to-video/llms.txt) | Five seconds | 0.21 | 5 | Pro, Max, video confirmation |
| Premium product film | [fal-ai/kling-video/v2.5-turbo/pro/image-to-video](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/pro/image-to-video/llms.txt) | Five seconds | 0.35 | 7 | Pro, Max, both confirmations |
| Kling 3 Pro product film | [fal-ai/kling-video/v3/pro/image-to-video](https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video/llms.txt) | Five seconds, audio disabled | 0.56 | 12 | Pro, Max, both confirmations |
| Runway or editorial ad | [Kling 3 Pro](https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video/llms.txt) | 15 seconds, three shots, silent | 1.68 | 34 | Pro, Max, both confirmations |
| Spoken product introduction | [Kling 3 Pro](https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video/llms.txt) | 15 seconds, three shots, native audio | 2.52 | 51 | Pro, Max, both confirmations |
| Custom MiniMax video ad | [H3 Max image-to-video](https://fal.ai/models/minimax/h3-max/image-to-video/llms.txt) and [FFmpeg Compose](https://fal.ai/models/fal-ai/ffmpeg-api/compose/llms.txt) | 5–30 seconds, trimmed to order | 0.801–4.806 expected | 20–103 reserved | Pro, Max, both confirmations |
| Text-to-image concept | [fal-ai/flux-1/schnell](https://fal.ai/models/fal-ai/flux-1/schnell/llms.txt) | One megapixel | 0.003 | 1 for 1 MP | Catalog entry only. This endpoint generates from text. |
| Talking ad | [Kling O3 Standard](https://fal.ai/models/fal-ai/kling-video/o3/standard/reference-to-video) | 10-second vertical video with generated speech | 1.12 | 23 | Pro, Max |
| Brand model | [Nano Banana 2](https://fal.ai/models/fal-ai/nano-banana-2) | One 1K portrait | 0.08 | 2 | Pro, Max |
| Outfit photography | [Nano Banana 2 Edit](https://fal.ai/models/fal-ai/nano-banana-2/edit) | One 1K photograph featuring 2–4 products | 0.08 | 2 | Pro, Max |
| Reframe photo | [Image Reframe](https://fal.ai/models/fal-ai/image-editing/reframe) | One square, portrait or landscape image | 0.04 | 1 | Starter, Pro, Max |
| Remove background | [Bria Background Remove](https://fal.ai/models/fal-ai/bria/background/remove) | One unprompted image, transparent PNG | 0.018 | 1 | Starter, Pro, Max, image utilities enabled |
| Upscale photo | [Clarity Upscaler](https://fal.ai/models/fal-ai/clarity-upscaler) | 2× both dimensions, up to 4 MP at $0.03/MP | 0.12 ceiling | 3 | Starter, Pro, Max, image utilities enabled |
| Transfer motion | [Kling 2.6 Motion Control](https://fal.ai/models/fal-ai/kling-video/v2.6/standard/motion-control) | Up to 10 seconds at $0.07 per second | 0.70 ceiling | 14 | Pro, Max |
| Upscale video | [ByteDance Video Upscaler](https://fal.ai/models/fal-ai/bytedance-upscaler/upscale/video) | Up to 10 seconds of 4K video at 30 fps | 0.288 ceiling | 6 | Pro, Max |

### Studio workflow

Create a **Brand model** from appearance, hair, age and build. Approve the portrait and choose **Use in photography** to apply it to a shoot. **Outfit photography** takes the main garment and up to three additional workspace products, with an optional saved model. Open the tool from a campaign to include the result in its package.

Use an approved on-model photo in **Talking ads**. Choose a script starter or write up to 24 words. Play the result with sound and compare it with the submitted script. The campaign ZIP includes the approved video and its submitted script in `advertising-copy.txt`. In **Media tools**, choose a new frame, apply movement from a 3–10 second reference clip, or upscale an approved product video up to 10 seconds long. A newly uploaded motion reference must be a self-contained MP4 of at most 3 MiB. Each edit creates a separate reviewable asset.

The studio submits one output per confirmation. Shot setups apply framing, lighting, subject, aspect ratio and style together. The 2K editorial photo option disables web search. FASHN uses its quality setting for both the merchant studio and the personal fitting room. The short clip uses the approved still’s framing. The 15-second fashion ad uses the same model and garment as the starting image across three directed shots.

Max workspaces can select two or three products for batch photography. The first submission fixes the product list. Each product has its own confirmation, reservation, provider request and result. Closing the batch leaves already submitted jobs in generation history. The studio waits for a merchant to confirm the next item.

Authorized uploaded models and approved synthetic-model photographs can be saved with a reference name, background, lighting, style, framing and aspect ratio in the photography studio. Selecting a saved reference applies those preferences to photo edits. All three Nano Banana edits accept a model reference. Both try-on models require one and use their endpoint-specific garment transfer controls. Kling uses the model already present in its approved starting image.

## Production configuration

MiniMax uses the existing fal key and video generation settings. At the December 9, 2026 rates, H3 Max at 1080P costs $0.16 per generated second and composition costs $0.0002 per output second. H3 Max can return a take around 0.7 seconds longer than requested, so WearBrief reserves one extra billable second per take. For a 30-second ad the expected provider cost is $4.806 and the reservation is $5.126. The remaining daily allowance, unspent application budget and available provider balance above reserve must each cover that amount. [H3 Max pricing and runtime](https://fal.ai/models/minimax/h3-max/image-to-video/llms.txt) · [Composition pricing](https://fal.ai/models/fal-ai/ffmpeg-api/compose/llms.txt)

| Variable | Value or meaning |
| --- | --- |
| FAL_KEY | Server-side inference key shared with the personal fitting room. [Get a fal key](https://fal.ai/dashboard/keys) |
| ENABLE_BRAND_GENERATION | Default false. Set true to allow confirmed merchant submissions after budget setup. |
| ENABLE_BRAND_IMAGE_UTILITIES | Default false. Enables private background removal and 2× image upscaling after the cutout PNG migration and regular fal spending controls are configured. |
| ENABLE_VIDEO_GENERATION | Default false. Set true to offer eligible accounts product films, talking ads, motion transfer and video upscaling. |
| BRAND_DAILY_GENERATION_USD | Rolling per-user generation spending limit. The default is 1 USD. A 15-second runway or editorial ad needs 1.68 USD remaining. A spoken product introduction needs 2.52 USD. The application budget and verified provider balance above reserve must also cover the job. |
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

## Private image utilities

Both hosted models list commercial use on their fal model cards. Bria receives an image URL only. Adding a prompt changes its billing tier. Clarity receives a signed workspace image, fixed 2× scaling, low creativity, high resemblance and the enabled safety checker. Its published rate is per megapixel. The registry uses a 4 MP maximum when reserving provider spend and shows the fixed application credit quote before the merchant confirms. The ledger labels a completed job's recorded amount as a reserved estimate until reconciled against provider billing. [Bria schema](https://fal.ai/models/fal-ai/bria/background/remove/api) · [Clarity schema](https://fal.ai/models/fal-ai/clarity-upscaler/api)

Both operations require an approved photo linked to the selected workspace product and campaign. WearBrief decodes the private source before reserving credits, with a 12 MB file limit, single-frame raster formats and bounded dimensions. Bria accepts up to 4 MP and its stored PNG must contain both transparency and visible pixels. Clarity accepts up to 1 MP. A published upscale must measure exactly twice the original width and height. Outputs enter the usual private garment review and can be added to a campaign after approval. The migration is `20261208220000_brand_cutout_png.sql`.

## Local verification

Run **node --import tsx --test tests/brand-fal.test.ts tests/brand-image-utilities.test.ts**. Fixtures cover the SDK queue round trip, model-specific schemas, plan-independent spend confirmations, pricing expiry, bounded file import, image conversion, PNG transparency and ambiguous submission replay prevention. The test transport never contacts fal. Chargeable generation, actual balance, merchant entitlements, production private storage and a deployed cron require separate operational verification.

Run **node --test tests/brand-generation-db.test.mjs** for concurrent publication, deletion and service-role privilege checks against the real migrations in local Postgres.
