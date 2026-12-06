import type { EditorialCopy } from "./types";

export const collections = [
  {
    path: "/occasions/christmas-party-outfits",
    kind: "occasion",
    title: "Christmas Party Outfits for December 2026",
    h1: "Christmas party outfits",
    description:
      "Choose a festive look for a house party, drinks or a dressier invitation. Plan around one standout fabric, your budget and the pieces you already own.",
    intro:
      "Choose one thing you want to catch the light. A velvet dress, a silk shirt or a pair of metallic flats can give pieces you already wear a holiday purpose.",
    intent:
      "Choose and shop a Christmas party look for the setting and budget.",
    image: "holiday-party",
    sections: [
      {
        title: "House party",
        text: "Start with a rich knit or velvet shirt over familiar trousers. If the host keeps a shoes-off home, the outfit should still feel finished when you take off your boots. Check that wide hems clear the floor.",
      },
      {
        title: "Cocktails or dancing",
        text: "The burgundy dress in this illustration makes a statement through its neckline and texture. A small bag and a stable shoe leave the dress in focus. For trousers, try the same idea with a velvet jacket over a plain shirt.",
      },
      {
        title: "Set a spending order",
        text: "List the main piece first, then any missing layer or shoe. In a $100 example, an $85 garment allowance leaves $15 for delivery or tax when you reuse accessories. Confirm reported amounts at the merchant.",
      },
    ],
    faqs: [
      {
        q: "Can I wear a festive outfit without sequins?",
        a: "Try velvet, satin or a softly brushed knit in a single rich color. Texture can carry the holiday feel without glitter.",
      },
      {
        q: "How do I check whether a piece will arrive in time?",
        a: "Enter the party date in the stylist and check retailer estimates for your destination. Confirm the delivery window at checkout and leave time to try the outfit on.",
      },
    ],
    related: [
      "/guides/christmas-party-outfits-by-budget",
      "/occasions/office-holiday-party-outfits",
      "/occasions/new-years-eve-outfits",
    ],
    action: {
      label: "Style my Christmas party",
      href: "/stylist?occasion=Christmas%20Party",
    },
    filters: ["Venue", "Style", "Budget", "Shopping country", "Event date"],
  },
  {
    path: "/occasions/new-years-eve-outfits",
    kind: "occasion",
    title: "New Year’s Eve Outfits for December 31, 2026",
    h1: "New Year’s Eve outfits",
    description:
      "Find a New Year’s Eve look for dinner, dancing or a midnight countdown. Plan one statement piece, practical shoes and room in your shopping budget.",
    intro:
      "Dress for where you will be at midnight. A sequined dress works beautifully under low lights, while a dinner jacket or metallic top can travel more easily between venues.",
    intent:
      "Shop an outfit for New Year’s Eve, including an affordable statement piece.",
    image: "after-dark",
    sections: [
      {
        title: "Dinner to dance floor",
        text: "Use the evening’s most demanding activity as a test. Sit in the dress, lift your arms in the jacket and walk in your chosen shoe. A smooth bag strap is less likely to catch a textured or embellished surface.",
      },
      {
        title: "Outdoor countdown",
        text: "Work backwards from your coat and footwear. A long coat can cover a shorter party look, and a festive scarf or earring still shows when it is buttoned. Check how far you will walk between the venue and transport.",
      },
      {
        title: "Plan a single upgrade",
        text: "Try a champagne-toned top with black trousers already in your wardrobe. Use the available budget for the top and, if needed, one practical layer. A press photo can hide how sheer a metallic fabric is, so inspect the retailer’s close-ups.",
      },
    ],
    faqs: [
      {
        q: "Can I plan a New Year’s Eve outfit under $150?",
        a: "Set that ceiling and mark the pieces you own. Our $150 guide includes three different allocations, each with a buffer for costs confirmed at checkout.",
      },
      {
        q: "Do I have to choose an evening dress?",
        a: "A suit, matching separates or tailored trousers with a metallic knit can suit a party. Let the invitation and venue determine the level of formality.",
      },
    ],
    related: [
      "/guides/new-years-eve-outfits-under-150",
      "/outfits/under-150",
      "/occasions/christmas-party-outfits",
    ],
    action: {
      label: "Style my New Year’s Eve",
      href: "/stylist?occasion=New%20Year%27s%20Eve",
    },
    filters: [
      "Venue",
      "Garment preference",
      "Total budget",
      "Event date",
      "Shopping country",
    ],
  },
  {
    path: "/occasions/office-holiday-party-outfits",
    kind: "occasion",
    title: "Office Holiday Party Outfits From Desk to Dinner",
    h1: "Office holiday party outfits",
    description:
      "Plan a work-party outfit for an office lunch, dinner or after-hours event. Use a removable layer, one festive detail and a realistic total budget.",
    intro:
      "A work party often starts before the working day ends. Build an outfit that can handle both settings with one change you can carry in a bag.",
    intent: "Choose appropriate clothing for a company holiday event.",
    image: "off-duty",
    sections: [
      {
        title: "If the invitation says smart casual",
        text: "Try straight trousers and a textured sweater under a tailored jacket. Fit everything you plan to bring into your everyday bag beforehand, especially if you are commuting.",
      },
      {
        title: "If the venue is a restaurant",
        text: "Keep a clean line around the waist and neckline because much of the evening is seated. A satin blouse under your usual blazer or a patterned pocket square with a dark suit can be enough of a change.",
      },
      {
        title: "If the dress code is unclear",
        text: "Ask the organizer how formal people dressed last time. Choose an adjustable detail such as a jacket, scarf or jewelry you can take off. A new accessory may cover the occasion within a much smaller budget than a head-to-toe purchase.",
      },
    ],
    faqs: [
      {
        q: "How can I dress up office clothes in five minutes?",
        a: "Swap a work shirt for a silk-finish top or change a tie or scarf. Test the combination under the jacket before bringing it to the office.",
      },
      {
        q: "Which shoes work for a standing reception?",
        a: "Start with a pair you already wear comfortably for several hours. Polish or clean them and use the budget for a visible layer if the dress code calls for one.",
      },
    ],
    related: [
      "/occasions/christmas-party-outfits",
      "/styles/old-money",
      "/outfit-budget-calculator",
    ],
    action: {
      label: "Plan an office holiday party",
      href: "/stylist?occasion=Office%20Holiday%20Party",
    },
    filters: ["Dress code", "Venue", "Budget", "Country", "Date"],
  },
  {
    path: "/occasions/christmas-dinner-outfits",
    kind: "occasion",
    title: "Christmas Dinner Outfit Ideas for Hosts and Guests",
    h1: "Christmas dinner outfits",
    description:
      "Choose a Christmas dinner look for hosting, a family meal or a restaurant. Plan comfortable layers around the table, temperature and occasion.",
    intro:
      "Christmas dinner is a seated occasion with a lot of moving parts. Choose a neckline you like at the table, sleeves you can serve food in and a layer you can remove.",
    intent: "Choose practical and festive clothing for Christmas dinner.",
    image: "fitting-after",
    sections: [
      {
        title: "Hosting at home",
        text: "A cardigan over a washable top gives you an easy layer to shed in a warm kitchen. Try the sleeves with an apron and check that cuffs clear plates when you reach across the table.",
      },
      {
        title: "Visiting family",
        text: "A softly fitted knit and relaxed trousers can feel polished without a stiff waistband. If you are taking shoes off indoors, check trouser length with socks or a flat indoor shoe.",
      },
      {
        title: "Dining out",
        text: "Choose one dressier element, such as a satin skirt or a velvet jacket, then keep the rest familiar. If you need to buy a piece, start with the one that will still work at a winter lunch in January.",
      },
    ],
    faqs: [
      {
        q: "What color works beyond Christmas Day?",
        a: "Burgundy, forest green, navy or cream can all work in an everyday wardrobe. Compare the color with a coat or pair of trousers you already own.",
      },
      {
        q: "Do I need a new complete outfit?",
        a: "A single cardigan, shirt or accessory can change a look. Give pieces you already own a zero purchasing allowance when planning the outfit.",
      },
    ],
    related: [
      "/occasions/christmas-party-outfits",
      "/guides/christmas-party-outfits-by-budget",
      "/outfits/under-100",
    ],
    action: {
      label: "Plan a Christmas dinner look",
      href: "/stylist?occasion=Christmas%20Dinner",
    },
    filters: [
      "Role at the event",
      "Setting",
      "Total budget",
      "Shopping country",
    ],
  },
  {
    path: "/occasions/winter-wedding-guest-outfits",
    kind: "occasion",
    title: "Winter Wedding Guest Outfits by Dress Code",
    h1: "Winter wedding guest outfits",
    description:
      "Choose a winter wedding guest outfit around the invitation, ceremony location and reception. Plan outerwear, practical shoes and your total budget.",
    intro:
      "Start with the dress code on the invitation. A ceremony in a stone church and dinner in a heated hotel can mean two temperatures, two surfaces and one outfit.",
    intent:
      "Find an appropriate guest outfit with layers, delivery timing and a budget.",
    image: "winter-wedding",
    sections: [
      {
        title: "For a cocktail invitation",
        text: "Try a long-sleeved midi dress or a dark suit with a textured shirt. In the olive dress illustration, a simple neckline leaves room for a warm wrap without adding bulk at the collar.",
      },
      {
        title: "For a formal invitation",
        text: "Check the couple’s requested level of formality and any cultural or color guidance. Test a long coat over your actual suit or dress, especially at the shoulder, before adding it to the shopping list.",
      },
      {
        title: "For outdoor photographs",
        text: "Pack a warm layer you are happy to appear in. A block heel, flat or dress boot can be easier on uneven ground than a narrow heel. Ask the venue about the path between the ceremony and reception.",
      },
    ],
    faqs: [
      {
        q: "Should I buy the coat or the dress first?",
        a: "Start with the harder constraint. If the invitation specifies formalwear, settle the main outfit first. If the ceremony is outdoors in cold weather, confirm that your outer layer accommodates it.",
      },
      {
        q: "How far ahead should I order?",
        a: "Work backwards from the wedding date and allow room for delivery, try-on and an exchange. Check the retailer’s current delivery and return terms for your address.",
      },
    ],
    related: [
      "/guides/choose-a-winter-wedding-guest-outfit",
      "/ai-fashion-stylist",
      "/virtual-try-on",
    ],
    action: {
      label: "Style my wedding guest look",
      href: "/stylist?occasion=Winter%20Wedding",
    },
    filters: ["Dress code", "Venue", "Date", "Budget", "Shopping country"],
  },
  {
    path: "/styles/old-money",
    kind: "style",
    title: "Old Money Outfit Ideas With Everyday Classics",
    h1: "Old money outfits",
    description:
      "Build understated looks from a small palette, textured knits and relaxed tailoring. Choose a piece to search for within your own budget.",
    intro:
      "The style often called “old money” is easy to translate into a shopping list. Start with a good trouser shape, a textured knit and a jacket that sits comfortably over both.",
    intent:
      "Find understated, classic outfit formulas without relying on logos.",
    image: "off-duty",
    sections: [
      {
        title: "Use the shoulders as a starting point",
        text: "The black jacket and cream knit in the illustration have different textures. Check the jacket’s shoulder width with your sweater underneath and make sure the armhole gives you room to move.",
      },
      {
        title: "Choose a repeatable palette",
        text: "Try charcoal, cream and tobacco. If the trousers and coat already work together, you can alternate a cream sweater, a striped shirt and a navy knit without replacing the main pieces.",
      },
      {
        title: "Search for fabric and shape",
        text: "Terms such as “cream ribbed crewneck” or “pleated straight-leg trousers” are more useful than a general style label. Compare garment measurements, lining and care instructions across merchants.",
      },
    ],
    faqs: [
      {
        q: "Can I get this look on a small budget?",
        a: "Begin with a sweater or trousers that complement pieces you own. Look for the cut, fabric and finish you want, then compare affordable options.",
      },
      {
        q: "What should I try on first?",
        a: "The outer layer has the largest effect on shoulder shape and proportion. Use one supported jacket in a fitting, then verify real measurements on the product page.",
      },
    ],
    related: [
      "/designer-alternatives",
      "/outfits/under-150",
      "/guides/recreate-a-luxury-outfit-on-a-budget",
    ],
    action: {
      label: "Find classic wardrobe pieces",
      href: "/discover?q=cream%20ribbed%20crewneck",
    },
    filters: ["Garment category", "Color", "Merchant", "Budget"],
  },
  {
    path: "/styles/streetwear",
    kind: "style",
    title: "Streetwear Outfit Ideas With Relaxed Proportions",
    h1: "Streetwear outfit ideas",
    description:
      "Build a streetwear look around jacket length, trouser volume and sneakers you own. Find pieces and compare their measurements within a budget.",
    intro:
      "Start with your sneakers and decide where the trouser hem should meet them. That one decision helps you choose the width of the leg and length of the jacket.",
    intent:
      "Build a streetwear outfit by proportion and search for affordable pieces.",
    image: "off-duty",
    sections: [
      {
        title: "Boxy top, straight leg",
        text: "Use a cropped work jacket or an overshirt with a straighter trouser. Check the jacket’s back length against one you own. A longline version can completely change how much of the trousers shows.",
      },
      {
        title: "Wide trousers, short layer",
        text: "Try a plain fitted tee with loose cargo pants and a jacket that ends near the waistband. If the hem pools heavily, compare inseam and opening measurements before sizing down.",
      },
      {
        title: "Pick up one sneaker color",
        text: "Repeat an accent from the shoe in a cap, tee or visible sock. If you already own the shoes, use the budget for a silhouette-changing piece such as the trousers.",
      },
    ],
    faqs: [
      {
        q: "How should I choose an oversized size?",
        a: "Compare the garment’s width, shoulder and length with an item you own. A bigger labeled size adds length as well as width and may change the intended shape.",
      },
      {
        q: "Can I compare new and secondhand pieces?",
        a: "When a merchant supplies condition information, use it to compare like with like. Check wear, measurements and return terms on the seller’s listing.",
      },
    ],
    related: [
      "/ai-outfit-generator",
      "/outfits/under-100",
      "/clothing-price-comparison",
    ],
    action: {
      label: "Find a boxy work jacket",
      href: "/discover?q=boxy%20work%20jacket",
    },
    filters: ["Cut", "Garment category", "Condition", "Total budget"],
  },
  {
    path: "/outfits/under-100",
    kind: "outfit",
    title: "Build a Complete Outfit Under $100",
    h1: "Plan an outfit under $100",
    description:
      "Build an outfit with a $100 US starting budget, reusable basics and a delivery buffer. Check real offers and adjust your per-item ceilings.",
    intro:
      "Make the $100 cover the missing pieces. Reusing a coat or shoes can turn a four-item shopping trip into a two-item search with much more room for choice.",
    intent:
      "Assemble an affordable outfit below a $100 cap with complete cost awareness.",
    image: "off-duty",
    sections: [
      {
        title: "A $100 starting plan",
        text: "As an allocation example, allow $45 for trousers, $30 for a top and $15 for an accessory. That leaves $10 for shipping or tax. If you need shoes instead of an accessory, change the split before searching.",
      },
      {
        title: "Test which piece can work twice",
        text: "Ask whether the top also works with a skirt or jeans you already own. If an item only works with another new purchase, add both to the calculator before deciding.",
      },
      {
        title: "Use small swaps first",
        text: "If a garment takes the plan over budget, compare another seller or substitute a less expensive garment in the same category. Verify variant, shipping and tax at checkout when you need the final spend strictly below $100.",
      },
    ],
    faqs: [
      {
        q: "Are the example amounts current retailer prices?",
        a: "They are suggested spending limits. Live matches appear after a shopping request and depend on available offers and your selected market.",
      },
      {
        q: "Can I use a different currency?",
        a: "Choose the supported shopping country and plan in its local currency. A US $100 target and a Canadian $100 target represent different budgets.",
      },
    ],
    related: [
      "/outfit-budget-calculator",
      "/guides/build-a-complete-outfit-on-a-budget",
      "/outfits/under-150",
    ],
    action: {
      label: "Build my $100 outfit",
      href: "/builder?budget=100",
    },
    filters: ["Budget", "Currency", "Purchased garment category", "Shipping"],
  },
  {
    path: "/outfits/under-150",
    kind: "outfit",
    title: "Plan a Complete Outfit Under $150",
    h1: "Build an outfit under $150",
    description:
      "Plan a $150 outfit around one defining piece. Compare spending options for a dress, separates or a layer and reserve room for checkout costs.",
    intro:
      "A $150 limit gives you a choice between one stronger anchor piece and a coordinated set of separates. Start with whichever item would change your wardrobe most.",
    intent: "Shop a coordinated outfit under a $150 total budget.",
    image: "holiday-party",
    sections: [
      {
        title: "If you need a dress",
        text: "One example puts $80 toward a dress, $35 toward a layer and $20 toward a bag. It leaves $15 unallocated. Reuse shoes and check the fabric and fastening before spending the whole dress allowance.",
      },
      {
        title: "If you prefer separates",
        text: "Try $60 for trousers, $40 for a top and $30 for a finishing layer with $20 available for other costs. Search the category that is hardest to fit first, then adjust the remaining ceilings.",
      },
      {
        title: "Check the whole board",
        text: "A cheaper pair of trousers can mean extra shipping from a second store. Compare the actual items in each basket. Reserve room under the ceiling whenever a tax or delivery field is unknown.",
      },
    ],
    faqs: [
      {
        q: "Can I replace only the jacket?",
        a: "On a complete outfit board, review the available replacements for that piece. The builder limits the selection to combinations that fit the entered budget.",
      },
      {
        q: "What happens if no complete look fits?",
        a: "Try broader colors, use a garment you own or reduce the number of missing pieces. A live board needs eligible linked offers in the same currency.",
      },
    ],
    related: [
      "/outfit-budget-calculator",
      "/guides/new-years-eve-outfits-under-150",
      "/ai-outfit-generator",
    ],
    action: {
      label: "Build my $150 outfit",
      href: "/builder?budget=150",
    },
    filters: ["Total budget", "Country", "Category", "Delivery"],
  },
] satisfies EditorialCopy[];
