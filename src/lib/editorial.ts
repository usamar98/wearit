export const occasions = [
  {
    slug: "occasions/christmas-party-outfits",
    name: "Christmas Party",
    image: "holiday-party",
    detail: "Velvet, silk & a little drama",
    alt: "Burgundy velvet party dress in a softly lit room",
  },
  {
    slug: "occasions/new-years-eve-outfits",
    name: "New Year’s Eve",
    image: "after-dark",
    detail: "Made for the countdown",
    alt: "Champagne sequin dress at a softly lit evening bar",
  },
  {
    slug: "occasions/winter-wedding-guest-outfits",
    name: "Winter Wedding",
    image: "winter-wedding",
    detail: "Cold-weather guest dressing",
    alt: "Olive satin wedding guest dress in a winter garden",
  },
  {
    slug: "styles/old-money",
    name: "Everyday Classics",
    image: "off-duty",
    detail: "The off-duty wardrobe",
    alt: "Tailored black jacket and cream knit on a city sidewalk",
  },
] as const;

export const editorialStories = [
  {
    name: "The city coat",
    season: "The winter edit",
    image: "winter-edit",
    alt: "A camel wool coat with a burgundy handbag on a sunlit city street",
    note: "An oversized wool coat, a fine dark knit and a burgundy bag. The interest comes from texture and a single warm accent.",
    pieces: [
      "camel wool coat",
      "chocolate turtleneck sweater",
      "burgundy leather bag",
    ],
  },
  {
    name: "After dark",
    season: "The party edit",
    image: "after-dark",
    alt: occasions[1].alt,
    note: "Let the sequins catch the light. Pair a softly draped dress with a plain evening bag and a shoe you can dance in.",
    pieces: [
      "champagne sequin dress",
      "minimal evening bag",
      "black party flats",
    ],
  },
  {
    name: "Off the clock",
    season: "The weekend edit",
    image: "off-duty",
    alt: occasions[3].alt,
    note: "A short black jacket balances a chunky cream knit. Leave the trousers relaxed and finish with simple shoes.",
    pieces: [
      "black cropped jacket",
      "cream ribbed sweater",
      "beige wool trousers",
    ],
  },
] as const;
