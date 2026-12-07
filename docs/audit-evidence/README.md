# Browser audit evidence

## Which release is serving customers

On December 7, 2026, the canonical homepage returned HTTP 200. Its `<html data-dpl-id>` attribute identified `dpl_AtYqHjbjn16sZ8HVNyAJ3GR6d3ic`. That deployment matches the successful Vercel status for main commit `83fe16355a836a608dd1dfeccfc5ea0b7fa1d2bd`. The local baseline was feature commit `7ec712be06309669d03134f3eb1fbfbae2831e74`, build ID `8EQ0AUb7YlL6KKv3uX0iI`. Its Vercel status identifies a separate preview deployment. The canonical site's 404 for the merchant landing page is a release mismatch. [Production](https://wearit-weld.vercel.app/) · [Main deployment](https://vercel.com/otherusama-2557s-projects/wearit/AtYqHjbjn16sZ8HVNyAJ3GR6d3ic) · [Previous feature preview build](https://vercel.com/otherusama-2557s-projects/wearit/6bs3VpEPF5DjkCaGZZ4BEv7iAymS)

The Vercel GitHub integration marked preview deployment `dpl_AY87PmL6GWATw2NGAM7vbmixKSbm` ready for merchant commit `9c165401173509816e4989e8c8cead5fcef169f2`. A fresh Chromium session followed the pull request's preview URL to Vercel Login. The HTTP 200 and screenshot are from the login page. The authenticated Vercel connector returned 403 for the project's team and could not fetch the protected page. Hosted merchant signup, data, storage, payments and provider reachability remain unverified. A project-team session is required to verify those on the hosted environment. [Draft pull request](https://github.com/usamar98/wearit/pull/1) · [Deployment record](https://vercel.com/otherusama-2557s-projects/wearit/AY87PmL6GWATw2NGAM7vbmixKSbm) · [Preview](https://wearit-git-codex-wearit-for-brands-otherusama-2557s-projects.vercel.app/brands) · [Browser result](preview/browser.json) · [Login screenshot](preview/entry-brands-1440x900.webp)

## What was inspected

The baseline opens 59 anonymous route-and-viewport combinations and 42 authenticated merchant combinations in Chromium. The final local pass adds 11 anonymous route checks for account, legal, consumer fitting, private entry and invalid public-link states. Anonymous checks include the personal homepage and tools, account, billing, login, signup, protected business entry routes, and the public business landing, pricing and demo. An isolated database and Supabase-compatible auth/storage fixture supply a signed-in browser and a sample product. Workspace coverage includes empty saved research, a missing ad detail, product/campaign starts, photography, image/video/carousel studios, brand kit, assets, billing, settings and the dashboard. Separate acceptance tests exercise populated searches, media approval, payment events and file downloads.

The audited widths and heights are 1440 × 900, 1280 × 800, 768 × 1024, 390 × 844 and 360 × 800. They are desktop-Chrome viewports with reduced motion and pixel ratio 1. Findings do not establish native Safari or physical-device compatibility. Public production requests were anonymous and read-only.

Browser rows include attempted and final paths, HTTP status, redirects, console/page errors, failed transport requests, loaded-image failures, horizontal document overflow, heading/landmark counts, accessible input/control names, and SEO tags. A 200 response on an unconfigured private route can contain an explanatory account-setup screen. An HTTP 404 on administrator routes is intentional for an unauthorized visitor. The linked files include those responses.

| Surface | Baseline observation | Evidence |
| --- | --- | --- |
| Local browser routes | 101 observations, 99 HTTP 200 and two protected-admin 404s. The signed-in fixture recorded no backend errors. Three personal routes reported 503 resource errors when optional Supabase credentials were absent (`/stylist`, `/saved`, `/closet`). | [Route matrix](before/browser.json) |
| Public deployment | 47 observations, 19 HTTP 200 and 28 HTTP 404 across widths. Pre-existing consumer pages rendered. Business routes returned the standard 404 screen. A separate anonymous read of `/account` returned the visible setup message “WearIt accounts are awaiting setup.” | [Production matrix](production/browser.json) |
| All registered public pages | Local HTTP/SSR checks covered 61/61, including 24 business pages. Every page supplied a unique title, a description, an Open Graph title and one H1. The local release intentionally served noindex. | [Local inventory and link targets](before/public-inventory.json) |
| Production search visibility | 37/61 public registry routes were available. All 37 supplied the matching canonical, a unique title and description, an OG image and JSON-LD. The production sitemap listed 37 addresses and excluded private brand paths. | [Production inventory](production/public-inventory.json) |
| Responsive and accessibility spot checks | The initial 101 local observations had zero document-level overflows, visibly unlabeled inputs, unnamed visible links/buttons, missing image alt attributes or broken loaded images. This does not evaluate all dynamic states, screen-reader output or copy quality. | [Local browser observations](before/browser.json) |
| External product comparison | Six public vendor sites and their signup entry points were inspected at 1440 and 390 px. | [Workflow comparison and official sources](BENCHMARK.md) |

## Final local release

The final browser sweep used production-mode build `-wXTt4Q_XtePthgH9i4or` on runtime revision `57cbe2c`. The matched Lighthouse runs used the previous production-mode build `cC2Dy_L8ODwFrVDJcZpzs`, before the private-form header fix.

| Check | Observed result | Evidence |
| --- | --- | --- |
| Browser navigation | 107 of 112 observations returned HTTP 200. All 42 signed-in merchant observations returned 200 without browser or fixture errors. The five expected 404s were two restricted admin pages, the disabled consumer demo and two invalid public share/vote tokens. | [Final route matrix](after/browser.json) |
| Consumer data when unconfigured | Read requests under fitting comparison/detail, outfit builder, stylist, saved items and closet returned 503 with local Supabase unset. The fixture-backed merchant area ran without failed HTTP requests. | [HTTP failures by path](after/browser.json) |
| Layout and basic accessibility | 112 observations had zero document-width overflows, broken loaded images, missing image alt attributes, unnamed visible controls or visibly unlabeled fields. At 390 px the primary campaign CTA was visible in the first viewport. The dashboard displayed contextual actions above its counts. | [Business landing](after/public-brands-390x844.webp) · [Merchant dashboard](after/merchant-brands-dashboard-390x844.webp) |
| Public SEO and internal links | All 62 registered pages served HTTP 200. Each supplied one H1, a unique title and description, and an Open Graph title. All 48 additional internal link targets resolved. Localhost serves noindex and suppresses production canonicals. | [Final public inventory](after/public-inventory.json) |
| Time to a first usable sample | From entering the no-signup demo through headline edit, approval and download, desktop took 792 ms and mobile 611 ms. Both actual downloads decoded as 1080 × 1350 PNGs. No paid generation, search or billing request occurred. These automated loopback timings exclude human decision time and live provider latency. | [Decoded export preview](after/sample-export-preview.webp) · [Recorded durations](after/browser.json) |

## Screenshots

Each folder contains the business landing at all five sizes, plus representative home and pricing views. Local folders also include the signed-in dashboard at all five sizes and campaign views on desktop and mobile.

| Local 1440 × 900 | Local 390 × 844 | Public production |
| --- | --- | --- |
| [Before, business landing](before/public-brands-1440x900.webp) | [Before, business landing](before/public-brands-390x844.webp) | [Canonical business URL returning 404](production/public-brands-1440x900.webp) |
| [Before, dashboard](before/merchant-brands-dashboard-1440x900.webp) | [Before, dashboard](before/merchant-brands-dashboard-390x844.webp) | [Consumer homepage](production/public-home-390x844.webp) |
| [Before, pricing](before/public-brands-pricing-1440x900.webp) | [Before, pricing](before/public-brands-pricing-390x844.webp) | [Canonical pricing URL returning 404](production/public-brands-pricing-390x844.webp) |

| Final screen | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Business landing | [Desktop](after/public-brands-1440x900.webp) | [Mobile](after/public-brands-390x844.webp) |
| Merchant dashboard | [Desktop](after/merchant-brands-dashboard-1440x900.webp) | [Mobile](after/merchant-brands-dashboard-390x844.webp) |
| Business pricing | [Desktop](after/public-brands-pricing-1440x900.webp) | [Mobile](after/public-brands-pricing-390x844.webp) |
| Campaigns | [Desktop](after/merchant-brands-campaigns-1440x900.webp) | [Mobile](after/merchant-brands-campaigns-390x844.webp) |

## Performance method

Lighthouse 12.8.2 audited the local production-mode build of `/brands` with its default simulated mobile profile and its desktop preset on the same host. The first after profiles ran alongside browser tests. A second mobile run isolated the Lighthouse process. The route matrices also contain separate unthrottled navigation probes. TBT measures lab responsiveness. Field INP requires actual interactions from visitors. The anonymous Google PageSpeed/CrUX query for the existing production origin returned HTTP 429 (`RESOURCE_EXHAUSTED`).

| Profile | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Before, mobile | 99 | 100 | 100 | 66 | 1.955 s | 0.0358 | 32 ms |
| Before, desktop | 100 | 100 | 100 | 66 | 0.726 s | 0.0292 | 0 ms |
| After, mobile during browser tests | 92 | 100 | 100 | 66 | 1.086 s | 0 | 358 ms |
| After, mobile repeat | 96 | 100 | 100 | 66 | 2.741 s | 0.0152 | 38 ms |
| After, desktop | 100 | 100 | 100 | 66 | 0.673 s | 0.0008 | 2 ms |

The repeat mobile LCP exceeded the 2.5 s target. The hero heading accounted for that paint, with 2.278 s of simulated render delay. The CPU benchmark index varied from 3058 at baseline to 1883 during concurrent tests and 2402 on repeat. Both final measurements are retained because host load, cold resources and simulated rendering can materially affect a single mobile run. Repeat on a hosted, warm deployment and collect visitor metrics before drawing a speed or responsiveness conclusion. The SEO deduction was the deliberate noindex on localhost. The automated accessibility score covers the public landing. [Before](before/lighthouse.json) · [After, concurrent](after/lighthouse-concurrent.json) · [After, repeated mobile and desktop](after/lighthouse.json)

Chrome Event Timing observed both approval and download interactions in the sample editor. The longest local event-to-next-paint duration was 48 ms at 1440 × 900 and 32 ms at 390 × 844. Each session recorded two interactions. The event observer used a 16 ms minimum threshold. This synthetic responsiveness check does not supply the 75th percentile across real visitors required for field INP. [Editor interaction timings](after/sample-interactions.json)

## Reproduction

Use a built local Next.js app with paid providers disabled. The audit creates its own ephemeral authenticated merchant server and database and closes both on completion. For hosted review use the public hostname and read-only mode.

```powershell
node scripts/audit-merchant-browser.mjs after http://127.0.0.1:3183
node scripts/audit-public-inventory.mjs after http://127.0.0.1:3183
node scripts/audit-merchant-browser.mjs after http://127.0.0.1:3183 --sample-only
node scripts/audit-market-entry.mjs
npx.cmd --yes --package=lighthouse@12.8.2 -- lighthouse http://127.0.0.1:3183/brands --quiet --only-categories=performance,accessibility,seo,best-practices --output=json --output-path=test-results/merchant-lh-after-mobile.json "--chrome-flags=--headless --disable-gpu --disable-extensions"
npx.cmd --yes --package=lighthouse@12.8.2 -- lighthouse http://127.0.0.1:3183/brands --quiet --preset=desktop --only-categories=performance,accessibility,seo,best-practices --output=json --output-path=test-results/merchant-lh-after-desktop.json "--chrome-flags=--headless --disable-gpu --disable-extensions"
node scripts/summarize-merchant-lighthouse.mjs after
```
