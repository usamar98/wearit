# WearIt SEO release verification

Checks ran on December 6, 2026 against the Next.js production build on Windows. The indexable fixture ran on loopback with an explicitly supplied QA origin and sample verification tokens. It had no production provider, payment, database or analytics credentials. The public-domain input was confined to the test process.

## Release checks

| Check | Result |
| --- | --- |
| TypeScript, ESLint, production build | Passed. Next generated 146 static HTML, metadata and card routes including the existing application. |
| Unit and integration suite | 44 passed, zero skipped. Includes authenticated SSR, Stripe signature handling, idempotent fulfillment, refunds, attribution removal and native PostgreSQL concurrency. |
| Desktop and mobile Chrome | 40 passed against the production-mode fixture. Includes same-origin shopping and wardrobe access, private upload consent, screenshot preparation, expiration of analytics sessions, opt-out and forged payment-event rejection. |
| Production crawl | 37 approved HTML pages, 37 canonical sitemap URLs, 95 distinct link destinations and 74 JPEG cards passed. Nine obsolete URLs returned 308. Three deliberately unknown paths returned 404. |
| Domainless preview | All 37 public pages rendered with noindex and no canonical. The sitemap contained zero URLs. All 95 internal destinations and 74 JPEG cards passed. Two additional browser checks confirmed optional measurement was disabled on desktop and mobile. |
| Crawler spending | Zero client attempts to invoke paid workflows on either build. The server fetch guards recorded no outbound requests to covered provider hosts. |
| Ownership and campaign links | Both sample webmaster verification tags rendered in the homepage source. A tracking parameter resolved to the clean homepage canonical. |

## Mobile performance

These are simulated cold-navigation Lighthouse 11.7.1 measurements with installed Chrome 158, a 412 × 823 mobile viewport, 4× CPU slowdown and simulated mobile networking. The original homepage was measured before changing the site. The release measurements use the same CLI, throttling and machine. Scores run from 0 to 100.

| Page | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original homepage | 90 | 100 | 100 | 100 | 3.5 s | 30 ms | 0 |
| Updated homepage | 91 | 100 | 100 | 100 | 3.5 s | 80 ms | 0.001 |
| Outfit budget calculator | 91 | 100 | 100 | 100 | 3.5 s | 30 ms | 0 |
| Christmas party outfits | 90 | 100 | 100 | 100 | 3.6 s | 40 ms | 0 |
| Fitting-room accuracy guide | 93 | 100 | 100 | 100 | 3.1 s | 40 ms | 0 |

An earlier pass on the new calculator, Christmas and guide pages scored 85, 84 and 88 for performance. The release inlines the small route stylesheets, preloads metric-adjusted local fonts, limits navigation prefetching and serves responsive editorial images. The homepage's measured LCP stayed at 3.5 seconds. A single run per build is directional.

Mobile LCP still exceeds the 2.5-second target in this simulated profile. Field LCP, INP and CLS are unavailable until the production origin has real visitors. Recheck the production CDN after launch and review the 75th percentile by template. TBT records lab blocking time. [Core Web Vitals definitions](https://web.dev/articles/vitals)

## Evidence and boundaries

The release crawler reads all public HTML with JavaScript disabled and repeats the visit with hydration. It checks titles, descriptions, H1s, canonical origins, social images, breadcrumb paths, visible editorial content, reachable links, visibility directives, HTTP status and structured data. It validates local JSON-LD syntax, types and agreement with visible data. Search engine selection of a canonical, rich result or ranking requires the production host and indexing.

The integration suite exercises real application handlers with isolated authentication, PostgreSQL and Stripe fixtures. It covers signature verification, duplicate fulfillment, refunds, private access, credit limits under contention and referral removal after consent withdrawal. Gross receipts and refunds in tests are synthetic. First-party conversion rates and live revenue have no production observations in this workspace.

The browser suite covers desktop and mobile. It exercises all eight public tools, five occasion planners, both style pages and both budget pages, a real crop-and-submit interface with an intercepted test backend, and the handoff to guarded paid workflows. The public fitting page includes an original illustrative slider and a click-to-load FASHN walkthrough. [FASHN's published example](https://help.fashn.ai/using-fashn/guides/virtual-try-on/getting-started-with-virtual-try-on)

The Search Console and provider-invoice scripts support a dry run before saving. A synthetic one-day page export passed local validation. Invoice fixtures exercised valid zero costs, duplicate rows, unsupported providers and currency, missing data and correction behavior. Actual GSC impressions, click-through rate, invoiced costs and GA4 delivery require owner-provided sources.

## Repeating the crawl

Build with the intended environment and start that build on loopback. Run the crawler from the repository root with the base URL of that local server. For production, supply the same canonical origin used at build time. For a domainless preview, pass `--preview` and omit `--origin`. A named preview with a configured production canonical uses both options.

```powershell
node scripts/check-seo.mjs --base http://127.0.0.1:3167 --preview
```

To detect server-side provider fetches during the crawl, set `WEARIT_SEO_GUARD_LOG` to a fresh absolute temporary path and start Next through `node --import ./scripts/check-seo.mjs node_modules/next/dist/bin/next start`. Supply that same file to the crawler via `--guard-log`. The guard records hostnames only and blocks requests to the configured paid-provider host families. Run the browser suite against the same origin using `WEARIT_TEST_URL` and match `WEARIT_TEST_GROWTH_ENABLED` to the build.

Follow the [launch checklist](SEO-LAUNCH-CHECKLIST.md) for authorized hosted verification, provider credentials, merchant freshness, real Stripe test checkout, webmaster submission and field measurements.
