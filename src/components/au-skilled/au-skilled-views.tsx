import { ExternalLink } from "lucide-react";
import type { AuSkilledFreeSummary, AuSkilledSection } from "@/lib/report-types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn, formatDate, formatNaira } from "@/lib/utils";

const STATUS_STYLE: Record<string, string> = {
  possible: "bg-brand-50 text-brand-700",
  "needs-work": "bg-warn-50 text-warn-700",
  "not-available": "bg-danger-50 text-danger-600",
  check: "bg-surface text-muted",
};

function PointsRow({ label, value, passMark }: { label: string; value: number; passMark: number }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2">
      <span className="text-sm text-navy-800">{label}</span>
      <span className={cn("font-semibold tabular-nums", value >= passMark ? "text-brand-700" : "text-navy-950")}>{value}</span>
    </div>
  );
}

function Src({ label, url }: { label: string; url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
      <ExternalLink className="size-3" /> {label}
    </a>
  );
}

/** Free summary: points, occupation list match and which subclasses may suit. */
export function AuSkilledFreeCard({ s }: { s: AuSkilledFreeSummary }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display text-xl">Australia skilled migration check</CardTitle>
        <CardDescription>Subclasses 189, 190, 491, 494, 482 and 186. Rules checked with Home Affairs on {formatDate(s.checkedOn)}.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-3">
          <PointsRow label="Points (189)" value={s.points.base} passMark={s.points.passMark} />
          <PointsRow label="With state nomination (190)" value={s.points.with190} passMark={s.points.passMark} />
          <PointsRow label="With regional nomination (491)" value={s.points.with491} passMark={s.points.passMark} />
        </div>
        <p className="text-xs text-muted">
          Estimate only. The pass mark is {s.points.passMark}, and reaching it doesn&apos;t guarantee an invitation.
          {s.points.incomplete ? " Some answers are missing, so your real score could be higher." : ""}
        </p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-muted">Occupation</dt>
            <dd className="mt-0.5 text-navy-950">{s.occupationTitle ? `${s.occupationTitle} (${s.occupationLists.join(", ")})` : "Not chosen yet"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-muted">English</dt>
            <dd className="mt-0.5 text-navy-950">{s.englishLabel}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-muted">Visas that may suit you</dt>
            <dd className="mt-0.5 text-navy-950">{s.suitable.length ? s.suitable.map((x) => `Subclass ${x}`).join(", ") : s.occupationTitle ? "None right now" : "Choose your occupation to check"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-muted">Missing requirements</dt>
            <dd className="mt-0.5 text-navy-950">{s.missingCount}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

/** Full breakdown for the paid report. */
export function AuSkilledReport({ section: s }: { section: AuSkilledSection }) {
  return (
    <>
      <Card className="border-navy-950">
        <CardHeader>
          <CardTitle className="font-display text-xl">Australia skilled migration</CardTitle>
          <CardDescription>
            Your occupation, points and every skilled visa it could open. Rules checked with Home Affairs on {formatDate(s.checkedOn)}. Preliminary only: it doesn&apos;t
            guarantee a skills assessment, invitation, nomination or visa.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <p className="text-sm font-semibold text-navy-950">Your occupation</p>
            {s.occupation ? (
              <div className="mt-2 space-y-1 text-sm text-navy-800">
                <p>
                  {s.occupation.title} · ANZSCO {s.occupation.anzsco}
                </p>
                <p>Lists: {s.occupation.lists.join(", ")}</p>
                <p>Listed for subclasses: {s.occupation.visas.join(", ")}</p>
                <p>Assessing authority: {s.occupation.authorities.map((a) => a.name).join(" or ")}</p>
                <p className="text-xs text-muted">Some occupations carry caveats for subclasses 186 and 482. Check your occupation on the official list.</p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-navy-800">You haven&apos;t chosen an occupation, so we can&apos;t check the lists. Add it in the eligibility checker.</p>
            )}
          </div>

          {s.regulation && (
            <div className="rounded-xl bg-info-50 p-3.5 text-sm text-info-700">
              <p className="font-medium">Registration and skills assessment are separate steps</p>
              <ul className="mt-1.5 list-inside list-disc space-y-1">
                {s.regulation.howItWorks.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <p className="text-sm font-semibold text-navy-950">Estimated points</p>
            <div className="mt-2 divide-y rounded-xl border">
              {s.points.lines.map((l) => (
                <div key={l.factor} className="flex items-start justify-between gap-3 px-3 py-2.5">
                  <div>
                    <p className="text-sm text-navy-950">{l.factor}</p>
                    {l.note && <p className="text-xs text-muted">{l.note}</p>}
                  </div>
                  <span className="font-semibold tabular-nums">{l.points}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              <PointsRow label="189" value={s.points.base} passMark={s.points.passMark} />
              <PointsRow label="190 (+5)" value={s.points.with190} passMark={s.points.passMark} />
              <PointsRow label="491 (+15)" value={s.points.with491} passMark={s.points.passMark} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Visa by visa</CardTitle>
          <CardDescription>What stops each visa now, what is still to do, and the official charge.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {s.visas.map((v) => (
            <div key={v.subclass} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-navy-950">{v.name}</p>
                  <p className="text-xs capitalize text-muted">
                    {v.kind}
                    {v.points != null ? ` · about ${v.points} points` : ""}
                  </p>
                </div>
                <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLE[v.status])}>{v.statusLabel}</span>
              </div>
              {v.blockers.length > 0 && (
                <ul className="mt-2 list-inside list-disc space-y-0.5 text-sm text-danger-600">
                  {v.blockers.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              )}
              {v.todo.length > 0 && (
                <ul className="mt-2 list-inside list-disc space-y-0.5 text-sm text-navy-800">
                  {v.todo.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-sm text-navy-800">
                Visa charge: AUD {v.chargeAud.toLocaleString()} (about {formatNaira(v.chargeNgn)}) for you
                {v.householdChargeAud !== v.chargeAud ? `; AUD ${v.householdChargeAud.toLocaleString()} (about ${formatNaira(v.householdChargeNgn)}) for your household` : ""}.
              </p>
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-xs font-medium text-brand-700">Official requirements</summary>
                <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-navy-800">
                  {v.rules.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </details>
              <div className="mt-2">
                <Src {...v.source} />
              </div>
            </div>
          ))}
          <p className="text-xs text-muted">{s.rateNote}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Missing requirements and next steps</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {s.missing.length > 0 && (
            <ul className="list-inside list-disc space-y-1 text-sm text-navy-800">
              {s.missing.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          <ol className="list-inside list-decimal space-y-2 text-sm text-navy-900">
            {s.nextSteps.map((x) => (
              <li key={x.title}>
                {x.title}
                {x.link && (
                  <span className="ml-1">
                    <Src {...x.link} />
                  </span>
                )}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">State and territory nomination</CardTitle>
          <CardDescription>Each state and territory sets its own occupations and criteria for 190 and 491, and can change them at any time. Check the one you want directly.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {s.states.map((st) => (
            <a
              key={st.code}
              href={st.url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-surface", st.preferred && "border-brand-600 bg-brand-50/30")}
            >
              <span>{st.name}</span>
              {st.preferred ? <Badge variant="brand">Your choice</Badge> : <ExternalLink className="size-3.5 text-muted" />}
            </a>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Announced changes</CardTitle>
          <CardDescription>Announced by the government but not part of the rules above. Page last updated {formatDate(s.announced.pageUpdated)}.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <ul className="list-inside list-disc space-y-1 text-sm text-navy-800">
            {s.announced.points.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <Src {...s.announced.source} />
          <div className="flex flex-col gap-1.5 border-t pt-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Sources, checked {formatDate(s.checkedOn)}</p>
            {s.sources.map((x) => (
              <Src key={x.url} {...x} />
            ))}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
