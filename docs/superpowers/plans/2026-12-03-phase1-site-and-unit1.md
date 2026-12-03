# Korean 100 Days — Phase 1 Implementation Plan (사이트 뼈대 + 1단원 + 게시판·관리자)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the first public version of the site at `https://seungjinhan.github.io/korean-100days/`: all menus working, the full 100-day table of contents, Days 1–10 and the Unit 1 test in 8 languages, the Firebase video/info boards and the hidden admin.

**Architecture:** Astro static output on GitHub Pages, built by GitHub Actions. Lesson content lives in JSON data files: one Korean source per day plus one explanation file per language. Pages are prerendered per language. Small vanilla-TS client scripts handle progress (localStorage), audio, quizzes and boards. Visitors read the boards through the Firestore REST API. The Firebase JS SDK loads only on the admin page.

**Tech Stack:** Astro 7.x, TypeScript, Vitest, zod, node-html-parser (dist tests), Firebase 13.x (admin page only), firebase-tools 15.x (rules and indexes), `@firebase/rules-unit-testing` with the emulator (needs Java 21), MeloTTS (MIT) via `uv` for the fallback mp3s, ffmpeg. Package manager: npm.

**Spec:** `docs/superpowers/specs/2026-12-03-korean-100days-design.md`. Read §4.10 (UI Pattern Atlas) before any UI task.

## Global Constraints

- Base URL: `site: "https://seungjinhan.github.io"`, `base: "/korean-100days"`, `trailingSlash: "always"`. Never hard-code `/korean-100days`; use `import.meta.env.BASE_URL`.
- Languages (exact codes, in this order): `en, vi, ja, zh-hant, zh-hans, th, es, id`. HTML `lang` values: `en, vi, ja, zh-Hant, zh-Hans, th, es, id`. Default `en`.
- Language picker labels (native names, no flags): English, Tiếng Việt, 日本語, 繁體中文, 简体中文, ไทย, Español, Bahasa Indonesia.
- Lesson sections, in order, with these ids: `prev-review, dialogue, grammar, vocab, culture, extra, review`.
- Lesson page first-load transfer ≤ 100 KB gzip, counting HTML + CSS + JS and excluding audio. No web fonts. No large images. Icons are inline SVG.
- Touch targets ≥ 44px. Text contrast ≥ 4.5:1, large text, icons and input borders ≥ 3:1. Never rely on colour alone. Honour `prefers-reduced-motion`.
- Every UI element uses the UI Pattern Atlas pattern named for it in spec §4.10. Before building the element, read `https://github.com/ydj515/ui-pattern-atlas/blob/main/src/entities/pattern/catalog/<slug>/guide.ts` and follow its accessibility list.
- Romanization: follow the National Institute of Korean Language rules, but write the actual pronunciation with hyphenated syllables (감사합니다 → `gam-sa-ham-ni-da`).
- Drama/film lines: present them as "common expressions" with no title. A title may appear only on a famous line that is verified as real.
- No ads, no paywall, no learner accounts. Anything a visitor submits that renders on the page goes in as text, never HTML.
- localStorage key: `k100.progress.v1`. The site must work when storage throws or returns null.
- Admin UI copy is Korean. Learner UI copy comes from `src/i18n/ui/<lang>.json`.
- Browser work (GitHub, Firebase console, checking the deployed site) uses ego-browser (`ego-browser skill` first).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Push to `main` only where a step says so (Tasks 1, 13, 15, 16). Pushing deploys, and CI fails while lesson translations are incomplete (between Tasks 11 and 13).

## Review Focus

1. Private mode or blocked storage, where `localStorage` throws on access → every page renders, progress silently doesn't persist. (Task 2 test `works when storage throws`)
2. Corrupted or foreign value under `k100.progress.v1` → treated as fresh progress, no crash. (Task 2 test `recovers from corrupt json`)
3. A TOC entry for a day with no content yet (Day 11+ in Phase 1) → shown as "coming soon" with no link, so there's no 404. (Task 6 dist test `days without content are not links`)
4. Phone with no Korean voice that is also offline and has no cached mp3 → the play button shows the "audio unavailable" message and doesn't hang. (Task 7 test `fallback failure reports unavailable`)
5. Admin pastes odd YouTube URLs (shorts, `m.`, `&t=` params, `javascript:`, 10/12-char ids), or post text containing `<script>` → valid ids are normalised, the rest rejected, and text appears literally. (Task 15 tests `extractYouTubeId` table and DOM test `renders html as text`)

---

## File Structure

