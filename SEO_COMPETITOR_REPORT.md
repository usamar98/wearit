# WearBrief organic research and measurement

Reviewed 8 December 2026. No paid requests were executed. Actual competitor positions, ranking pages, traffic, keyword volume, organic difficulty, CPC, SERP features, GSC performance and confirmed keyword gaps are unavailable for this release. The checked-in [keyword CSV](SEO_KEYWORDS.csv) contains editorial research seeds. Its metric columns are empty. The [gap CSV](SEO_KEYWORD_GAPS.csv) contains only its header until qualifying observations exist. Older personal-shopping keyword files address a different audience.

## Coverage and evidence

| Domain | Verified public focus | Research question |
| --- | --- | --- |
| [fash.studio](https://fash.studio/dashboard/apps) | Fashion-specific generation tools, references and individual utility pages | Which garment-oriented editing or campaign queries map to a working WearBrief feature? |
| [fashn.ai](https://fashn.ai/) | Virtual try-on and apparel imagery | Separate brand and API intent from personal clothing try-on queries. |
| [botika.com](https://botika.com/) | Product-to-model fashion photographs | Which catalog terms fit the existing WearBrief photography workflow? |
| [foreplay.co](https://www.foreplay.co/) | Ad discovery and creative research | Look for apparel-oriented research and briefing searches in the target market. |
| [adcreative.ai](https://www.adcreative.ai/) | AI advertising assets | Filter broad advertising queries for a merchant product use case. |

## Private DataForSEO workflow

Run the offline plan from the repository root. It prints the endpoint families, task bounds and estimated maximum for one market and seed. It reads no API credentials, writes no research files and issues no HTTP requests.

```powershell
node scripts/seo-research.mjs --market US --seed "ai fashion photography"
```

The current one-market maximum is **$0.314070** at reviewed base rates. An actual run can cost less. Country codes US, UK, CA, AU and NZ use English. DE, FR and IT use German, French and Italian respectively. Every live run resolves the exact supported country and language in the provider catalogue. Choose a local-language seed for each non-English topic. Each market uses a separate run and shares the same cumulative allowance. [Supported locations and languages](https://docs.dataforseo.com/v3/dataforseo_labs/locations_and_languages/)

| Stage | Maximum paid work per run | Pricing and records |
| --- | --- | --- |
| Discover | Six organic-only ranked keyword requests, five relevant page requests, five intersection requests. Maximum 20 items per call. | Base $0.012 plus $0.00012 per item. Archive task ID, cost, location, response and extraction time. [Labs rates](https://dataforseo.com/pricing/dataforseo-labs/dataforseo-google-api) · [Ranked keywords](https://docs.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live/) · [Relevant pages](https://docs.dataforseo.com/v3/dataforseo_labs/google/relevant_pages/live/) · [Intersections](https://docs.dataforseo.com/v3/dataforseo_labs/google/domain_intersection/live/) |
| Expand | One keyword ideas task and one suggestions task, up to 20 rows each. | Provider keyword, volume, CPC, intent, update time and SERP feature fields are retained when supplied. [Ideas](https://docs.dataforseo.com/v3/dataforseo_labs/google/keyword_ideas/live/) · [Suggestions](https://docs.dataforseo.com/v3/dataforseo_labs/google/keyword_suggestions/live/) |
| Verify | Up to three feature-focused terms found in both expansion and organic competitor rows. Up to three exact WearBrief ranking checks, one bulk difficulty lookup, and one live ten-result SERP per chosen term. | Organic SERP Live costs $0.002 per ten-result page at the reviewed base rate. A returned WearBrief page suppresses a gap. [Keyword difficulty](https://docs.dataforseo.com/v3/dataforseo_labs/google/bulk_keyword_difficulty/live/) · [SERP response](https://docs.dataforseo.com/v3/serp/google/organic/live/advanced/) · [SERP rates](https://dataforseo.com/pricing/google-serp/google-organic-serp-api) |
| Inspect | One WearBrief public page with JavaScript rendering and paid extras off. | Base $0.00015. Raw response is retained in the private archive. [Instant Pages](https://docs.dataforseo.com/v3/on_page/instant_pages/) · [On-Page rates](https://dataforseo.com/pricing/on-page/onpage-api) |

Live execution requires separate owner authorization, local environment variables `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` and `WEARBRIEF_SEO_RESEARCH_ENABLED=true`, plus `--live --budget-usd <approved-cumulative-USD>`. The code hard-caps the administrator workflow at $2. Recheck current provider prices before approving live use. Never set these credentials in public browser variables.

Use one designated admin host and OS user for all runs. Private state and exports live under `~/.wearbrief/seo-research`. The ledger cap applies across domains, dates and markets on that host. Run the same request on the same UTC date to reuse its settled response. A new date may fetch fresh data within the original cumulative cap. Simultaneous processes contend for one exclusive lock. Settlement records the actual response cost. Unknown outcomes retain their reservations, and a price overrun halts the workflow. After a crash inspect the lock owner and provider billing from the admin account, match request times and IDs, back up the ledger and reconcile before resuming. Preserve the ledger when migrating the tool.

The dated report directory contains separate keyword, qualified gap, ranked page, intersection and exact SERP check CSVs. Treat cost as a **task** metric. Several exported observations can share a task ID. Sum only unique charges from the ledger. The sample is bounded. An empty research result can indicate missing coverage or no overlap within that sample. Even a qualified gap only describes the provider index and supplied live SERP observation for that market on that date.

## Technical crawl

The final production-mode Chromium audit ran against the local release on 8 December 2026. All 64 approved pages passed the server-rendered and JavaScript-enabled checks. The sitemap contained the same 64 canonical URLs. The crawl checked 150 distinct internal destinations and 74 JPEG social or pin assets. It reported zero errors and zero browser requests to tracked paid providers. The server-side provider guard was enabled and recorded no blocked provider requests.

The homepage and photography workflow used the `https://www.wearbrief.com` canonical origin. Separate requests confirmed `noindex, nofollow, noarchive` on the private Demand Radar, Campaign Planner and growth administration routes. None appeared in the sitemap. This was a local release check. Live indexing and search positions require independent Search Console evidence.

## Prioritization and publication

An internal score is emitted for qualified rows with observed volume, difficulty, intent and a nonempty organic SERP. Its points cover a matched merchant task (25), a mapped working feature (15), commercial/transactional intent (20, otherwise 5), log-scaled observed volume (up to 12), inverse organic difficulty (up to 15), inverse share of the inspected organic listings occupied by the five tracked rivals (up to 10), and a seasonal term marker (3). The last two are heuristics. Review the actual competing pages, compare the relevant market's season and check the current public URL inventory before drafting. Blank scores indicate missing inputs. The score does not estimate rank, revenue or ease of ranking.

Grouping uses a normalized keyword, market and language with separate observed competitor rows to preserve attribution. Existing destinations get an update recommendation. Topics with a working tool and no mapped public page require an inventory review before a draft. SERP observations and editorial proposals have separate outputs. Use the [content plan](SEO_CONTENT_PLAN.md) and [product comparison](COMPETITOR_ANALYSIS.md) for the corresponding briefs. All publication is manual.

## Search Console weekly report

The repository has a Google site-verification setting and a one-day canonical-page importer for the growth dashboard. The local environment has no configured site-verification value or Search Console read token. Production verification and property ownership remain unknown. No property export was supplied. A verified property owner can run the private weekly tool in either mode.

1. In the Search results Performance report choose the WearBrief property, Web search, a seven-day date range and finalized dates. Remove unintended query/page/device filters. Export an English-language CSV ZIP and extract it privately. Keep Dates.csv (or the daily Chart.csv), Queries.csv, Pages.csv, Countries.csv and Devices.csv together. [Google export guide](https://support.google.com/webmasters/answer/12919797)
2. Generate a weekly report. Use your own week and directory. The command reads local files and prints Markdown. Redirect it into a private file to retain the results.

```powershell
node scripts/seo-search-console-weekly.mjs --start 2026-11-23 --csv "C:\private\wearbrief-gsc-week"
```

3. For official API access, grant the operator read access to `sc-domain:wearbrief.com` and supply a short-lived `GSC_ACCESS_TOKEN` with the `webmasters.readonly` scope in the local admin environment. The CLI requests final Web results separately for date, query, page, country and device, up to 1,000 returned rows per dimension. [Search Analytics API](https://developers.google.com/webmaster-tools/v1/searchanalytics/query)

```powershell
node scripts/seo-search-console-weekly.mjs --start 2026-11-23 --api
```

4. Review weekly clicks, impressions, calculated CTR and impression-weighted average position. Reported date coverage is shown explicitly. Each dimension table is independent. Query anonymization, top-row truncation and aggregation can produce different totals. Choose an existing page with impressions and few clicks, inspect its queries in Search Console, improve its snippet or example and compare a subsequent period. [Google on performance filtering](https://developers.google.com/search/blog/2022/10/performance-data-deep-dive)
5. To populate the existing dashboard per day, export **one day of Pages.csv** and use `npm run growth:import-search -- YYYY-MM-DD <Pages.csv>`. The existing importer previews by default and requires `--apply` for an authorized database write. The weekly aggregate export belongs in the weekly report.
