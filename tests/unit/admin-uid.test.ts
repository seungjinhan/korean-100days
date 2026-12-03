import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ADMIN_UID } from "../../src/config/firebase";

// Drift guard: the admin UID in the app and in firestore.rules must be the same account.
// Before plan Task 15 Step 7 both hold their own placeholder; afterwards both hold the same real UID.
const PLACEHOLDERS = new Set(["SET_AFTER_FIRST_LOGIN", "ADMIN_UID_HERE"]);
const norm = (uid: string) => (PLACEHOLDERS.has(uid) ? "<placeholder>" : uid);

describe("admin UID", () => {
  it("firestore.rules isAdmin() checks the same uid as src/config/firebase.ts", () => {
    const rules = readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8");
    const m = /function isAdmin\(\)[^}]*request\.auth\.uid == "([^"]*)"/.exec(rules);
    expect(m, "isAdmin() uid literal").not.toBeNull();
    expect(norm(m![1])).toBe(norm(ADMIN_UID));
  });
});
