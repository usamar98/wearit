export const policies = {
  privacy: {
    title: "Privacy policy",
    lead: "How WearBrief handles account details, payments and records from earlier features.",
    sections: [
      [
        "Who operates WearBrief",
        "Operator: [legal business name]. Privacy contact: [email and mailing address]. Effective date: [date]. These fields require founder review before launch.",
      ],
      [
        "Accounts and billing",
        "Supabase manages account authentication and private application records, including email verification and password recovery. If you choose Google sign-in, Google verifies your identity. Stripe processes payments. WearBrief stores identifiers, fulfillment records, billing status and usage needed to manage your membership.",
      ],
      [
        "Photos and fitting results",
        "If you previously requested a fitting, WearBrief sent the selected portrait and garment photo to fal to generate a preview. Photos and finished previews were stored privately. You can request account deletion in Settings or contact support about previously uploaded material.",
      ],
      [
        "Personal closet",
        "Private closet records from earlier use may contain garment names, categories, photos and saved outfit choices.",
      ],
      [
        "Provider retention",
        "WearBrief asked fal to return fitting previews directly to its server and to exclude the photos and preview from request history. fal may retain request metadata, and the model operator manages its own logs.",
      ],
      [
        "Visual search and styling",
        "Earlier image searches sent the selected inspiration image to the configured search provider for Google image matching. Styling requests sent the preferences and inspiration images you chose to Gemini.",
      ],
      [
        "Sharing",
        "The public sharing pages have closed. Previously exported or downloaded copies remain with their recipients.",
      ],
      [
        "Cookies and usage",
        "WearBrief uses cookies for sign-in and operational records for billing and abuse prevention. Contact support about earlier optional measurement data. Account deletion is available in Settings.",
      ],
      [
        "Your questions and rights",
        "Contact [privacy email] to request access, correction or deletion. Founder review: specify the operating jurisdiction, lawful bases, regional rights, international transfers, processor contracts, backup retention and statutory billing retention before publication.",
      ],
    ],
  },
  terms: {
    title: "Terms of service",
    lead: "Terms for using a WearBrief account and managing a membership.",
    sections: [
      [
        "Agreement and eligibility",
        "Operator: [legal business name and address]. Effective date: [date]. WearBrief is intended for adults aged 18 and over. Contact [support email] with questions about an account or payment.",
      ],
      [
        "Using photographs",
        "Upload only images you have permission to use and share. You grant the permissions needed to process the specific features you select. Nonconsensual imagery, sexualized transformations and misuse of another person’s likeness are prohibited.",
      ],
      [
        "Retailer purchases",
        "For purchases made through previously listed retailers, the merchant sets prices, delivery terms and returns. Contact the merchant about your order.",
      ],
      [
        "Fitting and styling",
        "Previously generated fitting results simulate the appearance of a garment. Pattern details and proportions may differ from the item.",
      ],
      [
        "Plans, renewals and credits",
        "Paid subscriptions renew at the terms shown at checkout until canceled. Cancel from Billing using the customer portal. Recurring credits refresh monthly. One-time Style Pass and credit packs have no scheduled expiry. A search credit covers one external shopping request.",
      ],
      [
        "Service and disputes",
        "Founder review: add applicable consumer protections, governing law, dispute process, support response policy and business-specific liability terms. Refer to the refund policy for payment disputes.",
      ],
    ],
  },
  refunds: {
    title: "Refund policy",
    lead: "Help with membership payments, previous orders and refund requests.",
    sections: [
      [
        "Requests for WearBrief payments",
        "Contact [billing support email] with your account email and invoice or receipt reference. Keep card numbers and personal photos out of support messages. Operator: [legal business name]. Effective date: [date].",
      ],
      [
        "Failed generations and searches",
        "A confirmed failed operation releases its credit reservation. A request already submitted to a provider can remain pending while its result is reconciled. Contact support with your account email and the date of the request.",
      ],
      [
        "Subscriptions and one-time purchases",
        "You can cancel future renewals in Billing. Cancellation and a refund are separate actions. Founder review: publish the refund window, treatment of used credits and partial refunds, timelines and any mandatory local rights before accepting payments.",
      ],
      [
        "Clothing purchased elsewhere",
        "For a garment purchased from a retailer, use that retailer’s return or refund process and your original order reference.",
      ],
    ],
  },
} as const;
