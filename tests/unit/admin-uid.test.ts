import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ADMIN_UID } from "../../src/config/firebase";

// Drift guard: the admin UID in the app and in firestore.rules must be the same real account.
// A leftover placeholder on either side fails (set in plan Task 15 Step 7).
const PLACEHOLDERS = ["SET_AFTER_FIRST_LOGIN", "ADMIN_UID_HERE"];

describe("admin UID", () => {
  const rules = readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8");
  const m = /function isAdmin\(\)[^}]*request\.auth\.uid == "([^"]*)"/.exec(rules);

  it("firestore.rules isAdmin() checks the same uid as src/config/firebase.ts", () => {
    expect(m, "isAdmin() uid literal").not.toBeNull();
    expect(m![1]).toBe(ADMIN_UID);
  });
  it("neither side is still a placeholder", () => {
    expect(PLACEHOLDERS).not.toContain(ADMIN_UID);
    expect(PLACEHOLDERS).not.toContain(m?.[1]);
    expect(ADMIN_UID).toMatch(/^[A-Za-z0-9]{20,128}$/);
  });
});
