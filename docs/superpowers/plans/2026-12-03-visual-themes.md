# Visual Themes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learners can switch between three visual themes ("paper", "sky", "hanji"; default "hanji"). Each theme has a dark version that follows the phone's setting. The home screen gets a "today's lesson" hero card with a section list, and every screen is restyled on shared theme tokens.

**Architecture:** One TypeScript source (`src/config/themes.ts`) holds the six palettes. A build-time helper turns it into CSS custom properties keyed by `html[data-theme]`. A small `ThemeHead.astro` partial emits those properties plus a tiny inline script before any stylesheet, so the saved theme applies with no flash. The picker is a native `<dialog>` with a radio group. Components keep their structure and switch to the shared tokens.

**Tech Stack:** Astro 7 static site, TypeScript, Vitest + linkedom, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-03-visual-themes-design.md` (in Korean; §5a holds the detail rulings). The parent spec `docs/superpowers/specs/2026-12-03-korean-100days-design.md` §4.10 still binds.

## Global Constraints

- Theme ids are exactly `"paper" | "sky" | "hanji"`. The default is `"hanji"`. The storage key is `k100.theme.v1`, in localStorage. Every read and write goes in try/catch. Missing or unknown values mean `"hanji"`.
- Built HTML carries `<html … data-theme="hanji">`. The inline theme script must come before every stylesheet `<link>`/`<style>` in `<head>` (asserted on built HTML).
- No web fonts and no new network requests. The lesson page stays ≤ 100 KB gzip (`npm run check:weight`).
- Contrast for all 6 palettes (3 themes × light/dark), enforced by a unit test:
  - body text 4.5:1;
  - large text, icons and control borders 3:1;
  - hero pairs as listed in Task 1.
- Nothing is shown by colour alone: selected states, the current menu item and quiz feedback all need an icon, weight or a bar in addition to colour.
- 44px minimum touch targets (`--tap`). No horizontal scroll at 360px. Respect reduced motion.
- Paths come from `import.meta.env.BASE_URL`. UI keys must be present in all 8 languages (en, vi, ja, zh-hant, zh-hans, th, es, id); the existing i18n parity test enforces this.
- UI copy is exactly the strings in spec §4.6.
- No theme sync across tabs. A change applies immediately on the current page; other pages pick it up on load.
- Commits on `main`, each ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Implementers never push.

## Review Focus

1. **Storage blocked (private mode, quota, policy):** the page renders in hanji with no error, and the picker still switches the theme for the current page. Pinned in Task 1 (theme lib) and Task 2 (picker client test).
2. **A garbage or old value in `k100.theme.v1`** (e.g. `"dark"`, `"{"`, `""`): treated as hanji, both by the inline head script and by the lib. Pinned in Task 1.
3. **Flash of the wrong theme:** on every page type (Base pages, root language page, admin, offline) the theme script runs before CSS. Pinned in Task 1 (dist test on all four page types).
4. **Dark mode × each theme, including the hero card and the gradient's lightest stop:** contrast meets the targets. Pinned in Task 1 (contrast test).
5. **Picker at 360px and by keyboard:** the dialog fits with no horizontal scroll, Esc and the close button close it, focus returns to the trigger, and arrow keys move between radios (native). Pinned in Task 2 (client test) plus the controller's browser check in Task 5.

---

### Task 1: Theme foundation (palettes, tokens, no-flash head)

**Files:**
- Create: `src/config/themes.ts`, `src/lib/theme.ts`, `src/lib/contrast.ts`, `src/lib/theme-css.ts`, `src/components/ThemeHead.astro`
- Modify: `src/styles/global.css` (remove the colour and radius values that move into the generated tokens; keep type, spacing and `--tap`), `src/layouts/Base.astro`, `src/pages/index.astro`, `src/pages/admin/index.astro`, `src/pages/offline.astro`
- Test: `tests/unit/theme.test.ts`, `tests/unit/contrast.test.ts`, `tests/dist/theme.test.ts`

**Interfaces:**
- Produces:
  - `THEMES: readonly ["paper","sky","hanji"]`, `type Theme`, `DEFAULT_THEME: Theme = "hanji"`, `THEME_KEY = "k100.theme.v1"`
  - `interface Palette { bg; card; surface; ink; muted; line; border; accent; onAccent; success; danger; heroBg; heroBgEnd; heroInk; heroMuted; heroAccent; heroTrack; heroBtnBg; heroBtnInk }`, all `#rrggbb` strings. `heroBgEnd` equals `heroBg` when there is no gradient.
  - `PALETTES: Record<Theme, { light: Palette; dark: Palette; radius: string }>`, all in `src/config/themes.ts`.
  - `isTheme(x: unknown): x is Theme`, `loadTheme(storage?: Storage | null): Theme`, `saveTheme(t: Theme, storage?: Storage | null): void`, `applyTheme(t: Theme, doc?: Document): void` (sets `documentElement.dataset.theme` and updates `meta[name=theme-color]`), all in `src/lib/theme.ts`.
  - `contrastRatio(a: string, b: string): number` (WCAG 2.x relative luminance) in `src/lib/contrast.ts`.
  - `themeCss(): string` and `themeHeadScript(): string` in `src/lib/theme-css.ts`.
  - CSS custom properties available to every later task: `--color-bg --color-card --color-surface --color-ink --color-muted --color-line --color-border --color-accent --color-on-accent --color-success --color-danger --hero-bg --hero-bg-end --hero-ink --hero-muted --hero-accent --hero-track --hero-btn-bg --hero-btn-ink --radius --radius-pill --shadow-card`. Existing token names are unchanged, so current components keep working.

