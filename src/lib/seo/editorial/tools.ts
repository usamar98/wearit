import type { EditorialCopy } from "./types";

export const tools = [
  {
    path: "/virtual-try-on",
    kind: "tool",
    title: "Virtual Clothes Try-On With Your Photo",
    h1: "Try a garment on your photo",
    description:
      "Explore a before-and-after example, choose your portrait and a garment, and preview its appearance with a private, single-garment AI fitting.",
    intro:
      "Will a cardigan change the line of your outfit? Compare the public illustration, then choose a photo of yourself and one garment to prepare your own fitting.",
    intent: "See a chosen garment on a personal photograph before buying.",
    image: "fitting-after",
    sections: [
      {
        title: "Prepare a useful pair of photos",
        text: "For a top, include both shoulders and the waistband of your trousers. For a dress, frame the full length you want to compare. A front view of the garment in even light gives the fitting room more of its original shape and color to work with.",
      },
      {
        title: "Read the cardigan example",
        text: "Move the divider across the white tee and burgundy cardigan. Look at where the new neckline sits and how much of the waistband shows. The two public images are AI-created editorial illustrations. Your own fitting uses the portrait and garment you approve.",
      },
      {
        title: "Check fit separately",
        text: "Use the retailer’s measurements for chest, waist, hip and length. A rendered sleeve can look roomy even when the fabric stretches very little. Keep the size chart and returns policy open before you order.",
      },
    ],
    faqs: [
      {
        q: "Can I try on a dress?",
        a: "Choose a dress image and select the dress or one-piece category. A full-length, unobstructed portrait gives you a clearer view of the hem.",
      },
      {
        q: "When does it use a credit?",
        a: "Preparing the photos is free. Generating a private fitting requires an account, permission to process both photos and one try-on credit. Your account shows your remaining credits.",
      },
    ],
    related: [
      "/guides/virtual-try-on-before-buying",
      "/guides/how-accurate-are-virtual-fitting-rooms",
      "/find-clothes-from-picture",
    ],
    action: {
      label: "Open my fitting room",
      href: "/try-on",
    },
    filters: ["Garment category"],
  },
  {
    path: "/find-clothes-from-picture",
    kind: "tool",
    title: "Find Clothes From a Picture With Visual Search",
    h1: "Find clothes from a picture",
    description:
      "Choose a clothing photo, isolate a distinctive garment and use visual search to discover matching or similar pieces from supported retailers.",
    intro:
      "Start with the item you can see most clearly. A close view of a coat’s lapels, pocket shape and button spacing gives you three details to compare when the results arrive.",
    intent:
      "Identify one garment or find visually similar clothes using an image.",
    image: "winter-edit",
    sections: [
      {
        title: "Pick a useful frame",
        text: "Use an image you have permission to process. Trim away faces, address labels and unrelated accessories where practical. Leave the whole outline of the item visible, including the hem and closures.",
      },
      {
        title: "Investigate a likely match",
        text: "In the city coat illustration, the double row of buttons matters more than a generic beige color. Open a result, compare the retailer’s front view and check the listed fabric. Save a candidate once its photos and description agree with the details you need.",
      },
      {
        title: "Refine a difficult search",
        text: "If several results share only a color, include more of the garment’s outline. If no useful retailer listings appear, try a text search such as “camel double-breasted coat with wide lapels.”",
      },
    ],
    faqs: [
      {
        q: "Can I identify the exact brand?",
        a: "Visual similarity alone cannot establish a brand or model. Check a visible label, retailer style number or original product page. Exact-image matching depends on the configured provider.",
      },
      {
        q: "Is my photo sent when I select it?",
        a: "You can prepare the image locally. A new live search requires sign-in, separate permission to submit the image and one search credit. A free account includes three product searches.",
      },
    ],
    related: [
      "/guides/find-clothes-from-a-picture",
      "/find-outfits-from-screenshot",
      "/clothing-price-comparison",
    ],
    action: {
      label: "Search in Discover",
      href: "/discover?mode=image",
    },
    filters: ["Image area", "Shopping country", "Merchant", "Budget"],
  },
  {
    path: "/find-outfits-from-screenshot",
    kind: "tool",
    title: "Find an Outfit From a Screenshot, Piece by Piece",
    h1: "Find an outfit from a screenshot",
    description:
      "Isolate a jacket, top or trousers in a saved outfit screenshot. Search each garment you need and keep your total budget in view.",
    intro:
      "A screenshot can hold half a wardrobe. Isolate the piece that defines the outfit first, then decide which other pieces you already own.",
    intent:
      "Translate an outfit screenshot into individually searchable pieces.",
    image: "off-duty",
    sections: [
      {
        title: "Separate overlapping pieces",
        text: "In the jacket-and-knit illustration, the upper part of the frame contains both garments. For the jacket, keep its shoulder and front edge. For the sweater, use a closer crop around its neckline and ribbing. A product-only reference can resolve details hidden by the jacket.",
      },
      {
        title: "Move from screenshot to outfit",
        text: "Find the anchor piece before spending another search credit. Once the jacket is settled, search for trousers only if your own pair does not give you the shape you want. The budget builder can plan a coordinated set from an authorized inspiration image.",
      },
      {
        title: "Choose which screenshot to submit",
        text: "Screenshots from social apps may include usernames, messages or people in the background. Remove those details and confirm permission before requesting an external search. Each new garment search uses a credit.",
      },
    ],
    faqs: [
      {
        q: "Can I search an Instagram or Pinterest screenshot?",
        a: "Use a screenshot you are authorized to process. Select the garment region you want to search and remove account information or private messages from the frame.",
      },
      {
        q: "What if the item is partly hidden?",
        a: "Look for another angle or switch to a text description of the visible features. A crop of a single sleeve may retrieve the color or fabric while missing the original cut.",
      },
    ],
    related: [
      "/find-clothes-from-picture",
      "/ai-outfit-generator",
      "/guides/recreate-a-luxury-outfit-on-a-budget",
    ],
    action: {
      label: "Plan the whole outfit",
      href: "/builder",
    },
    filters: ["Screenshot region", "Shopping country", "Clothing category"],
  },
  {
    path: "/clothing-price-comparison",
    kind: "tool",
    title: "Compare Clothing Prices and Delivery Costs",
    h1: "Compare clothing prices",
    description:
      "Enter prices and shipping to compare offers, or search for retailer listings. Check the variant, condition and price timestamp before ordering.",
    intro:
      "Two listings can show the same jacket at different prices. Compare the color, size and condition, then add known delivery charges to see which offer costs less.",
    intent: "Compare the total cost of a garment across retailers.",
    image: "winter-edit",
    sections: [
      {
        title: "Work out a delivered subtotal",
        text: "As a worked example, a $48 shirt with $8 shipping totals $56. A $53 shirt with confirmed free shipping comes to $53. With the same variant and condition, the second option costs $3 less before any additional tax. Use your own figures in the comparison.",
      },
      {
        title: "Compare the same item",
        text: "Check a manufacturer style number where available. A wool-blend jacket in navy and a cotton jacket in midnight blue can look similar in a thumbnail. Verify the garment and selected size on each merchant page.",
      },
      {
        title: "Handle missing charges",
        text: "If one store calculates delivery only at checkout, record its product price and check that store before deciding. Regional taxes, shipping thresholds, stock and available sizes can change the result.",
      },
    ],
    faqs: [
      {
        q: "Does WearBrief sell the garments?",
        a: "Clothing purchases take place with the linked retailers. You can manage WearBrief memberships and fitting credits in your personal billing account.",
      },
      {
        q: "Does comparing prices use credits?",
        a: "Entering your own amounts is free. A new live shopping search or a supported additional-seller lookup uses one search credit. Verify each reported price at the retailer.",
      },
    ],
    related: [
      "/guides/compare-clothing-prices-online",
      "/outfit-budget-calculator",
      "/designer-alternatives",
    ],
    action: {
      label: "Find a retailer offer",
      href: "/discover",
    },
    filters: [
      "Shopping country",
      "Currency",
      "Shipping",
      "Merchant",
      "Condition",
    ],
  },
  {
    path: "/ai-outfit-generator",
    kind: "tool",
    title: "AI Outfit Generator for a Complete Look on a Budget",
    h1: "Build a coordinated outfit",
    description:
      "Create a starting outfit and spending ceilings, then use the AI outfit builder to turn your preferences or an inspiration image into real shopping queries.",
    intro:
      "Choose a starting look and a total budget. Decide which garments you need before you use the AI builder to search for a coordinated set.",
    intent:
      "Build a complete outfit from a description or inspiration image within a total budget.",
    image: "off-duty",
    sections: [
      {
        title: "Give each purchase a job",
        text: "For a gallery evening, a short jacket can define the silhouette while straight trousers make the look easy to repeat. If you own suitable shoes, spend on the two pieces that change the outfit.",
      },
      {
        title: "Review the search list",
        text: "The free planner supplies a curated starting point. Paid AI styling uses Gemini to interpret a description or an authorized inspiration image. Review the garment searches and their credit cost before asking for retailer matches.",
      },
      {
        title: "Swap the least convincing piece",
        text: "Compare the price of each garment to the board total. If a replacement jacket costs $12 more, the new board needs at least $12 of headroom. A complete shoppable board depends on matching, priced offers in one currency.",
      },
    ],
    faqs: [
      {
        q: "Can I use clothes I already own?",
        a: "Describe the pieces you want to keep and focus your shopping on the gaps. Owned garments should take zero out of your new purchasing budget.",
      },
      {
        q: "When do I need a membership?",
        a: "You can use the curated planner first. AI personalization requires an eligible plan. External shopping requests use search credits, and any additional seller lookups show their credit cost.",
      },
    ],
    related: [
      "/outfit-budget-calculator",
      "/guides/build-a-complete-outfit-on-a-budget",
      "/designer-alternatives",
    ],
    action: {
      label: "Customize in the outfit builder",
      href: "/builder",
    },
    filters: [
      "Total budget",
      "Garment categories",
      "Style",
      "Shopping country",
    ],
  },
  {
    path: "/ai-fashion-stylist",
    kind: "tool",
    title: "AI Fashion Stylist for Your Occasion and Budget",
    h1: "Style an outfit for an occasion",
    description:
      "Plan around a dress code, event date, shopping country and total budget. Refine your occasion look with personal styling and retailer-reported offers.",
    intro:
      "What do you need to do in this outfit? A seated dinner, a walk to a winter ceremony and a crowded dance floor call for different shoes and layers.",
    intent:
      "Choose event-appropriate outfit recommendations for a particular occasion.",
    image: "winter-wedding",
    sections: [
      {
        title: "Describe the actual evening",
        text: "“Winter wedding” is a starting point. “Cocktail dress code, ceremony outside, dinner indoors, comfortable flat shoes” gives the stylist constraints that change the outfit. Add your preferred colors and any piece you plan to wear again.",
      },
      {
        title: "Check the date alongside the look",
        text: "Where a retailer reports a usable delivery estimate, compare it with your event. Allow time to try on and exchange the item. A listing without a delivery date needs a check with the store.",
      },
      {
        title: "Give the shortlist a second use",
        text: "Ask whether the shoes work with trousers you own and whether the outer layer fits over another outfit. Use the fitting room for one supported garment once you have chosen a candidate.",
      },
    ],
    faqs: [
      {
        q: "Can I request menswear, womenswear or a mix?",
        a: "Describe the cuts and clothing you prefer. A suit, a draped dress and a trouser-and-knit combination can each meet the same dress code.",
      },
      {
        q: "Can I plan an occasion for free?",
        a: "Explore the curated plan here without an account. AI personalization needs a styling membership. Search credits apply when you approve the live shopping queries.",
      },
    ],
    related: [
      "/occasions/winter-wedding-guest-outfits",
      "/occasions/office-holiday-party-outfits",
      "/ai-outfit-generator",
    ],
    action: {
      label: "Personalize my occasion",
      href: "/stylist",
    },
    filters: [
      "Event type",
      "Event date",
      "Budget",
      "Clothing preferences",
      "Shopping country",
    ],
  },
  {
    path: "/outfit-budget-calculator",
    kind: "tool",
    title: "Free Outfit Budget Calculator by Clothing Item",
    h1: "Split your outfit budget",
    description:
      "Allocate your spending across clothes and accessories, mark what you already own and reserve room for delivery with the free outfit budget calculator.",
    intro:
      "Start with the amount you can spend at checkout. Set aside delivery costs and give each missing garment a ceiling you can use while shopping.",
    intent: "Calculate a per-garment spending plan before shopping.",
    image: "fitting-before",
    sections: [
      {
        title: "Try a two-piece budget",
        text: "Suppose you have $120 for a top and trousers and set aside $12 for delivery. That leaves $108 for clothes. An even split allows $54 per item. If you set a $65 trouser ceiling, the top has $43 left.",
      },
      {
        title: "Count what you already own",
        text: "A bag you already own costs nothing in this purchase. Removing it from the shopping list can protect the amount available for the coat or dress you actually want.",
      },
      {
        title: "Carry the result to the store",
        text: "Use each amount as a spending ceiling. If an item exceeds its allowance, reduce another by the same amount or leave it out. Keep sums in the currency you will pay.",
      },
    ],
    faqs: [
      {
        q: "Are the amounts in the calculator live prices?",
        a: "They are spending allowances calculated from your inputs. A linked retailer listing provides a reported price when you run a live search.",
      },
      {
        q: "Do I need an account or credits?",
        a: "The calculator runs locally without sign-in or credits. You can revise the split as often as you like before opening a shopping tool.",
      },
    ],
    related: [
      "/guides/build-a-complete-outfit-on-a-budget",
      "/outfits/under-100",
      "/outfits/under-150",
    ],
    action: {
      label: "Explore a $100 plan",
      href: "/outfits/under-100",
    },
    filters: [
      "Total budget",
      "Owned items",
      "Delivery allowance",
      "Garment allocation",
    ],
  },
  {
    path: "/designer-alternatives",
    kind: "tool",
    title: "Find Affordable Alternatives to Designer Clothing",
    h1: "Find a designer-inspired alternative",
    description:
      "Search by silhouette, color and fabric to find affordable clothing alternatives. Compare construction details and spend limits before choosing a retailer.",
    intro:
      "Think of the detail you would miss if it disappeared. A shoulder line, a row of buttons or a fabric finish gives you a way to find another garment with the same appeal.",
    intent:
      "Find a legally sold garment with a similar design within a spending limit.",
    image: "winter-edit",
    sections: [
      {
        title: "Translate the reference into shopping terms",
        text: "For the illustrated city coat, write down “camel,” “wide lapel” and “double-breasted.” These terms describe a shape and finish you can compare across brands. Add a ceiling and your market before searching.",
      },
      {
        title: "Read past a similar thumbnail",
        text: "Check the garment length, lining, fastening and fabric composition. A short unlined jacket can echo the color of a long wool coat while giving a very different drape and level of warmth.",
      },
      {
        title: "Separate style from authenticity",
        text: "A visually similar piece can have its own designer and branding. For an exact item, check the seller, label and product identifier. Avoid listings that imitate trademarks or make unverifiable authenticity claims.",
      },
    ],
    faqs: [
      {
        q: "Will I see a verified saving?",
        a: "Only compare a saving when you know the reference price and have a comparable, currently listed item. A lower-priced lookalike can differ in material, construction and condition.",
      },
      {
        q: "Can I search without knowing the designer?",
        a: "Yes. Start with observable features, then compare linked retailer pages. Preparing your description is free. A new live shopping search costs one search credit.",
      },
    ],
    related: [
      "/guides/find-affordable-designer-alternatives",
      "/guides/recreate-a-luxury-outfit-on-a-budget",
      "/clothing-price-comparison",
    ],
    action: {
      label: "Find comparable clothing",
      href: "/discover",
    },
    filters: ["Silhouette", "Color", "Material", "Shopping country", "Budget"],
  },
] satisfies EditorialCopy[];
