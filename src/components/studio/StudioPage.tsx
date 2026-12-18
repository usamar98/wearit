import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import { adminDb, authConfigured, userDb } from "@/lib/platform/server";
import type {
  StudioProject,
  StudioSession,
  StudioView,
} from "@/lib/brands/fashion-studio";
import { BusinessPricing } from "@/components/brands/BusinessPricing";
import { StudioShell } from "./StudioShell";
import { Explore, ProjectShelf } from "./Explore";
import { Create } from "./Create";

export type StudioQuery = Record<string, string | string[] | undefined>;
type Member = {
  workspace_id: string;
  role: string;
  brand_workspaces: { name: string };
};
type Row = Pick<StudioProject, "id" | "name" | "product"> & {
  brief: { sourceAssetId?: string } | null;
};
const guest: StudioSession = {
  signedIn: false,
  workspace: "",
  canEdit: false,
  memberships: [],
  projects: [],
  more: false,
};

async function loadStudio(
  requested: string,
  campaign: string,
  page: number,
  take: number,
): Promise<StudioSession | null> {
  const jar = await cookies();
  if (!authConfigured() || !jar.getAll().some((c) => c.name.startsWith("sb-")))
    return guest;
  const auth = await userDb();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) return guest;
  const db = adminDb();
  const rows = await db
    .from("brand_members")
    .select("workspace_id,role,brand_workspaces!inner(name)")
    .eq("user_id", user.id)
    .order("workspace_id");
  if (rows.error) throw rows.error;
  const members = (rows.data || []) as unknown as Member[];
  const member = requested
    ? members.find((m) => m.workspace_id === requested)
    : (members.find((m) => m.role === "owner") ??
      members.find((m) => m.role === "editor") ??
      members[0]);
  if (!member && (requested || campaign)) return null;
  const session: StudioSession = {
    ...guest,
    signedIn: true,
    workspace: member?.workspace_id || "",
    canEdit: member?.role !== "viewer",
    memberships: members.map((m) => ({
      id: m.workspace_id,
      name: m.brand_workspaces.name,
    })),
  };
  if (!member) return session;
  // Authorize the requested workspace before resolving any project or storage references.
  const projects = db
    .from("brand_campaigns")
    .select("id,name,brief,product:brand_products(id,name,asset_id)")
    .eq("workspace_id", session.workspace);
  const result = await (campaign
    ? projects.eq("id", campaign).limit(1)
    : projects
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * take, page * take));
  if (result.error) throw result.error;
  const records = (result.data || []) as unknown as Row[];
  if (campaign && !records.length) return null;
  session.more = records.length > take;
  session.projects = records
    .slice(0, take)
    .map(({ id, name, product, brief }) => ({
      id,
      name:
        product && name === product.name + " campaign" ? product.name : name,
      product,
      cover:
        z.uuid().safeParse(brief?.sourceAssetId).data ||
        product?.asset_id ||
        null,
    }));
  return session;
}

export async function StudioPage({ query }: { query: StudioQuery }) {
  const param = (name: string) =>
    typeof query[name] === "string" ? query[name] : "";
  const requested = param("workspace"),
    id = param("campaign"),
    source = param("source");
  if (
    [requested, id, source].some(
      (value) => value && !z.uuid().safeParse(value).success,
    )
  )
    notFound();
  const mode = param("view");
  const view: StudioView =
    mode === "photo" ||
    mode === "video" ||
    mode === "projects" ||
    mode === "ugc" ||
    mode === "campaign"
      ? mode
      : id || param("new") === "1"
        ? "photo"
        : "explore";
  const projectId = view === "projects" || view === "explore" ? "" : id;
  const page =
    view === "projects"
      ? Math.min(10000, Math.max(1, parseInt(param("page"), 10) || 1))
      : 1;
  const session = await loadStudio(
    requested,
    projectId,
    page,
    view === "projects" ? 18 : 6,
  ).catch(() => ({ ...guest, unavailable: true }));
  if (!session) notFound();
  const project = projectId ? session.projects[0] : undefined;
  const preset = param("preset").slice(0, 48);
  return (
    <StudioShell
      key={[session.workspace, projectId, source].join("/")}
      session={session}
      view={view}
      preset={preset}
      projectId={projectId}
      source={source}
    >
      {view === "explore" ? (
        <>
          <Explore session={session} />
          {!session.signedIn && <BusinessPricing />}
        </>
      ) : view === "projects" ? (
        <ProjectShelf session={session} page={page} />
      ) : (
        <Create
          key={[session.workspace, projectId, view, preset, source].join("/")}
          session={session}
          mode={view}
          project={project}
          preset={preset}
          source={source}
        />
      )}
    </StudioShell>
  );
}
