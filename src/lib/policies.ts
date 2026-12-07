export const policies = {
  privacy: {
    title: "Privacy policy",
    lead: "How WearBrief uses your photos, searches and account details.",
    sections: [
      [
        "Who operates WearBrief",
        "Operator: [legal business name]. Privacy contact: [email and mailing address]. Effective date: [date]. These fields require founder review before launch.",
      ],
      [
        "Accounts and billing",
        "Supabase manages account authentication and private application records. Stripe processes payments. WearBrief stores identifiers, fulfillment records, billing status and usage needed to provide your membership.",
      ],
      [
        "Photos and fitting results",
        "When you agree to a fitting, WearBrief sends the selected portrait and garment photo to fal to generate a preview with the FASHN model. WearBrief keeps your photos and finished previews in private storage. You can delete uploaded photos in the fitting room and remove previews from Saved Looks.",
      ],
      [
        "Personal closet",
        "WearBrief stores garment names, categories and optional photos in your private closet. You choose which pieces to pin to a saved outfit. Shared looks include the selected shopping products and fittings. Closet pins and their photos stay private. You can remove a garment from My closet.",
      ],
      [
        "Provider retention",
        "WearBrief asks fal to return the preview directly to our server and to exclude the photos and preview from its request history. fal may retain request metadata, and the model operator manages its own logs. Deleting a photo or preview in WearBrief removes the copy in your library.",
      ],
      [
        "Visual search and styling",
        "An image search sends the selected inspiration image to the configured search provider for Google image matching. AI styling sends the preferences and any inspiration image you explicitly choose to Gemini. The fitting-room portrait is used for the fitting you select.",
      ],
      [
        "Sharing",
        "Anyone with an active share link can view the selected material and may save a copy. Revoking a link ends access through WearBrief. Previously exported or downloaded copies remain with their recipients.",
      ],
      [
        "Cookies and usage",
        "WearBrief uses session cookies, voting controls and operational records for credit accounting and abuse prevention. Optional measurement starts when you allow it in Privacy choices. It connects a random visitor identifier and the first public landing page with tool use, registration and verified membership payments. If configured, Google Analytics receives anonymous event names and public page labels. You can turn measurement off and erase the first-party visit history in the footer. Account deletion is available in Settings.",
      ],
      [
        "Your questions and rights",
        "Contact [privacy email] to request access, correction or deletion. Founder review: specify the operating jurisdiction, lawful bases, regional rights, international transfers, processor contracts, backup retention and statutory billing retention before publication.",
      ],
    ],
  },
  terms: {
    title: "Terms of service",
    lead: "Terms for using the WearBrief fitting room and shopping tools.",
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
        "WearBrief helps you discover products from supported stores. Merchants set final prices, stock levels, delivery terms, size charts and returns. Complete and verify your order directly with the merchant.",
      ],
      [
        "Fitting and styling",
        "AI fitting results simulate the appearance of a single garment. Pattern details and proportions may differ from the item. Select your size using retailer measurements and check event delivery dates at checkout.",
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
    lead: "Membership billing, failed operations and retailer returns.",
    sections: [
      [
        "Requests for WearBrief payments",
        "Contact [billing support email] with your account email and invoice or receipt reference. Keep card numbers and personal photos out of support messages. Operator: [legal business name]. Effective date: [date].",
      ],
      [
        "Failed generations and searches",
        "WearBrief reserves a credit before an eligible provider request. A confirmed failed operation releases its reservation. A request with an uncertain submission can remain pending while the provider result is reconciled. Review the transaction in Usage.",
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
