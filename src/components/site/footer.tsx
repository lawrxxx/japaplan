import Link from "next/link";
import { Logo } from "./logo";

const groups = [
  {
    title: "Plan",
    links: [
      { href: "/countries", label: "Countries" },
      { href: "/compare", label: "Compare destinations" },
      { href: "/eligibility", label: "Eligibility checker" },
      { href: "/calculator", label: "Cost calculator" },
      { href: "/roadmap", label: "Roadmap" },
      { href: "/glossary", label: "Terms explained" },
    ],
  },
  {
    title: "Your plan",
    links: [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/documents", label: "Document tracker" },
      { href: "/reports", label: "Reports" },
      { href: "/pricing", label: "Pricing" },
      { href: "/settings", label: "Data & purchases" },
    ],
  },
  {
    title: "Legal",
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
          <p className="max-w-xs text-sm text-muted">Plan your move. Know your options. Take the next step.</p>
          <p className="max-w-sm text-xs leading-relaxed text-muted">
            JapaPlan is an educational planning tool. It does not issue visas, guarantee approval or provide regulated immigration advice. Always confirm requirements on official government websites.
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
          <span>© {new Date().getFullYear()} JapaPlan. Built for people planning their move from Nigeria.</span>
          <span>Payments securely processed by Paystack.</span>
        </div>
      </div>
    </footer>
  );
}
