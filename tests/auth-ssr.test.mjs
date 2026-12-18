import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { createRequire } from "node:module";
import { test } from "node:test";
import { sameOrigin } from "../src/lib/platform/origin.ts";
import { safeNext } from "../src/lib/platform/auth-navigation.ts";

test("account returns keep billing selections and replace retired or external destinations", () => {
  for (const destination of ["/create?resume=1", "/saved", "/account/settings", "/pricing", "/billing", "/brands/pricing", "/brands/billing?plan=yearly#checkout"]) {
    assert.equal(safeNext(destination), destination);
  }
  for (const value of [null, "https://example.com", "//example.com", "/.//example.com", "/\\example.com", "/signup", "/login?next=/login", "/auth/callback", "/saved/other", "/brands/campaigns?campaign=winter%20coat#editor", "/api/billing/checkout"]) {
    assert.equal(safeNext(value), "/account");
  }
});

test("account form origin checks require a matching origin even when a private referrer is suppressed", () => {
  const own = "https://wearit.test";
  const requestWithOrigin = (origin) => new Request(own + "/auth/signup", {
    method: "POST", headers: { origin, host: "wearit.test" },
  });
  assert.equal(sameOrigin(requestWithOrigin(own)), true);
  assert.equal(sameOrigin(requestWithOrigin("null")), false);
  assert.equal(sameOrigin(requestWithOrigin("https://other.test")), false);
});

// The app's real route modules and @supabase/ssr run inside the pinned Next API
// request store. Only the loopback Auth HTTP service is a fixture. Cookies are
// serialized between requests, including the actual PKCE verifier. Hosted mail,
// Supabase's production identity service, and browser cookie policies need staging QA.
const require = createRequire(import.meta.url);
// Next initializes this request context before loading route modules in production.
globalThis.AsyncLocalStorage ??= AsyncLocalStorage;
const { NextRequest } = require("next/server");
const {
  workAsyncStorage,
} = require("next/dist/server/app-render/work-async-storage.external");
const {
  workUnitAsyncStorage,
} = require("next/dist/server/app-render/work-unit-async-storage.external");
const {
  createRequestStoreForAPI,
} = require("next/dist/server/async-storage/request-store");
const {
  ResponseCookies,
} = require("next/dist/server/web/spec-extension/cookies");

const appOrigin = "http://wearit.test";
const email = "model@example.test";
const password = "testing-wardrobe-123";
const user = {
  id: "0a694566-cdc1-483d-88ee-b7369be12460",
  aud: "authenticated",
  role: "authenticated",
  email,
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { adult_acknowledged: true },
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

function localAuthFixture({ googleEnabled = false } = {}) {
  const calls = [];
  const validTokens = new Set();
  const key = randomBytes(32);
  let challenge;
  let code = "test-confirmation";
  let account = user;
  let confirmationUsed = false;
  function session() {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const encode = (value) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const claims =
      encode({ alg: "HS256", typ: "JWT" }) +
      "." +
      encode({
        sub: user.id,
        aud: "authenticated",
        role: "authenticated",
        exp,
        session_id: crypto.randomUUID(),
      });
    const jwt =
      claims +
      "." +
      createHmac("sha256", key).update(claims).digest("base64url");
    validTokens.add(jwt);
    return {
      access_token: jwt,
      refresh_token: randomBytes(24).toString("hex"),
      expires_in: 3600,
      expires_at: exp,
      token_type: "bearer",
      user: account,
    };
  }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    let body = "";
    for await (const chunk of req) body += chunk;
    const payload = body ? JSON.parse(body) : {};
    calls.push({
      method: req.method,
      path: url.pathname,
      grant: url.searchParams.get("grant_type"),
    });
    function send(code, data) {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "x-supabase-api-version": "2024-01-01",
      });
      res.end(JSON.stringify(data));
    }
    if (url.pathname === "/auth/v1/settings") {
      return send(200, { external: { google: googleEnabled } });
    }
    if (url.pathname === "/auth/v1/authorize" && googleEnabled) {
      if (url.searchParams.get("provider") !== "google" ||
          url.searchParams.get("code_challenge_method") !== "s256" ||
          url.searchParams.get("redirect_to") !== appOrigin + "/auth/callback") {
        return send(400, { message: "Invalid fixture authorization" });
      }
      challenge = url.searchParams.get("code_challenge");
      confirmationUsed = false;
      code = "test-google";
      account = { ...user, app_metadata: { provider: "google" }, user_metadata: {} };
      res.writeHead(302, { location: appOrigin + "/auth/callback?code=" + code });
      return res.end();
    }
    if (url.pathname === "/auth/v1/signup") {
      if (
        payload.email !== email ||
        payload.password !== password ||
        !payload.data?.adult_acknowledged ||
        payload.code_challenge_method !== "s256" ||
        !payload.code_challenge ||
        !url.searchParams
          .get("redirect_to")
          ?.startsWith(appOrigin + "/auth/callback")
      )
        return send(400, { message: "Invalid fixture signup" });
      challenge = payload.code_challenge;
      return send(200, user);
    }
    if (url.pathname === "/auth/v1/recover") {
      if (payload.email !== email || url.searchParams.get("redirect_to") !== appOrigin + "/auth/callback?next=%2Faccount%2Fsettings") {
        return send(400, { message: "Invalid recovery request" });
      }
      return send(200, {});
    }
    if (url.pathname === "/auth/v1/verify" && payload.token_hash === "test-recovery" && payload.type === "recovery") {
      return send(200, session());
    }
    if (url.pathname === "/auth/v1/token") {
      if (url.searchParams.get("grant_type") === "pkce") {
        const verifierMatches =
          payload.code_verifier &&
          createHash("sha256")
            .update(payload.code_verifier)
            .digest("base64url") === challenge;
        if (
          confirmationUsed ||
          !verifierMatches ||
          payload.auth_code !== code
        )
          return send(400, { message: "Invalid confirmation" });
        confirmationUsed = true;
        return send(200, session());
      }
      if (
        url.searchParams.get("grant_type") === "password" &&
        payload.email === email &&
        payload.password === password
      )
        return send(200, session());
      return send(400, { message: "Invalid login credentials" });
    }
    const presented = req.headers.authorization?.replace(/^Bearer /, "");
    if (url.pathname === "/auth/v1/user" && validTokens.has(presented)) {
      if (req.method === "PUT") account = { ...account, user_metadata: { ...account.user_metadata, ...payload.data } };
      return send(200, account);
    }
    if (url.pathname === "/auth/v1/logout" && validTokens.delete(presented))
      return send(200, {});
    return send(401, { message: "Unknown fixture session" });
  });
  return { server, calls };
}

