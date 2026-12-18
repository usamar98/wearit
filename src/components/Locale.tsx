"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Globe2 } from "lucide-react";
import {
  isLocale,
  languages,
  localeAge,
  localeCookie,
  translator,
  type Locale,
  type Messages,
} from "@/lib/i18n/locales";
import s from "./locale.module.css";

const Context = createContext<{
  locale: Locale;
  t: ReturnType<typeof translator>;
}>({ locale: "en", t: translator({}) });
export function LocaleProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: Messages;
  children: ReactNode;
}) {
  const value = useMemo(
    () => ({ locale, t: translator(messages) }),
    [locale, messages],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useLocale() {
  return useContext(Context);
}

export function LanguageSelect() {
  const { t, locale } = useLocale();
  const router = useRouter();
  return (
    <label className={s.language} title={t("Language")}>
      <Globe2 size={16} aria-hidden />
      <span aria-hidden>{locale.toUpperCase()}</span>
      <select
        aria-label={t("Language")}
        value={locale}
        onChange={(e) => {
          const value = e.target.value;
          if (!isLocale(value) || value === locale) return;
          document.cookie = `${localeCookie}=${value}; Path=/; Max-Age=${localeAge}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
          if (
            location.pathname === "/" ||
            isLocale(location.pathname.slice(1))
          ) {
            location.assign(
              (value === "en" ? "/" : "/" + value) +
                location.search +
                location.hash,
            );
          } else {
            router.refresh();
          }
        }}
      >
        {Object.entries(languages).map(([id, label]) => (
          <option lang={id} key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
