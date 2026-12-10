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
        out.push(
          pathway.rules.assessment === "rcip"
            ? "Apply to designated employers in a participating community through official job postings."
            : "Apply to employers who are licensed/approved sponsors and secure a qualifying job offer.",
        );
        break;
      case "School admission":
        out.push("Apply to licensed/designated institutions and secure an offer before applying for the visa.");
        break;
      case "Work experience":
        out.push(`Build at least ${pathway.rules.minExperienceYears} year(s) of paid, skilled experience in one occupation, with reference letters.`);
        break;
      case "Education":
        out.push(
          pathway.rules.assessment === "rcip"
            ? "Check the education level on IRCC's RCIP page and get an Educational Credential Assessment (ECA) if required."
            : "Consider further study to meet the minimum qualification level, or a different pathway.",
        );
        break;
      case "Points test":
        out.push("Increase your points: higher language scores have the biggest effect, then experience and education.");
        break;
      case "Budget":
        out.push("Increase your savings or adjust your timeline. Check the budget section for a monthly savings target.");
        break;
      case "Age":
        out.push("This pathway's age rules do not fit your profile. Focus on other recommended options.");
        break;
      case "Designated employer":
        out.push("Confirm with the participating community that your employer is designated for the RCIP, or look for offers from employers on the community's official list.");
        break;
      case "Community recommendation":
        out.push(c.outcome === "partial" ? "Keep in touch with the community about your recommendation and have your documents ready." : "Once you have a qualifying job offer, apply to the community for a recommendation using its official instructions.");
        break;
      case "Recent work experience":
        out.push("Count your related work hours from the last 3 years (the rule is at least 1,560 hours) and check IRCC's page for exemptions.");
        break;
      case "Language test":
        out.push(profile.languageBand === 0 ? "Check IRCC's approved test list and minimum for the RCIP, then book an approved English or French test." : "Check that your test is approved for the RCIP and that your result meets IRCC's minimum.");
        break;
      case "Settlement funds":
        out.push("Check IRCC's RCIP settlement-funds page to see whether you must show funds and how much for your family size.");
        break;
      case "Preferred community":
        if (c.outcome === "unknown") out.push("Shortlist one or two participating communities in the RCIP directory.");
        break;
      case "Occupation":
        out.push("This route is for specific occupations. Consider options open to your work field.");
        break;
      default:
        if (c.outcome === "unknown") out.push(`Complete your profile: ${c.factor.toLowerCase()}.`);
    }
  }
  return [...new Set(out)];
}
