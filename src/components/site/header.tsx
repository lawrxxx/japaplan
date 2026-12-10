"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/countries", label: "Countries" },
  { href: "/compare", label: "Compare" },
  { href: "/calculator", label: "Cost calculator" },
  { href: "/roadmap", label: "Roadmap" },
  { href: "/pricing", label: "Pricing" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="no-print sticky top-0 z-40 border-b bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "rounded-lg px-3 py-2 text-sm text-navy-700 hover:bg-surface hover:text-navy-950",
                pathname.startsWith(n.href) && "font-medium text-navy-950",
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
            <Link href="/dashboard">Dashboard</Link>
          </Button>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/eligibility">Get free report</Link>
          </Button>
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      {open && (
        <nav className="border-t bg-white px-4 pb-4 pt-2 md:hidden" aria-label="Mobile">
          {[...NAV, { href: "/dashboard", label: "Dashboard" }, { href: "/documents", label: "Documents" }, { href: "/reports", label: "Reports" }, { href: "/glossary", label: "Terms explained" }].map((n) => (
            <Link key={n.href} href={n.href} className="block rounded-lg px-3 py-3 text-[15px] text-navy-800 hover:bg-surface">
              {n.label}
            </Link>
          ))}
          <Button asChild className="mt-2 w-full">
            <Link href="/eligibility">Get my free migration report</Link>
          </Button>
        </nav>
      )}
    </header>
  );
}