- [ ] **Step 1: Write failing unit tests**

`tests/unit/contrast.test.ts`:
```ts
expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
expect(contrastRatio("#767676", "#ffffff")).toBeGreaterThanOrEqual(4.5);
// For each theme × mode in PALETTES:
//   ≥ 4.5: ink/bg, ink/card, muted/bg, muted/card, accent/bg, accent/card, onAccent/accent,
//          success/card, danger/card, heroInk/heroBg, heroInk/heroBgEnd, heroMuted/heroBg,
//          heroMuted/heroBgEnd, heroBtnInk/heroBtnBg
//   ≥ 3:   border/bg, border/card, heroAccent/heroTrack, heroBtnBg/heroBg, heroBtnBg/heroBgEnd
// Name each case `${theme}/${mode}: ${fg} on ${bg}` so a failure says exactly which pair broke.
```

`tests/unit/theme.test.ts`:
- `loadTheme(fakeStorage({}))` returns `"hanji"`.
- `loadTheme` with stored `"sky"` returns `"sky"`. With `"dark"`, `"{"` or `""` it returns `"hanji"`.
- `loadTheme(throwingStorage)` returns `"hanji"` and does not throw.
- `saveTheme("paper", s)` makes `s.getItem("k100.theme.v1") === "paper"`. `saveTheme` with throwing storage does not throw.
- `themeCss()` contains `html[data-theme="paper"]`, `html[data-theme="sky"]` and `html[data-theme="hanji"]`, each with `--color-bg:` equal to its light `bg`. It also contains `@media (prefers-color-scheme: dark)` with each theme's dark `bg`.
- `themeHeadScript()` is ≤ 600 bytes. Run in linkedom with storage values `"sky"`, `"x"` and throwing storage, it sets `data-theme` to `"sky"`, `"hanji"` and `"hanji"`.
- `applyTheme("sky", doc)` sets `data-theme="sky"` and sets the theme-color meta `content` to the sky light `bg`. In dark mode it uses the dark `bg`; read `matchMedia` guarded, with light if it is unavailable.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run tests/unit/contrast.test.ts tests/unit/theme.test.ts`. Expected: FAIL (modules missing).

- [ ] **Step 3: Implement `themes.ts`, `contrast.ts`, `theme.ts` and `theme-css.ts`**

Start the palettes from spec §4.2's table. Adjust a value only as far as needed to pass the contrast test, keeping each theme's described character. `danger` is new, an error red per mode, e.g. light `#B3261E` and dark `#F2A19B`, tuned to pass. Each theme's `radius` is `"14px"` for paper and sky and `"6px"` for hanji.

`themeCss()` emits, for each theme:
- the light vars on `html[data-theme="…"]`;
- the dark vars inside one `@media (prefers-color-scheme: dark)` block;
- `--radius`, `--radius-pill: 999px` and a theme-appropriate `--shadow-card`;
- a `color-scheme` value per mode.

`themeHeadScript()` is a self-contained IIFE string. It reads `localStorage["k100.theme.v1"]` in try/catch, validates it against the three ids, and sets `document.documentElement.dataset.theme`. It also picks the theme-color value from a small embedded `{theme:[light,dark]}` map generated from `PALETTES`.

- [ ] **Step 4: Create `ThemeHead.astro` and wire it in**

