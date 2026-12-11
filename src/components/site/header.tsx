"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Calculator,
  ChevronDown,
  Compass,
  FileCheck2,
  FileText,
  Globe2,
  GraduationCap,
  HeartPulse,
  Home,
  LayoutDashboard,
  Map,
  MapPin,
  Menu,
  Route,
  Scale,
  Sparkles,
  Tag,
  Users,
  X,
} from "lucide-react";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  desc?: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  id: string;
  label: string;
  matchPrefixes: string[];
  items: NavItem[];
  footerLink?: { href: string; label: string };
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "countries",
    label: "Countries",
    matchPrefixes: ["/countries", "/compare", "/rcip"],
    items: [
      { href: "/countries/canada", label: "Canada", desc: "Express Entry, RCIP & study", icon: MapPin },
      { href: "/countries/united-kingdom", label: "United Kingdom", desc: "Skilled Worker & healthcare", icon: MapPin },
      { href: "/countries/australia", label: "Australia", desc: "Subclass 189, 482 & study", icon: MapPin },
      { href: "/countries/new-zealand", label: "New Zealand", desc: "AEWV, Skilled Migrant & Green List", icon: MapPin },
      { href: "/countries/germany", label: "Germany", desc: "EU Blue Card & Opportunity Card", icon: MapPin },
      { href: "/compare", label: "Compare two countries", desc: "Put any two destinations side by side", icon: Scale },
    ],
    footerLink: { href: "/countries", label: "Explore all 5 country guides" },
  },
  {
    id: "pathways",
    label: "Pathways",
    matchPrefixes: ["/pathways"],
    items: [
      { href: "/pathways?goal=work", label: "Work visas", desc: "Employer-sponsored & skilled work", icon: Briefcase },
      { href: "/pathways?goal=permanent-residence", label: "Permanent residence", desc: "Points & direct settlement routes", icon: Home },
      { href: "/pathways?goal=study", label: "Study routes", desc: "University & college permits", icon: GraduationCap },
      { href: "/pathways?goal=healthcare", label: "Healthcare careers", desc: "Routes for nurses, doctors & allied health", icon: HeartPulse },
      { href: "/pathways?goal=no-job-offer", label: "No job offer first", desc: "Apply before finding an employer", icon: Sparkles },
      { href: "/pathways?goal=family", label: "Move with family", desc: "Options allowing partners & dependants", icon: Users },
    ],
    footerLink: { href: "/pathways", label: "Browse all visa pathways" },
  },
  {
    id: "planning",
    label: "Planning",
    matchPrefixes: ["/guides", "/licensing", "/calculator", "/documents", "/roadmap", "/glossary"],
    items: [
      { href: "/guides", label: "Migration guides", desc: "Plain-English explainers, family, Nigeria prep & refusals", icon: BookOpen },
      { href: "/licensing", label: "Professional licensing", desc: "Regulators & registration for 11 professions abroad", icon: HeartPulse },
      { href: "/calculator", label: "Cost calculator", desc: "Estimate visa fees & living funds in naira", icon: Calculator },
      { href: "/documents", label: "Document tracker", desc: "Track transcripts, tests & clearances", icon: FileCheck2 },
      { href: "/roadmap", label: "Migration roadmap", desc: "Step-by-step preparation stages", icon: Map },
      { href: "/glossary", label: "Terms explained", desc: "Common immigration jargon in plain English", icon: FileText },
    ],
  },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDesktop, setOpenDesktop] = useState<string | null>(null);
  const [openMobileGroup, setOpenMobileGroup] = useState<string>("countries");
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setOpenDesktop(null);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenDesktop(null);
        setMobileOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDesktop(null);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, []);

  return (
    <header className="no-print sticky top-0 z-40 border-b bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />

        {/* Desktop grouped navigation */}
        <div ref={navRef} className="hidden items-center gap-1 md:flex" role="navigation" aria-label="Main">
          {NAV_GROUPS.map((group) => {
            const isOpen = openDesktop === group.id;
            const isActive = group.matchPrefixes.some((p) => pathname.startsWith(p));
            return (
              <div
                key={group.id}
                className="relative"
                onMouseEnter={() => setOpenDesktop(group.id)}
                onMouseLeave={() => setOpenDesktop((prev) => (prev === group.id ? null : prev))}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-haspopup="true"
                  onClick={() => setOpenDesktop((prev) => (prev === group.id ? null : group.id))}
                  className={cn(
                    "relative inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm transition-colors",
                    isActive || isOpen ? "font-medium text-navy-950" : "text-navy-700 hover:bg-surface hover:text-navy-950",
                  )}
                >
                  {group.label}
                  <ChevronDown className={cn("size-3.5 text-muted transition-transform", isOpen && "rotate-180")} />
                  {isActive && <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-accent-500" aria-hidden />}
                </button>

                {isOpen && (
                  <div className="absolute left-0 top-full w-[420px] pt-2">
                    <div className="overflow-hidden rounded-2xl border bg-white p-2 shadow-[var(--shadow-elevated)]">
                      <div className="grid gap-1 sm:grid-cols-2">
                        {group.items.map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setOpenDesktop(null)}
                            className="group flex items-start gap-2.5 rounded-xl p-2.5 transition-colors hover:bg-surface"
                          >
                            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-surface text-brand-700 transition-colors group-hover:bg-white">
                              <item.icon className="size-3.5" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm font-medium text-navy-950 group-hover:text-brand-700">
                                {item.label}
                              </span>
                              {item.desc && <span className="block text-xs leading-snug text-muted">{item.desc}</span>}
                            </span>
                          </Link>
                        ))}
                      </div>
                      {group.footerLink && (
                        <div className="mt-1.5 border-t pt-1.5">
                          <Link
                            href={group.footerLink.href}
                            onClick={() => setOpenDesktop(null)}
                            className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-50/70"
                          >
                            <span>{group.footerLink.label}</span>
                            <ArrowRight className="size-3.5" />
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <Link
            href="/pricing"
            className={cn(
              "relative rounded-lg px-3 py-2 text-sm transition-colors",
              pathname.startsWith("/pricing")
                ? "font-medium text-navy-950"
                : "text-navy-700 hover:bg-surface hover:text-navy-950",
            )}
          >
            Pricing
            {pathname.startsWith("/pricing") && (
              <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-accent-500" aria-hidden />
            )}
          </Link>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="hidden text-navy-700 sm:inline-flex">
            <Link href="/dashboard">
              <LayoutDashboard className="size-3.5" /> My plan
            </Link>
          </Button>
          <Button asChild size="sm" variant="brand" className="hidden sm:inline-flex">
            <Link href="/eligibility">
              Get my free report <ArrowRight className="size-3.5" />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? <X /> : <Menu />}
          </Button>
        </div>
      </div>

      {/* Mobile grouped expandable menu */}
      {mobileOpen && (
        <nav
          className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t bg-white px-4 pb-6 pt-3 shadow-[var(--shadow-raised)] md:hidden"
          aria-label="Mobile"
        >
          <div className="divide-y">
            {NAV_GROUPS.map((group) => {
              const expanded = openMobileGroup === group.id;
              return (
                <div key={group.id} className="py-1.5">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenMobileGroup((prev) => (prev === group.id ? "" : group.id))}
                    className="flex w-full items-center justify-between rounded-xl px-2 py-2.5 text-left text-sm font-semibold text-navy-950"
                  >
                    <span className="inline-flex items-center gap-2">
                      {group.id === "countries" && <Globe2 className="size-4 text-accent-600" />}
                      {group.id === "pathways" && <Route className="size-4 text-brand-700" />}
                      {group.id === "planning" && <BookOpen className="size-4 text-brand-700" />}
                      {group.label}
                    </span>
                    <ChevronDown className={cn("size-4 text-muted transition-transform", expanded && "rotate-180")} />
                  </button>
                  {expanded && (
                    <div className="space-y-0.5 pb-2 pl-2">
                      {group.items.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-navy-800 hover:bg-surface"
                        >
                          <item.icon className="size-3.5 shrink-0 text-brand-700" />
                          <span>{item.label}</span>
                        </Link>
                      ))}
                      {group.footerLink && (
                        <Link
                          href={group.footerLink.href}
                          className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-brand-700"
                        >
                          {group.footerLink.label} <ArrowRight className="size-3" />
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="space-y-1 py-2.5">
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">My migration plan</p>
              {[
                { href: "/pricing", label: "Pricing (₦0 / ₦3,000)", icon: Tag },
                { href: "/dashboard", label: "My dashboard", icon: LayoutDashboard },
                { href: "/plan", label: "My plan overview", icon: Route },
                { href: "/reports", label: "Saved reports", icon: Compass },
                { href: "/settings", label: "Data & restore purchase", icon: FileCheck2 },
                { href: "/about", label: "About & support", icon: BookOpen },
                { href: "/contact", label: "Contact support", icon: Users },
              ].map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-navy-900 hover:bg-surface",
                    pathname.startsWith(n.href) && "bg-surface font-medium",
                  )}
                >
                  <n.icon className="size-4 text-brand-700" />
                  {n.label}
                </Link>
              ))}
            </div>
          </div>

          <Button asChild variant="brand" size="lg" className="mt-3 w-full">
            <Link href="/eligibility">
              Get my free report <ArrowRight />
            </Link>
          </Button>
        </nav>
      )}
    </header>
  );
}