```
astro.config.mjs, package.json, tsconfig.json, vitest.config.ts
.github/workflows/deploy.yml
firebase.json, firestore.rules, firestore.indexes.json          (Task 14)
scripts/gen_audio.py                                             (Task 9)
scripts/check-weight.mjs                                         (Task 10)
public/sw.js, public/manifest.webmanifest, public/icons/*        (Task 10)
public/audio/<hash>.mp3                                          (Task 9)
src/i18n/langs.ts            Lang type, LANGS, htmlLang(), nativeName(), altLangPath()
src/i18n/ui/<lang>.json      learner UI strings (identical key sets)
src/i18n/t.ts                t(lang, key, vars?)
src/content/curriculum.json  100 days + 10 units, titles in 8 langs
src/content/lessons/day-NNN/ko.json, <lang>.json
src/content/tests/unit-NN/ko.json, <lang>.json
src/content/schema.ts        zod schemas + inferred types
src/lib/content.ts           loaders/mergers used by pages (build-time only)
src/lib/audio-name.ts        audioFileName(text)
src/lib/progress.ts          progress store (pure + storage-injected)
src/lib/quiz.ts              grading
src/lib/lesson-nav.ts        section navigation helpers
src/lib/speech.ts            play(text, fallbackUrl) client audio
src/lib/youtube.ts           extractYouTubeId, thumbnailUrl, embedUrl
src/lib/board.ts             Firestore REST query builder/parser/fetch
src/config/firebase.ts       firebaseConfig, ADMIN_UID, PROJECT_ID
src/styles/global.css        tokens + base styles
src/layouts/Base.astro
src/components/              NavBar, BottomTabBar, LanguagePicker, Footer, ProgressBar,
                             PlayButton, Quiz, Callout, Snackbar, ...
src/pages/index.astro                       welcome + language picker
src/pages/[lang]/index.astro                home (resume prompt)
src/pages/[lang]/learn/index.astro          TOC
src/pages/[lang]/learn/day-[n].astro        lesson
src/pages/[lang]/test/index.astro, unit-[u].astro
src/pages/[lang]/video/index.astro
src/pages/[lang]/info/index.astro, info/post.astro (?id=)
src/pages/admin/index.astro                 (noindex)
tests/unit/*.test.ts     pure modules
tests/content.test.ts    content validation (runs on real content)
tests/dist/*.test.ts     assertions on built HTML in dist/
tests/rules/*.test.ts    Firestore rules (emulator)
```

npm scripts (Task 1 defines them; later tasks fill them in):
`dev`, `build`, `test` (= unit + content), `test:dist` (needs `build` first), `test:rules`, `check:weight`, `audio`.

---

### Task 1: Scaffold, language constants, CI deploy

**Files:**
- Create: `package.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `src/i18n/langs.ts`, `src/pages/index.astro` (temporary "Korean 100 Days" page), `.github/workflows/deploy.yml`
- Test: `tests/unit/langs.test.ts`

**Interfaces:**
- Produces: `type Lang = "en"|"vi"|"ja"|"zh-hant"|"zh-hans"|"th"|"es"|"id"`; `LANGS: readonly Lang[]`; `DEFAULT_LANG: Lang`; `isLang(x: string): x is Lang`; `htmlLang(l: Lang): string`; `nativeName(l: Lang): string`; `altLangPath(pathname: string, to: Lang): string` (swaps the first segment after the base, e.g. `/korean-100days/vi/learn/day-3/` → `/korean-100days/ja/learn/day-3/`; a path without a lang segment goes to `/korean-100days/<to>/`); `pickLang(navigatorLanguages: readonly string[]): Lang` (zh-TW/zh-HK/zh-Hant → zh-hant, other zh → zh-hans, otherwise prefix match, else `en`).

- [ ] **Step 1: Scaffold.** `npm create astro@latest . -- --template minimal --typescript strict --no-install --no-git`. Then `npm i` and `npm i -D vitest zod node-html-parser`. Set the config values from Global Constraints. Add `@astrojs/sitemap`.
- [ ] **Step 2: Write the failing tests** in `tests/unit/langs.test.ts`:

```ts
expect(LANGS).toEqual(["en","vi","ja","zh-hant","zh-hans","th","es","id"]);
expect(htmlLang("zh-hant")).toBe("zh-Hant");
expect(nativeName("th")).toBe("ไทย");
expect(altLangPath("/korean-100days/vi/learn/day-3/", "ja")).toBe("/korean-100days/ja/learn/day-3/");
expect(altLangPath("/korean-100days/", "es")).toBe("/korean-100days/es/");
expect(pickLang(["zh-TW","en"])).toBe("zh-hant");
expect(pickLang(["zh-CN"])).toBe("zh-hans");
expect(pickLang(["id-ID"])).toBe("id");
expect(pickLang(["ko-KR","fr"])).toBe("en");
```
- [ ] **Step 3: Run** `npx vitest run tests/unit/langs.test.ts` → expect FAIL (module missing).
- [ ] **Step 4: Implement** `src/i18n/langs.ts`.
- [ ] **Step 5: Run** `npx vitest run` → PASS. `npm run build` → `dist/index.html` exists.
- [ ] **Step 6: Workflow.** `deploy.yml` runs on push to `main`: `actions/checkout`, `actions/setup-node` (node 22, npm cache), `npm ci`, `npm test`, `npm run build`, `npm run test:dist`, `npm run check:weight`, then `actions/upload-pages-artifact` (path `dist`) and `actions/deploy-pages`. Until later tasks define them, `test:dist` and `check:weight` are no-op `echo`s.
- [ ] **Step 7: Enable Pages.** `gh api -X POST repos/seungjinhan/korean-100days/pages -f build_type=workflow`, then commit and push.
- [ ] **Step 8: Verify.** `gh run watch` → success. Open `https://seungjinhan.github.io/korean-100days/` in ego-browser → the page shows "Korean 100 Days".
- [ ] **Step 9: Commit** (any fixes).

### Task 2: Progress store

**Files:** Create `src/lib/progress.ts` · Test `tests/unit/progress.test.ts`

**Interfaces:**
- Consumes: `Lang`, `isLang` (Task 1).
- Produces:
```ts
type SectionId = "prev-review"|"dialogue"|"grammar"|"vocab"|"culture"|"extra"|"review";
interface Progress { v: 1; lang: Lang|null; last: { day: number; section: SectionId }|null;
  completed: number[]; tests: Record<string, { best: number; lastAt: string }>; installDismissed: boolean }
const STORAGE_KEY = "k100.progress.v1";
loadProgress(storage?: Storage|null): Progress     // default arg: safe accessor for window.localStorage
saveProgress(p: Progress, storage?: Storage|null): void   // swallows all errors
setLang(p, lang): Progress
visit(p, day: number, section: SectionId): Progress
completeDay(p, day: number): Progress              // sorted, unique
recordTest(p, unit: number, score: number, at: string): Progress   // best = max
dismissInstall(p): Progress
```
All updaters are pure and return a new object.

