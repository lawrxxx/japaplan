import { citizenshipByCountry } from "@/data/citizenship";
import { pathwayGuides } from "@/data/pathway-guides";
import { formatDate } from "@/lib/utils";
import type { Pathway } from "@/lib/types";

/** Where a pathway leads after the first visa, in plain English. */
export function pathwayLeadsTo(p: Pathway): string {
  return pathwayGuides[p.slug]?.leadsTo ?? p.permanentResidencePath ?? "Check the official guidance for routes to permanent residence.";
}

/** Short citizenship rule for the pathway's country, or a not-confirmed note. */
export function CitizenshipSummary({ p, showRules = false }: { p: Pathway; showRules?: boolean }) {
  const c = citizenshipByCountry[p.country];
  if (!c.checkedOn) {
    return (
      <p className="text-navy-800">
        Not yet confirmed by JapaPlan.{" "}
        <a className="text-brand-700 hover:underline" href={c.source.url} target="_blank" rel="noopener noreferrer">
          Read the official rules ↗
        </a>
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      <p className="text-navy-800">{c.summary}</p>
      {showRules && c.rules.length > 0 && (
        <ul className="list-inside list-disc space-y-0.5 text-navy-800">
          {c.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">
        <a className="text-brand-700 hover:underline" href={c.source.url} target="_blank" rel="noopener noreferrer">
          {c.source.label} ↗
        </a>{" "}
        · checked {formatDate(c.checkedOn)}
      </p>
    </div>
  );
}

/** The long-term journey for one pathway: this visa, permanent residence, then citizenship. */
export function JourneyTimeline({ p }: { p: Pathway }) {
  const stages: { title: string; body: React.ReactNode }[] = [
    { title: "This visa", body: <p className="text-navy-800">{p.summary}</p> },
    { title: "Permanent residence", body: <p className="text-navy-800">{pathwayLeadsTo(p)}</p> },
    { title: "Citizenship", body: <CitizenshipSummary p={p} showRules /> },
  ];
  return (
    <div>
      <ol className="space-y-4 border-l border-surface-2 pl-5">
        {stages.map((s, i) => (
          <li key={s.title} className="relative text-sm">
            <span
              aria-hidden="true"
              className="absolute -left-[29px] top-0 grid size-5 place-items-center rounded-full border bg-white font-mono text-xs font-semibold text-navy-900"
            >
              {i + 1}
            </span>
            <p className="font-medium text-navy-950">{s.title}</p>
            <div className="mt-0.5">{s.body}</div>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-muted">
        Each stage has its own rules and application. Time on some visas does not count towards permanent residence or citizenship. Nothing here guarantees approval.
      </p>
    </div>
  );
}
