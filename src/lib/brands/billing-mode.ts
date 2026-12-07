type Environment = Readonly<Record<string, string | undefined>>;
export function brandBillingLive(env: Environment = process.env) {
  return (
    env.BRAND_STRIPE_LIVE_ENABLED === "true" && env.VERCEL_ENV === "production"
  );
}
export function brandTestCheckoutAllowed(
  userId: string,
  env: Environment = process.env,
) {
  const hosted =
    env.NODE_ENV === "production" ||
    Boolean(env.VERCEL) ||
    [env.VERCEL_ENV, env.WEARIT_DEPLOYMENT_ENV].some(
      (value) => value === "preview" || value === "production",
    );
  return (
    !hosted ||
    (env.BRAND_CHECKOUT_TEST_USER_IDS || "")
      .split(",")
      .map((v) => v.trim())
      .includes(userId)
  );
}
export function brandCheckoutAvailability(
  userId: string,
  env: Environment = process.env,
) {
  const live = brandBillingLive(env);
  const key = live
    ? env.STRIPE_BRANDS_LIVE_SECRET_KEY
    : env.STRIPE_BRANDS_SECRET_KEY || env.STRIPE_SECRET_KEY;
  const webhook = live
    ? env.STRIPE_BRANDS_LIVE_WEBHOOK_SECRET
    : env.STRIPE_BRANDS_WEBHOOK_SECRET;
  const allowed = Boolean(
    key &&
    webhook &&
    (live
      ? /^(sk|rk)_live_/.test(key)
      : /^(sk|rk)_test_/.test(key) && brandTestCheckoutAllowed(userId, env)),
  );
  return { live, allowed };
}
