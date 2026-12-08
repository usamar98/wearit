import { z } from "zod";
import {
  adminDb,
  errorResponse,
  PlatformError,
  requireUser,
} from "@/lib/platform/server";

export async function requireBrandWorkspace(workspaceId: string) {
  const user = await requireUser();
  if (!z.uuid().safeParse(workspaceId).success)
    throw new PlatformError(400, "Choose a valid workspace.");
  const db = adminDb();
  const membership = await db
    .from("brand_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (membership.error)
    throw new PlatformError(
      503,
      "Workspace access is temporarily unavailable.",
    );
  if (!membership.data)
    throw new PlatformError(403, "You do not have access to this workspace.");
  const workspace = await db
    .from("brand_workspaces")
    .select("id,owner_id,name")
    .eq("id", workspaceId)
    .single();
  if (workspace.error || !workspace.data)
    throw new PlatformError(404, "Workspace unavailable.");
  return {
    user,
    db,
    role: membership.data.role as "owner" | "editor" | "viewer",
    workspace: workspace.data,
  };
}
export async function requireBrandWriter(workspaceId: string) {
  const context = await requireBrandWorkspace(workspaceId);
  if (context.role !== "owner" && context.role !== "editor")
    throw new PlatformError(403, "Editing access is required.");
  return context;
}
export function brandError(error: unknown) {
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return errorResponse(
      new PlatformError(
        400,
        error instanceof z.ZodError
          ? (error.issues[0]?.path.join(".") || "Input") + " is invalid."
          : "Invalid request.",
      ),
    );
  return errorResponse(error);
}
export async function readBrandJson(request: Request, limit = 192_000) {
  if (!request.headers.get("content-type")?.includes("application/json"))
    throw new PlatformError(415, "Send JSON.");
  const stream = request.body?.getReader();
  if (!stream) throw new PlatformError(400, "Missing request body.");
  let size = 0;
  const decoder = new TextDecoder();
  let body = "";
  while (true) {
    const chunk = await stream.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > limit) {
      await stream.cancel();
      throw new PlatformError(413, "Request is too large.");
    }
    body += decoder.decode(chunk.value, { stream: true });
  }
  return JSON.parse(body + decoder.decode()) as unknown;
}
export async function limitBrandWrite(
  db: ReturnType<typeof adminDb>,
  workspace: string,
  user: string,
) {
  const result = await db.rpc("brand_allow_write", {
    p_workspace: workspace,
    p_user: user,
  });
  if (result.error)
    throw new PlatformError(
      503,
      "Workspace writes are temporarily unavailable.",
    );
  if (!result.data)
    throw new PlatformError(429, "Too many changes. Try again in a minute.");
}
