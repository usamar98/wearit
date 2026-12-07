# AdRadar

The homepage and `/adradar` display matching ads inside WearIt. Submit a keyword and market to see the advertiser, available creative and a source reference. The result label distinguishes a live source search from a record in the indexed campaign archive. Images and video are served by their publishers and can expire. The public page also keeps manually saved ad links and notes in the visitor’s browser.

## Public media search

The public search endpoint accepts a keyword and country by POST. Page loads, search-engine crawls and notebook edits do not spend paid provider credits. Visitors can search without a WearIt account. Results from available sources are retained if another source is unavailable. Empty results apply to the sources and markets searched.

Microsoft’s public Ad Library supplies keyword matches for the supported European delivery markets and the all-markets view. The public endpoint needs no Microsoft credential. Ads with available image or video assets render those assets alongside the advertiser and source text. [Microsoft Ad Library API](https://learn.microsoft.com/en-us/advertising/guides/ad-library-api)

To include live Meta and TikTok results in public search, set `ADRADAR_PUBLIC_SCRAPECREATORS_KEY` to a server-only key from a separate ScrapeCreators account with an approved prepaid balance and automatic recharge disabled. Redeploy after setting the key. The prepaid balance is the shared spending ceiling across all server instances. A unique paid search calls Meta once and TikTok once in supported markets. Each endpoint currently lists one provider credit per request. WearIt reuses identical public searches for five minutes per warm instance and limits new paid calls to twelve per minute per instance. Removing the public key disables these calls. The merchant workspace uses its own key, ledger and feature switches. [Provider credit terms](https://scrapecreators.com/terms) · [Meta search](https://docs.scrapecreators.com/v1/facebook/adlibrary/search/ads/) · [TikTok search](https://docs.scrapecreators.com/v1/tiktok/ad-library/search/)

The ad library reads public source metadata through a server-only ScrapeCreators integration. Opening a workspace, revisiting research, saving notes and opening the worksheet use the workspace database. Only a submitted search, continuation, detail retrieval, watchlist refresh or optional AI analysis can reserve a research credit.

## Provider setup

Apply the brand core, content and radar migrations in timestamp order. Use these server environment variables in the environment intended for research.

| Variable | Value |
| --- | --- |
| `ENABLE_ADRADAR` | `true` after confirming rights to store and display normalized metadata and short text excerpts for your intended commercial use |
| `SCRAPECREATORS_API_KEY` | The private key from your ScrapeCreators account |
| `SCRAPECREATORS_MAX_REQUEST_USD` | A positive conservative USD ceiling per submitted base request from your account's current pricing |
| `SCRAPECREATORS_APPLICATION_BUDGET_USD` | Your approved cumulative application spend ceiling in USD for ScrapeCreators |
| `ENABLE_ADRADAR_TIKTOK` | `true` to add supported TikTok searches |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Your existing Gemini configuration for voluntary text classification |
| `BRAND_ANALYSIS_MAX_REQUEST_USD`, `GEMINI_BRAND_APPLICATION_BUDGET_USD` | Your verified per-request cost ceiling and approved cumulative Gemini research ceiling |
| `BRAND_PROVIDER_PAUSED` | `true` pauses new provider submissions |

The shared business ledger also enforces daily and concurrent limits. Empty budgets disable live requests. A budget is a ceiling, with no balance top-up mechanism. Basic Meta searches and details require Starter or above. Advertiser research, watchlist refreshes and text classification require Pro or above. Each qualifying request reserves one WearIt research credit. The job records returned provider units when available. Estimated USD is used for accounting when the provider supplies no exact amount. Local automated tests use fixtures and spend zero provider credits.

## Searching and observing

Keyword and category searches use Meta's `searchResults` wrapper. Advertiser lookup supplies candidate names, page IDs and a link to check the identity. A merchant selects a returned page ID before searching the company's ads or adding it to the watchlist. Company ads use the separate `results` wrapper. Search and detail schemas are normalized separately. Meta requests use the `x-api-key` header at `api.scrapecreators.com`. Longer Meta pagination cursors use the documented POST form. [Keyword search](https://docs.scrapecreators.com/v1/facebook/adlibrary/search/ads/) · [Advertiser search](https://docs.scrapecreators.com/v1/facebook/adlibrary/search/companies/) · [Page ads](https://docs.scrapecreators.com/v1/facebook/adlibrary/company/ads/) · [Ad details](https://docs.scrapecreators.com/v1/facebook/adlibrary/ad/)

TikTok supports a narrower geographic selection in WearIt. The search uses the platform's public library, defaults to the provider's rolling last-shown window and supports paired inclusive date bounds. Results may omit creative URLs, status or text. Detail lookup can resolve to TikTok Creative Center or the public library. Numeric status and impression placeholders are omitted. [TikTok search](https://docs.scrapecreators.com/v1/tiktok/ad-library/search/) · [TikTok details](https://docs.scrapecreators.com/v1/tiktok/ad-library/ad/)

Equivalent searches share normalized workspace results for six hours. Page continuations must match the original workspace and filter set. Watchlist refreshes reuse a 15-minute observation and examine one page of active Meta ads per click. The first successful observation establishes a baseline. Later snapshots compare observed ad IDs and detected offer language with earlier observations in that watchlist. The most recent 100 workspace snapshots appear in the watchlist. Missing or changed listings and the library's pagination limit conclusions about an advertiser's activity. Provider data can be incomplete, delayed or unavailable.

## Research and campaign creation

Public results preview source-hosted media inline. The merchant workspace stores capped text excerpts, metadata, notes and high-level patterns. Third-party image, video and transcript files stay with their source. A saved board can group multiple references and compare two strategies side by side.

The worksheet separates available facts from new campaign experiments. Optional Gemini classification submits only a short source excerpt, format and CTA. The server validates a closed set of output labels. Audience and pain-point fields are hypotheses. Visual composition and photography style remain unavailable without authorized visual evidence. Campaign creation takes an original, editable direction from a fixed set of strategies and uses the merchant's own product, prices and assets.

## Verification

Run `node --import tsx --test tests/brand-radar.test.ts tests/brand-radar-db.test.mjs tests/brand-radar-service.test.mjs tests/brand-workspace.test.mjs`. These tests cover provider envelopes, cursor requests, nullable fields, cache hits, idempotent recovery, budget rejections, ambiguous billing, workspace isolation, historical snapshots and preservation of merchant edits. Production provider credentials, license terms and live coverage require separate operational verification.

After a production build, start WearIt locally, point `WEARIT_TEST_URL` at it and run `npm run test:browser -- tests/browser/brands`. The merchant test launches a second loopback-only Next server with an in-memory Postgres database and synthetic Supabase auth/storage services. It exercises the real upload, catalog, kit, board, brief, approval and export entry points. The public suite checks the resource pages, free tools, demo downloads and signed-out boundaries. Neither suite requires hosted accounts.
