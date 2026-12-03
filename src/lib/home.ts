import { SECTION_IDS, type Progress, type SectionId } from "./progress";

export type SectionMark = "done" | "here" | "none";

/** Marks for the 7 sections of `day`. Only whole-day completion and the last-seen section are known. */
export function sectionMarks(p: Progress, day: number): Record<SectionId, SectionMark> {
  const completed = p.completed.includes(day);
  const hereSection = !completed && p.last?.day === day ? p.last.section : null;
  return Object.fromEntries(
    SECTION_IDS.map((id) => [id, completed ? "done" : id === hereSection ? "here" : "none"]),
  ) as Record<SectionId, SectionMark>;
}
