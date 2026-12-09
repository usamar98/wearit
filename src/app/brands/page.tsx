import { BrandPageSchema } from "@/components/brands/BrandPageSchema";
import Link from "next/link";
import Image from "next/image";
import CampaignWorkflow from "@/components/home/CampaignWorkflow";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { brandMetadata } from "@/lib/brands/marketing";
export const generateMetadata = () => brandMetadata("/brands");
export default function Brands() {
  return (
    <>
      <BrandPageSchema page="/brands" />
      <section className="brands-hero">
        <div className="brand-hero-text">
          <p className="brand-kicker">
            <span /> Product campaigns for clothing brands
          </p>
          <h1>
            Your product. Your brand. <em>An entire campaign.</em>
          </h1>
          <p>
            Paste a product link or upload a garment photo. Approve the on-model look,
            then download an image ad, a carousel and a short video in one ZIP.
          </p>
          <div className="brand-toolbar">
            <Link className="brand-primary" href="/brands/dashboard?new=1">
              Create campaign <ArrowUpRight size={17} />
            </Link>
            <Link className="brand-plain" href="/brands/pricing">
              See pricing <ChevronRight size={16} />
            </Link>
          </div>
        </div>
        <div className="brand-hero-art">
          <Image
            priority
            src="/editorial/winter-edit.webp"
            alt="Fashion editorial styled in layered winter clothing"
            fill
            sizes="(max-width: 760px) 100vw, 53vw"
          />
          <div className="brand-cover">
            <span>Studio Vale</span>
            <strong>
              The winter
              <br />
              <i>edition.</i>
            </strong>
            <small>Example campaign artwork</small>
          </div>
        </div>
      </section>
      <CampaignWorkflow />
    </>
  );
}
