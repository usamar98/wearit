import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Run inside the disposable native PostgreSQL harness. Each query opens a separate
// authenticated connection. Even an asset newly added to a design must serialize
// with deletion before that campaign can acquire approved status.
export async function assertCampaignSaveDeleteRace(query, workspace, owner) {
  const product = randomUUID();
  await query(
    "insert into brand_products(id,workspace_id,name) values('" +
      product +
      "','" +
      workspace +
      "','Coat')",
  );
  for (const first of ["approve", "delete"]) {
    const asset = randomUUID(),
      campaign = randomUUID();
    const design = JSON.stringify({
      cards: [{ title: "Launch", photo: asset }],
      videoIds: [],
      logo: null,
    });
    await query(
      "insert into brand_assets(id,workspace_id,kind,name,mime,storage_path,approved) values('" +
        asset +
        "','" +
        workspace +
        "','image','Coat','image/webp','" +
        workspace +
        "/" +
        asset +
        "',true);" +
        "insert into brand_campaigns(id,workspace_id,product_id,name,brief) values('" +
        campaign +
        "','" +
        workspace +
        "','" +
        product +
        "','Launch','{}')",
    );
    const approve =
      "select brand_save_design('" +
      workspace +
      "','" +
      campaign +
      "','" +
      owner +
      "',0,true,'" +
      design +
      "')";
    const remove =
      "select brand_detach_asset('" +
      workspace +
      "','" +
      asset +
      "','" +
      owner +
      "')";
    const session = "wearit_design_" + first;
    const leading = query(
      "set application_name='" +
        session +
        "';begin;" +
        (first === "approve" ? approve : remove) +
        ";select pg_sleep(1.5);commit;",
    );
    const follower = async () => {
      for (let i = 0; i < 30; i++) {
        if (
          (await query(
            "select exists(select 1 from pg_stat_activity where application_name='" +
              session +
              "' and wait_event='PgSleep')",
          )) === "t"
        )
          return query(first === "approve" ? remove : approve);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error(
        "Timed out waiting for overlapping campaign transactions.",
      );
    };
    const [leader, follows] = await Promise.allSettled([leading, follower()]);
    assert.equal(leader.status, "fulfilled", leader.reason?.message);
    if (first === "approve")
      assert.equal(follows.status, "fulfilled", follows.reason?.message);
    else {
      assert.equal(follows.status, "rejected");
      assert.match(follows.reason.message, /Design asset unavailable/);
    }
    assert.equal(
      await query(
        "select approved or coalesce(design::text like '%" +
          asset +
          "%',false) from brand_campaigns where id='" +
          campaign +
          "'",
      ),
      "f",
    );
  }
}
