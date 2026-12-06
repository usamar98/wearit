export const imageDescriptions = {
  "fitting-before":
    "Front-facing editorial model wearing a plain white T-shirt",
  "fitting-after": "The editorial model wearing a buttoned burgundy cardigan",
  "winter-edit":
    "Camel double-breasted coat, dark knit and burgundy bag on a city street",
  "holiday-party": "Burgundy velvet off-the-shoulder dress in a red-lit room",
  "after-dark": "Champagne sequin evening dress in a softly lit bar",
  "winter-wedding": "Long-sleeved olive satin dress in a winter garden",
  "off-duty":
    "Black tailored jacket over a cream sweater with relaxed beige trousers",
} as const;

export type EditorialCopy = {
  path: string;
  kind: "tool" | "occasion" | "style" | "outfit" | "article";
  title: string;
  h1: string;
  description: string;
  intro: string;
  intent: string;
  image: keyof typeof imageDescriptions;
  sections: { title: string; text: string }[];
  faqs: { q: string; a: string }[];
  related: string[];
  action: { label: string; href: string };
  filters: string[];
};

export type SeoEntry = EditorialCopy & {
  alt: string;
  updated: string;
  status: "approved" | "draft";
  indexable: boolean;
};
