import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import { guides } from "@/lib/guides";
import "./guide.css";

type Props = { params: Promise<{ guide: string }> };
export function generateStaticParams() {
  return Object.keys(guides).map((guide) => ({ guide }));
}
export const dynamicParams = false;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guide } = await params;
  const entry = guides[guide];
  if (!entry) return {};
  return {
    title: entry.title,
    description: entry.intro,
    alternates: { canonical: "/" + guide },
    openGraph: {
      title: entry.title,
      description: entry.intro,
      images: ["/editorial/" + entry.image + ".webp"],
    },
  };
}
export default async function GuidePage({ params }: Props) {
  const { guide } = await params;
  const g = guides[guide];
  if (!g) notFound();
  return (
    <article className="page-shell guide-page">
      <div className="guide-top">
        <div>
          <p className="eyebrow">{g.group}</p>
          <h1>{g.title}</h1>
          <p>{g.intro}</p>
          <Link className="button" href={g.target}>
            {g.action}
          </Link>
        </div>
        <div className="guide-image">
          <Image
            src={"/editorial/" + g.image + ".webp"}
            fill
            sizes="(max-width:760px) 100vw, 35vw"
            alt={g.title + " editorial inspiration"}
            priority
          />
        </div>
      </div>
      <div className="guide-advice">
        {g.advice.map(([title, body]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{body}</p>
          </section>
        ))}
      </div>
      <div className="guide-queries">
        <h2>Search the pieces</h2>
        <div>
          {g.queries.map((q) => (
            <Link
              className="button secondary"
              href={"/discover?q=" + encodeURIComponent(q)}
              key={q}
            >
              <Search size={15} />
              {q}
            </Link>
          ))}
        </div>
      </div>
      <nav className="guide-related" aria-label="More styling guides">
        <h2>More from the journal</h2>
        {Object.entries(guides)
          .filter(([key]) => key !== guide)
          .map(([key, g]) => (
            <Link key={key} href={"/" + key}>
              {g.title}
            </Link>
          ))}
      </nav>
    </article>
  );
}
