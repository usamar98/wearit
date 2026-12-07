import type { EditorialCopy } from "./types";

export const articles = [
  {
    path: "/guides/find-clothes-from-a-picture",
    kind: "article",
    title: "How to Find Clothes From a Picture When You Don’t Know the Brand",
    h1: "How to identify a garment from a picture",
    description:
      "A practical way to crop a photo, describe the garment and verify a possible match using details you can see on the original and retailer images.",
    intro:
      "Work from the outline to the details. Find the boundaries of one garment, search that crop, then check the result against two details a similar garment could easily get wrong.",
    intent: "Learn a repeatable process for identifying clothes from a photo.",
    image: "winter-edit",
    sections: [
      {
        title: "Make an evidence list before cropping",
        text: "In the city coat illustration, “brown coat” describes dozens of possible pieces. A double-breasted front, broad pointed lapels and a long hem narrow the field. Write down what you can actually see. Leave brand, fabric composition and model name blank until a label or seller supplies them.",
      },
      {
        title: "Run a whole-garment crop first",
        text: "Include the shoulders, hem and both front edges. Exclude the handbag so its burgundy color does not dominate the search. If the photo is taken in warm evening light, include neutral color terms in a text follow-up, such as “tan” as well as “camel.”",
      },
      {
        title: "Use the second crop to answer one question",
        text: "If several coats look alike, crop the closure or pocket shape and compare the resulting thumbnails. A belt, number of buttons or seam down the back can rule out an otherwise close candidate. Avoid spending another search on a nearly identical crop.",
      },
      {
        title: "Verify the listing on its own page",
        text: "Compare front and back views, color name, style code and any visible branding. Check who sells the piece and which size is available. If the construction agrees but the maker differs, save it as a similar alternative. That distinction is useful when you return to the shortlist.",
      },
      {
        title: "When the source image is too small",
        text: "A blurred screenshot rarely contains enough detail for a precise identity. Look for a better frame from a source you are allowed to use or run a descriptive text search. A close alternative can still solve the shopping problem even if the original remains unknown.",
      },
    ],
    faqs: [
      {
        q: "Does WearBrief need access to my social account?",
        a: "You choose the image file to use. A public post can still include private details, so crop usernames, messages and bystanders before consenting to the search.",
      },
      {
        q: "What should I compare on two similar dresses?",
        a: "Look at the neckline construction, sleeve seam, closure and hem length. Verify those against a retailer photograph taken from a similar angle.",
      },
    ],
    related: [
      "/find-clothes-from-picture",
      "/find-outfits-from-screenshot",
      "/guides/find-affordable-designer-alternatives",
    ],
    action: {
      label: "Search a clothing photo",
      href: "/find-clothes-from-picture",
    },
    filters: ["Image area", "Merchant"],
  },
  {
    path: "/guides/virtual-try-on-before-buying",
    kind: "article",
    title: "How to Virtually Try On Clothes Before Buying",
    h1: "A first fitting, from photo to product page",
    description:
      "Prepare a portrait and garment photo, compare the preview with your original image, and use retailer measurements to decide what to order.",
    intro:
      "Use a virtual fitting when you are deciding between two looks. Pick a question the picture can answer, such as whether a burgundy neckline works with your jeans, and keep the retailer’s size chart nearby.",
    intent: "Learn the steps for a private virtual garment fitting.",
    image: "fitting-before",
    sections: [
      {
        title: "Set up a photograph you can reuse",
        text: "Stand in even light, face the camera and leave a little space between your arms and torso. For a shirt, show your waist and shoulders. For a dress, step back far enough to include the intended hem. Use a photograph you have permission to process.",
      },
      {
        title: "Choose the right garment reference",
        text: "A clear front view works better for checking a neckline than a cropped side view. Note the product’s color name, fabric and visible fastening first. Loose scarves, crossed arms and a bag worn across the front can hide features you want to inspect.",
      },
      {
        title: "Read the two images side by side",
        text: "In WearBrief’s public illustration, move the divider from the white tee to the burgundy cardigan. Follow the neckline and button line with your eyes, then check the waist. The illustration is a public example. Your own generation begins after you select both images, give consent and spend one available try-on credit.",
      },
      {
        title: "Take the decision back to the retailer",
        text: "If you like the visual result, check garment measurements in the chosen size, fabric stretch, lining and return terms. For jeans or trousers, compare the listed rise and inseam with a pair that already fits. For a shirt, check the shoulder and sleeve length.",
      },
    ],
    faqs: [
      {
        q: "Can I fit several pieces at once?",
        a: "WearBrief’s fitting workflow is designed for one supported garment at a time. Use the outfit builder to plan several pieces and select a garment for a closer look.",
      },
      {
        q: "Where is the result stored?",
        a: "A completed fitting is stored in the account’s private library. A shared page requires a separate choice to include a result. You can revoke a share link from Saved Looks.",
      },
    ],
    related: [
      "/virtual-try-on",
      "/guides/how-accurate-are-virtual-fitting-rooms",
      "/ai-fashion-stylist",
    ],
    action: {
      label: "Prepare a virtual fitting",
      href: "/virtual-try-on",
    },
    filters: ["Garment category"],
  },
  {
    path: "/guides/recreate-a-luxury-outfit-on-a-budget",
    kind: "article",
    title: "How to Recreate a Luxury Outfit on a Budget",
    h1: "Recreate the design of a look within a total budget",
    description:
      "Break an inspiration outfit into shape, palette and texture. Decide which pieces to reuse, set a ceiling for the anchor and compare affordable combinations.",
    intro:
      "Look at the outfit from across the room. The long coat, dark column underneath and small burgundy bag are what you notice first. Those relationships can survive a change of brand or fabric.",
    intent: "Recreate a complete inspiration outfit with affordable pieces.",
    image: "winter-edit",
    sections: [
      {
        title: "Sketch the proportions in words",
        text: "For the city coat, write “long structured outer layer, slim dark knit, small contrasting bag.” That description leaves room for a coat you can afford while keeping the proportions that attracted you. If the coat is the main feature, make it the first search.",
      },
      {
        title: "Compare the reference with your wardrobe",
        text: "Lay out any dark knits, trousers and bags you already own. A plain black bag can take the place of the burgundy one if the coat and knit carry the silhouette. Use a new accent only if the outfit genuinely needs it.",
      },
      {
        title: "Give the defining piece more room",
        text: "On a $150 example budget, set aside $20 for unknown checkout costs, leaving $130. A $90 coat allowance leaves $40 for a knit. Owning a suitable knit changes that decision completely. You could keep the remaining $40 or put some toward a coat with the length and lining you want.",
      },
      {
        title: "Use a substitution test",
        text: "Replace one detail at a time. A tan trench gives a similar outline with less visual weight. A short camel jacket changes the proportions even when the shade is close. Decide which substitution still feels like the reference before buying the second piece.",
      },
      {
        title: "Verify the final combination",
        text: "A board should show actual linked offers in one currency. Open the garments at the retailers to check size, delivery and material. Keep a note of the original reference price only if you have a reliable source for it.",
      },
    ],
    faqs: [
      {
        q: "Can the builder find exact copies of a whole outfit?",
        a: "It looks for available candidates for the component garments. Some pieces may have visually similar alternatives, and a complete board depends on priced offers within the budget.",
      },
      {
        q: "Which detail should I keep when money is tight?",
        a: "Pick the feature you would recognize in a silhouette or a small thumbnail. For some outfits that is an oversized coat, for others it is an unusual color pairing.",
      },
    ],
    related: [
      "/designer-alternatives",
      "/ai-outfit-generator",
      "/outfit-budget-calculator",
    ],
    action: {
      label: "Build an outfit from inspiration",
      href: "/ai-outfit-generator",
    },
    filters: ["Total budget", "Garment category", "Color", "Style"],
  },
  {
    path: "/guides/compare-clothing-prices-online",
    kind: "article",
    title: "How to Compare Clothing Prices Across Online Stores",
    h1: "Compare the same garment across stores",
    description:
      "Use a variant and delivered-cost worksheet to compare the same item across shops, handle unknown shipping, and decide when a lower price is worth it.",
    intro:
      "Write one line per offer with the style code, color, size, condition, price, shipping and check time. A blank in that line is a reason to open the listing before you choose.",
    intent:
      "Learn how to identify comparable offers and calculate a delivered subtotal.",
    image: "off-duty",
    sections: [
      {
        title: "Start with the variant",
        text: "A retailer may show a low headline price for a different color or size. Select your variant first. A style number plus the same color is stronger evidence of an exact match than two product titles using the word “classic.” For secondhand items, add the seller’s condition notes.",
      },
      {
        title: "Work through a shipping threshold",
        text: "Suppose a $64 jacket has $8 shipping and a second store offers the same jacket at $70 with confirmed free shipping. The comparable pre-tax subtotals are $72 and $70. Adding an unwanted $12 accessory to unlock free shipping at the first shop pushes your spend to $76.",
      },
      {
        title: "Record uncertainty explicitly",
        text: "If a store only supplies shipping after entering a postcode, leave shipping unknown. Keep that item’s listed price separate from delivered totals. Taxes, import charges, member-only discounts and return fees may also affect the actual cost of keeping or returning the garment.",
      },
      {
        title: "Check the page again before paying",
        text: "Use the displayed check time as context when comparing a saved result with a fresh one. Confirm size, price and delivery after clicking through. A small difference in price may justify a closer look at the returns window, especially for a first purchase from that retailer.",
      },
    ],
    faqs: [
      {
        q: "Should I compare across currencies?",
        a: "Use one currency per comparison. In WearBrief the shopping market selects a local currency. Verify any conversion fee and international shipping directly before comparing overseas offers.",
      },
      {
        q: "Is a low search result a price guarantee?",
        a: "The listed amount is what the provider reported at its check time. The retailer sets the final price and confirms the variant at checkout.",
      },
    ],
    related: [
      "/clothing-price-comparison",
      "/outfit-budget-calculator",
      "/guides/find-affordable-designer-alternatives",
    ],
    action: {
      label: "Compare two clothing offers",
      href: "/clothing-price-comparison",
    },
    filters: ["Currency", "Condition", "Shipping"],
  },
  {
    path: "/guides/christmas-party-outfits-by-budget",
    kind: "article",
    title: "Christmas Party Outfit Ideas at Three Budgets",
    h1: "One Christmas party, three shopping budgets",
    description:
      "Plan a Christmas party outfit at $50, $100 or $150. Reuse what you own, choose one festive fabric and leave room for delivery and tax.",
    intro:
      "Imagine an evening invitation, a dark pair of trousers and comfortable shoes already in your wardrobe. The best use of new money changes dramatically between a $50 cap and a $150 cap.",
    intent:
      "Choose a Christmas party shopping plan for a specific spending level.",
    image: "holiday-party",
    sections: [
      {
        title: "At $50, change what people see at the table",
        text: "Allow up to $35 for a velvet top or a rich-colored knit. Keep the remaining $15 for checkout costs, or leave it unspent if delivery is included. Try pairing it with the trousers and shoes you already own before adding any jewelry.",
      },
      {
        title: "At $100, build around one silhouette",
        text: "One example allocates $65 to a dress or an interesting jacket, $20 to a compact evening accessory and $15 to a buffer. A jacket may be the more useful purchase if you have several plain shirts. A dress creates a simple outfit when the shoes and coat are already settled.",
      },
      {
        title: "At $150, consider a second wearable piece",
        text: "Try ceilings of $75 for an anchor, $40 for a second layer, $20 for an accessory and $15 for unknown costs. If your venue is warm, moving the layer allowance into a garment with better lining or an easier closure may make more sense.",
      },
      {
        title: "Choose a look that fits the invitation",
        text: "For a house party, consider how the outfit works without outdoor shoes. For an office party, try a festive layer over a work outfit. At a cocktail venue, check the full silhouette with your coat and bag. These budgets are allocation examples. Search real listings and make the arithmetic again using the prices you find.",
      },
    ],
    faqs: [
      {
        q: "Can I plan a party outfit under $100 if I also need shoes?",
        a: "Include shoes from the beginning and reserve money for delivery. A lower-cost top paired with trousers you own can release more of the budget for a shoe you will wear again.",
      },
      {
        q: "What if I prefer a suit?",
        a: "Keep the suit as the base. A textured shirt, knit or pocket square changes its holiday mood and can be the only new item on the list.",
      },
    ],
    related: [
      "/occasions/christmas-party-outfits",
      "/occasions/christmas-dinner-outfits",
      "/outfits/under-100",
    ],
    action: {
      label: "Find my Christmas party look",
      href: "/occasions/christmas-party-outfits",
    },
    filters: ["Budget", "Venue", "Owned items"],
  },
  {
    path: "/guides/new-years-eve-outfits-under-150",
    kind: "article",
    title: "New Year’s Eve Outfit Ideas Under $150",
    h1: "Three ways to budget $150 for New Year’s Eve",
    description:
      "Compare three $150 New Year’s Eve plans for dinner, a dance floor or an outdoor countdown. See which garment deserves the largest share of the budget.",
    intro:
      "Pick the place where you will spend the most time. A restaurant outfit can revolve around the neckline, a dance outfit around the shoes, and an outdoor countdown around the coat.",
    intent:
      "Allocate a $150 cap to a New Year’s Eve outfit for a particular venue.",
    image: "after-dark",
    sections: [
      {
        title: "Dinner with a statement top",
        text: "Start with trousers and shoes you already wear. An example ceiling of $70 for a metallic top and $35 for a compact bag leaves $45. You could reserve $20 for checkout costs and keep $25 unspent. Compare the fabric in daylight photos and check whether a lining is included.",
      },
      {
        title: "Dancing with comfortable shoes",
        text: "If the shoes are the missing piece, try $60 for shoes, $55 for a dress or top and $15 for an accessory, leaving $20 for tax or delivery. Check whether the shoe stays on your heel and whether the bag strap catches the garment. Use a shoe you already trust if you have little time to break in a new pair.",
      },
      {
        title: "An outdoor countdown",
        text: "Put $85 toward the outer layer and $35 toward an accent that shows while the coat is buttoned. Keep $30 for remaining costs or an extra warm layer. If you already own an appropriate coat, a scarf or metallic sweater may be the only purchase worth making.",
      },
      {
        title: "Put live prices back into the plan",
        text: "These are spending examples. Swap the illustrative ceilings for real retailer amounts, use the correct local currency and check delivery estimates for the evening. The $150 cap should include all orders going to your address.",
      },
    ],
    faqs: [
      {
        q: "Can I use the plan with a lower budget?",
        a: "Reduce the number of purchases first. Reusing the shoes or bag usually gives a more realistic $100 plan than cutting every allowance by an equal amount.",
      },
      {
        q: "Which pieces can I virtually try on?",
        a: "Use a supported garment such as a dress, top or trousers for a single-garment preview. Confirm shoes, accessories and size at the retailer.",
      },
    ],
    related: [
      "/occasions/new-years-eve-outfits",
      "/outfits/under-150",
      "/outfit-budget-calculator",
    ],
    action: {
      label: "Plan my New Year’s Eve outfit",
      href: "/occasions/new-years-eve-outfits",
    },
    filters: ["Venue", "Budget", "Date"],
  },
  {
    path: "/guides/find-affordable-designer-alternatives",
    kind: "article",
    title: "How to Find an Affordable Alternative to a Designer Garment",
    h1: "A three-detail test for designer alternatives",
    description:
      "Compare silhouette, surface and construction when shopping for a lower-priced alternative to one designer garment. Learn how to verify what you have found.",
    intro:
      "A good alternative should give you the feature you admired in the original. Decide which three details matter before the search results tempt you with a similar color.",
    intent:
      "Evaluate affordable alternatives to a single designer clothing item.",
    image: "winter-edit",
    sections: [
      {
        title: "Compare the silhouette",
        text: "Think about where the hem and shoulder sit. A cropped boxy jacket and a hip-length fitted blazer are different garments even if both are black and double-breasted. Search the shape and the length together, then check the listed measurements.",
      },
      {
        title: "Inspect the surface",
        text: "Look for a finish you can describe, such as ribbed, brushed, satin or pebbled. The words in a title can describe appearance alone. For example, “silky” can refer to a finish, so read the fiber composition if actual silk matters to you.",
      },
      {
        title: "Check the construction",
        text: "Inspect the closure, pocket placement and lining. A decorative flap can resemble a usable pocket. If that pocket is essential, check retailer details or ask the seller directly before buying.",
      },
      {
        title: "Label the shortlist accurately",
        text: "Mark two genuinely different designs as similar alternatives. If a seller claims to offer the exact designer piece, check its identifiers, provenance and seller terms. When authenticity cannot be confirmed, leave it unverified. A useful alternative can stand on its own design and brand.",
      },
      {
        title: "Compare the cost of ownership",
        text: "Check care instructions and return postage alongside price. A lower-priced garment requiring specialist cleaning may be less convenient for a piece you plan to wear every week.",
      },
    ],
    faqs: [
      {
        q: "Can I search by a designer’s name?",
        a: "A brand or style number can help locate an exact product. For an alternative, descriptive garment terms usually give a wider set of independent designs to compare.",
      },
      {
        q: "How do I calculate a saving?",
        a: "Compare documented prices for the same variant and terms when claiming a same-product saving. For different garments, list each price and the differences in materials or construction.",
      },
    ],
    related: [
      "/designer-alternatives",
      "/guides/recreate-a-luxury-outfit-on-a-budget",
      "/guides/compare-clothing-prices-online",
    ],
    action: {
      label: "Describe my reference garment",
      href: "/designer-alternatives",
    },
    filters: ["Fabric", "Silhouette", "Budget"],
  },
  {
    path: "/guides/build-a-complete-outfit-on-a-budget",
    kind: "article",
    title: "How to Build a Complete Outfit Without Overspending",
    h1: "Make a complete outfit budget that survives checkout",
    description:
      "Work out which pieces are missing, reserve for delivery, assign spending ceilings and repair an over-budget basket one item at a time.",
    intro:
      "Write down the outfits you can already make with the clothes in your wardrobe. The shopping list begins where those combinations stop working.",
    intent: "Plan multiple purchases while controlling the final total.",
    image: "off-duty",
    sections: [
      {
        title: "Count purchases, including the awkward extras",
        text: "For a dinner outfit, you may already have trousers, a bag and a coat. If the top you are considering needs a new base layer, include that cost. Doing this before shopping keeps a single purchase from quietly turning into two.",
      },
      {
        title: "Take the buffer off the top",
        text: "For a $120 limit, reserving $15 leaves $105 for goods. If two missing pieces are a shirt and shoes, assigning $40 to the shirt leaves $65 for shoes. Keep the figures in one currency and round only after totaling the actual amounts.",
      },
      {
        title: "Repair an expensive basket",
        text: "In a worked example, an actual basket of $44 for a shirt and $68 for shoes uses $112 before shipping. If delivery is $12, the basket reaches $124, four dollars over the limit. Find at least $4 in a lower-price variant, cheaper delivery or one item you can reuse. A coupon helps only when it applies to that exact basket.",
      },
      {
        title: "Choose between two feasible boards",
        text: "Once both fit the limit, compare how often you expect to wear each garment and whether returns are straightforward. WearBrief can offer several complete boards when priced, linked candidates are available. Replacing one piece lets you check a new total without starting the whole search again.",
      },
    ],
    faqs: [
      {
        q: "Do I need to spend the full allowance?",
        a: "No. A ceiling limits the purchase. Leaving money unallocated can cover unexpected costs or reduce the final spend.",
      },
      {
        q: "Should I count an item I already own at its original price?",
        a: "For today’s shopping budget, enter zero for it. The historical purchase price does not change how much cash you have left for new items.",
      },
    ],
    related: [
      "/outfit-budget-calculator",
      "/ai-outfit-generator",
      "/outfits/under-100",
    ],
    action: {
      label: "Calculate my spending plan",
      href: "/outfit-budget-calculator",
    },
    filters: ["Owned pieces", "Total budget", "Delivery allowance"],
  },
  {
    path: "/guides/choose-a-winter-wedding-guest-outfit",
    kind: "article",
    title: "How to Choose a Winter Wedding Guest Outfit",
    h1: "Choose a winter wedding outfit that works all day",
    description:
      "Read the invitation, map the venue and plan the outfit in layers. Use practical checks for guest attire, shoes, outerwear and delivery timing.",
    intro:
      "Before opening a shopping app, write down the dress code, the coldest part of the day and the surface you will walk on. Those three facts eliminate more unsuitable outfits than a color filter can.",
    intent:
      "Choose suitable winter wedding guest clothing for a particular invitation.",
    image: "winter-wedding",
    sections: [
      {
        title: "Read the invitation literally",
        text: "A black-tie reception and a daytime civil ceremony call for different starting points. Follow color guidance and cultural requests from the couple. If the invitation gives only a venue, ask the organizer about the expected formality before ordering an expensive piece.",
      },
      {
        title: "Plan the temperature change",
        text: "Imagine ten minutes outside for photographs followed by two hours seated indoors. A long-sleeved satin dress with a warm coat can work across that change. For tailoring, try a fine-gauge layer beneath a jacket and check that both fit under the coat without pulling at the armhole.",
      },
      {
        title: "Choose the shoe for the hardest surface",
        text: "Gravel, wet paving and stairs can all affect the choice. Ask whether the venue has an outdoor walk or a long standing reception. Check the dress or trouser hem with the actual heel height you will wear, including any change of shoes.",
      },
      {
        title: "Work backwards from the day",
        text: "Build in time for shipping, a try-on, an exchange or a simple alteration. Read the estimated delivery for the actual postal address, and check whether an item is final sale. Buy the main garment early enough that the final shoe and outerwear decisions can use its real color and length.",
      },
    ],
    faqs: [
      {
        q: "Can trousers be appropriate for a winter wedding?",
        a: "A tailored suit or coordinated formal separates can work when they suit the invitation. Check with the hosts if the dress code or cultural expectations are unclear.",
      },
      {
        q: "Can a virtual fitting settle the decision?",
        a: "It can help you compare color and visible shape. Confirm garment measurements, ease, fabric warmth and comfort with the retailer and a physical try-on.",
      },
    ],
    related: [
      "/occasions/winter-wedding-guest-outfits",
      "/ai-fashion-stylist",
      "/virtual-try-on",
    ],
    action: {
      label: "Plan a wedding guest look",
      href: "/occasions/winter-wedding-guest-outfits",
    },
    filters: ["Dress code", "Venue", "Event date"],
  },
  {
    path: "/guides/how-accurate-are-virtual-fitting-rooms",
    kind: "article",
    title: "How Accurate Are AI Virtual Fitting Rooms?",
    h1: "What can a virtual fitting room tell you?",
    description:
      "Understand which style questions a virtual clothing preview can answer and which decisions still need garment measurements, fabric details or a physical try-on.",
    intro:
      "A virtual fitting is useful for visual questions. You can inspect how a neckline frames the face or how a color sits beside the rest of an outfit. The picture does not measure pressure at a waistband or ease through a shoulder.",
    intent:
      "Understand virtual try-on limitations and make a more informed buying decision.",
    image: "fitting-after",
    sections: [
      {
        title: "A useful visual test",
        text: "Look at the public white-tee and burgundy-cardigan illustration. Cover the lower half of the image and compare the neckline and color near the face. Then compare where the hem hits the jeans. These are concrete styling questions a shopper can consider before ordering a garment.",
      },
      {
        title: "Where an image can mislead",
        text: "Hands, hair, a scarf or a bag can conceal fabric boundaries. Fine stripes, small lettering, lace and glossy surfaces can change in a generated preview. If the detail you care about looks different from the product close-up, use the retailer photograph as the reference for that detail.",
      },
      {
        title: "Why the picture cannot pick a size",
        text: "A still image cannot reveal exact body and garment dimensions, stretch recovery or how a seam feels when you sit. Check the retailer’s measurements for the selected size and compare them with a garment you own. Body measurements and garment measurements refer to different things, so look at the chart label.",
      },
      {
        title: "A practical buying decision",
        text: "Use the preview to shortlist colors or shapes, then read the material, size chart and returns policy. WearBrief does not publish an accuracy percentage for fit. A quantitative claim would need a defined test, a disclosed garment sample and a meaningful comparison with real outcomes.",
      },
    ],
    faqs: [
      {
        q: "Can I tell if a dress will be comfortable?",
        a: "The image can show a simulated silhouette, but comfort depends on the garment, your measurements and movement. Check stretch, lining and seating comfort during a physical fitting.",
      },
      {
        q: "Are public fitting examples customer photos?",
        a: "The public comparison uses WearBrief’s AI-created editorial illustrations. Personal photos and real fitting results remain private unless the account owner explicitly shares selected content.",
      },
    ],
    related: [
      "/virtual-try-on",
      "/guides/virtual-try-on-before-buying",
      "/methodology",
    ],
    action: {
      label: "Explore the fitting example",
      href: "/virtual-try-on",
    },
    filters: ["Garment category", "Image quality"],
  },
] satisfies EditorialCopy[];
