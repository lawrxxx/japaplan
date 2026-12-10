"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { glossary } from "@/data/glossary";
import { countryName } from "@/data/countries";

export function GlossaryList() {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const sorted = [...glossary].sort((a, b) => a.term.localeCompare(b.term));
    return s ? sorted.filter((g) => (g.term + " " + g.short + " " + (g.long ?? "")).toLowerCase().includes(s)) : sorted;
  }, [q]);

  return (
    <div className="space-y-5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input aria-label="Search terms" placeholder="Search, e.g. CAS or proof of funds" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
      </div>
      {list.length === 0 && <p className="text-sm text-muted">No terms match &ldquo;{q}&rdquo;.</p>}
      <dl className="divide-y rounded-2xl border bg-white">
        {list.map((g) => (
          <div key={g.id} id={g.id} className="scroll-mt-24 p-4 sm:p-5">
            <dt className="flex flex-wrap items-center gap-2 font-medium text-navy-950">
              {g.term}
              {g.country && <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-normal text-muted">{countryName(g.country)}</span>}
            </dt>
            <dd className="mt-1 text-sm text-navy-800">{g.short}</dd>
            {g.long && <dd className="mt-1.5 text-sm text-muted">{g.long}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}
