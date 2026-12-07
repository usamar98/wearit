# WearBrief SEO architecture

WearBrief exposes 37 approved HTML destinations when deployed to its configured production origin. The inventory comprises eight tools, nine shop-the-look collections, ten guides, five hubs, three trust pages, the homepage and pricing. Anyone can read public pages and use the local preparation tools. Account, private media and provider-backed operations retain their existing application boundaries.

## Route inventory

| Role | Canonical path | Visitor task |
| --- | --- | --- |
| Site | `/` | Choose a shopping or fitting workflow. |
| Site | `/pricing` | Compare plans, credit allowances and terms. |
| Tool hub | `/tools` | Choose the tool for a specific shopping decision. |
| Occasion hub | `/occasions` | Choose an event and dress code. |
| Style hub | `/styles` | Choose a visual style. |
| Budget hub | `/outfits` | Choose a total outfit allowance. |
| Editorial hub | `/guides` | Find practical shopping, budget and fitting instructions. |
| Trust | `/about` | Identify the publisher and understand WearBrief's role. |
| Trust | `/contact` | Get help with an account, fitting or retailer order. |
| Trust | `/methodology` | Understand match quality, price freshness and fitting limits. |
| Tool | `/virtual-try-on` | Prepare a person and garment photo, review terms and initiate a fitting. |
| Tool | `/find-clothes-from-picture` | Identify one garment from an image. |
| Tool | `/find-outfits-from-screenshot` | Select and crop a garment in a screenshot before searching. |
| Tool | `/clothing-price-comparison` | Compare like-for-like offers and calculate delivered totals. |
| Tool | `/ai-outfit-generator` | Choose a brief and start planning an outfit. |
| Tool | `/ai-fashion-stylist` | Specify an occasion and preference to personalize advice. |
| Tool | `/outfit-budget-calculator` | Allocate a total across categories and a reserve. |
| Tool | `/designer-alternatives` | Find alternatives from design details and a spending cap. |
| Occasion | `/occasions/christmas-party-outfits` | Plan a Christmas party look. |
| Occasion | `/occasions/new-years-eve-outfits` | Plan a New Year's Eve look. |
| Occasion | `/occasions/office-holiday-party-outfits` | Dress for a work celebration. |
| Occasion | `/occasions/christmas-dinner-outfits` | Dress for a holiday meal. |
| Occasion | `/occasions/winter-wedding-guest-outfits` | Adapt a guest outfit for winter. |
| Style | `/styles/old-money` | Assemble a tailored outfit around existing staples. |
| Style | `/styles/streetwear` | Assemble a streetwear look with balanced proportions. |
| Budget | `/outfits/under-100` | Plan a complete look with a $100 ceiling. |
| Budget | `/outfits/under-150` | Plan a complete look with a $150 ceiling. |
| Guide | `/guides/find-clothes-from-a-picture` | Learn photo cropping and match verification. |
| Guide | `/guides/virtual-try-on-before-buying` | Pick suitable inputs and interpret a preview. |
| Guide | `/guides/recreate-a-luxury-outfit-on-a-budget` | Break down the proportions and cost of a whole look. |
| Guide | `/guides/compare-clothing-prices-online` | Check matching variants, shipping and price freshness. |
| Guide | `/guides/christmas-party-outfits-by-budget` | Adapt party pieces to different spending limits. |
| Guide | `/guides/new-years-eve-outfits-under-150` | Reserve enough budget for an entire NYE look. |
| Guide | `/guides/find-affordable-designer-alternatives` | Identify a design detail and compare lawful alternatives. |
| Guide | `/guides/build-a-complete-outfit-on-a-budget` | Allocate money after accounting for pieces already owned. |
| Guide | `/guides/choose-a-winter-wedding-guest-outfit` | Interpret dress codes, weather and layering requirements. |
| Guide | `/guides/how-accurate-are-virtual-fitting-rooms` | Understand differences between a style preview and garment measurements. |

## How publication works

| Responsibility | Location | Behavior |
| --- | --- | --- |
| Entry copy | [Editorial modules](./src/lib/seo/editorial/) | A record has a path, kind, title, H1, description, intent, introduction, hero asset, sections, FAQ, filters, contextual CTA and related routes. |
| Approval and update history | [Content registry](./src/lib/seo/content.ts) | Each approved URL has a meaningful update date. Removing its approval makes the entry a draft. |
| Public route set | [Registry](./src/lib/seo/registry.ts) | Filters for approval, index eligibility, dated updates, at least two sections, related pages, an FAQ, intent and image description. Adds the site, trust and hub pages. |
| Public rendering | [Public route](./src/app/%5B...publicPage%5D/page.tsx) | Uses an approved parameter list. The rendered document includes an H1, section text, breadcrumb, FAQ and normal links where applicable. Unknown paths return the app's error handling. |
| Interactive tool choice | [Acquisition tools](./src/components/acquisition/AcquisitionTool.tsx) | The path selects the fitting room, crop mode, calculator, price comparison, designer filter or collection planner. Paid provider work requires an explicit, authorized application action. |
| Public presentation | [Metadata](./src/lib/seo/metadata.ts), [environment](./src/lib/seo/environment.ts), [structured data](./src/components/seo/structured.tsx) | The same page definition drives title, description, public path, social tags, canonical, and JSON-LD when a valid origin is present. |
| Discovery and migration | [Sitemap](./src/app/sitemap.ts), [robots](./src/app/robots.ts), [redirects and headers](./next.config.ts) | The sitemap lists approved canonical pages and editorial images. Per-kind hubs derive dates from their latest approved item. Redirects preserve old guide paths. |
| Media | [Editorial images](./public/editorial/), [public card handler](./src/app/editorial-cards/%5B...asset%5D/route.ts) | The card handler reads fixed approved images, produces a 1200×630 JPEG for social previews and 1000×1500 JPEG for vertical sharing, and rejects unknown combinations. |
| Growth | [Growth library](./src/lib/growth/), [growth report](./src/app/admin/growth/page.tsx), [importer](./scripts/import-search-console.mjs) | Opt-in public page and action events, verified fulfillment, estimated costs and daily Search Console imports populate an admin-only report. |