function requestHarness() {
  const browser = new Map();
  async function dispatch(path, fields, handler) {
    const url = new URL(path, appOrigin);
    const headers = {
      origin: appOrigin,
      cookie: [...browser].map(([k, v]) => k + "=" + v).join("; "),
    };
    const request = new NextRequest(url, {
      method: fields ? "POST" : "GET",
      headers,
      ...(fields ? { body: new URLSearchParams(fields) } : {}),
    });
    let serialized = [];
    const store = createRequestStoreForAPI(
      request,
      url,
      { tags: [], expirationsByCacheKind: new Map() },
      (list) => {
        serialized = list;
      },
      undefined,
      undefined,
    );
    const result = await workAsyncStorage.run({ route: url.pathname }, () =>
      workUnitAsyncStorage.run(store, () => handler(request)),
    );
    const cookieHeaders = new Headers();
    for (const value of serialized) cookieHeaders.append("set-cookie", value);
    for (const cookie of new ResponseCookies(cookieHeaders).getAll()) {
      if (cookie.maxAge === 0 || !cookie.value) browser.delete(cookie.name);
      else browser.set(cookie.name, cookie.value);
    }
    return result;
  }
  return { browser, dispatch };
}

test("WearBrief signup, PKCE callback, password login, verified private session, and signout use SSR cookies", async () => {
  const fixture = localAuthFixture();
  fixture.server.listen(0, "127.0.0.1");
  await once(fixture.server, "listening");
  const env = {
    NEXT_PUBLIC_APP_URL: appOrigin,
    NEXT_PUBLIC_SUPABASE_URL:
      "http://127.0.0.1:" + fixture.server.address().port,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
  };
  const original = Object.fromEntries(
    Object.keys(env).map((name) => [name, process.env[name]]),
  );
  Object.assign(process.env, env);
  try {
    const { POST, GET } = await import("../src/app/auth/[action]/route.ts");
    const { requireUser } = await import("../src/lib/platform/server.ts");
    const { browser, dispatch } = requestHarness();
    const params = (action) => ({ params: Promise.resolve({ action }) });
    const post = (action, body) =>
      dispatch("/auth/" + action, body, (request) =>
        POST(request, params(action)),
      );
    const next = "/account";
    const rejected = await post("signup", { email, password, next });
    assert.equal(rejected.status, 303);
    assert.match(
      new URL(rejected.headers.get("location")).searchParams.get("notice"),
      /18/,
    );
    assert.equal(fixture.calls.length, 0);
    const signup = await post("signup", {
      email,
      password,
      next,
      adult: "yes",
    });
    assert.equal(signup.status, 303);
    assert.match(
      new URL(signup.headers.get("location")).searchParams.get("notice"),
      /inbox/,
    );
    assert.ok(
      [...browser.keys()].some((name) => name.includes("code-verifier")),
      "PKCE verifier cookie is carried into the confirmation request",
    );
    const confirmed = await dispatch(
      "/auth/callback?code=test-confirmation&next=/saved",
      null,
      (r) => GET(r, params("callback")),
    );
    assert.equal(confirmed.status, 303);
    assert.equal(confirmed.headers.get("location"), appOrigin + "/saved");
    assert.ok([...browser.keys()].some((name) => name.endsWith("-auth-token")));
    assert.equal((await dispatch("/account", null, requireUser)).id, user.id);
    const logout = await post("logout", {});
    assert.equal(logout.headers.get("location"), appOrigin + "/");
    assert.ok(![...browser.keys()].some((name) => name.includes("auth-token")));
    await assert.rejects(
      dispatch("/account", null, requireUser),
      (error) => error.status === 401,
    );
    const wrong = await post("login", { email, password: "wrong", next });
    assert.match(
      new URL(wrong.headers.get("location")).searchParams.get("notice"),
      /password/,
    );
    assert.equal(browser.size, 0);
    const studio = "/brands/dashboard?view=video&preset=walk";
    const login = await post("login", { email, password, next: studio });
    assert.equal(login.headers.get("location"), appOrigin + studio);
    assert.equal((await dispatch("/account", null, requireUser)).id, user.id);
    await post("logout", {});
    assert.equal(browser.size, 0);
    assert.equal(
      fixture.calls.filter((c) => c.path === "/auth/v1/signup").length,
      1,
    );
    assert.equal(
      fixture.calls.filter(
        (c) => c.path === "/auth/v1/token" && c.grant === "pkce",
      ).length,
      1,
    );
    assert.equal(
      fixture.calls.filter((c) => c.path === "/auth/v1/logout").length,
      2,
    );
    const unavailable = await dispatch("/auth/google?entry=signup&next=/saved", { adult: "yes" },
      (request) => POST(request, params("google")));
    const fallback = new URL(unavailable.headers.get("location"));
    assert.equal(fallback.pathname, "/signup");
    assert.equal(fallback.searchParams.get("next"), "/saved");
    assert.match(fallback.searchParams.get("notice"), /continue with email/);
    assert.equal(browser.size, 0);

    const reset = await post("reset", { email });
    assert.match(new URL(reset.headers.get("location")).searchParams.get("notice"), /reset link/);
    const recovery = await dispatch("/auth/confirm?token_hash=test-recovery&type=recovery", null, r => GET(r, params("confirm")));
    assert.equal(recovery.headers.get("location"), appOrigin + "/account/settings");
    assert.equal((await dispatch("/account/settings", null, requireUser)).id, user.id);
  } finally {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await new Promise((resolve) => fixture.server.close(resolve));
  }
});

