import Link from "next/link";
import { Layers, ScanFace, ScanSearch } from "lucide-react";
import { brand } from "@/lib/site";
import styles from "./studio-home.module.css";

const tools = [
  { icon: ScanFace, title: "Virtual fitting room", detail: "Preview a garment on your photo", href: "/virtual-try-on" },
  { icon: ScanSearch, title: "Find it from a photo", detail: "Search clothing from a screenshot", href: "/find-clothes-from-picture" },
  { icon: Layers, title: "Style within budget", detail: "Recreate the look for less", href: "/outfit-budget-calculator" },
];

const wardrobeLinks = [
  { href: "/discover", label: "Discover looks" },
  { href: "/closet", label: "My closet" },
  { href: "/stylist", label: "AI stylist" },
  { href: "/saved", label: "Saved looks" },
  { href: "/account", label: "My account" },
  { href: "/pricing", label: "Personal pricing" },
];

export function PersonalTools() {
  return (
    <>
      <nav className="tool-strip" aria-label={`Ways to use ${brand}`}>
        {tools.map(({ icon: Icon, title, detail, href }) => (
          <Link href={href} key={href}>
            <span className="tool-icon"><Icon size={23} strokeWidth={1.5} aria-hidden="true" /></span>
            <span><strong>{title}</strong><small>{detail}</small></span>
          </Link>
        ))}
      </nav>
      <nav className={styles.personalTools} aria-label="Personal wardrobe and account">
        {wardrobeLinks.map(({ href, label }) => (
          <Link key={href} href={href} prefetch={false}>{label}</Link>
        ))}
      </nav>
    </>
  );
}
