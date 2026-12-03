import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { LANGS } from "../../src/i18n/langs";
import { t, type UiKey } from "../../src/i18n/t";

const dir = resolve(__dirname, "../../src/i18n/ui");
const load = (lang: string): Record<string, string> =>
  JSON.parse(readFileSync(resolve(dir, `${lang}.json`), "utf8"));
const en = load("en");
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("ui strings", () => {
  for (const lang of LANGS) {
    describe(lang, () => {
      const ui = load(lang);
      it("has exactly the key set of en.json", () => {
        expect(Object.keys(ui).sort()).toEqual(Object.keys(en).sort());
      });
      it("has no empty values", () => {
        for (const [k, v] of Object.entries(ui)) {
          expect(typeof v === "string" && v.trim().length > 0, `${lang} "${k}"`).toBe(true);
        }
      });
      it("keeps the same placeholders as en.json", () => {
        for (const k of Object.keys(en)) {
          expect(placeholders(ui[k] ?? ""), `${lang} "${k}"`).toEqual(placeholders(en[k]));
        }
      });
    });
  }

  it("has a key for each lesson section", () => {
    for (const id of ["prev-review", "dialogue", "grammar", "vocab", "culture", "extra", "review"]) {
      expect(en[`section.${id}`], id).toBeTruthy();
    }
  });
  it("footer copyright is verbatim in every language", () => {
    for (const lang of LANGS) expect(load(lang)["footer.copyright"]).toBe("© 2026 Korean 100 Days");
  });
});

describe("t", () => {
  it("replaces placeholders", () => {
    expect(t("en", "home.progress", { done: 12, total: 100 })).toBe("12 / 100 days");
    expect(t("en", "home.resume", { day: 7 })).toBe("Continue Day 7");
  });
  it("returns the string for the requested language", () => {
    expect(t("vi", "nav.learn")).toBe(load("vi")["nav.learn"]);
  });
  it("leaves a placeholder visible when its var is missing", () => {
    expect(t("en", "home.progress", { done: 3 })).toBe("3 / {total} days");
    expect(t("en", "home.progress")).toBe("{done} / {total} days");
  });
  it("throws on unknown keys", () => {
    expect(() => t("en", "nope.missing" as UiKey)).toThrow(/nope\.missing/);
    expect(() => t("en", "toString" as UiKey)).toThrow();
  });
});
