import { eventPhotos } from "./event-photos";
import type { Plan } from "./shopping/types";

export type OutfitSide = "women" | "men";
export type OutfitPiece = Plan["pieces"][number] & { id: string };
type OutfitOptions = Record<OutfitSide, readonly OutfitPiece[]>;
type Garment = [id: string, label: string, category: OutfitPiece["category"]];

function defineOutfits(garments: Record<OutfitSide, Garment[]>): OutfitOptions {
  function pieces(side: OutfitSide): OutfitPiece[] {
    return garments[side].map(([id, label, category]) => ({
      id,
      label,
      category,
      query: `${side}'s ${label.toLowerCase()}`,
    }));
  }
  return { women: pieces("women"), men: pieces("men") };
}

const picnicOutfits = defineOutfits({
  women: [
    ["top", "Red gingham sleeveless top", "tops"],
    ["jeans", "Light wash straight-leg jeans", "bottoms"],
    ["bag", "Woven straw shoulder bag", "bags"],
    ["shoes", "White low-top sneakers", "shoes"],
  ],
  men: [
    ["shirt", "Navy chambray shirt", "tops"],
    ["shorts", "Cream chino shorts", "bottoms"],
    ["shoes", "White low-top sneakers", "shoes"],
  ],
});

export type EventLook = {
  id: string;
  outfits: OutfitOptions;
  name: string;
  photo: { src: string; alt: string };
  note: string;
  pieces: readonly string[];
};

export const evergreenLooks = [
  {
    id: "garden-wedding",
    name: "Garden wedding",
    outfits: defineOutfits({
      women: [
        ["dress", "Raspberry satin midi dress", "one-pieces"],
        ["clutch", "Gold woven clutch", "bags"],
        ["shoes", "Champagne ankle-strap sandals", "shoes"],
      ],
      men: [
        ["jacket", "Sage tailored suit jacket", "tops"],
        ["shirt", "Ivory button-down shirt", "tops"],
        ["trousers", "Sage suit trousers", "bottoms"],
        ["shoes", "Brown leather loafers", "shoes"],
      ],
    }),
    photo: eventPhotos.wedding,
    note: "A raspberry dress and a sage suit pick up the garden colors without matching exactly. For a lawn ceremony, try a low block heel with the dress and a rubber-soled loafer with the suit.",
    pieces: [
      "raspberry wedding guest dress",
      "sage tailored suit",
      "low block heels",
      "leather loafers",
    ],
  },
  {
    id: "cocktail-party",
    name: "Cocktail party",
    outfits: defineOutfits({
      women: [
        ["dress", "Silver draped cocktail dress", "one-pieces"],
        ["bag", "Small black shoulder bag", "bags"],
        ["earrings", "Gold drop earrings", "accessories"],
        ["shoes", "Black evening heels", "shoes"],
      ],
      men: [
        ["jacket", "Black satin-lapel tuxedo jacket", "tops"],
        ["shirt", "Ivory button-down shirt", "tops"],
        ["trousers", "Black tuxedo trousers", "bottoms"],
        ["shoes", "Black leather dress shoes", "shoes"],
      ],
    }),
    photo: eventPhotos.cocktail,
    note: "Let a silver dress catch the light beside a black tuxedo. A small black bag and polished shoes bring the two looks together. For a less formal invitation, swap the tuxedo for a dark lounge suit.",
    pieces: [
      "silver cocktail dress",
      "black tuxedo jacket",
      "small black evening bag",
      "black dress shoes",
    ],
  },
  {
    id: "birthday-dinner",
    name: "Birthday dinner",
    outfits: defineOutfits({
      women: [
        ["dress", "Teal satin wrap dress", "one-pieces"],
        ["necklace", "Fine gold pendant necklace", "accessories"],
        ["shoes", "Gold strappy sandals", "shoes"],
      ],
      men: [
        ["jacket", "Rust textured blazer", "tops"],
        ["sweater", "Ecru crewneck sweater", "tops"],
        ["trousers", "Charcoal tailored trousers", "bottoms"],
        ["shoes", "Brown leather loafers", "shoes"],
      ],
    }),
    photo: eventPhotos.birthday,
    note: "A teal dress and a rust jacket bring rich color to a birthday table. Keep the rest simple with dark trousers, comfortable shoes and a bag that slips over the back of a dining chair.",
    pieces: [
      "teal dinner dress",
      "rust blazer",
      "dark tailored trousers",
      "small shoulder bag",
    ],
  },
] as const satisfies readonly EventLook[];

