# Business billing and spend operations

WearBrief for Brands defaults to Stripe test mode. Production activation uses a separate Stripe account configuration and entitlement pool. See [the launch checklist](../LAUNCH_CHECKLIST.md) for the required approval and verification gates. The business webhook, orders, customers, entitlements and credit ledger are separate from consumer subscriptions and wallets. A checkout redirect displays the workspace. Only the verified payment webhook can grant a package.

## Configure an isolated environment

Use a local or staging Supabase project for initial validation. Apply the repository’s pending migrations in filename order. The business core migration depends on the existing Auth and platform schema, and must precede the brand content, research and growth migrations. Check the intended project reference and pending migration list before applying changes to a hosted database. On a disposable local Supabase stack, `supabase migration up --local` applies outstanding local migrations. Use the staging database’s normal backup and migration process for a shared project.

| Server setting | Value |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Canonical origin of this deployment. Checkout returns to its `/brands/billing` route. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | The existing project URL, browser publishable key and server secret for this environment. |
| `STRIPE_BRANDS_SECRET_KEY` | Stripe sandbox/test API key. A test-mode `STRIPE_SECRET_KEY` can be reused. This setting accepts only test keys. Production uses `STRIPE_BRANDS_LIVE_SECRET_KEY`. |
| `STRIPE_BRANDS_WEBHOOK_SECRET` | Endpoint signing secret for this business test webhook. Local CLI forwarding has its own signing secret. |
| `STRIPE_BRAND_{TIER}_{PERIOD}_PRICE_ID` | Six test recurring prices. Use STARTER, PRO or MAX with MONTHLY or YEARLY. |
| `STRIPE_BRAND_LIVE_{TIER}_{PERIOD}_PRICE_ID` | Six corresponding production prices listed below. |
| `BRAND_CHECKOUT_TEST_USER_IDS` | Comma-separated Supabase user UUIDs. Hosted test checkout, including on Vercel Preview and Production, requires an allowlisted workspace owner. An empty value closes hosted checkout. |

Create separate test products and prices, then enable the test customer portal for that Stripe account. A restricted API key needs invoice, invoice payment and subscription reads, price reads, Checkout Session creation and reads including line items, Payment Intent reads and Billing Portal Session creation. Customer creation occurs through Checkout. The business Checkout flow uses USD. Adaptive local-currency pricing is disabled for these USD offers. Automatic tax defaults off and can be configured with `STRIPE_BRANDS_AUTOMATIC_TAX` after setup in the corresponding Stripe account.

## Create the business prices

Apply the pending migrations in order, including [business memberships](../supabase/migrations/20261207192719_brand_membership_offers.sql) and [studio plan prices](../supabase/migrations/20261218090000_studio_plan_prices.sql), before publishing the new checkout. The latter replaces the order function in place and preserves the existing permissions and payment records. Configure the Stripe customer portal to allow subscribers to cancel at the end of their paid term. Leave product switching and quantity changes disabled so the portal cannot bypass the launch schedule.

With the matching business secret in the environment or `.env.local`, run `npm run stripe:business-prices -- --test` for the sandbox or `npm run stripe:business-prices -- --live` for production. The command creates or reuses the catalog entries and prints the six price ID assignments for Vercel. It requires Stripe product and price write permissions when creating entries. You can also create the six recurring per-unit USD prices in the Stripe Dashboard and paste their IDs into the variables above. Redeploy after changing Vercel settings.

| Tier | Per month | Per year | Generation / research per month | Workspaces |
| --- | ---: | ---: | ---: | ---: |
| Starter | $19 | $190 | 150 / 100 | 1 |
| Pro | $49 | $490 | 350 / 500 | 3 |
| Max | $99 | $990 | 800 / 1,500 | 10 |

All amounts are USD. Each annual subscription charges ten monthly payments’ worth up front. The application verifies the price amount, currency, interval and Stripe environment before it creates a session. A missing price leaves that option disabled in billing. Use these Vercel Production variable names with the corresponding Stripe price IDs.

```dotenv
STRIPE_BRAND_LIVE_STARTER_MONTHLY_PRICE_ID=
STRIPE_BRAND_LIVE_STARTER_YEARLY_PRICE_ID=
STRIPE_BRAND_LIVE_PRO_MONTHLY_PRICE_ID=
STRIPE_BRAND_LIVE_PRO_YEARLY_PRICE_ID=
STRIPE_BRAND_LIVE_MAX_MONTHLY_PRICE_ID=
STRIPE_BRAND_LIVE_MAX_YEARLY_PRICE_ID=
```

