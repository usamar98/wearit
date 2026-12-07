# WearBrief editorial and organic growth plan

## Audience and launch priorities

Prioritize shoppers who have a garment photo, a specific event or a complete-outfit spending limit. A visitor who wants to identify a coat can inspect a crop immediately. Someone dressing for a December party can see a workable item list before deciding whether to spend a search or fitting credit. The launch covers 17 interactive landing pages and 10 companion articles.

Start editorial research in the United States. Review the United Kingdom, Canada and Australia next using country-level impressions, completed shopping tasks and available merchant coverage. The budget articles use illustrative US-dollar ceilings. The shopping tools let visitors choose a supported market. Publish a localized page when it can demonstrate a materially different buying decision, such as which locally available item fits the delivered budget.

The keyword map records which phrases share a destination and where demand still needs validation. An observed competitor feature is evidence about search intent. It does not establish the number of people searching. [Keyword research](KEYWORD-RESEARCH.csv) · [Competitor research](COMPETITOR-RESEARCH.md)

## Acquisition pages

| Consumer decision | Canonical entry points | First useful result |
| --- | --- | --- |
| Would this garment work with my outfit? | `/virtual-try-on` | Inspect the labeled illustrative comparison and prepare portrait and garment inputs. A personal generation uses a fitting credit. |
| Which coat is this? What are the pieces in this screenshot? | `/find-clothes-from-picture`, `/find-outfits-from-screenshot` | Prepare a garment image or isolate a region from a complete look. Seek consent before submitting a live search. |
| Is this offer better? Can I buy the look for less? | `/clothing-price-comparison`, `/designer-alternatives` | Compare two delivered totals or describe the features a lower-priced alternative should share. |
| What should I wear? | `/ai-outfit-generator`, `/ai-fashion-stylist` | Adapt a curated outfit to a budget or event before choosing paid AI personalization. |
| How should I divide my budget? | `/outfit-budget-calculator`, `/outfits/under-100`, `/outfits/under-150` | Reserve delivery costs, remove owned pieces and calculate an allowance for each remaining purchase. |
| What works for this invitation? | `/occasions/christmas-party-outfits`, `/occasions/office-holiday-party-outfits`, `/occasions/christmas-dinner-outfits`, `/occasions/new-years-eve-outfits`, `/occasions/winter-wedding-guest-outfits` | Select a formula suited to the venue, shoes and weather, then search individual pieces. |
| How do I reproduce a particular style? | `/styles/old-money`, `/styles/streetwear` | Compare two outfit formulas, decide which proportion matters and reuse pieces before shopping. |

## Editorial calendar and article inventory

These ten articles are in the launch registry. Use the assets below for distribution or a meaningful update. Each article answers a shopping decision and hands the reader to a related interactive page.

| Article under `/guides/` | Original demonstration to retain | First tool to use |
| --- | --- | --- |
| `find-clothes-from-a-picture` | Compare whole-coat and closure crops. Use lapels, pockets and buttons to check a candidate. | Picture finder |
| `virtual-try-on-before-buying` | Prepare portrait and garment framing, then decide what to inspect in a cardigan preview. | Virtual try-on |
| `recreate-a-luxury-outfit-on-a-budget` | Recreate the coat look by prioritizing silhouette, texture and one accent. | Budget calculator and designer alternatives |
| `compare-clothing-prices-online` | Compare identical variants at delivered cost and account for unknown charges. | Clothing price comparison |
| `christmas-party-outfits-by-budget` | Dress the same invitation at $50, $100 and $150 using an owned starting outfit. | Christmas party planner |
| `new-years-eve-outfits-under-150` | Change the allocation for a restaurant, dance floor or outdoor countdown. | New Year’s Eve planner |
| `find-affordable-designer-alternatives` | Compare a reference and a candidate using silhouette, surface and construction. | Designer alternatives |
| `build-a-complete-outfit-on-a-budget` | Record owned pieces and assign the remaining budget across an entire look. | Outfit budget calculator |
| `choose-a-winter-wedding-guest-outfit` | Reconcile a dress code with travel, an outer layer and the venue floor. | Winter wedding guest planner |
| `how-accurate-are-virtual-fitting-rooms` | Inspect visual features and use the merchant’s size chart for the remaining questions. | Virtual try-on and methodology |

## Publication and maintenance

1. Start with one unmet shopper decision. In the keyword map, find the closest existing URL and record what an additional page would let the visitor do. Improve that URL when the proposed page would answer the same question.
2. Write the draft in `src/lib/seo/editorial/`. Include a distinctive example, an applicable image with accurate alt text, next actions, concrete limitations and related canonical paths. Use the WearBrief byline for house editorial and identify a named author only with their approval.
3. Review the action on mobile and desktop. Verify that the labels, costs, available countries, consent and supported garment categories agree with the product. Check example arithmetic by hand. The public editorial pictures are AI-created illustrations. Retain that label. Personal previews and merchant photos need separate rights and permissions for editorial publication.
4. For a retail example, record the merchant, variant, country, currency, capture date, known shipping costs, evidence of permission and verification URL. If a listing can no longer be verified, remove the offer claim and retain only independently useful guidance. A modeled budget should be labeled as an allocation. Never describe it as a current offer.
5. The maintainer records the approval and last substantial revision date next to the canonical URL in `src/lib/seo/content.ts`. Unlisted draft entries stay ineligible. Run the editorial, navigation and rendered-page checks before merging. A typo fix does not change every page’s update date.
6. Before each seasonal switch, check current delivery language, dates, examples, linked planners and admin campaign selection. After the event, switch the featured campaign to evergreen, revise year-specific titles when appropriate and preserve useful evergreen addresses. Remove a page’s approval while its content is stale if an immediate repair is unavailable. Review evergreen pages monthly and after a material change to plans or search coverage.

