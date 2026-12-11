import { describe, expect, it } from "vitest";
import { hasBlockedTypoTld, suggestEmailCorrection } from "@/lib/email-typo";
import { emailSchema } from "@/lib/validation";

describe("Email typo detection and deliverability safeguards", () => {
  it("catches common Nigerian and global email domain typos", () => {
    expect(suggestEmailCorrection("chidi@gmail.con")).toBe("chidi@gmail.com");
    expect(suggestEmailCorrection("amina@gamil.com")).toBe("amina@gmail.com");
    expect(suggestEmailCorrection("tunde@yahoo.con")).toBe("tunde@yahoo.com");
    expect(suggestEmailCorrection("ngozi@outlok.com")).toBe("ngozi@outlook.com");
    expect(suggestEmailCorrection("user@example.cpm")).toBe("user@example.com");
    expect(suggestEmailCorrection("valid@gmail.com")).toBeNull();
  });

  it("blocks invalid typo TLDs in emailSchema while allowing legitimate addresses", () => {
    expect(hasBlockedTypoTld("buyer@gmail.con")).toBe(true);
    expect(emailSchema.safeParse("buyer@gmail.con").success).toBe(false);
    expect(emailSchema.safeParse("buyer@gmail.cpm").success).toBe(false);
    expect(emailSchema.safeParse("buyer@gmail.com").success).toBe(true);
    expect(emailSchema.safeParse("buyer@company.com.ng").success).toBe(true);
  });
});