- [ ] **Step 1: Write the failing tests** using an in-memory `Storage` fake:
  - `defaults when empty`: `loadProgress(fake)` deep-equals `{v:1, lang:null, last:null, completed:[], tests:{}, installDismissed:false}`.
  - `round trip`: save then load gives an equal object.
  - `recovers from corrupt json`: raw value `"{not json"` → defaults. Raw `{"v":99}` → defaults. A `lang` of `"xx"` → `lang:null`.
  - `works when storage throws`: a fake whose `getItem`/`setItem` throw → `loadProgress` returns defaults and `saveProgress` does not throw. `loadProgress(null)` returns defaults.
  - `completeDay is unique and sorted`: complete 3, 1, 3 → `[1,3]`.
  - `recordTest keeps best`: 70 then 50 → best 70, `lastAt` = the second timestamp.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: progress store`.

### Task 3: Content schema, loaders, audio names, quiz grading, content validator

**Files:** Create `src/content/schema.ts`, `src/lib/content.ts`, `src/lib/audio-name.ts`, `src/lib/quiz.ts`, `tests/fixtures/lessons/day-001/{ko,en}.json` · Test `tests/unit/audio-name.test.ts`, `tests/unit/quiz.test.ts`, `tests/unit/content.test.ts`, `tests/content.test.ts`

**Interfaces:**
- Produces, in `schema.ts` (zod; export the inferred types):
```ts
// Korean source: src/content/lessons/day-NNN/ko.json
LessonKo = { day: number; unit: number;
  dialogue: { id: string; speaker: string; ko: string; roma: string }[];          // 4–8
  grammar: { id: string; pattern: string; examples: { id: string; ko: string; roma: string }[] }[]; // 1–2, ≥3 examples each
  vocab: { id: string; ko: string; roma: string; pos: "noun"|"verb"|"adj"|"adv"|"expr"|"particle"|"other" }[]; // 8–15
  extra: { id: string; ko: string; roma: string; source?: { title: string; kind: "drama"|"film" } }[]; // 3–5
  review: QuizItemKo[] }                                                          // 5–8
QuizItemKo = { id: string; type: "choice"|"listen"|"blank"; day: number;
  audio?: string;            // Korean text spoken (required for "listen")
  stem?: string;             // Korean sentence with "___" (required for "blank")
  options: (string|null)[];  // Korean option text, or null = translated option
  answer: number }           // index into options
// Explanation: src/content/lessons/day-NNN/<lang>.json
LessonT = { title: string;
  dialogue: Record<id, string>;
  grammar: Record<id, { meaning: string; explanation: string;
                        notes?: { kind: "note"|"caution"; text: string }[];
                        examples: Record<exampleId, string> }>;
  vocab: Record<id, string>; culture: { title: string; body: string };
  extra: Record<id, string>;
  review: Record<quizId, { prompt: string; options?: Record<number, string>; explanation: string }> }
