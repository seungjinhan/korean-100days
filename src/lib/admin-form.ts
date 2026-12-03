// Admin editor rules (admin copy is Korean). Pure, so the limits and the YouTube check are unit-tested.
import { LANGS } from "../i18n/langs";
import { isCategory, type BoardKind } from "./board";
import { extractYouTubeId } from "./youtube";

export const TITLE_MAX = 100;
export const BODY_MAX = 5000;

export interface FormValues {
  title: string;
  youtubeUrl: string;
  body: string;
  lang: string;
  category: string;
}
export type FieldErrors = Partial<Record<keyof FormValues, string>>;

const YT_HELP = "유튜브에서 '공유 → 복사'로 받은 주소(https://youtu.be/… 또는 https://www.youtube.com/watch?v=…)를 붙여 넣어 주세요.";

export function validate(kind: BoardKind, v: FormValues): FieldErrors {
  const e: FieldErrors = {};
  const title = v.title.trim();
  if (!title) e.title = "제목을 입력해 주세요.";
  else if (title.length > TITLE_MAX) e.title = `제목은 ${TITLE_MAX}자 이내로 줄여 주세요. (지금 ${title.length}자)`;
  if (kind === "videos") {
    if (!v.youtubeUrl.trim()) e.youtubeUrl = `유튜브 영상 링크를 넣어 주세요. ${YT_HELP}`;
    else if (!extractYouTubeId(v.youtubeUrl)) e.youtubeUrl = `유튜브 영상 링크로 읽을 수 없어요. ${YT_HELP}`;
  }
  if (v.body.length > BODY_MAX) e.body = `내용은 ${BODY_MAX}자 이내로 줄여 주세요. (지금 ${v.body.length}자)`;
  if (!isCategory(v.category)) e.category = "분류를 골라 주세요. (회화·문법·발음·문화·공지 중 하나)";
  if (v.lang !== "all" && !(LANGS as readonly string[]).includes(v.lang)) e.lang = "보여 줄 언어를 골라 주세요.";
  return e;
}

/** Firestore fields to write (timestamps are added by the caller). Throws when a video link has no valid id. */
export function toDoc(kind: BoardKind, v: FormValues): Record<string, string> {
  const title = v.title.trim();
  if (kind === "posts") return { title, body: v.body, lang: v.lang, category: v.category };
  const youtubeId = extractYouTubeId(v.youtubeUrl);
  if (!youtubeId) throw new Error("invalid YouTube link");
  return { title, youtubeUrl: v.youtubeUrl.trim(), youtubeId, description: v.body, lang: v.lang, category: v.category };
}
