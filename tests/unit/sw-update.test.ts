import { describe, expect, it } from "vitest";
import { isWaitingUpdate, shouldOfferUpdate } from "../../src/lib/sw-update";

// A same-content worker calls skipWaiting() during install: it passes "installed" with reg.waiting set,
// but by the time its VERSION reply arrives it is activating. Only a worker still waiting is an update.
describe("isWaitingUpdate (update snackbar guard)", () => {
  it("offers a worker that is installed and still waiting", () => {
    const w = { state: "installed" };
    expect(isWaitingUpdate(w, { waiting: w })).toBe(true);
  });
  it("skips a worker that already moved on (same lessons, skipped waiting)", () => {
    const w = { state: "activating" };
    expect(isWaitingUpdate(w, { waiting: null })).toBe(false);
    expect(isWaitingUpdate({ state: "activated" }, { waiting: null })).toBe(false);
  });
  it("skips a worker that is no longer the waiting one", () => {
    expect(isWaitingUpdate({ state: "installed" }, { waiting: { state: "installed" } })).toBe(false);
    expect(isWaitingUpdate({ state: "redundant" }, { waiting: null })).toBe(false);
  });
});

describe("shouldOfferUpdate (VERSION reply decision)", () => {
  const w = { state: "installed" };
  const reg = { waiting: w };
  it("does not show a silent (same-content) reply, even if the worker still looks waiting", () => {
    expect(shouldOfferUpdate({ version: "v1", silent: true }, w, reg).show).toBe(false);
  });
  it("shows a non-silent reply for a waiting installed worker, with the version", () => {
    expect(shouldOfferUpdate({ version: "v1", silent: false }, w, reg)).toEqual({ show: true, version: "v1" });
  });
  it("treats a bare-string legacy reply as non-silent", () => {
    expect(shouldOfferUpdate("v0", w, reg)).toEqual({ show: true, version: "v0" });
  });
  it("still applies the waiting guard", () => {
    expect(shouldOfferUpdate({ version: "v1", silent: false }, { state: "activating" }, { waiting: null }).show).toBe(false);
  });
  it("rejects garbage replies", () => {
    for (const r of [null, undefined, 3, {}, { silent: false }, { version: 5 }, ""]) {
      expect(shouldOfferUpdate(r, w, reg)).toEqual({ show: false, version: null });
    }
  });
});
