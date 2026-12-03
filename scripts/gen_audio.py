# Generates fallback mp3 audio for every Korean text in the course (MeloTTS, Korean).
# Browser Web Speech TTS is the primary audio; these files are the fallback.
#
# Run:  npm run audio [-- --out DIR] [-- --prune]
#   Content root: $CONTENT_ROOT (relative to the repo root, or absolute), else src/content.
#   Output: public/audio/<sha1(NFC text)[:16]>.mp3 (same naming as src/lib/audio-name.ts).
#   Existing files are skipped: delete a file to regenerate it.
#
# Overrides (optional): scripts/audio-overrides.json fixes clips that MeloTTS misreads.
#   { "<display text>": { "text": "<text to synthesize>", "speed": 0.8 } }  (both keys optional)
#   The file name stays the hash of the DISPLAY text, so the site lookup is unchanged.
#   Default speed is 0.9. After adding or changing an override, delete that clip and rerun.
#
# One-time setup: install ffmpeg (`brew install ffmpeg`) and uv. Nothing else by hand:
# `npm run audio` installs the packages pinned in requirements-audio.txt (MeloTTS at an exact commit); on first run the script downloads the
# unidic dictionary (~500 MB), python-mecab-ko (melo pip-installs it itself; do not pin it, its `mecab` package collides with MeCab on case-insensitive macOS), NLTK data and the MeloTTS model weights (Hugging Face).
import os
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DEFAULT_SPEED = 0.9


def file_name(text: str) -> str:
    return hashlib.sha1(unicodedata.normalize("NFC", text).encode()).hexdigest()[:16] + ".mp3"


def load(p: Path):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        sys.exit(f"error: cannot read {p}: {e}")


def korean_texts(root: Path) -> list[str]:
    """Mirrors koreanTexts() in src/lib/audio-name.ts, plus unit-test quiz audio."""
    out: list[str] = []
    for f in sorted((root / "lessons").glob("day-*/ko.json")):
        d = load(f)
        out += [x["ko"] for x in d.get("dialogue", [])]
        out += [e["ko"] for g in d.get("grammar", []) for e in g.get("examples", [])]
        out += [x["ko"] for x in d.get("vocab", [])]
        out += [x["ko"] for x in d.get("extra", [])]
        out += [q["audio"] for q in d.get("review", []) if q.get("audio")]
    for f in sorted((root / "tests").glob("unit-*/ko.json")):
        out += [q["audio"] for q in load(f).get("items", []) if q.get("audio")]
    return out


def load_overrides() -> dict[str, dict]:
    p = REPO / "scripts/audio-overrides.json"
    if not p.exists():
        return {}
    raw = load(p)
    out: dict[str, dict] = {}
    for k, v in raw.items():
        if not isinstance(v, dict) or not set(v) <= {"text", "speed"} or not v:
            sys.exit(f"error: {p}: bad override for {k!r} (allowed keys: text, speed)")
        out[unicodedata.normalize("NFC", k)] = v
    return out


def ensure_dictionaries() -> None:
    try:
        import MeCab  # noqa: F401
        import unidic  # noqa: F401
        if not Path(unidic.DICDIR, "mecabrc").exists():
            raise RuntimeError
    except Exception:
        subprocess.run([sys.executable, "-m", "unidic", "download"], check=True)
    import nltk
    for pkg in ("averaged_perceptron_tagger_eng", "cmudict"):
        nltk.download(pkg, quiet=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="public/audio")
    ap.add_argument("--prune", action="store_true", help="delete mp3s in --out that no text maps to")
    args = ap.parse_args()

    env = os.environ.get("CONTENT_ROOT")
    root = (REPO / env) if env else REPO / "src/content"  # Path join keeps an absolute env as is
    out = Path(args.out) if Path(args.out).is_absolute() else REPO / args.out

    if not (root / "lessons").is_dir():
        sys.exit(f"error: {root / 'lessons'} does not exist (check CONTENT_ROOT)")
    names: dict[str, str] = {}
    for t in korean_texts(root):
        names.setdefault(file_name(t), unicodedata.normalize("NFC", t))
    if args.prune and not names:
        sys.exit("error: no Korean texts found; refusing to --prune")
    out.mkdir(parents=True, exist_ok=True)

    overrides = load_overrides()
    unused = set(overrides) - set(names.values())
    if unused:
        print(f"warning: overrides for texts not in the course: {sorted(unused)}", file=sys.stderr)
    todo = {n: t for n, t in names.items() if not (out / n).exists()}
    skipped = len(names) - len(todo)
    if todo:
        if not shutil.which("ffmpeg"):
            sys.exit("error: ffmpeg not found on PATH (brew install ffmpeg)")
        ensure_dictionaries()
        from melo.api import TTS
        model = TTS(language="KR", device="auto")
        speaker = model.hps.data.spk2id["KR"]
        with tempfile.TemporaryDirectory() as tmp:
            for n, text in todo.items():
                wav = Path(tmp) / (n[:-4] + ".wav")
                o = overrides.get(text, {})
                model.tts_to_file(o.get("text", text), speaker, str(wav), speed=o.get("speed", DEFAULT_SPEED), quiet=True)
                part = Path(tmp) / n
                subprocess.run(
                    ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-b:a", "32k", str(part)],
                    check=True,
                )
                shutil.move(str(part), str(out / n))  # only complete files appear in out
    removed = 0
    if args.prune:
        for f in out.glob("*.mp3"):
            if f.name not in names:
                f.unlink()
                removed += 1
    print(f"generated {len(todo)}, skipped {skipped}" + (f", pruned {removed}" if args.prune else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
