# Homepage design review

## Original homepage

The live home page on December 7, 2026 led with Christmas dinner and the headline “Outfit ideas for your next event.” A working outfit budget, shoppable occasion photographs and a fitting-room comparison gave shoppers concrete reasons to explore. The WearIt wordmark, editorial serif and warm neutral palette gave these tools a consistent identity.

For a merchant arriving at the same page, the opening offered a single “For Brands” link in the header. Neither first screen showed a campaign deliverable, product transformation, AdRadar workspace or path to create a campaign. On the 390 px layout, the outfit-planning headline started 450 px down. A personal navigation dock occupied the bottom of the screen. Two consecutive three-column occasion grids repeated the hero's visual treatment on desktop. The Christmas photograph appeared in both the hero and the first grid.

The original page measured 5,348 px tall on desktop and 7,944 px on mobile. All 13 visible images loaded in each profile and neither profile showed document overflow. Axe found zero WCAG A/AA violations it could automatically confirm. Desktop and mobile captures appear below.

| Screen | First viewport | Full page |
| --- | --- | --- |
| Desktop, 1440 × 900 | [Before](before-desktop-viewport.webp) | [Before](before-desktop-full.webp) |
| Mobile, 390 × 844 | [Before](before-mobile-viewport.webp) | [Before](before-mobile-full.webp) |

## Method

Playwright opened the public homepage in Chrome with a fresh browser context for each viewport, device scale factor 1 and reduced motion enabled. It scrolled the document to load deferred media, returned to the top, captured the page and checked the DOM, network and accessibility tree. The mobile context enabled touch. The automatic checks used axe-core 4.14.1 with WCAG 2 and 2.1 A/AA tags. Image-overlay contrast and physical mobile interaction require human review. [Original browser record](before.json)

## Redesigned homepage

The merchant headline and both campaign actions now precede the image sequence at desktop and mobile widths. A horizontal strip lets a phone user open an example without scrolling through five stacked images. Each panel identifies its medium, and the independent examples are labeled as studio samples. The following comparison gives the original photograph and its styled or exported version the same visual weight. A sample research interface and a playable clip demonstrate the research and creative steps. The personal shopping entry opens the existing occasion, budget and fitting experiences.

| Screen | First viewport | Full page |
| --- | --- | --- |
| Desktop, 1440 × 900 | [After](after-desktop-viewport.webp) | [After](after-desktop-full.webp) |
| Mobile, 390 × 844 | [After](after-mobile-viewport.webp) | [After](after-mobile-full.webp) |

The built local frontend was checked at 320, 360, 390, 768, 1024, 1280 and 1440 px wide. The campaign CTA remained above the fold at all seven viewport sizes and none showed page-level overflow. Desktop and mobile each opened all five study dialogs with the keyboard, dismissed them with Escape and restored focus to the triggering link. Arrow keys selected all three garment comparisons. Both images in every selected pair decoded. The muted sample clip had native controls, loaded on demand and played with a five-second duration. The mobile menu opened, navigated to the studio and closed.

The desktop and mobile pages retained the original title, description, Open Graph title and English language declaration. The local unconfigured origin suppresses canonical URLs and structured data under WearIt's existing environment rules. The production baseline emitted both. The audit checks internal destinations with read-only GETs; a successful response on a protected route may display account setup or sign-in. These checks measure the homepage and its public navigation. They do not exercise merchant transactions or model generation. [Redesign browser record](after.json)

The final local production build was `wCXwQr5H570Chz7G8cqGh`. All 47 internal link destinations responded successfully in both profiles. Neither profile recorded a page exception, failed resource request or missing anchor. Two offscreen mobile reel thumbnails deferred loading until scrolled into view; all five thumbnails then decoded. The checks recorded zero mutation requests. Axe returned zero confirmed violations in either profile. It flagged image-overlaid contrast and video caption applicability for manual review. The five-second sample is labeled silent. Chrome mobile emulation and these automated checks do not establish physical-device or screen-reader compatibility.
