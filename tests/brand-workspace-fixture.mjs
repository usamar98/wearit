// Loopback-only integration fixture. The Next app still uses its regular Auth,
// PostgREST and Storage clients. No hosted services or merchant accounts are used.
import { createServer } from "node:http";
import { randomUUID, createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { PGlite } from "@electric-sql/pglite";
import { alice, schema, seedUsers } from "./platform-fixture.mjs";

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}
export async function startMerchantFixture({outfit=false,testOwnerEmail,mockProviders=false,mockMerchantPage=false,mockCopy=false,fixtureFalBudget="1",adminReporting=false,signup=false,schemaSql=schema,onDataRead}={}) {
  const db = new PGlite();
  await db.exec(schemaSql + (signup ? "" : seedUsers));
  let registered=!signup;
  let activeSession = false;
  const accountExit = { failPreflight: false, effects: [] };
  const password = randomUUID(),
    adminKey = "sb_secret_" + randomUUID(),
    publicKey = "sb_publishable_" + randomUUID();
  const email = testOwnerEmail || "buyer@example.test",
    assets = new Map(),
    signed = new Map(),
    uploads = new Map(),
    errors = [];
  const user = {
    id: alice,
    email,
    role: "authenticated",
    aud: "authenticated",
    app_metadata: { provider: "email" },
    ...(testOwnerEmail ? {
      email_confirmed_at: new Date().toISOString(),
      identities: [{provider:"google",identity_data:{email,email_verified:true}}],
    } : {}),
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  const encode = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const unsigned =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({
      sub: alice,
      aud: "authenticated",
      role: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
  const token =
    unsigned +
    "." +
    createHmac("sha256", randomUUID()).update(unsigned).digest("base64url");
  const tables = new Set([
    "app_settings",
    "outfit_saves","outfit_passes","outfit_previews","outfit_meter",
    "brand_members",
    "brand_account_closures",
    "profiles",
    "payment_fulfillments",
    "subscriptions",
    "share_links",
    "usage_events",
    "brand_workspaces",
    "brand_entitlements",
    "brand_products",
    "brand_kits",
    "brand_jobs",
    "brand_assets",
    "brand_campaigns",
    "brand_campaign_designs",
    "brand_campaign_exports",
    "brand_ad_references",
    "brand_ad_observations",
    "brand_competitors",
    "brand_competitor_snapshots",
    "brand_radar_pages","brand_generation_imports",
  ]);
  const col = (v) => {
    if (!/^[a-z_][a-z_0-9]*$/.test(v))
      throw new Error("Unknown fixture column");
    return '"' + v + '"';
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1"),
      path = url.pathname,
      method = req.method;
    res.setHeader("Access-Control-Allow-Origin", "*");
    const json = (data, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    try {
      if (path === "/auth/v1/logout" || path.startsWith("/auth/v1/admin/users/") || path.startsWith("/storage/v1/object/list/wearit-private") || path === "/storage/v1/object/wearit-private" || (path === "/rest/v1/profiles" && url.searchParams.get("select") === "stripe_customer_id"))
        accountExit.effects.push(method+" "+path);
      if (path.startsWith("/storage/v1/object/sign/") && method === "GET") {
        res.setHeader("Access-Control-Allow-Origin", "*");
        const key = path.slice("/storage/v1/object/sign/".length);
        if (
          signed.get(url.searchParams.get("token")) !== key ||
          !assets.has(key)
        )
          return json({}, 404);
        res.writeHead(200, { "Content-Type": key.endsWith(".mp4")?"video/mp4":key.endsWith(".jpg")?"image/jpeg":key.endsWith(".png")?"image/png":"image/webp",...(url.searchParams.has("download")?{"Content-Disposition":"attachment"}:{}) });
        return res.end(assets.get(key));
      }
      if (![adminKey, publicKey].includes(req.headers.apikey))
        return json({}, 401);
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      const body = () => (bytes.length ? JSON.parse(bytes.toString()) : {});
      if (method==="GET" && /^\/storage\/v1\/object\/(?:authenticated\/)?brand-media\//.test(path)) {
        const objectKey=path.replace(/^\/storage\/v1\/object\/(?:authenticated\/)?/,"");
        if (req.headers.apikey!==adminKey || !assets.has(objectKey)) return json({},404);
        res.writeHead(200,{"Content-Type":"application/octet-stream"});
        return res.end(assets.get(objectKey));
      }
      if ((path === "/auth/v1/token" || path === "/auth/v1/signup") && method === "POST") {
        const creds = body();
        if (creds.email !== email || creds.password !== password || (path.endsWith("signup") ? registered : !registered))
          return json({}, 401);
        if(path.endsWith("signup")){
          await db.query("insert into auth.users(id,raw_user_meta_data) values($1,$2)",[alice,JSON.stringify(creds.data || {})]);
          registered=true;
        }
        activeSession = true;
        return json({
          access_token: token,
          token_type: "bearer",
          expires_in: 3600,
          refresh_token: randomUUID(),
          user,
        });
      }
      if (path === "/auth/v1/recover" && method === "POST" && req.headers.apikey === publicKey)
        return json({});
      if (path === "/auth/v1/logout" && method === "POST" && activeSession && req.headers.authorization === "Bearer " + token) {
        activeSession = false;
        return json({});
      }
      if (path === "/auth/v1/user")
        return activeSession && req.headers.authorization === "Bearer " + token
          ? json(user)
          : json({}, 401);
      const ownSettingsRead = method === "GET" && activeSession && req.headers.authorization === "Bearer " + token &&
        ["/rest/v1/profiles", "/rest/v1/brand_account_closures", "/rest/v1/payment_fulfillments", "/rest/v1/subscriptions"].includes(path) &&
        url.searchParams.get("user_id") === "eq." + alice;
      const reportWorkspace = url.searchParams.get("workspace_id")?.slice(3);
      const memberDemandRead = method==="GET" && activeSession && req.headers.authorization==="Bearer "+token && path==="/rest/v1/brand_jobs"
        && url.searchParams.get("provider")==="eq.dataforseo" && reportWorkspace && /^[a-f0-9-]{36}$/i.test(reportWorkspace)
        && (await db.query("select 1 from brand_members where workspace_id=$1 and user_id=$2",[reportWorkspace,alice])).rows.length>0;
      if (req.headers.apikey !== adminKey && !ownSettingsRead && !memberDemandRead) return json({}, 403);
      if (path.startsWith("/storage/v1/object/upload/sign/brand-media/")) {
        const key = path.slice("/storage/v1/object/upload/sign/".length);
        if (method === "POST") {
          const grant = randomUUID();
          uploads.set(grant, key);
          return json({
            url: "/object/upload/sign/" + key + "?token=" + grant,
          });
        }
        const grant = url.searchParams.get("token");
        if (method !== "PUT" || uploads.get(grant) !== key || assets.has(key))
          return json({}, 403);
        assets.set(key, bytes);
        uploads.delete(grant);
        return json({ Key: key });
      }
      if (path.startsWith("/storage/v1/object/sign/") && method === "POST") {
        const key = path.slice("/storage/v1/object/sign/".length),
          signature = randomUUID();
        signed.set(signature, key);
        return json({
          signedURL: "/object/sign/" + key + "?token=" + signature,
        });
      }
      if (
        path.startsWith("/storage/v1/object/brand-media/") &&
        method === "POST"
      ) {
        const key = path.slice("/storage/v1/object/".length);
        assets.set(key, bytes);
        return json({ Key: key });
      }
      const studioRPCs = ["brand_reserve_job","brand_submit_job","brand_settle_job","brand_record_radar_page","brand_publish_generation","brand_review_output","brand_campaign_package","brand_save_campaign_plan"];
      if(outfit)studioRPCs.push("outfit_preview_claim","outfit_reserve","outfit_track");
      const rpc=path.slice("/rest/v1/rpc/".length);
      if (adminReporting && path.startsWith("/rest/v1/rpc/")) {
        if (rpc === "wearbrief_daily_visitors" || rpc === "wearit_provider_cost_summary")
          return json((await db.query("select * from public." + rpc + "()")).rows);
        if (rpc === "wearit_growth_report" || rpc === "brand_growth_report")
          return json((await db.query("select public." + rpc + "() as report")).rows[0].report);
      }
      if(path==="/rest/v1/rpc/wearit_report_share"){
        await db.query("select wearit_report_share($1)",[body().p_hash]);
        return json(null);
      }
      if(path==="/rest/v1/rpc/brand_plan_account_exit"){
        if(accountExit.failPreflight)return json({message:"Temporary database outage"},503);
        return json((await db.query("select brand_plan_account_exit($1) as result",[body().p_user])).rows[0].result);
      }
      if(path.startsWith("/rest/v1/rpc/") && (studioRPCs.includes(rpc) || rpc==="brand_save_design_variant")){
        const entries=Object.entries(body());
        const result=await db.query("select "+rpc+"("+entries.map(([k],i)=>col(k)+"=>$"+(i+1)).join(",")+") as result",entries.map(([,v])=>v!==null && typeof v==="object"?JSON.stringify(v):v));
        return json(result.rows[0].result);
      }
      if(path==="/rest/v1/rpc/brand_onboard_workspace"){
        const v=body();
        const r=await db.query("select brand_onboard_workspace($1,$2,$3,$4,$5,$6) as id",[v.p_user,v.p_key,v.p_name,v.p_business_type,v.p_output,v.p_live]);
        return json(r.rows[0].id);
      }
      if(path==="/rest/v1/rpc/brand_start_campaign"){
        const v=body();
        const r=await db.query("select brand_start_campaign($1,$2,$3,$4,$5,$6,$7) as id",[v.p_workspace,v.p_user,v.p_campaign,v.p_product,v.p_asset,v.p_name,JSON.stringify(v.p_brief)]);
        return json(r.rows[0].id);
      }
      if (path === "/rest/v1/rpc/brand_save_design") {
        const v = body();
        const result = await db.query(
          "select brand_save_design(p_workspace=>$1,p_campaign=>$2,p_user=>$3,p_revision=>$4,p_approved=>$5,p_design=>$6) as revision",
          [
            v.p_workspace,
            v.p_campaign,
            v.p_user,
            v.p_revision,
            v.p_approved,
            JSON.stringify(v.p_design),
          ],
        );
        return json(result.rows[0].revision);
      }
      if (
        path === "/rest/v1/rpc/brand_create_workspace" ||
        path === "/rest/v1/rpc/brand_allow_write"
      ) {
        const v = body(),
          create = path.endsWith("workspace");
        const query = create
          ? "select brand_create_workspace($1,$2) as result"
          : "select brand_allow_write($1,$2) as result";
        return json(
          (
            await db.query(
              query,
              create ? [v.p_user, v.p_name] : [v.p_workspace, v.p_user],
            )
          ).rows[0].result,
        );
      }
      const table = path.slice("/rest/v1/".length);
      if (!path.startsWith("/rest/v1/") || !tables.has(table))
        return json({}, 404);
      if (onDataRead && (method === "GET" || method === "HEAD")) await onDataRead(table);
      const p = url.searchParams,
        values = [],
        params = (v) => {
          values.push(v);
          return "$" + values.length;
        },
        filters = [];
      for (const [k, v] of p)
        if (
          !["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)
        ) {
          if(k==="result->report" && v==="not.is.null") filters.push("result->'report' is not null");
          else if(["payload->>keyword","payload->>country","payload->>language"].includes(k) && v.startsWith("eq.")) filters.push("(payload->>"+params(k.slice(9))+")="+params(v.slice(3)));
          else if(v.startsWith("in.(") && v.endsWith(")")) filters.push(col(k)+" in ("+v.slice(4,-1).split(",").map(params).join(",")+")");
          else if(v.startsWith("imatch.")) filters.push(col(k)+" ~* "+params(v.slice(7)));
          else if(v.startsWith("cs.")) filters.push(col(k)+" @> "+params(v.slice(3))+"::jsonb");
          else if(v.startsWith("gt.")) filters.push(col(k)+">"+params(v.slice(3)));
          else if(v.startsWith("eq.")) filters.push(col(k) + "=" + params(v.slice(3)));
          else if(v.startsWith("neq.")) filters.push(col(k) + "<>" + params(v.slice(4)));
          else throw new Error("Unknown fixture filter " + k);
        }
      const where = filters.length ? " where " + filters.join(" and ") : "";
      let rows, total;
      if (method === "GET" || method === "HEAD") {
        let selection = p.get("select") || "*";
        if (selection.includes("brand_workspaces!inner")) {
          const fields = selection.match(/brand_workspaces!inner\(((?:name|owner_id)(?:,(?:name|owner_id))*)\)/)[1].split(",");
          selection =
            selection.slice(0,selection.indexOf(",brand_workspaces!inner")).split(",").map(col).join(",") +
            ",(select jsonb_build_object(" + fields.map(field => "'" + field + "',w." + col(field)).join(",") +
            ") from brand_workspaces w where w.id=brand_members.workspace_id) as brand_workspaces";
        } else if (table === "brand_campaigns" && selection.includes(",product:brand_products(")) {
          const [fields, productFields] = selection.split(",product:brand_products(");
          const projected = productFields.slice(0, -1);
          const product = projected === "*" ? "to_jsonb(product)" : "jsonb_build_object(" +
            projected.split(",").map(field => "'" + field + "',product." + col(field)).join(",") + ")";
          selection = fields.split(",").map(col).join(",") +
            ",(select " + product + " from brand_products product where product.workspace_id=brand_campaigns.workspace_id" +
            " and product.id=brand_campaigns.product_id) as product";
        } else if (selection !== "*")
          selection = selection.split(",").map(col).join(",");
        const order = p.get("order")?.split(",").map(value => {
          const [field, direction] = value.split(".");
          return col(field) + (direction === "desc" ? " desc" : " asc");
        }).join(",");
        if (req.headers.prefer?.includes("count=exact")) {
          const count = await db.query("select count(*)::int as total from " + col(table) + where, values);
          total = count.rows[0].total;
        }
        const limit = p.get("limit")
          ? Number.parseInt(p.get("limit"), 10)
          : 1000;
        rows = (
          await db.query(
            "select " +
              selection +
              " from " +
              col(table) +
              where +
              (order ? " order by " + order : "") +
              " limit " +
              params(limit) + " offset " + params(Number(p.get("offset") || 0)),
            values,
          )
        ).rows;
      } else if (method === "POST") {
        const raw = body(),
          batch = Array.isArray(raw) ? raw : [raw];
        const keys = Object.keys(batch[0]);
        const args = batch.map(
          (r) => "(" + keys.map((k) => params(table==="outfit_passes"&&k==="looks"?JSON.stringify(r[k]):r[k])).join(",") + ")",
        );
        let conflict = "";
        if (req.headers.prefer?.includes("ignore-duplicates"))
          conflict = " on conflict do nothing";
        else if (req.headers.prefer?.includes("merge-duplicates"))
          conflict =
            " on conflict (" +
            (table==="outfit_saves"?"user_id,id":col(p.get("on_conflict") || "workspace_id")) +
            ") do update set " +
            keys.map((k) => col(k) + "=excluded." + col(k)).join(",");
        rows = (
          await db.query(
            "insert into " +
              col(table) +
              "(" +
              keys.map(col).join(",") +
              ") values " +
              args.join(",") +
              conflict +
              " returning *",
            values,
          )
        ).rows;
      } else if (method === "DELETE" && table==="outfit_saves" && where) {
        rows=(await db.query("delete from outfit_saves"+where+" returning *",values)).rows;
      } else if (method === "PATCH") {
        const patch = body();
        const assignments = Object.entries(patch).map(
          ([k, v]) => col(k) + "=" + params(v),
        );
        rows = (
          await db.query(
            "update " +
              col(table) +
              " set " +
              assignments.join(",") +
              where +
              " returning *",
            values,
          )
        ).rows;
      } else return json({}, 405);
      res.setHeader(
        "Content-Range",
        (rows.length ? (Number(p.get("offset") || 0)) + "-" + (Number(p.get("offset") || 0) + rows.length - 1) : "*") +
          "/" + (total ?? rows.length),
      );
      return json(
        req.headers.accept?.includes("vnd.pgrst.object")
          ? rows[0] || null
          : rows,
        method === "POST" ? 201 : 200,
      );
    } catch (error) {
      if (error.code==="42703" && path==="/rest/v1/brand_campaign_designs") return json({code:error.code,message:error.message},400);
      if (error.code === "42P01" && path === "/rest/v1/brand_campaign_designs")
        return json({ code: "PGRST205", message: "Could not find the table 'public.brand_campaign_designs' in the schema cache" }, 404);
      if (error.code === "42883" && path === "/rest/v1/rpc/brand_campaign_package")
        return json({ code: "PGRST202", message: "Could not find the function public.brand_campaign_package in the schema cache" }, 404);
      errors.push(path + " " + error.message);
      return json({ message: error.message }, 400);
    }
  });
  const providerPort = await listen(server);
  const socket = createServer();
  const port = await listen(socket);
  await new Promise((done) => socket.close(done));
  const origin = "http://127.0.0.1:" + port;
  const child = spawn(
    process.execPath,
    [
      ...(mockProviders ? ["--import","./tests/fixtures/brand-provider-transport.mjs"] : []),
      ...(mockMerchantPage ? ["--import","./tests/fixtures/merchant-product-transport.mjs"] : []),
      ...(outfit ? ["--import","./tests/fixtures/outfit-transport.mjs"] : []),
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        NEXT_PUBLIC_APP_URL: origin,
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:" + providerPort,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey,
        SUPABASE_SECRET_KEY: adminKey,
        ENABLE_ADRADAR: "false",
        BRAND_PROVIDER_PAUSED: "true",
        FAL_KEY: "",
        GEMINI_API_KEY: "",
        SCRAPECREATORS_API_KEY: "",
        STRIPE_SECRET_KEY: "",
        STRIPE_BRANDS_SECRET_KEY: "",
        OUTFIT_CATALOG_URL: "", OUTFIT_DAILY_BUDGET_USD: "0", OUTFIT_PASS_ENABLED: "false",
        ...(outfit ? {
          OUTFIT_CATALOG_URL:"https://catalog.fixture.com/looks",TRUSTED_GARMENT_IMAGE_HOSTS:"catalog.fixture.com",
          OUTFIT_DAILY_BUDGET_USD:"2", OUTFIT_PASS_ENABLED:"true",
          STRIPE_SECRET_KEY:"sk_test_offline",STRIPE_WEBHOOK_SECRET:"whsec_offline",
          GEMINI_API_KEY:"offline-fixture",GEMINI_MODEL:"fixture-model",GEMINI_REQUEST_MAX_USD:"0.02",
          FAL_KEY:"offline-fixture"
        } : {}),
        ...(outfit==="discovery" ? {
          OUTFIT_CATALOG_URL:"",SHOPPING_PROVIDER:"dataforseo",DATAFORSEO_LOGIN:"offline",DATAFORSEO_PASSWORD:"offline",SHOPPING_REQUEST_MAX_USD:"0.01",
        } : {}),
        ...(testOwnerEmail ? {
          OUTFIT_ADMIN_DISABLED:"false", OUTFIT_PASS_ENABLED:"false", OUTFIT_DAILY_BUDGET_USD:"0",
          STRIPE_SECRET_KEY:"", STRIPE_WEBHOOK_SECRET:"",
          SHOPPING_PROVIDER:"dataforseo", DATAFORSEO_LOGIN:"offline", DATAFORSEO_PASSWORD:"offline",
          GEMINI_REQUEST_MAX_USD:"", SHOPPING_REQUEST_MAX_USD:"",
        } : {}),
        NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED: adminReporting ? "true" : "false",
        ...(adminReporting ? { ADMIN_USER_IDS: alice } : {}),
        NEXT_TELEMETRY_DISABLED: "1",
        ...(mockProviders ? {
          BRAND_PROVIDER_PAUSED:"false",ENABLE_BRAND_GENERATION:"true",ENABLE_VIDEO_GENERATION:"true",ENABLE_BRAND_IMAGE_UTILITIES:"true",
          FAL_KEY:"offline-fixture",FAL_PRICING_VERIFIED_AT:new Date().toISOString().slice(0,10),
          FAL_VERIFIED_BALANCE_USD:String(8+Math.max(4,Number(fixtureFalBudget))),FAL_BALANCE_VERIFIED_AT:new Date().toISOString(),FAL_APPLICATION_BUDGET_USD:fixtureFalBudget,
          BRAND_DAILY_GENERATION_USD:fixtureFalBudget,
          FAL_MINIMUM_RESERVE_USD:"8",ENABLE_LIVE_GENERATION_TESTS:"false",BRAND_GENERATION_CREDIT_USD:"0.05",
          ENABLE_ADRADAR:"true",SCRAPECREATORS_API_KEY:"offline-fixture",SCRAPECREATORS_MAX_REQUEST_USD:"0.01",SCRAPECREATORS_APPLICATION_BUDGET_USD:"1"
        } : {}),
        ...(mockProviders && mockCopy ? {
          ENABLE_BRAND_COPY:"true",GEMINI_API_KEY:"offline-fixture",GEMINI_MODEL:"fixture-model",
          BRAND_ANALYSIS_MAX_REQUEST_USD:"0.01",GEMINI_BRAND_APPLICATION_BUDGET_USD:"1",
        } : {}),
      },
    },
  );
  let logs = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (s) => {
      logs = (logs + String(s)).slice(-5000);
    });
  async function close() {
    if (child.exitCode === null) {
      const exit = once(child, "exit");
      child.kill();
      await exit;
    }
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    await db.close();
  }
  try {
    for (let i = 0; i < 150; i++) {
      if (child.exitCode !== null)
        throw new Error("Local Next fixture exited. " + logs);
      try {
        const r = await fetch(origin + "/brands/pricing");
        if (r.ok) return { origin, password, email, db, close, errors, accountExit, revokeSession() { activeSession = false; } };
      } catch {}
      await new Promise((done) => setTimeout(done, 200));
    }
    throw new Error("Local Next fixture did not become ready. " + logs);
  } catch (e) {
    await close();
    throw e;
  }
}
