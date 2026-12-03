# Korean 100 Days

A free 100-day Korean course for learners who cannot afford tuition.
Explanations in English, Vietnamese, Japanese, Traditional Chinese, Simplified Chinese, Thai, Spanish and Indonesian.

- Site: https://seungjinhan.github.io/korean-100days/
- Design: [docs/superpowers/specs/2026-12-03-korean-100days-design.md](docs/superpowers/specs/2026-12-03-korean-100days-design.md)

## Prerequisites

- Node 22+ (`npm ci`)
- For audio: [uv](https://docs.astral.sh/uv/) and ffmpeg (`brew install ffmpeg`)
- For Firestore rules tests: the Firebase CLI installed globally (`npm i -g firebase-tools`) and Java 21

## Adding a day

1. Edit the day's existing entry in `src/content/curriculum.json` if its Korean line (`ko`) or titles need changing. All 100 days and 10 units are already listed; a day is published once its lesson folder (step 2) exists.
2. Create `src/content/lessons/day-NNN/` with `ko.json` plus one file per UI language: `en`, `vi`, `ja`, `zh-hant`, `zh-hans`, `th`, `es`, `id`. Schemas are in `src/content/schema.ts`; copy an existing day as a template. A grammar point can have an optional `forms` conjugation table (`base`, `form`, `roma`). Unit tests (every 10 days) go in `src/content/tests/unit-NN/` in the same layout.
3. Generate audio: `npm run audio` (MeloTTS via `uv`; writes `public/audio/<sha1 of NFC text>.mp3`, skips existing files). Add `-- --prune` to delete mp3s no text refers to. Commit the new mp3s. If MeloTTS misreads a clip (numbers often suffer), add an entry to `scripts/audio-overrides.json`: `{"<display text>": {"text": "<text to synthesize>", "speed": 0.8}}` (both keys optional; default speed 0.9). The file name stays the hash of the display text, so the site is unaffected. Delete the old mp3 and rerun to regenerate it.
4. Check: `npm test`. CI also runs `npm run typecheck`, `npm run build`, `npm run test:dist` and `npm run check:weight`. Firestore rules tests need Java: `PATH="/opt/homebrew/opt/openjdk@21/bin:$PATH" npm run test:rules`.
5. Push to `main`; GitHub Actions builds and deploys to GitHub Pages.

Korean review: publish every 10 days; the owner reviews the Korean on screen and corrections are fixed before the next batch.