// Unit test: src/content/tests/unit-NN/ko.json = { unit: number; items: QuizItemKo[] }
//            <lang>.json = { items: LessonT["review"] }
```
- `content.ts` (build time, Node): `listLessonDays(): number[]`; `loadLesson(day: number, lang: Lang): Lesson` (merges ko and translation; `prevReview` = the first 4 `review` items of `day-1` if that day exists, else `[]`); `listTestUnits(): number[]`; `loadTest(unit, lang): UnitTest`; `loadCurriculum(): Curriculum`. Each takes an optional `root` dir argument so tests can use fixtures.
- `audio-name.ts`: `audioFileName(text: string): string` = first 16 hex chars of sha1 of the NFC-normalised UTF-8 text, plus `.mp3`. `koreanTexts(lesson: LessonKo): string[]` lists every dialogue/example/vocab/extra `ko` and every quiz `audio`.
- `quiz.ts`: `grade(items: { id: string; day: number; answer: number }[], answers: Record<string, number|undefined>): { score: number; correct: number; total: number; wrong: { id: string; day: number }[] }`. `score = Math.round(correct/total*100)`. An unanswered item counts as wrong.

- [ ] **Step 1: Write the failing unit tests.**
  - `audioFileName("안녕하세요") === "e9a95de0add7606b.mp3"` (the vector matches Python `hashlib.sha1(...).hexdigest()[:16]`). NFD input gives the same name as NFC input.
  - `grade`: 3 items, answers right/wrong/missing → `{score:33, correct:1, total:3, wrong:[2 entries with their days]}`.
  - `loadLesson(1,"en",fixturesRoot)` returns merged dialogue lines that carry `ko`, `roma` and `t`, and `prevReview` = `[]`.
  - The schema rejects: a `listen` item without `audio`, an `answer` out of range, 3 dialogue lines.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Write `tests/content.test.ts`**, which validates the real `src/content` tree. For every lesson day and unit test:
  - `ko.json` parses with the schema.
  - All 8 `<lang>.json` files exist and parse.
  - Every id in the ko file has a translation in every language, including each `null` option index.
  - The day number in the folder name equals `day`.
  - Every text from `koreanTexts()` has `public/audio/<audioFileName>`. This check is skipped when `SKIP_AUDIO_CHECK=1`; Task 9 removes that skip from CI.

  Also check that `curriculum.json` has 100 days and 10 units with all 8 languages. With no content yet, the test passes vacuously for lessons.
- [ ] **Step 6: Commit** `feat: content schema, loaders, grading`.

### Task 4: UI strings and the 100-day curriculum in 8 languages

**Files:** Create `src/i18n/ui/{en,vi,ja,zh-hant,zh-hans,th,es,id}.json`, `src/i18n/t.ts`, `src/content/curriculum.json` · Test `tests/unit/i18n.test.ts`

**Interfaces:**
- Produces: `t(lang: Lang, key: UiKey, vars?: Record<string,string|number>): string` (replaces `{name}`). `UiKey` is the key type of `en.json`.
- `curriculum.json`: `{ units: { unit: number; title: Record<Lang,string> }[]; days: { day: number; unit: number; ko: string; title: Record<Lang,string> }[] }`. `ko` = the 핵심 문장 from spec §6, or the situation name on 종합 days. `title` = the 회화 상황, translated.

- [ ] **Step 1: Write the failing test:** every language file has exactly the key set of `en.json` and no empty values. `t("en","home.progress",{done:12,total:100})` → `"12 / 100 days"`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Write `en.json`.** It must include keys for: the 4 menu labels, skip link, language picker label, welcome title/body/start, resume ("Continue Day {day}"), start ("Start Day 1"), progress, the 7 section names, next/previous, play/pause/play all, "audio unavailable", correct/incorrect, check answer, lesson complete + summary + "Start Day {day}", unit complete, coming soon, test list/start/score/retake/"review Day {day}", board empty/error/retry/offline/load more/loading, "back to list", the new-content snackbar + refresh, install prompt + dismiss, offline banner, footer copyright `© 2026 Korean 100 Days`, and the machine-translation notice.
- [ ] **Step 4: Translate** `en.json` into the 7 other languages. Fill `curriculum.json` from spec §6 with unit and day titles in all 8 languages.
- [ ] **Step 5: Run** `npm test` → PASS.
- [ ] **Step 6: Commit** `feat: ui strings and curriculum`.

### Task 5: Base layout, navigation, welcome and home

**Files:** Create `src/styles/global.css`, `src/layouts/Base.astro`, `src/components/{NavBar,BottomTabBar,LanguagePicker,Footer}.astro`, `src/pages/index.astro` (replace), `src/pages/[lang]/index.astro` · Test `tests/dist/layout.test.ts`

**Interfaces:**
- Consumes: `t`, `LANGS`, `altLangPath`, `pickLang`, `loadProgress`/`saveProgress`/`setLang`.
- Produces: `<Base lang title description active>`, where `active` ∈ `"learn"|"video"|"test"|"info"|null`. Base renders the skip link, header (NavBar + LanguagePicker), `<main id="main" tabindex="-1">`, Footer, BottomTabBar, `hreflang` alternates for all 8 languages, the manifest link (placeholder until Task 10), and `viewport-fit=cover`. The Footer shows the machine-translation notice (UI key) on non-English pages. Its copyright element has `id="secret-entry"`: 5 taps within 3000 ms → navigate to `${BASE_URL}admin/`, with `touch-action: manipulation`.

Patterns: `bottom-tab-bar` (≤ 767px), `navbar` (≥ 768px), `language-picker`, `skip-link`, `safe-area`, `welcome-screen`, `resume-prompt`, `goal-gradient-effect`, `hicks-law`. Visual style: minimal/flat. Light and dark follow the OS. One accent colour. Type scale tokens, line-height 1.6, Korean text 1.25× the explanation size.

- [ ] **Step 1: Write failing dist tests** (parse `dist/**/index.html` with node-html-parser):
  - `/en/` has `html[lang=en]`, the first focusable element is `a[href="#main"]`, a `nav` with 4 links where `/en/learn/` has `aria-current="page"` only on learn pages, 8 `link[rel=alternate][hreflang]`, and `#secret-entry`.
  - `/zh-hant/` has `html[lang=zh-Hant]`.
  - The language picker on `/vi/` lists the 8 native names, each with its own `lang` attribute, and has no flag emoji (no regional-indicator characters U+1F1E6–U+1F1FF).
  - The root `index.html` contains the 8 language choices as links.
- [ ] **Step 2: Implement** the layout, components and pages:
  - Welcome client script: if `loadProgress().lang` is set → `location.replace` to that language's home. Otherwise highlight `pickLang(navigator.languages)` as the recommendation. Choosing a language calls `setLang`, saves and navigates.
  - Home client script: show "Continue Day N" if `last` is set, else "Start Day 1". Show the progress text and a `role=progressbar` with `completed.length`/100.
- [ ] **Step 3: Run** `npm run build && npm run test:dist` → PASS (set `test:dist` to `vitest run tests/dist`).
- [ ] **Step 4: Verify in ego-browser** at 360×800 and 1280×800 using `npm run preview`. Check: tabs visible on mobile; navbar on desktop; tapping the copyright 5× goes to `/admin/` (404 until Task 15 is fine); picking Tiếng Việt on `/` lands on `/vi/`; reloading `/` redirects to `/vi/`.
- [ ] **Step 5: Commit** `feat: base layout, navigation, welcome, home`.

### Task 6: Learn TOC

**Files:** Create `src/pages/[lang]/learn/index.astro`, `src/components/UnitAccordion.astro` · Test `tests/dist/learn.test.ts`

**Interfaces:** Consumes `loadCurriculum`, `listLessonDays`, `t`, progress.

Patterns: `accordion` (heading > button, `aria-expanded`/`aria-controls`, region), `list`. The current unit (from `last.day`, default 1) starts expanded. Each unit header shows "done / 10" text. A completed day shows a check plus visually hidden "(completed)" text, added client-side from progress.

