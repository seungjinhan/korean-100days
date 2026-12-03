import { afterEach, describe, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME, PALETTES, THEME_KEY, THEMES, type Palette } from "../../src/config/themes";
import { applyTheme, isTheme, loadTheme, saveTheme } from "../../src/lib/theme";
import { themeCss, themeHeadScript } from "../../src/lib/theme-css";

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = { ...initial };
  return {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
  } as Storage;
}
const throwingStorage = {
  getItem: () => {
    throw new Error("denied");
  },
  setItem: () => {
    throw new Error("denied");
  },
} as unknown as Storage;

const TWO_METAS = `<meta name="theme-color" content="#000000" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">`;
const docWith = (head: string) =>
  parseHTML(`<!doctype html><html data-theme="hanji"><head>${head}</head><body></body></html>`).document;
const metas = (doc: Document) =>
  [...doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => m.getAttribute("content"));

describe("theme ids", () => {
  it("are paper, sky and hanji with hanji as default under k100.theme.v1", () => {
    expect(THEMES).toEqual(["paper", "sky", "hanji"]);
    expect(DEFAULT_THEME).toBe("hanji");
    expect(THEME_KEY).toBe("k100.theme.v1");
  });
  it("isTheme accepts only the three ids", () => {
    for (const t of THEMES) expect(isTheme(t)).toBe(true);
    for (const bad of ["dark", "", "{", null, undefined, 1, "Hanji", "__proto__"]) expect(isTheme(bad)).toBe(false);
  });
});

describe("theme storage", () => {
  it("defaults to hanji", () => {
    expect(loadTheme(fakeStorage({}))).toBe("hanji");
    expect(loadTheme(null)).toBe("hanji");
  });
  it("reads a stored theme", () => {
    expect(loadTheme(fakeStorage({ [THEME_KEY]: "sky" }))).toBe("sky");
  });
  it("treats garbage or old values as hanji", () => {
    for (const bad of ["dark", "{", ""]) expect(loadTheme(fakeStorage({ [THEME_KEY]: bad }))).toBe("hanji");
  });
  it("survives a throwing storage", () => {
    expect(loadTheme(throwingStorage)).toBe("hanji");
    expect(() => saveTheme("sky", throwingStorage)).not.toThrow();
  });
  it("saves under its own key", () => {
    const s = fakeStorage();
    saveTheme("paper", s);
    expect(s.getItem("k100.theme.v1")).toBe("paper");
    expect(loadTheme(s)).toBe("paper");
  });
});

const varName = (key: string) =>
  `--${key.startsWith("hero") ? "" : "color-"}${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
const DARK_MEDIA = "@media (prefers-color-scheme: dark)";
function block(css: string, theme: string): string {
  const m = new RegExp(`html\\[data-theme="${theme}"\\]\\{([^}]*)\\}`).exec(css);
  if (!m) throw new Error(`no block for ${theme}`);
  return m[1];
}

describe("themeCss", () => {
  const css = themeCss();
  const [light, dark] = css.split(DARK_MEDIA);

  it("has one block per theme for light and one dark media query", () => {
    expect(css.split(DARK_MEDIA)).toHaveLength(2);
    for (const t of THEMES) {
      expect(css).toContain(`html[data-theme="${t}"]`);
      expect(block(light, t)).toContain(`--color-bg:${PALETTES[t].light.bg}`);
      expect(block(dark, t)).toContain(`--color-bg:${PALETTES[t].dark.bg}`);
    }
  });

  it("emits every palette value unchanged (single source of truth)", () => {
    for (const t of THEMES) {
      for (const [mode, part] of [["light", light], ["dark", dark]] as const) {
        const b = block(part, t);
        for (const [k, v] of Object.entries(PALETTES[t][mode]) as [keyof Palette, string][]) {
          expect(b, `${t}/${mode} ${k}`).toContain(`${varName(k)}:${v};`);
        }
        expect(b).toContain(`color-scheme:${mode}`);
      }
    }
  });

  it("emits radius, pill radius and card shadow per theme", () => {
    for (const t of THEMES) {
      const b = block(light, t);
      expect(b).toContain(`--radius:${PALETTES[t].radius}`);
      expect(b).toContain("--radius-pill:999px");
      expect(b).toContain("--shadow-card:");
      expect(block(dark, t)).toContain("--shadow-card:");
    }
    expect(PALETTES.paper.radius).toBe("14px");
    expect(PALETTES.sky.radius).toBe("14px");
    expect(PALETTES.hanji.radius).toBe("6px");
  });
});

describe("themeHeadScript", () => {
  afterEach(() => vi.unstubAllGlobals());

  function run(storage: () => Storage) {
    const doc = docWith(TWO_METAS);
    vi.stubGlobal("document", doc);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get: storage });
    try {
      new Function(themeHeadScript())();
    } finally {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
    return doc;
  }

  it("is small", () => {
    expect(new TextEncoder().encode(themeHeadScript()).length).toBeLessThanOrEqual(600);
  });
  it("applies a stored theme and its theme-color values", () => {
    const doc = run(() => fakeStorage({ [THEME_KEY]: "sky" }));
    expect(doc.documentElement.getAttribute("data-theme")).toBe("sky");
    expect(metas(doc)).toEqual([PALETTES.sky.light.bg, PALETTES.sky.dark.bg]);
  });
  it("falls back to hanji for an unknown value", () => {
    for (const bad of ["x", "dark", "{", "", "__proto__", "constructor"]) {
      const doc = run(() => fakeStorage({ [THEME_KEY]: bad }));
      expect(doc.documentElement.getAttribute("data-theme")).toBe("hanji");
    }
  });
  it("falls back to hanji when storage throws (getItem or access itself)", () => {
    let doc = run(() => throwingStorage);
    expect(doc.documentElement.getAttribute("data-theme")).toBe("hanji");
    doc = run(() => {
      throw new Error("SecurityError");
    });
    expect(doc.documentElement.getAttribute("data-theme")).toBe("hanji");
    expect(metas(doc)).toEqual([PALETTES.hanji.light.bg, PALETTES.hanji.dark.bg]);
  });
});

describe("applyTheme", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sets data-theme and both media metas", () => {
    const doc = docWith(TWO_METAS);
    applyTheme("sky", doc);
    expect(doc.documentElement.dataset.theme).toBe("sky");
    expect(metas(doc)).toEqual([PALETTES.sky.light.bg, PALETTES.sky.dark.bg]);
  });

  it("picks light or dark for a meta without media from matchMedia", () => {
    const doc = docWith(`<meta name="theme-color" content="#000000">`);
    applyTheme("sky", doc);
    expect(metas(doc)).toEqual([PALETTES.sky.light.bg]); // no matchMedia: light

    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("dark") }));
    applyTheme("sky", doc);
    expect(metas(doc)).toEqual([PALETTES.sky.dark.bg]);

    vi.stubGlobal("matchMedia", () => {
      throw new Error("nope");
    });
    applyTheme("paper", doc);
    expect(metas(doc)).toEqual([PALETTES.paper.light.bg]);
  });
});
