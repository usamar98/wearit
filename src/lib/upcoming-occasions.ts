import { eventPhotos } from "./event-photos";
import { evergreenLooks, seasonalLooks, type EventLook } from "./event-looks";

type Occasion = {
  id: keyof typeof seasonalLooks;
  title: string;
  month: number;
  day: number | ((year: number) => number);
  idea: string;
  href: string;
  action: string;
};

export type HeroLook = Pick<EventLook, "id" | "name" | "photo" | "note" | "pieces"> & {
  date?: string;
  displayDate?: string;
};
export type DatedOccasion = Omit<Occasion, "month" | "day"> & {
  photo: EventLook["photo"];
  date: string;
  displayDate: string;
};

const dateLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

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
    id: "christmas",
    title: "Christmas dinner outfits",
    month: 12,
    day: 25,
    idea: "A burgundy velvet dress and a forest-green sweater with charcoal trousers bring festive color to dinner. Start with the trousers or boots you already own, then budget for the dress or knit.",
    href: "/occasions/christmas-dinner-outfits",
    action: "Plan a Christmas dinner look",
  },
  {
    id: "new-year",
    title: "New Year’s Eve party outfits",
    month: 12,
    day: 31,
    idea: "Try a champagne sequin dress for one look and a midnight-blue dinner jacket with black trousers for the other. Wear evening shoes you already own and put the $150 budget toward the piece you’re missing.",
    href: "/guides/new-years-eve-outfits-under-150",
    action: "Explore New Year’s Eve looks under $150",
  },
  {
    id: "valentine",
    title: "Valentine’s Day date-night outfits",
    month: 2,
    day: 14,
    idea: "For dinner by candlelight, try a rose silk midi or a charcoal blazer over a black turtleneck. If you can reuse your coat and shoes, an $85 cap for the missing piece leaves $15 for delivery on a $100 budget.",
    href: "/outfits/under-100",
    action: "Build a date-night look under $100",
  },
  {
    id: "st-patrick",
    title: "St. Patrick’s Day outfits",
    month: 3,
    day: 17,
    idea: "For the parade, wear a forest-green scarf with your usual coat or layer an olive jacket over a cream knit. Finish either outfit with shoes you’ve already broken in for the walk.",
    href: "/styles/old-money",
    action: "Style the jacket and knit",
  },
  {
    id: "mothers-day",
    title: "Mother’s Day brunch outfits",
    month: 5,
    day: (year) => nthWeekday(year, 5, 0, 2),
    idea: "For a US Mother’s Day brunch, pick up the blue of a floral dress in a light blue linen shirt. Beige trousers from your work wardrobe go with the shirt and leave room in the budget for loafers if you need them.",
    href: "/guides/build-a-complete-outfit-on-a-budget",
    action: "Plan a brunch outfit around your closet",
  },
  {
    id: "fourth-of-july",
    title: "Fourth of July picnic outfits",
    month: 7,
    day: 4,
    idea: "Pack a picnic in red gingham and light jeans, or wear a navy chambray shirt with cream shorts. For the US Fourth of July fireworks, bring a layer you can sit on once the grass cools.",
    href: "/outfit-budget-calculator",
    action: "Budget for a picnic outfit",
  },
  {
    id: "labor-day",
    title: "Labor Day weekend outfits",
    month: 9,
    day: (year) => nthWeekday(year, 9, 1, 1),
    idea: "For a US Labor Day cookout, layer a chambray shirt over a white tee or take a denim jacket to wear with gingham when the sun goes down. Set a $50 cap if you need another layer.",
    href: "/outfit-budget-calculator",
    action: "Set a weekend outfit budget",
  },
  {
    id: "halloween",
    title: "Halloween party outfits",
    month: 10,
    day: 31,
    idea: "Build a disco duo around a silver jumpsuit and a plum velvet suit. To keep a Halloween look under $100, wear your own dance shoes and look for the jumpsuit or jacket secondhand.",
    href: "/outfits/under-100",
    action: "Build a party look under $100",
  },
  {
    id: "thanksgiving",
    title: "Thanksgiving dinner outfits",
    month: 11,
    day: (year) => nthWeekday(year, 11, 4, 4),
    idea: "For US Thanksgiving dinner, pair a camel cardigan with a chocolate pleated skirt, or tuck a burnt-orange knit shirt into brown chinos. Use your own loafers and put the budget toward the knit you’ll wear through winter.",
    href: "/guides/build-a-complete-outfit-on-a-budget",
    action: "Budget for a Thanksgiving look",
  },
];

function occasionDate(year: number, month: number, day: Occasion["day"]) {
  const calendarDay = typeof day === "number" ? day : day(year);
  return new Date(Date.UTC(year, month - 1, calendarDay));
}

function heroLook({ id, name, photo, note, pieces }: EventLook): HeroLook {
  return { id, name, photo, note, pieces };
}

export function homepageOccasions(today = new Date()) {
  const year = today.getUTCFullYear();
  const startOfToday = Date.UTC(year, today.getUTCMonth(), today.getUTCDate());
  const upcoming: DatedOccasion[] = occasions
    .map(({ month, day, ...occasion }) => {
      let date = occasionDate(year, month, day);
      if (date.getTime() < startOfToday) {
        date = occasionDate(year + 1, month, day);
      }
      return {
        ...occasion,
        photo: seasonalLooks[occasion.id].photo,
        date: date.toISOString().slice(0, 10),
        displayDate: dateLabel.format(date),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const datedLooks = upcoming
    .filter(
      ({ id }, position) =>
        position === 0 || id === "christmas" || id === "new-year",
    )
    .map(({ id, date, displayDate }) => ({
      ...heroLook(seasonalLooks[id]),
      date,
      displayDate,
    }));
  const looks = [...datedLooks, ...evergreenLooks.map(heroLook)];
  return { calendar: upcoming.slice(0, 3), looks };
}