- [ ] **Step 1: Write failing dist tests:** `/en/learn/` has 10 unit headings, each with a `button[aria-expanded]`, and 100 day rows. **`days without content are not links`**: rows for days not in `listLessonDays()` contain the "coming soon" text and no `a` element; rows for days with content link to `/en/learn/day-N/`.
- [ ] **Step 2: Implement.** **Step 3: Run** → PASS.
- [ ] **Step 4: Commit** `feat: learn table of contents`.

### Task 7: Lesson page, audio playback, quizzes, completion

**Files:** Create `src/lib/lesson-nav.ts`, `src/lib/speech.ts`, `src/pages/[lang]/learn/day-[n].astro`, `src/components/{ProgressBar,PlayButton,Dialogue,Grammar,Vocab,Culture,Extra,Quiz,Callout,LessonComplete}.astro`, `src/scripts/lesson.ts` · Test `tests/unit/lesson-nav.test.ts`, `tests/unit/speech.test.ts`, `tests/dist/lesson.test.ts`

**Interfaces:**
- Consumes: `loadLesson`, `listLessonDays`, `audioFileName`, `grade`, progress, `t`.
- Produces:
  - `lesson-nav.ts`: `SECTIONS: readonly SectionId[]` (spec order); `sectionIndex(id): number`; `nextSection(id): SectionId|null`; `prevSection(id): SectionId|null`; `sectionFromHash(hash: string): SectionId` (unknown → `"prev-review"`).
  - `speech.ts`: `play(text: string, fallbackUrl: string, env?: SpeechEnv): Promise<"tts"|"file"|"unavailable">`. `SpeechEnv` injects `speechSynthesis`, `Audio` and a timeout. A `ko`-prefixed voice found within 1000 ms (wait for `voiceschanged`) → speak with `lang="ko-KR"`, `rate=0.9`. Otherwise play the file, and resolve `"unavailable"` if the file rejects or errors.
  - PlayButton renders `<button data-say="{ko}" data-audio="{BASE_URL}audio/{audioFileName(ko)}">`.

Behaviour:
- All 7 sections are in the HTML; the client shows one at a time based on `location.hash`.
- The sticky header shows the `progress-bar` ("3 / 7 · Grammar", `role=progressbar`).
- The `sticky-action-bar` has one button, "Next: Vocabulary"; on the last section it reads "Finish". It sits above the safe area, with matching bottom padding so content isn't hidden.
- A Previous link sits in the content flow.
- Each section change calls `visit()` and saves.
- Dialogue uses `interactive-transcript`: each line is a button that plays that line; the line playing has `aria-current="true"`; "Play all" plays lines in sequence.
- Grammar notes use `callout` with the visible label "Note" or "Caution".
- Quizzes use `radio-group` cards. After "Check", feedback shows icon + sentence. A wrong answer adds a shake, except under reduced motion. The explanation is shown afterwards. No shaming copy.
- Finishing `review` calls `completeDay`, then shows `success-screen` with a focus move to its heading, the lesson title, and the primary button "Start Day N+1" (only if that day exists, otherwise back to Learn). It also shows the "N / 100" progress.
- On days where `day % 10 === 0`, also run `confetti` once (≤ 1.2 s, `aria-hidden`, skipped under reduced motion).
- Day 1 `prev-review` shows the welcome/how-to text instead of a quiz.

- [ ] **Step 1: Write failing unit tests.**
  - `nextSection("extra") === "review"`, `nextSection("review") === null`, `sectionFromHash("#vocab") === "vocab"`, `sectionFromHash("#zzz") === "prev-review"`.
  - Speech, with fakes:
    - `uses tts when korean voice exists` → `"tts"` and utterance lang `ko-KR`.
    - `uses file when no korean voice` → `"file"` and Audio constructed with the url.
    - **`fallback failure reports unavailable`**: no voice + Audio `play()` rejects → `"unavailable"`, resolved within the timeout.
    - `no speechSynthesis at all` → file path.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `lesson-nav.ts` and `speech.ts`. **Step 4: Run** → PASS.
- [ ] **Step 5: Write failing dist tests** (against fixture content copied by the test setup, or Day 1 once it exists; until Task 11, point `content.ts` at fixtures with `CONTENT_ROOT=tests/fixtures` for this test run):
  - `/en/learn/day-1/` has 7 `section` elements with ids in spec order.
  - Every PlayButton `data-audio` matches `/audio/[0-9a-f]{16}\.mp3$`.
  - Quiz options are `input[type=radio]` inside `fieldset` with a `legend`.
  - `h1` contains the day title.
- [ ] **Step 6: Implement** the page, components and `src/scripts/lesson.ts`. **Step 7: Run** `npm run build && npm run test:dist` → PASS.
- [ ] **Step 8: Verify in ego-browser** at 360px. Walk Day 1 from start to the completion screen. Reload mid-lesson and confirm Home shows "Continue Day 1" and lands on the saved section. Take a screenshot of each section for the user.
- [ ] **Step 9: Commit** `feat: lesson page with audio, quizzes, completion`.

### Task 8: Unit tests (시험)

**Files:** Create `src/pages/[lang]/test/index.astro`, `src/pages/[lang]/test/unit-[u].astro`, `src/scripts/unit-test.ts` · Test `tests/dist/test-pages.test.ts`

**Interfaces:** Consumes `loadTest`, `listTestUnits`, `grade`, `recordTest`, the Quiz component (Task 7), `t`.

Behaviour:
- `/[lang]/test/` lists 10 units. Units without content show "coming soon" without a link. Units with a score show "Best: N".
- The unit page renders all items. Submit grades them, `recordTest`s the score and shows a `success-screen`-style result: the score, then the list of wrong items, each with a link "Review Day N" → `/[lang]/learn/day-N/`.
- No locking.
- Unit 1 test has 20 items; Unit 10 (later phase) will have 30.