test("Google OAuth uses the SSR verifier, records the signup confirmation and resumes billing", async () => {
  const fixture = localAuthFixture({ googleEnabled: true });
  fixture.server.listen(0, "127.0.0.1");
  await once(fixture.server, "listening");
  const env = {
    NEXT_PUBLIC_APP_URL: appOrigin,
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:" + fixture.server.address().port,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
  };
  const original = Object.fromEntries(Object.keys(env).map((name) => [name, process.env[name]]));
  Object.assign(process.env, env);
  try {
    const { POST, GET } = await import("../src/app/auth/[action]/route.ts");
    const { requireUser } = await import("../src/lib/platform/server.ts");
    const { browser, dispatch } = requestHarness();
    const next = "/brands/billing?plan=monthly";
    const start = (fields) => dispatch(
      "/auth/google?entry=signup&next=" + encodeURIComponent(next),
      fields, (request) => POST(request, { params: Promise.resolve({ action: "google" }) }),
    );
    const finish = (path) => dispatch(path, null, (request) =>
      GET(request, { params: Promise.resolve({ action: "callback" }) }),
    );
    const denied = await start({});
    assert.match(new URL(denied.headers.get("location")).searchParams.get("notice"), /18/);
    assert.equal(fixture.calls.length, 0);
    await start({ adult: "yes" });
    const canceled = await finish("/auth/callback?error=access_denied");
    const canceledUrl = new URL(canceled.headers.get("location"));
    assert.equal(canceledUrl.pathname, "/signup");
    assert.equal(canceledUrl.searchParams.get("next"), next);
    assert.equal(browser.has("wearit_google_return"), false);

    const started = await start({ adult: "yes" });
    assert.equal(started.status, 303);
    assert.match(started.headers.get("cache-control"), /no-store/);
    const authorizeUrl = new URL(started.headers.get("location"));
    assert.equal(authorizeUrl.origin, env.NEXT_PUBLIC_SUPABASE_URL);
    assert.equal(authorizeUrl.searchParams.get("redirect_to"), appOrigin + "/auth/callback");
    assert.equal(authorizeUrl.searchParams.get("provider"), "google");
    assert.ok([...browser.keys()].some((name) => name.includes("code-verifier")));
    const authorization = await fetch(authorizeUrl, { redirect: "manual" });
    assert.equal(authorization.status, 302);
    const callback = await finish(authorization.headers.get("location"));
    assert.equal(callback.headers.get("location"), appOrigin + next);
    assert.equal(browser.has("wearit_google_return"), false);
    const signedIn = await dispatch("/account", null, requireUser);
    assert.equal(signedIn.id, user.id);
    assert.equal(signedIn.user_metadata.adult_acknowledged, true);

    const replay = await finish(authorization.headers.get("location"));
    assert.equal(new URL(replay.headers.get("location")).pathname, "/login");
  } finally {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await new Promise((resolve) => fixture.server.close(resolve));
  }
});
