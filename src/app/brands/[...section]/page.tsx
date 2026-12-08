import { notFound } from "next/navigation";
import type { Metadata } from "next";
import BrandWorkspace, {
  privateBrandRoute,
} from "@/components/brands/BrandWorkspace";
import { brandMetadata, brandResource } from "@/lib/brands/marketing";
import { BrandResourcePage } from "@/components/brands/BrandResourcePage";
import { WorkspaceTransition } from "@/components/brands/WorkspaceTransition";
type Props = {
  params: Promise<{ section: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = "/brands/" + (await params).section.join("/");
  return brandResource(path)
    ? brandMetadata(path)
    : {
        title: "Private brand workspace",
        referrer: path === "/brands/billing" ? "same-origin" : "no-referrer",
        robots: { index: false, follow: false },
        alternates: { canonical: null },
      };
}
export default async function Page({ params, searchParams }: Props) {
  const path = (await params).section.join("/"),
    resource = brandResource("/brands/" + path);
  if (resource) return <BrandResourcePage resource={resource} />;
  if (!privateBrandRoute(path)) notFound();
  return <WorkspaceTransition><BrandWorkspace path={path} query={await searchParams} /></WorkspaceTransition>;
}
