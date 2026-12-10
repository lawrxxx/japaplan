import type { ProductId } from "@/lib/types";

/**
 * Single source of truth for prices. The server always computes the charge from this
 * table — the browser never sends an amount.
 */
export interface Product {
  id: ProductId;
  name: string;
  short: string;
  priceNgn: number;
  description: string;
  includes: string[];
  /** products unlocked by buying this one */
  grants: ProductId[];
  featured?: boolean;
}

export const products: Record<ProductId, Product> = {
  eligibility_report: {
    id: "eligibility_report",
    name: "Detailed eligibility report",
    short: "Eligibility report",
    priceNgn: 1000,
    description: "A factor-by-factor assessment across every supported pathway, with indicative points scores and what to improve.",
    includes: [
      "Assessment against every pathway in Canada, the UK and Australia",
      "Rural Community Immigration Program: requirement gap analysis and community selection report",
      "Factor-by-factor breakdown with your gaps",
      "Indicative Canada FSW and Australia points estimates",
      "Ranked pathway recommendations for your profile",
    ],
    grants: ["eligibility_report"],
  },
  budget_report: {
    id: "budget_report",
    name: "Migration budget report",
    short: "Budget report",
    priceNgn: 500,
    description: "A detailed cost breakdown in naira with a monthly savings plan towards your move.",
    includes: [
      "Itemised costs: official fees, estimates and variable expenses",
      "Proof-of-funds target separated from money you spend",
      "Monthly savings plan based on your target date",
      "Comparison of your budget with your chosen pathway",
    ],
    grants: ["budget_report"],
  },
  roadmap: {
    id: "roadmap",
    name: "Personalised roadmap",
    short: "Roadmap",
    priceNgn: 1500,
    description: "A dated, step-by-step plan for your chosen pathway with personal tasks based on your gaps.",
    includes: [
      "Target dates for each stage of your pathway (11 stages for the Rural Community Immigration Program)",
      "Extra tasks generated from your eligibility gaps",
      "Document preparation checklist",
      "Estimated application timeline",
    ],
    grants: ["roadmap"],
  },
  bundle: {
    id: "bundle",
    name: "Complete migration bundle",
    short: "Complete bundle",
    priceNgn: 3000,
    description: "Everything JapaPlan offers in one downloadable PDF report, saved on this device.",
    includes: [
      "Personalised eligibility assessment",
      "Recommended migration pathways",
      "Detailed migration cost breakdown",
      "Personalised step-by-step roadmap",
      "Document preparation checklist",
      "Estimated application timeline",
      "Downloadable PDF report",
      "Saved access to your purchased report",
    ],
    grants: ["eligibility_report", "budget_report", "roadmap", "bundle"],
    featured: true,
  },
};

export const productList: Product[] = [products.bundle, products.eligibility_report, products.roadmap, products.budget_report];

export const INDIVIDUAL_PRODUCTS: ProductId[] = ["eligibility_report", "budget_report", "roadmap"];

export function isProductId(v: unknown): v is ProductId {
  return typeof v === "string" && v in products;
}

/** Expand a set of purchased products into everything they unlock. Owning all three individual products = bundle. */
export function expandGrants(purchased: ProductId[]): ProductId[] {
  const set = new Set<ProductId>();
  for (const p of purchased) for (const g of products[p].grants) set.add(g);
  if (INDIVIDUAL_PRODUCTS.every((p) => set.has(p))) set.add("bundle");
  return [...set];
}

/**
 * Price to charge for `productId` given what the buyer already owns (verified).
 * - Already owned → 0 (never charge twice).
 * - Bundle → bundle price minus individual products already owned (upgrade credit).
 */
export function priceFor(productId: ProductId, owned: ProductId[]): number {
  const granted = expandGrants(owned);
  if (granted.includes(productId)) return 0;
  if (productId !== "bundle") return products[productId].priceNgn;
  const credit = INDIVIDUAL_PRODUCTS.filter((p) => granted.includes(p)).reduce((s, p) => s + products[p].priceNgn, 0);
  return Math.max(0, products.bundle.priceNgn - credit);
}
