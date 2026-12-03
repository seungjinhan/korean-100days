import { describe, expect, it } from "vitest";
import { isWaitingUpdate } from "../../src/lib/sw-update";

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
