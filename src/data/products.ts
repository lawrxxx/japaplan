import type { ProductId } from "@/lib/types";

/**
 * Single source of truth for prices. The server always computes the charge from this
 * table, so the browser never sets an amount.
 *
 * JapaPlan has only ONE paid product: the Full Migration Report (id: "bundle", ₦3,000).
 * The three legacy product IDs below (eligibility_report, budget_report, roadmap) are
 * kept strictly so previously verified purchases remain valid and receive credit if
 * an existing customer upgrades to the Full Migration Report. They cannot be bought
 * as new items.
 */
export interface Product {
  id: ProductId;
  name: string;
  short: string;
  priceNgn: number;
  description: string;
  includes: string[];
  /** Products unlocked by owning this item. */
  grants: ProductId[];
  featured?: boolean;
  /** True only for products currently available to buy. */
  purchasable: boolean;
}

export const FULL_REPORT_PRODUCT_ID: ProductId = "bundle";

export const products: Record<ProductId, Product> = {
  bundle: {
    id: "bundle",
    name: "Full migration report",
    short: "Full migration report",
    priceNgn: 3000,
    description: "One complete, personalised plan covering all five countries, estimated costs, documents and next steps.",
    includes: [
      "Detailed analysis of your migration profile",
      "Personalised country recommendations across Canada, the UK, Australia, New Zealand and Germany",
      "Country-by-country breakdown of relevant immigration options",
      "Clear list of requirements you may need to meet and gaps to work on",
      "Estimated relocation budget in naira with a monthly savings plan",
      "Personalised checklist of documents to prepare",
      "Step-by-step migration plan with suggested timelines",
      "Practical next steps, official government links and a downloadable PDF copy",
    ],
    grants: ["eligibility_report", "budget_report", "roadmap", "bundle"],
    featured: true,
    purchasable: true,
  },
  // Legacy products: preserved strictly for verifying earlier purchases and upgrade credit.
  eligibility_report: {
    id: "eligibility_report",
    name: "Detailed eligibility report (earlier version)",
    short: "Eligibility report",
    priceNgn: 1000,
    description: "Earlier individual report product. Now included in the Full migration report.",
    includes: ["Detailed preliminary eligibility breakdown across supported pathways"],
    grants: ["eligibility_report"],
    purchasable: false,
  },
  budget_report: {
    id: "budget_report",
    name: "Migration budget report (earlier version)",
    short: "Budget report",
    priceNgn: 500,
    description: "Earlier individual report product. Now included in the Full migration report.",
    includes: ["Detailed migration cost breakdown and monthly savings plan"],
    grants: ["budget_report"],
    purchasable: false,
  },
  roadmap: {
    id: "roadmap",
    name: "Personalised roadmap (earlier version)",
    short: "Roadmap",
    priceNgn: 1500,
    description: "Earlier individual report product. Now included in the Full migration report.",
    includes: ["Personalised step-by-step migration plan and document checklist"],
    grants: ["roadmap"],
    purchasable: false,
  },
};

/** Only the Full Migration Report (₦3,000) is offered for new purchases. */
export const productList: Product[] = [products.bundle];

export const PURCHASABLE_PRODUCTS: ProductId[] = ["bundle"];

export const INDIVIDUAL_PRODUCTS: ProductId[] = ["eligibility_report", "budget_report", "roadmap"];

export function isProductId(v: unknown): v is ProductId {
  return typeof v === "string" && v in products;
}

export function isPurchasableProductId(v: unknown): v is ProductId {
  return isProductId(v) && products[v].purchasable;
}

/** Expand a set of purchased products into everything they unlock. Owning all three earlier individual products equals the full report. */
export function expandGrants(purchased: ProductId[]): ProductId[] {
  const set = new Set<ProductId>();
  for (const p of purchased) for (const g of products[p].grants) set.add(g);
  if (INDIVIDUAL_PRODUCTS.every((p) => set.has(p))) set.add("bundle");
  return [...set];
}

/**
 * Price to charge for `productId` given what the buyer already owns (verified on server).
 * - Already owned -> 0 (never charge twice).
 * - Full report ("bundle") -> ₦3,000 minus credit for any earlier individual reports owned.
 */
export function priceFor(productId: ProductId, owned: ProductId[]): number {
  const granted = expandGrants(owned);
  if (granted.includes(productId)) return 0;
  if (productId !== "bundle") return products[productId].priceNgn;
  const credit = INDIVIDUAL_PRODUCTS.filter((p) => granted.includes(p)).reduce((s, p) => s + products[p].priceNgn, 0);
  return Math.max(0, products.bundle.priceNgn - credit);
}
