import Discover from "@/components/shopping/discover";
import FittingRoom from "@/components/wardrobe/FittingRoom";
import "@/components/wardrobe/wardrobe.css";
import { collectionByPath } from "@/lib/acquisition/looks";
import { BudgetCalculator, LookPlanner } from "./Planner";
import { PriceComparison, DesignerAlternatives } from "./ShoppingTools";
import "./acquisition.css";

export function AcquisitionTool({ path }: { path: string }) {
  let content;
  if (path === "/virtual-try-on") content = <FittingRoom embedded />;
  else if (
    path === "/find-clothes-from-picture" ||
    path === "/find-outfits-from-screenshot"
  ) {
    const picture = path === "/find-clothes-from-picture";
    content = (
      <>
        <h2>
          {picture
            ? "Prepare your garment photo"
            : "Crop your outfit screenshot"}
        </h2>
        <Discover
          initialMode="image"
          embedded={picture ? "picture" : "screenshot"}
          exactEnabled={process.env.SHOPPING_PROVIDER === "serpapi"}
        />
      </>
    );
  } else if (path === "/outfit-budget-calculator")
    content = <BudgetCalculator />;
  else if (path === "/clothing-price-comparison") content = <PriceComparison />;
  else if (path === "/designer-alternatives")
    content = <DesignerAlternatives />;
  else if (
    collectionByPath[path] ||
    [
      "/ai-outfit-generator",
      "/ai-fashion-stylist",
      "/outfits/under-100",
      "/outfits/under-150",
    ].includes(path)
  )
    content = <LookPlanner key={path} path={path} />;
  else return null;
  return <div className="acquisition-widget">{content}</div>;
}
