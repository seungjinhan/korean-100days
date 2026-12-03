import { SECTION_IDS, type SectionId } from "./progress";

export const SECTIONS: readonly SectionId[] = SECTION_IDS;

export const sectionIndex = (id: SectionId): number => SECTIONS.indexOf(id);

export const nextSection = (id: SectionId): SectionId | null => SECTIONS[sectionIndex(id) + 1] ?? null;

export const prevSection = (id: SectionId): SectionId | null =>
  sectionIndex(id) > 0 ? SECTIONS[sectionIndex(id) - 1] : null;

export const isSection = (s: string): s is SectionId => (SECTIONS as readonly string[]).includes(s);

/** `#grammar` → `"grammar"`; anything else → the first section. */
export function sectionFromHash(hash: string): SectionId {
  const id = hash.replace(/^#/, "");
  return isSection(id) ? id : SECTIONS[0];
}