Build the page around the question and the evidence available. Explain how an image, product example or calculation was produced when the distinction matters to a shopper. [Google Search Central’s guidance on helpful content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)

### Future campaign switches

The admin campaign picker and `SEASONAL_CAMPAIGN` fallback support `valentines-day`, `spring-weddings`, `graduation`, `summer-vacations`, `halloween` and `black-friday`, alongside `winter-2026` and `evergreen`. Each switch changes the banner links, journal edition and opening story. Five presets open a relevant outfit brief, and Black Friday opens the price comparison. Select a switch in advance only after checking its destinations. Adding another event to the registry takes a separate editorial review.

## First ten days of organic growth

December 6–15, 2026. The founder can move the dates together if the production release moves. The plan uses existing public tools and owned channels. The tasks below are scheduled priorities for the team. Publication, submissions, outreach and paid acquisition results have not been recorded here.

| Day | Priority and owner | Work | Evidence and next decision |
| --- | --- | --- | --- |
| Dec 6 | P0 · engineer and founder | Configure the canonical origin, confirm consent and crawler settings, then run the production checklist. Walk the picture finder, fitting preview, budget calculator and Christmas planner on a phone. | Save the tested build, route results and any credential-dependent gaps. Correct a broken first action before directing traffic to it. |
| Dec 7 | P0 · founder | Use authorized Google Search Console and Bing Webmaster Tools properties to verify ownership, submit the canonical sitemap and inspect the homepage, picture finder and Christmas planner. | Record submission dates, property, sample inspection results and any fetch errors. Record an unavailable property as unavailable. |
| Dec 8 | P0 · product and analytics | With measurement consent, test a local plan, one approved shopping journey and a test-mode checkout. Review deduplication and the production attribution settings. | Keep event counts, environment and test account distinct. Record production search and provider cost availability. |
| Dec 9 | P0 · editor | Prepare an original Christmas board illustrating the $50, $100 and $150 allocations. Link the full guide to the party planner. Publish to the brand’s owned channels after the founder approves the wording and asset. | Log the actual post URL, referral identifier and any visits. Keep referral sessions separate from organic search. |
| Dec 10 | P1 · editor | Build a short visual walkthrough of the city-coat crop and explain how a matching button layout changes confidence. Check the picture and screenshot tools on a narrow viewport. | Keep the authorized image source, actual walkthrough and working tool link. Prioritize corrections where the crop or examples are hard to understand. |
| Dec 11 | P1 · founder | Shortlist relevant fashion newsletters and personal styling sites. Match each recipient’s previously published work to a specific calculator or guide. Review the personalized drafts in the outreach document before any send. | Log approved outreach, replies and earned links separately. Mark an unsent draft as a draft. [Outreach plan](BACKLINK-OUTREACH.md) |
| Dec 12 | P1 · editor and analyst | Review Web and Image Search impressions by landing page, device and country. Inspect known queries that describe a different need from the current introduction. | Record the observation window, impressions, clicks and affected page. With little data, keep observing and use a mobile usability test to inform immediate edits. |
| Dec 13 | P1 · editor | Check the three New Year’s Eve allocations and retailer-estimate wording. Prepare a vertical layout for indoor dinner versus an outdoor countdown and link it to the existing article. | Retain calculation notes and any approved publication URL. Recheck that the tool supports the promoted next action. |
| Dec 14 | P1 · product | Follow the highest-observed organic landing-to-tool drop-off through the actual interface. Address one concrete problem, such as unclear credit costs or a difficult mobile upload. | Record device, landing page, observation interval and release date. Recheck after enough additional traffic arrives. |
| Dec 15 | P1 · founder and analyst | Reconcile the ten-day cohort by landing page and cluster, including observed registrations, verified payments and supported provider cost figures. Choose one improvement for the next cycle. | Preserve denominators and exclusions. If there are no verified organic purchases, report that result only where measurement was active. Otherwise report attribution as unavailable. |

## Reading early results

Use Search Console for search visibility. Compare Web and Image separately and inspect page, query, country, device and date. An impression and an analytics session describe different events. Search Console’s latest figures can be preliminary. [Search Console performance report](https://support.google.com/webmasters/answer/7576553)

Use the organic landing cohort for registration and payment reporting. Report the available denominator alongside each percentage and state whether it represents sessions or distinct observed visitors. Separate verified Stripe payments, refunds, net receipts and attributable provider expense when available. Exclude test transactions and keep unavailable inputs separate from measured zeroes.

For an early traffic spike with few completed tools, inspect the landing task and first interaction. If visitors complete a tool and rarely register, examine the value and wording of the save or personalize action. Expand a cluster after repeated relevant queries, a distinct consumer decision and a credible first useful result justify another page.