`ThemeHead.astro` renders `<script is:inline set:html={themeHeadScript()} />`, then `<style is:inline set:html={themeCss()} />`, then the two `theme-color` metas (light and dark `bg` of hanji, with `media`). It replaces the hard-coded `theme-color` metas.

Put it immediately after `<meta charset>`/viewport, before any other head content, in:
- `Base.astro`;
- `src/pages/index.astro` (the root language page);
- `src/pages/admin/index.astro`.

Add `data-theme="hanji"` to their `<html>`.

In `global.css`, delete the `:root` colour values and the dark-mode colour block, which `themeCss` now provides. Keep the non-colour tokens.

`offline.astro` keeps its own inline CSS. Replace its 3 variables with per-theme values (`bg/ink/accent` for 3 themes × 2 modes) generated from `PALETTES` at build time. Extend its existing inline script to set `data-theme` the same way (reuse `themeHeadScript()`).

- [ ] **Step 5: Dist test** `tests/dist/theme.test.ts`

For each of `dist/en/index.html`, `dist/en/learn/day-1/index.html`, `dist/index.html`, `dist/admin/index.html` and `dist/offline/index.html`:
- `<html` has `data-theme="hanji"`;
- the index of the inline theme script (match a stable marker such as `k100.theme.v1`) in the head is less than the index of the first `<link rel="stylesheet"` and of the first `<style` that is not the theme style.

Also assert that a lesson page's HTML contains `--hero-bg` (the tokens are inlined).

- [ ] **Step 6: Run everything**

Run: `npm test && npm run typecheck && npm run build && npm run test:dist && npm run check:weight`. Expected: all pass. Weight increase ≤ 3 KB gzip on the worst lesson page.

- [ ] **Step 7: Commit** — `feat: theme palettes, tokens and no-flash theme head`

---

### Task 2: Theme picker

**Files:**
- Create: `src/components/ThemePicker.astro`, `src/scripts/theme-picker.ts`
- Modify: `src/layouts/Base.astro` (header: `<ThemePicker>` immediately before `<LanguagePicker>`), `src/i18n/ui/{en,vi,ja,zh-hant,zh-hans,th,es,id}.json` (keys `theme.label`, `theme.paper`, `theme.sky`, `theme.hanji`, `theme.note`, plus `theme.close`; use the spec §4.6 strings exactly, and for `theme.close` reuse the wording of an existing "Close" string in each language if one exists, otherwise: en Close, vi Đóng, ja 閉じる, zh-hant 關閉, zh-hans 关闭, th ปิด, es Cerrar, id Tutup)
- Test: `tests/unit/theme-picker.test.ts` (linkedom), extend `tests/dist/theme.test.ts`

**Interfaces:**
- Consumes: `THEMES`, `PALETTES`, `loadTheme`, `saveTheme`, `applyTheme` (Task 1).
- Produces: header button `button.theme-btn[aria-haspopup="dialog"]`, and `dialog#theme-dialog` containing `input[type=radio][name="theme"]` with values = theme ids. `initThemePicker(root: Document): void` is exported for tests.

- [ ] **Step 1: Write failing client tests** (`tests/unit/theme-picker.test.ts`, using the real component markup copied into a fixture the same way existing linkedom tests do)
- Clicking `.theme-btn` opens the dialog (`open` attribute, or `showModal` called).
- On open, the radio matching `loadTheme()` is checked.
- Choosing the `sky` radio makes `document.documentElement.dataset.theme === "sky"` and stores `"sky"` immediately, without closing.
- The close button, or a `cancel` event (Esc), closes the dialog, and focus returns to `.theme-btn`.
- With throwing storage, choosing `paper` still sets `data-theme="paper"` and no error is thrown.

- [ ] **Step 2: Run them to see them fail** — `npx vitest run tests/unit/theme-picker.test.ts`

- [ ] **Step 3: Implement**

