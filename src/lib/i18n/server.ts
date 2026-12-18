import { cache } from "react";
import { headers, cookies } from "next/headers";
import {
  isLocale,
  localeCookie,
  preferredLocale,
  translator,
  type Locale,
  type Messages,
} from "./locales";

const dictionaries = {
  en: async () => ({}),
  de: async () => (await import("./de.json")).default,
  es: async () => (await import("./es.json")).default,
  it: async () => (await import("./it.json")).default,
  fr: async () => (await import("./fr.json")).default,
} satisfies Record<Locale, () => Promise<Messages>>;

export const getLocale = cache(async () => {
  const request = await headers();
  const explicit = request.get("x-wearbrief-locale");
  const locale = isLocale(explicit)
    ? explicit
    : preferredLocale(
        (await cookies()).get(localeCookie)?.value,
        request.get("accept-language"),
      );
  const messages = await dictionaries[locale]();
  return { locale, messages, t: translator(messages) };
});