export const seasonalLooks = {
  christmas: {
    id: "christmas-dinner",
    name: "Christmas dinner",
    outfits: defineOutfits({
      women: [
        ["dress", "Burgundy velvet dress", "one-pieces"],
        ["earrings", "Gold hoop earrings", "accessories"],
        ["shoes", "Burgundy Mary Jane heels", "shoes"],
      ],
      men: [
        ["sweater", "Forest-green sweater", "tops"],
        ["shirt", "Striped button-down shirt", "tops"],
        ["trousers", "Charcoal trousers", "bottoms"],
        ["shoes", "Black leather loafers", "shoes"],
      ],
    }),
    photo: eventPhotos.christmas,
    note: "Burgundy velvet and a forest-green sweater bring festive color to the table. Keep the velvet dress comfortable with low boots, and dress up the sweater with charcoal trousers you can wear again after the holidays.",
    pieces: [
      "burgundy velvet dress",
      "forest-green sweater",
      "charcoal tailored trousers",
      "low ankle boots",
    ],
  },
  "new-year": {
    id: "new-years-eve",
    name: "New Year’s Eve party",
    outfits: defineOutfits({
      women: [
        ["dress", "Champagne sequin party dress", "one-pieces"],
        ["earrings", "Gold hoop earrings", "accessories"],
        ["shoes", "Gold pointed-toe pumps", "shoes"],
      ],
      men: [
        ["jacket", "Midnight-blue velvet dinner jacket", "tops"],
        ["shirt", "White button-down shirt", "tops"],
        ["trousers", "Black tailored trousers", "bottoms"],
        ["shoes", "Black leather dress shoes", "shoes"],
      ],
    }),
    photo: eventPhotos.newYear,
    note: "Champagne sequins catch the light next to a midnight-blue dinner jacket. Wear low heels you can dance in with the dress, and pair the jacket with black trousers and polished shoes for the countdown.",
    pieces: [
      "champagne sequin party dress",
      "midnight-blue dinner jacket",
      "black dress trousers",
      "low evening heels",
    ],
  },
  valentine: {
    id: "valentines-dinner",
    name: "Valentine’s Day dinner",
    outfits: defineOutfits({
      women: [
        ["dress", "Rose cowl-neck midi dress", "one-pieces"],
        ["clutch", "Small black clutch", "bags"],
        ["shoes", "Black pointed-toe pumps", "shoes"],
      ],
      men: [
        ["jacket", "Charcoal blazer", "tops"],
        ["sweater", "Black turtleneck sweater", "tops"],
        ["trousers", "Black tailored trousers", "bottoms"],
        ["shoes", "Black leather dress shoes", "shoes"],
      ],
    }),
    photo: eventPhotos.valentine,
    note: "Rose silk catches the candlelight beside a charcoal blazer and black turtleneck. Wear the midi dress with simple slingbacks and bring a coat for the walk home.",
    pieces: [
      "rose silk midi dress",
      "low slingback heels",
      "charcoal blazer",
      "black turtleneck",
    ],
  },
  "st-patrick": {
    id: "st-patricks-day",
    name: "St. Patrick’s Day parade",
    outfits: defineOutfits({
      women: [
        ["scarf", "Forest-green scarf", "accessories"],
        ["sweater", "Cream cable-knit sweater", "tops"],
        ["jeans", "Dark straight-leg jeans", "bottoms"],
        ["shoes", "Brown lace-up ankle boots", "shoes"],
      ],
      men: [
        ["jacket", "Olive field jacket", "tops"],
        ["sweater", "Cream crewneck sweater", "tops"],
        ["trousers", "Navy chino trousers", "bottoms"],
        ["shoes", "White low-top sneakers", "shoes"],
      ],
    }),
    photo: eventPhotos.parade,
    note: "A forest-green scarf adds color to a familiar coat. Pair an olive jacket with a cream knit for the second look, and wear walking shoes that will stay comfortable along the parade route.",
    pieces: [
      "forest-green scarf",
      "olive casual jacket",
      "cream knit sweater",
      "leather walking sneakers",
    ],
  },
  "mothers-day": {
    id: "mothers-day",
    name: "Mother’s Day brunch",
    outfits: defineOutfits({
      women: [
        ["dress", "Blue floral midi dress", "one-pieces"],
        ["bag", "Woven top-handle bag", "bags"],
        ["shoes", "Cream pointed-toe pumps", "shoes"],
      ],
      men: [
        ["shirt", "Light blue linen shirt", "tops"],
        ["trousers", "Beige chino trousers", "bottoms"],
        ["shoes", "White low-top sneakers", "shoes"],
      ],
    }),
    photo: eventPhotos.brunch,
    note: "Echo a blue floral dress with a light blue linen shirt. Beige trousers keep the shirt easy to dress up with loafers, and a light cardigan makes the dress work at an outdoor table.",
    pieces: [
      "blue floral day dress",
      "light blue linen shirt",
      "beige trousers",
      "lightweight cardigan",
    ],
  },
  "fourth-of-july": {
    id: "fourth-of-july",
    name: "Fourth of July picnic",
    outfits: picnicOutfits,
    photo: eventPhotos.picnic,
    note: "For a picnic, tuck a red gingham top into light jeans and roll the sleeves on a navy chambray shirt. Cream shorts and washable sneakers work on a picnic blanket or a walk to the fireworks.",
    pieces: [
      "red gingham top",
      "light wash jeans",
      "navy chambray shirt",
      "cream chino shorts",
    ],
  },
  "labor-day": {
    id: "labor-day",
    name: "Labor Day cookout",
    outfits: picnicOutfits,
    photo: eventPhotos.picnic,
    note: "Use this picnic pairing for a Labor Day cookout. Take the gingham top into the evening with a denim jacket, or wear the chambray shirt open over a white tee as the grill cools.",
    pieces: [
      "red gingham top",
      "denim jacket",
      "navy chambray shirt",
      "white cotton tee",
    ],
  },
  halloween: {
    id: "halloween-party",
    name: "Halloween disco party",
    outfits: defineOutfits({
      women: [
        ["jumpsuit", "Silver sequin flared jumpsuit", "one-pieces"],
        ["earrings", "Silver hoop earrings", "accessories"],
        ["shoes", "Silver platform heels", "shoes"],
      ],
      men: [
        ["jacket", "Plum velvet suit jacket", "tops"],
        ["shirt", "Ivory wide-collar shirt", "tops"],
        ["trousers", "Plum velvet flared trousers", "bottoms"],
        ["shoes", "Black heeled ankle boots", "shoes"],
      ],
    }),
    photo: eventPhotos.halloween,
    note: "Pair a silver jumpsuit with a plum velvet suit for a disco costume for two. Try on your dance shoes with the flared trousers so the hems skim the floor without catching underfoot.",
    pieces: [
      "silver disco jumpsuit",
      "plum velvet suit jacket",
      "plum velvet flared trousers",
      "platform dance shoes",
    ],
  },
  thanksgiving: {
    id: "thanksgiving-dinner",
    name: "Thanksgiving dinner",
    outfits: defineOutfits({
      women: [
        ["cardigan", "Camel button-front cardigan", "tops"],
        ["skirt", "Chocolate pleated midi skirt", "bottoms"],
        ["shoes", "Brown leather ankle boots", "shoes"],
      ],
      men: [
        ["shirt", "Burnt-orange knit polo shirt", "tops"],
        ["trousers", "Brown chino trousers", "bottoms"],
        ["shoes", "Brown leather loafers", "shoes"],
      ],
    }),
    photo: eventPhotos.thanksgiving,
    note: "Button a camel cardigan over a chocolate pleated skirt for a family dinner. A burnt-orange knit shirt picks up the warm tones, and brown chinos work with a pair of loafers already in the closet.",
    pieces: [
      "camel cardigan",
      "chocolate pleated skirt",
      "burnt-orange knit shirt",
      "brown chinos",
    ],
  },
} as const satisfies Record<string, EventLook>;

const allLooks = [...evergreenLooks, ...Object.values(seasonalLooks)];

export function getEventLook(id: string): EventLook | undefined {
  return allLooks.find((look) => look.id === id);
}
