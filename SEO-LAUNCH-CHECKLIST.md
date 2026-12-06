# WearIt SEO launch checklist

**Handoff on 6 December 2026.** WearIt’s public site is deployed at `https://wearit-weld.vercel.app`. Webmaster ownership verification, hosted account credentials and search performance reporting still require the site operator. Submit the sitemap for the canonical production domain.

## Release status

| Item | Status | Evidence or release action |
| --- | --- | --- |
| SEO page inventory, metadata and migration | Implemented | Compare the production site against the [37 canonical paths and nine redirects](./SEO-ARCHITECTURE.md). |
| Local test and performance evidence | Recorded separately | Use [SEO testing](./SEO-TESTING.md) for the build, route, privacy, interaction and Lighthouse results. |
| Canonical production domain and hosting | WearIt’s Vercel production domain is configured for discovery | A custom domain needs its own DNS, TLS, redirect and application origin settings. |
| Legal and support information | Requires owner input | Set a monitored support address, identify the operator and complete the draft policy fields, jurisdiction, dates and refund terms. |
| Google and Bing ownership | Verification and sitemap submission pending | Complete the steps below from the organization's own accounts. |
| Supabase, shopping, AI and Stripe | Live service acceptance pending | Confirm the target projects, credentials, migration, test account and operating limits. Live spend, billing and user photos need the actual deployment. |
| Growth dashboard | Implemented; measured data depends on configuration | Deploy the growth migration, enable first-party consent choices, sign in as a configured admin and import verified daily observations. |
| GA4 | Optional | Enable the existing server-side Measurement Protocol only if the property owner supplies a real stream ID and secret. |
| Vercel Analytics, hackathon tracker and IndexNow | No separate integration activated by this upgrade | The original project contained no approved competition tracker, Vercel Analytics package or authorized IndexNow submission. Preserve existing referral attribution and document a newly authorized integration if the owner later enables one. |

## Configure production and staging