Existing lifetime purchases and subscriptions keep their original plan, price, service period and stored allowances. Leave their Stripe records intact. The personal outfit planner uses its own separate checkout. The language switcher changes the interface and price formatting while the charge currency remains USD.

## Test Stripe fulfillment

Configure a Stripe sandbox webhook destination for `https://YOUR-STAGING-HOST/api/brands/billing/webhook`. Enable these events on the business endpoint in each Stripe environment.

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `invoice.paid`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `charge.refunded`
- `charge.dispute.created`
- `charge.dispute.funds_withdrawn`

For a local sandbox exercise, use the Stripe CLI in test mode. These commands authenticate with Stripe and start forwarding test events to the local app. Copy the listener’s signing secret into the local server environment and restart the app. [Stripe CLI forwarding](https://docs.stripe.com/cli/listen) and [webhook verification](https://docs.stripe.com/webhooks).

```powershell
stripe login
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,invoice.paid,customer.subscription.updated,customer.subscription.deleted,charge.refunded,charge.dispute.created,charge.dispute.funds_withdrawn --forward-to http://localhost:3000/api/brands/billing/webhook
```

Create a workspace with a test user, select a package on the business billing page, then complete the app-created test Checkout Session with Stripe’s published success test card (`4242 4242 4242 4242`). A generic CLI-generated Checkout fixture has no WearIt order ID. It cannot validate package fulfillment. Verify the paid test session against the staged order, its one entitlement and its two grant entries. Retry delivery from the sandbox Events dashboard. Both delivery attempts must resolve to the same entitlement and ledger grants. For a registered sandbox endpoint the CLI can redeliver the same event using the command below. [Stripe testing](https://docs.stripe.com/testing), [Checkout fulfillment](https://docs.stripe.com/payments/checkout/fulfill-orders), [event resend](https://docs.stripe.com/cli/events/resend).

```powershell
stripe events resend evt_REPLACE --webhook-endpoint=we_REPLACE
```

The local automated fixtures verify signed and tampered payloads, paid and unpaid sessions, exact price/amount checks, coupons, duplicate fulfillment, out-of-order refunds, workspace isolation and concurrent spend. These commands use local test data.

```powershell
node --import tsx --test tests/brand-billing.test.mjs tests/brand-ledger.test.mjs tests/brand-growth.test.mjs
$env:WEARIT_PG_BIN='C:\Program Files\PostgreSQL\17\bin'
node --test tests/platform-concurrency.test.mjs
```

## Budget and balance configuration

| Setting | Meaning |
| --- | --- |
| `BRAND_PROVIDER_PAUSED` | Set to `true` to pause new reservations immediately after the server configuration takes effect. |
| `FAL_APPLICATION_BUDGET_USD`, `SCRAPECREATORS_APPLICATION_BUDGET_USD`, `GEMINI_BRAND_APPLICATION_BUDGET_USD` | Independent cumulative business spending ceilings. Missing or zero pauses the provider. The proposed initial fal ceiling is $25. |
| `FAL_VERIFIED_BALANCE_USD`, `FAL_BALANCE_VERIFIED_AT`, `FAL_MINIMUM_RESERVE_USD` | Actual provider balance checked by the administrator, the UTC ISO timestamp of that check and a reserve of at least $8. Snapshots expire after 24 hours. |
| `BRAND_DAILY_GENERATION_JOBS`, `BRAND_DAILY_RESEARCH_JOBS` | Per-user rolling 24-hour operation limits. Defaults are 10 for each category. |
| `BRAND_DAILY_GENERATION_USD`, `BRAND_DAILY_RESEARCH_USD` | Per-user rolling 24-hour cost limits. Defaults are $1 for each category. |
| `BRAND_MAX_CONCURRENT_JOBS` | Per-user concurrent queued, processing and unresolved reservations. Default is 2. |
| `ENABLE_LIVE_GENERATION_TESTS`, `FAL_LIVE_TEST_BUDGET_USD` | Leave disabled and zero until separately authorized. When enabled, the test ceiling is also bounded by the application ceiling and $3. |

The reported $33 starting balance is never used as a verified reading. Check the real remaining balance before enabling paid generation. Personal fittings share the fal balance and use separate personal spending limits. Allow for outstanding personal fittings and other account commitments when setting the business allocation, and refresh the verified balance after spending from either workflow. [fal guide](BRANDS-FAL.md) · [Personal fitting room](FITTING-ROOM.md) · [AdRadar guide](BRANDS-ADRADAR.md)

## Read-only operator checks

Use a trusted administrator database session. Browser roles have no ledger mutation or payment-review permission. Provider totals below are in USD. A value with an estimated-cost basis can differ from the eventual provider invoice.

```sql
select provider, state, count(*) as jobs,
       sum(coalesce(actual_micros,estimate_micros))/1000000.0 as accounted_usd
from public.brand_jobs
where state <> 'failed'
group by provider,state order by provider,state;

select provider, job_id, reserved_micros/1000000.0 as committed_usd,
       ceiling_micros/1000000.0 as ceiling_usd, created_at
from public.brand_spend_alerts order by created_at desc limit 50;

select id,workspace_id,provider,provider_request_id,operation,state,credits,
       estimate_micros/1000000.0 as reserved_usd,created_at,updated_at
from public.brand_jobs
where state='requires_reconciliation'
   or (state in ('queued','processing') and created_at<now()-interval '1 hour')
order by created_at limit 100;

select e.id as purchase,e.plan,e.state,e.amount_paid,e.generation,e.research,e.expires_at,
       count(h.event_id) as hold_events
from public.brand_entitlements e
left join public.brand_payment_holds h on h.payment_intent=e.payment_intent
where e.state='on_hold'
group by e.id order by e.purchased_at desc;

select entitlement_id,kind,reason,count(*) as entries,sum(delta) as credit_change
from public.brand_credit_ledger
group by entitlement_id,kind,reason order by entitlement_id,kind,reason;
```

The alert table records reservations at or above 80 percent of a provider ceiling. No automatic top-up or paid retry runs. For an ambiguous job, use its stored provider request ID to compare provider status and billing evidence. Preserve an unresolved reservation while the outcome is unknown. A completed generation also requires the authorized output to be stored in WearIt. Confirmed unbilled failures may be closed through the service-only settlement function. Terminal settlements are idempotent. A failed settlement with a nonzero charge is rejected.

## Demand Radar receipts

Demand Radar tags each DataForSEO task with the WearBrief job UUID. The application saves the returned task ID in `brand_jobs.provider_request_id` in the same transaction as the report and actual USD micro-units. The budget in `DATAFORSEO_DEMAND_BUDGET_USD` covers cumulative commitments across workspaces. Existing user research and concurrency limits also apply. A fresh successful report can be reused by its workspace for seven days. Its original request key continues to retrieve the same result after those seven days.

If a request times out, use the job UUID or provider task ID to find the receipt in the provider account. The reservation remains counted until an operator verifies the outcome. The service-only `brand_finish_demand` function accepts the job UUID, provider task ID, settlement state, result JSON and actual USD micro-units. Use `failed` and zero only for a confirmed unbilled failure. Recovering a successful report requires the matching original provider evidence. For a confirmed billed request with unrecoverable data, record the verified cost with `completed` and an outcome such as `{"outcome":"unavailable"}`. The application excludes those entries from saved reports and the successful-result cache.

## Refund and dispute review

For business payments with automatic tax, `brand_entitlements.amount_paid` records the settled package value after discount and excluding tax. Compare partial refunds on that same basis when supplying retained cents to an operator review. Use Stripe's verified receipt for the gross charge and tax breakdown. A price may inherit its inclusive or exclusive tax behavior from the account. [Stripe price tax behavior](https://docs.stripe.com/tax/products-prices-tax-codes-tax-behavior)

A confirmed refund or new dispute freezes the associated purchase and removes its spendable balance. Events arriving before payment fulfillment block its grant. Duplicate webhook deliveries cannot resurrect or repeatedly revoke the purchase. Other purchases retain their own balances.

Review the payment in the Stripe test account, all associated hold events and the business job ledger. A service administrator can record the verified final outcome using `brand_review_payment(p_entitlement,p_review,p_expected_holds,p_retained_cents,p_operator,p_evidence)`. Supply a new review UUID, the current hold-event count, the actual USD cents retained, an operator identifier and a short non-sensitive evidence reference. A lost payment uses zero retained cents. A won dispute can use the original retained amount. A partial refund uses the verified remaining amount. Each hold set supports one final review. An unchanged retry reuses the same review UUID.

For a positive retained amount, the procedure restores only the proportionate original credits left after spent and outstanding usage. The original access expiry continues to apply. Full losses restore zero credits. Reviews and ledger entries are retained for auditing. There is no public HTTP endpoint for operator review.
