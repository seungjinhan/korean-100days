export interface GradeResult {
  score: number;
  correct: number;
  total: number;
  wrong: { id: string; day: number }[];
}

export function grade(
  items: { id: string; day: number; answer: number }[],
  answers: Record<string, number | undefined>,
): GradeResult {
  const wrong: { id: string; day: number }[] = [];
  let correct = 0;
  for (const it of items) {
    if (answers[it.id] === it.answer) correct++;
    else wrong.push({ id: it.id, day: it.day });
  }
  const total = items.length;
  return { score: total ? Math.round((correct / total) * 100) : 0, correct, total, wrong };
}