- [ ] Set `NEXT_PUBLIC_APP_URL` in the production build environment to the exact HTTPS origin with no path, username, query or fragment. Its hostname must be owned and routable. Rebuild after changing public variables, verification tokens or consent settings. The same origin also affects app redirects and public links.
- On WearIt’s Vercel production project, the SEO metadata, robots file and sitemap can use `https://wearit-weld.vercel.app` when the app URL is empty and the platform supplies that exact production hostname. Set the app URL explicitly when switching to a custom domain or configuring login and checkout. Keep Vercel system environment variables enabled. [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_project_production_url)
- [ ] Vercel sets `VERCEL_ENV=production` for production and `preview` for previews. A self-hosted release running `NODE_ENV=production` with a valid origin and no Vercel environment is indexable. On a self-hosted preview, explicitly configure `WEARIT_DEPLOYMENT_ENV=preview` when the build needs a real origin for account workflows. Keep previews protected as appropriate and confirm a noindex response.
- [ ] Set `WEARIT_SUPPORT_EMAIL`. Review public copy and media rights. The included editorial illustrations and local spending examples are labeled. Publish a first-party provider-generated example only with rights-cleared inputs, real output and an accurate caption.
- [ ] Follow the linked database setup for the intended Supabase project. Review pending migrations including `20261206143634_consented_growth.sql`; confirm backups and run the project's migration procedure in staging before production. Configure the public project URL, publishable key, private server secret and `ADMIN_USER_IDS`. Verify private storage, auth redirect allowlists and email delivery. [Database setup](./docs/DATABASE.md)
- [ ] Check `SHOPPING_PROVIDER=dataforseo` and the server-side API login/password for the default Google Shopping and visual search integration. For the optional SerpApi adapter select `serpapi` and provide its API key. Supply Gemini and FASHN credentials for the applicable workflows. Set verified per-request upper bounds, user and global budgets, trusted garment sources and reconciliation secrets before authorizing real requests. [Shopping](./docs/SHOPPING.md) · [Fitting room](./docs/FITTING-ROOM.md)
- [ ] Configure real Stripe **test** prices, signing secret and customer portal against the correct environment. Complete one test signup, checkout and webhook replay. Verify one fulfillment, the expected credit allowance, refund handling and subsequent gated access. Enable live billing only for the approved business. [Billing](./docs/BILLING.md)
- [ ] Set `NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED=true` if enabling optional measurement. Under Privacy choices, check allow, decline, withdrawal and a browser privacy signal. Keep the service-role secret and `GA_API_SECRET` server-only. If using GA4, create a web stream, obtain its Measurement Protocol API secret and set `NEXT_PUBLIC_GA_MEASUREMENT_ID` and `GA_API_SECRET`. Rebuild. Inspect authorized test events and retain the first-party dashboard as the ledger-backed purchase report. [Measurement Protocol](https://developers.google.com/analytics/devguides/collection/protocol/ga4)

## Local and live acceptance

Run the following commands from the repository with project dependencies installed and Node 22.12 or later. They run the site's own checks. Use the environment expected by the browser suite and avoid pointing test fixtures or a test checkout at a live customer database. [Test evidence](./SEO-TESTING.md)

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run test:browser
```

- [ ] On the release host, open `/robots.txt` and `/sitemap.xml`. The sitemap location must use the confirmed host. Confirm that each included URL resolves directly with 200, a matching self-canonical and no noindex response. Inspect one mobile page with JavaScript disabled to read the H1, main text, breadcrumb and navigation links.
- [ ] Check a query-bearing public link and confirm its canonical excludes tracking parameters. Check a nonexistent style, a nested bogus guide, an obsolete redirect and a private area. Private or unapproved resource URLs must stay outside the sitemap; authorization must still deny access to another account's data.
- [ ] Visit the homepage, one tool, one occasion, one budget page and one guide on a phone. Inspect image captions and common viewport widths, follow the tool and pricing links, and check orientation, focus, crop, file selection and error recovery. Verify a private photo never appears in public metadata, a public card or analytics.
- [ ] Use Schema Markup Validator for the vocabulary and Google's Rich Results Test for supported result types. Compare the Article byline and date to the visible guide, breadcrumbs to the visible trail, and the social card to its approved page. Save validation outcomes with the release. [Vocabulary validator](https://validator.schema.org/) · [Rich Results Test](https://search.google.com/test/rich-results)
- [ ] Follow a clean anonymous visit through a local calculator or preparation result, then registration, one permitted live action and test checkout. Confirm that a passive GET, browser refresh or crawler visit initiates no external paid shopping or generation request. Replay a signed test webhook and check the admin ledger for duplication.
- [ ] Run representative mobile Lighthouse checks against the final host. Track field LCP, INP and CLS when sufficient real visits exist. Review the [baseline](./SEO-AUDIT.md) and the [local comparison](./SEO-TESTING.md).

## Google Search Console

1. Sign in with the organization account and choose **Add property**. For a Domain property enter the bare domain and verify through the DNS record Google supplies. For a URL-prefix property use the exact production HTTPS origin, including the correct subdomain. A Domain property covers protocols and subdomains. DNS verification is the method for that property type. [Ownership verification](https://support.google.com/webmasters/answer/9008080)
2. For the URL-prefix HTML tag method, copy only the supplied verification tag's content value into `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`. Deploy the production build, view the homepage source for `google-site-verification`, then click **Verify**. Keep the token or DNS record in place to retain verified ownership.
3. Under **Sitemaps**, submit `/sitemap.xml` on the verified canonical host and watch its fetch status and discovered URLs. For a Domain property the submission may require the full HTTPS sitemap URL. Use URL Inspection on the homepage, a tool and the Christmas campaign. Record response, indexability, rendered HTML and the reported canonical when Google has indexed the page. [Sitemaps report](https://support.google.com/webmasters/answer/7451001) · [URL Inspection](https://support.google.com/webmasters/answer/9012289)
4. Check **Page indexing** for redirects, exclusions and duplicate canonical decisions; some exclusions are intentional. Under **Performance → Search results**, review Web and Image search separately. Use query and country views for content planning. Only the daily **Web / Pages** export feeds the current admin report. [Performance report](https://support.google.com/webmasters/answer/7576553)

## Bing Webmaster Tools

1. Sign in with the organization's Bing Webmaster Tools account. Import the verified site from Google Search Console if the owner chooses to authorize the connection, or add the canonical HTTPS site manually.
2. For manual HTML meta verification, copy the content value for `msvalidate.01` into `NEXT_PUBLIC_BING_SITE_VERIFICATION`. Rebuild and redeploy, inspect the meta tag in the homepage HTML and select **Verify**. Alternatively, use the DNS or file-based method Bing offers for that site. [Bing site verification](https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b)
3. In **Sitemaps** submit the full production sitemap URL and monitor the processing status. Inspect the home, a guide and one tool with Bing's URL Inspection, then compare crawl dates and indexed URLs with the expected inventory. [Bing sitemaps](https://www.bing.com/webmasters/help/sitemaps-3b5cf6ed) · [URL Inspection](https://www.bing.com/webmasters/help/url-inspection-55a30305)
4. Export Bing traffic separately for later analysis. The Google import schema has no engine column, so inserting Bing observations there would mix incompatible reporting surfaces. `INDEXNOW_KEY` is reserved. Setting it alone does not publish a key file or submit URLs. A future approved IndexNow integration needs the protocol's host verification and an event tied to changed public URLs. [IndexNow protocol](https://www.indexnow.org/documentation)

## Import daily search performance

The importer accepts a real, **one-day** Google Search Console **Pages** CSV. The database primary key is `(day, page)`. The four stored fields are `day`, `page`, `impressions` and `clicks`. An admin with an empty report can use the following procedure.

1. In **Performance → Search results** choose **Web**, all devices and countries, no query filters and one completed calendar day. Use the verified property for the exact canonical HTTPS origin. If the Domain property combines hosts, filter to the intended host or use the matching URL-prefix property. Export the **Pages** tab as English-language CSV. Use that report date for the command.
2. On a trusted operator machine set `NEXT_PUBLIC_APP_URL` to the matching origin. For the write step, also set `NEXT_PUBLIC_SUPABASE_URL` and the private `SUPABASE_SECRET_KEY` for the project with the growth migration. The command reads the environment and an optional local `.env.local`.
3. Substitute the real date and file path in both commands. The first command validates the file without writing. After verifying the expected count and destination, apply the same file.

```sh
npm run growth:import-search -- YYYY-MM-DD Pages.csv
npm run growth:import-search -- YYYY-MM-DD Pages.csv --apply
```

4. Reopen `/admin/growth` with the admin account. Check the imported date span, landing rows, clicks, impressions and CTR. A repeated import upserts the same date/page values. Corrected input rows replace those keys. Rows absent from a later file are retained. Archive the source export with its filters and date so the report is reproducible.
5. The importer accepts English column names for the page, Clicks and Impressions. It skips unapproved paths, query variants and fragments; rejects wrong origins, duplicate canonical rows and impossible counts. Google may limit exported detail. Keep unobserved days missing, and never assign the total from a week or month to a single day. The underlying Search Analytics API also has data limits. [Search Console data guidance](https://developers.google.com/webmaster-tools/v1/how-tos/all-your-data)

## Import actual provider costs

The admin report keeps monthly, invoice-confirmed WearIt costs separate from its organic landing-page estimates. After applying `20261206150500_growth_provider_costs.sql`, prepare a CSV with the following exact header. Keep the underlying invoices outside the repository.

```csv
month,provider,service,currency,amount_cents
```

Use `YYYY-MM` for the invoiced service month, a stable lowercase identifier such as `dataforseo`, `serpapi`, `gemini` or `fashn`, and `search` or `generation` for service. Use `USD` and the nonnegative total in whole cents. Combine documented WearIt charges for the same month, provider and service into one row. Include a confirmed zero. Omit missing months, shared-account charges that cannot be isolated and amounts lacking a confirmed USD total. Never allocate a mixed invoice by traffic share.

Run the validator on a trusted machine. The second command writes the validated rows to the specified Supabase project using its server secret.

```sh
node --env-file-if-exists=.env.local scripts/import-provider-costs.mjs invoices.csv
node --env-file-if-exists=.env.local scripts/import-provider-costs.mjs invoices.csv --apply
```

Reimporting a month/provider/service replaces that total. Other keys remain intact. In `/admin/growth`, compare each provider/service's invoiced total, first and last reported months and number of reported months with the records you imported. A gap means a month has no imported record. These totals cover all channels.

## First post-launch decision

Review December campaign visits, completed shopping actions, signup rate, paid rate, net revenue and cost estimates by landing page. Track webmaster fetch/index status alongside those metrics. Use real acquisition data to choose the next approved page and evaluate the [keyword map](./KEYWORD-RESEARCH.csv), [content plan](./CONTENT-STRATEGY.md) and [unsent outreach drafts](./BACKLINK-OUTREACH.md).
