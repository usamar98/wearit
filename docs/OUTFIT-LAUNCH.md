# WearBrief outfit planner

Wear Brief operates [www.wearbrief.com](https://www.wearbrief.com). Support goes to [team@wearbrief.com](mailto:team@wearbrief.com).

## First visit

- The homepage shows four example outfits using local artwork and sample prices. It never submits a shopping, photo or try-on job.
- **Create** starts with an occasion or a photo. US dollar prices, owned items, cheaper swaps and downloads are free. Known shipping counts in addition to the shopper’s buffer for taxes and unquoted delivery. A missing price keeps the total incomplete.
- **Saved looks** includes My outfits and My clothes. Guest plans stay in this browser. A signed-in shopper can explicitly sync a device save. New account saves use Supabase. Uploaded photos are excluded from saved plans.
- **Outfit budget calculator** at `/outfit-budget-calculator` starts with $178 of editable examples against $150. Marking the $36 bag owned leaves $142 to buy. Swapping the dress instead brings the total to $148. Use in Create transfers the current list and budget within the same tab.
- **Pricing** at `/pricing` links to previous customers’ billing pages. The new pass never changes a subscription or existing credit balance.

## Setup order

1. For the existing WearBrief Supabase project with the previous migrations, apply [20261217211342_outfit_planner.sql](../supabase/migrations/20261217211342_outfit_planner.sql) once. For a new local database apply the existing migration history in order. The new tables have row level security and server-only access. Keep the service secret private.
2. Keep the existing Supabase Auth, email, Google sign-in and Stripe configuration. Use `NEXT_PUBLIC_APP_URL=https://www.wearbrief.com` for production. Keep the existing Supabase redirect allowlist and Google callback. Review the text at /contact, /privacy, /terms and /refunds before publishing.
3. Keep the defaults below for a no-spend customer preview. Leave admin testing off for a no-spend owner session too. Set a positive public daily limit and the provider settings only after checking your costs. Changes to public settings require a rebuild.
4. Verify the real authorized retailer data, try the buyer flow in a separate test environment and confirm delivery before enabling paid checkout in production. No catalog, credentials, payment webhook configuration or deployment is provisioned by this change.

```dotenv
OUTFIT_DAILY_BUDGET_USD=0
OUTFIT_CATALOG_URL=
OUTFIT_PASS_ENABLED=false
WEARIT_SUPPORT_EMAIL=team@wearbrief.com
```

### Private owner testing

1. [Sign in with Google](https://www.wearbrief.com/login?next=%2Faccount) with the designated owner mailbox. The server checks the confirmed Supabase account and its verified Google identity or prior server-granted test access. A general admin role alone cannot unlock this mode.
2. In **Account**, choose **Enable admin testing**. The signed browser preference expires after 12 hours or sign-out. Choose **Return to customer mode** to disable it sooner. To disable the feature across a deployment, set `OUTFIT_ADMIN_DISABLED=true` and redeploy.
3. Review the provider cards. **Configured** checks settings only. No paid call runs until you request photo analysis, a shopping search or a garment preview. With an eligible merchant catalog, open a free pass from the planner. **Open sample Look Pass** works without a catalog and uses three packaged garments. Uploading a portrait and submitting a preview sends a real request to fal. Each pass includes two preview slots.
4. See **Saved looks** for up to 12 separate test saves and the six latest test passes. The server uses a private, versioned row in the existing platform `app_settings` table. This mode needs no new SQL, Stripe keys or public checkout switch. Customer saves and paid orders still use the planner migration above.

The test allowance is **$50 per UTC day** across browsers and providers, independent of `OUTFIT_DAILY_BUDGET_USD`. Leave the public budget at zero and `OUTFIT_PASS_ENABLED=false` for owner-only testing. The server reserves at least $0.10 per Gemini analysis and per missing piece sent to shopping, or the configured per-request maximum if higher. The admin-only Gemini fallback model is `gemini-3.1-flash-lite`. Each fal submission uses the garment-transfer registry estimate. Retries are new submissions. Polling is free. Failed or uncertain submissions retain their reservations. Refresh the account panel to see usage. This is an application limit on estimated costs. Reconcile actual charges in the provider dashboards.

The optional local browser tests use `WEARBRIEF_FIXTURE_OWNER` for the designated mailbox in a simulated Google identity. Supply that variable only to the local test runner. It cannot change production access.

### Existing services

| Service | Configuration and behavior |
| --- | --- |
| Supabase | Keep `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`. The server checks the session and owner for every account operation. |
| Gemini | Keep `GEMINI_API_KEY`, `GEMINI_MODEL` and a positive `GEMINI_REQUEST_MAX_USD`. The shopper grants permission before a resized image is sent for item estimates. With analysis disabled, the photo stays in the tab for manual planning. |
| Shopping | Use `SHOPPING_PROVIDER=dataforseo`, `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` and a positive `SHOPPING_REQUEST_MAX_USD`. Alternatively choose `serpapi` with `SERPAPI_API_KEY`. Each missing piece can create one search task. [Google Shopping results from DataForSEO](https://docs.dataforseo.com/v3/merchant/google/products/task_get/advanced/) may include seller links. Results without a usable direct link or USD price are discarded. Listings require checking size, availability and arrival at the store. |
| Merchant data | A configured `OUTFIT_CATALOG_URL` takes precedence over discovery. It must serve a current authorized US catalog over HTTPS. Set `TRUSTED_GARMENT_IMAGE_HOSTS` to the comma-separated exact hostnames of the approved image servers. |
| fal | Keep the existing server-side `FAL_KEY`. Each preview uses one selected garment and the shopper’s portrait. Input and output history is disabled in the request, with one-hour media expiration requested. Save the preview promptly. WearBrief stores the provider job reference and state. Removing the preview clears its reference in WearBrief. |
| Stripe | Keep `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and the existing personal event destination [on WearBrief](https://www.wearbrief.com/api/billing/webhook). Retain existing events and include `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `charge.refunded`. A one-time $7 USD Checkout session uses inline price data, plus tax if `STRIPE_AUTOMATIC_TAX=true`. No new recurring price ID is needed. The live key also requires the existing `STRIPE_LIVE_ENABLED=true` permission. Leave that setting as required by legacy billing. Control new sales independently with `OUTFIT_PASS_ENABLED`. |

The daily spending limit is a shared estimate across photo, discovery and preview requests in this planner. Price the maximum shopping and Gemini request amounts conservatively. The fal amount comes from the existing model registry. The daily allowance includes ambiguous attempts and retries. It cannot enforce a provider account balance. Catalog hosting and legacy services are separate. Per daily network identifier the limits are three photo analyses, four shopping runs and twelve fitting attempts. A confirmed failed preview frees the customer’s slot.

## Merchant data contract

Serve a JSON array of up to 25,000 variants. [The validator and ranking code](../src/lib/outfits/catalog.ts) specify the fields. Provide one row per available size. No shopper data is sent to the feed endpoint.

| Field | Value |
| --- | --- |
| name, merchant, url | Product name, seller and a direct HTTPS product link |
| kind | Dress, Top, Jacket, Trousers, Shoes, Bag, Jewelry or Other |
| currency, cents, shipping | USD, positive integer price in cents and nonnegative shipping in cents. Use zero only for known free shipping. |
| inStock, size, checked | Boolean, exact size label or One size, and an ISO UTC timestamp within the last 24 hours |
| occasions | Array of WearBrief occasion titles or * for all. Photo matching also uses the item name and category. |
| arrives, flat | Optional estimated arrival date in YYYY-MM-DD and a boolean for flat shoes. A requested deadline or flat-shoe preference requires matching data. |
| image, fitting | Optional public HTTPS product image on a trusted host and `tops`, `bottoms` or `one-pieces` for corresponding supported clothing |

An eligible shopper can request a comparison after the first outfit fits the budget. The matcher checks the feed again at checkout. The outfit must include shoes plus a dress or separates, including any owned pieces. All missing pieces need current matches. At least three distinct, previewable options must exist for a main garment, each within the spending cap. Only a signed payment confirmation grants the additional looks and two previews. A full refund revokes access. Existing passes remain accessible when new sales are switched off, provided the preview credentials and budget remain configured.

## Verification and measurement

Build before running the browser suite. It uses local Chrome, an ephemeral PostgreSQL database, a loopback auth service, offline provider transports and locally signed Stripe events. It makes no real purchase. The demo sprite and local test responses are illustrative.

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser
```

For a launch check, verify live-inventory accuracy and delivery with an authorized merchant. In a test environment check the Stripe checkout, webhook delivery, receipt, cancellation, refund and preview retry before enabling sales. Verify the support inbox can receive email.

If `NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED=true`, the planner records anonymous browser actions in `outfit_events` and respects Do Not Track. Use distinct visitors with the completed action as the denominator for measuring first-look conversion. Use confirmed purchases and distinct buyers from `outfit_passes` for sales and repeat orders. Browser identifiers and signed-in accounts are different units. Report that ratio as an estimate. Separate live from test orders. Check delivered previews through `outfit_previews`. Use the total bucket in `outfit_meter` for estimated spend. Reconcile actual provider invoices, processing fees, refunds and catalog costs before drawing margin conclusions.

## Demo artwork

The four editorial photos were already in the project. The [matching flat-lay tiles](../public/editorial/look-pieces.webp) were generated with the built-in image generation tool and encoded as one WebP sprite. The generation prompt is preserved below.

```text
A single square fashion e-commerce contact sheet, exactly 4 columns by 4 rows of equally sized square cells in a seamless regular grid. Each cell contains ONE standalone luxury product centered and fully visible, around 72 percent of cell width or height, soft shadow on an identical light warm ivory background. No dividers or borders, no text, tags, logos, labels or numbers. Photoreal luxury flat lays for women and men, meticulous material details, ghost mannequin clean cutouts with no people. Keep the precise order from left to right. Row one: a fitted burgundy velvet off-shoulder short cocktail dress with diagonal asymmetric neckline, black strappy leather high heel sandals, champagne gold pleated clutch, a pair of thick shiny gold hoop earrings. Row two: olive green satin one-long-sleeve asymmetrical draped midi dress, nude low heel sandals, small black structured top-handle bag, pearl drop earrings. Row three: ivory belted tailored blazer with lapels, ivory tailored trousers, metallic gold ballet flats, gold cuff bracelet. Row four: men's black suede jacket, men's cream ribbed knit crewneck, men's tan tailored chinos, men's brown leather loafers. Each row consists of four separate, evenly spaced items with enough empty space around each that the image can be viewed as 16 square tiles. Studio softbox lighting.
```
