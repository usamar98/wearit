export default function MicroBillingStart({ plan }: { plan: string }) {
  return <form action="/api/brands/billing/workspace" method="post" className="member-form">
    <p>Set up your business billing account to view payment options.</p>
    <input type="hidden" name="plan" value={plan} />
    <button className="button">Continue to billing</button>
  </form>;
}
