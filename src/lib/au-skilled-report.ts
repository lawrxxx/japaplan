import type { ExchangeRates, MigrationProfile } from "./types";
import type { AuSkilledFreeSummary, AuSkilledSection } from "./report-types";
import { AU_ANNOUNCED_CHANGES, AU_AUTHORITIES, AU_CHECKED_ON, AU_LINKS, auVisa } from "@/data/au-skilled";
import { AU_ENGLISH_LABEL, AU_VISA_STATUS_LABEL, auSkilledResult } from "./au-skilled-assessment";
import { householdFromProfile } from "./costs";
import { DEFAULT_RATES } from "./rates";

/** Free summary: occupation match, points estimate and which subclasses may suit. No per-visa detail. */
export function buildAuSkilledFree(profile: MigrationProfile): AuSkilledFreeSummary {
  const r = auSkilledResult(profile);
  return {
    occupationTitle: r.occupation?.title ?? null,
    occupationLists: r.occupation?.lists ?? [],
    englishLabel: AU_ENGLISH_LABEL[r.englishLevel],
    points: { base: r.points.base, with190: r.points.with190, with491: r.points.with491, passMark: r.points.passMark, incomplete: r.points.incomplete },
    suitable: r.suitable,
    missingCount: r.missing.length,
    checkedOn: AU_CHECKED_ON,
  };
}

/** Full section for the paid report. */
export function buildAuSkilledSection(profile: MigrationProfile, rates: ExchangeRates = DEFAULT_RATES): AuSkilledSection {
  const r = auSkilledResult(profile);
  const h = householdFromProfile(profile);
  const ngn = (aud: number) => Math.round(aud * rates.AUD);
  return {
    occupation: r.occupation
      ? {
          title: r.occupation.title,
          anzsco: r.occupation.anzsco,
          lists: r.occupation.lists,
          visas: r.occupation.visas,
          authorities: r.occupation.authorities.map((code) => ({ code, name: AU_AUTHORITIES[code] ?? code })),
        }
      : null,
    englishLabel: AU_ENGLISH_LABEL[r.englishLevel],
    points: { lines: r.points.lines, base: r.points.base, with190: r.points.with190, with491: r.points.with491, passMark: r.points.passMark, incomplete: r.points.incomplete },
    visas: r.visas.map((v) => {
      const info = auVisa(v.subclass);
      const household = info.charge.main + (h.partner ? info.charge.adult : 0) + h.children * info.charge.child;
      return {
        subclass: v.subclass,
        name: v.name,
        kind: info.kind,
        status: v.status,
        statusLabel: AU_VISA_STATUS_LABEL[v.status],
        points: v.points,
        blockers: v.blockers,
        todo: v.todo,
        rules: info.rules,
        chargeAud: info.charge.main,
        chargeNgn: ngn(info.charge.main),
        householdChargeAud: household,
        householdChargeNgn: ngn(household),
        source: v.source,
      };
    }),
    regulation: r.regulation,
    states: r.states.map((s) => ({ ...s, preferred: s.code === r.answers.state })),
    missing: r.missing,
    nextSteps: r.nextSteps,
    announced: AU_ANNOUNCED_CHANGES,
    rateNote: `Naira figures use JapaPlan's planning rate of ₦${rates.AUD.toLocaleString("en-NG")} per Australian dollar. Visa charges are paid in AUD; skills assessment, English test, health and police costs are extra.`,
    checkedOn: AU_CHECKED_ON,
    sources: [AU_LINKS.occupationList, AU_LINKS.pointsTable189, AU_LINKS.skillsAssessment, AU_LINKS.competentEnglish, AU_LINKS.pricing, AU_LINKS.policyChanges],
  };
}
