import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Logo } from "./logo";
import { pathways } from "@/data/pathways";

const groups = [
  {
    title: "Explore countries",
    links: [
      { href: "/countries/canada", label: "Canada" },
      { href: "/countries/united-kingdom", label: "United Kingdom" },
      { href: "/countries/australia", label: "Australia" },
      { href: "/countries/new-zealand", label: "New Zealand" },
      { href: "/countries/germany", label: "Germany" },
      { href: "/compare", label: "Compare countries" },
    ],
  },
  {
    title: "Migration pathways",
    links: [
      { href: "/pathways?goal=work", label: "Work visas" },
      { href: "/pathways?goal=permanent-residence", label: "Permanent residence" },
      { href: "/pathways?goal=study", label: "Study routes" },
      { href: "/pathways?goal=healthcare", label: "Healthcare careers" },
      { href: "/pathways?goal=no-job-offer", label: "Routes without a job offer" },
      { href: "/pathways", label: `All ${pathways.length} pathways` },
    ],
  },
  {
    title: "Planning & tools",
    links: [
      { href: "/eligibility", label: "Free migration report" },
      { href: "/dashboard", label: "My dashboard" },
      { href: "/plan", label: "My migration plan" },
      { href: "/reports", label: "Saved reports" },
      { href: "/calculator", label: "Cost calculator" },
      { href: "/documents", label: "Document tracker" },
      { href: "/roadmap", label: "Migration roadmap" },
      { href: "/licensing", label: "Professional licensing" },
      { href: "/guides", label: "Migration guides" },
      { href: "/glossary", label: "Terms explained" },
    ],
  },
  {
    title: "About & support",
    links: [
      { href: "/about", label: "About JapaPlan" },
      { href: "/pricing", label: "Pricing (₦0 / ₦3,000)" },
      { href: "/settings", label: "Data & restore purchase" },
      { href: "/refund-policy", label: "Refund policy" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of service" },
      { href: "/disclaimer", label: "Disclaimer" },
      { href: "/contact", label: "Contact support" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="no-print border-t border-navy-800 bg-navy-950 text-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="space-y-4 md:col-span-2 lg:col-span-1">
          <Logo inverted />
          <p className="max-w-xs text-sm leading-relaxed text-white/80">
            A calm, practical relocation guide for Canada, the UK, Australia, New Zealand and Germany.
          </p>
          <p className="max-w-sm text-xs leading-relaxed text-white/55">
            JapaPlan provides planning information and preliminary assessments only. It does not submit visa applications, guarantee approval or provide regulated immigration advice. Always confirm requirements on official government websites.
          </p>
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-200">{g.title}</h4>
            <ul className="mt-4 space-y-2.5">
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm text-white/75 transition-colors hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© {new Date().getFullYear()} JapaPlan. Built for people planning their move abroad.</span>
          <span className="inline-flex items-center gap-1.5 text-white/70">
            <ShieldCheck className="size-3.5 text-brand-200" /> Server-verified payments via Paystack, Bachs &amp; Crypto
          </span>
        </div>
      </div>
    </footer>
  );
}
