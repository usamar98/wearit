import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AcquisitionTool } from "@/components/acquisition/AcquisitionTool";
import { InfoContent } from "@/components/seo/InfoContent";
import { Structured, type Crumb } from "@/components/seo/structured";
import {
  catalogue,
  cardPath,
  hubFor,
  hubs,
  info,
  keyPages,
  publicPages,
  publishedEntries,
} from "@/lib/seo/registry";
import { publicMetadata } from "@/lib/seo/metadata";
import "./journal.css";

type Props = { params: Promise<{ publicPage: string[] }> };
const toPath = (parts: string[]) => "/" + parts.join("/");
export const dynamicParams = false;
export function generateStaticParams() {
  return [...publicPages.keys()]
    .filter((path) => !(path in keyPages))
    .map((p) => ({ publicPage: p.slice(1).split("/") }));
}
export async function generateMetadata({ params }: Props) {
  return publicMetadata(toPath((await params).publicPage));
}
export default async function PublicPage({ params }: Props) {
  const path = toPath((await params).publicPage);
  const page = publicPages.get(path);
  if (!page) notFound();
  const entry = catalogue.get(path),
    hub = hubs[path as keyof typeof hubs],
    section = entry ? hubFor(entry.kind) : null;
  const crumbs: Crumb[] = [
    { path: "/", label: "Home" },
    ...(section ? [{ path: section[0], label: section[1].title }] : []),
    { path, label: entry?.h1 || page.title },
  ];
  const related =
    entry?.related
      .filter((href) => publicPages.has(href) && href !== path)
      .slice(0, 4) ?? [];
  return (
    <article className="page-shell seo-journal">
      <Structured path={path} crumbs={crumbs} />
      <nav aria-label="Breadcrumb" className="seo-crumbs">
        <ol>
          {crumbs.map((c, i) => (
            <li key={c.path}>
              {i === crumbs.length - 1 ? (
                <span aria-current="page">{c.label}</span>
              ) : (
                <Link href={c.path}>{c.label}</Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <header className="journal-heading">
        <div>
          <p className="eyebrow">{section?.[1].title || "WearBrief journal"}</p>
          <h1>{entry?.h1 || page.title}</h1>
          <p>{entry?.intro || page.description}</p>
          {entry?.kind === "article" && (
            <p className="journal-date">
              By <Link href="/about">WearBrief</Link> · Updated{" "}
              <time dateTime={entry.updated}>
                {new Intl.DateTimeFormat("en-US", {
                  dateStyle: "long",
                  timeZone: "UTC",
                }).format(new Date(entry.updated + "T00:00:00Z"))}
              </time>
            </p>
          )}
          {entry && (
            <a
              className="button"
              href={entry.kind === "article" ? "#reading" : "#use-tool"}
            >
              {entry.kind === "article"
                ? "Read the guide"
                : entry.kind === "tool"
                  ? "Open the tool"
                  : "Plan this look"}
            </a>
          )}
        </div>
        <figure>
          <Image
            src={"/editorial/" + page.image + ".webp"}
            alt={entry?.alt || editorialAlt[page.image]}
            fill
            sizes="(max-width: 760px) 100vw, 38vw"
            loading="eager"
            fetchPriority="high"
          />
          <figcaption>AI-generated editorial illustration</figcaption>
        </figure>
      </header>
      {entry && (
        <>
          {entry.kind !== "article" && (
            <section
              id="use-tool"
              className="journal-tool"
              aria-label="Interactive fashion tool"
            >
              <AcquisitionTool path={entry.path} />
            </section>
          )}
          <div className="editorial-prose" id="reading">
            {entry.sections.map((s) => (
              <section key={s.title}>
                <h2>{s.title}</h2>
                <p>{s.text}</p>
              </section>
            ))}
            <Link href={entry.action.href} className="button">
              {entry.action.label}
            </Link>
          </div>
          <section className="journal-faq">
            <h2>
              Questions about this{" "}
              {entry.kind === "article" ? "guide" : "look or tool"}
            </h2>
            {entry.faqs.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </section>
          <section className="journal-links">
            <h2>Continue exploring</h2>
            {related.map((href) => (
              <Link key={href} href={href}>
                {publicPages.get(href)!.title}
              </Link>
            ))}
            <a href={cardPath(path, "pin")} download>
              Download the vertical style card
            </a>
          </section>
        </>
      )}
      {hub && (
        <section className="hub-grid" aria-label={hub.title}>
          {publishedEntries
            .filter((e) => e.kind === hub.kind)
            .map((e) => (
              <Link key={e.path} href={e.path}>
                <div className="hub-photo">
                  <Image
                    src={"/editorial/" + e.image + ".webp"}
                    alt={e.alt}
                    fill
                    sizes="(max-width:700px) 48vw, 25vw"
                  />
                </div>
                <h2>{e.h1}</h2>
                <p>{e.description}</p>
              </Link>
            ))}
        </section>
      )}
      {Object.hasOwn(info, path) && <InfoContent path={path} />}
    </article>
  );
}
const editorialAlt: Record<string, string> = {
  "winter-edit": "A camel coat on a city street",
  "holiday-party": "A burgundy velvet party dress",
  "off-duty": "A black jacket over a cream knit",
  "after-dark": "A champagne evening dress",
  "fitting-after": "Illustrative fitting with a burgundy cardigan",
};
