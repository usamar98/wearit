import { eventPhotos } from "./event-photos";

export type EventLook = {
  name: string;
  photo: { src: string; alt: string };
  note: string;
  pieces: readonly string[];
};

export const evergreenLooks = [
  {
    name: "Garden wedding",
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
    name: "Cocktail party",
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
    name: "Birthday dinner",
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
    name: "Christmas dinner",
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
    name: "New Year’s Eve party",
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
    name: "Valentine’s Day dinner",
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
    name: "St. Patrick’s Day parade",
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
    name: "Mother’s Day brunch",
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
    name: "Fourth of July picnic",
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
    name: "Labor Day cookout",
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
    name: "Halloween disco party",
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
    name: "Thanksgiving dinner",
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
