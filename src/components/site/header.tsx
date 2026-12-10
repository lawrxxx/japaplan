"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Calculator, Compass, FileText, Globe2, LayoutDashboard, Map, Menu, Scale, Tag, X } from "lucide-react";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/countries", label: "Countries", icon: Globe2 },
  { href: "/compare", label: "Compare", icon: Scale },
  { href: "/calculator", label: "Cost calculator", icon: Calculator },
  { href: "/roadmap", label: "Roadmap", icon: Map },
  { href: "/pricing", label: "Pricing", icon: Tag },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="no-print sticky top-0 z-40 border-b bg-background/90 backdrop-blur-md supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV.map((n) => {
            const active = pathname.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "relative rounded-lg px-3 py-2 text-sm transition-colors",
                  active ? "font-medium text-navy-950" : "text-navy-700 hover:bg-surface hover:text-navy-950",
                )}
              >
                {n.label}
                {active && <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-accent-500" aria-hidden />}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="hidden text-navy-700 sm:inline-flex">
            <Link href="/dashboard">
              <LayoutDashboard className="size-3.5" /> Dashboard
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
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      {open && (
        <nav className="border-t bg-white px-4 pb-5 pt-3 shadow-[var(--shadow-raised)] md:hidden" aria-label="Mobile">
          <div className="space-y-1">
            {[
              ...NAV,
              { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
              { href: "/documents", label: "Documents", icon: FileText },
              { href: "/reports", label: "Saved reports", icon: Compass },
            ].map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] text-navy-900 hover:bg-surface",
                  pathname.startsWith(n.href) && "bg-surface font-medium",
                )}
              >
                <n.icon className="size-4 text-brand-700" />
                {n.label}
              </Link>
            ))}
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
