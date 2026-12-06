import { eventPhotos } from "./event-photos";
import type { imageDescriptions } from "./seo/editorial/types";

type Occasion = {
  title: string;
  month: number;
  day: number | ((year: number) => number);
  image: keyof typeof imageDescriptions;
  idea: string;
  href: string;
  action: string;
};

export const invitationLooks = [
  {
    title: "Wedding guest outfits",
    photo: eventPhotos.wedding,
    idea: "For a garden ceremony, try a raspberry dress with block heels or a sage suit with leather loafers. Both pairs of shoes will make the walk across the lawn easier.",
    action: "Plan a wedding guest look",
    brief: "Garden wedding guest outfit inspired by a raspberry dress or a sage suit, with shoes that work on grass.",
  },
  {
    title: "Cocktail party outfits",
    photo: eventPhotos.cocktail,
    idea: "For a dressy evening, let a silver dress catch the light beside a black tuxedo. If the invitation says cocktail, a dark suit and polished shoes also work.",
    action: "Plan a cocktail party look",
    brief: "Cocktail party outfit inspired by a silver dress or a dark suit, with polished black shoes.",
  },
  {
    title: "Birthday dinner outfits",
    photo: eventPhotos.birthday,
    idea: "For dinner with friends, pair teal with gold jewelry or wear a rust jacket with dark trousers. The warm and cool colors sit well together in a birthday photo.",
    action: "Plan a birthday dinner look",
    brief: "Birthday dinner outfit inspired by teal with gold jewelry or a rust jacket with dark trousers.",
  },
];

// Use the celebration date itself, including years when a public day off falls
// on a different day. US observances follow timeanddate.com/holidays/us/.
function nthWeekday(year: number, month: number, weekday: number, nth: number) {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return 1 + ((weekday - firstWeekday + 7) % 7) + (nth - 1) * 7;
}

const occasions: Occasion[] = [
  {
    title: "Christmas dinner outfits",
    month: 12,
    day: 25,
    image: "holiday-party",
    idea: "For dinner at a restaurant, pair a burgundy velvet dress with black ankle boots. If you already own the boots, put the budget toward a dress you can wear again with a cardigan.",
    href: "/occasions/christmas-dinner-outfits",
    action: "Plan a Christmas dinner look",
  },
  {
    title: "New Year’s Eve party outfits",
    month: 12,
    day: 31,
    image: "after-dark",
    idea: "Pair a champagne sequin dress with a plain clutch and flats you can dance in. With shoes and bag covered, a $150 budget leaves room for the dress and delivery.",
    href: "/guides/new-years-eve-outfits-under-150",
    action: "Explore New Year’s Eve looks under $150",
  },
  {
    title: "Valentine’s Day date-night outfits",
    month: 2,
    day: 14,
    image: "winter-wedding",
    idea: "Try an olive satin midi with your own long coat and low boots for the walk to dinner. On a $100 budget, set aside $15 for delivery and cap the dress at $85.",
    href: "/outfits/under-100",
    action: "Build a date-night look under $100",
  },
  {
    title: "St. Patrick’s Day outfits",
    month: 3,
    day: 17,
    image: "off-duty",
    idea: "Thread a green scarf through the collar of a jacket you already wear. A cream knit, loose trousers and broken-in shoes make an easy outfit for a parade.",
    href: "/styles/old-money",
    action: "Style the jacket and knit",
  },
  {
    title: "Mother’s Day brunch outfits",
    month: 5,
    day: (year) => nthWeekday(year, 5, 0, 2),
    image: "fitting-after",
    idea: "For a US Mother’s Day brunch, button a soft cardigan over a camisole and add pleated trousers and loafers. Borrow the trousers from your work wardrobe and save the shopping budget for the cardigan.",
    href: "/guides/build-a-complete-outfit-on-a-budget",
    action: "Plan a brunch outfit around your closet",
  },
  {
    title: "Fourth of July picnic outfits",
    month: 7,
    day: 4,
    image: "fitting-before",
    idea: "Start with a white tee, denim shorts and washable sneakers for a US Fourth of July picnic. Pack the button-down shirt you own as a layer for the fireworks.",
    href: "/outfit-budget-calculator",
    action: "Budget for a picnic outfit",
  },
  {
    title: "Labor Day weekend outfits",
    month: 9,
    day: (year) => nthWeekday(year, 9, 1, 1),
    image: "off-duty",
    idea: "Take a boxy jacket to a US Labor Day cookout for when the temperature drops. Wear your usual jeans and canvas shoes, then use a $50 cap if you need the jacket.",
    href: "/outfit-budget-calculator",
    action: "Set a weekend outfit budget",
  },
  {
    title: "Halloween party outfits",
    month: 10,
    day: 31,
    image: "after-dark",
    idea: "Turn a sequin top and the black trousers in your closet into a disco costume. Keep the shoes comfortable and look for a secondhand belt to finish the outfit.",
    href: "/outfits/under-100",
    action: "Build a party look under $100",
  },
  {
    title: "Thanksgiving dinner outfits",
    month: 11,
    day: (year) => nthWeekday(year, 11, 4, 4),
    image: "winter-edit",
    idea: "For US Thanksgiving, wear a soft turtleneck and wide-leg trousers under a camel coat. If you own the trousers and coat, put the budget toward a knit you’ll wear again.",
    href: "/guides/build-a-complete-outfit-on-a-budget",
    action: "Budget for a Thanksgiving look",
  },
];

export function upcomingOccasions(today = new Date()) {
  const year = today.getUTCFullYear();
  const todayIso = today.toISOString().slice(0, 10);
  return [year, year + 1]
    .flatMap((calendarYear) =>
      occasions.map((occasion) => {
        const day =
          typeof occasion.day === "number"
            ? occasion.day
            : occasion.day(calendarYear);
        const date = new Date(Date.UTC(calendarYear, occasion.month - 1, day))
          .toISOString()
          .slice(0, 10);
        return { ...occasion, date };
      }),
    )
    .filter((occasion) => occasion.date >= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
}
