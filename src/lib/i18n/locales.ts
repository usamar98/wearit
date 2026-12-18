export const languages = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
  it: "Italiano",
} as const;
export type Locale = keyof typeof languages;
export const localeCookie = "wb-locale";
export const localeAge = 365 * 24 * 60 * 60;
export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && Object.hasOwn(languages, value);
}
export function preferredLocale(
  cookie?: string,
  accept?: string | null,
): Locale {
  if (isLocale(cookie)) return cookie;
  const choices = (accept || "")
    .split(",")
    .map((entry) => {
      const [tag, weight] = entry
        .trim()
        .toLowerCase()
        .split(/\s*;\s*q=/);
      return {
        lang: tag.split("-")[0],
        q: weight === undefined ? 1 : Number(weight),
      };
    })
    .filter(({ q }) => q > 0 && q <= 1)
    .sort((a, b) => b.q - a.q);
  for (const { lang } of choices) if (isLocale(lang)) return lang;
  return "en";
}

export type Messages = Record<string, string>;
export function translator(messages: Messages) {
  return (key: string, values?: Record<string, string | number>) => {
    const text = Object.hasOwn(messages, key) ? messages[key] : key;
    return values
      ? text.replace(/\{(\w+)\}/g, (part, k) => String(values[k] ?? part))
      : text;
  };
}
