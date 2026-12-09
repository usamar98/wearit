import { createHash } from "node:crypto";
import { z } from "zod";
import { storeBrandUpload } from "@/lib/brands/asset-upload";
import { importMerchantPage, MerchantImportError, merchantUrl } from "@/lib/brands/merchant-import";
import { brandError, limitBrandWrite, readBrandJson, requireBrandWriter } from "@/lib/brands/server";
import { brandGrowth } from "@/lib/growth/brands";
import { PlatformError, verifyOrigin } from "@/lib/platform/server";

const inputSchema = z.object({ url: z.string().trim().min(1).max(1000), permission: z.literal(true) });
type Db = Awaited<ReturnType<typeof requireBrandWriter>>["db"];

function productIdFor(workspace: string, source: URL) {
  const hex = createHash("sha256").update(workspace + "\nmerchant-product\n" + source.href).digest("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), "8" + hex.slice(13, 16), "a" + hex.slice(17, 20), hex.slice(20, 32)].join("-");
}

async function existingProduct(db: Db, workspace: string, productId: string) {
  const { data: product, error } = await db.from("brand_products").select("asset_id")
    .eq("workspace_id", workspace).eq("id", productId).maybeSingle();
  if (error) throw error;
  if (!product) return null;
  const { data: asset, error: assetError } = await db.from("brand_assets")
    .select("id,name,kind,approved,mime,metadata").eq("workspace_id", workspace)
    .eq("id", product.asset_id).eq("kind", "product").eq("approved", true).maybeSingle();
  if (assetError) throw assetError;
  if (!asset) throw new PlatformError(409, "This saved product needs an approved photo. Choose or upload a photo from your library.");
  return { asset, productId };
}

export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const workspace = new URL(request.url).searchParams.get("workspace") || "";
    const { db, user } = await requireBrandWriter(workspace);
    const input = inputSchema.parse(await readBrandJson(request, 4096));
    await limitBrandWrite(db, workspace, user.id);
    const source = merchantUrl(input.url);
    const productId = productIdFor(workspace, source);
    const existing = await existingProduct(db, workspace, productId);
    if (existing) return Response.json(existing);

    const remote = await importMerchantPage(source.href);
    const photo = await storeBrandUpload(db, workspace, user.id, "product", remote.name, remote.bytes);
    const saved = await db.from("brand_products").insert({
      id: productId, workspace_id: workspace, asset_id: photo.asset.id, name: remote.name, product_url: source.href,
    });
    if (saved.error) {
      // Another import may have saved the same URL while this photo was downloading.
      const removed = await db.from("brand_assets").delete().eq("workspace_id", workspace).eq("id", photo.asset.id);
      if (!removed.error) await db.storage.from("brand-media").remove([photo.path]);
      if (saved.error.code === "23505") {
        const winner = await existingProduct(db, workspace, productId);
        if (winner) return Response.json(winner);
      }
      throw saved.error;
    }
    await brandGrowth("brand_product_uploaded", photo.asset.id);
    return Response.json({ asset: photo.asset, productId }, { status: 201 });
  } catch (error) {
    return brandError(error instanceof MerchantImportError ? new PlatformError(422, error.message) : error);
  }
}
