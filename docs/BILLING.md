# Stripe and credit fulfillment

## Configure a Stripe sandbox

1. Use a Stripe sandbox for WearIt development. Configure a separate Supabase staging project and a staging app URL. Each environment needs its own database, Stripe secret, webhook secret and price IDs. WearIt rejects live keys unless the server environment explicitly enables live billing. [Stripe testing](https://docs.stripe.com/testing)
2. In the sandbox Product catalog, create the four USD prices below. Give every product a WearIt name and add product metadata `app=wearit`. Put each Price ID in the matching server variable in `.env.local`. The server validates the amount, USD currency, interval, and active state before opening Checkout.
3. Create a dedicated billing portal configuration and set `STRIPE_PORTAL_CONFIGURATION_ID`. Enable invoices, payment method changes, and cancellation at the end of the paid period. Keep plan switching, quantity changes and prorations disabled for this initial catalog. A customer can purchase their next plan when their current subscription ends. [Portal configuration](https://docs.stripe.com/customer-management/configure-portal)
4. Set `NEXT_PUBLIC_APP_URL` to the exact application origin. Set `STRIPE_SECRET_KEY` to the sandbox secret. Use Stripe-hosted Checkout and the portal. Add the signed event destination below before testing fulfillment.
5. Set the correct tax code, tax behavior, customer-facing merchant name, support contact, receipts, refund disclosures, renewal notices and cancellation policy for your business and markets. Review any applicable digital-service tax registrations before enabling `STRIPE_AUTOMATIC_TAX=true`. Configure Stripe receipts and failed-payment emails in the same environment.

| Product | Price | Environment variable | Each grant |
| --- | --- | --- | --- |
| WearIt Basic | $9 monthly | STRIPE_BASIC_PRICE_ID | 10 fittings and 20 searches monthly |
| WearIt Style Pass | $29 once | STRIPE_STYLE_PASS_PRICE_ID | 40 fittings and 60 searches |
| WearIt Premium | $29 monthly | STRIPE_PREMIUM_PRICE_ID | 60 fittings and 100 searches monthly |
| WearIt Annual | $79 annually | STRIPE_ANNUAL_PRICE_ID | 10 fittings and 20 searches each month |

Optional $9, $19 and $39 fitting packs appear in Billing when both the corresponding `STRIPE_CREDIT_PACK_{SMALL,MEDIUM,LARGE}_PRICE_ID` and positive `CREDIT_PACK_{SMALL,MEDIUM,LARGE}_TRYONS` are set. Calculate a sustainable quantity using your contracted provider cost, card fees and refund allowance before enabling each pack. Keep fulfillment quantities stable for in-flight Checkouts. To change a bundle, give it a new price and coordinate the change after outstanding sessions expire.

## Webhook

Register a **snapshot** destination with API version `2026-11-18.endive`, matching the pinned Stripe Node SDK. Use the path `/api/billing/webhook`. Subscribe to these events and put this destination's signing secret in `STRIPE_WEBHOOK_SECRET`. A locally forwarded listener has its own signing secret. [Stripe webhook setup](https://docs.stripe.com/webhooks)

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `invoice.paid`
- `invoice.payment_failed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `charge.refunded`

Local forwarding command:

```sh
stripe listen --forward-to http://localhost:3000/api/billing/webhook
```

Checkout sets `app=wearit`, user UUID, and plan metadata. The server creates a dedicated Stripe customer per WearIt account, records the customer ID server-side, and matches verified events to that customer. Use WearIt products and metadata when reconciling revenue in a shared Stripe account. Store production and sandbox data in separate Supabase projects. The live-mode flag on each event must match the configured Stripe environment.

A paid one-time session grants its bundle once. Subscription checkout creates the subscription. A successfully paid regular subscription invoice establishes its entitlement. Annual invoices unlock a single monthly grant when the customer next accesses credits. The original billing anchor determines month boundaries, including short months. A unique entitlement key prevents double grants on refresh. Unused recurring credits expire at the next boundary. Purchased credits have no scheduled expiry. Failed invoices do not open a new period. The current Stripe subscription status and cancellation timestamp govern account display and early termination. [Subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)

Paid invoices from the supported catalog should have a single card payment. Unusual reconciliations such as manually split invoice payments require operator review. Review failed event delivery in Stripe and resend it after resolving the cause. A refund reduces the corresponding entitlement proportionally and rounds usable credits down to a whole number. Full refunds remove unused credits for that purchase. The expenditure ledger retains already-incurred provider spend.

## Verify before enabling live billing

- Sign in as a fresh sandbox customer. Buy each plan through `/billing` using Stripe test payment methods. Compare the paid event, billing history and available credits. Open the portal and download a sandbox invoice.
- Replay a successfully delivered event in the Stripe sandbox. The same purchase must appear once. Test a partial and full refund, a declined renewal, resubscription after cancellation, and annual renewal with Stripe's sandbox clock. [Testing Billing](https://docs.stripe.com/billing/testing)
- Verify failure emails, taxes, cancellation timing and business disclosures. Confirm products, webhook destination and portal configuration are scoped to WearIt before copying reviewed settings to the production environment.

The supplied tests exercise PostgreSQL reservations, duplicate and out-of-order billing events, refunds, expiration, authorization and Stripe signature verification using synthetic identifiers and local data.