- [ ] **Step 1: Write failing dist tests:** the test index has 10 entries, of which only units in `listTestUnits()` are links. The unit page has a form whose `fieldset` count equals the item count.
- [ ] **Step 2: Implement.** **Step 3: Run** → PASS.
- [ ] **Step 4: Verify** in ego-browser: answer some wrong, check the review links and the best score on the list.
- [ ] **Step 5: Commit** `feat: unit tests`.

### Task 9: Fallback audio generation (MeloTTS)

**Files:** Create `scripts/gen_audio.py`, `scripts/requirements-audio.txt`; modify `package.json` (`"audio": "uv run --python 3.11 --with-requirements scripts/requirements-audio.txt scripts/gen_audio.py"`), `.github/workflows/deploy.yml` (remove `SKIP_AUDIO_CHECK`).

**Interfaces:** Consumes the Korean texts. Python duplicates `koreanTexts`: it walks `src/content/lessons/*/ko.json` and `src/content/tests/*/ko.json`, using the same fields as Task 3. The file name is `hashlib.sha1(unicodedata.normalize("NFC", text).encode()).hexdigest()[:16] + ".mp3"`.

- [ ] **Step 1: Write the script.**
  - Skip texts that already have a file, and remove orphan mp3s with `--prune`.
  - Synthesize with MeloTTS `TTS(language="KR")`, speaker `KR`, speed 0.9.
  - Convert with `ffmpeg -ac 1 -b:a 32k`.
  - Print `generated N, skipped M`.
- [ ] **Step 2: Run** `npm run audio` against Day 1 fixture content → mp3s created, and playing one (`afplay`) sounds like Korean. **If MeloTTS cannot be installed or its Korean output is unintelligible, stop and report to the user with the error.** Don't switch to another TTS service on your own, because the spec requires a tool that is free and has clear terms.
- [ ] **Step 3:** `npm test` with the audio check enabled → PASS for the content that has audio.
- [ ] **Step 4: Commit** `feat: fallback audio generation` (generated mp3s are committed with the content tasks).

### Task 10: PWA, offline, update snackbar, page weight budget

**Files:** Create `public/manifest.webmanifest`, `public/icons/icon-192.png`, `icon-512.png`, `icon.svg`, `public/sw.js`, `src/components/{Snackbar,OfflineBanner,InstallPrompt}.astro`, `scripts/check-weight.mjs`; modify `Base.astro`, `package.json` (`check:weight`) · Test `tests/unit/check-weight.test.ts`

Behaviour:
- `sw.js` uses `CACHE = "k100-<build hash>"`, with the hash injected at build via an Astro integration hook that rewrites `dist/sw.js`.
- HTML is network-first, falling back to cache, then to a cached offline page. CSS/JS/icons and mp3s are cache-first, so visited lessons work offline.
- When an updated worker is waiting, show `snackbar` "New lessons added · Refresh" once per version. Refresh posts `SKIP_WAITING`, then reloads.
- `offline-state`: a `role=status` banner appears on `offline` and disappears on `online`.
- Install prompt: capture `beforeinstallprompt` and show it once. After dismissal, call `dismissInstall()` and never show it again (`nagging` rule).
- `check-weight.mjs`: for each `dist/*/learn/day-*/index.html`, add up the gzip sizes of the HTML plus every same-origin CSS/JS it references. Exit 1 if any page is over 100 KB, printing the worst page. It exports `pageWeight(htmlPath, distRoot): number` for testing.

- [ ] **Step 1: Write a failing test** for `pageWeight` on a tiny fixture dist (html + css + js) = the sum of the gzip sizes.
- [ ] **Step 2: Implement** everything above. **Step 3: Run** `npm test && npm run build && npm run check:weight` → PASS, with the weight printed.
- [ ] **Step 4: Verify in ego-browser:** visit Day 1, set the network offline via `page.cdp("Network.emulateNetworkConditions", {offline:true, ...})`, reload → the page still renders and the offline banner shows.
- [ ] **Step 5: Commit** `feat: pwa, offline support, weight budget`.

### Task 11: Content — Days 1–5 (Korean + English) and their audio

**Files:** Create `src/content/lessons/day-001` … `day-005` / `ko.json`, `en.json`; `public/audio/*.mp3`

Rules (from spec §4.2, §4.6, §6):
- Topics, key sentences and grammar points follow the spec §6 table row for each day.
- Dialogue: 4–8 lines. Grammar: 1–2 points, ≥ 3 examples each. Vocabulary: 8–15. Extra: 3–5. Review: 5–8 items mixing choice, listen and blank.
- Days 1–7 also teach Hangul reading: the grammar section's explanation covers that day's letters.
- Culture is 120–250 words in English, on the spec's topic.
- Korean must be natural, standard 해요체 unless the lesson teaches otherwise. Keep it at learner level: new words only from that day's vocab or earlier days.
- Extra lines follow the drama rule: no titles unless verified.

- [ ] **Step 1: Write** the 5 days. **Step 2:** `SKIP_AUDIO_CHECK=1 npm test` → schema/coverage passes except for the missing translations in the 7 other languages (expected until Task 13; while working, run with `ONLY_LANGS=en`, which `tests/content.test.ts` supports).
- [ ] **Step 3:** `npm run audio` → all files generated. **Step 4:** `ONLY_LANGS=en npm test` → PASS.
- [ ] **Step 5:** build, then open Day 3 in ego-browser and read it through once for layout problems.
- [ ] **Step 6: Commit** `content: days 1-5 (ko, en)`.

