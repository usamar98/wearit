import Link from "next/link";
import { operator, policies } from "@/lib/policies";
export function PolicyPage({ name }: { name: keyof typeof policies }) {
  const page = policies[name];
  return (
    <article className="page-shell policy">
      <p className="eyebrow">{operator}</p>
      <h1>{page.title}</h1>
      <p>{page.lead}</p>
      {page.sections.map(([title, body]) => (
        <section key={title} className="mt-8 max-w-prose">
          <h2 className="mb-2 text-3xl">{title}</h2>
          <p>{body}</p>
        </section>
      ))}
      {name === "privacy" && (
        <section className="mt-6 flex flex-wrap gap-4 underline">
          <a href="https://fal.ai/docs/documentation/model-apis/media-expiration">
            How fal handles fitting data
          </a>
          <a href="https://ai.google.dev/gemini-api/terms">Gemini API terms</a>
        </section>
      )}
      <p className="mt-6"><Link href="/contact">Contact support</Link></p>
      <Link href="/account/settings" className="button secondary mt-8">
        Account settings
      </Link>
    </article>
  );
}
