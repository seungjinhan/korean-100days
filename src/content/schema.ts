import { z } from "zod";

const id = z.string().min(1);
const text = z.string().min(1);

export const QuizItemKo = z
  .object({
    id,
    type: z.enum(["choice", "listen", "blank"]),
    day: z.number().int().positive(),
    audio: text.optional(),
    stem: text.optional(),
    options: z.array(z.string().min(1).nullable()).min(2),
    answer: z.number().int().min(0),
  })
  .superRefine((q, ctx) => {
    if (q.answer >= q.options.length) {
      ctx.addIssue({ code: "custom", path: ["answer"], message: "answer out of range" });
    }
    if (q.type === "listen" && !q.audio) {
      ctx.addIssue({ code: "custom", path: ["audio"], message: "listen item requires audio" });
    }
    if (q.type === "blank" && !(q.stem && q.stem.includes("___"))) {
      ctx.addIssue({ code: "custom", path: ["stem"], message: "blank item requires stem containing ___" });
    }
  });
export type QuizItemKo = z.infer<typeof QuizItemKo>;

const KoLine = z.object({ id, ko: text, roma: text });

export const LessonKo = z.object({
  day: z.number().int().positive(),
  unit: z.number().int().positive(),
  dialogue: z.array(KoLine.extend({ speaker: text })).min(4).max(8),
  grammar: z
    .array(
      z.object({
        id,
        pattern: text,
        // Conjugation table (spec §4.2 활용표): base word → word with the pattern.
        forms: z.array(z.object({ base: text, form: text, roma: text })).optional(),
        examples: z.array(KoLine).min(3),
      }),
    )
    .min(1)
    .max(2),
  vocab: z
    .array(
      KoLine.extend({ pos: z.enum(["noun", "verb", "adj", "adv", "expr", "particle", "other"]) }),
    )
    .min(8)
    .max(15),
  extra: z
    .array(KoLine.extend({ source: z.object({ title: text, kind: z.enum(["drama", "film"]) }).optional() }))
    .min(3)
    .max(5),
  review: z.array(QuizItemKo).min(5).max(8),
});
export type LessonKo = z.infer<typeof LessonKo>;

const ReviewT = z.record(
  z.string(),
  z.object({
    prompt: text,
    options: z.record(z.string(), text).optional(),
    explanation: text,
  }),
);

export const LessonT = z.object({
  title: text,
  dialogue: z.record(z.string(), text),
  grammar: z.record(
    z.string(),
    z.object({
      meaning: text,
      explanation: text,
      notes: z.array(z.object({ kind: z.enum(["note", "caution"]), text })).optional(),
      examples: z.record(z.string(), text),
    }),
  ),
  vocab: z.record(z.string(), text),
  culture: z.object({ title: text, body: text }),
  extra: z.record(z.string(), text),
  review: ReviewT,
});
export type LessonT = z.infer<typeof LessonT>;

export const UnitTestKo = z.object({ unit: z.number().int().positive(), items: z.array(QuizItemKo).min(1) });
export type UnitTestKo = z.infer<typeof UnitTestKo>;
export const UnitTestT = z.object({ items: ReviewT });
export type UnitTestT = z.infer<typeof UnitTestT>;

const LangText = z.object({
  en: text, vi: text, ja: text, "zh-hant": text, "zh-hans": text, th: text, es: text, id: text,
});
export const Curriculum = z.object({
  units: z.array(z.object({ unit: z.number().int().positive(), title: LangText })),
  days: z.array(z.object({ day: z.number().int().positive(), unit: z.number().int().positive(), ko: text, title: LangText })),
});
export type Curriculum = z.infer<typeof Curriculum>;
