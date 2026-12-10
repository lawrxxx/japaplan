import type { MigrationProfile, Pathway, PathwayAssessment } from "@/lib/types";

/** Concrete next actions for each requirement that isn't met yet. Shared by the free result and the paid report. */
export function actionsFor(a: PathwayAssessment, pathway: Pathway, profile: MigrationProfile): string[] {
  const out: string[] = [];
  for (const c of a.checks) {
    if (c.outcome === "met") continue;
    switch (c.factor) {
      case "Language":
        out.push(
          profile.languageBand === 0
            ? `Book an approved English test. Aim for ${pathway.rules.languageNote}.`
            : `Retake your English test to reach ${pathway.rules.languageNote}.`,
        );
        break;
      case "Job offer":
        out.push("Apply to employers who are licensed/approved sponsors and secure a qualifying job offer.");
        break;
      case "School admission":
        out.push("Apply to licensed/designated institutions and secure an offer before applying for the visa.");
        break;
      case "Work experience":
        out.push(`Build at least ${pathway.rules.minExperienceYears} year(s) of paid, skilled experience in one occupation, with reference letters.`);
        break;
      case "Education":
        out.push("Consider further study to meet the minimum qualification level, or a different pathway.");
        break;
      case "Points test":
        out.push("Increase your points: higher language scores have the biggest effect, then experience and education.");
        break;
      case "Budget":
        out.push("Increase savings or adjust your timeline — see the budget section for a monthly savings target.");
        break;
      case "Age":
        out.push("This pathway's age rules don't fit your profile — focus on other recommended pathways.");
        break;
      case "Occupation":
        out.push("This route is for specific occupations — consider routes open to your occupation.");
        break;
      default:
        if (c.outcome === "unknown") out.push(`Complete your profile: ${c.factor.toLowerCase()}.`);
    }
  }
  return [...new Set(out)];
}
