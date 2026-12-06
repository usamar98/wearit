import type { BudgetPiece } from "./planning";

type Look = { name: string; pieces: BudgetPiece[]; note: string };
type Collection = { name: string; looks: [Look, Look]; occasion?: string };
const outfit = (
  name: string,
  note: string,
  anchor: string,
  support: string,
  finish: string,
): Look => ({
  name,
  note,
  pieces: [
    { name: anchor, weight: 50 },
    { name: support, weight: 30 },
    { name: finish, weight: 20 },
  ],
});
const holiday: Collection = {
  name: "Christmas party",
  occasion: "Christmas Party",
  looks: [
    outfit(
      "Velvet & flats",
      "A matte shoe balances the velvet. Try the dress seated and standing before committing to a hem length.",
      "Burgundy velvet midi dress",
      "Black evening flats",
      "Small satin clutch",
    ),
    outfit(
      "Evening separates",
      "A soft shirt under a tailored jacket lets you remove a layer indoors. Use trousers you already own to finish the look.",
      "Dark velvet blazer",
      "Cream satin shirt",
      "Black dress loafers",
    ),
  ],
};
const newYear: Collection = {
  name: "New Year’s Eve",
  occasion: "New Year's Eve",
  looks: [
    outfit(
      "Midnight sparkle",
      "One reflective fabric is enough. Check the armholes for rubbing and test the shoes on stairs.",
      "Champagne sequin dress",
      "Black block heel shoes",
      "Small black crossbody bag",
    ),
    outfit(
      "Dinner jacket",
      "Choose a matte trouser beside the satin lapel. Reuse a plain shirt and evening shoes if you have them.",
      "Black satin lapel jacket",
      "Black tailored trousers",
      "Black silk bow tie",
    ),
  ],
};
const office: Collection = {
  name: "Office holiday party",
  occasion: "Office Holiday Party",
  looks: [
    outfit(
      "Desk to dinner",
      "Add an evening layer to a work shirt and leave room in the jacket sleeves for the commute.",
      "Navy tailored blazer",
      "Charcoal straight leg trousers",
      "Silver pendant necklace",
    ),
    outfit(
      "Soft tailoring",
      "Keep the skirt hem clear of boot hardware. A fine-gauge knit fits comfortably under an office coat.",
      "Black pleated midi skirt",
      "Burgundy fine knit sweater",
      "Black ankle boots",
    ),
  ],
};
const dinner: Collection = {
  name: "Christmas dinner",
  occasion: "Christmas Dinner",
  looks: [
    outfit(
      "Relaxed knitwear",
      "A soft knit and adjustable waist stay comfortable through a long seated meal.",
      "Cream cable knit sweater",
      "Olive drawstring trousers",
      "Brown suede loafers",
    ),
    outfit(
      "A gathered dress",
      "A loose sleeve can catch a serving dish. Look for a gathered cuff and shoes that slip on easily.",
      "Forest green gathered waist dress",
      "Cream cropped cardigan",
      "Black ballet flats",
    ),
  ],
};
const wedding: Collection = {
  name: "Winter wedding",
  occasion: "Winter Wedding",
  looks: [
    outfit(
      "Long satin lines",
      "Compare the color with the invitation and choose a layer that fits over the dress sleeves.",
      "Olive satin midi dress",
      "Formal wool wrap",
      "Dark block heel shoes",
    ),
    outfit(
      "Winter tailoring",
      "Check the invitation before buying a suit. Match trousers to the jacket’s fabric and dye lot.",
      "Navy wool suit jacket",
      "Matching navy suit trousers",
      "Burgundy silk tie",
    ),
  ],
};
const offDuty: Collection = {
  name: "Tailored classics",
  looks: [
    outfit(
      "City layers",
      "A short jacket leaves the line of the trouser visible. Knit ribbing adds texture to an otherwise simple palette.",
      "Black cropped jacket",
      "Cream ribbed sweater",
      "Pleated beige trousers",
    ),
    outfit(
      "Weekend layers",
      "Pair the longer coat with a fine base layer and a shoe with a slim profile.",
      "Camel wool coat",
      "Chocolate turtleneck sweater",
      "Brown leather loafers",
    ),
  ],
};
const street: Collection = {
  name: "Streetwear",
  looks: [
    outfit(
      "Boxy layers",
      "Use a cropped jacket to balance a wide leg. Check the trouser hem with your usual sneaker height.",
      "Boxy cotton work jacket",
      "Wide leg cargo pants",
      "Low profile sneakers",
    ),
    outfit(
      "Tonal layers",
      "Keep the tee close in tone to the hoodie and vary the weight of each fabric.",
      "Charcoal zip hoodie",
      "Washed grey t-shirt",
      "Black straight leg jeans",
    ),
  ],
};
const dateNight: Collection = {
  name: "Date night",
  occasion: "Date Night",
  looks: [
    outfit(
      "After sunset",
      "Try a fluid fabric with a structured layer. A flat shoe can handle a walk between venues.",
      "Black satin slip dress",
      "Cropped dark cardigan",
      "Leather ballet flats",
    ),
    outfit(
      "Dinner separates",
      "A textured jacket works with a soft shirt. Reuse shoes before allocating the budget to another pair.",
      "Brown corduroy blazer",
      "Cream poplin shirt",
      "Dark straight leg trousers",
    ),
  ],
};

export const collectionByPath: Record<string, Collection> = {
  "/occasions/christmas-party-outfits": holiday,
  "/occasions/new-years-eve-outfits": newYear,
  "/occasions/office-holiday-party-outfits": office,
  "/occasions/christmas-dinner-outfits": dinner,
  "/occasions/winter-wedding-guest-outfits": wedding,
  "/styles/old-money": offDuty,
  "/styles/streetwear": street,
  "/styles/quiet-luxury": offDuty,
};
export const wardrobeEdits = [offDuty, street, holiday, dateNight];
export const occasionEdits = [
  holiday,
  newYear,
  office,
  dinner,
  wedding,
  dateNight,
];
