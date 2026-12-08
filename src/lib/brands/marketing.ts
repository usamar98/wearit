import type { Metadata } from "next";
import { searchSite } from "@/lib/seo/environment";
import { brand, businessBrand } from "@/lib/site";

export type BrandTool =
  | "brief"
  | "aspect"
  | "cleanup"
  | "checklist"
  | "photography"
  | "budget";
export type BrandResource = {
  path: string;
  category: "Workflow" | "Industry guide" | "Free tool";
  title: string;
  description: string;
  task: string;
  steps: string[];
  example: string;
  related: string;
  image: string;
  tool?: BrandTool;
};
type Entry = [
  slug: string,
  title: string,
  description: string,
  task: string,
  steps: string[],
  example: string,
  related: string,
  image: string,
];
const workflows: Entry[] = [
  [
    "shopify-fashion-photography",
    "Shopify fashion photography for product variants",
    "Plan product images and campaign crops for an apparel store where each colorway and size needs a clear, accurate reference.",
    "Shoot the variant a shopper will receive",
    [
      `Keep an original front view for each colorway. Put its SKU and actual color in your ${brand} product record so a green variant cannot inherit the navy product shot.`,
      "Use a consistent first-image crop across the collection. Create a second close-up for the weave or fastening, then reserve full-length and editorial crops for the gallery.",
      "Match exported images to the correct variants in your store. Write alt text describing the garment and view. Check the collection grid and each product page on a phone before publishing.",
    ],
    "For a shirt in rust and ivory, keep two signed-off product photos. Use the same square template for the collection tiles and a separate portrait campaign layout for the rust launch.",
    "industries/clothing-boutiques",
    "off-duty",
  ],
  [
    "ai-fashion-photography",
    "AI fashion photography for garment catalogs",
    "Plan a product shoot from a real garment reference, compare generated frames with the source and approve images for a campaign.",
    "Build a reference set",
    [
      "Photograph the garment flat or on a hanger in even light. Include an unobstructed front view and close-ups of the label, seams and finish.",
      "Choose a background and lighting direction once for the entire drop. Keep a neutral product photograph alongside the styled image.",
      "Compare the approved frame with the actual garment at full size. Check its silhouette, closures, pattern placement and color before export.",
    ],
    "For a pinstriped blazer, compare the stripe spacing across the lapels and count the front buttons. A beautiful frame with the wrong button count needs another pass.",
    "tools/photography-cost-calculator",
    "winter-edit",
  ],
  [
    "ai-clothing-models",
    "AI models for clothing brands",
    "Select a consented model reference, define the pose and review the fit details that matter on a clothing product page.",
    "Direct an on-model image",
    [
      "Choose an approved model image with a pose that leaves the garment visible. Record permission for the intended campaign use.",
      "Match the brief to the product. A full-length trouser needs its hem and waistband in frame, while knitwear benefits from a close texture view.",
      "Check shoulder placement, sleeve length and volume against the garment. Keep size and fit guidance grounded in actual measurements.",
    ],
    "To show the drape of wide-leg trousers, request a standing pose with the feet apart. Compare the silhouette at the knee and hem with the product reference.",
    "ai-fashion-photography",
    "fitting-after",
  ],
  [
    "fashion-ad-generator",
    "Fashion ad generator for product-led campaigns",
    "Turn a garment, an approved product benefit and a clear offer into a static fashion advertisement you can edit and review.",
    "Give each frame one job",
    [
      "Select one hero product and write down the exact feature that a shopper can verify in the image.",
      "Place the headline and action in the editor so they remain editable. Pull price, currency and offer dates from the current product listing.",
      "Preview the final frame on a phone. Check type contrast, logo clearance and the destination linked from the advertisement.",
    ],
    "A cropped close-up can show the brushed texture of a cardigan. Pair it with a short care or material fact from the label and link to that exact colorway.",
    "tools/fashion-advertising-brief",
    "off-duty",
  ],
  [
    "fashion-video-generator",
    "AI fashion video ads for clothing brands",
    "Turn an approved product photo and one prompt into a 5–30 second fashion ad with MiniMax H3 Max. Choose a runway, editorial or spoken preset for a directed 15-second film.",
    "Direct a model from one approved photo",
    [
      "Start with an on-model photo that clearly shows your garment. For a runway walk, keep the model’s feet and full silhouette in frame. For a spoken introduction, use a clear view of the face.",
      "For a custom ad, select MiniMax, describe the movement and final shot, then choose the duration in seconds. Review the quote before generating. For a spoken introduction, choose the presenter preset and edit the line.",
      "Watch the film before approving it. Check the print and hem during movement and listen to the spoken line. Download the approved MP4 with the rest of the campaign.",
    ],
    "For a long wool coat, start with a full-length runway walk, move closer as the coat swings, and finish on a held pose. A knitwear launch can use a quieter editorial sequence to show the sleeve and texture.",
    "tools/campaign-budget-calculator",
    "after-dark",
  ],
  [
    "competitor-ad-research",
    "Fashion competitor ad research with AdRadar",
    "Use public advertisement references to study creative formats, offers and messaging, and turn observations into an original fashion brief.",
    "Read an advertisement as evidence",
    [
      "Record the advertiser, source platform, retrieval date and source link. Keep unknown fields empty when the provider omits them.",
      "Compare like with like. Separate launch announcements from evergreen product explanations before looking for recurring hooks.",
      "Extract a testable idea and rewrite it around your own garment. Use your own assets and retain the research reference in your brief.",
    ],
    "Three observed ads might all open on a fabric close-up. That observation suggests a texture-led test. It provides no sales, reach or profitability estimate.",
    "fashion-campaign-generator",
    "off-duty",
  ],
  [
    "instagram-ad-generator",
    "Instagram fashion ad creative guide",
    "Design product-first feed and vertical creative for Instagram, with crop-aware styling, legible text and a clear product destination.",
    "Build two purposeful crops",
    [
      "Start the portrait feed variation with a visible silhouette. Check the product still reads when the creative appears between other posts.",
      "Build a vertical variation independently. Keep the logo, hem and headline away from the extreme top and bottom edges.",
      "Review the current placement preview in the publishing account. Match the landing-page variant and offer to the advertisement.",
    ],
    "A boutique launching a satin dress can use a full silhouette for the feed and a seam-detail reveal for the vertical version. Both can use the same approved product photograph.",
    "tools/ad-aspect-ratio-guide",
    "holiday-party",
  ],
  [
    "facebook-ad-generator",
    "Facebook clothing advertisement maker guide",
    "Structure a Facebook fashion advertisement around one product promise, a verifiable detail and a matching landing page.",
    "Choose the sequence before the headline",
    [
      "Lead with a single recognizable garment. Select a background that separates its outline from the feed.",
      "For a carousel, give adjacent cards distinct information such as profile, lining and fastening. Keep the ordering understandable without narration.",
      "Check each claim against inventory and product copy. Review mobile legibility and the final destination before publishing.",
    ],
    "For a lined winter jacket, open on the jacket closed, then reveal the pocket and lining. A discount headline belongs only on a version with a currently valid offer.",
    "tools/fashion-campaign-checklist",
    "winter-edit",
  ],
  [
    "tiktok-ad-generator",
    "TikTok fashion ad planning guide",
    "Storyboard vertical fashion creative with a visible opening detail, one movement and an end frame that identifies the product.",
    "Storyboard a short product demonstration",
    [
      "Choose a product detail that can be understood in the opening image, such as a reversible cuff or adjustable strap.",
      "Write one action for the middle shot. Confirm that the garment really performs the action before asking for motion.",
      "Use your own footage or a reviewed generated clip. Preview overlay positions and verify music and creator permissions before upload.",
    ],
    "A reversible jacket can open on the contrasting lining and cut to a real demonstration of the reverse side. Preserve the original front and back labels throughout.",
    "fashion-video-generator",
    "off-duty",
  ],
  [
    "fashion-campaign-generator",
    "Campaign Builder for clothing brands",
    "Turn a garment photo into an editable image ad, carousel or fashion video. Keep the approved photography, artwork, MP4 and copy in one downloadable campaign.",
    "How do I turn one product photo into a fashion campaign?",
    [
      "Upload a photo of the garment and start a campaign with its product name, offer and audience. Apply your saved brand kit or begin with the studio defaults.",
      "Create an on-model photograph. Compare the result with the original, including the fabric, seams, fastenings and any lettering. Approve the image you want to use.",
      "Use that approved photo for an image ad, a carousel or a fashion video up to 30 seconds. Choose the headline and crop in the ad editor, or direct the model in Video ads.",
      "Review the finished assets and download the campaign package. Upload the files to your chosen ads manager to set targeting, budget and launch dates.",
    ],
    "For a jacket launch, use a full-length on-model shot for your feed ad. Crop the lapel for a carousel card, then open Video ads with the same photo to direct a runway walk.",
    "tools/fashion-campaign-checklist",
    "winter-wedding",
  ],
];
const industries: Entry[] = [
  [
    "clothing-boutiques",
    "Product photography for clothing boutiques",
    "Plan a compact boutique shoot that serves a product page, a new-arrivals email and a social post from the same approved references.",
    "Work from the next delivery",
    [
      "List the pieces arriving together and select a hero style. Group garments with similar length and lighting needs.",
      "Capture the front, back and one selling detail for each colorway. Keep a real image of every unique print.",
      "Plan one outfit story for the launch email and one clear product image per listing. Review stock availability before promotion.",
    ],
    "A rail of six evening dresses might need six clean fronts and six fastening details, while a single styled hero image can introduce the entire edit.",
    "tools/photography-cost-calculator",
    "holiday-party",
  ],
  [
    "streetwear-brands",
    "Campaign photography for streetwear drops",
    "Create a streetwear release brief around fit, graphic placement, fabric weight and the details collectors expect to inspect.",
    "Protect the print and proportions",
    [
      "Record the drop date, actual size range and stock details. Photograph chest prints and back graphics straight on.",
      "Use a pose that preserves the intended oversized or cropped cut. Compare the sleeve break and hem with the reference.",
      "Prepare a graphic detail card and a full fit frame as separate exports. Confirm that any quantity or availability claim matches the release.",
    ],
    "An embroidered zip hoodie needs a close crop of the stitching and a wider frame showing its boxy shape. A regenerated emblem that alters a letter needs rejection.",
    "ai-clothing-models",
    "off-duty",
  ],
  [
    "activewear-brands",
    "Activewear photography and campaign guide",
    "Show construction and movement in activewear campaigns while keeping performance claims tied to verified product information.",
    "Document construction before motion",
    [
      "Capture the waistband, panel seams and fabric texture in neutral light. Record exactly which colorway the reference represents.",
      "Choose a movement you have photographed or tested. Review compression, strap stability and seam geometry in every proposed frame.",
      "Keep claims about stretch, opacity or moisture management tied to evidence from the product team.",
    ],
    "A running tight with a side pocket can be shown with its real pocket opening in close-up. Ask the product team before adding a claim about the phone sizes it fits.",
    "fashion-video-generator",
    "fitting-after",
  ],
  [
    "fashion-retailers",
    "Multi-brand fashion retail campaign planning",
    "Organize retailer campaign creative across suppliers, variant availability, merchandising priorities and channel-specific approvals.",
    "Build a rights-aware retail edit",
    [
      "Check each supplier’s permissions for derivative creative alongside the SKU and availability record.",
      "Choose a shared merchandising story, then assign individual product and detail frames to each brand. Retain the supplier’s required branding.",
      "Review stock by color and size before publishing a multi-product promotion. Link each card to the correct retail variant.",
    ],
    "For a winter layering edit, the coat, knit and scarf might come from three suppliers. Each asset needs its own usage approval even if the outfit is photographed together.",
    "fashion-campaign-generator",
    "winter-edit",
  ],
  [
    "clothing-manufacturers",
    "Apparel sample photography for manufacturers",
    "Prepare wholesale sample imagery and campaign references that distinguish approved production details from design concepts.",
    "Record the sample revision",
    [
      "Label each image set with its style code, sample round and color reference. Keep the technical pack alongside the image.",
      "Use front and back photographs to document pattern alignment, pocket positions and fastening options for buyer review.",
      "Separate an editorial concept image from the approved manufacturing sample. Let the production reference govern construction decisions.",
    ],
    "A second-round shirt sample may move its pocket by a centimeter. Preserve the revision record so the catalog team can identify which photo shows the approved placement.",
    "ai-fashion-photography",
    "fitting-before",
  ],
  [
    "jewelry-brands",
    "Jewelry campaign layouts from approved product photos",
    "Create jewelry advertising layouts from real product photography while preserving stone count, setting geometry, scale and finish.",
    "Keep the original piece in frame",
    [
      "Begin with an approved macro photograph of the piece and a second image that establishes scale.",
      "Use the creative editor to adjust type, framing and background space around the original product asset.",
      "Verify metal color, hallmark visibility, stone count and copy against the actual listing before export.",
    ],
    "For a five-stone ring, keep the approved macro image untouched and position the offer beside it. Jewelry-specific virtual fitting and size simulation are outside this workflow.",
    "fashion-ad-generator",
    "after-dark",
  ],
  [
    "fashion-ecommerce",
    "Fashion e-commerce and Shopify clothing photography",
    "Plan product-detail imagery and reusable launch creative across a fashion e-commerce catalog, including Shopify-hosted stores.",
    "Make variant selection unambiguous",
    [
      "Map each color and style code to an approved source image and its exact product URL. Export the catalog to CSV when importing a set.",
      "Choose a consistent product crop across the collection, then add texture, model and detail images where each contributes new information.",
      "Review the exported asset on the storefront at collection and product-detail sizes. Publish approved files through your store’s normal workflow.",
    ],
    "A navy and a black trouser may look almost identical as thumbnails. Preserve separate references and display the color names in the storefront’s variant selector.",
    "ai-fashion-photography",
    "winter-edit",
  ],
];
const toolEntries: [BrandTool, Entry][] = [
  [
    "cleanup",
    [
      "product-photo-cleanup",
      "Free product photo background remover for clothing",
      "Remove a plain backdrop from a garment photo in your browser. Preview transparent edges, adjust the color tolerance and download a PNG at the original size or 2×.",
      "Prepare a clean garment cutout",
      [
        "Start with a flat lay or ghost-mannequin photo against a plain wall or sweep. Leave some empty backdrop along the outer edges so the tool can sample its color.",
        "Compare the original with the checkerboard preview. Reduce tolerance if a pale sleeve disappears, or raise it to clear a shadow that connects to the outer backdrop.",
        "Download the transparent PNG and place it on a contrasting canvas. Check the collar, cuffs and hem at full size before using it in an ad.",
      ],
      "A dark jacket photographed against a warm-gray sweep is a good starting point. The tool clears matching pixels connected to the border. An enclosed patch between a sleeve and the body remains intact for review.",
      "tools/ad-aspect-ratio-guide",
      "/studio-scroll/jacket-ghost.webp",
    ],
  ],
  [
    "brief",
    [
      "fashion-advertising-brief",
      "Free fashion advertising brief generator",
      "Turn a product, audience, evidence and campaign objective into a short creative brief you can copy and edit.",
      "Write the brief before choosing the shot",
      [
        "Name a single product and a defined audience.",
        "Use an observable product detail as evidence for the creative direction.",
        "Pick one destination and action for the customer.",
      ],
      "A brief for a linen shirt can focus on the visible weave for shoppers building a travel capsule. The team can then compare each proposed frame with that brief.",
      "fashion-campaign-generator",
      "off-duty",
    ],
  ],
  [
    "aspect",
    [
      "ad-aspect-ratio-guide",
      "Free fashion ad resizer and aspect ratio guide",
      "Resize a product photo for feed ads, stories or landscape placements. Preview the crop and download a full-size PNG or JPEG in your browser.",
      "Choose a starting canvas",
      [
        "Pick a layout and read its dimensions and aspect ratio.",
        "Frame a garment with room for the headline and action.",
        "Use the current placement preview in the publishing account to check cropping and interface overlays.",
      ],
      "A 1080 by 1350 portrait design and a 1080 by 1920 vertical design need different product placement even when both start from the same photograph.",
      "tools/product-photo-cleanup",
      "winter-wedding",
    ],
  ],
  [
    "checklist",
    [
      "fashion-campaign-checklist",
      "Free fashion campaign launch checklist",
      "Check product facts, rights, garment fidelity, destination links and final exports before publishing fashion advertising.",
      "Review each deliverable",
      [
        "Check the product and offer against the store.",
        "Review asset permissions and compare the final garment with its source.",
        "Inspect each export at publishing size, including the linked destination.",
      ],
      "For a sale campaign, confirm the discount dates both on the advertisement and on the linked listing before handing off the final files.",
      "fashion-campaign-generator",
      "holiday-party",
    ],
  ],
  [
    "photography",
    [
      "photography-cost-calculator",
      "Fashion photography cost calculator",
      "Estimate shoot costs and cost per approved image from your own studio fee, retouching rate, product count and deliverables.",
      "Compare like-for-like shoot estimates",
      [
        "Enter a fixed shoot quote and the number of products.",
        "Estimate the photos required per product, then add retouching per approved photo.",
        "Compare totals using the same usage rights and deliverables in each supplier quote.",
      ],
      "A quote covering twenty approved product photos differs from a quote covering twenty proofs. Verify the included deliverables before comparing the cost per image.",
      "industries/clothing-boutiques",
      "fitting-before",
    ],
  ],
  [
    "budget",
    [
      "campaign-budget-calculator",
      "Fashion campaign budget calculator",
      "Split a campaign budget into production, contingency and distribution and see how much is available per creative variation.",
      "Set aside production and contingency first",
      [
        "Enter the total budget, planned production spend and contingency percentage.",
        "Choose the number of creative variations sharing the distribution budget.",
        "Use the result as a planning allowance and revisit the split after a real quote or media forecast.",
      ],
      "A launch with four variations can split the remaining media allowance evenly for planning. Actual delivery will depend on the channel and campaign settings.",
      "tools/fashion-advertising-brief",
      "after-dark",
    ],
  ],
];
function resource(
  category: BrandResource["category"],
  prefix: string,
  entry: Entry,
  tool?: BrandTool,
): BrandResource {
  const [slug, title, description, task, steps, example, related, image] =
    entry;
  return {
    path: "/brands/" + prefix + slug,
    category,
    title,
    description,
    task,
    steps,
    example,
    related: "/brands/" + related,
    image: image.startsWith("/") ? image : "/editorial/" + image + ".webp",
    tool,
  };
}
export const brandResourcePages = [
  ...workflows.map((e) => resource("Workflow", "", e)),
  ...industries.map((e) => resource("Industry guide", "industries/", e)),
  ...toolEntries.map(([tool, e]) => resource("Free tool", "tools/", e, tool)),
];
const core = [
  {
    path: "/adradar",
    title: "AdRadar fashion ad research",
    description:
      `Search fashion advertisements by brand, keyword and market. View ad images, play campaign videos and keep creative notes inside ${brand}.`,
    image: "/editorial/off-duty.webp",
  },
  {
    path: "/brands",
    title: "Fashion ad research and campaign production",
    description:
      "Research fashion ads with AdRadar, approve your product photography and make branded image ads, carousels and videos in one campaign workspace.",
    image: "/editorial/winter-edit.webp",
  },
  {
    path: "/brands/pricing",
    title: "Business pricing for the fashion campaign studio",
    description:
      "Check current business offers, subscription pricing and which photography, video and campaign export tools are included for clothing brands.",
    image: "/editorial/off-duty.webp",
  },
];
export const brandPublicPages = [...core, ...brandResourcePages];
export const brandPublicPaths = brandPublicPages.map((p) => p.path);
export const brandResource = (path: string) =>
  brandResourcePages.find((r) => r.path === path);
export function brandMetadata(path: string): Metadata {
  const page = brandPublicPages.find((p) => p.path === path);
  if (!page) return { robots: { index: false, follow: false } };
  const title = `${page.title} | ${businessBrand}`,
    { origin, indexable } = searchSite;
  const url = origin ? origin + path : undefined,
    images = origin ? [{ url: origin + page.image, alt: page.title }] : [];
  return {
    title: { absolute: title },
    description: page.description,
    other: { "wearit-public-page": path },
    robots: { index: indexable, follow: indexable },
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      type: "website",
      siteName: brand,
      title,
      description: page.description,
      url,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: page.description,
      images,
    },
  };
}
