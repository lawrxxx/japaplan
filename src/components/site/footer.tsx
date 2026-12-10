import Link from "next/link";
import { Logo } from "./logo";

const groups = [
  {
    title: "Explore",
    links: [
      { href: "/countries", label: "All 5 countries" },
      { href: "/compare", label: "Compare countries" },
      { href: "/eligibility", label: "Free migration report" },
      { href: "/calculator", label: "Cost calculator" },
      { href: "/roadmap", label: "Roadmap" },
      { href: "/glossary", label: "Terms explained" },
    ],
  },
  {
    title: "Your plan",
    links: [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/documents", label: "Document checklist" },
      { href: "/reports", label: "Saved reports" },
      { href: "/pricing", label: "Pricing (₦0 / ₦3,000)" },
      { href: "/settings", label: "Data & purchases" },
    ],
  },
  {
    title: "Info",
    links: [
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of service" },
      { href: "/disclaimer", label: "Disclaimer" },
      { href: "/contact", label: "Contact" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="no-print border-t bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted">Clear migration planning for Canada, the UK, Australia, New Zealand and Germany.</p>
          <p className="max-w-sm text-xs leading-relaxed text-muted">
            JapaPlan provides planning information and preliminary assessments only. It does not submit visa applications, guarantee approval or provide regulated immigration advice. Always confirm requirements on official government websites.
          </p>
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            <h4 className="text-sm font-semibold text-navy-950">{g.title}</h4>
            <ul className="mt-3 space-y-2">
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm text-muted hover:text-navy-950">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:justify-between sm:px-6">
          <span>© {new Date().getFullYear()} JapaPlan. Built for people planning their move abroad.</span>
          <span>Payments securely processed by Bachs.</span>
        </div>
      </div>
    </footer>
  );
}
