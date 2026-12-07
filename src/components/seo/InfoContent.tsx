import Link from "next/link";
export function InfoContent({ path }: { path: string }) {
  if (path === "/contact") {
    const email = process.env.WEARIT_SUPPORT_EMAIL;
    return (
      <div className="editorial-prose">
        <h2>Account, billing and photos</h2>
        <p>
          Check your <Link href="/usage">credit history</Link> for a specific
          search or fitting, visit <Link href="/billing">Billing</Link> for
          invoices and cancellation, or use{" "}
          <Link href="/account/settings">account settings</Link> to manage your
          information.
        </p>
        <h2>Contact support</h2>
        {email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? (
          <p>
            Email <a href={"mailto:" + email}>{email}</a>. Include the relevant
            date and feature. Keep photos, passwords, payment details and
            private share links out of your message.
          </p>
        ) : (
          <p>
            A public support email will appear here when the operator enables
            it. For a shared look, use the report action on that look’s page.
          </p>
        )}
        <h2>Clothing orders</h2>
        <p>
          For order tracking, sizing, shipping or returns, contact the retailer
          on your receipt. WearBrief handles the shopping search and membership.
        </p>
      </div>
    );
  }
  if (path === "/about")
    return (
      <div className="editorial-prose">
        <h2>What does WearBrief do for clothing brands?</h2>
        <p>
          WearBrief turns a garment photo into on-model photography, editable
          fashion ads and short campaign videos. Inside the{" "}
          <Link href="/brands/fashion-campaign-generator">Campaign Builder</Link>,
          a brand can approve a photo once and use that same image across its
          campaign. The <Link href="/brands/demo">sample editor</Link> lets visitors
          try layouts with an example garment.
        </p>
        <h2>How does Personal WearBrief help shoppers?</h2>
        <p>
          In <Link href="/personal">Personal WearBrief</Link>, start with a
          screenshot, a garment in mind or a total budget. Product
          matches link to the retailers that supply them.
        </p>
        <h2>What you can try</h2>
        <p>
          The{" "}
          <Link href="/outfit-budget-calculator">outfit budget calculator</Link>{" "}
          works locally. The fitting room lets you prepare a photo and garment
          before you decide to use a generation credit.{" "}
          <Link href="/pricing">Membership options</Link> show the allowances
          for each plan.
        </p>
        <h2>Our editorial work</h2>
        <p>
          WearBrief publishes practical shopping guides and illustrative fashion
          images. The illustrations show styling ideas. Live results identify
          their merchant, reported price and checking time.
        </p>
        <Link className="line-link" href="/methodology">
          Read our matching methodology
        </Link>
      </div>
    );
  return (
    <div className="editorial-prose">
      <h2>How does WearBrief identify clothing?</h2>
      <p>
        Visual search uses the inspiration image you choose and the configured
        shopping provider’s Google image results. A similar shape or color can
        produce a match. Verify details such as labels, seams and model numbers
        on the retailer page before assuming an exact identification.
      </p>
      <h2>What does the displayed price cover?</h2>
      <p>
        WearBrief stores the reported price, currency and checking time. Shipping
        contributes to a delivered amount when it is reported. Tax, member
        discounts, size and availability can change what you pay at checkout.
        Short-lived search caches can reuse an earlier report.
      </p>
      <h2>How are outfit budgets calculated?</h2>
      <p>
        The stylist suggests garment queries. The builder combines actual
        eligible offers in one currency and checks the sum against the limit you
        chose. Fewer than three boards may qualify. The free budget worksheet
        shows spending targets you can change.
      </p>
      <h2>Can virtual try-on tell me my size?</h2>
      <p>
        WearBrief uses the FASHN model on fal to show how one garment might
        look on you. For sizing, compare your measurements with the retailer’s
        size guide and check the fabric details for stretch. WearBrief keeps a personal
        fitting private unless you deliberately share it.
      </p>
      <p>
        Explore the <Link href="/virtual-try-on">fitting room</Link>,{" "}
        <Link href="/clothing-price-comparison">price comparison</Link> or{" "}
        <Link href="/contact">contact WearBrief</Link> about a listing.
      </p>
    </div>
  );
}
