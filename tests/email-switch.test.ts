import { afterEach, describe, expect, it } from "vitest";
import { isEmailDisabled, sendEmail } from "@/lib/server/email";
import { createStatelessReportToken } from "@/lib/server/report-token";
import { emptyProfile } from "@/lib/storage/schema";
import { GET as freePdfGet } from "@/app/api/reports/access/[token]/free-pdf/route";
import { GET as paidPdfGet } from "@/app/api/reports/access/[token]/pdf/route";
import { GET as accessGet } from "@/app/api/reports/access/[token]/route";

const prev = process.env.EMAIL_DISABLED;
afterEach(() => {
  if (prev === undefined) delete process.env.EMAIL_DISABLED;
  else process.env.EMAIL_DISABLED = prev;
});

function token() {
  return createStatelessReportToken({
    firstName: "Tunde",
    email: "tunde@example.com",
    pathwaySlug: "canada-express-entry-fsw",
    createdAt: new Date().toISOString(),
    profile: { ...emptyProfile(), age: 28, education: "bachelors", occupation: "technology", experienceYears: 4, interestedCountries: ["canada"], budgetNgn: 8_000_000 },
  });
}

describe("email off switch and PDF downloads", () => {
  it("sends nothing while EMAIL_DISABLED is on and tells the report page to hide email options", async () => {
    process.env.EMAIL_DISABLED = "true";
    process.env.EMAIL_MODE = "log";
    expect(isEmailDisabled()).toBe(true);
    const res = await sendEmail({ to: "user@example.com", subject: "x", html: "<p>x</p>", text: "x" });
    expect(res.ok).toBe(false);
    expect(res.attempts).toBe(0);

    const t = token();
    const access = await accessGet(new Request(`https://japaplan.xyz/api/reports/access/${t}`), { params: Promise.resolve({ token: t }) });
    expect(((await access.json()) as { emailEnabled: boolean }).emailEnabled).toBe(false);

    delete process.env.EMAIL_DISABLED;
    expect(isEmailDisabled()).toBe(false);
    const on = await sendEmail({ to: "user@example.com", subject: "x", html: "<p>x</p>", text: "x" });
    expect(on.status).toBe("simulated");
    delete process.env.EMAIL_MODE;
  });

  it("serves the free report PDF without payment and refuses the full PDF without a verified payment", async () => {
    const t = token();
    const free = await freePdfGet(new Request(`https://japaplan.xyz/api/reports/access/${t}/free-pdf`, { headers: { "x-forwarded-for": "10.9.0.1" } }), {
      params: Promise.resolve({ token: t }),
    });
    expect(free.status).toBe(200);
    expect(free.headers.get("content-type")).toBe("application/pdf");
    const bytes = Buffer.from(await free.arrayBuffer());
    expect(bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    for (const qs of ["", "?ref=chk_fake_reference_123"]) {
      const paid = await paidPdfGet(new Request(`https://japaplan.xyz/api/reports/access/${t}/pdf${qs}`, { headers: { "x-forwarded-for": "10.9.0.2" } }), {
        params: Promise.resolve({ token: t }),
      });
      expect([402, 503]).toContain(paid.status);
      expect(paid.headers.get("content-type")).not.toBe("application/pdf");
    }
  });
});
