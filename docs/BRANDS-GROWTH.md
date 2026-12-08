# WearBrief for Brands acquisition

The public entry points include `/brands`, `/brands/pricing` and `/adradar`. Create campaign opens the authenticated workflow at `/brands/dashboard`. The resource directory in `src/lib/brands/marketing.ts` defines ten campaign workflows, seven industry guides and five interactive tools. Guides have stable canonical paths, social images, server-rendered copy, related links and breadcrumb structured data. The XML sitemap uses the existing production-origin check. Only the listed public brand routes enter the sitemap or the public measurement endpoint.

## Free tools

- `/brands/tools/fashion-advertising-brief` builds a copyable brief from a product, audience, observable detail and customer action.
- `/brands/tools/ad-aspect-ratio-guide` shows four working canvases with their aspect ratios and dimensions.
- `/brands/tools/fashion-campaign-checklist` tracks a six-part launch review in the current page.
- `/brands/tools/photography-cost-calculator` divides fixed shoot costs and retouching across the requested approved images.
- `/brands/tools/campaign-budget-calculator` allocates production, contingency and the remaining distribution budget.

Inputs stay in the browser. The optional analytics event carries the action and public page label. Tool use consumes zero provider credits.

## Organic and creator distribution

Link to a specific workflow, industry article or demonstration that answers the reader's question. For example, a boutique photography newsletter can link to `/brands/tools/photography-cost-calculator?utm_source=boutique_newsletter&utm_medium=email&utm_campaign=winter_catalog`. A creator can share `/brands?ref=studio_partner`. UTM and referral slugs accept letters, digits, underscores and hyphens. Use public campaign identifiers. A referral code provides measurement and has no associated payout or discount. Checkout accepts eligible promotion codes from the Stripe account for the active payment mode.

The workflows address hypotheses such as AI fashion photography, fashion ad generator, clothing advertisement maker and fashion competitor analysis. Search volume and competitive difficulty require validation from actual search data. Import verified Search Console data using the existing `growth:import-search` command and compare landing-page impressions with opted-in sessions and conversions in `/admin/growth`. CTR, acquisition and sales claims should be based on observed data.

## Measurement

Enable the existing `NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED=true` and apply the business growth migration. The default is off. Existing privacy choices, consent withdrawal, GPC and DNT checks apply. Optional GA4 delivery uses the existing server-side measurement settings. The first-party business funnel remains available without GA4.

Business landing sessions, signups attributed to a business landing, successful product uploads, ad searches, generation starts and completions, campaign exports, checkout starts and separate **test** and **live** purchase counts appear in the administrator growth report when measured. First-generation activation counts unique measured visitors with a completed generation. Consent must exist when an asynchronous operation starts. Completion requires that stored start event and is deduplicated. Withdrawing consent deletes the visitor's sessions, source tags and associated events. Webhook completions are first-party measurements.

The business report presents aggregate source, medium, campaign and referral cohorts. Content, upload paths, images, prompts, customer names, billing details and raw search terms stay out of measurement events. Registration and purchase are different stages. Test purchases carry no live-revenue claim.

For test checkout, refund reconciliation, provider spend and operator queries, see the [business billing guide](BRANDS-BILLING.md).
