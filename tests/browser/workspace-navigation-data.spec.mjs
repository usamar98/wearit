import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { require as loadTs } from "tsx/cjs/api";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

const { defaultBrief } = loadTs("../../src/lib/brands/content.ts", import.meta.url);

test("dashboard pages only read their own collections after checking workspace membership", async ({ request }) => {
  const tables = [];
  const fixture = await startMerchantFixture({ onDataRead: table => tables.push(table) });
  try {
    await request.post(fixture.origin + "/auth/login", {
      form: { email: fixture.email, password: fixture.password, next: "/brands/dashboard" },
      maxRedirects: 0,
    });
    const create = await request.post(fixture.origin + "/api/brands/workspace", {
      data: { action: "create", name: "Navigation studio" },
    });
    expect(create.ok()).toBe(true);
    const { id } = await create.json();
    for (const [page, collections] of [
      ["settings", []],
      ["assets", ["brand_assets"]],
      ["brand-kit", ["brand_kits", "brand_assets"]],
      ["products", ["brand_products", "brand_assets"]],
      ["billing", ["brand_entitlements"]],
      ["studio/photography", ["brand_entitlements", "brand_kits", "brand_products", "brand_assets"]],
    ]) {
      tables.length = 0;
      const response = await request.get(fixture.origin + "/brands/" + page + "?workspace=" + id);
      expect(response.status()).toBe(200);
      expect(await response.text()).toContain("Navigation studio");
      expect(tables.toSorted(), page).toEqual(["brand_members", ...collections].toSorted());
    }
    const campaign = randomUUID(), garment = randomUUID();
    await fixture.db.query("insert into brand_products(id,workspace_id,name) values($1,$2,'Archived knit')", [garment, id]);
    await fixture.db.query("insert into brand_products(id,workspace_id,name) values($1,$2,'Unrelated catalog jacket')", [randomUUID(), id]);
    await fixture.db.query("insert into brand_campaigns(id,workspace_id,product_id,name,brief) values($1,$2,$3,'Knit edit',$4)", [campaign, id, garment, JSON.stringify(defaultBrief)]);
    for (const [path, reads, text] of [
      ["/brands/studio/image-ads", ["brand_members", "brand_entitlements", "brand_campaigns", "brand_assets", "brand_kits", "brand_campaign_designs"], "Archived knit"],
      ["/brands/studio/photography", ["brand_members", "brand_entitlements", "brand_campaigns", "brand_assets", "brand_kits"], "Nano Banana Pro"],
      ["/brands/campaigns", ["brand_members", "brand_entitlements", "brand_campaigns"], "Archived knit"],
      ["/api/brands/generate", ["brand_members", "brand_entitlements", "brand_jobs"], "generationCredits"],
    ]) {
      tables.length = 0;
      const response = await request.get(fixture.origin + path + "?" + new URLSearchParams({ workspace: id, campaign }));
      expect(response.status(), path).toBe(200);
      const contents = await response.text();
      expect(contents, path).toContain(text);
      expect(contents, path).not.toContain("Unrelated catalog jacket");
      expect(tables.toSorted(), path).toEqual(reads.toSorted());
    }
    await fixture.db.query(
      `insert into brand_assets(workspace_id,kind,name,storage_path,mime,approved,created_at)
       select $1::uuid, 'logo', 'Needle%_* ' || lpad(i::text, 3, '0'), $1::text || '/logo-' || i,
         'image/webp', true, now() - interval '2 days' + i * interval '1 second' from generate_series(1,37) i
       union all
       select $1::uuid, 'logo', 'Unrelated ' || i, $1::text || '/other-' || i,
         'image/webp', true, now() from generate_series(1,40) i
       union all
       select $1::uuid, kind, name, $1::text || '/' || name, 'image/webp', approved, now()
       from (values ('logo','NeedleABC',true), ('image','Needle%_* photograph',true),
                    ('logo','Needle%_* in review',false)) v(kind,name,approved)`, [id]
    );
    const filters = new URLSearchParams({ workspace: id, assetName: "needle%_*", assetKind: "logo", assetApproval: "approved" });
    const results = await request.get(fixture.origin + "/brands/assets?" + filters);
    expect(results.status()).toBe(200);
    const html = await results.text();
    expect(html).toContain("<h3>Needle%_* 037</h3>");
    expect(html).not.toContain("<h3>Needle%_* 001</h3>");
    for (const excluded of ["NeedleABC", "Needle%_* photograph", "Needle%_* in review", "Unrelated 1"])
      expect(html).not.toContain("<h3>" + excluded + "</h3>");
    const nextHref = html.match(/<a[^>]*href="([^"]+)"[^>]*>Next page<\/a>/)?.[1];
    expect(nextHref).toBeTruthy();
    const next = new URL(nextHref.replaceAll("&amp;", "&"), fixture.origin);
    for (const [key, value] of filters) expect(next.searchParams.get(key)).toBe(value);
    expect(next.searchParams.get("page")).toBe("2");
    const lastPage = await request.get(next.href);
    expect(lastPage.status()).toBe(200);
    const lastHtml = await lastPage.text();
    expect(lastHtml).toContain("<h3>Needle%_* 001</h3>");
    expect(lastHtml).not.toContain("<h3>Needle%_* 002</h3>");
    next.searchParams.set("page", "3");
    const stale = await request.get(next.href, { maxRedirects: 0 });
    expect(stale.status()).toBe(307);
    const first = new URL(stale.headers().location, fixture.origin);
    expect(first.searchParams.has("page")).toBe(false);
    for (const [key, value] of filters) expect(first.searchParams.get(key)).toBe(value);
    tables.length = 0;
    const other = await request.get(fixture.origin + "/brands/settings?workspace=" + randomUUID());
    expect(other.status()).toBe(404);
    expect(tables).toEqual(["brand_members"]);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
