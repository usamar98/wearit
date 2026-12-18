import { createHash, randomUUID } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  adminDb,
  hasTestAccess,
  PlatformError,
  requireUser,
} from "../platform/server";
import { draftSchema, type Draft, sample } from "./model";
import { signature } from "./server";

// The digest pins this privilege to the requested mailbox without publishing it
// in the repository. Never use a browser-supplied email or user_metadata here.
const mailbox =
  "5dc9329a671fe97288b5c387558067ec7a83a80888ec0b0248594a928638045b";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export const testingCookie = "wb_outfit_testing";
export const dailyMicros = 50_000_000;
export const today = () => new Date().toISOString().slice(0, 10);
export function isTester(user: User) {
  return (
    process.env.OUTFIT_ADMIN_DISABLED !== "true" &&
    !user.is_anonymous &&
    !!user.email_confirmed_at &&
    !!user.email &&
    digest(user.email.trim().toLowerCase()) === mailbox &&
    (hasTestAccess(user) ||
      !!user.identities?.some(
        (identity) =>
          identity.provider === "google" &&
          identity.identity_data?.email_verified === true &&
          identity.identity_data.email?.toLowerCase() ===
            user.email?.toLowerCase(),
      ))
  );
}
export async function setTesting(user: User, enabled: boolean) {
  if (!isTester(user)) throw new PlatformError(403, "Testing is unavailable.");
  const jar = await cookies();
  if (!enabled) return void jar.delete(testingCookie);
  const expires = Date.now() + 12 * 3600_000;
  jar.set(
    testingCookie,
    expires + "." + signature("testing:" + user.id + ":" + expires),
    {
      path: "/",
      maxAge: 12 * 3600,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  );
}
export async function activeTester(knownUser?: User) {
  const token = (await cookies()).get(testingCookie)?.value;
  if (!token || !process.env.SUPABASE_SECRET_KEY) return null;
  const [expires, proof] = token.split(".");
  if (!/^\d{13}$/.test(expires) || Number(expires) <= Date.now()) return null;
  const user =
    knownUser ??
    (await requireUser().catch((error) => {
      if (error instanceof PlatformError && error.status === 401) return null;
      throw error;
    }));
  if (!user) return null;
  return isTester(user) &&
    proof === signature("testing:" + user.id + ":" + expires)
    ? user
    : null;
}
export async function requireTester(user?: User) {
  const tester = await activeTester(user);
  if (!tester)
    throw new PlatformError(403, "Enable admin testing in your account first.");
  return tester;
}

const count = z.number().int().nonnegative();
const usage = z.object({ calls: count, micros: count, errors: count });
const job = z.object({
  id: z.uuid(),
  state: z.enum(["reserved", "waiting", "ready", "failed", "deleted"]),
  garment: z.string(),
  started_at: z.iso.datetime(),
  request_id: z.string().nullable(),
});
const testPass = z.object({
  id: z.uuid(),
  created: z.iso.datetime(),
  sample: z.boolean(),
  looks: z.array(draftSchema).length(3),
  previews: z.array(job),
});
const stateSchema = z.object({
  revision: z.uuid(),
  day: z.iso.date(),
  usage: z.object({ photo: usage, shop: usage, fitting: usage }),
  passes: z.array(testPass),
  saves: z.array(draftSchema),
});
export type TestingState = z.infer<typeof stateSchema>;
export type TestingJob = z.infer<typeof job>;
export type Service = keyof TestingState["usage"];
export const photoRate = () =>
  Math.max(0.1, Number(process.env.GEMINI_REQUEST_MAX_USD || 0));
export const shopRate = () =>
  Math.max(0.1, Number(process.env.SHOPPING_REQUEST_MAX_USD || 0));
function blankUsage() {
  const zero = () => ({ calls: 0, micros: 0, errors: 0 });
  return { photo: zero(), shop: zero(), fitting: zero() };
}
export const spent = (s: TestingState) =>
  Object.values(s.usage).reduce((sum, x) => sum + x.micros, 0);

// One bounded, service-role-only sandbox in the existing platform settings store.
// Never put a fictitious customer or a paid order into the Stripe ledger.
const keyFor = (user: User) => "outfit_testing:" + digest(user.id);
function unavailable() {
  return new PlatformError(
    503,
    "Admin testing storage is unavailable. Check Supabase platform setup.",
  );
}
export async function readTesting(user: User): Promise<TestingState> {
  if (!isTester(user)) throw new PlatformError(403, "Testing is unavailable.");
  const { data, error } = await adminDb()
    .from("app_settings")
    .select("value")
    .eq("key", keyFor(user))
    .maybeSingle();
  if (error) throw unavailable();
  const state = data
    ? stateSchema.parse(data.value)
    : {
        day: today(),
        revision: "",
        usage: blankUsage(),
        passes: [],
        saves: [],
      };
  if (state.day < today()) {
    state.day = today();
    state.usage = blankUsage();
  }
  return state;
}

// Optimistic concurrency control across requests, devices and serverless instances.
// A failed conditional write always re-reads the balance before retrying.
export async function changeTesting<T>(
  user: User,
  edit: (state: TestingState) => T,
) {
  const db = adminDb(),
    key = keyFor(user);
  for (let attempt = 0; attempt < 8; attempt++) {
    const state = await readTesting(user);
    const previous = state.revision;
    const result = edit(state);
    state.revision = randomUUID();
    const value = stateSchema.parse(state);
    const table = db.from("app_settings");
    const { data, error } = await (
      previous
        ? table
            .update({ value, updated_at: new Date().toISOString() })
            .eq("key", key)
            .contains("value", { revision: previous })
        : table.upsert(
            { key, value },
            { onConflict: "key", ignoreDuplicates: true },
          )
    ).select("key");
    if (error) throw unavailable();
    if (data?.length === 1) return result;
  }
  throw new PlatformError(409, "Another test is in progress. Please retry.");
}

export function charge(
  state: TestingState,
  service: Service,
  cost: number,
  calls = 1,
) {
  const micros = Math.ceil(cost * 1_000_000) * calls;
  if (
    !Number.isSafeInteger(micros) ||
    micros < 1 ||
    !Number.isSafeInteger(calls) ||
    calls < 1
  )
    throw unavailable();
  if (spent(state) + micros > dailyMicros)
    throw new PlatformError(
      429,
      "This request would exceed the $50 admin limit. It resets at midnight UTC.",
    );
  state.usage[service].micros += micros;
  state.usage[service].calls += calls;
}
export async function recordFailure(user: User, service: Service) {
  // Keep the reservation even if the provider response was lost.
  await changeTesting(user, (state) => {
    state.usage[service].errors++;
  }).catch(() => {});
}

export function getTestPass(state: TestingState, id: string) {
  const pass = state.passes.find((item) => item.id === id);
  if (!pass)
    throw new PlatformError(
      404,
      "Test pass not found. Open a new pass in your account.",
    );
  return pass;
}
export function sampleLooks(): Draft[] {
  return [0, 1, 2].map((theme) => {
    const d = sample(theme, randomUUID());
    d.pieces[0].item.fitting = theme === 2 ? "tops" : "one-pieces";
    return d;
  });
}

export function testSummary(state: TestingState) {
  return {
    day: state.day,
    used: spent(state) / 1e6,
    limit: dailyMicros / 1e6,
    usage: state.usage,
    latest: state.passes[0]?.id,
  };
}

export async function clearTesting(user: User) {
  const { error } = await adminDb()
    .from("app_settings")
    .delete()
    .eq("key", keyFor(user));
  if (error) throw unavailable();
}