### Task 12: Content — Days 6–10 and the Unit 1 test (Korean + English) and audio

**Files:** `src/content/lessons/day-006` … `day-010`, `src/content/tests/unit-01/{ko,en}.json`, `public/audio/*.mp3`

- [ ] **Step 1: Write** Days 6–10 under the same rules as Task 11. Day 10 is the 종합 day: the dialogue combines Days 1–9, and grammar recaps them.
- [ ] **Step 2: Write** the Unit 1 test: 20 items, at least 5 listen and 5 blank, each with the `day` it tests, spread across Days 1–10.
- [ ] **Step 3:** `npm run audio` and `ONLY_LANGS=en npm test` → PASS.
- [ ] **Step 4: Commit** `content: days 6-10 and unit 1 test (ko, en)`.

### Task 13: Content — translations into vi, ja, zh-hant, zh-hans, th, es, id

**Files:** `src/content/lessons/day-001…010/<lang>.json`, `src/content/tests/unit-01/<lang>.json` for the 7 languages

- [ ] **Step 1: Translate** from the English files. Keep ids, translate meaning (not word-for-word), and keep Korean examples untouched. Use Traditional characters for zh-hant and Simplified for zh-hans. Write culture text natively, not as calques.
- [ ] **Step 2:** `npm test` (all languages, audio check on) → PASS.
- [ ] **Step 3: Commit** `content: translations for days 1-10 and unit 1 test`.
- [ ] **Step 4:** Push. CI passes. Verify `/th/learn/day-2/` and `/zh-hans/test/unit-1/` on the live site in ego-browser.

### Task 14: Firebase project, rules, indexes, rule tests — USER CHECKPOINT

**Files:** Create `firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`, `src/config/firebase.ts`, `tests/rules/firestore.test.ts`; modify `package.json` (`test:rules`)

**Interfaces:** Produces `src/config/firebase.ts` exporting `firebaseConfig` (the web app config object), `PROJECT_ID: string`, `ADMIN_UID: string` (placeholder `"SET_AFTER_FIRST_LOGIN"` until Task 15).

- [x] **Step 1 (done 2026-12-03, user asked for it): Ask the user to confirm** creating the Firebase project `korean-100days` under the console account (nomadsj). Do not proceed without a yes.
- [x] **Step 2 (done 2026-12-03: project `korean-100days`, Spark plan, Analytics and Gemini off, Firestore Standard edition in asia-southeast1 with production rules, Google sign-in on, `seungjinhan.github.io` authorized, web app `korean-100days-web` registered, config in `src/config/firebase.ts`, and `firebase.json`/`.firebaserc`/deny-all `firestore.rules`/`firestore.indexes.json` committed). In ego-browser (Firebase console):**
  - Create the project with Analytics off.
  - Create a Firestore database in **production mode**, location `asia-southeast1`.
  - Enable Authentication → Google.
  - Add the authorized domain `seungjinhan.github.io`.
  - Register a web app and copy its config into `src/config/firebase.ts`.
  - The browser session may need the user (for example to accept terms). If so, `handOff()` and ask.
- [ ] **Step 3: Write `firestore.rules`.**

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function isAdmin() { return request.auth != null && request.auth.uid == "ADMIN_UID_HERE"; }
    match /videos/{id} { allow read: if true; allow write: if isAdmin(); }
    match /posts/{id}  { allow read: if true; allow write: if isAdmin(); }
    match /{path=**}   { allow read, write: if false; }
  }
}
```
  Also write `firestore.indexes.json` with composite indexes for `videos` and `posts`: `lang ASC, createdAt DESC`.
- [ ] **Step 4: Write rule tests** (`@firebase/rules-unit-testing`, emulator, `ADMIN_UID_HERE` replaced by a test uid via a temp copy):
  - anonymous read allowed
  - anonymous write denied
  - other uid write denied
  - admin create/update/delete allowed
  - write to `/other/x` denied for admin

  Needs Java 21: `brew install openjdk@21`, putting it on PATH for the command only. Run `npm run test:rules` (`firebase emulators:exec --only firestore "vitest run tests/rules"`) → PASS.
- [ ] **Step 5: CLI account.** The firebase CLI is logged in as a different Google account. Ask the user to run `! firebase login:add` in this session's terminal with the console account, then `firebase login:use <that email>`. Deploying the rules waits for Task 15, which supplies the real UID.
- [ ] **Step 6: Commit** `feat: firebase config, rules, indexes, rule tests`.

### Task 15: Boards (read) and admin

**Files:** Create `src/lib/youtube.ts`, `src/lib/board.ts`, `src/pages/[lang]/video/index.astro`, `src/pages/[lang]/info/index.astro`, `src/pages/[lang]/info/post.astro`, `src/scripts/{video,info,post}.ts`, `src/pages/admin/index.astro`, `src/scripts/admin.ts` · Test `tests/unit/youtube.test.ts`, `tests/unit/board.test.ts`, `tests/dist/board.test.ts`

**Interfaces:**
- `youtube.ts`: `extractYouTubeId(url: string): string|null`; `thumbnailUrl(id): string` (`https://i.ytimg.com/vi/<id>/mqdefault.jpg`); `embedUrl(id): string` (`https://www.youtube-nocookie.com/embed/<id>?autoplay=1`).
- `board.ts`: `type BoardKind = "videos"|"posts"`; `interface BoardItem { id: string; title: string; body: string; youtubeId?: string; lang: string; createdAt: string }`; `buildListQuery(kind, lang: Lang, pageSize: number, after?: string): object` (Firestore `runQuery` body: `where lang IN ["all", lang]`, `orderBy createdAt DESC`, `limit`, `startAt`/`offset` cursor via `after` = the last `createdAt`, `before:false`); `parseRunQuery(json: unknown): BoardItem[]`; `fetchBoard(kind, lang, after?, fetchImpl?): Promise<BoardItem[]>`; `fetchPost(id, fetchImpl?): Promise<BoardItem|null>`. Page size 10. For `videos`, the stored `description` field maps to `BoardItem.body`.

