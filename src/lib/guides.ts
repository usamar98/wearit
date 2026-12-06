type Guide = {
  title: string;
  intro: string;
  image: string;
  group: string;
  target: string;
  action: string;
  advice: [string, string][];
  queries: string[];
};
export const guides: Record<string, Guide> = {
  "virtual-try-on": {
    title: "A guide to virtual try-on",
    group: "The fitting room",
    image: "fitting-after",
    target: "/try-on",
    action: "Open the fitting room",
    intro:
      "See how a garment’s color and silhouette look on your own photo before checking the retailer’s measurements.",
    advice: [
      [
        "Choose a clear portrait",
        "Stand in even light with your arms slightly away from your body. Frame the part of your outfit you want to change.",
      ],
      [
        "Show one garment",
        "Use a front-facing garment image with a visible neckline, hem and sleeves. Pick the corresponding category for the preview.",
      ],
      [
        "Check the details",
        "Compare the before and after. Printed patterns, fabric weight and exact fit can differ from the real garment.",
      ],
    ],
    queries: [
      "boxy cotton shirt",
      "burgundy knit cardigan",
      "straight leg trousers",
    ],
  },
  "find-clothes-from-picture": {
    title: "Find clothes from a picture",
    group: "Visual discovery",
    image: "winter-edit",
    target: "/discover?mode=image",
    action: "Search with a picture",
    intro:
      "Use an inspiration photo to find a specific piece, or discover alternatives with a similar shape, color or texture.",
    advice: [
      [
        "Frame the piece",
        "Trim away nearby garments and busy backgrounds. Keep enough of the item to show its silhouette.",
      ],
      [
        "Look for identifiers",
        "A collar, fastening or distinctive pattern can separate an exact match from a lookalike.",
      ],
      [
        "Check the listing",
        "Open the retailer page and compare details, color names and material before checking out.",
      ],
    ],
    queries: [
      "double breasted camel coat",
      "ribbed chocolate turtleneck",
      "burgundy structured handbag",
    ],
  },
  "find-outfits-from-screenshot": {
    title: "Find outfits from a screenshot",
    group: "Visual discovery",
    image: "holiday-party",
    target: "/discover?mode=image",
    action: "Search a screenshot",
    intro:
      "Turn a saved outfit screenshot into a shortlist of pieces. Search one garment at a time when several items overlap.",
    advice: [
      [
        "Remove interface details",
        "Crop out captions, account names, notifications and other people before sending the image to the provider.",
      ],
      [
        "Start with the main piece",
        "A coat, a dress or a patterned shirt usually defines the look. Find that piece first and add supporting items later.",
      ],
      [
        "Use your budget",
        "Take a full look into the outfit builder when you want to compare complete combinations under one price limit.",
      ],
    ],
    queries: [
      "burgundy off shoulder velvet dress",
      "minimal evening clutch",
      "black kitten heel shoes",
    ],
  },
  "ai-fashion-stylist": {
    title: "Plan an outfit with the AI stylist",
    group: "Occasion dressing",
    image: "winter-wedding",
    target: "/stylist",
    action: "Plan an occasion look",
    intro:
      "Give the stylist a date, a dress code and a total budget. Personal preferences make the shopping queries more specific.",
    advice: [
      [
        "Describe the setting",
        "Indoor dinner, outdoor photographs and a night of dancing call for different layers and shoes.",
      ],
      [
        "Name a constraint",
        "Mention a favorite color, a sleeve preference or a piece you already own.",
      ],
      [
        "Review timing",
        "A delivery estimate belongs to a particular store and destination. Verify it at checkout as your event approaches.",
      ],
    ],
    queries: [
      "winter evening layers",
      "satin occasion dress",
      "formal flat shoes",
    ],
  },
  "affordable-designer-alternatives": {
    title: "Recreate a designer-inspired look",
    group: "Budget styling",
    image: "off-duty",
    target: "/builder",
    action: "Build from inspiration",
    intro:
      "Translate the proportions and palette you like into a shopping list you can afford.",
    advice: [
      [
        "Identify the silhouette",
        "Note where the jacket ends and how the trousers fall. These proportions often matter more than small details.",
      ],
      [
        "Spend on the defining piece",
        "Reserve more of the total for the piece that gives the outfit its shape. Use basics for the rest.",
      ],
      [
        "Compare materials",
        "Read composition and care instructions. A lower price can mean a different fabric, construction or finish.",
      ],
    ],
    queries: [
      "short wool jacket",
      "wide leg pleated trousers",
      "cream rib knit",
    ],
  },
  "compare-clothing-prices": {
    title: "Compare clothing prices",
    group: "Shopping guide",
    image: "winter-edit",
    target: "/discover",
    action: "Compare shopping results",
    intro:
      "Check the same garment across available retailers, then decide whether a similar alternative makes more sense.",
    advice: [
      [
        "Match the variant",
        "Check color, style number, size and condition. A sale price may apply to only one variant.",
      ],
      [
        "Read the price basis",
        "Use delivered totals when reported shipping is available. Allow room for tax and any unreported delivery costs.",
      ],
      [
        "Check the timestamp",
        "Retailer prices can change after a search. Confirm price and stock on the store’s own page.",
      ],
    ],
    queries: [
      "wool blend wrap coat",
      "white low top sneakers",
      "black formal dress",
    ],
  },
  "christmas-party-outfits": {
    title: "Christmas party outfits",
    group: "The holiday edit",
    image: "holiday-party",
    target: "/stylist?occasion=Christmas%20Party",
    action: "Style my Christmas party",
    intro:
      "Build a holiday look around one tactile fabric. Burgundy velvet, black satin and a warm metallic accent work well in low evening light.",
    advice: [
      [
        "For a dinner party",
        "Try a velvet dress or a softly draped top with tailored trousers. A low heel or polished flat keeps the look comfortable.",
      ],
      [
        "For an office celebration",
        "Layer a fine knit beneath a structured jacket. A single festive accessory can carry the color.",
      ],
      [
        "Plan for the journey",
        "A longer coat protects delicate fabric. Choose shoes for the path to the venue as well as the dance floor.",
      ],
    ],
    queries: [
      "burgundy velvet cocktail dress",
      "black satin evening trousers",
      "gold evening flats",
    ],
  },
  "new-years-eve-outfits": {
    title: "New Year’s Eve outfits",
    group: "The holiday edit",
    image: "after-dark",
    target: "/stylist?occasion=New%20Year%27s%20Eve",
    action: "Style my New Year’s Eve",
    intro:
      "Choose a focal point that catches the light, then build around the type of night you have planned.",
    advice: [
      [
        "Pick one surface",
        "Pair sequins with a matte jacket, or choose a satin shirt with dark trousers for a softer evening look.",
      ],
      [
        "Keep movement in mind",
        "Test your outfit sitting and walking. A roomy sleeve, stable shoe and small crossbody bag can help on a long night.",
      ],
      [
        "Map the layers",
        "Outdoor countdowns need insulation. An ankle-grazing coat over a shorter evening look gives you two useful silhouettes.",
      ],
    ],
    queries: [
      "champagne sequin dress",
      "black dinner jacket",
      "silver evening bag",
    ],
  },
  "winter-wedding-outfits": {
    title: "Winter wedding guest outfits",
    group: "The occasion edit",
    image: "winter-wedding",
    target: "/stylist?occasion=Winter%20Wedding",
    action: "Style my wedding guest look",
    intro:
      "Begin with the invitation’s dress code. Deep green, navy and plum pair naturally with winter outerwear.",
    advice: [
      [
        "Coordinate the layer",
        "A structured coat, cropped jacket or wrap should sit comfortably over the dress or suit.",
      ],
      [
        "Choose fabric for the venue",
        "Velvet works in a cold setting. For a heated indoor reception, consider lighter satin or crepe beneath a warm layer.",
      ],
      [
        "Check the ground",
        "A block heel or flat can be easier on gravel, grass or icy paths. Ask the venue about outdoor portions of the day.",
      ],
    ],
    queries: [
      "olive long sleeve guest dress",
      "navy wedding guest suit",
      "formal wool wrap",
    ],
  },
  "old-money-outfits": {
    title: "Understated everyday classics",
    group: "Style journal",
    image: "off-duty",
    target: "/discover?q=classic%20tailored%20winter%20outfit",
    action: "Discover classic pieces",
    intro:
      "The style often called “old money” relies on simple cuts, restrained colors and considered layering.",
    advice: [
      [
        "Use a small palette",
        "Start with cream, charcoal and tan. Repeat one color in a second piece to bring the outfit together.",
      ],
      [
        "Vary the texture",
        "A ribbed knit, brushed jacket and smooth trouser fabric make neutral colors feel distinct.",
      ],
      [
        "Choose the proportions",
        "Pair relaxed trousers with a shorter jacket. Check sleeve and trouser lengths before investing in tailoring.",
      ],
    ],
    queries: [
      "cream crewneck sweater",
      "pleated wool trousers",
      "dark tailored jacket",
    ],
  },
  "streetwear-outfits": {
    title: "Build a streetwear outfit",
    group: "Style journal",
    image: "off-duty",
    target: "/discover?q=relaxed%20streetwear%20jacket",
    action: "Explore streetwear",
    intro:
      "Start with the shape of your jacket and trousers. One oversized piece can set the proportions of the entire outfit.",
    advice: [
      [
        "Balance the volume",
        "Try a boxy jacket with straight trousers, or a close-fitting top with a wide leg.",
      ],
      [
        "Repeat a detail",
        "Pick up a color from your sneakers in a tee or cap. A small repetition ties the pieces together.",
      ],
      [
        "Check garment measurements",
        "Oversized sizing varies between brands. Compare garment width and length with a piece you already own.",
      ],
    ],
    queries: [
      "boxy cotton work jacket",
      "wide leg cargo pants",
      "low profile suede sneakers",
    ],
  },
  "outfits-under-100": {
    title: "Plan an outfit under $100",
    group: "The budget edit",
    image: "off-duty",
    target: "/builder?budget=100",
    action: "Build a $100 outfit",
    intro:
      "Start with two essential pieces and keep a little room for delivery. Add an accessory only if the total allows it.",
    advice: [
      [
        "List what you own",
        "Reusing shoes or a coat leaves more of the budget for a main garment.",
      ],
      [
        "Set a working split",
        "For a $100 limit, an example starting point is $45 for trousers, $30 for a top and $25 for remaining items or shipping.",
      ],
      [
        "Review the total",
        "The builder adds reported prices in one currency. Compare delivery and taxes on the retailer’s page before buying.",
      ],
    ],
    queries: [
      "black trousers under $45",
      "knit top under $30",
      "simple belt under $20",
    ],
  },
  "outfits-under-150": {
    title: "Plan an outfit under $150",
    group: "The budget edit",
    image: "holiday-party",
    target: "/builder?budget=150",
    action: "Build a $150 outfit",
    intro:
      "Give the largest share of the budget to the piece that sets the mood, then fill in the rest of the look.",
    advice: [
      [
        "Choose an anchor",
        "For an occasion look, try a dress or jacket first. For everyday wear, start with trousers that work with several tops.",
      ],
      [
        "Keep a margin",
        "An example split is $75 for the anchor, $40 for a layer and $35 for the rest. Adjust the split for pieces you own.",
      ],
      [
        "Swap one piece",
        "If an outfit edges above budget, compare alternatives in the most expensive category before changing the entire look.",
      ],
    ],
    queries: [
      "occasion dress under $75",
      "cropped cardigan under $40",
      "evening bag under $35",
    ],
  },
};
