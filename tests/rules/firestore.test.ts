import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";

const ADMIN = "test-admin-uid";
const rules = readFileSync(resolve(process.cwd(), "firestore.rules"), "utf8").replace(
  "ADMIN_UID_HERE",
  ADMIN,
);

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-korean-100days",
    firestore: { rules },
  });
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "videos/v1"), { lang: "ko" });
    await setDoc(doc(db, "posts/p1"), { lang: "ko" });
    await setDoc(doc(db, "other/x"), { a: 1 });
  });
});

const anon = () => env.unauthenticatedContext().firestore();
const other = () => env.authenticatedContext("someone-else").firestore();
const admin = () => env.authenticatedContext(ADMIN).firestore();

describe.each(["videos", "posts"])("%s", (col) => {
  const id = col === "videos" ? "v1" : "p1";
  it("anonymous read allowed", async () => {
    await assertSucceeds(getDoc(doc(anon(), `${col}/${id}`)));
  });
  it("anonymous write denied", async () => {
    await assertFails(setDoc(doc(anon(), `${col}/new`), { lang: "ko" }));
  });
  it("other-uid write denied", async () => {
    await assertFails(setDoc(doc(other(), `${col}/new`), { lang: "ko" }));
    await assertFails(deleteDoc(doc(other(), `${col}/${id}`)));
  });
  it("admin create allowed", async () => {
    await assertSucceeds(setDoc(doc(admin(), `${col}/new`), { lang: "ko" }));
  });
  it("admin update allowed", async () => {
    await assertSucceeds(updateDoc(doc(admin(), `${col}/${id}`), { lang: "en" }));
  });
  it("admin delete allowed", async () => {
    await assertSucceeds(deleteDoc(doc(admin(), `${col}/${id}`)));
  });
});

describe("other collections", () => {
  it("admin write to /other/x denied", async () => {
    await assertFails(setDoc(doc(admin(), "other/x"), { a: 2 }));
  });
  it("anonymous read of /other/x denied", async () => {
    await assertFails(getDoc(doc(anon(), "other/x")));
  });
});
