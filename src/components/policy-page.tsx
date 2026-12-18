import Link from "next/link";
import { operator, policies } from "@/lib/policies";
import { getLocale } from "@/lib/i18n/server";
import { policyText } from "@/lib/i18n/policies";

export async function policyMetadata(name: keyof typeof policies) {
  const { locale } = await getLocale();
  return {
    title: policyText(locale, policies[name].title),
    robots: { index: false, follow: false },
  };
}

export async function PolicyPage({ name }: { name: keyof typeof policies }) {
  const { t, locale } = await getLocale();
  const page = policies[name];
  return (
    <article className="page-shell policy">
      <p className="eyebrow">{operator}</p>
      <h1>{policyText(locale, page.title)}</h1>
      <p>{policyText(locale, page.lead)}</p>
      {page.sections.map(([title, body]) => (
        <section key={title} className="mt-8 max-w-prose">
          <h2 className="mb-2 text-3xl">{policyText(locale, title)}</h2>
          <p>{policyText(locale, body)}</p>
        </section>
      ))}
      {name === "privacy" && (
        <section className="mt-6 flex flex-wrap gap-4 underline">
          <a href="https://fal.ai/docs/documentation/model-apis/media-expiration">
            {policyText(locale, "How fal handles fitting data")}
          </a>
          <a href="https://ai.google.dev/gemini-api/terms">
            {policyText(locale, "Gemini API terms")}
          </a>
        </section>
      )}
      <p className="mt-6">
        <Link href="/contact">{t("Contact support")}</Link>
      </p>
      <Link href="/account/settings" className="button secondary mt-8">
        {t("Account settings")}
      </Link>
    </article>
  );
}