`ThemePicker.astro`:
- **Trigger:** a 44px icon button holding an inline SVG palette icon with `aria-hidden`, plus `<span class="sr-only">` with `theme.label`.
- **Dialog:** `<dialog id="theme-dialog" aria-labelledby>` with:
  - heading `theme.label`;
  - note `theme.note`;
  - a `fieldset` with a visually-hidden legend;
  - 3 `label.theme-opt`, each holding a radio, a swatch (3 spans painted with that theme's light `bg`, `accent` and `ink` from `PALETTES`, as inline style values) and the name;
  - a close button `theme.close`.
- **Selected option:** border in `--color-accent` plus a visible ✓ (inline SVG written directly in the template, not via `set:html`, so Astro's scoped CSS applies).
- **Layout:** below 768px the dialog is a bottom sheet (`margin: auto 0 0`, full width, top radius). At 768px and up it is a centred modal, max 24rem. Clicking the backdrop closes it.

`theme-picker.ts`:
- Wire open with `showModal`. On `change` call `applyTheme` and `saveTheme`.
- Close on the close button, on `cancel`, and on a backdrop click (a click outside the dialog's rect).
- Return focus on `close`.
- Import it from `Base.astro`'s existing script block.

- [ ] **Step 4: Dist assertions** (in `tests/dist/theme.test.ts`)

For each of the 8 `dist/<lang>/index.html`: the header contains `.theme-btn` before the language picker, and the dialog contains 3 radios with values `paper`, `sky`, `hanji` and the language's `theme.paper` string.

- [ ] **Step 5: Run everything** — `npm test && npm run typecheck && npm run build && npm run test:dist && npm run check:weight`. Expected: pass.

- [ ] **Step 6: Commit** — `feat: theme picker in the header`

---

### Task 3: Restyle components on theme tokens

**Files:**
- Modify:
  - styles in `src/styles/global.css` (`.btn`, `.btn--quiet`, `.notice`);
  - `src/components/{Quiz,Dialogue,LanguagePicker,ProgressBar,UnitAccordion,SpeedControl,PlayButton,Callout,BottomTabBar,Grammar,LessonComplete,KoRow,Footer,NavBar,Vocab,Culture,Extra}.astro`;
  - `src/pages/[lang]/test/unit-[u].astro`, `src/pages/[lang]/test/index.astro`, `src/pages/[lang]/learn/day-[n].astro`, `src/pages/[lang]/learn/index.astro` (if it has styles);
  - `src/styles/board.css`, `src/pages/admin/index.astro` (styles), `src/scripts/lesson.ts` (confetti colours).
- Test: `tests/unit/no-hardcoded-colors.test.ts`

**Interfaces:**
- Consumes: the Task 1 CSS custom properties.
- Produces: no new names. Visual only.

- [ ] **Step 1: Write the failing guard test** `tests/unit/no-hardcoded-colors.test.ts`

Scan every `.astro`, `.css` and `.ts` file under `src/` except `src/config/themes.ts`, `src/lib/theme-css.ts`, `src/pages/offline.astro` and `src/content/**`. Fail on any `#rgb`/`#rrggbb` literal or `rgb(`/`rgba(` used as a colour value.

Allow these, each with an inline comment in the source: `rgb(0 0 0 / …)` for a scrim or backdrop, and white text on the video play-badge scrim in `board.css`. List the allowed `file:line-content` pairs explicitly in the test.

- [ ] **Step 2: Run it to see it fail** — `npx vitest run tests/unit/no-hardcoded-colors.test.ts`. Expected: FAIL listing admin reds, confetti and similar.

- [ ] **Step 3: Restyle**

Same markup and order; only the styles change.
- **Surfaces:** cards and boxes (callouts, vocab and grammar boxes, dialogue lines, quiz options, unit accordion, board cards and list rows, notices) use `--color-card`, `--radius` and `--shadow-card`, with a `--color-line` hairline where a border is decorative.
- **Controls:** chips and pills use `--radius-pill`. Buttons use `--radius`. Correct and done states use `--color-success`; errors (admin, quiz wrong) use `--color-danger`, each keeping its existing icon and sentence.
- **Bottom tab bar and top nav:** `--color-card` background. The current item gets `--color-accent`, weight 700 and a 3px top bar, in addition to the existing `aria-current`.
- **Confetti:** read `--color-accent`, `--color-success`, `--hero-accent` and `--color-danger` with `getComputedStyle(document.documentElement)`.
- **Admin:** reds become `--color-danger`, white on red becomes `--color-on-accent` on `--color-danger` (ensure the contrast pair holds; if not, add `onDanger` to `Palette` and to the contrast test).

- [ ] **Step 4: Run everything** — `npm test && npm run typecheck && npm run build && npm run test:dist && npm run check:weight`. Expected: pass, including the guard test.

- [ ] **Step 5: Commit** — `style: components use theme tokens`

---

### Task 4: Home hero card and section list

**Files:**
- Create: `src/lib/home.ts`
- Modify: `src/pages/[lang]/index.astro`, `src/i18n/ui/*.json` (keys `home.this-lesson`, `home.resume-here`, exact strings from spec §4.6)
- Test: `tests/unit/home.test.ts`, extend `tests/dist/layout.test.ts`

**Interfaces:**
- Consumes: `Progress`, `SECTION_IDS`, `SectionId`, `resumeDay` (`src/lib/progress.ts`); hero tokens (Task 1).
- Produces: `type SectionMark = "done" | "here" | "none"` and `sectionMarks(p: Progress, day: number): Record<SectionId, SectionMark>` in `src/lib/home.ts`.

- [ ] **Step 1: Write failing tests** `tests/unit/home.test.ts`
```ts
// completed day → all 7 "done"
expect(Object.values(sectionMarks(prog({ completed: [3], last: { day: 3, section: "review" } }), 3))).toEqual(Array(7).fill("done"));
// last on this day, not completed → only last.section is "here"
const m = sectionMarks(prog({ completed: [], last: { day: 3, section: "grammar" } }), 3);
expect(m.grammar).toBe("here"); expect(m.dialogue).toBe("none"); expect(m.review).toBe("none");
// last on another day (e.g. finished day 2, resume day 3) → all "none"
expect(Object.values(sectionMarks(prog({ completed: [2], last: { day: 2, section: "review" } }), 3))).toEqual(Array(7).fill("none"));
// no progress → all "none"
expect(Object.values(sectionMarks(prog({}), 1))).toEqual(Array(7).fill("none"));
```

- [ ] **Step 2: Run them to see them fail** — `npx vitest run tests/unit/home.test.ts`

- [ ] **Step 3: Implement `sectionMarks`, then the home page**

**Hero card.** The existing `.today` block becomes the hero card, styled with the hero tokens. The background is `linear-gradient(135deg, var(--hero-bg), var(--hero-bg-end))`. Hanji gets a CSS-only decorative circle using `--color-danger`/accent at reduced opacity, with no image files. The card holds, in order:
1. Day label
2. Korean title (larger)
3. Translated title
4. Progress bar (`--hero-track`/`--hero-accent`) + "n / 100"
5. The primary button (`--hero-btn-bg`/`--hero-btn-ink`)

Move the existing progress block and resume link inside the card, keeping their ids and ARIA.

**Section list.** Below the card:
- `<h2>` with `home.this-lesson`;
- an `<ol>` of 7 links `${home}learn/day-${day}/#${id}`, labelled with the existing `section.*` strings and rendered server-side for Day 1.

**Client script.** After computing `day` (the existing `resumeDay` logic, or 1 when null), the script:
- rewrites the hrefs;
- applies `sectionMarks`:
  - **"done":** a ✓ icon plus visually hidden text from the existing "done"/"completed" string if one exists, otherwise the ✓ with `aria-label` from `lesson.finish`; reuse an existing string, add no new key;
  - **"here":** a visible `home.resume-here` badge plus `aria-current="step"`;
  - **"none":** the step number.

- [ ] **Step 4: Dist assertions**

`dist/en/index.html` has 7 section links to `/korean-100days/en/learn/day-1/#prev-review` … `#review` in `SECTION_IDS` order, the hero contains `#resume-link` and `[role=progressbar]`, and `dist/vi/index.html` contains the vi `home.this-lesson` string.

- [ ] **Step 5: Run everything** — `npm test && npm run typecheck && npm run build && npm run test:dist && npm run check:weight`. Expected: pass.

- [ ] **Step 6: Commit** — `feat: home hero card and lesson section list`

---

### Task 5: Visual verification and deploy (controller)

- [ ] **Step 1:** `npm run build`, then serve `dist` (`npx astro preview --port 4321`). In ego-browser, for each of paper, sky and hanji, in light and dark (CDP `Emulation.setEmulatedMedia` `prefers-color-scheme`), take screenshots of these at 360×800:
  - `/en/` home, with progress on Day 3 and with none;
  - `/en/learn/day-1/` (dialogue and review with a wrong answer);
  - `/en/test/unit-1/`;
  - `/en/video/`;
  - the open theme dialog.

  Check: no horizontal overflow, the selected states show a non-colour cue, and text is readable. Repeat the home page and a lesson page at 768 and 1280.
- [ ] **Step 2:** No flash: with `k100.theme.v1 = "sky"`, reload a lesson page and confirm (by a screenshot as early as possible, or `performance` paint timing plus the computed `--color-bg` at `DOMContentLoaded`) that the first paint uses sky.
- [ ] **Step 3:** `npm test && npm run build && npm run test:dist && npm run check:weight` pass. Push `main`, wait for the GitHub Actions run, and do one live check of `/en/` in hanji and sky.
