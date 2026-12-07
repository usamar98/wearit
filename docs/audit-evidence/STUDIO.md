# Studio and advertising provider audit

## Findings and changes

| Finding at the initial revision | Customer impact | Change and evidence |
| --- | --- | --- |
| On an output, the studio offered a source comparison and approval, with no way to record a garment discrepancy. The only library actions were approval, download and deletion. | A known flaw could remain in a publication-approved campaign. | A private, persisted garment report now records the affected detail and an optional note. Reporting withdraws approval from the output and campaigns using it. Explicitly resolving the current report approves only the asset. The campaign still needs approval. The transaction locks the same media row as design approval. |
| Model controls used global provider availability even when a workspace lacked sufficient credits or the required package. | A merchant could fill the form and discover the account restriction only after submitting. | Studio quote history includes the actual workspace balance and the eligibility of each model. The existing database reservation independently enforces entitlement and budget at submit time. |
| Upstream quota, invalid account credentials and an unavailable advertising service shared generic copy. | Merchants and support could not distinguish an account issue from a temporary request limit. | AdRadar now reports these conditions separately. Only an explicit zero provider charge releases the research credit immediately. Unknown billing status enters reconciliation. |
| The first browser suite seeded a saved ad directly; its generation adapter tests ended before workspace storage and merchant approval. | A green suite did not establish that an authenticated shopper could connect these components. | The additional browser flows use the actual SDK, application handlers, database migrations, authenticated storage and editor with provider responses supplied exclusively inside an isolated test process. |

## Public documentation review

Checked December 7, 2026. No inference endpoint, ad search, billing account or paid status API was contacted. Only public documentation was read. The application takes one output per confirmation and never upgrades the model as a fallback.

| fal model | Input and output contract used | Listed unit price |
| --- | --- | ---: |
| [Standard Nano Banana edit](https://fal.ai/models/fal-ai/nano-banana/edit/llms.txt) | Prompt and image URLs to one image | $0.0398 |
| [Advanced Nano Banana 2 edit](https://fal.ai/models/fal-ai/nano-banana-2/edit/llms.txt) | Prompt and image URLs to one 1K image; search disabled | $0.08 |
| [Budget virtual try-on](https://fal.ai/models/fal-ai/image-apps-v2/virtual-try-on/llms.txt) | Person image and garment image to an image | $0.04 |
| [FASHN v1.6 through fal](https://fal.ai/models/fal-ai/fashn/tryon/v1.6/llms.txt) | Model image and garment image to one sample | $0.075 |
| [Kling 2.5 standard](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/standard/image-to-video/llms.txt) | Approved still and motion prompt to a five-second video | $0.21 |
| [Kling 2.5 pro](https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/pro/image-to-video/llms.txt) | Approved still and motion prompt to a five-second video | $0.35 |
| [Flux Schnell](https://fal.ai/models/fal-ai/flux-1/schnell/llms.txt) | Text-to-image, catalog only; cannot accept a merchant garment as an editing reference | $0.003 per megapixel |

Each linked model's public product page displayed a commercial-use badge. Merchant rights to garments, logos, people and input photographs still apply. A pricing check does not verify the client's account balance, available models, actual processing time or fidelity. Paid output must be reviewed in staging before assessing those properties. The app displays an original/reference comparison and keeps generated output pending merchant approval.

The current ScrapeCreators documentation matches the six configured endpoint paths. Ordinary keyword/page pagination uses GET. Long Meta continuation requests use the documented POST form. The provider fixture verifies separate response envelopes, an opaque cursor and independently scoped advertiser IDs. [Meta ad search](https://docs.scrapecreators.com/v1/facebook/adlibrary/search/ads/) · [Advertiser search](https://docs.scrapecreators.com/v1/facebook/adlibrary/search/companies/) · [Advertiser ads](https://docs.scrapecreators.com/v1/facebook/adlibrary/company/ads/) · [Meta details](https://docs.scrapecreators.com/v1/facebook/adlibrary/ad/) · [TikTok ad search](https://docs.scrapecreators.com/v1/tiktok/ad-library/search/) · [TikTok details](https://docs.scrapecreators.com/v1/tiktok/ad-library/ad/)

The public entry pack was $47 for 25,000 provider credits, or $0.00188 per provider credit. Many requests use one provider credit and some cost more. The precise commercial ad request rate, availability by market and rights to redistribute advertising media require account-specific verification. The adapter stores normalized metadata, timestamps and original source links. It does not download competitor video or images. Visual composition and photography styling remain marked insufficient evidence when no authorized visual input exists. [ScrapeCreators pricing](https://scrapecreators.com/#pricing)

## Fixture boundaries

The Playwright fixture connects a local Next application, local Supabase-compatible auth and object storage, and a PostgreSQL-compatible database running all repository migrations. A Node preload loaded exclusively by the test launcher supplies fal and ScrapeCreators responses. Unrecognized external network requests are blocked. The approved JPEG is decoded with Sharp, and the MP4 is a five-second derivative of the existing licensed demonstration clip. These checks verify the merchant workflow independently from provider image quality or commercial rights.

Local configuration contained only `.env.example`. In the tested shell, `FAL_KEY`, `SCRAPECREATORS_API_KEY` and `GEMINI_API_KEY` were absent. No secrets were exposed. The $33 is a user-reported balance. Keep test caps at zero until explicit approval. After approval, use the separate one-image test and reconciliation plan in the release guide, with at most $3 cumulative test spend and at least $8 reserved. [Launch and test instructions](../WEARIT-FOR-BRANDS.md)

## Results on December 7, 2026

The isolated production build passed. The three browser scenarios each passed in desktop Chrome at 1440 × 960 and in mobile emulation at 390 × 844. Thirteen provider contract, service, database and review tests also passed. [Browser journeys](../../tests/browser/brand-studio.spec.mjs) · [Garment review transaction test](../../tests/brand-garment-review.test.mjs)

| Journeys | Observed result with local provider fixtures |
| --- | --- |
| D and G, photography and video | Uploaded a real garment file through the app, submitted a photograph and recovered its queue after a page reload. Download returned HTTP 409 before approval. The garment report survived another reload. Explicit resolution unlocked a decodable JPEG. Selecting that approved photo produced an approved, downloadable MP4 with a five-second browser playback duration. The two jobs consumed six business credits. |
| C and F, research to creation | A UK image search returned a source-linked ad from the test provider. The merchant opened it, saved it, reviewed the analysis and used the original brief in the campaign wizard. The editor exported a 1080 × 1350 PNG. This used one research credit. |
| I, provider errors | The server rejected an incorrect quote, released the generation credit after confirmed credential denial, and retained exactly one credit after an ambiguous submission. Replaying its request returned the same job. A new request with no balance returned HTTP 402 without adding a job. |

Live provider quality, latency, credit consumption and hosted storage delivery still require an authorized staging check with the merchant's provider accounts. The browser's mobile emulation exercises the narrow layout and touch configuration on desktop Chrome.