Firestore documents (written by admin): `videos {title, youtubeUrl, youtubeId, description, lang, createdAt, updatedAt}`, `posts {title, body, lang, createdAt, updatedAt}`. `lang` ∈ `"all"` ∪ `Lang`. Timestamps are Firestore timestamps.

- [ ] **Step 1: Write failing tests.**
  - **`extractYouTubeId` table:**

| input | expected |
|---|---|
| `https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s` | `dQw4w9WgXcQ` |
| `https://youtu.be/dQw4w9WgXcQ?si=x` | `dQw4w9WgXcQ` |
| `https://m.youtube.com/watch?v=dQw4w9WgXcQ` | `dQw4w9WgXcQ` |
| `https://www.youtube.com/shorts/dQw4w9WgXcQ` | `dQw4w9WgXcQ` |
| `https://www.youtube.com/embed/dQw4w9WgXcQ` | `dQw4w9WgXcQ` |
| `javascript:alert(1)` | `null` |
| `https://evil.com/watch?v=dQw4w9WgXcQ` | `null` |
| `https://youtu.be/short` (10/12-char ids) | `null` |

  - `buildListQuery("posts","vi",10)` has the `IN` filter values `["all","vi"]`, `limit` 10, and orders by `createdAt` DESCENDING.
  - `parseRunQuery` on a recorded sample response returns items, and skips entries without a `document` (the trailing readTime-only entries).
  - `fetchBoard` with a fetch that rejects → throws an `Error` that callers turn into the error state.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `youtube.ts` and `board.ts`. **Step 4: Run** → PASS.
- [ ] **Step 5: Build the board pages.**
  - Video: `card` grid with thumbnails (`loading=lazy`). Tapping a card swaps it for the nocookie iframe.
  - Info: a `list`. Each row links to `post/?id=…`. The post page has "Back to list" (`back-navigation`, restoring scroll via `sessionStorage`).
  - Both boards:
    - `skeleton` while loading
    - `empty-state` when there are no items
    - `error-state` with Retry
    - `offline-state` when offline
    - a `load-more` button, hidden when a page returns fewer than 10 items
  - Titles and bodies are set with `textContent` only. Bodies keep line breaks via `white-space: pre-line`.
  - **DOM test `renders html as text`:** a unit test of the render function with `linkedom`/happy-dom: a body of `<img src=x onerror=alert(1)>` produces no `img` element, and the text shows literally.
- [ ] **Step 6: Build the admin page** (`/admin/`, `<meta name="robots" content="noindex">`, Korean copy):
  - Dynamically import `firebase/app`, `firebase/auth`, `firebase/firestore`.
  - `social-sign-in`: one button, "Google로 로그인".
  - If `uid !== ADMIN_UID`, show `permission-denied` with the signed-in email **and UID** (so the owner can copy it), then sign out.
  - Admin view has two tabs (영상 / 정보) with list, new, edit and delete.
  - `inline-validation` on blur. The YouTube URL must pass `extractYouTubeId`, and the message says how to fix it. Title is required, max 100. Body max 5000 (`textarea` counter warns at 90%).
  - `lang` is a select: 전체 + the 8 languages.
  - Save → `toast` "저장했어요". Delete → `confirmation-dialog` (native `<dialog>`, Cancel focused first, action button "삭제").
  - `unsaved-changes` prompt when leaving with edits.
- [ ] **Step 7: Set the admin UID.**
  - Deploy (push).
  - Ask the user to open the live `/admin/` (via the footer 5 taps) and sign in. They'll see the permission-denied screen showing their UID.
  - Put the UID in `src/config/firebase.ts` and `firestore.rules`.
  - `npm run test:rules` → PASS.
  - `firebase deploy --only firestore:rules,firestore:indexes --project korean-100days`.
  - Push.
- [ ] **Step 8: Live verification of the rules** (spec §4.8):
  - (1) `curl -s -o /dev/null -w "%{http_code}" -X POST "https://firestore.googleapis.com/v1/projects/korean-100days/databases/(default)/documents/posts" -d '{"fields":{"title":{"stringValue":"x"}}}'` → `403`.
  - (2) The "other account" case is covered by the emulator test.
  - (3) The user signs in as admin in ego-browser and creates one video and one info post; both appear on `/en/video/` and `/en/info/`. Then delete them, or keep them if the user wants.
- [ ] **Step 9: Commit** `feat: video/info boards and admin`.

### Task 16: Final verification and hand-off

- [ ] **Step 1: Run checks.** `npm test && npm run build && npm run test:dist && npm run check:weight && npm run test:rules` → all PASS; record the outputs.
- [ ] **Step 2: Check the live site in ego-browser at 360×800** for `en`, `vi` and `th`:
  - welcome → language → Day 1 complete → home shows "Continue"
  - test 1 submit → review links
  - video and info boards load
  - offline reload of a visited lesson works
  - Screenshot each step.
- [ ] **Step 3: Hand off to the user.** Give them the live URL. Ask them to review the Korean in Days 1–10, as the spec says (it's published first and fixed on their feedback). Note that the 7 non-English translations are machine-quality.
- [ ] **Step 4:** Update `README.md` with how to add a day: content files → `npm run audio` → `npm test` → push. Commit.
