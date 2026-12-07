import Link from "next/link";
import { Plus } from "lucide-react";

const questions = [
  {
    question: "What can I wear to an office holiday party straight from work?",
    answer:
      "Keep your work shirt and charcoal trousers. For a restaurant dinner, add a tailored jacket and a silver pendant. For a casual team lunch, a fine knit and loafers work with the same trousers.",
    href: "/occasions/office-holiday-party-outfits",
    link: "Plan a desk-to-dinner outfit",
  },
  {
    question: "How can I put together a party outfit for under $100?",
    answer:
      "Start with trousers and shoes you own. For example, allow $65 for a party top, $20 for earrings and $10 for shipping and tax. That gives you a $95 plan. Adjust each allowance when you check the retailer’s total.",
    href: "/outfit-budget-calculator",
    link: "Calculate my outfit budget",
  },
  {
    question: "Can I plan an outfit using clothes I already own?",
    answer:
      "Yes. In Complete My Look, pin a piece such as your favorite jeans and add what’s missing, such as ankle boots. The jeans count as $0. You can draft the look as a guest and choose a spending limit for the boots.",
    href: "/builder",
    link: "Build a look around my clothes",
  },
  {
    question: "How do I find one piece from an outfit screenshot?",
    answer:
      "Choose your screenshot and move the selection frame over the jacket, dress or shoes you want. Preview the crop on your device. When you confirm and search, WearBrief looks for similar pieces. Each new external search uses one search credit.",
    href: "/find-outfits-from-screenshot",
    link: "Select a piece from a screenshot",
  },
  {
    question: "Can I see how a dress might look on me?",
    answer:
      "Explore the free before-and-after example in the virtual fitting room. For a personal preview, choose a clear portrait and one garment, then confirm photo permission and use a try-on credit. Check the retailer’s measurements to choose a size.",
    href: "/virtual-try-on",
    link: "Explore virtual try-on",
  },
  {
    question: "How do I compare prices before buying an outfit?",
    answer:
      "Compare the same size and color across shops. A $40 top with $8 delivery costs more than a $45 top with free delivery. Check delivery dates, stock, taxes and returns at the retailer, where you place your order.",
    href: "/clothing-price-comparison",
    link: "Compare two clothing offers",
  },
  {
    question: "Who can see my closet and fitting photos?",
    answer:
      "Your closet photos and fitting results stay in your private library. You can share a selected fitting by creating a link in Saved Looks and revoke it later. Garment photos from your personal closet stay private when you share a look.",
    href: "/privacy",
    link: "Read about photo privacy",
  },
] as const;

export function OutfitQuestions() {
  return (
    <section
      className="faq-section"
      id="outfit-faqs"
      aria-labelledby="outfit-faqs-title"
    >
      <div>
        <h2 id="outfit-faqs-title">
          Outfit planning <i>FAQs.</i>
        </h2>
      </div>
      <div>
        {questions.map(({ question, answer, href, link }) => (
          <details key={question}>
            <summary>
              {question}
              <Plus size={17} aria-hidden="true" />
            </summary>
            <p>{answer}</p>
            <Link className="line-link" href={href}>
              {link}
            </Link>
          </details>
        ))}
      </div>
    </section>
  );
}
