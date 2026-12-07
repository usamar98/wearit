import { brand } from "@/lib/site";

export const publicNavigation = [
  { href: "/brands", label: "For Brands" },
  { href: "/brands/demo", label: "Sample campaign" },
  { href: "/adradar", label: "AdRadar" },
  { href: "/brands/pricing", label: "Business pricing" },
  { href: "/personal", label: `Personal ${brand}` },
] as const;
