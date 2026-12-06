import { eventPhotos } from "./event-photos";

export const eventLooks = [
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
] as const;
