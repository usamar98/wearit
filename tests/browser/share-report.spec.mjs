import { expect, test } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { alice } from "../platform-fixture.mjs";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("a private shared look can be reported without placing its token in the referrer", async ({page}) => {
  const fixture = await startMerchantFixture();
  try {
    const token = randomBytes(32).toString("base64url");
    const digest = createHash("sha256").update(token).digest("hex");
    const snapshot = JSON.stringify([{ name:"Local winter edit", products:[], resultId:null }]);
    await fixture.db.query("insert into share_links(user_id,token_hash,snapshot,kind) values ($1,$2,$3,'look')",[alice,digest,snapshot]);
    const opened = await page.goto(fixture.origin+"/share/"+token);
    expect(opened.headers()["referrer-policy"]).toBe("no-referrer");
    await expect(page.getByRole("heading",{name:"Local winter edit"}).first()).toBeVisible();
    const sent = page.waitForRequest(request=>request.method()==="POST" && request.url()===fixture.origin+"/api/account/report");
    await page.getByRole("button",{name:"Report this look"}).click();
    const request = await sent;
    expect(await request.headerValue("origin")).toBe(fixture.origin);
    expect(await request.headerValue("referer")).toBe(fixture.origin+"/");
    await expect(page.getByText("Your report was received.", {exact:true})).toBeVisible();
    expect((await fixture.db.query("select count(*)::int as n from share_reports")).rows[0].n).toBe(1);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
