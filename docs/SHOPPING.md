# Shopping and outfit discovery

WearIt defaults to the founder’s DataForSEO account. Google Merchant API works with products in an authorized Merchant Center account. WearIt needs retail discovery across stores, so it obtains Google Shopping results through a search provider. SerpApi issues its own key and can be enabled with a configuration change. [Google Merchant API](https://developers.google.com/merchant/api) · [DataForSEO Merchant API](https://docs.dataforseo.com/v3/merchant/google/overview/) · [SerpApi Shopping](https://serpapi.com/google-shopping-api)

## Choose a provider

| Capability | DataForSEO | SerpApi |
| --- | --- | --- |
| Clothing search | Google Shopping Products task, up to 40 results | Google Shopping engine |
| Screenshot | Google Search by Image task using Lens | Lens with visual matches or exact matches |
| Additional sellers | Google Shopping Sellers task, up to 10 offers | Immersive Product using the listing’s page token |
| Response handling | A stored task ID allows free status checks and recovery after refresh | The search request returns the result directly |
| Billing model | Pay as you go. The founder already has an account | Search allowance on the selected SerpApi plan |

DataForSEO lists a priority Google Shopping billing block at $0.002 with a turnaround of up to one minute, and a standard block at $0.001 with a turnaround of up to 45 minutes. Products use blocks of up to 40 and sellers use blocks of up to 10. Lens has separate SERP pricing. Confirm the applicable rates when setting the operating budget. SerpApi’s pricing page lists its current free and paid allowances. [DataForSEO Google Shopping pricing](https://dataforseo.com/pricing/merchant/google-shopping-api) · [DataForSEO Search by Image](https://docs.dataforseo.com/v3/serp/google/search_by_image/overview/) · [SerpApi pricing](https://serpapi.com/pricing)

## Enable shopping

1. Configure Supabase Auth, the service-role credential, the private `wearit-private` bucket and all SQL migrations per the project README. Use the environment belonging to this WearIt deployment.
2. For the default adapter, copy the API login and API password from DataForSEO’s API Access screen into secret environment variables `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD`. Set `SHOPPING_PROVIDER=dataforseo`. The dashboard login password and the generated API password are separate credentials. [DataForSEO API Access](https://app.dataforseo.com/api-access)
3. Set `DATAFORSEO_TASK_PRIORITY=2` for interactive search. Choose `1` to enable the slower standard queue. Only the configured adapter runs for each search. Status polling reuses the existing provider task ID.
4. To use SerpApi, set `SHOPPING_PROVIDER=serpapi` and set `SERPAPI_API_KEY` from the SerpApi dashboard. Exact image matching becomes available on the screenshot form. [SerpApi key](https://serpapi.com/manage-api-key) · [Lens](https://serpapi.com/google-lens-api) · [Immersive Product](https://serpapi.com/google-immersive-product-api)
5. Set positive USD amounts for `SHOPPING_REQUEST_MAX_USD`, `DAILY_API_BUDGET_USD` and `USER_DAILY_API_BUDGET_USD`. Use a conservative ceiling per provider request covering the highest permitted endpoint and priority. Provider rate changes require updating this estimate. Set provider-side billing limits where available.
6. Set `SHOPPING_CACHE_MINUTES` to control the private text search and retailer-comparison cache. The default is 30 minutes, with a maximum of one day. Use `0` to disable new cache entries. Restart the local process or redeploy after environment changes.
7. Set `CRON_SECRET` for `GET /api/shopping/reconcile`. Vercel Cron can finish queued searches after the customer leaves. It also retries terminal credit settlement, removes expired cached searches and removes screenshot files older than one day. Regular successful and confirmed-failed searches remove their uploaded screenshots during completion.

DataForSEO queues a task with POST and supplies the results through task GET. These are separate endpoints. Its image endpoint returns source pages, which may have no merchant price. [Products request](https://docs.dataforseo.com/v3/merchant/google/products/task_post/) · [Products response](https://docs.dataforseo.com/v3/merchant/google/products/task_get/advanced/) · [Seller offers](https://docs.dataforseo.com/v3/merchant/google/sellers/task_get/advanced/) · [Image search response](https://docs.dataforseo.com/v3/serp/google/search_by_image/task_get/advanced/)

## Enable styling

1. Use a paid Gemini API project. Store its key in `GEMINI_API_KEY`. Select a stable, low-cost model with image input, structured output and GenerateContent access in that project. Set its ID in `GEMINI_MODEL`. Google lists `gemini-3.5-flash-lite` as a low-cost multimodal model. Verify availability and billing against your project before enabling it. [Gemini API key setup](https://ai.google.dev/gemini-api/docs/api-key) · [Flash-Lite model](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)
2. Set `GEMINI_REQUEST_MAX_USD` to cover one bounded image/text request and up to 1,600 output tokens. Paid membership enables styling. Each Gemini analysis reserves provider budget, with zero customer search credits consumed until a product search runs.
3. The customer reviews up to four generated garment queries before approving the displayed maximum search credits. Gemini supplies garment descriptions, while the provider supplies all prices, retailer names and shopping links. Zod validates the model’s output. [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output)

## Shopping behavior

- A new external search, screenshot lookup or seller comparison costs one search credit. Reopening results and eligible cache hits use zero. The app shows each additional retailer-comparison charge before it runs. Each search is scoped to the authenticated customer.
- Product links already present in the customer’s results can be matched back to their title without an external search. For unfamiliar retailer links, the app requests a screenshot. The server never retrieves arbitrary retailer URLs supplied by the browser.
- The app labels Google Shopping links separately from direct merchant links. A listing with only a provider product identifier can offer retailer comparison. The customer makes the final purchase on the retailer’s site. WearIt Checkout covers memberships, Style Pass and configured credit packs.
- The budget builder requires direct retailer links, known prices in the selected market currency, matching garment categories and a bounded total. When Google returns only identifiers or intermediary links for a required piece, the customer can explicitly approve an additional seller lookup. Missing affordable or matching offers can leave a board incomplete.
- Reported delivery charges and totals are used when supplied. Product-only amounts retain their label. Known retailer delivery dates after the event are excluded from styling candidates. Missing delivery, size, price and stock data require retailer confirmation.
- The supported markets are the US, UK, Canada and Australia, paired with their local currencies. Provider-reported amounts remain in the source currency. No exchange-rate conversion occurs.
- Screenshots are selected separately from fitting-room portraits. The browser can crop a screenshot and compress it. The server decodes the bytes, checks image dimensions and re-encodes the image without metadata. A time-limited signed URL authorizes Lens access. Gemini receives the bounded bytes only when the customer permits the analysis.
- Confirmed failures release the original reservation. A lost submission response may leave an ambiguous hold. Inspect the affected `search_history` row, associated reservation and provider dashboard before settling it. Reopening that search never re-submits the paid request. Customer-facing messages include the search ID for manual review.

## Verification before inviting customers

The shopping tests cover product, seller and visual-match response normalization, real provider field layouts, safe source links, delivery-aware price sorting, budget constraints, unavailable credentials and queued-task polling. The search recovery test exercises the real reservation/settlement call paths with mock network responses, including duplicate requests and unknown submission outcomes.

After obtaining spending authorization, sign in to staging, run one text search, reopen it, compare one listing, then search an explicitly authorized screenshot. Compare prices and URLs against the retailer. Test one paid styling account by reviewing its generated queries, approving a budget board and replacing one piece. Verify provider invoices against the usage ledger. Authenticated provider access, current merchant availability and live Gemini output require this staging pass.
