# Fitting room and look sharing

## Setup

Apply the Supabase migrations to a dedicated WearIt project and complete the Auth and private Storage setup in the platform guide. The private bucket is `wearit-private`. The Next.js backend exclusively signs in the user and resolves their records by user ID. The wardrobe tables grant read and write access only to the database service role.

Set `FAL_KEY` in Vercel Production and redeploy. Use the same server-side inference key as the business studio. A new personal fitting requests one sample from `fal-ai/fashn/tryon/v1.6`. The app reserves one personal try-on credit and budgets $0.075 per sample using its model catalog. Set `DAILY_API_BUDGET_USD` and `USER_DAILY_API_BUDGET_USD` to the amounts approved for personal workflows. A zero limit pauses spending. The personal and business budgets are tracked separately and draw on the same fal account balance. [Get a fal key](https://fal.ai/dashboard/keys) · [FASHN v1.6 pricing](https://fal.ai/models/fal-ai/fashn/tryon/v1.6)

When upgrading an existing installation, keep its old `FASHN_API_KEY` until outstanding direct FASHN fittings finish if you want to recover those previews. If the key is gone, reconciliation returns the credit for a legacy job with a known request ID whose result was never saved. New fittings immediately use fal. A fresh installation can omit the old key, and all installations can remove `FASHN_TRYON_COST_USD`.

Set `NEXT_PUBLIC_APP_URL` to the canonical HTTPS application origin and `CRON_SECRET` to a cryptographically random secret to enable per-job callbacks. Schedule authenticated GET requests to `/api/try-on/reconcile` every five minutes on Vercel Pro. fal’s callback and the scheduled job can collect results after the browser closes. An open fitting page also polls for its result.

## Photo processing

The fitting form asks the customer to confirm permission and consent to processing. Their browser resizes supported photos to a maximum of 1600 × 2000 before upload. The server independently verifies the byte signature, limits input to 4 MB and 25 megapixels, decodes with Sharp, corrects orientation, and writes a JPEG without EXIF metadata. This API accepts JPEG, PNG and WebP. Personal portraits do not go to Google Lens or Gemini from this workflow.

The fitting API can import Google Shopping thumbnails from the encrypted-tbn0 through encrypted-tbn3 hosts on gstatic.com. To allow another verified public media CDN, add its exact hostname to the server-side comma-separated `TRUSTED_GARMENT_IMAGE_HOSTS` setting. Imports reject redirects, validate bytes, resize the image, and strip metadata. Customers can upload a screenshot for other retailers.

WearBrief sends the portrait and garment to fal as inline data URIs. It requests a single JPEG with balanced quality, conservative moderation and inline delivery. WearBrief saves the returned image in the customer’s private library. Requests disable fal’s request-history payload storage. fal documents separate controls for CDN files and model-operator logs. [Try-on model schema](https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api) · [fal data retention](https://fal.ai/docs/documentation/model-apis/media-expiration)

Authenticated users can delete individual uploaded photos from the fitting room, delete generated images under Saved Looks, or delete their account in Settings. Active jobs retain their inputs until finished. Configure backup retention and account deletion procedures for the deployed Supabase project. [Supabase Storage access](https://supabase.com/docs/guides/storage/security/access-control)

## Job recovery

1. An authenticated request supplies a UUID, a permission flag, a portrait ID, one supported garment source, and a category.
2. WearIt verifies ownership and validates provider setup, then creates a private job and reserves one credit. A compare-and-set transition gives one worker permission to submit. A replay returns the existing job.
3. A provider rejection or confirmed failed prediction releases the credit. Unknown submission outcomes stay pending so refresh and retry cannot issue a duplicate paid request.
4. A verified fal callback can supply the request ID after an interrupted acknowledgement. The server reads the original request’s status and result with that provider’s credentials. A provider notification alone cannot settle a credit.
5. The server persists the result at a deterministic path in private storage and commits the reservation once. A confirmed failure or expired result returns the credit.

A submission with no acknowledged request ID enters `review` after five minutes. Check the original provider’s dashboard before releasing a reservation. Look up legacy submissions with direct FASHN and new ones with fal. Retrying the same fitting must never trigger a second paid submission. [fal queue](https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api)

## Collections and sharing

WearIt's garment importer also recognizes the documented DataForSEO `/cdn/i/` product photo format and SerpApi's `/searches/{id}/images/{filename}` image format. These provider hosts accept only their image paths. [DataForSEO product images](https://docs.dataforseo.com/v3/merchant/google/products/task_get/advanced/) · [SerpApi shopping images](https://serpapi.com/shopping-filters-results)

Saved looks combine server-verified product snapshots with private fitting results. A free user can create three collections. Creating a link requires a separate opt-in. Look pages capture the collection’s current product list and the explicitly chosen result. A voting page accepts two to four distinct fitting images. Identifying share tokens use 32 random bytes. The database stores their SHA-256 digests. Anyone with a valid link can see the snapshot. Personal source photos are never part of a published snapshot.

Shared image URLs check the link state and specific result on every request, and return private no-store responses. Revocation blocks future requests. A recipient can retain an image they have already downloaded. An edit to a collection does not update previously authorized snapshots. Revoke old links in Saved Looks.

Public voting uses a browser cookie and a hashed network rate limit. On Vercel it uses the platform's forwarded network address. Review the network identity configuration before moving to a different host. Image exports render Story (1080 × 1920) and square (1080 × 1080) cards inside the browser. Prices come from saved retailer reports. A total requires a complete set of prices in one currency.

Open Graph and Twitter previews use the published collection names. The first explicitly selected fitting can appear in a link preview through the same revocation-checked image route as the share page. Product-only shares have text previews. Inactive or mismatched tokens return generic metadata without an image. Messaging services may keep a preview they have already downloaded. The pages retain noindex, nofollow and no-referrer controls.

## Verification

`npm test` covers provider fixtures, upload validation, pricing and local database settlement. To check live image quality, delivery time and provider billing, run one authorized fal fitting with consented photos and a test account. Verify that the resulting image appears in that account’s private library and remains inaccessible to a second account.
