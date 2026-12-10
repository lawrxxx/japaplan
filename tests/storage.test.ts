import { describe, expect, it } from "vitest";
import { migrate, SCHEMA_VERSION } from "@/lib/storage/schema";

describe("local data migrations", () => {
  it("creates a fresh state from nothing", () => {
    const s = migrate(null);
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(s.clientId).toMatch(/^jp_[a-f0-9]{24}$/);
  });
  it("upgrades v1 task arrays into completedTasks", () => {
    const s = migrate({ schemaVersion: 1, clientId: "jp_aaaaaaaaaaaaaaaaaaaaaaaa", tasks: ["a", "b"], profile: { age: 30 } });
    expect(Object.keys(s.completedTasks)).toEqual(["a", "b"]);
    expect(s.profile.age).toBe(30);
    expect(s.profile.nationality).toBe("Nigerian");
    expect(s.documents).toEqual({});
  });
  it("keeps receipts as an array even if corrupted", () => {
    const s = migrate({ schemaVersion: 2, receipts: "nope" });
    expect(s.receipts).toEqual([]);
  });
});
