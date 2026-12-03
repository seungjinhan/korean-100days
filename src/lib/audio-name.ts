import { createHash } from "node:crypto";
import type { LessonKo } from "../content/schema";

export function audioFileName(text: string): string {
  return createHash("sha1").update(text.normalize("NFC"), "utf8").digest("hex").slice(0, 16) + ".mp3";
}

export function koreanTexts(lesson: LessonKo): string[] {
  const out: string[] = [];
  for (const d of lesson.dialogue) out.push(d.ko);
  for (const g of lesson.grammar) for (const e of g.examples) out.push(e.ko);
  for (const v of lesson.vocab) out.push(v.ko);
  for (const e of lesson.extra) out.push(e.ko);
  for (const q of lesson.review) if (q.audio) out.push(q.audio);
  return out;
}
