import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import { STORAGE_KEY } from "../../src/lib/progress";

// The real markup (InstallPrompt.astro, Snackbar.astro); src/scripts/pwa.ts runs against it on import.
const HTML = `<div class="notices">
  <section class="notice install" data-install hidden><p>Add?</p>
    <button data-install-add>Add</button><button data-install-dismiss>Not now</button></section>
  <div class="notice snackbar" data-snackbar hidden><p role="status" data-text="New"></p><button>Refresh</button></div>
</div>`;

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
  };
}
const blocked = () => {
  throw new Error("SecurityError");
};

let local: Storage;
let session: Storage;

async function load(storage: "ok" | "blocked" = "ok") {
  const { document, window } = parseHTML(`<!doctype html><html><body>${HTML}</body></html>`);
  if (storage === "ok") {
    Object.defineProperty(window, "localStorage", { value: local, configurable: true });
    vi.stubGlobal("sessionStorage", session);
  } else {
    Object.defineProperty(window, "localStorage", { get: blocked, configurable: true });
    Object.defineProperty(globalThis, "sessionStorage", { get: blocked, configurable: true });
  }
  vi.stubGlobal("window", window);
  vi.stubGlobal("document", document);
  vi.resetModules();
  await import("../../src/scripts/pwa");
  const card = document.querySelector<HTMLElement>("[data-install]")!;
  const offer = () => {
    const e = new (window as any).Event("beforeinstallprompt");
    e.prompt = () => Promise.resolve();
    e.userChoice = Promise.resolve({ outcome: "dismissed" });
    window.dispatchEvent(e);
  };
  const complete = () => document.dispatchEvent(new (window as any).Event("k100:lesson-complete"));
  return { document, window, card, offer, complete };
}

describe("install card (nagging: shown once, after a lesson)", () => {
  beforeEach(() => {
    local = fakeStorage();
    session = fakeStorage();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (globalThis as any).sessionStorage;
  });

  it("is not shown on load, even when the browser offers install", async () => {
    const { card, offer } = await load();
    offer();
    expect(card.hidden).toBe(true);
  });

  it("is shown when a lesson is finished, whichever comes first", async () => {
    let p = await load();
    p.offer();
    p.complete();
    expect(p.card.hidden).toBe(false);

    local = fakeStorage();
    session = fakeStorage();
    p = await load();
    p.complete();
    expect(p.card.hidden).toBe(true);
    p.offer();
    expect(p.card.hidden).toBe(false);
  });

  it("records 'shown' when first displayed, so it never appears again (without a dismissal)", async () => {
    const first = await load();
    first.offer();
    first.complete();
    expect(first.card.hidden).toBe(false);
    expect(JSON.parse(local.getItem(STORAGE_KEY)!).installDismissed).toBe(true);

    const second = await load();
    second.offer();
    second.complete();
    expect(second.card.hidden).toBe(true);
  });

  it("falls back to sessionStorage when progress cannot be saved", async () => {
    local.setItem = blocked;
    const first = await load();
    first.offer();
    first.complete();
    expect(first.card.hidden).toBe(false);

    const second = await load();
    second.offer();
    second.complete();
    expect(second.card.hidden).toBe(true);
  });

  it("with storage blocked, shows at most once per page and can still be closed", async () => {
    const { document, card, offer, complete } = await load("blocked");
    offer();
    complete();
    expect(card.hidden).toBe(false);
    document.querySelector<HTMLElement>("[data-install-dismiss]")!.click();
    expect(card.hidden).toBe(true);
    offer();
    complete();
    expect(card.hidden).toBe(true);
  });

  it("is not shown while the update snackbar is visible (snackbar wins)", async () => {
    const { document, card, offer, complete } = await load();
    document.querySelector<HTMLElement>("[data-snackbar]")!.hidden = false;
    offer();
    complete();
    expect(card.hidden).toBe(true);
    expect(local.getItem(STORAGE_KEY)).toBeNull();
  });
});