To introduce a page, start with the task in the [keyword map](./KEYWORD-RESEARCH.csv). Draft an entry in the appropriate module. Include a worked example, shopper constraints, a real action, descriptive media and a small number of related links. Compare it against existing pages for the same task. After editorial review, add its approval date, check its registry entry and run the route and browser tests. Change the date only for a material update. Remove approval and update inward links when advice expires. Use a permanent redirect when an equivalent replacement exists.

The planning vocabulary covers eight garment categories, ten styles, six price ceilings and nine occasions. It defines filters and editorial opportunities. Only reviewed entries can become pages. No country, year, search query, size, retailer or filter combination independently earns a canonical URL. The launch market is the US, followed by GB, CA and AU. See [planning dimensions](./src/lib/seo/editorial/dimensions.ts).

The home page connects to functional shopping, fitting, budget and occasion pages. Breadcrumbs connect a page to its type hub. A related section uses reviewed links to approved pages. A how-to article can therefore explain a choice and hand the shopper directly to the next task. Christmas and New Year's use perennial paths. The admin campaign setting or `SEASONAL_CAMPAIGN` selects the current feature. Valentine's Day, spring weddings, graduation, summer vacations, Halloween and Black Friday have configurable campaign content that can reuse the existing builder and tools. [Campaign catalog](./src/lib/campaigns.ts)

## Redirects and exclusions

| Former path | Permanent destination |
| --- | --- |
| `/compare-clothing-prices` | `/clothing-price-comparison` |
| `/affordable-designer-alternatives` | `/designer-alternatives` |
| `/christmas-party-outfits` | `/occasions/christmas-party-outfits` |
| `/new-years-eve-outfits` | `/occasions/new-years-eve-outfits` |
| `/winter-wedding-outfits` | `/occasions/winter-wedding-guest-outfits` |
| `/old-money-outfits` | `/styles/old-money` |
| `/streetwear-outfits` | `/styles/streetwear` |
| `/outfits-under-100` | `/outfits/under-100` |
| `/outfits-under-150` | `/outfits/under-150` |

Authentication, billing, dashboards, user results, account settings, internal searches, API responses, demo, legal drafts and share/vote routes sit outside the sitemap. Their headers suppress indexing where configured. Private records still require authorization. Explicitly shared data requires the applicable share token and can be revoked. Robots permits crawlers to see exclusion directives on accessible UI routes. Editorial card generation uses no customer photographs.

## Structured data and answer surfaces

The homepage supplies Organization, WebSite and WebApplication; About identifies the same publisher; guides add Article with the organization byline, image and meaningful update date. BreadcrumbList follows visible navigation. Schema is generated from approved entries and the public origin. There is no product price, retailer Offer or aggregate rating attached to garment inspiration. WearBrief sells software memberships and redirects garment purchases to retailers. [Google article guidance](https://developers.google.com/search/docs/appearance/structured-data/article), [breadcrumb guidance](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb), [product eligibility](https://developers.google.com/search/docs/appearance/structured-data/product)

The page serves its shopper answer, limitations, examples, image context and next action in readable HTML. Search engines and answer systems can discover that content through normal links. A descriptive caption distinguishes an editorial illustration from an actual fitting. Check current pages with both URL inspection and image search once the site is live. [Google AI search guidance](https://developers.google.com/search/docs/appearance/ai-features), [Google Images guidance](https://developers.google.com/search/docs/appearance/google-images)

## How to read the growth report

Open `/admin/growth` as a configured admin. The all-time organic landing table shows measured sessions and first-touch visitors. Signup and paid rates divide attributed signups and paying visitors by consented organic first-touch visitors. Verified receipts less recorded refunds provide net revenue in USD. Committed search and generation ledger entries provide conservative cost estimates based on configured maximums. Compare those estimates with provider invoices.

A separate funnel aggregates consented events across all channels. The report derives successful payments, subscription starts, tier increases and return visits from recorded activity. A browser success-page load cannot create a payment. An anonymous visitor or someone who declines measurement cannot be reliably joined to an organic purchase. The keyword-cluster view groups by landing-page intent. It cannot identify the precise query that caused an individual purchase.

The invoiced-cost panel reads the service-role-only `wearit_provider_cost_summary` function. It aggregates confirmed WearBrief costs across all channels by provider and service, showing the first and last reported month and the number of months present. Only imported amounts contribute to the totals. A confirmed zero appears as $0.00. A missing import is unavailable. The [invoice importer](./scripts/import-provider-costs.mjs) upserts by month, provider and service. These costs never enter organic attribution or acquisition-cost estimates.

Search impressions and clicks come from `growth_search_daily`. CTR divides summed clicks by summed impressions across imported days. An absent import or zero denominator displays as unavailable. Access the [setup and daily import procedure](./SEO-LAUNCH-CHECKLIST.md).
