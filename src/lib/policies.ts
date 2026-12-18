export const operator = "Wear Brief";
export const supportEmail = "team@wearbrief.com";
const support = [
  "Contact Wear Brief",
  "Wear Brief operates www.wearbrief.com. For help with an account, privacy or a payment, contact team@wearbrief.com. Include your receipt reference for payment questions. Never send a password, full card number or personal photo.",
] as const;
export const policies = {
  privacy: {
    title: "Privacy policy",
    lead: "Browse the studio or plan an outfit without an account. Sign in to create and save studio projects.",
    sections: [
      [
        "Fashion studio",
        "When you add a product, WearBrief uploads your photo or fetches the image from the store page you provide. We store project media, directions, job status and results in Supabase for members of your workspace. When you request generation, we share the selected images and creative directions with fal for processing. Private media uses temporary access links. Contact support to request deletion.",
      ],
      [
        "Your plans and photos",
        "Device saves use local browser storage. Remove a look under Saved looks or clear site data. A working copy of a plan can stay in this tab until you close it. If you sign in and save a look, Supabase stores the pieces, preferences, prices and product links for your account. Saved plans exclude uploaded photos.",
      ],
      [
        "Outfit planner photo analysis",
        "Your chosen inspiration photo stays in this tab unless you consent to analysis. WearBrief sends a resized copy to Google Gemini to describe the clothing and estimate replacement prices. Remove the local reference with the close button or close the tab. WearBrief does not store this upload on its servers. Google applies its own API data retention terms.",
      ],
      [
        "Try-on previews",
        "With permission, WearBrief sends your portrait and the garment image to fal. WearBrief does not store those images in the Look Pass database. We request that fal exclude input and output from request history and expire hosted media after one hour. Provider logs may follow other schedules. We keep the job identifier and status to deliver your preview. Remove the preview to clear its reference or contact support about deletion.",
      ],
      [
        "Stores and shopping",
        "Product searches can send clothing descriptions and sizes to DataForSEO or SerpApi. Stores receive your visit when you follow a link and have their own privacy policies.",
      ],
      [
        "Accounts and payments",
        "Supabase manages login and email verification. Google handles Google sign-in and Stripe processes payments. We retain billing references, usage records and order status for account management, support and applicable recordkeeping. Account deletion is available in Settings. Contact us to request access, correction or deletion, including for earlier uploads.",
      ],
      [
        "Usage",
        "Session cookies support authentication. We use a daily keyed request identifier for spending limits. Optional usage measurement records a random browser identifier and actions such as saving an outfit or visiting a store. It excludes photos, names and product links.",
      ],
      support,
    ],
  },
  terms: {
    title: "Terms of service",
    lead: "WearBrief helps adults aged 18 and over create fashion photography and video or plan outfits. Use only accounts and images you have permission to use.",
    sections: [
      [
        "Studio projects",
        "Use product pages and images you have permission to use commercially. Get permission from anyone shown in a model reference. Check generated images and video for accurate product details before publishing. Review the cost shown in the studio before each generation. Studio membership and personal Look Pass purchases are separate.",
      ],
      [
        "Using photos",
        "You authorize the processing needed for the features you request. Do not submit nonconsensual images, sexualized transformations or images that misuse someone’s identity.",
      ],
      [
        "Prices and fit",
        "Sample prices and AI estimates are illustrative. A try-on is a visual approximation. Check the exact size, price, availability, shipping and delivery date with the store. The retailer handles checkout, delivery and returns.",
      ],
      [
        "Look Pass",
        "A Look Pass is a one-time US$7 purchase for one occasion. It covers two additional outfit options and two supported single-garment previews. Taxes may apply. Clothing is separate. Save your temporary preview before closing it.",
      ],
      [
        "Existing memberships",
        "Existing subscriptions renew under their original checkout terms until canceled. Use Billing to review payment history or manage renewal. Previously purchased balances remain separate from Look Pass orders.",
      ],
      support,
    ],
  },
  refunds: {
    title: "Refund policy",
    lead: "Studio subscriptions renew until canceled. Personal Look Pass payments are one-time charges.",
    sections: [
      [
        "Delivery",
        "After Stripe confirms payment, open your pass under Saved looks. If confirmation is delayed, check there before paying again.",
      ],
      [
        "Preview issues",
        "Return to the pass to check a pending request. A confirmed failed preview releases its slot for a retry. Download completed images promptly. A deleted or expired delivered image does not restore a slot.",
      ],
      [
        "Requesting help",
        "If you were charged twice, paid for an undelivered pass or cannot complete a preview after a retry, contact us with your receipt reference and payment date. We review the payment and delivery record and reply by email. This does not limit applicable consumer rights.",
      ],
      [
        "Other purchases",
        "Cancel recurring memberships through Billing. To request a refund, contact support separately. Retailer orders follow the store’s return and refund policies.",
      ],
      support,
    ],
  },
} as const;
