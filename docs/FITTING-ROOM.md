# Fitting room and look sharing

## Setup

Apply the Supabase migrations to a dedicated WearIt project and complete the Auth and private Storage setup in the platform guide. The private bucket is `wearit-private`. The Next.js backend exclusively signs in the user and resolves their records by user ID. The wardrobe tables grant read and write access only to the database service role.

Set `FASHN_API_KEY` and `FASHN_TRYON_COST_USD` on the server. Set the latter to an upper bound on your current cost for one v1.6 output, in USD. Configure the global and per-user daily expenditure limits. The credit service must approve a reservation before WearIt submits a prediction. Promotions are opt-in and require a positive quota.

Set `NEXT_PUBLIC_APP_URL` to the canonical HTTPS application origin and `CRON_SECRET` to a cryptographically random secret. Schedule authenticated GET requests to `/api/try-on/reconcile` every five minutes on Vercel Pro. The cron and completion callback preserve results after a browser closes. A local browser can poll a running job without a public callback.

## Photo processing

The fitting form asks the customer to confirm permission and consent to processing. Their browser resizes supported photos to a maximum of 1600 × 2000 before upload. The server independently verifies the byte signature, limits input to 4 MB and 25 megapixels, decodes with Sharp, corrects orientation, and writes a JPEG without EXIF metadata. This API accepts JPEG, PNG and WebP. Personal portraits do not go to Google Lens or Gemini from this workflow.

The fitting API forwards private uploaded inputs as temporary base64 data. It can import Google Shopping thumbnails from the encrypted-tbn0 through encrypted-tbn3 hosts on gstatic.com. To allow another verified public media CDN, add its exact hostname to the server-side comma-separated `TRUSTED_GARMENT_IMAGE_HOSTS` setting. Imports reject redirects, validate bytes, resize the image, and strip metadata. Customers can upload a screenshot for other retailers. FASHN receives both images as data URIs. The application requests one balanced, conservatively moderated `tryon-v1.6` JPEG output as base64. FASHN documents a 60-minute availability period for base64 outputs. WearIt persists a copy in the customer’s private library. Review the provider’s current retention terms before updating published privacy disclosures. [FASHN model](https://docs.fashn.ai/api-reference/tryon-v1-6) · [FASHN retention](https://docs.fashn.ai/api-overview/data-retention-privacy)

Authenticated users can delete individual uploaded photos from the fitting room, delete generated images under Saved Looks, or delete their account in Settings. Active jobs retain their inputs until finished. Configure backup retention and account deletion procedures for the deployed Supabase project. [Supabase Storage access](https://supabase.com/docs/guides/storage/security/access-control)

## Job recovery

1. An authenticated request supplies a UUID, a permission flag, a portrait ID, one supported garment source, and a category.
2. WearIt verifies ownership and validates provider setup, then creates a private job and reserves one credit. A compare-and-set transition gives one worker permission to submit. A replay returns the existing job.
3. A provider rejection or confirmed failed prediction releases the credit. Unknown submission outcomes stay pending so refresh and retry cannot issue a duplicate paid request.
4. The signed per-job callback can recover the prediction ID after an interrupted submit. It retrieves the output and status through FASHN’s authenticated status endpoint. The body of the callback never determines billing.
5. A browser lookup, callback or cron can persist the result at a deterministic path, insert the result row, and commit the reservation idempotently. If the provider’s base64 output expires before collection, the user receives their credit back.

A submission with neither a prediction ID nor a callback enters `review` after five minutes. Reconcile that job against the provider's dashboard. For a matched submission record its prediction ID and set the job to `processing`. For a confirmed non-submission release its reservation through the platform settlement RPC and mark the job failed. Do not send a second request with the existing job ID. Check for review jobs and cron failures during operations. [FASHN polling](https://docs.fashn.ai/api-overview/api-fundamentals) · [FASHN webhooks](https://docs.fashn.ai/api-overview/webhooks)

## Collections and sharing

WearIt's garment importer also recognizes the documented DataForSEO `/cdn/i/` product photo format and SerpApi's `/searches/{id}/images/{filename}` image format. These provider hosts accept only their image paths. [DataForSEO product images](https://docs.dataforseo.com/v3/merchant/google/products/task_get/advanced/) · [SerpApi shopping images](https://serpapi.com/shopping-filters-results)

Saved looks combine server-verified product snapshots with private fitting results. A free user can create three collections. Creating a link requires a separate opt-in. Look pages capture the collection’s current product list and the explicitly chosen result. A voting page accepts two to four distinct fitting images. Identifying share tokens use 32 random bytes. The database stores their SHA-256 digests. Anyone with a valid link can see the snapshot. Personal source photos are never part of a published snapshot.

Shared image URLs check the link state and specific result on every request, and return private no-store responses. Revocation blocks future requests. A recipient can retain an image they have already downloaded. An edit to a collection does not update previously authorized snapshots. Revoke old links in Saved Looks.

Public voting uses a browser cookie and a hashed network rate limit. On Vercel it uses the platform's forwarded network address. Review the network identity configuration before moving to a different host. Image exports render Story (1080 × 1920) and square (1080 × 1080) cards inside the browser. Prices come from saved retailer reports. A total requires a complete set of prices in one currency.

Open Graph and Twitter previews use the published collection names. The first explicitly selected fitting can appear in a link preview through the same revocation-checked image route as the share page. Product-only shares have text previews. Inactive or mismatched tokens return generic metadata without an image. Messaging services may keep a preview they have already downloaded. The pages retain noindex, nofollow and no-referrer controls.

## Verification

`npm test` includes a mocked FASHN submission and status suite, upload validation and pricing checks, and a local PostgreSQL-compatible test of the wardrobe migration, access privileges, quotas, duplicate voting and revocation. Verify with a separate test Supabase account pair and an authorized FASHN request before accepting customers. Browser and cron calls against a configured server, real FASHN image quality, delivery times and provider billing require integration testing with the founder's credentials.
